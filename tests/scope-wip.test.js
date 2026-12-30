'use strict';

// Suite for `scope.js wip` and `scope.js wip commit` (ADR 0354): what each worktree of a run has uncommitted, and the
// commit that puts named paths of one of them on its branch as work in progress. Each case runs the real CLI in a child
// process from a copy of one fixture repository, with real worktrees added after the copy.

const { test, after } = require('node:test');
const { copyFixture, templateOnce } = require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { scopePath } = require('./scope-setup');
const { spawnDecided } = require('./spawn-verdict');

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const write = (dir, name, text = `${name}\n`) => {
  fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  fs.writeFileSync(path.join(dir, name), text);
};

const template = templateOnce((dir) => {
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 't');
  git(dir, 'config', 'user.email', 't@example.com');
  for (const name of ['edit.txt', 'gone.txt', 'old name.txt', 'other.txt', '.env']) write(dir, name);
  write(dir, '.gitignore', '.superdev/\n');
  git(dir, 'add', '-A', '-f');
  git(dir, 'commit', '-q', '-m', 'c1');
  git(dir, 'branch', 'feat/demo');
  write(dir, '.superdev/scopes/demo/ledger.md', '# Ledger — demo\n\n**Stage:** implementing\n**Branch:** feat/demo\n');
}, 'scope-wip-');

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

// A run with its scopetree on `branch` and one slicetree, `01`.
function fixture({ branch = 'feat/demo' } = {}) {
  const repo = copyFixture(template(), 'scope-wip-');
  made.push(repo);
  const root = path.join(repo, '.superdev', 'scopes', 'demo');
  if (branch !== 'feat/demo') git(repo, 'branch', branch, 'feat/demo');
  git(repo, 'worktree', 'add', '-q', path.join(root, 'scopetree'), branch);
  git(repo, 'worktree', 'add', '-q', '-b', 'slice/demo/01', path.join(root, 'slicetrees', '01'), 'feat/demo');
  return { repo, root, scopetree: path.join(root, 'scopetree'), slicetree: path.join(root, 'slicetrees', '01') };
}

function scope(f, args, input = '') {
  const r = spawnDecided(process.execPath, [scopePath, ...args], { cwd: f.repo, encoding: 'utf8', input }, `scope.js ${args[0]}`);
  return { status: r.status, out: r.stdout, err: r.stderr, lines: r.stdout.split('\n').filter(Boolean) };
}
const list = (f) => scope(f, ['wip', '--root', f.root]);

const MARK = 'Work in progress: this commit finishes no slice.';
const MESSAGE = `feat(demo): save the unfinished slice\n\n#1\n\n${MARK}\n`;
function commit(f, tree, paths, message = MESSAGE) {
  const file = path.join(f.root, 'message.txt');
  fs.writeFileSync(file, message);
  return scope(f, ['wip', 'commit', '--root', f.root, '--tree', tree, '--message-file', file], paths.map((p) => `${p}\0`).join(''));
}
const head = (cwd) => git(cwd, 'rev-parse', 'HEAD');
// The paths a commit changed, with git's status letter, unquoted.
const committed = (cwd) => execFileSync('git', ['show', '-z', '--no-renames', '--name-status', '--format=', 'HEAD'], { cwd, encoding: 'utf8' })
  .split('\0').filter(Boolean).reduce((all, part, i, parts) => (i % 2 ? [...all, `${parts[i - 1]} ${part}`] : all), []);
const status = (cwd) => execFileSync('git', ['status', '--porcelain', '-z', '--untracked-files=all', '--no-renames'], { cwd, encoding: 'utf8' }).split('\0').filter(Boolean);

test('a commit holds exactly the named edited, deleted, renamed, and new files, and names each change it leaves', () => {
  const f = fixture();
  const t = f.slicetree;
  const before = head(t);
  write(t, 'edit.txt', 'edited\n');
  fs.rmSync(path.join(t, 'gone.txt'));
  git(t, 'mv', 'old name.txt', 'new name.txt');
  for (const name of ['-dash.js', 'größe — ü.js', '*.js', 'dist/out.js']) write(t, name);
  write(t, 'other.txt', 'staged, not named\n');
  git(t, 'add', 'other.txt');
  const r = commit(f, 'slicetrees/01', ['edit.txt', 'gone.txt', 'old name.txt', 'new name.txt', '-dash.js', 'größe — ü.js', '*.js']);
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(r.lines, [`committed slicetrees/01 ${head(t)}`, '  left-out modified other.txt', '  left-out untracked dist/out.js']);
  assert.deepStrictEqual(committed(t).sort(), ['A *.js', 'A -dash.js', 'A größe — ü.js', 'A new name.txt', 'D gone.txt', 'D old name.txt', 'M edit.txt'].sort());
  assert.deepStrictEqual(status(t), ['M  other.txt', '?? dist/out.js'], 'what was not named stays as it was, staged or not');
  assert.strictEqual(git(t, 'rev-parse', 'HEAD^'), before);
  assert.strictEqual(git(t, 'log', '-1', '--format=%B'), MESSAGE.trim());
});

