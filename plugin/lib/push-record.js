'use strict';

// push-record.js: the run root's record of the remote tips this machine knows of each slice branch, the tips a push may replace (ADR 0354, INV-0169).
//
// `<run-root>/pushed-tips.json` is one JSON object: a slice branch's name to the list of full commit ids known for it. A
// confirmed push leaves the pushed tip alone. A push whose result is not known leaves the tip it tried, and the remote tip
// it was built on, beside the tips known before, so whichever of them the remote holds afterwards is known. The file is no git ref, so no fetch changes it.

const fs = require('fs');
const path = require('path');
const { withRunLock } = require('./run-digest.js');
const { writeFileAtomic } = require('./atomic-write.js');

const PUSH_RECORD = 'pushed-tips.json';

// An absent, unreadable, or malformed record knows no tip, so only a fast-forward is pushed.
function readRecord(root) {
  try {
    const record = JSON.parse(fs.readFileSync(path.join(root, PUSH_RECORD), 'utf8'));
    return record && typeof record === 'object' && !Array.isArray(record) ? record : {};
  } catch {
    return {};
  }
}

// The tips known of `branch`, an empty list where none is.
function knownTips(root, branch) {
  const tips = readRecord(root)[branch];
  return Array.isArray(tips) ? tips : [];
}

// Replaces the tips known of `branch`. The read of the other branches' tips and the write share one hold of the run's
// lock. A failed write throws and leaves the record as it was.
function recordTips(root, branch, tips) {
  withRunLock(root, () => writeFileAtomic(path.join(root, PUSH_RECORD), JSON.stringify({ ...readRecord(root), [branch]: [...new Set(tips)] }, null, 2) + '\n'));
}

module.exports = { PUSH_RECORD, knownTips, recordTips };
