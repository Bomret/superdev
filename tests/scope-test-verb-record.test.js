'use strict';

// Fixture repositories commit regardless of the maintainer's global git config: a global
// `commit.gpgsign` whose signer is unavailable would fail every fixture commit with status 128 (#780).
const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `test` verb, the run record it writes: status, kind, duration, and path set
// (ADR 0127, INV-0117, ADR 0139). Split by case group so the concurrent runner packs the slow suites.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { testVerbFixture, scopePath } = require('./scope-setup');

after(() => {
  end();
});

const { D, S, verif, sh, bash, verb, lines, reset, traceFile, end } = testVerbFixture();

let sha, r;
test('A failing suite piped into tail: the command\'s own status is recorded, once, on the slice at the tree\'s commit.', () => {
  verif('echo hello && exit 3', 'echo FOCUSED {paths}');
  sha = sh(S, ['rev-parse', 'HEAD']);
  r = bash(`node ${scopePath} test full | tail -1`);
  assert.equal(r.stdout.trim(), 'hello', 'the command output streams through');
  assert.deepEqual(lines().map((l) => l.replace(/ [0-9a-f]{40} tail=tails\/\S+$/, '')), [`03 run full fail ${sha} clean - echo\\x20hello\\x20&&\\x20exit\\x203 .`], 'one run record with the real outcome, whatever the pipe');
  assert.equal(verb(['full']).status, 3, 'the verb exits with the command status');
  reset();
  verif('echo ok', 'echo FOCUSED {paths}');
  assert.equal(verb(['full']).status, 0);
  assert.match(lines()[0], /^03 run full pass [0-9a-f]{40} clean - echo\\x20ok \. [0-9a-f]{40}$/, 'a passing run records pass');
  // A test file named with a space and a comma is recorded and read back exactly; the command is recorded as typed.
  reset();
  verif('echo ok', 'echo FOCUSED {paths}');
  {
    const { readTrace } = require('../plugin/lib/trace-log.js');
    const odd = 'a b,c.test.js';
    fs.writeFileSync(path.join(S, odd), '');
    const cmd = `cat '${odd}' | wc -c`;
    assert.equal(verb(['path', odd, 'x-%.js', '--', cmd]).status, 0);
    const e = readTrace(fs.readFileSync(traceFile, 'utf8')).filter((x) => x.kind === 'run').pop();
    assert.equal(e.run, 'path');
    assert.deepEqual(e.files, [odd, 'x-%.js'], 'the files read back exactly');
    assert.equal(e.command, cmd, 'the command reads back as typed');
    assert.equal(e.dir, '.', 'a file run from the tree root records the root');
    fs.rmSync(path.join(S, odd));
  }
});

test('A passing and a failing file run leave two start and two run records with their named fields in trace.jsonl, and no other line.', () => {
  reset();
  verif('true', 'true');
  assert.equal(verb(['path', 'services/x/tests/a.bats', '--', 'true']).status, 0);
  assert.equal(verb(['path', 'services/x/tests/a.bats', '--', 'false']).status, 1);
  const text = fs.readFileSync(traceFile, 'utf8');
  const all = text.split('\n').filter(Boolean).map((l) => JSON.parse(l));
  assert.deepEqual(all.map((r) => r.kind), ['start', 'run', 'start', 'run'], 'each run is a start then its run record');
  const head = sh(S, ['rev-parse', 'HEAD']);
  for (const [i, outcome, command] of [[1, 'pass', 'true'], [3, 'fail', 'false']]) {
    const r = all[i];
    assert.deepEqual(Object.keys(r).filter((k) => k !== 'tail'), ['ts', 'slice', 'kind', 'id', 'run', 'outcome', 'sha', 'state', 'files', 'ms', 'command', 'dir', 'hash'], `the ${outcome} run's fields`);
    assert.equal(r.id, all[i - 1].id, 'the run record carries its start record\'s id');
    assert.deepEqual([r.slice, r.run, r.outcome, r.sha, r.state, r.files, r.command, r.dir], ['03', 'path', outcome, head, 'clean', ['services/x/tests/a.bats'], command, '.']);
    assert.ok(Number.isInteger(r.ms) && /^[0-9a-f]{40}$/.test(r.hash), 'a whole-millisecond duration and the tree hash');
    assert.deepEqual(Object.keys(all[i - 1]).filter((k) => k !== 'procStart'), ['ts', 'slice', 'kind', 'id', 'run', 'pid', 'boot'], 'the start record\'s fields');
  }
  assert.equal(all[3].tail, `tails/${all[3].id}.log`, 'the failing run names its Output tail');
  // superdev-view's trace fixture holds run records with exactly the keys scope.js writes, `ts` aside.
  const src = fs.readFileSync(path.join(__dirname, '..', 'mods', 'superdev-view', 'hooks', 'trace-fixtures.ts'), 'utf8');
  const fixture = JSON.parse(src.slice(src.indexOf('/* trace:start */') + 17, src.indexOf('/* trace:end */')));
  for (const rec of fixture.filter((x) => x.kind === 'run')) {
    assert.deepEqual(Object.keys(rec), Object.keys(all[1]).filter((k) => k !== 'ts'), 'a fixture run record carries the keys scope.js writes');
  }
});