const blocked = [
  ['a detached tree', { detach: true }, 'the tree is detached, not on slice/demo/01'],
  ['a tree on another branch', { on: 'fix/other' }, 'the tree is on fix/other, not on slice/demo/01'],
  ['a tree on a branch with a zero-width character', { on: 'fix/o\u200bther' }, 'the tree is on fix/o\\u{200b}ther, not on slice/demo/01'],
  ['an unfinished merge', { op: ['merge', 'rival'] }, 'an unfinished merge'],
  ['an unfinished cherry-pick', { op: ['cherry-pick', 'rival'] }, 'an unfinished cherry-pick'],
  ['an unfinished revert', { op: ['revert', 'HEAD~1'] }, 'an unfinished revert'],
  ['a cherry-pick of several commits with one concluded by a commit', { op: ['cherry-pick', 'rival', 'main'], conclude: true }, 'an unfinished cherry-pick or revert'],
  ['a revert of several commits with one concluded by a commit', { op: ['revert', 'HEAD~1', 'HEAD'], conclude: true }, 'an unfinished cherry-pick or revert'],
  ['an unfinished rebase', { op: ['rebase', 'rival'] }, 'an unfinished rebase'],
  ['a conflict no operation records', { op: ['merge', '--squash', 'rival'] }, 'unmerged paths'],
];
for (const [name, { detach, on, op, conclude }, reason] of blocked) {
  test(`${name} gets no commit and is named with the reason`, () => {
    const f = fixture();
    const t = f.slicetree;
    if (detach) git(t, 'checkout', '-q', '--detach');
    if (on) git(t, 'checkout', '-q', '-b', on);
    if (op) {
      git(f.repo, 'worktree', 'add', '-q', '-b', 'rival', path.join(f.repo, '.superdev', 'rival'), 'main');
      const rival = path.join(f.repo, '.superdev', 'rival');
      write(rival, 'edit.txt', 'theirs\n');
      git(rival, 'commit', '-qam', 'theirs');
      for (const text of ['ours\n', 'ours again\n']) {
        write(t, 'edit.txt', text);
        git(t, 'commit', '-qam', 'ours');
      }
      spawnSync('git', op, { cwd: t, stdio: 'ignore' });
      if (conclude) {
        write(t, 'edit.txt', 'resolved\n');
        git(t, 'commit', '-qam', 'resolved');
      }
    }
    write(t, 'new.js');
    const before = [head(t), ...status(t)];
    assert.ok(list(f).lines.includes(`blocked slicetrees/01 ${reason}`), list(f).out);
    assert.ok(list(f).lines.includes('  untracked new.js'), 'a blocked tree names its paths too');
    const r = commit(f, 'slicetrees/01', ['new.js']);
    assert.deepStrictEqual([r.status, r.lines], [3, [`blocked slicetrees/01 ${reason}`]], r.err);
    assert.deepStrictEqual([head(t), ...status(t)], before);
  });
}

test('one blocked tree keeps no other tree from being listed', () => {
  const f = fixture();
  git(f.scopetree, 'checkout', '-q', '--detach');
  write(f.slicetree, 'new.js');
  assert.deepStrictEqual(list(f).lines, ['blocked scopetree the tree is detached, not on feat/demo', 'ready slicetrees/01 slice/demo/01', '  untracked new.js']);
});

test('a scopetree the epic keeps on its integration branch commits there', () => {
  const f = fixture({ branch: 'integration/demo' });
  write(f.scopetree, 'batch.js');
  assert.ok(list(f).lines.includes('ready scopetree integration/demo'), list(f).out);
  const r = commit(f, 'scopetree', ['batch.js']);
  assert.strictEqual(r.status, 0, r.err);
  assert.strictEqual(git(f.repo, 'rev-parse', 'integration/demo^'), git(f.repo, 'rev-parse', 'feat/demo'));
});

const hook = (f, name, body) => {
  const dir = path.join(f.repo, '.git', 'hooks');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
};

