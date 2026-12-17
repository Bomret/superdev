'use strict';

// Suite for plugin/hooks/scope-prune.js, the branch reap against real repositories: the run root's branch goes with
// it (ADR 0071), and a reap that cannot finish leaves both standing.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const made = [];
after(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});

const { assertSpawnDecided, SPAWN_CEILING_MS } = require('./spawn-verdict');
const { hookPath, hook, gitTest, makeRepo, makeScope, refExists, makeWorkBranch } = require('./scope-prune-setup');
const { main } = hook;

// Every fixture in the other suites asserts only on the run root, so a hook that reaps the root and leaves the
// branch standing passes all of them — which is exactly the state ADR 0053 recorded and this decision closes. The
// cases below assert on the refs themselves.
test('The branch reap: the run root\'s branch goes with it (ADR 0071)', () => {

  // #reap-both-refs: a squash-merged scope whose local branch and remote-tracking ref both survive the
  // host's own deletion — this repository's steady state. Both refs go with the run root, in one Stop.
  const reapRepo = makeRepo();
  const reapOriginDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-prune-origin-'));
  made.push(reapOriginDir);
  gitTest(['init', '-q', '--bare', '-b', 'main'], reapOriginDir);
  gitTest(['remote', 'add', 'origin', reapOriginDir], reapRepo);
  makeWorkBranch(reapRepo, 'feat/reaped', 'app.txt', 'v2\n');
  gitTest(['push', '-q', 'origin', 'feat/reaped'], reapRepo);
  gitTest(['merge', '--squash', 'feat/reaped'], reapRepo);
  gitTest(['commit', '-q', '-m', 'feat: reaped (#1)'], reapRepo);
  const reapScopeDir = makeScope(reapRepo, 'reaped', '**Stage:** closed\n**Branch:** feat/reaped\n');
  // Spawned rather than called in process, because the delete path is the one that must stay silent:
  // it runs `git branch -D`, which prints to stdout when it succeeds.
  const reapRun = spawnSync(process.execPath, [hookPath], {
    input: JSON.stringify({ cwd: reapRepo }), encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL',
  });
  assertSpawnDecided(reapRun, 'spawning scope-prune.js to reap a merged scope');
  assert.equal(reapRun.status, 0, 'the reap exits 0');
  assert.equal(reapRun.stdout, '', 'and prints nothing, delete included');
  assert.equal(fs.existsSync(reapScopeDir), false, 'the reaped scope loses its run root');
  assert.equal(refExists(reapRepo, 'refs/heads/feat/reaped'), false, 'and its local branch');
  assert.equal(
    refExists(reapRepo, 'refs/remotes/origin/feat/reaped'),
    false,
    "and its remote-tracking ref, which outlives the host's own deletion"
  );
  fs.rmSync(reapRepo, { recursive: true, force: true });
  fs.rmSync(reapOriginDir, { recursive: true, force: true });

  // #reap-needs-a-ledger-named-branch: the ledger carries no `**Branch:**` line, so the branch is
  // resolved by the shape scan, which can match a branch belonging to a different run whose slug
  // drifted. The run root is pruned exactly as it is today, and nothing is deleted from that guess.
  const guessRepo = makeRepo();
  makeWorkBranch(guessRepo, 'feat/guessed', 'app.txt', 'v2\n');
  gitTest(['merge', '--squash', 'feat/guessed'], guessRepo);
  gitTest(['commit', '-q', '-m', 'feat: guessed (#1)'], guessRepo);
  const guessScopeDir = makeScope(guessRepo, 'guessed', '**Stage:** closed\n');
  main(guessRepo);
  assert.equal(fs.existsSync(guessScopeDir), false, 'a shape-scanned scope still loses its run root');
  assert.equal(
    refExists(guessRepo, 'refs/heads/feat/guessed'),
    true,
    'and keeps the branch only the shape scan named'
  );
  fs.rmSync(guessRepo, { recursive: true, force: true });

  // #reap-failure-keeps-the-run-root: another worktree holds the branch, so `git branch -D` refuses.
  // The ledger is the only record of the branch's name, so pruning the run root here would strand the
  // branch with nothing left to name it. Both survive, and both are reaped once the delete can succeed.
  const heldRepo = makeRepo();
  makeWorkBranch(heldRepo, 'feat/held', 'app.txt', 'v2\n');
  gitTest(['merge', '--squash', 'feat/held'], heldRepo);
  gitTest(['commit', '-q', '-m', 'feat: held (#1)'], heldRepo);
  const heldTree = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-prune-held-'));
  made.push(heldTree);
  fs.rmSync(heldTree, { recursive: true, force: true }); // git wants to create the path itself
  gitTest(['worktree', 'add', '-q', heldTree, 'feat/held'], heldRepo);
  const heldScopeDir = makeScope(heldRepo, 'held', '**Stage:** closed\n**Branch:** feat/held\n');
  main(heldRepo);
  assert.equal(fs.existsSync(heldScopeDir), true, 'a scope whose branch cannot be deleted keeps its run root');
  assert.equal(refExists(heldRepo, 'refs/heads/feat/held'), true, 'and keeps the branch a worktree holds');
  gitTest(['worktree', 'remove', heldTree], heldRepo);
  main(heldRepo);
  assert.equal(fs.existsSync(heldScopeDir), false, 'and a later Stop reaps the run root once the delete can succeed');
  assert.equal(refExists(heldRepo, 'refs/heads/feat/held'), false, 'and the branch with it');
  fs.rmSync(heldRepo, { recursive: true, force: true });
});

