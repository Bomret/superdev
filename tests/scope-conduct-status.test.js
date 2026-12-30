'use strict';

// Suite for plugin/scripts/scope.js's `conduct status` (ADR 0316): one block of self-describing lines per participant of the
// conduct record, read-only on every participant (INV-0220). The conduct record sits in a fixture repository whose `.gitignore`
// ignores `.superdev/`; the participants are plain directories, and in the linked-worktree case one is a git repository with a
// linked worktree.

const { copyFixture, templateOnce } = require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { call, scopePath } = require('./scope-setup');
const { spawnDecided } = require('./spawn-verdict');
const { bootStamp } = require('../plugin/lib/test-slots.js');

const git = (cwd, ...args) => cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, stdio: 'pipe' });
const fixture = templateOnce((dir) => {
  git(dir, 'init', '-q');
  fs.writeFileSync(path.join(dir, '.gitignore'), '.superdev/\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'init');
}, 'scope-conduct-status-template-');
const scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-conduct-status-')));
after(() => fs.rmSync(scratch, { recursive: true, force: true }));
const checkouts = [];
const repo = () => { const d = copyFixture(fixture(), 'scope-conduct-status-'); checkouts.push(d); return d; };
after(() => checkouts.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const LABEL = 'feat/x';
const dir = () => fs.realpathSync(fs.mkdtempSync(path.join(scratch, 'p-')));
const conduct = (cwd, argv) => call(['conduct', ...argv], '', cwd);
const LEDGER = [
  '# Ledger — x', '', '**Stage:** implementing', '**Branch:** feat/x', '',
  '| id | issue | title | type | depends-on | status | range |', '|---|---|---|---|---|---|---|',
  '| 01 | #1 | first | behavior | — | merged | a..b |', '| 02 | #2 | second | behavior | 01 | in-progress | — |', '',
].join('\n');
const T = (ago) => new Date(Date.now() - ago).toISOString();

// A run root with a ledger, a trace holding lines every reader skips (an older release's line, a torn line, `[]`, `"x"`, and a
// record of kind `edit`), an open test run (this process is its verb), a failed run whose Output tail holds `tail`, and a progress
// log for slice 02.
function runRootOf(checkout, { tail, progress, tailMark = 'tails/r0.log' } = {}) {
  const root = path.join(checkout, '.superdev', 'scopes', 'x');
  fs.mkdirSync(path.join(root, 'tails'), { recursive: true });
  fs.mkdirSync(path.join(root, 'reports', '02'), { recursive: true });
  fs.writeFileSync(path.join(root, 'ledger.md'), LEDGER);
  fs.writeFileSync(path.join(root, 'run.lock'), 'lock');
  const trace = [
    `${T(600000)} 02 main dispatch implementer toolu_1 build\\x20it sess-1`,
    JSON.stringify({ ts: T(500000), slice: '02', kind: 'run', id: 'r0', run: 'path', outcome: 'fail', sha: 'abc', state: 'dirty', files: ['a.test.js'], ms: 120, command: 'node --test', dir: '.', hash: 'unknown', tail: tailMark }),
    '[]',
    '"x"',
    `{"ts":"${T(450000)}","slice":"02","kind":"ru`,
    JSON.stringify({ ts: T(400000), slice: '02', kind: 'edit', paths: ['a.js'] }),
    JSON.stringify({ ts: T(60000), slice: '02', kind: 'start', id: 'r1', run: 'path', pid: process.pid, boot: Math.round(bootStamp()) }),
  ].join('\n') + '\n';
  fs.writeFileSync(path.join(root, 'trace.jsonl'), trace);
  if (tail !== undefined) fs.writeFileSync(path.join(root, 'tails', 'r0.log'), tail);
  if (progress !== undefined) fs.writeFileSync(path.join(root, 'reports', '02', 'progress.md'), progress);
  return root;
}

function conductOf(participants) {
  const cwd = repo();
  assert.ok(conduct(cwd, ['init', LABEL, '--mode', 'auto', '--deadline', '14400']).ok);
  for (const [name, p] of participants) assert.ok(conduct(cwd, ['add', LABEL, '--component', name, '--path', p]).ok);
  return cwd;
}

// Every file under `root` with its content and mtime.
function snapshot(root) {
  const out = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out[p] = [fs.readFileSync(p, 'utf8'), fs.statSync(p).mtimeMs];
    }
  };
  walk(root);
  return out;
}

