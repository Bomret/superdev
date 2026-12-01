'use strict';

// tree-snapshot.js: a run tree's snapshot for the shell-write note (ADR 0297). A snapshot holds the tree's HEAD, its stash count, and
// each dirty or untracked path with its content hash, read through one bounded `git status` from the tree root. It is stored per tree under the
// run root's `tree-snapshots/`, compared with the snapshot of the tree's previous Bash call, and turned into the note naming each
// path whose content changed since.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { locate, GIT_BOUND_MS } = require('./run-tree.js');
const { writeFileAtomic } = require('./atomic-write.js');
const { drivePath } = require('./drive-path.js');

const STORE_DIR = 'tree-snapshots';

// The store file of a tree: `<run-root>/tree-snapshots/scopetree.json` or `.../slicetrees-<id>.json`.
function storeFile(runRoot, tree) {
  const rel = path.relative(runRoot, tree).split(path.sep).join('-');
  return path.join(runRoot, STORE_DIR, `${rel}.json`);
}

// The `git status --porcelain=v2 -z` records of `tree`, or null when git cannot answer within its bound (INV-0009).
function gitStatus(tree) {
  const r = spawnSync('git', ['--no-optional-locks', 'status', '--porcelain=v2', '--branch', '--show-stash', '-z', '--untracked-files=all'], {
    cwd: tree, encoding: 'utf8', timeout: GIT_BOUND_MS, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  return r.error || r.signal || r.status !== 0 ? null : r.stdout;
}

// The HEAD, the stash count, and the listed paths of a status output. Each path carries `gone`: true where the status says the
// working tree no longer holds it, so a missing file is expected; false where a missing file means it disappeared after the status
// call.
function parseStatus(out) {
  const recs = out.split('\0');
  let head = null;
  let stash = 0;
  const paths = [];
  const fields = (rec, n) => {
    const parts = rec.split(' ');
    return { f: parts.slice(0, n), p: parts.slice(n).join(' ') };
  };
  for (let i = 0; i < recs.length; i++) {
    const rec = recs[i];
    if (!rec) continue;
    if (rec.startsWith('# branch.oid ')) head = rec.slice('# branch.oid '.length);
    else if (rec.startsWith('# stash ')) stash = Number(rec.slice('# stash '.length));
    else if (rec.startsWith('#')) continue;
    else if (rec.startsWith('1 ')) {
      const { f, p } = fields(rec, 8);
      paths.push({ p, gone: f[1][1] === 'D' || (f[1][0] === 'D' && f[1][1] === '.') });
    } else if (rec.startsWith('2 ')) {
      const { f, p } = fields(rec, 9);
      paths.push({ p, gone: f[1][1] === 'D' });
      paths.push({ p: recs[++i], gone: true });
    } else if (rec.startsWith('u ')) paths.push({ p: fields(rec, 10).p, gone: true });
    else if (rec.startsWith('? ')) paths.push({ p: rec.slice(2), gone: false });
  }
  return head === null ? null : { head, stash, paths };
}

// The entry of one path: { hash, size, mtimeMs } for a regular file or a symlink (hashed by its link text, never followed),
// { hash: null } for a deleted path, undefined for a path to skip (a directory, such as a nested repository, or any other kind of
// file). A missing file that the status did not report as gone throws: it disappeared after the status call.
function entryOf(tree, rel, gone, prev) {
  const abs = path.join(tree, rel);
  let st;
  try {
    st = fs.lstatSync(abs);
  } catch (e) {
    if (e.code === 'ENOENT' && gone) return { hash: null };
    throw e;
  }
  if (!st.isFile() && !st.isSymbolicLink()) return undefined;
  if (prev && prev.hash && prev.size === st.size && prev.mtimeMs === st.mtimeMs) return prev;
  const h = crypto.createHash('sha256');
  if (st.isSymbolicLink()) h.update('link\0').update(fs.readlinkSync(abs));
  else h.update('file\0').update(fs.readFileSync(abs));
  return { hash: h.digest('hex'), size: st.size, mtimeMs: st.mtimeMs };
}

// The snapshot of `tree`, or null when git cannot answer. `prev` lends its hash to a path whose size and mtime it matches.
function snapshot(tree, prev) {
  const out = gitStatus(tree);
  if (out === null) return null;
  const parsed = parseStatus(out);
  if (!parsed) return null;
  const entries = {};
  const prevEntries = (prev && prev.entries) || {};
  for (const { p, gone } of parsed.paths) {
    const e = entryOf(tree, p, gone, prevEntries[p]);
    if (e) entries[p] = e;
  }
  return { head: parsed.head, stash: parsed.stash, entries };
}

// The stored snapshot of a tree, or null when none is stored or it cannot be read as one.
function readStored(file) {
  try {
    const s = JSON.parse(fs.readFileSync(file, 'utf8'));
    return s && typeof s.head === 'string' && s.entries && typeof s.entries === 'object' ? s : null;
  } catch {
    return null;
  }
}

function store(file, snap) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomic(file, JSON.stringify(snap));
}

// The paths whose content differs between `stored` and `fresh`: changed, newly listed, or newly deleted. A path `stored` held as a
// file that `fresh` no longer lists and the tree no longer holds is deleted too, such as an untracked file removed; a tracked file
// put back to its committed content still exists, and is not named.
function changedPaths(tree, stored, fresh) {
  const changed = Object.keys(fresh.entries).filter((p) => {
    const s = stored.entries[p];
    return !s || s.hash !== fresh.entries[p].hash;
  });
  const removed = Object.keys(stored.entries).filter((p) => stored.entries[p].hash && !fresh.entries[p] && missing(path.join(tree, p)));
  return [...changed, ...removed];
}

// Whether nothing, not even a dangling symlink, sits at `abs`. Any error other than ENOENT throws.
function missing(abs) {
  try {
    fs.lstatSync(abs);
    return false;
  } catch (e) {
    if (e.code === 'ENOENT') return true;
    throw e;
  }
}

// The note names at most this many paths, then a count of the rest.
const NOTE_PATHS = 10;

function noteText(paths) {
  const shown = paths.slice(0, NOTE_PATHS).map((p) => JSON.stringify(p)).join(', ');
  const rest = paths.length > NOTE_PATHS ? ` +${paths.length - NOTE_PATHS} more` : '';
  return `superdev: this Bash call left these files changed in the run tree, and no Edit or Write made the change: ${shown}${rest}. Make file edits through Edit and Write, never sed -i, a script, or a shell redirect. A git command, a formatter, or a generator is fine. If this call wrote none of these files, ignore this note.`;
}

// The hook output for a Bash call's hook input, or null for no note. A call outside every run tree makes no git call. A tree with
// no stored snapshot stores its baseline; a moved HEAD or a changed stash count stores the new snapshot; otherwise each changed path
// is named, and the new snapshot is stored first, so a store that fails gives no note. A git read that fails or is killed stores
// nothing.
function snapshotNote(input) {
  if (!input || typeof input !== 'object' || input.tool_name !== 'Bash') return null;
  if (typeof input.cwd !== 'string' || !input.cwd) return null;
  const at = locate(path.join(path.resolve(drivePath(input.cwd)), 'x'));
  if (!at) return null;
  const file = storeFile(at.runRoot, at.tree);
  const stored = readStored(file);
  const fresh = snapshot(at.tree, stored);
  if (!fresh) return null;
  const named = stored && stored.head === fresh.head && stored.stash === fresh.stash ? changedPaths(at.tree, stored, fresh) : [];
  store(file, fresh);
  if (!named.length) return null;
  return JSON.stringify({ hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: noteText(named) } });
}

// Updates the stored entry of one path after an Edit, Write, or NotebookEdit, so the next Bash comparison in that tree reads the edit
// as no change. A tree with no stored snapshot gets none: a partial snapshot would name every earlier dirty path at the next call.
function refreshPath(runRoot, tree, rel) {
  const file = storeFile(runRoot, tree);
  const stored = readStored(file);
  if (!stored) return;
  const e = entryOf(tree, rel, true);
  if (e) stored.entries[rel] = e;
  else delete stored.entries[rel];
  store(file, stored);
}

module.exports = { snapshotNote, refreshPath };