// The Stop hook prunes the run root, reaps, and deletes nothing for that scope (INV-0003, INV-0106); a scope with a
// single match beside it still prunes.
test('#reap-ambiguous-shape: `feat/<scope>` and `fix/<scope>` both match one scope\'s shape and its ledger names no branch, so nothing says which is the scope\'s.', () => {
  const ambRepo = makeRepo();
  makeWorkBranch(ambRepo, 'feat/amb', 'a.txt', 'a\n');
  makeWorkBranch(ambRepo, 'fix/amb', 'b.txt', 'b\n');
  gitTest(['merge', '-q', '--no-ff', '-m', 'both', 'feat/amb', 'fix/amb'], ambRepo);
  makeWorkBranch(ambRepo, 'feat/solo', 'c.txt', 'c\n');
  gitTest(['merge', '-q', '--no-ff', '-m', 'solo', 'feat/solo'], ambRepo);
  const ambDir = makeScope(ambRepo, 'amb', '**Stage:** closed\n');
  const soloDir = makeScope(ambRepo, 'solo', '**Stage:** closed\n');
  main(ambRepo);
  assert.equal(fs.existsSync(ambDir), true, 'a scope two branches match keeps its run root');
  assert.equal(refExists(ambRepo, 'refs/heads/feat/amb'), true, 'keeps feat/amb');
  assert.equal(refExists(ambRepo, 'refs/heads/fix/amb'), true, 'and fix/amb');
  assert.equal(fs.existsSync(soloDir), false, 'a scope with one match still prunes as before');
  fs.rmSync(ambRepo, { recursive: true, force: true });
});