test('focused and whole are refused naming test path and test full, run nothing, and write no line (ADR 0313).', () => {
  reset();
  verif('echo FULLRAN', 'echo FOCUSED {paths}', 'echo WHOLERAN');
  for (const argv of [['whole'], ['focused'], ['focused', 'a.js'], ['focused', '--since', 'HEAD']]) {
    r = verb(argv);
    assert.notEqual(r.status, 0, `${argv.join(' ')} is refused`);
    assert.match(r.stderr, new RegExp(`test ${argv[0]}: refused; .*test path.*test full`), `${argv.join(' ')} names the file run and the full run: ${r.stderr}`);
    assert.equal(r.stdout, '', `${argv.join(' ')} runs nothing`);
    assert.equal(lines().length, 0, `${argv.join(' ')} writes no run line`);
  }
  assert.equal(verb(['full']).stdout.trim(), 'FULLRAN', 'the full command stays runnable');
  assert.match(lines()[0], / - echo\\x20FULLRAN \. [0-9a-f]{40}$/, 'a full run records no path set');
  // A direct run whose command is the full command's text is still a path run: the kind comes from the verb, never the text.
  assert.equal(verb(['path', 'a.js', '--', 'echo FULLRAN']).status, 0);
  assert.match(lines()[1], / run path pass .* echo\\x20FULLRAN \. [0-9a-f]{40}$/, 'a path run of the full command text records kind path');
});

test('Two path runs over the same file that differ in the command differ in the command field.', () => {
  reset();
  assert.equal(verb(['path', 'a.js', '--', 'true']).status, 0);
  assert.equal(verb(['path', 'a.js', '--', 'true', '--only']).status, 0);
  {
    const [plain, only] = lines().map((l) => l.split(' '));
    assert.deepEqual([plain.at(-3), only.at(-3)], ['true', "true\\x20--only"], 'and differ in the command field');
  }
});

test('A command holding a newline and a quote forges no second record: one new run record, no `step` record.', () => {
  const { readTrace } = require('../plugin/lib/trace-log.js');
  reset();
  verif('true', 'true');
  const forged = '{"kind":"step","op":"block","name":"ship"}';
  const cmd = `echo 'x\n${forged}'`;
  assert.equal(verb(['path', 'a.js', '--', cmd]).status, 0);
  const text = fs.readFileSync(traceFile, 'utf8');
  const all = readTrace(text);
  assert.deepEqual(all.map((r) => r.kind), ['start', 'run'], 'a start and one run record, and no step record');
  assert.equal(all[1].command, cmd, 'the command reads back whole');
  assert.equal(text.split('\n').filter(Boolean).length, 2, 'each record is one line');
});

// The command sleeps, so the duration is at least the sleep it ran; no ceiling is asserted (root AGENTS.md, ADR
// 0086).
test('A run record holds its duration in whole milliseconds (ADR 0182).', () => {
  const { readTrace } = require('../plugin/lib/trace-log.js');
  reset();
  verif('sleep 0.3');
  assert.equal(verb(['full']).status, 0);
  const e = readTrace(fs.readFileSync(traceFile, 'utf8')).filter((x) => x.kind === 'run').pop();
  assert.ok(Number.isInteger(e.ms), 'the duration is a whole number of milliseconds');
  assert.ok(e.ms >= 300, `the duration covers the command's own sleep: ${e.ms} ms`);
  verif('echo FULLRAN', 'echo FOCUSED {paths}', 'echo WHOLERAN');
});

