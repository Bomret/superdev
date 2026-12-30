'use strict';

// Suite for `scope.js abandon` (ADR 0288, INV-0211, INV-0009), one topic: the teardown the token binds (`scope.js abandon
// apply`), and what a changed or failing item keeps. `tests/scope-abandon-setup.js` builds the fixtures.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { scopePath } = require('./scope-setup');
const { spawnDecided } = require('./spawn-verdict');
const { verbAbandon } = require('../plugin/lib/abandon.js');
const { SCOPE, BRANCH, git, commit, fixture, inv, apply, refExists, lineFor, abandonCall, shimEnv } = require('./scope-abandon-setup');

const remoteHas = (f, ref) => git(['ls-remote', f.origin, ref], f.repo) !== '';

const RUN_ARGS = (f) => ['--root', f.root, '--base', 'main', '--remote', 'origin'];

test('#module: the verb\'s module exports the entry `scope.js abandon` calls.', () => {
  assert.strictEqual(typeof verbAbandon, 'function');
});

test('apply with the inventory token removes every item, names each deleted branch with its tip, and the run is no candidate', () => {
  const f = fixture();
  const tips = ['01', '02'].map((id) => git(['rev-parse', `refs/heads/slice/${SCOPE}/${id}`], f.repo));
  const scopeTip = git(['rev-parse', `refs/heads/${BRANCH}`], f.repo);
  fs.writeFileSync(path.join(f.repo, '.superdev', `dod-draft-${SCOPE}.md`), 'draft\n');
  const r = apply(f, inv(f).token);
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.ok(r.lines.includes(`slice-branch deleted slice/${SCOPE}/01 was ${tips[0]}`), r.out);
  assert.ok(r.lines.includes(`slice-branch deleted slice/${SCOPE}/02 was ${tips[1]}`));
  assert.ok(r.lines.includes(`local deleted ${BRANCH} was ${scopeTip}`));
  assert.ok(r.lines.includes(`remote deleted origin ${BRANCH} was ${scopeTip}`));
  assert.ok(lineFor(r, `tracking deleted refs/remotes/origin/${BRANCH}`) || lineFor(r, `tracking gone refs/remotes/origin/${BRANCH}`), r.out); // the remote delete may clear the tracking ref first
  assert.ok(!r.out.includes('run-state'), r.out);
  assert.ok(!r.out.includes(f.origin), 'no line prints the remote URL');
  assert.ok(!fs.existsSync(f.root));
  assert.ok(!fs.existsSync(path.join(f.repo, '.superdev', 'kb-pending', SCOPE)));
  assert.ok(!fs.existsSync(path.join(f.repo, '.superdev', `dod-draft-${SCOPE}.md`)));
  assert.strictEqual(git(['worktree', 'list'], f.repo).split('\n').length, 1);
  for (const ref of [`refs/heads/${BRANCH}`, `refs/remotes/origin/${BRANCH}`, `refs/heads/slice/${SCOPE}/01`, `refs/heads/slice/${SCOPE}/02`]) assert.ok(!refExists(f.repo, ref), ref);
  assert.ok(!remoteHas(f, `refs/heads/${BRANCH}`));
  assert.ok(remoteHas(f, `refs/superdev/${SCOPE}`), 'a ref an earlier release sent stays');
  const cand = spawnSync(process.execPath, [scopePath, 'candidates'], { cwd: f.repo, encoding: 'utf8' });
  assert.ok(!cand.stdout.includes(SCOPE), cand.stdout);
});

test('a token taken before a new commit lands deletes nothing and prints the new inventory', () => {
  const f = fixture();
  const old = inv(f).token;
  commit(f.scopetree, 'more.md', 'more\n', 'feat: more');
  const r = apply(f, old);
  assert.strictEqual(r.status, 3);
  assert.strictEqual(r.lines[0], 'token-mismatch');
  assert.ok(r.lines.some((l) => l.startsWith('token ')) && r.lines.some((l) => l.startsWith('run-root\t')));
  assert.ok(fs.existsSync(f.root));
  assert.ok(refExists(f.repo, `refs/heads/slice/${SCOPE}/01`));
  assert.ok(remoteHas(f, `refs/heads/${BRANCH}`));
});

test('a remote scope branch advanced after the inventory reads kept-moved, keeps its tracking ref and the run root, and exits 4', () => {
  const f = fixture();
  const token = inv(f).token;
  const other = path.join(f.copy, 'other');
  git(['clone', '-q', f.origin, other], f.copy);
  git(['config', 'user.email', 't@example.com'], other);
  git(['config', 'user.name', 't'], other);
  git(['checkout', '-q', BRANCH], other);
  const moved = commit(other, 'late.md', 'late\n', 'feat: late');
  const r = apply(f, token, { hook: `git -C '${other}' push -q origin ${BRANCH}` });
  assert.strictEqual(r.status, 4, r.out);
  const line = lineFor(r, 'remote kept-moved');
  assert.ok(line && line.includes(moved) && line.includes('run by hand'), r.out);
  assert.ok(lineFor(r, 'tracking not-reached'));
  assert.ok(refExists(f.repo, `refs/remotes/origin/${BRANCH}`));
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
  assert.ok(remoteHas(f, `refs/heads/${BRANCH}`));
});

