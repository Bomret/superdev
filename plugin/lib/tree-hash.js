'use strict';

// tree-hash.js: the hash of a working tree's content, tracked, untracked, and Markdown files alike, that a run record holds (ADR 0315, INV-0235).

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { GIT_BOUND_MS } = require('./run-tree.js');

// The tree `git write-tree` builds for `tree`'s working directory: a copy of the real index (HEAD's tree where none exists) as a temporary
// index, then `git add -A` over it, so the real index and its `index.lock` are never touched and two trees hashing at once share no file. Ignored files
// do not count. Each git call runs under `GIT_BOUND_MS`; `'unknown'` where any call fails, ends by a signal, or passes the
// bound (INV-0009), and where HEAD names no commit.
function treeHash(tree) {
  let dir;
  try {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'superdev-tree-hash-'));
    const env = { ...process.env, GIT_INDEX_FILE: path.join(dir, 'index') };
    const run = (args, runEnv, input) => {
      const r = spawnSync('git', ['--no-optional-locks', ...args], { cwd: tree, env: runEnv, encoding: 'utf8', input, timeout: GIT_BOUND_MS, killSignal: 'SIGKILL', stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'ignore'], windowsHide: true });
      return r.error || r.signal || r.status !== 0 ? null : r.stdout;
    };
    const git = (args, input) => run(args, env, input);
    // A copy of the real index seeds the temporary one, so its stat data lets `git add -A` skip every unchanged file; `add -A` makes the
    // result the working tree whatever the seed held. A missing or unreadable real index falls back to HEAD's tree.
    if (git(['rev-parse', '--verify', '--quiet', 'HEAD^{commit}']) === null) return 'unknown';
    let seeded = false;
    // The real index's path is asked under the caller's own environment: `--git-path index` answers `GIT_INDEX_FILE` where it is set.
    const real = run(['rev-parse', '--git-path', 'index'], process.env);
    if (real !== null) {
      try { fs.copyFileSync(path.resolve(tree, real.trim()), env.GIT_INDEX_FILE); seeded = true; } catch { /* no real index */ }
    }
    // The copy keeps the `assume-unchanged` and `skip-worktree` bits, which make `git add -A` skip an entry: clear them so an edit to such a
    // file changes the hash. A skip-worktree file absent from the tree (sparse checkout) then reads as deleted, the same at every run.
    if (seeded) {
      const marked = git(['ls-files', '-v', '-z']);
      if (marked === null) return 'unknown';
      const names = marked.split('\0').filter((e) => e && !/^[HMRCK?U] /.test(e)).map((e) => e.slice(2));
      // One call per flag: a call given both flags clears only the first.
      for (const flag of names.length ? ['--no-assume-unchanged', '--no-skip-worktree'] : []) {
        if (git(['update-index', flag, '-z', '--stdin'], names.join('\0') + '\0') === null) return 'unknown';
      }
    }
    if ((!seeded && git(['read-tree', 'HEAD']) === null) || git(['add', '-A']) === null) return 'unknown';
    const out = git(['write-tree']);
    const hash = out === null ? '' : out.trim();
    return /^[0-9a-f]{40,64}$/.test(hash) ? hash : 'unknown';
  } catch {
    return 'unknown';
  } finally {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = { treeHash };
