'use strict';

// Suite for `scope.js abandon` (ADR 0288, INV-0211, INV-0009), one topic: how the inventory lists and marks slice branches
// and the integration branch in each place. `tests/scope-abandon-setup.js` builds the fixtures.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { fakeGit } = require('./fake-git.js');
const { SCOPE, BRANCH, git, commit, inv, find, apply, refExists, abandonCall, INTEGRATION, PLACES, handedOver, advanceElsewhere } = require('./scope-abandon-setup');

// A commit on the integration branch in a tree of its own: `change` runs there, and the branch's new tip is pushed.
function onIntegration(f, change) {
  const tree = path.join(f.copy, 'integration-tree');
  git(['worktree', 'add', '-q', tree, INTEGRATION], f.repo);
  change(tree);
  git(['worktree', 'remove', '--force', tree], f.repo);
  git(['push', '-q', 'origin', INTEGRATION], f.repo);
}

test('the slice branches and the integration branch are listed locally, as tracking refs, and on the remote, and no other scope\'s are', () => {
  const f = handedOver();
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  const rows = (group) => r.items.filter((i) => i[0].startsWith(`${group}-`)).map((i) => i.slice(0, 3));
  const three = (group, name) => [
    [`${group}-branch`, `refs/heads/${name}`, f.tip(name)],
    [`${group}-tracking`, `refs/remotes/origin/${name}`, f.tip(name)],
    [`${group}-remote`, `origin refs/heads/${name}`, f.tip(name)],
  ];
  assert.deepStrictEqual(rows('slice').sort(), [...three('slice', `slice/${SCOPE}/01`), ...three('slice', `slice/${SCOPE}/02`)].sort());
  assert.deepStrictEqual(rows('integration'), three('integration', INTEGRATION));
});

test('a remote slice branch that appears or moves after the inventory changes the token, and apply deletes nothing', () => {
  for (const change of [
    (f) => git(['push', '-q', 'origin', `main:refs/heads/slice/${SCOPE}/03`], f.repo),
    (f) => advanceElsewhere(f, `slice/${SCOPE}/02`),
  ]) {
    const f = handedOver();
    const { token } = inv(f);
    change(f);
    // The push updated this clone's tracking ref; without it only the remote tells of the branch.
    spawnSync('git', ['update-ref', '-d', `refs/remotes/origin/slice/${SCOPE}/03`], { cwd: f.repo });
    const before = git(['ls-remote', f.origin], f.repo);
    const r = apply(f, token);
    assert.strictEqual(r.status, 3, r.out + r.err);
    assert.strictEqual(r.lines[0], 'token-mismatch');
    assert.strictEqual(git(['ls-remote', f.origin], f.repo), before);
    for (const ref of PLACES(`slice/${SCOPE}/01`)) assert.ok(refExists(f.repo, ref), ref);
  }
});

test('a slice branch whose commits exist nowhere else is marked as a loss in each place, and one the integration branch holds is not', () => {
  const f = handedOver();
  const r = inv(f);
  const marks = (group, id) => r.items.filter((i) => i[0].startsWith(`${group}-`) && i[1].endsWith(id)).map((i) => i.slice(3));
  assert.deepStrictEqual(marks('slice', '/01'), Array(3).fill([`held-by ${INTEGRATION}`]), r.out);
  assert.deepStrictEqual(marks('slice', '/02'), Array(3).fill(['uncontained 2', 'loss']), r.out);
  assert.deepStrictEqual(marks('integration', INTEGRATION), Array(3).fill(['uncontained 3', 'loss']), r.out);
});

test('a slice branch the scope branch holds is no loss, nor is an earlier tip of a landed slice that was rebased after its push', () => {
  const f = handedOver();
  const pushed = f.tip(`slice/${SCOPE}/02`);
  const base = f.tip(BRANCH);
  // Slice 02 is rebased, lands in the scope branch, and keeps its earlier tip on origin.
  const rebased = git(['commit-tree', `${pushed}^{tree}`, '-p', base, '-m', 'feat: slice 02, rebased'], f.repo);
  git(['update-ref', `refs/heads/${BRANCH}`, rebased], f.repo);
  git(['update-ref', `refs/heads/slice/${SCOPE}/02`, rebased], f.repo);
  fs.appendFileSync(path.join(f.root, 'ledger.md'), `\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n| 02 | #2 | t | behavior | — | merged | ${base}..${rebased} |\n`);
  fs.writeFileSync(path.join(f.root, 'pushed-tips.json'), JSON.stringify({ [`slice/${SCOPE}/02`]: [pushed] }));
  const r = inv(f);
  assert.deepStrictEqual(find(r, 'slice-branch', '/02').slice(2), [rebased, `held-by ${BRANCH}`], r.out);
  assert.deepStrictEqual(find(r, 'slice-remote', '/02').slice(2), [pushed, `held-by ${BRANCH}`], r.out);
});

