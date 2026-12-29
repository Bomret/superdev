'use strict';

// Suite for `scope.js fetch-run` (ADR 0354, INV-0009): a run adopted on another machine gets its branches from the remote,
// and a first start names the slice branches the remote already holds.
// Real git repositories and a real bare remote throughout, copied from one template for each case. `f.a` is the first
// machine's clone, and `machineB` makes the second one.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { scopePath, writeOperatorConfig } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');
const { fakeGit } = require('./fake-git');

const SCOPE = 'move-me';
const BRANCH = `feat/${SCOPE}`;
const INTEGRATION = `integration/${SCOPE}`;
const slice = (id, scope = SCOPE) => `slice/${scope}/${id}`;
const WIP = 'Work in progress: this commit finishes no slice.';
const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const tip = (cwd, branch) => {
  const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};
function identify(repo) {
  for (const [key, value] of [['user.email', 'test@example.com'], ['user.name', 'test']]) git(['config', key, value], repo);
  fs.appendFileSync(path.join(repo, '.git', 'info', 'exclude'), '.superdev/\n.gitignore\n');
}
function commit(tree, file, message = `feat: ${file}`) {
  fs.writeFileSync(path.join(tree, file), `${file}\n`);
  git(['add', '.'], tree);
  git(['commit', '-q', '-m', message], tree);
  return git(['rev-parse', 'HEAD'], tree);
}
// Commits `file` on `branch`, cut from `from` where given, and leaves the clone on main.
function commitOn(repo, branch, file, { from, message } = {}) {
  git(['checkout', '-q', ...(from ? ['-B', branch, from] : [branch])], repo);
  const sha = commit(repo, file, message);
  git(['checkout', '-q', 'main'], repo);
  return sha;
}

// Machine A stopped in the middle of slice 02: 01 landed on the scope branch, 02 ends on a work-in-progress commit, and 03
// has not started. Every branch is on the remote, as a handover leaves it.
const template = templateOnce((dir) => {
  const a = path.join(dir, 'a');
  fs.mkdirSync(a);
  git(['init', '-q', '--bare', '-b', 'main', path.join(dir, 'origin')], dir);
  git(['init', '-q', '-b', 'main'], a);
  identify(a);
  git(['remote', 'add', 'origin', path.join(dir, 'origin')], a);
  commit(a, 'README.md');
  commitOn(a, BRANCH, 'design.md', { from: 'main' });
  commitOn(a, slice('01'), '01.md', { from: BRANCH });
  git(['checkout', '-q', BRANCH], a);
  git(['merge', '-q', '--no-ff', '-m', `feat: merge\n\nMerged slice: ${slice('01')}`, slice('01')], a);
  git(['branch', '-q', '-D', slice('01')], a);
  git(['checkout', '-q', 'main'], a);
  commitOn(a, slice('02'), '02-first.md', { from: BRANCH });
  commitOn(a, slice('02'), '02-wip.md', { message: `feat: half of it\n\n${WIP}` });
  git(['push', '-q', 'origin', '--all'], a);
}, 'scope-fetch-run-template-');

const ROWS = { '01': 'merged', '02': 'in-progress', '03': 'todo' };
function fixture() {
  const copy = copyFixture(template(), 'scope-fetch-run-');
  made.push(copy);
  const f = { copy, a: path.join(copy, 'a'), origin: path.join(copy, 'origin') };
  git(['remote', 'set-url', 'origin', f.origin], f.a);
  return f;
}
const cli = (cwd, args, { input = '', env = process.env } = {}) =>
  spawnDecided(process.execPath, [scopePath, ...args], { cwd, encoding: 'utf8', input, env }, `scope.js ${args[0]}`);

// The anchor body machine A published last, its slice table holding `rows`.
const published = (rows = ROWS, stage = 'implementing') => ['## Run state', '<!-- scope-run-state -->', '',
  `**Stage:** ${stage}`, `**Branch:** ${BRANCH}`, '**Anchor:** #1 — move', '',
  '| id | issue | title | type | depends-on | status | range |', '|---|---|---|---|---|---|---|',
  ...Object.entries(rows).map(([id, status]) => `| ${id} | #${Number(id) || 9} | t | behavior | — | ${status} | — |`), '',
  '<!-- /scope-run-state -->', ''].join('\n');

