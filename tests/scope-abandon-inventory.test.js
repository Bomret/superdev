'use strict';

// Suite for `scope.js abandon` (ADR 0288, INV-0211, INV-0009), one topic: the items a run owns, the marks that show lost
// work, and the token that hashes the item lines (`scope.js abandon inventory`). `tests/scope-abandon-setup.js` builds the
// fixtures.

const { test } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { SCOPE, BRANCH, git, commit, fixture, inv, find, abandonCall, shimEnv, unreadableDoc, apply } = require('./scope-abandon-setup');

test('the inventory lists every item with its tip and marks the dirty tree, the uncontained branches, and the staged pages', () => {
  const f = fixture();
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  const sliceTip = (id) => git(['rev-parse', `refs/heads/slice/${SCOPE}/${id}`], f.repo);
  const scopeTip = git(['rev-parse', `refs/heads/${BRANCH}`], f.repo);
  const w01 = find(r, 'worktree', 'slicetrees/01');
  assert.ok(w01.includes('dirty'), 'slicetree 01 is dirty');
  assert.ok(w01.some((m) => m.startsWith('status=')));
  assert.ok(!find(r, 'worktree', 'slicetrees/02').includes('dirty'));
  assert.strictEqual(find(r, 'worktree', 'scopetree')[2], scopeTip);
  assert.deepStrictEqual(find(r, 'slice-branch', '/01').slice(2), [sliceTip('01'), 'uncontained 2', 'loss']);
  assert.strictEqual(find(r, 'slice-branch', '/02')[2], sliceTip('02'));
  assert.deepStrictEqual(find(r, 'scope-branch').slice(2), [scopeTip, 'uncontained 1']);
  assert.deepStrictEqual(find(r, 'scope-tracking').slice(2), [scopeTip, 'uncontained 1']);
  assert.deepStrictEqual(find(r, 'scope-remote').slice(1), ['origin refs/heads/feat/demo', scopeTip, 'uncontained 1']);
  assert.ok(!r.out.includes('run-state') && !r.out.includes('refs/superdev'), r.out);
  assert.deepStrictEqual(find(r, 'kb-pending').slice(3), ['pages=1', 'loss']);
  assert.deepStrictEqual(r.items[r.items.length - 1].slice(0, 2), ['run-root', fs.realpathSync(f.root)]);
  assert.ok(r.items.findIndex((i) => i[0] === 'worktree') < r.items.findIndex((i) => i[0] === 'slice-branch'), 'worktrees print first');
  assert.ok(r.items.findIndex((i) => i[1].endsWith('scopetree')) > r.items.findIndex((i) => i[1].endsWith('slicetrees/02')), 'the scopetree follows the slicetrees');
});

test('a remote scope branch ahead of the local one is listed with its own tip and its own uncontained count', () => {
  const f = fixture();
  const other = path.join(f.copy, 'other');
  git(['clone', '-q', f.origin, other], f.copy);
  git(['config', 'user.email', 't@example.com'], other);
  git(['config', 'user.name', 't'], other);
  git(['checkout', '-q', BRANCH], other);
  commit(other, 'a.md', 'a\n', 'feat: a');
  const ahead = commit(other, 'b.md', 'b\n', 'feat: b');
  git(['push', '-q', 'origin', BRANCH], other);
  git(['fetch', '-q', 'origin'], f.repo);
  const r = inv(f);
  assert.deepStrictEqual(find(r, 'scope-remote').slice(2), [ahead, 'uncontained 3']);
  assert.strictEqual(find(r, 'scope-branch')[3], 'uncontained 1');
});

test('a remote tip whose commits are not fetched is marked unknown', () => {
  const f = fixture();
  const other = path.join(f.copy, 'other');
  git(['clone', '-q', f.origin, other], f.copy);
  git(['config', 'user.email', 't@example.com'], other);
  git(['config', 'user.name', 't'], other);
  git(['checkout', '-q', BRANCH], other);
  commit(other, 'a.md', 'a\n', 'feat: a');
  git(['push', '-q', 'origin', BRANCH], other);
  const r = inv(f);
  assert.match(find(r, 'scope-remote')[3], /^unknown /);
});

test('two inventories of an unchanged repository print the same token', () => {
  const f = fixture();
  assert.strictEqual(inv(f).token, inv(f).token);
  assert.match(inv(f).token, /^[0-9a-f]{64}$/);
});