test('an earlier pushed tip of a landed slice that holds a commit the landing dropped is marked as a loss', () => {
  const f = handedOver();
  const base = f.tip(BRANCH);
  const kept = f.tip(`slice/${SCOPE}/02`);
  // Slice 02 is pushed with one commit more, reset to the commit before it, and lands in the scope branch without it.
  const dropped = commit(path.join(f.root, 'slicetrees', '02'), 'dropped.md', 'd\n', 'feat: dropped');
  git(['push', '-q', 'origin', `slice/${SCOPE}/02`], f.repo);
  git(['reset', '-q', '--hard', kept], path.join(f.root, 'slicetrees', '02'));
  git(['update-ref', `refs/heads/${BRANCH}`, kept], f.repo);
  fs.appendFileSync(path.join(f.root, 'ledger.md'), `\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n| 02 | #2 | t | behavior | — | merged | ${base}..${kept} |\n`);
  fs.writeFileSync(path.join(f.root, 'pushed-tips.json'), JSON.stringify({ [`slice/${SCOPE}/02`]: [dropped] }));
  const r = inv(f);
  assert.deepStrictEqual(find(r, 'slice-branch', '/02').slice(2), [kept, `held-by ${BRANCH}`], r.out);
  for (const kind of ['slice-tracking', 'slice-remote']) assert.deepStrictEqual(find(r, kind, '/02').slice(2), [dropped, 'uncontained 3', 'loss'], r.out);
});

test('an earlier pushed tip of a landed slice is no loss where the slice was rebased and a later commit removed a file the tip added', () => {
  const f = handedOver();
  const tree = path.join(f.root, 'slicetrees', '02');
  const pushed = commit(tree, 'extra.md', 'e\n', 'feat: extra');
  git(['push', '-q', 'origin', `slice/${SCOPE}/02`], f.repo);
  const base = commit(f.scopetree, 'moved.md', 'm\n', 'feat: scope moves');
  git(['rebase', '-q', BRANCH], tree);
  git(['rm', '-q', 'extra.md'], tree);
  git(['commit', '-q', '-m', 'fix: remove extra'], tree);
  const landed = f.tip(`slice/${SCOPE}/02`);
  git(['update-ref', `refs/heads/${BRANCH}`, landed], f.repo);
  fs.appendFileSync(path.join(f.root, 'ledger.md'), `\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n| 02 | #2 | t | behavior | — | merged | ${base}..${landed} |\n`);
  fs.writeFileSync(path.join(f.root, 'pushed-tips.json'), JSON.stringify({ [`slice/${SCOPE}/02`]: [pushed] }));
  const r = inv(f);
  assert.deepStrictEqual(find(r, 'slice-branch', '/02').slice(2), [landed, `held-by ${BRANCH}`], r.out);
  for (const kind of ['slice-tracking', 'slice-remote']) assert.deepStrictEqual(find(r, kind, '/02').slice(2), [pushed, `held-by ${BRANCH}`], r.out);
});

test('an earlier pushed tip of a landed slice whose merge commit holds work of its own is marked as a loss, also where the landing took each ordinary commit', () => {
  const f = handedOver();
  const tree = path.join(f.root, 'slicetrees', '02');
  const own = f.tip(`slice/${SCOPE}/02`);
  const base = f.tip(BRANCH);
  // The pushed tip is a merge that adds a file neither parent has. The slice then lands rebased, without that merge.
  const added = commit(tree, 'only-in-the-merge.md', 'm\n', 'feat: only in the merge');
  const pushed = git(['commit-tree', `${added}^{tree}`, '-p', own, '-p', base, '-m', 'chore: merge the scope branch'], f.repo);
  git(['reset', '-q', '--hard', pushed], tree);
  git(['push', '-q', 'origin', `slice/${SCOPE}/02`], f.repo);
  const landed = git(['commit-tree', `${own}^{tree}`, '-p', base, '-m', 'feat: slice 02, rebased'], f.repo);
  git(['update-ref', `refs/heads/${BRANCH}`, landed], f.repo);
  git(['reset', '-q', '--hard', landed], tree);
  fs.appendFileSync(path.join(f.root, 'ledger.md'), `\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n| 02 | #2 | t | behavior | — | merged | ${base}..${landed} |\n`);
  fs.writeFileSync(path.join(f.root, 'pushed-tips.json'), JSON.stringify({ [`slice/${SCOPE}/02`]: [pushed] }));
  const r = inv(f);
  assert.deepStrictEqual(find(r, 'slice-branch', '/02').slice(2), [landed, `held-by ${BRANCH}`], r.out);
  const { length } = git(['rev-list', `main..${pushed}`], f.repo).split('\n');
  for (const kind of ['slice-tracking', 'slice-remote']) assert.deepStrictEqual(find(r, kind, '/02').slice(2), [pushed, `uncontained ${length}`, 'loss'], r.out);
});

