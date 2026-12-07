'use strict';

const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `test` verb, the tree hash a run line records and the reuse of a pass at a tree it already
// passed (ADR 0315, INV-0235, INV-0009).

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { testVerbFixture, scopePath } = require('./scope-setup');

after(() => {
  end();
});

const { D, S, verif, sh, verb, lines, reset, end } = testVerbFixture();

const FILE = 'services/x/tests/a.bats';
const counter = path.join(D, 'count');
// A command that counts its own executions outside the tree, so a count never dirties it.
const COUNT = `echo x >> ${counter}`;
const ran = () => (fs.existsSync(counter) ? fs.readFileSync(counter, 'utf8').split('\n').filter(Boolean).length : 0);
const runPath = (cmd = COUNT, file = FILE) => verb(['path', file, '--', cmd]);
const fresh = () => {
  reset();
  fs.rmSync(counter, { force: true });
  verif('true', 'true');
};
const last = () => lines().at(-1).split(' ');

test('A second identical path run at an unchanged dirty tree runs nothing, prints the matched run, writes one reused pass line, and exits 0', () => {
  fresh();
  fs.writeFileSync(path.join(S, 'dirty.txt'), 'a');
  assert.equal(runPath().status, 0);
  const first = lines();
  assert.equal(first.length, 1);
  assert.match(first[0], / run path pass [0-9a-f]{40} dirty \S+ \S+ \. [0-9a-f]{40}$/, 'the run line ends in the tree hash');
  const r = runPath();
  assert.equal(r.status, 0);
  assert.equal(ran(), 1, 'the command ran once');
  assert.match(r.stdout, /^test: passed at [0-9a-f]{40} by \d{4}-\d\d-\d\dT[\d:.]+Z$/m);
  const all = lines();
  assert.equal(all.length, 2, 'one reused line');
  assert.match(all[1], / run path pass [0-9a-f]{40} dirty \S+ \S+ \. [0-9a-f]{40} reused=\d{4}-/);
});

test('A dirty-tree pass committed unchanged is reused, and the reuse line records the new commit and clean', () => {
  fresh();
  fs.writeFileSync(path.join(S, 'dirty.txt'), 'a');
  runPath();
  sh(S, ['add', '-A']);
  sh(S, ['commit', '-q', '-m', 'take the dirty file']);
  const head = sh(S, ['rev-parse', 'HEAD']);
  assert.equal(runPath().status, 0);
  assert.equal(ran(), 1);
  assert.match(lines().at(-1), new RegExp(` run path pass ${head} clean .* reused=`));
});

test('Editing a tracked file, adding an untracked file, or editing a Markdown file makes the next run execute', () => {
  fresh();
  runPath();
  assert.equal(ran(), 1);
  fs.writeFileSync(path.join(S, FILE), 'edited');
  runPath();
  assert.equal(ran(), 2, 'a tracked edit');
  fs.writeFileSync(path.join(S, 'new.txt'), 'x');
  runPath();
  assert.equal(ran(), 3, 'an untracked file');
  runPath();
  assert.equal(ran(), 3, 'control: nothing changed');
  fs.writeFileSync(path.join(S, 'notes.md'), 'x');
  runPath();
  assert.equal(ran(), 4, 'a Markdown file');
  fs.writeFileSync(path.join(S, 'notes.md'), 'y');
  runPath();
  assert.equal(ran(), 5, 'a Markdown edit');
});

test('A failing run of those files, or a failing test full, at the same hash after the pass makes the next run execute', () => {
  fresh();
  runPath();
  runPath();
  assert.equal(ran(), 1, 'control: the pass is reused');
  assert.equal(verb(['path', FILE, '--', 'exit 1']).status, 1);
  assert.equal(runPath().status, 0);
  assert.equal(ran(), 2, 'a failing run of the same files at the hash after the pass');
  runPath();
  assert.equal(ran(), 2, 'control: the new pass is the latest and is reused');
  fresh();
  verif('exit 1', 'true');
  runPath();
  assert.equal(verb(['full']).status, 1);
  runPath();
  assert.equal(ran(), 2, 'a failing full run at the hash after the pass');
});

