'use strict';

const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `test` verb, the Output tail a failing run leaves: its file, its record's `tail`, its caps,
// its pruning, and the cases that write none (ADR 0316, INV-0240). Split by case group so the concurrent runner packs the slow suites.

const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { testVerbFixture, scopePath } = require('./scope-setup');
const { assertSpawnDecided, SPAWN_CEILING_MS } = require('./spawn-verdict');
const { readTrace } = require('../plugin/lib/trace-log.js');

after(() => {
  end();
});

const { D, S, verif, sh, verb, reset, traceFile, end } = testVerbFixture();
const root = path.join(D, '.superdev', 'scopes', 'demo');
const tails = path.join(root, 'tails');
const runLines = () => (fs.existsSync(traceFile) ? readTrace(fs.readFileSync(traceFile, 'utf8')).filter((e) => e.kind === 'run') : []);
const tailMark = (e) => e.tail || '';
const clean = () => { reset(); fs.rmSync(tails, { recursive: true, force: true }); };

test('A passing run writes no tail; a failing run writes the tail its record names, streams its output, and exits with the command\'s code.', () => {
  clean();
  verif('echo fine', 'true');
  assert.equal(verb(['full']).status, 0);
  assert.equal(fs.existsSync(tails), false, 'a passing run writes no tail');
  assert.equal(tailMark(runLines()[0]), '', 'and no mark');
  clean();
  verif('echo to-out; echo to-err >&2; exit 4', 'true');
  const r = verb(['full']);
  assert.equal(r.status, 4, 'the verb exits with the command\'s code');
  assert.match(r.stdout, /to-out/, 'the caller sees stdout');
  assert.match(r.stderr, /to-err/, 'the caller sees stderr');
  const e = runLines()[0];
  const mark = tailMark(e);
  assert.match(mark, /^tails\/[0-9a-z]+-\d+-[0-9a-f]{4}\.log$/, 'a run-root-relative mark');
  assert.equal(mark, `tails/${e.id}.log`, 'the tail is named for the run id');
  const body = fs.readFileSync(path.join(root, mark), 'utf8');
  assert.ok(body.includes('to-out') && body.includes('to-err'), 'the tail holds both streams: ' + body);
});

test('Output past the caps leaves a tail of at most 200 lines and 64 KiB, and the caller still sees every line.', () => {
  clean();
  verif('seq 1 5000; exit 1', 'true');
  let r = verb(['full']);
  assert.equal(r.stdout.split('\n').filter(Boolean).length, 5000, 'the caller sees all lines');
  let body = fs.readFileSync(path.join(root, tailMark(runLines()[0])), 'utf8');
  const lines = body.split('\n').filter(Boolean);
  assert.equal(lines[lines.length - 1], '5000', 'the tail ends at the last line');
  assert.equal(lines.length, 200, 'exactly the last 200 lines');
  clean();
  verif('head -c 3000000 /dev/zero | tr "\\0" x; exit 1', 'true');
  r = verb(['full'], { maxBuffer: 16 * 1024 * 1024 });
  assert.equal(r.stdout.length, 3000000, 'the caller sees the whole unterminated line');
  body = fs.readFileSync(path.join(root, tailMark(runLines()[0])));
  assert.ok(body.length <= 65536 && body.length > 60000, 'one huge unterminated line is cut to the byte cap: ' + body.length);
});