for (const [name, body, said] of [
  ['pre-commit', 'echo "lint: new.js is unfinished" >&2; exit 1', '  lint: new.js is unfinished'],
  ['commit-msg', 'echo "no ticket in the header"; exit 1', '  no ticket in the header'],
]) {
  test(`a commit the ${name} hook refuses leaves the files and the index as they were, prints the hook's output, and earlier commits still go out`, () => {
    const f = fixture();
    const t = f.slicetree;
    write(t, 'done.js');
    git(t, 'add', 'done.js');
    git(t, 'commit', '-q', '-m', 'feat(demo): an earlier increment');
    const origin = path.join(f.repo, '.superdev', 'origin');
    git(f.repo, 'init', '-q', '--bare', origin);
    git(f.repo, 'remote', 'add', 'origin', origin);
    fs.writeFileSync(path.join(f.root, 'ledger.md'), '# Ledger — demo\n\n**Stage:** implementing\n**Branch:** feat/demo\n\n| id | issue | title | type | depends-on | status |\n|---|---|---|---|---|---|\n| 01 | #1 | first | behavior | — | in-progress |\n');
    hook(f, name, body);
    write(t, 'new.js');
    write(t, 'edit.txt', 'staged\n');
    git(t, 'add', 'edit.txt');
    write(t, 'edit.txt', 'edited again\n');
    const index = () => execFileSync('git', ['ls-files', '--stage'], { cwd: t, encoding: 'utf8' });
    const before = [head(t), index(), ...status(t)];
    const r = commit(f, 'slicetrees/01', ['new.js', 'edit.txt']);
    assert.strictEqual(r.status, 3, r.err);
    assert.deepStrictEqual(r.lines, ['refused slicetrees/01 git commit exited 1', said]);
    assert.deepStrictEqual([head(t), index(), ...status(t)], before);
    assert.strictEqual(fs.readFileSync(path.join(t, 'edit.txt'), 'utf8'), 'edited again\n');
    const pushed = scope(f, ['handover', '--final', '--root', f.root, '--remote', 'origin', '--base', 'main']);
    assert.deepStrictEqual(pushed.lines, ['pushed feat/demo', 'pushed slice/demo/01'], pushed.err);
    assert.strictEqual(git(origin, 'rev-parse', 'slice/demo/01'), head(t));
  });
}

test('a commit ended before it was recorded reads as refused, and one ended after it as committed', () => {
  const f = fixture();
  const t = f.slicetree;
  const before = head(t);
  write(t, 'new.js');
  // The hook's parent is the git that runs the commit.
  hook(f, 'pre-commit', 'kill -TERM $PPID; sleep 1');
  const cut = commit(f, 'slicetrees/01', ['new.js']);
  assert.deepStrictEqual([cut.status, cut.lines[0]], [3, 'refused slicetrees/01 git commit was ended by signal SIGTERM'], cut.err);
  assert.deepStrictEqual([head(t), ...status(t)], [before, '?? new.js']);
  fs.rmSync(path.join(f.repo, '.git', 'hooks', 'pre-commit'));
  hook(f, 'post-commit', 'kill -TERM $PPID; sleep 1');
  const late = commit(f, 'slicetrees/01', ['new.js']);
  assert.deepStrictEqual([late.status, late.lines], [0, [`committed slicetrees/01 ${head(t)}`]], late.err);
  assert.notStrictEqual(head(t), before);
  assert.deepStrictEqual(status(t), []);
});

const CREDENTIALS = ['new/.env', '.env.local', 'prod.env', '.ENVRC', '.npmrc', '.netrc', '.pgpass', '.git-credentials', 'id_rsa', 'deploy/id_ed25519', 'server.pem', 'tls.KEY', 'cert.p12', 'app.keystore',
  'credentials', 'aws-credentials.json', 'secrets.yaml', 'client_secret_1.json', 'service-account.json', 'prod.tfvars', 'home/.ssh/config', '.aws/config'];
test('a new credential or key file is marked in the listing and refused by name, and nothing is committed', () => {
  const f = fixture();
  const t = f.slicetree;
  const before = head(t);
  for (const name of [...CREDENTIALS, 'new.js']) write(t, name);
  // A staged file is as new to the branch as an untracked one.
  git(t, 'add', '-f', 'server.pem');
  const marked = list(f).lines.filter((l) => l.startsWith('  credential ')).map((l) => l.slice('  credential '.length));
  assert.deepStrictEqual(marked.sort(), [...CREDENTIALS].sort());
  for (const name of CREDENTIALS) {
    const r = commit(f, 'slicetrees/01', ['new.js', name]);
    assert.strictEqual(r.status, 1, name);
    assert.ok(r.err.includes(name), r.err);
  }
  assert.strictEqual(head(t), before);
});

