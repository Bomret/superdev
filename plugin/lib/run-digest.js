'use strict';

// run-digest.js: the digest sidecar of a run root and the lock that keeps it in step with the files it seals (ADR 0328).

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { writeFileAtomic } = require('./atomic-write.js');

// `<run-root>/digest.json` is one JSON object: `ledger`, `journal`, `dod`, and `findings` are each `{ size, sha256 }` of `ledger.md`,
// `trace.jsonl`, `dod.md`, and `findings.json` as scope.js last wrote them. A key that is absent seals nothing, so the first check of that file seals it and reports nothing.
// `traceEdited: true` records that a check found `trace.jsonl` changed outside scope.js while its digest was present; the reseal
// that follows does not clear it, and only a trace moved aside (`init`'s rotation) or the sidecar's removal does (`run-check.js`).
// `findingsEdited: true` records the same of `findings.json`, the review log, which no check seals again: the mark ends where the log is
// moved aside (`review-log.js`, `init`'s rotation).
// `adopted: <n>` records that `adopt` or `follow --apply` wrote the run's ledger over a run root whose trace held n records (ADR 0353). Every reseal keeps
// it, `checkRun` lowers n where the trace is gone or shorter, a rotation of a closed run drops it, and it stays in the run root: no
// snapshot carries it.
// Any other key is dropped on read, so a sidecar an older release wrote, holding a `trace` key, seals the trace on its first check.
// An unreadable sidecar reads as an empty one.
const SIDECAR = 'digest.json';
// The review log's file name (`review-log.js`).
const REVIEW_LOG = 'findings.json';
// `<run-root>/digest.lock` is created exclusively, holds its owner's token (`<pid>-<uuid>`), and is removed by that owner when it is
// done. A holder keeps it for milliseconds. A waiter breaks it only when the process its token names is dead, or when it is older
// than LOCK_STALE_MS, far above any hold; it waits for a live holder without a budget. A process that holds a root's lock and takes
// it again runs inside its own hold, so no verb waits on itself.
const LOCK = 'digest.lock';
const LOCK_STALE_MS = 30000;

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
// The roots this process holds the lock of.
const heldRoots = new Set();

// The file's bytes, or null when it is absent or unreadable.
function readBytes(file) {
  try {
    return fs.readFileSync(file);
  } catch {
    return null;
  }
}

// The digest of some bytes, or null for no file.
const stateOf = (buf) => (buf === null ? null : { size: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') });
function sameState(a, b) {
  if (a == null || b == null) return a == b;
  return a.size === b.size && a.sha256 === b.sha256;
}

const validState = (s) => s && typeof s === 'object' && Number.isInteger(s.size) && typeof s.sha256 === 'string';

function readSide(root) {
  let side;
  try {
    side = JSON.parse(fs.readFileSync(path.join(root, SIDECAR), 'utf8'));
  } catch {
    return {};
  }
  if (!side || typeof side !== 'object') return {};
  const out = {};
  for (const k of ['ledger', 'journal', 'dod', 'findings']) if (validState(side[k])) out[k] = { size: side[k].size, sha256: side[k].sha256 };
  for (const k of ['traceEdited', 'findingsEdited']) if (side[k] === true) out[k] = true;
  if (Number.isInteger(side.adopted)) out.adopted = side.adopted;
  return out;
}

// Atomic, like the ledger write. A failure is silent: the work this records must not fail for its digest.
function writeSide(root, side) {
  try {
    writeFileAtomic(path.join(root, SIDECAR), JSON.stringify(side) + '\n');
  } catch {
    // simplicity: silent by design; ceiling: a lost sidecar write leaves the old digest, which the next check reports as an outside edit; upgrade: surface the error if that bites
  }
}

function lockAge(lock) {
  try {
    return Date.now() - fs.statSync(lock).mtimeMs;
  } catch {
    return 0;
  }
}

// The pid a lock's token names, or null for an empty or malformed token.
function tokenPid(token) {
  const m = /^(\d+)-/.exec(token);
  return m ? Number(m[1]) : null;
}

// Whether no process has this pid. EPERM means a live process of another user.
function isDead(pid) {
  try {
    process.kill(pid, 0);
    return false;
  } catch (e) {
    return e.code === 'ESRCH';
  }
}

// Moves the lock aside and removes it, when it still holds `token`. A lock another holder took in between is put back.
// simplicity: two waiters that both judge one dead holder can each move aside; ceiling: the later move may take a lock the first
// waiter just created and put it back with a link, so two holders overlap for a few milliseconds at worst; upgrade: a lock directory with an owner record.
function breakLock(lock, token) {
  const aside = `${lock}.broken-${process.pid}-${Date.now()}`;
  try {
    fs.renameSync(lock, aside);
  } catch { return; /* the holder released it first */ }
  try {
    if (fs.readFileSync(aside, 'utf8') !== token) {
      try { fs.linkSync(aside, lock); } catch { /* another holder took the lock again: the displaced one stands */ }
    }
  } catch { /* unreadable: removed below */ }
  try { fs.rmSync(aside, { force: true }); } catch { /* nothing to clean */ }
}

// Removes the lock only while it still holds `token`: a holder whose lock was broken must not remove the next holder's.
// simplicity: the read and the removal are two steps; ceiling: a lock broken and retaken between them is removed, which at worst yields one false outside-edit report.
function releaseLock(lock, token) {
  try {
    if (fs.readFileSync(lock, 'utf8') === token) fs.rmSync(lock, { force: true });
  } catch { /* the lock is already gone */ }
}

// Runs `fn` holding the run's lock. A root the lock cannot be created in (absent, read-only) runs `fn` unlocked. A process that
// already holds the root's lock runs `fn` inside that hold.
function withRunLock(root, fn) {
  const key = path.resolve(root);
  if (heldRoots.has(key)) return fn();
  const lock = path.join(root, LOCK);
  const token = `${process.pid}-${crypto.randomUUID()}`;
  let held = false;
  for (;;) {
    try {
      const fd = fs.openSync(lock, 'wx');
      held = true;
      try { fs.writeSync(fd, token); } catch { /* an empty lock still ages out */ }
      fs.closeSync(fd);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') break;
    }
    let seen = '';
    try { seen = fs.readFileSync(lock, 'utf8'); } catch { /* released: the next attempt takes it */ }
    const pid = tokenPid(seen);
    if (lockAge(lock) > LOCK_STALE_MS || (pid !== null && isDead(pid))) breakLock(lock, seen);
    else sleep(5);
  }
  if (held) heldRoots.add(key);
  try {
    return fn();
  } finally {
    if (held) {
      heldRoots.delete(key);
      releaseLock(lock, token);
    }
  }
}

// `fn` over `(root, ...args)`, each call inside one hold of the root's lock: a verb's read of the ledger and its write back.
const underRunLock = (fn) => (root, ...args) => withRunLock(root, () => fn(root, ...args));

// Writes `<root>/<name>` atomically and seals it under `key`, inside one hold of the root's lock, so the file and its digest
// change together. A caller that read the file first holds the lock across both, and this hold nests inside it.
function writeSealed(root, name, key, content) {
  const buf = Buffer.from(content, 'utf8');
  withRunLock(root, () => {
    writeFileAtomic(path.join(root, name), buf);
    const side = readSide(root);
    side[key] = stateOf(buf);
    writeSide(root, side);
  });
}

module.exports = { SIDECAR, REVIEW_LOG, LOCK, underRunLock, readBytes, stateOf, sameState, readSide, writeSide, withRunLock, writeSealed };
