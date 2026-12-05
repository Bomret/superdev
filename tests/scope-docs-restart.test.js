'use strict';

// Suite for plugin/scripts/scope.js's `docs restart` (INV-0229): the claim on a run's one doc-pass review restart, read from
// and recorded in the run's trace.log. Each case runs the real CLI in a child process from a copy of one fixture repository
// whose run root `demo` carries the trace of the observed #760 run: a document step, an `unresolved add`, and a `step clear`,
// every line written by scope.js itself, so the digest sidecar seals it.

const { test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { copyFixture, templateOnce } = require('./fixture-git');
const { scopePath, sliceJson } = require('./scope-setup');
const { assertSpawnDecided } = require('./spawn-verdict');

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();
const spawn = (cwd, argv, input) => {
  const r = spawnSync(process.execPath, [scopePath, ...argv], { cwd, input: input || '', encoding: 'utf8', timeout: 60000, killSignal: 'SIGKILL' });
  assertSpawnDecided(r, 'scope.js ' + argv.join(' '));
  return r;
};

const template = templateOnce((dir) => {
  git(dir, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'a.txt'), '1\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'c1');
  const root = path.join(dir, '.superdev', 'scopes', 'demo');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), '## Definition of Done\n\n- [ ] The first thing holds — #1\n');
  const steps = [
    [['init', 'feat/demo', 'implementing'], sliceJson],
    [['stage', 'set', 'reviewed', '--root', root]],
    [['step', 'set', 'document', '--root', root]],
    [['unresolved', 'add', '-', '--root', root], 'docs: the README line a review had met no longer holds'],
    [['step', 'clear', '--root', root]],
  ];
  for (const [argv, input] of steps) {
    const r = spawn(dir, argv, input);
    assert.strictEqual(r.status, 0, `fixture ${argv.join(' ')}: ${r.stderr}`);
  }
}, 'scope-docs-restart-');

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

// A fresh copy of the fixture: its run root, and the CLI run in it.
const fresh = () => {
  const repo = copyFixture(template(), 'scope-docs-restart-case-');
  made.push(repo);
  const root = path.join(repo, '.superdev', 'scopes', 'demo');
  return { repo, root, sc: (argv) => spawn(repo, argv) };
};
const claims = (root) => fs.readFileSync(path.join(root, 'trace.log'), 'utf8').split('\n').filter((l) => / ledger docs restart$/.test(l)).length;

test('The #760 trace: the first call claims the restart and prints started; a second call prints spent.', () => {
  const { root, sc } = fresh();
  const first = sc(['docs', 'restart', '--root', root]);
  assert.strictEqual(first.status, 0, first.stderr);
  assert.strictEqual(first.stdout.trim(), 'started');
  const second = sc(['docs', 'restart', '--root', root]);
  assert.strictEqual(second.status, 0, second.stderr);
  assert.strictEqual(second.stdout.trim(), 'spent');
  assert.strictEqual(claims(root), 1, 'the second call appends no claim');
});

test('Started appends exactly one claim line and reseals the digest, so the next writing verb finds no outside edit.', () => {
  const { root, sc } = fresh();
  const before = fs.readFileSync(path.join(root, 'trace.log'), 'utf8');
  assert.strictEqual(sc(['docs', 'restart', '--root', root]).stdout.trim(), 'started');
  const after = fs.readFileSync(path.join(root, 'trace.log'), 'utf8');
  assert.ok(after.startsWith(before), 'the claim is an append');
  assert.match(after.slice(before.length), /^\S+ scope main ledger docs restart\n$/, 'exactly one claim line');
  const next = sc(['step', 'set', 'review', '--root', root]);
  assert.strictEqual(next.status, 0, next.stderr);
  assert.strictEqual(next.stderr, '', 'no tamper warning after the claim');
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'trace.log'), 'utf8'), / tamper /, 'no tamper line');
});

test('A trace edited outside scope.js prints spent: checkRun records its tamper line, and no claim is appended.', () => {
  const { root, sc } = fresh();
  fs.appendFileSync(path.join(root, 'trace.log'), '2026-12-05T00:00:00.000Z scope main ledger step clear\n');
  const r = sc(['docs', 'restart', '--root', root]);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout.trim(), 'spent');
  assert.match(fs.readFileSync(path.join(root, 'trace.log'), 'utf8'), / tamper trace\.log\n/, 'checkRun recorded the tamper line');
  assert.strictEqual(claims(root), 0);
});

test('A trace that already carries a tamper trace.log line prints spent, even sealed again.', () => {
  const { root, sc } = fresh();
  fs.appendFileSync(path.join(root, 'trace.log'), 'x\n');
  sc(['step', 'set', 'document', '--root', root]); // a writing verb records the tamper line and reseals
  const r = sc(['docs', 'restart', '--root', root]);
  assert.strictEqual(r.stdout.trim(), 'spent');
  assert.strictEqual(claims(root), 0);
});

test('An empty, absent, or unreadable trace prints spent and appends no claim.', () => {
  for (const [name, spoil] of [
    ['empty', (f) => fs.writeFileSync(f, '')],
    ['absent', (f) => fs.rmSync(f)],
    ['unreadable', (f) => { fs.rmSync(f); fs.mkdirSync(f); }],
  ]) {
    const { root, sc } = fresh();
    const trace = path.join(root, 'trace.log');
    spoil(trace);
    const r = sc(['docs', 'restart', '--root', root]);
    assert.strictEqual(r.status, 0, `${name}: ${r.stderr}`);
    assert.strictEqual(r.stdout.trim(), 'spent', name);
    if (fs.statSync(trace, { throwIfNoEntry: false })?.isFile()) assert.strictEqual(claims(root), 0, name);
  }
});

test('An extra argument or a missing --root is refused with exit 1, writing nothing.', () => {
  const { root, sc } = fresh();
  const trace = fs.readFileSync(path.join(root, 'trace.log'));
  const extra = sc(['docs', 'restart', 'now', '--root', root]);
  assert.strictEqual(extra.status, 1);
  assert.match(extra.stderr, /docs restart: unrecognized argument "now"/);
  const noRoot = sc(['docs', 'restart']);
  assert.strictEqual(noRoot.status, 1);
  assert.match(noRoot.stderr, /--root/);
  assert.deepStrictEqual(fs.readFileSync(path.join(root, 'trace.log')), trace, 'the trace is unchanged');
});