const tailLines = Array.from({ length: 30 }, (_, i) => `out line ${i + 1}`).join('\n') + '\n';

test('status prints each field of a mid-run participant and the no-run state of one without a run root', () => {
  const a = dir();
  const b = dir();
  runRootOf(a, { tail: tailLines, progress: 'first\nsecond line of progress\n' });
  const cwd = conductOf([['alpha', a], ['beta', b]]);
  const r = conduct(cwd, ['status', LABEL]);
  assert.ok(r.ok);
  assert.ok(r.out.indexOf('alpha') < r.out.indexOf('beta'));
  const [alpha, beta] = r.out.split(/^(?=component beta)/m);
  assert.match(alpha, /alpha stage implementing/);
  assert.match(alpha, /alpha slice 01 merged/);
  assert.match(alpha, /alpha slice 02 in-progress/);
  assert.doesNotMatch(alpha, /open dispatch/, 'no open dispatch line');
  assert.match(alpha, /alpha open test run r1 path slice 02 since \d{4}-/);
  assert.match(alpha, /alpha last failing run .*node --test/);
  assert.match(alpha, /alpha tail out line 30$/m);
  assert.match(alpha, /alpha tail out line 11$/m);
  assert.doesNotMatch(alpha, /out line 10$/m);
  assert.match(alpha, /alpha progress slice 02: second line of progress/);
  assert.match(alpha, /alpha last trace event \d{4}-\S+ \(\d+ \w+ ago\)/);
  assert.match(beta, /beta no run yet/);
});

test('status prints the state of a missing checkout, progress log, and tail, and exits 0', () => {
  const a = dir();
  runRootOf(a);
  const gone = path.join(scratch, 'gone');
  const cwd = conductOf([['alpha', a], ['gamma', gone]]);
  fs.mkdirSync(gone);
  fs.rmSync(gone, { recursive: true });
  const r = conduct(cwd, ['status', LABEL]);
  assert.ok(r.ok);
  assert.match(r.out, /alpha no progress log/);
  assert.match(r.out, /alpha tail missing/);
  assert.match(r.out, /gamma checkout missing/);
  const spawned = spawnDecided(process.execPath, [scopePath, 'conduct', 'status', LABEL], { cwd, encoding: 'utf8' }, 'scope.js conduct status');
  assert.strictEqual(spawned.status, 0);
});

test('status leaves every participant run root, trace, lock, and the record byte-identical', () => {
  const a = dir();
  runRootOf(a, { tail: tailLines, progress: 'p\n' });
  const cwd = conductOf([['alpha', a]]);
  const before = { a: snapshot(a), conductDir: snapshot(path.join(cwd, '.superdev', 'conduct')) };
  assert.ok(conduct(cwd, ['status', LABEL]).ok);
  assert.deepStrictEqual({ a: snapshot(a), conductDir: snapshot(path.join(cwd, '.superdev', 'conduct')) }, before);
});

test('status strips escape sequences from a tail and a progress line', () => {
  const a = dir();
  runRootOf(a, { tail: 'ok \u001b[31mred\u001b[0m \u001b]0;title\u0007end\n', progress: 'step \u001b[1mbold\u001b[0m\u0007 done\n' });
  const cwd = conductOf([['alpha', a]]);
  const r = conduct(cwd, ['status', LABEL]);
  assert.ok(r.ok);
  assert.ok(!r.out.includes('\u001b') && !r.out.includes('\u0007'));
  assert.match(r.out, /alpha tail ok red end/);
  assert.match(r.out, /alpha progress slice 02: step bold done/);
});

test('the conduct skill names `conduct status` as the step for an operator status request', () => {
  const skill = fs.readFileSync(path.join(__dirname, '..', 'plugin', 'skills', 'conduct', 'SKILL.md'), 'utf8');
  assert.match(skill, /operator asks[^\n]*`scope\.js conduct status <L>`/);
});

test('status refuses an absent record', () => {
  const r = conduct(repo(), ['status', LABEL]);
  assert.strictEqual(r.ok, false);
  assert.match(r.err, /no conduct record/);
});

test('status prints no trace events for a participant whose ledger exists and whose trace.jsonl is absent', () => {
  const a = dir();
  const root = runRootOf(a);
  fs.rmSync(path.join(root, 'trace.jsonl'));
  const r = conduct(conductOf([['alpha', a]]), ['status', LABEL]);
  assert.ok(r.ok);
  assert.match(r.out, /alpha stage implementing/);
  assert.match(r.out, /alpha no trace events/);
});

