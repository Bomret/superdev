'use strict';

// Suite for the setup of an inline run (ADR 0369): the git commands `references/inline-offramp.md` and
// `references/inline-run.md` state, taken from their fenced blocks and the removal's inline listings, and the
// `scope.js` verbs in the order the setup names them. Each case runs them over its own copy of one fixture repository
// with a real bare remote.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { copyFixture, templateOnce } = require('./fixture-git');
const { scopePath } = require('./scope-setup');

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const write = (dir, files) => {
  for (const [name, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), body);
  }
};
const commit = (dir, msg) => {
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', msg);
};

// The two listings that gate the removal, from the inline code spans of its paragraph, each `<name>` filled.
const listings = (values) => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'plugin', 'references', 'inline-run.md'), 'utf8');
  const lead = text.split('\n').find((l) => l.startsWith('**Remove the inline worktree.**'));
  const spans = [...lead.matchAll(/`(git -C [^`]*diff-tree[^`]*)`/g)].map((m) => m[1]);
  assert.strictEqual(spans.length, 2, 'the removal states its two listings');
  return spans.map((s) => s.replace(/<([a-z-]+)>/g, (whole, name) => {
    assert.ok(name in values, `no value for ${whole}`);
    return `'${values[name]}'`;
  }));
};

// The commands of the first `sh` fence below `lead` in a shipped reference, each `<name>` filled from `values`.
const commands = (rel, lead, values) => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'plugin', 'references', rel), 'utf8');
  const at = text.indexOf(lead);
  assert.ok(at >= 0, `${rel} holds ${lead}`);
  const fence = /```sh\n([\s\S]*?)```/.exec(text.slice(at));
  assert.ok(fence, `${rel} ${lead} states its commands`);
  return fence[1].replace(/<([a-z-]+)>(\.\.\.)?/g, (whole, name) => {
    assert.ok(name in values, `${rel} ${lead}: no value for ${whole}`);
    return [].concat(values[name]).map((v) => `'${v}'`).join(' ');
  }).replaceAll('${CLAUDE_PLUGIN_ROOT}', path.join(__dirname, '..', 'plugin'));
};
const sh = (cwd, script) => spawnSync('sh', ['-ec', script], { cwd, encoding: 'utf8' });
const ok = (r, what) => {
  assert.strictEqual(r.status, 0, `${what}: ${r.stdout}${r.stderr}`);
  return r.stdout.trim();
};

const template = templateOnce((dir) => {
  const repo = path.join(dir, 'repo');
  const origin = path.join(dir, 'origin');
  fs.mkdirSync(repo);
  fs.mkdirSync(origin);
  git(origin, 'init', '-q', '--bare', '-b', 'main');
  git(repo, 'init', '-q', '-b', 'main');
  git(repo, 'config', 'user.email', 'test@example.com');
  git(repo, 'config', 'user.name', 'test');
  // The setup's patch must survive a configuration that changes what `git diff` prints.
  git(repo, 'config', 'diff.noprefix', 'true');
  git(repo, 'config', 'apply.whitespace', 'fix');
  write(repo, {
    '.gitignore': '.superdev/\ndeps/\n*.log\n',
    'committed.txt': 'one\n', 'edited.txt': 'one\n', 'deleted.txt': 'one\n', 'old-name.txt': 'one\ntwo\nthree\n',
  });
  commit(repo, 'init');
  git(repo, 'remote', 'add', 'origin', origin);
  git(repo, 'push', '-q', 'origin', 'main');
  // The operator stands on a branch of their own, ahead of base.
  git(repo, 'switch', '-q', '-c', 'operator-work');
  write(repo, { 'operator.txt': 'theirs\n' });
  commit(repo, 'operator work');
}, 'scope-inline-run-template-');