test('The newest 20 tails stay, and slicetrees of one run root keep one tail each.', () => {
  clean();
  verif('exit 1', 'true');
  const ids = [];
  for (let i = 0; i < 21; i++) {
    verb(['full']);
    ids.push(tailMark(runLines().pop()));
  }
  const left = fs.readdirSync(tails).sort();
  assert.equal(left.length, 20, 'the 21st tail removes one');
  assert.equal(new Set(ids).size, 21, 'every run has its own id');
  assert.ok(!left.includes(path.basename(ids[0])) && left.includes(path.basename(ids[20])), 'the oldest goes');
  // A second slicetree of the same run root.
  clean();
  const S2 = path.join(root, 'slicetrees', '04');
  fs.mkdirSync(path.join(S2, 'docs', 'agents'), { recursive: true });
  fs.copyFileSync(path.join(S, 'docs', 'agents', 'verification.md'), path.join(S2, 'docs', 'agents', 'verification.md'));
  fs.appendFileSync(path.join(root, 'ledger.md'), '| 04 | #4 | t | behavior | — | in-progress | — |\n');
  sh(S2, ['init', '-q']);
  sh(S2, ['add', '-A']);
  sh(S2, ['commit', '-q', '-m', 'v']);
  verb(['full']);
  const r2 = spawnSync(process.execPath, [scopePath, 'test', 'full'], { cwd: S2, encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL', env: process.env });
  assertSpawnDecided(r2, 'scope.js test full in slicetree 04');
  assert.equal(r2.status, 1);
  assert.equal(fs.readdirSync(tails).length, 2, 'two tails');
  assert.deepEqual(runLines().map((e) => e.slice).sort(), ['03', '04']);
});

test('A tail that cannot be written leaves the record without its tail and the exit code unchanged.', () => {
  clean();
  verif('exit 3', 'true');
  fs.writeFileSync(tails, 'in the way');
  const r = verb(['full']);
  assert.equal(r.status, 3);
  assert.equal(runLines().length, 1, 'the line is written');
  assert.equal(tailMark(runLines()[0]), '', 'without the mark');
  fs.rmSync(tails, { force: true });
});

test('A reused pass writes no tail, and a failing run elsewhere at the same tree leaves the earlier pass reusable; a run outside every run tree writes nothing.', () => {
  clean();
  verif('echo ok', 'true');
  assert.equal(verb(['full']).status, 0);
  assert.equal(verb(['path', 'services/x/tests/a.bats', '--', 'echo path-out; exit 2']).status, 2);
  assert.equal(fs.readdirSync(tails).length, 1, 'the failing run left one tail');
  const pe = runLines().pop();
  const pmark = tailMark(pe);
  assert.match(pmark, /^tails\/[0-9a-z]+-\d+-[0-9a-f]{4}\.log$/, 'a failing path run names a run-root-relative mark');
  assert.equal(pmark, `tails/${pe.id}.log`, 'the path run\'s tail is named for its run id');
  assert.ok(fs.readFileSync(path.join(root, pmark), 'utf8').includes('path-out'), 'the path run\'s tail holds its output');
  const r = verb(['full']);
  assert.match(r.stdout, /test: passed at [0-9a-f]+ by /, 'the earlier pass is reused after the tail was written: ' + r.stdout);
  assert.equal(fs.readdirSync(tails).length, 1, 'a reused pass writes no tail');
  assert.equal(tailMark(runLines().pop()), '', 'and no mark');
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'tail-outside-'));
  try {
    const o = spawnSync(process.execPath, [scopePath, 'test', 'path', 'x.js', '--', 'echo hi; exit 2'], { cwd: out, encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL' });
    assertSpawnDecided(o, 'scope.js test path outside every run tree');
    assert.equal(o.status, 2);
    assert.match(o.stdout, /hi/);
    assert.deepEqual(fs.readdirSync(out), [], 'nothing is written outside every run tree');
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test('A failing run in a run tree whose slice has a progress log ends its output with a line naming the log and the tail; a pass, a missing log, and slice scope print none.', () => {
  const log = path.join(root, 'reports', '03', 'progress.md');
  const lastLine = (r) => r.stdout.split('\n').filter(Boolean).pop();
  clean();
  verif('echo to-out; exit 4', 'true');
  let r = verb(['full']);
  assert.doesNotMatch(lastLine(r), /progress\.md/, 'no progress log: no line, so no missing path is named');
  fs.mkdirSync(path.dirname(log), { recursive: true });
  fs.writeFileSync(log, '# log\n');
  const scopeLog = path.join(root, 'reports', 'scope', 'progress.md');
  const ledger = path.join(root, 'ledger.md');
  const open = fs.readFileSync(ledger, 'utf8');
  const st = path.join(root, 'scopetree');
  try {
    clean();
    r = verb(['path', 'services/x/tests/a.bats', '--', 'echo to-out; exit 4']);
    const mark = tailMark(runLines()[0]);
    const last = lastLine(r);
    assert.ok(last.includes(log) && last.includes(path.join(root, mark)), 'the last line names the log and the tail: ' + last);
    assert.match(last, /what failed.*what you try next/, 'and asks for one line: ' + last);
    clean();
    verif('echo fine', 'true');
    r = verb(['full']);
    assert.doesNotMatch(r.stdout, /progress\.md/, 'a pass prints no such line');
    clean();
    // No slice in progress: a scopetree run is at slice `scope`, whatever log another slice keeps.
    // A log at `reports/scope/progress.md` exists, so only the slice `scope` guard keeps the line off.
    fs.mkdirSync(path.dirname(scopeLog), { recursive: true });
    fs.writeFileSync(scopeLog, '# log\n');
    fs.writeFileSync(ledger, open.replace(/in-progress/g, 'merged'));
    fs.mkdirSync(path.join(st, 'docs', 'agents'), { recursive: true });
    fs.copyFileSync(path.join(S, 'docs', 'agents', 'verification.md'), path.join(st, 'docs', 'agents', 'verification.md'));
    fs.writeFileSync(path.join(st, 'x.js'), '');
    sh(st, ['init', '-q']);
    sh(st, ['add', '-A']);
    sh(st, ['commit', '-q', '-m', 'v']);
    r = spawnSync(process.execPath, [scopePath, 'test', 'path', 'x.js', '--', 'echo st-out; exit 4'], { cwd: st, encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL' });
    assertSpawnDecided(r, 'scope.js test path in the scopetree');
    assert.equal(r.status, 4);
    assert.match(r.stdout, /st-out/, 'the run happened in the scopetree');
    assert.doesNotMatch(r.stdout, /progress\.md/, 'a scopetree run at slice scope prints no such line');
  } finally {
    fs.writeFileSync(ledger, open);
    fs.rmSync(st, { recursive: true, force: true });
    fs.rmSync(path.dirname(scopeLog), { recursive: true, force: true });
    fs.rmSync(path.dirname(log), { recursive: true, force: true });
  }
});