test('status reads no file for a tail mark outside tails/<id>.log and prints tail missing', () => {
  const a = dir();
  const root = runRootOf(a, { tailMark: 'tails/../secret.log' });
  fs.writeFileSync(path.join(root, 'secret.log'), 'LEAKED\n');
  const r = conduct(conductOf([['alpha', a]]), ['status', LABEL]);
  assert.ok(r.ok);
  assert.match(r.out, /alpha tail missing/);
  assert.doesNotMatch(r.out, /LEAKED/);
});

test('status reads no file for a tail mark that climbs out of the run root and prints tail missing', () => {
  const a = dir();
  const root = runRootOf(a, { tailMark: '../../ledger.md' });
  fs.writeFileSync(path.join(root, '..', '..', 'ledger.md'), 'LEAKED\n');
  const r = conduct(conductOf([['alpha', a]]), ['status', LABEL]);
  assert.ok(r.ok);
  assert.match(r.out, /alpha tail missing/);
  assert.doesNotMatch(r.out, /LEAKED/);
});

test('status finds the run root of a participant whose record path is a linked worktree', () => {
  const main = dir();
  git(main, 'init', '-q');
  git(main, 'commit', '-q', '--allow-empty', '-m', 'init');
  runRootOf(main, { tail: tailLines });
  const linked = path.join(scratch, 'linked');
  git(main, 'worktree', 'add', '-q', linked);
  const r = conduct(conductOf([['alpha', linked]]), ['status', LABEL]);
  assert.ok(r.ok);
  assert.doesNotMatch(r.out, /alpha no run yet/);
  assert.match(r.out, /alpha stage implementing/);
});

test('status shows a steering entry as pending since its time, then taken with its agent and time, and none once archived', () => {
  const cwd = conductOf([['alpha', dir()], ['beta', dir()]]);
  const steer = (...a) => conduct(cwd, ['steer', LABEL, '--component', 'alpha', ...a]);
  const file = steer('archive').out.trim();
  assert.match(conduct(cwd, ['status', LABEL]).out, /alpha steering none/);
  const hint = spawnDecided(process.execPath, [scopePath, 'conduct', 'steer', LABEL, '--component', 'alpha', 'hint', '--agent', 'implementer'], { cwd, input: 'check \u001b[31mthe\u001b[0m lock\n', encoding: 'utf8' }, 'scope.js conduct steer hint');
  assert.strictEqual(hint.status, 0, hint.stderr);
  const pending = conduct(cwd, ['status', LABEL]).out;
  assert.match(pending, /alpha steering 1 pending since \d{4}-\S+Z hint implementer "check the lock"/);
  assert.match(pending, /beta steering none/);
  const taken = spawnDecided(process.execPath, [path.join(__dirname, '..', 'plugin', 'hooks', 'steer.js')], {
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: {}, agent_id: 'a1', agent_type: 'superdev:implementer' }),
    env: { ...process.env, SUPERDEV_STEER_FILE: file }, encoding: 'utf8'
  }, 'steer hook');
  assert.strictEqual(taken.status, 0, taken.stderr);
  assert.match(conduct(cwd, ['status', LABEL]).out, /alpha steering 1 taken by superdev:implementer at \d{4}-\S+Z hint implementer "check the lock"/);
  steer('archive');
  assert.match(conduct(cwd, ['status', LABEL]).out, /alpha steering none/);
});

test('status shows an invisible character of a component name, a path, and a failing command as an escape', () => {
  const a = fs.realpathSync(fs.mkdtempSync(path.join(scratch, 'p\u200b-')));
  const root = runRootOf(a);
  const trace = path.join(root, 'trace.jsonl');
  fs.writeFileSync(trace, fs.readFileSync(trace, 'utf8').replace('node --test', 'node\u200b --test'));
  const cwd = conductOf([['al\u200bpha', a]]);
  const r = conduct(cwd, ['status', LABEL]);
  assert.ok(r.ok, r.err);
  assert.ok(r.out.includes('component al\\u{200b}pha\n'), r.out);
  assert.ok(r.out.includes('al\\u{200b}pha path ' + a.replace('\u200b', '\\u{200b}')), r.out);
  assert.ok(r.out.includes('command node\\u{200b} --test'), r.out);
  assert.ok(r.out.includes('al\\u{200b}pha steering none'), r.out);
  assert.ok(!r.out.includes('\u200b'), r.out);
});