// Inline work of every kind, in its own worktree: committed, uncommitted, new, deleted, renamed, staged, and left out.
function fixture() {
  const copy = copyFixture(template(), 'scope-inline-run-');
  made.push(copy);
  const repo = path.join(copy, 'repo');
  git(repo, 'remote', 'set-url', 'origin', path.join(copy, 'origin'));
  const tree = path.join(repo, '.superdev', 'inline', 'small');
  git(repo, 'worktree', 'add', '-q', '-b', 'inline/small', tree, 'HEAD');
  const cut = git(tree, 'rev-parse', 'HEAD');
  write(tree, { 'committed.txt': 'two\n' });
  commit(tree, 'inline commit');
  write(tree, {
    'edited.txt': 'two  \n', 'new dir/new.txt': 'new\n', 'blob.bin': Buffer.from([0, 1, 2, 0, 255]),
    'forced.log': 'wanted\n', '.env': 'SECRET=1\n', 'deps/a/x.js': 'x\n',
  });
  fs.rmSync(path.join(tree, 'deleted.txt'));
  git(tree, 'mv', 'old-name.txt', 'new-name.txt');
  git(tree, 'add', '-f', 'forced.log');
  const runRoot = path.join(repo, '.superdev', 'scopes', 'small');
  const values = {
    main: repo, tree, branch: 'inline/small', cut, index: path.join(copy, 'index'), patch: path.join(copy, 'patch'),
    'run-root': runRoot, 'scope-branch': 'fix/small', file: ['new dir/new.txt', 'blob.bin', 'forced.log', 'new-name.txt'],
  };
  return { repo, tree, runRoot, scopetree: path.join(runRoot, 'scopetree'), values };
}

const scope = (f, args, input) => spawnSync(process.execPath, [scopePath, ...args], { cwd: f.repo, input, encoding: 'utf8' });
const open = (f) => scope(f, ['open', 'fix/small', '--base', 'main', '--remote', 'origin', '--session', 's1']);
const content = (f) => {
  const listed = ok(sh(f.repo, commands('inline-offramp.md', '**The listing.**', f.values)), 'the listing');
  f.values.content = ok(sh(f.repo, commands('inline-offramp.md', '**The content.**', f.values)), 'the content').split('\n').pop();
  return listed.split('\n');
};
const INLINE = ['blob.bin', 'committed.txt', 'deleted.txt', 'edited.txt', 'forced.log', 'new dir/new.txt', 'new-name.txt', 'old-name.txt'];

test('The setup puts every change of the inline work, and nothing else, on a branch cut from base, and the landed slice reads as merged.', () => {
  const f = fixture();
  const status = git(f.tree, 'status', '--porcelain');
  const listed = content(f);
  for (const name of ['.env', 'new dir/new.txt', 'forced.log', 'deps/']) assert.ok(listed.some((l) => l.includes(name)), `the listing names ${name}: ${listed}`);
  assert.ok(!listed.some((l) => l.includes('deps/a')), 'a wholly ignored directory is one entry');
  assert.strictEqual(git(f.tree, 'status', '--porcelain'), status, "the inline worktree's own index is untouched");

  assert.match(ok(open(f), 'open'), /^cut/);
  const start = git(f.scopetree, 'rev-parse', 'HEAD');
  assert.strictEqual(start, git(f.repo, 'rev-parse', 'main'), "the scope branch is cut from base, not from the operator's branch");
  ok(sh(f.repo, commands('inline-run.md', '**Carry the work.**', f.values)), 'the carry');
  fs.writeFileSync(path.join(f.runRoot, 'commit-message'), `fix(small): repair it\n\n#7\n\nCompleted slice: slice/small/01 from ${start}\n`);
  ok(sh(f.repo, commands('inline-run.md', '**Commit the work.**', f.values)), 'the commit');
  assert.deepStrictEqual(git(f.scopetree, 'diff', '--name-only', '--no-renames', start, 'HEAD').split('\n').sort(), INLINE, 'the commit holds the inline changes alone');
  assert.strictEqual(fs.readFileSync(path.join(f.scopetree, 'edited.txt'), 'utf8'), 'two  \n', 'the bytes are kept');
  assert.deepStrictEqual([...fs.readFileSync(path.join(f.scopetree, 'blob.bin'))], [0, 1, 2, 0, 255]);

  const slice = { id: '01', issue: '#7', title: 'Repair it', type: 'behavior', 'depends-on': [], status: 'todo' };
  ok(scope(f, ['init', 'fix/small', 'planned'], JSON.stringify({ anchor: '#7 — Repair it', slices: [slice] })), 'init');
  const tip = git(f.scopetree, 'rev-parse', 'HEAD');
  const landed = ok(scope(f, ['interfaces', '--root', f.runRoot, '--base', 'main']), 'interfaces');
  assert.ok(landed.includes(`merged 01 ${start}..${tip}`), `the slice reads as landed: ${landed}`);

  // A left-out file keeps the worktree, so the removal runs on a tree that holds none.
  fs.rmSync(path.join(f.tree, '.env'));
  const [committed, patched] = listings({ ...f.values, start }).map((c) => ok(sh(f.repo, c), 'a removal listing').split('\n'));
  assert.deepStrictEqual(patched.filter((p) => !committed.includes(p)), [], 'the commit changes every path the patch changes');
  ok(sh(f.repo, commands('inline-run.md', '**Remove the inline worktree.**', f.values)), 'the removal');
  assert.ok(!fs.existsSync(f.tree), 'the inline worktree is gone');
  assert.strictEqual(git(f.repo, 'branch', '--list', 'inline/small'), '', 'the inline branch is gone');
  assert.strictEqual(git(f.repo, 'rev-parse', '--abbrev-ref', 'HEAD'), 'operator-work', "the operator's checkout stays on its branch");
});