test('an apply cut short by an unreachable remote is finished by a second inventory and apply', () => {
  const f = fixture();
  git(['remote', 'set-url', 'origin', path.join(f.copy, 'nowhere')], f.repo);
  const first = apply(f, inv(f).token);
  assert.strictEqual(first.status, 4, first.out);
  assert.ok(lineFor(first, 'remote failed'));
  assert.ok(!fs.existsSync(f.scopetree), 'the worktrees went before the remote step');
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
  assert.ok(!first.out.includes('nowhere'), 'no line prints the remote URL');
  git(['remote', 'set-url', 'origin', f.origin], f.repo);
  const second = apply(f, inv(f).token);
  assert.strictEqual(second.status, 0, second.out);
  assert.ok(!second.lines.some((l) => l.startsWith('worktree')), 'removed worktrees are no longer listed');
  assert.ok(!fs.existsSync(f.root));
  assert.ok(!remoteHas(f, `refs/heads/${BRANCH}`));
});

test('a scope branch checked out in the main working tree reads kept-checked-out and the main tree keeps its branch', () => {
  const f = fixture();
  git(['worktree', 'remove', '--force', f.scopetree], f.repo);
  git(['checkout', '-q', BRANCH], f.repo);
  const r = apply(f, inv(f).token);
  assert.strictEqual(r.status, 4, r.out);
  assert.ok(lineFor(r, `local kept-checked-out ${BRANCH}`), r.out);
  assert.strictEqual(git(['rev-parse', '--abbrev-ref', 'HEAD'], f.repo), BRANCH);
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('a symlink planted at kb-pending/<scope> is not followed', () => {
  const f = fixture();
  const outside = path.join(f.copy, 'outside');
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, 'keep.md'), 'keep\n');
  const link = path.join(f.repo, '.superdev', 'kb-pending', SCOPE);
  fs.rmSync(link, { recursive: true });
  fs.symlinkSync(outside, link, 'dir');
  const r = apply(f, inv(f).token);
  assert.strictEqual(r.status, 4, r.out);
  assert.ok(lineFor(r, 'kb-pending failed'), r.out);
  assert.strictEqual(fs.readFileSync(path.join(outside, 'keep.md'), 'utf8'), 'keep\n');
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('with no remote configured every local item and the run root go, the remote items read not-reached, and the exit is 0', () => {
  const f = fixture();
  git(['remote', 'remove', 'origin'], f.repo);
  fs.rmSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'));
  const r = apply(f, inv(f, { extra: [] }).token, { extra: [] });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.ok(lineFor(r, 'remote not-reached'));
  assert.ok(!fs.existsSync(f.root));
  assert.ok(!refExists(f.repo, `refs/heads/${BRANCH}`));
});

test('a local slice branch that gained a commit after the inventory reads kept-moved and the run root stays', () => {
  const f = fixture();
  const token = inv(f).token;
  const ref = `refs/heads/slice/${SCOPE}/02`;
  const tip = git(['rev-parse', ref], f.repo);
  const moved = git(['commit-tree', `${tip}^{tree}`, '-p', tip, '-m', 'extra'], f.repo);
  const r = apply(f, token, { hook: `git -C '${f.repo}' update-ref ${ref} ${moved}` });
  assert.strictEqual(r.status, 4, r.out);
  const line = lineFor(r, `slice-branch kept-moved slice/${SCOPE}/02`);
  assert.ok(line && line.includes(moved), r.out);
  assert.strictEqual(git(['rev-parse', `refs/heads/slice/${SCOPE}/02`], f.repo), moved);
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('a worktree listing that fails during apply keeps every branch, the checked-out scope branch included, and the run root', () => {
  const f = fixture();
  git(['worktree', 'remove', '--force', f.scopetree], f.repo);
  git(['checkout', '-q', BRANCH], f.repo);
  const r = apply(f, inv(f).token, { after: 'failList' });
  assert.strictEqual(r.status, 4, r.out);
  assert.ok(lineFor(r, `local failed ${BRANCH}: worktrees not listed`), r.out);
  assert.ok(lineFor(r, `slice-branch failed slice/${SCOPE}/01: worktrees not listed`), r.out);
  assert.ok(refExists(f.repo, `refs/heads/${BRANCH}`));
  assert.strictEqual(git(['rev-parse', '--abbrev-ref', 'HEAD'], f.repo), BRANCH);
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('a failed worktree prune reads failed and keeps the run root', () => {
  const f = fixture();
  const r = apply(f, inv(f).token, { after: 'failPrune' });
  assert.strictEqual(r.status, 4, r.out);
  assert.ok(lineFor(r, 'worktree failed prune: prune-boom'), r.out);
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('items removed between the inventory and the deletes read gone and the exit is 0', () => {
  const f = fixture();
  const draft = path.join(f.repo, '.superdev', `dod-draft-${SCOPE}.md`);
  fs.writeFileSync(draft, 'draft\n');
  const token = inv(f).token;
  const pending = path.join(f.repo, '.superdev', 'kb-pending', SCOPE);
  const hook = `git -C '${f.repo}' update-ref -d refs/heads/slice/${SCOPE}/02 && rm '${draft}' && rm -r '${pending}'`;
  const r = apply(f, token, { hook });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.ok(lineFor(r, `slice-branch gone slice/${SCOPE}/02`), r.out);
  assert.ok(lineFor(r, `file gone ${draft}`), r.out);
  assert.ok(lineFor(r, `kb-pending gone ${pending}`), r.out);
  assert.ok(!fs.existsSync(f.root));
});

test('a tracking ref that survives the remote delete is removed by the leased tracking delete', () => {
  const f = fixture();
  const track = `refs/remotes/origin/${BRANCH}`;
  const tip = git(['rev-parse', track], f.repo);
  const token = inv(f).token;
  // The shim puts the tracking ref back once the remote delete has run.
  const shim = path.join(f.copy, 'shim');
  fs.mkdirSync(shim, { recursive: true });
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  fs.writeFileSync(path.join(shim, 'git'), `#!/bin/sh\n'${real}' "$@"\ns=$?\nif [ "$s" = 0 ] && [ "$1" = push ] && [ ! -e "${shim}/done" ]; then : > "${shim}/done"; '${real}' update-ref ${track} ${tip}; fi\nexit $s\n`, { mode: 0o755 });
  const result = spawnDecided(process.execPath, [scopePath, 'abandon', 'apply', '--root', f.root, '--base', 'main', '--remote', 'origin', '--token', token], {
    cwd: f.repo, encoding: 'utf8', env: { ...process.env, PATH: `${shim}${path.delimiter}${process.env.PATH}` }
  }, 'scope.js abandon apply');
  assert.strictEqual(result.status, 0, result.stdout + result.stderr);
  assert.ok(result.stdout.split('\n').includes(`tracking deleted ${track} was ${tip}`), result.stdout);
  assert.ok(!refExists(f.repo, track));
});

test('a slicetree directory deleted before the inventory is listed stale and reads gone on apply', () => {
  const f = fixture();
  const tree = path.join(f.root, 'slicetrees', '01');
  fs.rmSync(tree, { recursive: true, force: true });
  const r = abandonCall(f, 'inventory', RUN_ARGS(f));
  assert.ok(r.items.some((i) => i[0] === 'worktree' && i[1].endsWith(path.join('slicetrees', '01')) && i.includes('stale')), r.out);
  const a = abandonCall(f, 'apply', [...RUN_ARGS(f), '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(a.lines.some((l) => l.startsWith('worktree gone ') && l.endsWith(path.join('slicetrees', '01'))), a.out);
  assert.ok(!fs.existsSync(f.root));
});

test('a locked slicetree is removed by apply', () => {
  const f = fixture();
  const tree = path.join(f.root, 'slicetrees', '02');
  git(['worktree', 'lock', tree], f.repo);
  const r = abandonCall(f, 'inventory', RUN_ARGS(f));
  const a = abandonCall(f, 'apply', [...RUN_ARGS(f), '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(a.lines.some((l) => l.startsWith('worktree deleted ') && l.includes(path.join('slicetrees', '02'))), a.out);
  assert.ok(!fs.existsSync(f.root));
});

test('a worktree listing that fails at inventory time reads failed with the listing reason and keeps the run root', () => {
  const f = fixture();
  const env = shimEnv(f, 'if [ "$1" = worktree ] && [ "$2" = list ]; then echo boom >&2; exit 1; fi');
  const r = abandonCall(f, 'inventory', RUN_ARGS(f), { env });
  const a = abandonCall(f, 'apply', [...RUN_ARGS(f), '--token', r.token], { env });
  assert.strictEqual(a.status, 4, a.out + a.err);
  assert.ok(a.lines.some((l) => l.startsWith('worktree failed ') && l.includes('could not list worktrees')), a.out);
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('a worktree whose HEAD could not be read reads failed with its own reason, not the listing reason', () => {
  const f = fixture();
  const env = shimEnv(f, 'case "$(pwd)" in */slicetrees/01) if [ "$1" = rev-parse ] && [ "$2" = HEAD ]; then echo boom >&2; exit 128; fi;; esac');
  const r = abandonCall(f, 'inventory', RUN_ARGS(f), { env });
  const a = abandonCall(f, 'apply', [...RUN_ARGS(f), '--token', r.token], { env });
  assert.strictEqual(a.status, 4, a.out + a.err);
  const line = a.lines.find((l) => l.startsWith('worktree failed ') && l.includes(path.join('slicetrees', '01')));
  assert.ok(line && line.includes('could not read its HEAD') && !line.includes('could not list'), a.out);
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});