test('source with a credential-like name, a template, a public key, and a tracked .env are committed', () => {
  const f = fixture();
  const names = ['src/credentials.js', 'src/secrets.test.ts', '.env.example', 'id_rsa.pub', 'environment.md'];
  for (const name of names) write(f.slicetree, name);
  write(f.slicetree, '.env', 'edited\n');
  const r = commit(f, 'slicetrees/01', [...names, '.env']);
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(committed(f.slicetree).sort(), [...names.map((n) => `A ${n}`), 'M .env'].sort());
});

test('no named path makes no commit', () => {
  const f = fixture();
  const before = head(f.slicetree);
  const r = commit(f, 'slicetrees/01', []);
  assert.deepStrictEqual([r.status, r.lines], [0, ['nothing no path was named']], r.err);
  assert.strictEqual(head(f.slicetree), before);
});

test('named paths that end as the branch holds them make no commit, and join one that holds another change', () => {
  const f = fixture();
  const t = f.slicetree;
  const before = head(t);
  write(t, 'brief.js');
  write(t, 'edit.txt', 'staged\n');
  git(t, 'add', 'brief.js', 'edit.txt');
  fs.rmSync(path.join(t, 'brief.js'));
  write(t, 'edit.txt');
  const state = status(t);
  const r = commit(f, 'slicetrees/01', ['brief.js', 'edit.txt']);
  assert.deepStrictEqual([r.status, r.lines], [0, ['nothing the named paths are as the branch holds them']], r.err);
  assert.deepStrictEqual([head(t), ...status(t)], [before, ...state]);
  write(t, 'new.js');
  const both = commit(f, 'slicetrees/01', ['brief.js', 'edit.txt', 'new.js']);
  assert.deepStrictEqual([both.status, both.lines], [0, [`committed slicetrees/01 ${head(t)}`]], both.err);
  assert.deepStrictEqual(committed(t), ['A new.js']);
});

test('a call that names an unchanged path, a nested repository, an unknown tree, or an unmarked message is refused', () => {
  const f = fixture();
  const t = f.slicetree;
  const before = head(t);
  write(t, 'new.js');
  git(t, 'init', '-q', 'nested');
  write(t, 'nested/a.js');
  fs.mkdirSync(path.join(f.root, 'slicetrees', '02'));
  for (const [tree, paths, message, said] of [
    ['slicetrees/01', ['new.js', 'edit.txt'], MESSAGE, 'edit.txt'],
    ['slicetrees/01', ['new.js', 'nested/'], MESSAGE, 'nested/'],
    ['slicetrees/02', ['new.js'], MESSAGE, 'slicetrees/02'],
    ['slicetrees/01', ['new.js'], 'feat(demo): no marker\n', MARK],
  ]) {
    const r = commit(f, tree, paths, message);
    assert.strictEqual(r.status, 1, r.out + r.err);
    assert.ok(r.err.includes(said) && !r.err.includes('new.js'), r.err);
  }
  assert.deepStrictEqual([head(t), git(f.repo, 'rev-parse', 'HEAD')], [before, git(f.repo, 'rev-parse', 'main')]);
});

test('a path that replaces tracked files is committed only together with each of them', () => {
  const f = fixture();
  const t = f.slicetree;
  write(t, 'dir/one.js');
  git(t, 'add', 'dir/one.js');
  git(t, 'commit', '-q', '-m', 'a tracked directory');
  const before = head(t);
  fs.rmSync(path.join(t, 'gone.txt'));
  write(t, 'gone.txt/new.js');
  fs.rmSync(path.join(t, 'dir'), { recursive: true });
  write(t, 'dir');
  for (const [named, replaced] of [['gone.txt/new.js', 'gone.txt'], ['dir', 'dir/one.js']]) {
    const r = commit(f, 'slicetrees/01', [named]);
    assert.strictEqual(r.status, 1, r.out + r.err);
    assert.ok(r.err.includes(`: ${replaced}: `), r.err);
    assert.strictEqual(head(t), before);
  }
  const r = commit(f, 'slicetrees/01', ['gone.txt/new.js', 'gone.txt', 'dir', 'dir/one.js']);
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(committed(t).sort(), ['A dir', 'A gone.txt/new.js', 'D dir/one.js', 'D gone.txt']);
  assert.deepStrictEqual(status(t), []);
});