// A reaped scope's design sketch and source go with its run root, never following a link, and a removal that fails
// never keeps the run root standing (#871).
test('The design sketch reap: a reaped scope loses .superdev/design/<scope>.html and .superdev/design/src/<scope>/', () => {
  const repo = makeRepo();
  for (const name of ['gone', 'linked', 'stuck', 'kept']) {
    makeWorkBranch(repo, `feat/${name}`, `${name}.txt`, 'v\n');
    gitTest(['merge', '-q', '--no-ff', '-m', name, `feat/${name}`], repo);
  }
  const design = path.join(repo, '.superdev', 'design');
  fs.mkdirSync(path.join(design, 'src', 'gone'), { recursive: true });
  fs.writeFileSync(path.join(design, 'gone.html'), '<html></html>');
  fs.writeFileSync(path.join(design, 'src', 'gone', 'a.json'), '{}');
  const goneDir = makeScope(repo, 'gone', '**Stage:** closed\n**Branch:** feat/gone\n');

  // #linked: the source path is a symlink to a directory outside the design tree.
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-prune-outside-'));
  made.push(outside);
  fs.writeFileSync(path.join(outside, 'keep.txt'), 'keep');
  fs.symlinkSync(outside, path.join(design, 'src', 'linked'), 'dir');
  fs.writeFileSync(path.join(design, 'linked.html'), '<html></html>');
  const linkedDir = makeScope(repo, 'linked', '**Stage:** closed\n**Branch:** feat/linked\n');

  // #stuck: the source is a non-empty directory the hook cannot empty (read-only); its page shares the removal loop.
  // A read-only directory makes rmSync fail for a non-root user; root bypasses it, so that case is skipped there.
  const stuckSrc = path.join(design, 'src', 'stuck');
  fs.mkdirSync(stuckSrc, { recursive: true });
  fs.writeFileSync(path.join(stuckSrc, 'a.json'), '{}');
  fs.chmodSync(stuckSrc, 0o500);
  const stuckDir = makeScope(repo, 'stuck', '**Stage:** closed\n**Branch:** feat/stuck\n');

  // #kept: not reaped (not closed), so its page and source stay.
  fs.mkdirSync(path.join(design, 'src', 'kept'), { recursive: true });
  fs.writeFileSync(path.join(design, 'kept.html'), '<html></html>');
  const keptDir = makeScope(repo, 'kept', '**Stage:** implementing\n**Branch:** feat/kept\n');

  try {
    main(repo);
    assert.equal(fs.existsSync(goneDir), false, 'the reaped run root is gone');
    assert.equal(fs.existsSync(path.join(design, 'gone.html')), false, 'with its page');
    assert.equal(fs.existsSync(path.join(design, 'src', 'gone')), false, 'and its source');
    assert.equal(fs.existsSync(linkedDir), false, 'the linked scope is reaped');
    assert.equal(fs.existsSync(path.join(design, 'linked.html')), false, 'its page goes');
    assert.equal(fs.lstatSync(path.join(design, 'src', 'linked'), { throwIfNoEntry: false }), undefined, 'its source link is unlinked');
    assert.equal(fs.readFileSync(path.join(outside, 'keep.txt'), 'utf8'), 'keep', 'and the link target stays');
    if (process.getuid && process.getuid() !== 0) {
      assert.equal(fs.existsSync(stuckDir), false, 'an unremovable source leaves the run root reaped');
      assert.equal(fs.existsSync(path.join(stuckSrc, 'a.json')), true, 'and the source stays');
    }
    assert.equal(fs.existsSync(keptDir), true, 'an unreaped scope keeps its run root');
    assert.equal(fs.existsSync(path.join(design, 'kept.html')), true, 'and its page');
    assert.equal(fs.existsSync(path.join(design, 'src', 'kept')), true, 'and its source');
  } finally {
    fs.chmodSync(stuckSrc, 0o700);
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

// A link at `.superdev/design` or `.superdev/design/src` is no design directory: the reap leaves what it points at.
test('The design sketch reap leaves a same-named entry behind a linked .superdev/design or .superdev/design/src', () => {
  for (const linked of ['design', 'src']) {
    const repo = makeRepo();
    makeWorkBranch(repo, 'feat/gone', 'gone.txt', 'v\n');
    gitTest(['merge', '-q', '--no-ff', '-m', 'gone', 'feat/gone'], repo);
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-prune-outside-'));
    made.push(outside);
    fs.mkdirSync(path.join(outside, 'src', 'gone'), { recursive: true });
    fs.mkdirSync(path.join(outside, 'gone'), { recursive: true });
    fs.writeFileSync(path.join(outside, 'gone.html'), '<html></html>');
    fs.writeFileSync(path.join(outside, 'src', 'gone', 'a.json'), '{}');
    fs.writeFileSync(path.join(outside, 'gone', 'a.json'), '{}');
    fs.mkdirSync(path.join(repo, '.superdev'), { recursive: true });
    if (linked === 'design') {
      fs.symlinkSync(outside, path.join(repo, '.superdev', 'design'), 'dir');
    } else {
      fs.mkdirSync(path.join(repo, '.superdev', 'design'), { recursive: true });
      fs.symlinkSync(outside, path.join(repo, '.superdev', 'design', 'src'), 'dir');
    }
    const goneDir = makeScope(repo, 'gone', '**Stage:** closed\n**Branch:** feat/gone\n');
    main(repo);
    assert.equal(fs.existsSync(goneDir), false, `${linked}: the run root is reaped`);
    const behind = linked === 'design' ? ['gone.html', path.join('src', 'gone', 'a.json')] : [path.join('gone', 'a.json')];
    for (const rel of behind) assert.equal(fs.existsSync(path.join(outside, rel)), true, `${linked}: ${rel} behind the link stays`);
    fs.rmSync(repo, { recursive: true, force: true });
  }
});