test('a slice landed and reverted in a branch whose content base holds is marked as a loss, and one base holds by a squash merge is not', () => {
  const f = handedOver();
  onIntegration(f, (tree) => {
    git(['revert', '--no-edit', '-m', '1', 'HEAD'], tree);
    git(['merge', '-q', '--no-ff', '-m', 'feat: merge slice 02', `slice/${SCOPE}/02`], tree);
  });
  git(['merge', '-q', '--squash', INTEGRATION], f.repo);
  git(['commit', '-q', '-m', 'feat: squashed'], f.repo);
  const r = inv(f);
  const marks = (group, id) => r.items.filter((i) => i[0].startsWith(`${group}-`) && i[1].endsWith(id)).map((i) => i.slice(3));
  assert.deepStrictEqual(marks('integration', INTEGRATION), Array(3).fill([]), r.out);
  assert.deepStrictEqual(marks('slice', '/01'), Array(3).fill([`held-by ${INTEGRATION}`, 'uncontained 2', 'loss']), r.out);
  assert.deepStrictEqual(marks('slice', '/02'), Array(3).fill([`held-by ${INTEGRATION}`]), r.out);
});

test('a branch whose commits cancel out is marked as lost work, also where the slice branch that landed in it is gone', () => {
  const f = handedOver();
  // Base takes the scope's own work, so the landed and reverted slice is all the integration branch adds to it.
  git(['merge', '-q', '--ff-only', BRANCH], f.repo);
  onIntegration(f, (tree) => git(['revert', '--no-edit', '-m', '1', 'HEAD'], tree));
  git(['worktree', 'remove', '--force', path.join(f.root, 'slicetrees', '01')], f.repo);
  git(['branch', '-q', '-D', `slice/${SCOPE}/01`], f.repo);
  git(['push', '-q', 'origin', '--delete', `slice/${SCOPE}/01`], f.repo);
  const r = inv(f);
  assert.strictEqual(r.items.filter((i) => i[1].endsWith('/01')).length, 0, r.out);
  assert.deepStrictEqual(r.items.filter((i) => i[0].startsWith('integration-')).map((i) => i.slice(3)), Array(3).fill(['uncontained 3', 'loss']), r.out);
  assert.deepStrictEqual(find(r, 'scope-branch').slice(3), [], r.out);
});

test('a remote slice or integration tip this machine does not hold is listed unknown and marked as a possible loss', () => {
  const f = handedOver();
  for (const name of [`slice/${SCOPE}/01`, INTEGRATION]) {
    const at = advanceElsewhere(f, name);
    const r = inv(f);
    assert.deepStrictEqual(r.items.find((i) => i[1] === `origin refs/heads/${name}`).slice(2), [at, 'unknown the tip does not resolve to a commit here', 'possible-loss'], r.out);
    // With the remotes unread and a base that may carry a remote's prefix, such a tip stays a possible loss.
    const unread = abandonCall(f, 'inventory', ['--root', f.root, '--remote', 'origin', '--base', 'upstream/main'], { env: fakeGit({ match: '^remote$' }).env });
    const [tip, mark, loss] = unread.items.find((i) => i[1] === `origin refs/heads/${name}`).slice(2);
    assert.deepStrictEqual([tip, mark.startsWith('unknown remote not read: '), loss], [at, true, 'possible-loss'], unread.out);
  }
});

test('a killed ancestry read marks the slice branches unknown, never held or lost', () => {
  const f = handedOver();
  const r = inv(f, { env: fakeGit({ match: '^merge-base --is-ancestor' }).env });
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(find(r, 'slice-remote', '/01').slice(3), ['unknown merge-base signal SIGKILL'], r.out);
});

test('a killed containment read of the holder marks the holder\'s own lines unknown, so a landed and reverted slice it holds never reads as safe', () => {
  const f = handedOver();
  git(['merge', '-q', '--ff-only', BRANCH], f.repo);
  onIntegration(f, (tree) => {
    git(['revert', '--no-edit', '-m', '1', 'HEAD'], tree);
    git(['merge', '-q', '--no-ff', '-m', 'feat: merge slice 02', `slice/${SCOPE}/02`], tree);
  });
  git(['merge', '-q', '--squash', INTEGRATION], f.repo);
  git(['commit', '-q', '-m', 'feat: squashed'], f.repo);
  // Only the first test of the holder against base is ended, so a second one would answer that base holds it.
  const r = inv(f, { env: fakeGit({ match: `^merge-tree --write-tree --end-of-options refs/heads/main ${f.tip(INTEGRATION)}`, nth: 1 }).env });
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(find(r, 'slice-branch', '/01').slice(3), [`held-by ${INTEGRATION}`], r.out);
  const holder = r.items.filter((i) => i[0].startsWith('integration-')).map((i) => i.slice(3));
  assert.deepStrictEqual(holder, Array(3).fill(['unknown merge-tree signal SIGKILL']), r.out);
});