test('a new commit on a listed branch, a new untracked file, or a new slice branch changes the token', () => {
  const f = fixture();
  const t0 = inv(f).token;
  commit(path.join(f.root, 'slicetrees', '02'), 'more.md', 'm\n', 'feat: more');
  const t1 = inv(f).token;
  assert.notStrictEqual(t1, t0);
  fs.writeFileSync(path.join(f.root, 'slicetrees', '01', 'second.txt'), 's\n');
  const t2 = inv(f).token;
  assert.notStrictEqual(t2, t1);
  git(['branch', `slice/${SCOPE}/03`, 'main'], f.repo);
  assert.notStrictEqual(inv(f).token, t2);
});

test('a further edit to an already modified tracked file changes the token', () => {
  const f = fixture();
  const file = path.join(f.root, 'slicetrees', '01', 'slice-01.md');
  fs.writeFileSync(file, 'edit one\n');
  const t1 = inv(f).token;
  fs.writeFileSync(file, 'edit two\n');
  assert.notStrictEqual(inv(f).token, t1);
});

test('new content in an already listed untracked file changes the token', () => {
  const f = fixture();
  const t0 = inv(f).token;
  fs.writeFileSync(path.join(f.root, 'slicetrees', '01', 'untracked.txt'), 'changed\n');
  assert.notStrictEqual(inv(f).token, t0);
});

test('a deleted tracked file is inventoried as dirty', () => {
  const f = fixture();
  fs.rmSync(path.join(f.root, 'slicetrees', '01', 'slice-01.md'));
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.ok(find(r, 'worktree', 'slicetrees/01').includes('dirty'));
});

test('drafts and the capture patch are listed with their content hash', () => {
  const f = fixture();
  const sd = path.join(f.repo, '.superdev');
  for (const n of [`dod-draft-${SCOPE}.md`, `slice-draft-${SCOPE}.md`, `captures-${SCOPE}.patch`]) fs.writeFileSync(path.join(sd, n), `${n}\n`);
  const r = inv(f);
  for (const n of [`dod-draft-${SCOPE}.md`, `slice-draft-${SCOPE}.md`, `captures-${SCOPE}.patch`]) {
    const item = find(r, 'file', n);
    assert.ok(item, n);
    assert.strictEqual(item[2], crypto.createHash('sha256').update(`${n}\n`).digest('hex').slice(0, 16));
  }
});

test('the scope branch checked out in the main working tree is listed kept-checked-out', () => {
  const f = fixture();
  git(['worktree', 'remove', '--force', f.scopetree], f.repo);
  git(['checkout', '-q', BRANCH], f.repo);
  const r = inv(f);
  assert.ok(find(r, 'scope-branch').includes('kept-checked-out'));
});

test('an unreachable remote marks the remote branch unknown, and the inventory completes', () => {
  const f = fixture();
  git(['remote', 'set-url', 'origin', path.join(f.copy, 'no-such-remote')], f.repo);
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.match(find(r, 'scope-remote')[3], /^unknown /);
  assert.ok(r.token);
});

test('a branch of the run checked out in the main working tree is listed kept-checked-out', () => {
  const f = fixture();
  git(['branch', `slice/${SCOPE}/03`, 'main'], f.repo);
  git(['checkout', '-q', `slice/${SCOPE}/03`], f.repo);
  const r = inv(f);
  assert.ok(find(r, 'slice-branch', '/03').includes('kept-checked-out'));
  assert.ok(!find(r, 'slice-branch', '/01').includes('kept-checked-out'));
});

test('staged pages inside a listed worktree are marked as loss', () => {
  const f = fixture();
  const dir = path.join(f.root, 'slicetrees', '02', '.superdev', 'kb-pending', 'x');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'p.md'), 'p\n');
  const r = inv(f);
  assert.deepStrictEqual(find(r, 'kb-staged').slice(3), ['pages=1', 'loss']);
});

test('a stale worktree registration is listed as stale', () => {
  const f = fixture();
  fs.rmSync(path.join(f.root, 'slicetrees', '02'), { recursive: true });
  const r = inv(f);
  assert.ok(find(r, 'worktree', 'slicetrees/02').includes('stale'));
});

test('a directory under the run root that git no longer registers is listed with its files as loss before the run root', () => {
  const f = fixture();
  fs.writeFileSync(path.join(f.scopetree, 'left.txt'), 'left\n');
  fs.rmSync(path.join(f.scopetree, '.git'));
  git(['worktree', 'prune'], f.repo);
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  const item = find(r, 'unregistered-tree', 'scopetree');
  assert.ok(item, r.out);
  assert.deepStrictEqual(item.slice(3), ['files=4', 'loss'], 'README.md, docs/agents/code-management.md, scope.md, left.txt');
  assert.ok(!find(r, 'worktree', 'scopetree'));
  assert.strictEqual(r.items[r.items.length - 2][0], 'unregistered-tree');
});

