'use strict';

// tree-snapshot.js: a run tree's snapshot for the shell-write note (ADR 0297). A snapshot holds the tree's HEAD, its stash count, and
// each dirty or untracked path with its content hash, read through one bounded `git status` from the tree root. A path the snapshot
// cannot hash within its bounds, or cannot read, is held as unhashed (ADR 0298). A path whose name git reports in bytes that are not
// valid UTF-8 is held as unhashed under a marker of its own: it is never read through its decoded name and never named, not for its
// content and not when it leaves the status listing, so ADR 0298's deletion rule has this one exception (INV-0214). It is stored per
// tree under the run root's `tree-snapshots/`, compared with the snapshot of the tree's previous Bash call, and turned into the note
// naming each path whose content changed since.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { isUtf8 } = require('buffer');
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

// The `git status --porcelain=v2 -z` output of `tree` as bytes, or null when git cannot answer within its bound (INV-0009).
function gitStatus(tree) {
  const r = spawnSync('git', ['--no-optional-locks', 'status', '--porcelain=v2', '--branch', '--show-stash', '-z', '--untracked-files=all'], {
    cwd: tree, encoding: 'buffer', timeout: GIT_BOUND_MS, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  return r.error || r.signal || r.status !== 0 ? null : r.stdout;
}

// The HEAD, the stash count, and the listed paths of a status output. Each path carries `gone`. It is true where the status says the
// working tree no longer holds the path, so a missing file is expected. It is false where a missing file means the path disappeared
// after the status call. Each path also carries `raw`, true where git reports its name in bytes that are not valid UTF-8. The output
// is split once into its NUL-terminated records, and each record is decoded once and judged by `isUtf8` once: the header fields of a
// record are ASCII, so a record that is not valid UTF-8 holds a path that is not.
function parseStatus(out) {
  const bufs = [];
  let at = 0;
  for (let end; (end = out.indexOf(0, at)) !== -1; at = end + 1) bufs.push(out.subarray(at, end));
  bufs.push(out.subarray(at));
  const recs = bufs.map((b) => b.toString('utf8'));
  const raw = bufs.map((b) => !isUtf8(b));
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
      paths.push({ p, gone: f[1][1] === 'D' || (f[1][0] === 'D' && f[1][1] === '.'), raw: raw[i] });
    } else if (rec.startsWith('2 ')) {
      const { f, p } = fields(rec, 9);
      paths.push({ p, gone: f[1][1] === 'D', raw: raw[i] });
      i++;
      paths.push({ p: recs[i], gone: true, raw: raw[i] });
    } else if (rec.startsWith('u ')) paths.push({ p: fields(rec, 10).p, gone: true, raw: raw[i] });
    else if (rec.startsWith('? ')) paths.push({ p: rec.slice(2), gone: false, raw: raw[i] });
  }
  return head === null ? null : { head, stash, paths };
}

// A regular file is hashed only up to this many bytes, and one snapshot reads at most the budget's bytes of file content, spent
// smallest file first (ADR 0298).
const FILE_CAP = 32 * 1024 * 1024;
const SNAPSHOT_BUDGET = 256 * 1024 * 1024;
const CHUNK = 1024 * 1024;

// The entry of a path the snapshot could not hash. It carries no `hash`, so it is neither a hashed file nor a deleted path.
const UNHASHED = { unhashed: true };

// The entry of a path whose name is not valid UTF-8. It is unhashed, so a reader that does not know `notUtf8` reads it as an unhashed
// entry. The marker keeps the path from being read through its decoded name and from being named.
const NOT_UTF8 = { unhashed: true, notUtf8: true };

// Opened without following a symlink and without blocking on a FIFO. Windows lacks both flags, and its open blocks on neither.
const OPEN_FLAGS = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0);

// The entry of one path: { hash } for a regular file or a symlink (hashed by its link text, never followed), { hash: null } for a
// deleted path, UNHASHED for a path the snapshot cannot hash, and undefined for a directory to skip, such as a nested repository.
// A FIFO, socket, or device is unhashed and never opened, so a writer blocked opening a FIFO stays blocked. A
// missing file that the status did not report as gone throws: it disappeared after the status call. Any other error holds the path
// as unhashed. The `budget` argument is { left } in bytes.
function entryOf(tree, rel, gone, budget) {
  const abs = path.join(tree, rel);
  try {
    const st = fs.lstatSync(abs);
    if (st.isDirectory()) return undefined;
    if (st.isSymbolicLink()) return { hash: crypto.createHash('sha256').update('link\0').update(fs.readlinkSync(abs)).digest('hex') };
    if (!st.isFile()) return UNHASHED;
    return hashFile(abs, budget);
  } catch (e) {
    if (!isAbsent(e)) return UNHASHED;
    if (gone) return { hash: null };
    throw e;
  }
}

// The entry of a file read through one descriptor: { hash } for a regular file read within its bound, UNHASHED for anything that is
// no regular file once opened, or whose size passes the bound before or while it is read. The bytes read are taken from `budget`,
// at most the bound, so the budget never drops below zero.
function hashFile(abs, budget) {
  const fd = fs.openSync(abs, OPEN_FLAGS);
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile()) return UNHASHED;
    const bound = Math.min(FILE_CAP, budget.left);
    if (st.size > bound) return UNHASHED;
    const h = crypto.createHash('sha256').update('file\0');
    const buf = Buffer.allocUnsafe(CHUNK);
    let read = 0;
    try {
      for (;;) {
        const n = fs.readSync(fd, buf, 0, Math.min(CHUNK, bound + 1 - read), null);
        if (n === 0) break;
        read += n;
        if (read > bound) return UNHASHED;
        h.update(buf.subarray(0, n));
      }
    } finally {
      budget.left -= Math.min(read, bound);
    }
    return { hash: h.digest('hex') };
  } finally {
    fs.closeSync(fd);
  }
}

