'use strict';

// push-record.js: the run root's record of the remote tips this machine knows of the run's branches (ADR 0354, INV-0169).
//
// `<run-root>/pushed-tips.json` is one JSON object: a slice branch's name to the list of full commit ids known for it, the
// tips a push may replace. A confirmed push leaves the pushed tip alone. A push whose result is not known leaves the tip it
// tried, and the remote tip it was built on, beside the tips known before, so whichever of them the remote holds afterwards
// is known. A handover records a slice's local tip before its first network call, for a push the operator makes by hand. The
// list therefore does not prove that the remote ever held a tip. The scope and integration branch have such a list only where
// an earlier run of the scope name left them a tip (`carryOver`), until the new run's first push. The key `confirmed` proves
// that the remote held a tip: it maps each branch to the last one a push of this machine or a fetch confirmed there. For the
// scope and integration branch it is also the tip a push may replace where base holds its content. The key `deleted` lists the
// branches this machine deleted on the remote since, so a confirmed tip whose branch is gone and not listed there was deleted
// elsewhere. The file is no git ref, so no fetch changes it.

const fs = require('fs');
const path = require('path');
const { resolveCommit } = require('./git-spawn.js');
const { withRunLock } = require('./run-digest.js');
const { writeFileAtomic } = require('./atomic-write.js');

const PUSH_RECORD = 'pushed-tips.json';

const objectOr = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

// An absent, unreadable, or malformed record knows no tip, so only a fast-forward is pushed.
function readRecord(root) {
  try {
    return objectOr(JSON.parse(fs.readFileSync(path.join(root, PUSH_RECORD), 'utf8')));
  } catch {
    return {};
  }
}

// The tips known of `branch`, an empty list where none is.
function knownTips(root, branch) {
  const tips = readRecord(root)[branch];
  return Array.isArray(tips) ? tips : [];
}

// Each branch of the run to the last tip the remote is confirmed to have held of it.
function confirmedTips(root) {
  return new Map(Object.entries(objectOr(readRecord(root).confirmed)).filter(([, tip]) => typeof tip === 'string' && /^[0-9a-f]{40,64}$/.test(tip)));
}

// The tip the remote is expected to hold `branch` at or past: the confirmed one, or null where none is or this machine
// deleted the branch since.
function expectedTip(root, branch) {
  const { deleted } = readRecord(root);
  return Array.isArray(deleted) && deleted.includes(branch) ? null : confirmedTips(root).get(branch) || null;
}

// Writes the record `change` makes of the one that stands. The read and the write share one hold of the run's lock. A failed
// write throws and leaves the record as it was.
function update(root, change) {
  withRunLock(root, () => writeFileAtomic(path.join(root, PUSH_RECORD), JSON.stringify(change(readRecord(root)), null, 2) + '\n'));
}

// Replaces the tips known of `branch`.
const recordTips = (root, branch, tips) => update(root, (record) => ({ ...record, [branch]: [...new Set(tips)] }));

// Whether the local `branch` still names `tip`, asked after a push that named the branch: that push sent the commit the branch
// named when git read it, which is `tip` only where the branch did not move. A read a signal ended says no.
function stillAt(cwd, branch, tip) {
  try {
    return resolveCommit(`refs/heads/${branch}`, cwd) === tip;
  } catch (e) {
    if (!e.noVerdict) throw e;
    return false;
  }
}

// Records that the remote holds `branch` at `tip`. A failed write is silent: `follow` then reads the tip as work of this
// machine alone and stops.
function recordConfirmed(root, branch, tip) {
  try {
    update(root, (record) => confirmedAt(record, branch, tip));
  } catch { /* the push or fetch it records has succeeded */ }
}

const confirmedAt = (record, branch, tip) => ({ ...record, confirmed: { ...objectOr(record.confirmed), [branch]: tip }, ...(record.deleted && { deleted: deletedBut(record, branch) }) });

// Records that a push of this machine put the scope or integration branch `branch` on the remote at `tip`, which takes the
// place of a tip carried over from an earlier run. A failed write is silent, as in `recordConfirmed`.
function recordScopePush(root, branch, tip) {
  try {
    update(root, ({ [branch]: carried, ...record }) => confirmedAt(record, branch, tip));
  } catch { /* the push it records has succeeded */ }
}

// Leaves of a finished run's record only its scope and integration tips, as known tips: the new run of the same scope name may
// replace them, and expects the remote to hold none of them. A record with no such tip is removed. A failed write throws.
function carryOver(root) {
  const confirmed = confirmedTips(root);
  const names = [...Object.keys(readRecord(root)), ...confirmed.keys()].filter((name) => name.includes('/') && !name.startsWith('slice/'));
  const carried = names.map((name) => [name, [...new Set([...knownTips(root, name), confirmed.get(name)])].filter(Boolean)]);
  if (carried.length) update(root, () => Object.fromEntries(carried));
  else fs.rmSync(path.join(root, PUSH_RECORD), { force: true });
}

const deletedBut = (record, branch) => (Array.isArray(record.deleted) ? record.deleted : []).filter((b) => b !== branch);

// Records that this machine deleted `branch` on the remote. A failed write is silent: a later push then reads the branch as
// deleted elsewhere and stops.
function recordDeleted(root, branch) {
  try {
    update(root, (record) => ({ ...record, deleted: [...deletedBut(record, branch), branch] }));
  } catch { /* the delete it records has succeeded */ }
}

module.exports = { PUSH_RECORD, knownTips, confirmedTips, expectedTip, recordTips, stillAt, recordConfirmed, recordScopePush, recordDeleted, carryOver };