test('the Merge stamp beside a staged page counts as no page in the inventory', () => {
  const f = fixture();
  fs.writeFileSync(path.join(f.repo, '.superdev', 'kb-pending', SCOPE, '.merge-stamp'), 'a'.repeat(40) + '\n');
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(find(r, 'kb-pending').slice(3), ['pages=1', 'loss']);
});

test('a local scope branch whose read fails with a non-1 exit is listed unknown, not dropped', () => {
  const f = fixture();
  const env = shimEnv(f, `case "$*" in rev-parse*"refs/heads/${BRANCH}"*) echo corrupt >&2; exit 128;; esac`);
  const r = abandonCall(f, 'inventory', ['--root', f.root, '--base', 'main', '--remote', 'origin'], { env });
  const item = find(r, 'scope-branch');
  assert.ok(item, r.out);
  assert.ok(item.slice(3).some((m) => m.startsWith('unknown')), r.out);
});

test('work committed or edited inside a nested repository moves the token', () => {
  const f = fixture();
  const nested = path.join(f.scopetree, 'nested');
  fs.mkdirSync(nested);
  const ng = (args) => git(['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], nested);
  ng(['init', '-q']);
  fs.writeFileSync(path.join(nested, 'a.txt'), '1\n');
  ng(['add', '.']);
  ng(['commit', '-q', '-m', 'one']);
  const t0 = inv(f).token;
  assert.strictEqual(inv(f).token, t0);
  fs.writeFileSync(path.join(nested, 'a.txt'), '2\n');
  const t1 = inv(f).token;
  assert.notStrictEqual(t1, t0, 'an edit to a tracked file inside the nested repository');
  ng(['commit', '-q', '-am', 'two']);
  const t2 = inv(f).token;
  assert.notStrictEqual(t2, t1, 'a commit inside the nested repository');
  assert.notStrictEqual(t2, t0);
  fs.writeFileSync(path.join(nested, 'b.txt'), 'x\n');
  const t3 = inv(f).token;
  fs.writeFileSync(path.join(nested, 'b.txt'), 'y\n');
  assert.notStrictEqual(inv(f).token, t3, 'an edit to an untracked file inside the nested repository');
});

test('a nested repository whose HEAD read fails marks the tree unknown, and an unborn HEAD that gains a commit moves the token', () => {
  const f = fixture();
  const nested = path.join(f.scopetree, 'nested');
  fs.mkdirSync(nested);
  const ng = (args) => git(['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], nested);
  ng(['init', '-q']);
  fs.writeFileSync(path.join(nested, 'a.txt'), '1\n');
  const unborn = inv(f).token;
  ng(['add', '.']);
  ng(['commit', '-q', '-m', 'first']);
  assert.notStrictEqual(inv(f).token, unborn, 'the first commit of an unborn nested repository');
  const env = shimEnv(f, 'case "$(pwd)" in */nested) if [ "$1" = rev-parse ]; then echo boom >&2; exit 128; fi;; esac');
  const r = abandonCall(f, 'inventory', ['--root', f.root, '--base', 'main', '--remote', 'origin'], { env });
  const item = r.items.find((i) => i[0] === 'worktree' && i[1].endsWith('scopetree'));
  assert.ok(item.some((m) => m.startsWith('unknown')), r.out);
});

test('with an explicit --remote an unreadable code-management.md still inventories, and reports nothing about the document', () => {
  const f = fixture();
  unreadableDoc(f);
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.ok(find(r, 'scope-remote', 'origin'), 'the explicit remote is read');
  assert.doesNotMatch(r.out, /code-management|run-state/, r.out);
});

test('a branch name prints in the inventory with no control or invisible character', () => {
  const f = fixture();
  git(['branch', `slice/${SCOPE}/x\u009b\u200by`, BRANCH], f.repo);
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.ok(find(r, 'slice-branch', `slice/${SCOPE}/x\\u{9b}\\u{200b}y`), r.out);
  assert.doesNotMatch(r.out, /[\u009b\u200b]/);
  const a = apply(f, r.token);
  assert.ok(a.out.includes(`x\\u{9b}\\u{200b}y`), a.out + a.err);
  assert.doesNotMatch(a.out, /[\u009b\u200b]/);
});