// The snapshot of `tree`, or null when git cannot answer. Each listed path is hashed within the per-file cap and what remains of
// the snapshot's budget, and held as unhashed past either. The budget is spent smallest file first, paths of equal size in status
// order, so large build output keeps no small source file from being hashed. The entries keep status order. A name that is not valid
// UTF-8 takes no file system call, and its decoded name keys NOT_UTF8, so a valid file whose name decodes the same is not hashed.
function snapshot(tree) {
  const out = gitStatus(tree);
  if (out === null) return null;
  const parsed = parseStatus(out);
  if (!parsed) return null;
  const notUtf8 = new Set(parsed.paths.filter((x) => x.raw).map((x) => x.p));
  const sizes = parsed.paths.map(({ p }) => (notUtf8.has(p) ? 0 : sizeOf(path.join(tree, p))));
  const order = parsed.paths.map((_, i) => i).sort((a, b) => sizes[a] - sizes[b]);
  const found = [];
  const budget = { left: SNAPSHOT_BUDGET };
  for (const i of order) {
    const { p, gone } = parsed.paths[i];
    found[i] = notUtf8.has(p) ? NOT_UTF8 : entryOf(tree, p, gone, budget);
  }
  const entries = {};
  parsed.paths.forEach(({ p }, i) => {
    if (found[i]) entries[p] = found[i];
  });
  return { head: parsed.head, stash: parsed.stash, entries };
}

// The size `lstat` reports for a regular file at `abs`, or 0 for anything else and for a path it cannot read.
function sizeOf(abs) {
  try {
    const st = fs.lstatSync(abs);
    return st.isFile() ? st.size : 0;
  } catch {
    return 0;
  }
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

// The paths whose content differs between `stored` and `fresh`: changed, newly listed, or newly deleted. A path unhashed on either
// side is never named for its content, and is named only once deleted. A path `stored` held as a file, hashed or unhashed, that
// `fresh` no longer lists and the tree no longer holds is deleted too, such as a removed untracked file. A tracked file put back to
// its committed content still exists, and is not named. A path `stored` held as NOT_UTF8 is never named and never looked up.
function changedPaths(tree, stored, fresh) {
  const changed = Object.keys(fresh.entries).filter((p) => {
    const f = fresh.entries[p];
    const s = stored.entries[p];
    if (f.unhashed || (s && s.notUtf8)) return false;
    if (s && s.unhashed) return f.hash === null;
    return !s || s.hash !== f.hash;
  });
  const removed = Object.keys(stored.entries).filter((p) => {
    const s = stored.entries[p];
    return !s.notUtf8 && (s.hash || s.unhashed) && !fresh.entries[p] && missing(path.join(tree, p));
  });
  return [...changed, ...removed];
}

// Whether nothing, not even a dangling symlink, sits at `abs`. Any error other than an absent path reads as present.
function missing(abs) {
  try {
    fs.lstatSync(abs);
    return false;
  } catch (e) {
    return isAbsent(e);
  }
}

// Whether an lstat error says the path is absent: ENOENT, or ENOTDIR where a directory on the path became a file.
function isAbsent(e) {
  return e.code === 'ENOENT' || e.code === 'ENOTDIR';
}

// The note names at most this many paths, then a count of the rest.
const NOTE_PATHS = 10;

function noteText(paths) {
  const shown = paths.slice(0, NOTE_PATHS).map((p) => JSON.stringify(p)).join(', ');
  const rest = paths.length > NOTE_PATHS ? ` +${paths.length - NOTE_PATHS} more` : '';
  return `superdev: this Bash call left these files changed in the run tree, and no Edit or Write made the change: ${shown}${rest}. Make file edits through Edit and Write, never sed -i, a script, or a shell redirect. A git command, a formatter, or a generator is fine. If this call wrote none of these files, ignore this note.`;
}

// The hook output for a Bash call's hook input, or null for no note. A call outside every run tree makes no git call. A tree with
// no stored snapshot stores its baseline. A moved HEAD or a changed stash count stores the new snapshot. Otherwise the new snapshot
// is stored first and each changed path is named, so a store that fails gives no note. A git read that fails or is killed stores
// nothing.
function snapshotNote(input) {
  if (!input || typeof input !== 'object' || input.tool_name !== 'Bash') return null;
  if (typeof input.cwd !== 'string' || !input.cwd) return null;
  const at = locate(path.join(path.resolve(drivePath(input.cwd)), 'x'));
  if (!at) return null;
  const file = storeFile(at.runRoot, at.tree);
  const stored = readStored(file);
  const fresh = snapshot(at.tree);
  if (!fresh) return null;
  const named = stored && stored.head === fresh.head && stored.stash === fresh.stash ? changedPaths(at.tree, stored, fresh) : [];
  store(file, fresh);
  if (!named.length) return null;
  return JSON.stringify({ hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: noteText(named) } });
}

// Updates the stored entry of one path after an Edit, Write, or NotebookEdit, so the next Bash comparison in that tree reads the edit
// as no change. A tree with no stored snapshot gets none: a partial snapshot would name every earlier dirty path at the next call.
// The path is hashed within a budget of its own, the per-file cap, so it spends nothing from a snapshot's budget, and a file past
// the cap or unreadable is stored as unhashed.
function refreshPath(runRoot, tree, rel) {
  const file = storeFile(runRoot, tree);
  const stored = readStored(file);
  if (!stored) return;
  const e = entryOf(tree, rel, true, { left: FILE_CAP });
  if (e) stored.entries[rel] = e;
  else delete stored.entries[rel];
  store(file, stored);
}

module.exports = { snapshotNote, refreshPath };
