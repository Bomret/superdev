'use strict';

// tree-hash.js: the hash of a working tree's content, tracked, untracked, and Markdown files alike, that a run line records (ADR 0315, INV-0235).

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { GIT_BOUND_MS } = require('./run-tree.js');

// The tree `git write-tree` builds for `tree`'s working directory: HEAD's tree read into a temporary index, then `git add -A`
// over it, so the real index and its `index.lock` are never touched and two trees hashing at once share no file. Ignored files
// do not count. Each git call runs under `GIT_BOUND_MS`; `'unknown'` where any call fails, ends by a signal, or passes the
// bound (INV-0009), and where HEAD names no commit.
function treeHash(tree) {
  let dir;
  try {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'superdev-tree-hash-'));
    const env = { ...process.env, GIT_INDEX_FILE: path.join(dir, 'index') };
    const git = (args) => {
      const r = spawnSync('git', ['--no-optional-locks', ...args], { cwd: tree, env, encoding: 'utf8', timeout: GIT_BOUND_MS, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'] });
      return r.error || r.signal || r.status !== 0 ? null : r.stdout;
    };
    if (git(['read-tree', 'HEAD']) === null || git(['add', '-A']) === null) return 'unknown';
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