test('a path that replaces a tracked file in another letter case is committed only together with it', (tc) => {
  const f = fixture();
  const t = f.slicetree;
  // Where the file system keeps letter case, the two names are two files.
  if (spawnSync('git', ['config', '--get', 'core.ignorecase'], { cwd: t, encoding: 'utf8' }).stdout.trim() !== 'true') return tc.skip('the file system keeps letter case');
  const before = head(t);
  fs.rmSync(path.join(t, 'gone.txt'));
  write(t, 'Gone.txt/new.js');
  const alone = commit(f, 'slicetrees/01', ['Gone.txt/new.js']);
  assert.deepStrictEqual([alone.status, head(t)], [1, before], alone.out + alone.err);
  assert.ok(alone.err.includes(': gone.txt: a named path replaces it'), alone.err);
  const both = commit(f, 'slicetrees/01', ['Gone.txt/new.js', 'gone.txt']);
  assert.strictEqual(both.status, 0, both.err);
  assert.deepStrictEqual(committed(t).sort(), ['A Gone.txt/new.js', 'D gone.txt']);
});

test('a path that replaces a tracked file in another Unicode form is committed only together with it', (tc) => {
  const f = fixture();
  const t = f.slicetree;
  const [composed, decomposed] = ['caf\u00e9', 'cafe\u0301'];
  write(t, `${decomposed}/one.js`);
  // Where the file system keeps the forms apart, the two names are two files.
  if (!fs.existsSync(path.join(t, composed))) return tc.skip('the file system keeps Unicode forms apart');
  // Committed in the decomposed form, as a machine whose file system keeps the forms apart commits it.
  git(t, '-c', 'core.precomposeunicode=false', 'add', `${decomposed}/one.js`);
  git(t, 'commit', '-q', '-m', 'a tracked directory');
  const before = head(t);
  fs.rmSync(path.join(t, decomposed), { recursive: true });
  write(t, composed);
  const alone = commit(f, 'slicetrees/01', [composed]);
  assert.deepStrictEqual([alone.status, head(t)], [1, before], alone.out + alone.err);
  assert.match(alone.err, /a named path replaces it/);
});

test('a named, staged submodule commit is committed also where the submodule is set to be ignored', () => {
  const f = fixture();
  const t = f.slicetree;
  const sub = path.join(t, 'sub');
  git(f.repo, 'init', '-q', '-b', 'main', sub);
  for (const [key, value] of [['user.name', 't'], ['user.email', 't@example.com']]) git(sub, 'config', key, value);
  git(sub, 'commit', '-q', '--allow-empty', '-m', 's1');
  write(t, '.gitmodules', '[submodule "sub"]\n\tpath = sub\n\turl = ./sub\n\tignore = all\n');
  git(t, 'add', '.gitmodules');
  git(t, 'update-index', '--add', '--cacheinfo', `160000,${head(sub)},sub`);
  git(t, 'commit', '-q', '-m', 'add the submodule');
  git(sub, 'commit', '-q', '--allow-empty', '-m', 's2');
  git(t, 'update-index', '--cacheinfo', `160000,${head(sub)},sub`);
  const r = commit(f, 'slicetrees/01', ['sub']);
  assert.deepStrictEqual([r.status, r.lines], [0, [`committed slicetrees/01 ${head(t)}`]], r.out + r.err);
  assert.strictEqual(git(t, 'rev-parse', 'HEAD:sub'), head(sub));
});

test('a staged removal whose file stays on disk commits the removal and leaves the file', () => {
  const f = fixture();
  git(f.slicetree, 'rm', '-q', '--cached', 'edit.txt');
  const r = commit(f, 'slicetrees/01', ['edit.txt']);
  assert.deepStrictEqual(r.lines.slice(1), ['  left-out untracked edit.txt'], r.err);
  assert.deepStrictEqual(committed(f.slicetree), ['D edit.txt']);
});

test('the listing names each worktree of the run, its branch, and each changed path by kind', () => {
  const f = fixture();
  write(f.slicetree, 'edit.txt', 'edited\n');
  fs.rmSync(path.join(f.slicetree, 'gone.txt'));
  git(f.slicetree, 'mv', 'old name.txt', 'new name.txt');
  write(f.slicetree, 'src/größe.js');
  write(f.slicetree, 'tab\there.txt');
  const r = list(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(r.lines, [
    'clean scopetree feat/demo',
    'ready slicetrees/01 slice/demo/01',
    '  modified edit.txt',
    '  deleted gone.txt',
    '  added new name.txt',
    '  deleted old name.txt',
    '  untracked src/größe.js',
    '  untracked "tab\\there.txt"',
  ]);
});