// A second clone with the published run adopted in it. `clone` holds further `git clone` arguments.
function machineB(f, { rows, clone = [], stage } = {}) {
  const b = path.join(f.copy, 'b');
  git(['clone', '-q', ...clone, `file://${f.origin}`, b], f.copy);
  identify(b);
  const root = path.join(b, '.superdev', 'scopes', SCOPE);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), '- [ ] The fixture run is done\n');
  const adopted = cli(b, ['adopt', '--root', root], { input: published(rows, stage) });
  assert.strictEqual(adopted.status, 0, adopted.stderr);
  return { b, root };
}
function fetchRun({ b, root }, { env, args = [], remote = 'origin' } = {}) {
  const r = cli(b, ['fetch-run', '--root', root, '--remote', remote, ...args], { env });
  return { status: r.status, out: r.stdout, err: r.stderr, lines: r.stdout.split('\n').filter(Boolean) };
}
const branches = (cwd) => git(['for-each-ref', '--format=%(refname:short) %(objectname)', 'refs/heads'], cwd).split('\n').filter((l) => !l.startsWith('main '));
const record = (m) => {
  const file = path.join(m.root, 'pushed-tips.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
};
const ledger = (m) => fs.readFileSync(path.join(m.root, 'ledger.md'), 'utf8');

for (const [name, clone] of [['full-clone', []], ['single-branch', ['--single-branch', '--branch', 'main']]]) {
  test(`#resume-${name}: a second clone gets the scope branch and the open slice branch with its work-in-progress commit, and records the slice tip as built on.`, () => {
    const f = fixture();
    const m = machineB(f, { clone });
    const r = fetchRun(m);
    assert.strictEqual(r.status, 0, r.out + r.err);
    const [scope, open] = [BRANCH, slice('02')].map((b) => tip(f.a, b));
    assert.deepStrictEqual(r.lines, [`created ${BRANCH} ${scope}`, `created ${slice('02')} ${open}`]);
    assert.deepStrictEqual(branches(m.b), [`${BRANCH} ${scope}`, `${slice('02')} ${open}`]);
    assert.ok(git(['log', '-1', '--format=%B', slice('02')], m.b).includes(WIP));
    assert.deepStrictEqual(record(m), { [slice('02')]: [open] });
    // The recorded tip lets this machine replace the slice branch it now builds on.
    git(['checkout', '-q', slice('02')], m.b);
    git(['commit', '-q', '--amend', '-m', 'feat: all of it'], m.b);
    const pushed = cli(m.b, ['handover', '--root', m.root, '--remote', 'origin', '--base', 'main']);
    assert.ok(pushed.stdout.includes(`overwritten ${slice('02')}\n`), pushed.stdout + pushed.stderr);
  });
}

// A run root is changed by a stop in nothing: the ledger, the branches, and the record of slice tips stand as they were.
function unchanged(m, before) {
  assert.deepStrictEqual({ ledger: ledger(m), branches: branches(m.b), record: record(m) }, before);
}
const state = (m) => ({ ledger: ledger(m), branches: branches(m.b), record: record(m) });

for (const [name, set, word] of [
  ['unreachable', (m) => git(['remote', 'set-url', 'origin', 'https://user:SECRET@127.0.0.1:1/r.git'], m.b), 'unreachable'],
  ['listing-timed-out', (m) => {
    writeOperatorConfig(m.b, { 'code-host': { pushTimeoutMs: 500 } });
    git(['config', 'remote.origin.uploadpack', 'sleep 900;'], m.b);
  }, 'timed-out'],
  ['listing-killed', () => fakeGit({ match: '^ls-remote' }).env, 'timed-out'],
  ['fetch-killed', () => fakeGit({ match: '^fetch' }).env, 'timed-out'],
  ['fetch-refused', (m, f) => fs.rmSync(path.join(f.origin, 'objects'), { recursive: true }), 'unreachable'],
]) {
  test(`#stop-${name}: the call exits 3 and names no address, no branch and no row changed, and the next call still finds the fetch pending.`, () => {
    const f = fixture();
    const m = machineB(f);
    const before = state(m);
    const r = fetchRun(m, { env: set(m, f) });
    assert.strictEqual(r.status, 3, r.out + r.err);
    assert.strictEqual(r.lines[0], `${word} origin`, r.out);
    assert.doesNotMatch(r.out + r.err, /SECRET|127\.0\.0\.1/);
    unchanged(m, before);
    assert.ok(fs.existsSync(path.join(m.root, 'fetch-pending')));
  });
}

test('#stop-local-read: a local read a signal ended is no verdict, and no branch changed.', () => {
  const f = fixture();
  const m = machineB(f);
  const before = state(m);
  const r = fetchRun(m, { env: fakeGit({ match: '^for-each-ref' }).env });
  assert.strictEqual(r.status, 1, r.out + r.err);
  assert.match(r.err, /^git for-each-ref was ended by signal SIGKILL/);
  unchanged(m, before);
});

test('#pending: an adopt leaves the fetch pending, and a clean fetch-run ends that.', () => {
  const m = machineB(fixture());
  assert.ok(fs.existsSync(path.join(m.root, 'fetch-pending')));
  assert.strictEqual(fetchRun(m).status, 0);
  assert.ok(!fs.existsSync(path.join(m.root, 'fetch-pending')));
});