test('A run during which the tree changed, an unknown hash, and a line without the field match nothing', () => {
  fresh();
  const root = path.dirname(path.dirname(S));
  const moved = `echo x >> ${counter}; echo y > ${S}/moved.txt`;
  assert.equal(runPath(moved).status, 0);
  assert.match(lines()[0], / \. -$/, 'a tree that changed during the run records -');
  assert.equal(runPath(moved).status, 0);
  assert.equal(ran(), 2, 'the changed-tree line matched nothing');
  // Unknown: HEAD names no commit, so git cannot read it into the index.
  fresh();
  sh(S, ['update-ref', '-d', 'HEAD']);
  runPath();
  assert.match(lines()[0], / \. unknown$/);
  runPath();
  assert.equal(ran(), 2, 'an unknown hash matches nothing');
  // A line an earlier release wrote ends at the directory field.
  fresh();
  runPath();
  const traceFile = path.join(root, 'trace.log');
  fs.writeFileSync(traceFile, fs.readFileSync(traceFile, 'utf8').split('\n').filter(Boolean).map((l) => l.split(' ').slice(0, -1).join(' ')).join('\n') + '\n');
  fs.rmSync(path.join(root, 'digest.json'), { force: true });
  runPath();
  assert.equal(ran(), 2, 'a line without the field matches nothing');
});

test('suite reusable, red-evidence, windows, and the trace reader read a trace holding lines with and without the field', () => {
  fresh();
  const root = path.dirname(path.dirname(S));
  assert.equal(verb(['full']).status, 0);
  fs.appendFileSync(path.join(root, 'trace.log'), '2026-01-01T00:00:00.000Z 03 main run full pass 0123456789012345678901234567890123456789 clean - 5 true .\n');
  fs.rmSync(path.join(root, 'digest.json'), { force: true });
  const { spawnSync } = require('node:child_process');
  const scope = (argv) => spawnSync(process.execPath, [scopePath, ...argv], { cwd: S, encoding: 'utf8', timeout: 20000 });
  const head = sh(S, ['rev-parse', 'HEAD']);
  assert.equal(scope(['suite', 'set', 'green', head, '--root', root]).status, 0);
  const reusable = scope(['suite', 'reusable', '--branch', 'HEAD', '--root', root]);
  assert.equal(reusable.status, 0, 'the line with the field backs reuse beside one without: ' + reusable.stderr);
  assert.equal(scope(['windows', '--slice', '03', '--root', root]).status, 0);
  assert.equal(scope(['trace', '--slice', '03', '--kind', 'run', '--root', root]).stdout.split('\n').filter(Boolean).length, 2);
  const red = scope(['red-evidence', '--root', root, '--branch', 'HEAD', '--base', 'HEAD']);
  assert.doesNotMatch(red.stderr, /TypeError|at .*\.js:\d+/, 'red-evidence reads both line shapes without a crash');
});

test('A run leaves the real index and its lock untouched, and two worktrees hashing at once interfere with neither', async () => {
  fresh();
  fs.writeFileSync(path.join(S, 'dirty.txt'), 'a');
  const gitDir = path.join(S, '.git');
  const index = fs.readFileSync(path.join(gitDir, 'index'));
  runPath();
  assert.ok(index.equals(fs.readFileSync(path.join(gitDir, 'index'))), 'the real index is byte for byte the same');
  assert.ok(!fs.existsSync(path.join(gitDir, 'index.lock')));
  const root = path.dirname(path.dirname(S));
  const W = path.join(root, 'slicetrees', '04');
  sh(S, ['worktree', 'add', '-q', '--detach', W]);
  fs.writeFileSync(path.join(W, 'other.txt'), 'b');
  const { spawn } = require('node:child_process');
  const go = (cwd) => new Promise((resolve) => spawn(process.execPath, [scopePath, 'test', 'path', FILE, '--', 'true'], { cwd, stdio: 'ignore' }).on('exit', resolve));
  assert.deepEqual(await Promise.all([go(S), go(W)]), [0, 0]);
  const hashes = fs.readFileSync(path.join(root, 'trace.log'), 'utf8').split('\n').filter((l) => / run path pass .* true \. [0-9a-f]{40}$/.test(l)).map((l) => l.split(' ').at(-1));
  assert.equal(hashes.length, 2);
  assert.notEqual(hashes[0], hashes[1], 'each worktree recorded the hash of its own content');
});