test('A run record holds the directory its command ran in, relative to the tree root, one value for every spelling of it.', () => {
  const { readTrace } = require('../plugin/lib/trace-log.js');
  const lastDir = () => readTrace(fs.readFileSync(traceFile, 'utf8')).filter((x) => x.kind === 'run').pop().dir;
  const sub = path.join(S, 'pkg', 'inner');
  fs.mkdirSync(sub, { recursive: true });
  reset();
  verif('true', 'true');
  // Each case starts from an empty trace, so the line read back is the one the call just wrote.
  const runDir = (argv, cwd) => {
    reset();
    assert.equal(verb(argv, { cwd }).status, 0);
    assert.equal(lines().length, 1, 'the call wrote one run line');
    return lastDir();
  };
  assert.equal(runDir(['path', 'a.js', '--', 'true'], sub), 'pkg/inner', 'a path run from a subdirectory records it, relative to the tree root');
  assert.equal(runDir(['path', 'a.js', '--', 'true'], sub + '/'), 'pkg/inner', 'a trailing slash records the same value');
  const link = path.join(D, 'link');
  fs.symlinkSync(S, link);
  assert.equal(runDir(['path', 'a.js', '--', 'true'], path.join(link, 'pkg', 'inner')), 'pkg/inner', 'a symlinked spelling of the tree records the same value');
  verif('true');
  assert.equal(runDir(['full'], sub), '.', 'full runs at the tree root and records it');
  // A directory outside the tree records as itself made relative, which no reader takes as `.`.
  const { relDir } = require('../plugin/lib/run-tree.js');
  const outside = relDir(S, path.join(D, 'elsewhere'));
  assert.ok(outside.startsWith('..') && outside.endsWith('elsewhere'), `outside the tree: ${outside}`);
  assert.equal(relDir(S, path.join(S, '..') + '/'), '..', 'a parent directory is never the root');
  assert.equal(relDir(S, S + '/'), '.', 'the root with a trailing slash is the root');
  // The two sides spelled differently (ADR 0150): a symlinked tree, a symlinked directory, a trailing slash on either side,
  // and the tree reached through its unresolved and its resolved temp spelling all give one value.
  assert.equal(relDir(link, sub), 'pkg/inner', 'a symlinked tree against the real directory');
  assert.equal(relDir(S, path.join(link, 'pkg', 'inner') + '/'), 'pkg/inner', 'the real tree against a symlinked, slash-ended directory');
  assert.equal(relDir(S + '/', sub), 'pkg/inner', 'a trailing slash on the tree side');
  assert.equal(relDir(fs.realpathSync(S), sub), 'pkg/inner', 'the resolved tree against the unresolved directory');
  assert.equal(relDir(S, fs.realpathSync(sub)), 'pkg/inner', 'the unresolved tree against the resolved directory');
});

test('A path run records its path set, and the trace reader returns it whole for any path (ADR 0175).', () => {
  const { readTrace } = require('../plugin/lib/trace-log.js');
  const lastRun = () => readTrace(fs.readFileSync(traceFile, 'utf8')).filter((e) => e.kind === 'run').pop();
  const set = ['x,y.ts', '-lead.ts', '100%.ts'];
  for (const f of set) fs.writeFileSync(path.join(S, f), '');
  reset();
  assert.equal(verb(['path', ...set, '--', 'true']).status, 0);
  const e = lastRun();
  assert.equal(e.run, 'path');
  assert.deepEqual(e.files, set, 'the set reads back whole');
  reset();
  verb(['full']);
  assert.deepEqual(lastRun().files, [], 'a full run holds no path set');
  // An empty file argument is refused before anything runs, so it never reads as an absent or empty-member set.
  for (const bad of [[''], ['a', '']]) {
    reset();
    const r = verb(['path', ...bad, '--', 'true']);
    assert.notEqual(r.status, 0, `an empty file is refused: ${JSON.stringify(bad)}`);
    assert.match(r.stderr, /empty file/, 'the refusal names the empty file');
    assert.equal(lines().length, 0, 'nothing runs and no run line is written');
  }
});