test('A patch base cannot take names the conflicting file, and the undo leaves the inline work and no trace of the run.', () => {
  const f = fixture();
  git(f.repo, 'switch', '-q', 'main');
  write(f.repo, { 'edited.txt': 'elsewhere\n' });
  commit(f.repo, 'base moved');
  git(f.repo, 'push', '-q', 'origin', 'main');
  content(f);
  const status = git(f.tree, 'status', '--porcelain');
  assert.match(ok(open(f), 'open'), /^cut/);
  const r = sh(f.repo, commands('inline-run.md', '**Carry the work.**', f.values));
  assert.notStrictEqual(r.status, 0, 'the patch is refused');
  assert.ok(r.stderr.includes('edited.txt'), `the conflicting file is named: ${r.stderr}`);
  ok(sh(f.repo, commands('inline-run.md', '**The undo.**', f.values)), 'the undo');
  assert.ok(!fs.existsSync(f.runRoot), 'no run root stays');
  assert.strictEqual(git(f.repo, 'branch', '--list', 'fix/small'), '', 'no scope branch stays');
  assert.strictEqual(git(f.tree, 'status', '--porcelain'), status, 'the inline worktree stays as it was');
});
test('The listing prints a new non-ASCII file under the name The content takes.', () => {
  const f = fixture();
  write(f.tree, { 'né.txt': 'new\n' });
  f.values.file = [...f.values.file, 'né.txt'];
  assert.ok(content(f).includes('né.txt'), 'the listing prints the name as it is');
});


test('A setup that dies right after the run opens holds the scope name until the stated undo clears it.', () => {
  const f = fixture();
  content(f);
  const status = git(f.tree, 'status', '--porcelain');
  assert.match(ok(open(f), 'open'), /^cut/);
  const again = () => scope(f, ['open', 'fix/small', '--base', 'main', '--remote', 'origin', '--session', 's2']);
  assert.doesNotMatch(again().stdout, /^(cut|reused)/, 'a later attempt is refused the name');
  ok(sh(f.repo, commands('inline-run.md', '**The undo.**', f.values)), 'the undo');
  assert.ok(!fs.existsSync(f.runRoot), 'no run root stays');
  assert.strictEqual(git(f.repo, 'branch', '--list', 'fix/small'), '', 'no scope branch stays');
  assert.strictEqual(git(f.tree, 'status', '--porcelain'), status, 'the inline worktree stays as it was');
  assert.match(ok(again(), 'open after the undo'), /^cut/);
});

test('A refused commit keeps the changes staged, and the stated commit command lands the slice once the refusal is settled.', () => {
  const f = fixture();
  content(f);
  ok(open(f), 'open');
  const start = git(f.scopetree, 'rev-parse', 'HEAD');
  ok(sh(f.repo, commands('inline-run.md', '**Carry the work.**', f.values)), 'the carry');
  fs.writeFileSync(path.join(f.runRoot, 'commit-message'), `fix(small): repair it\n\nCompleted slice: slice/small/01 from ${start}\n`);
  const hook = path.join(f.repo, '.git', 'hooks', 'pre-commit');
  write(f.repo, { '.git/hooks/pre-commit': '#!/bin/sh\necho refused by the hook >&2\nexit 1\n' });
  fs.chmodSync(hook, 0o755);
  const command = commands('inline-run.md', '**Commit the work.**', f.values);
  const r = sh(f.repo, command);
  assert.ok(r.status !== 0 && r.stderr.includes('refused by the hook'), 'git refuses and says why');
  assert.deepStrictEqual(git(f.scopetree, 'diff', '--cached', '--name-only', '--no-renames').split('\n').sort(), INLINE, 'every change stays staged');
  fs.rmSync(hook);
  ok(sh(f.repo, command), 'the same command');
  assert.ok(git(f.scopetree, 'log', '-1', '--format=%B').includes(`Completed slice: slice/small/01 from ${start}`), 'the completed-slice line survives');
});
