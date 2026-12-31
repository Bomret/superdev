'use strict';

// revision-record.js: the local record of a plan revision, `<run-root>/revision.json`, and whose the standing revision is (ADR 0356).
//
// It is `{ id, elsewhere?, replaces?, plan, snapshotLess?, published?, states }`: `id` the one of the last entry of the revision history
// (`revision-history.js`), `elsewhere` true where the revision replaced one whose record is lost, `replaces` the history entry a
// replacement follows, `plan` the approved plan or null, `snapshotLess` true where the store carries no run state, `published` true
// once the anchor showed that last entry since the last start, or on such a store, and `states` each write's `{ state, ref? }` by its item, an absent one being open. The published run state carries the
// ledger's lines alone, so a revision with no record of its id began on another machine or lost its record, and what it wrote to the
// store is unknown. Only the machine that holds the record finishes or aborts it.

const path = require('path');
const { fail, readPresent } = require('./refusal.js');
const { getHeader } = require('./ledger.js');
const { lastId } = require('./revision-history.js');

const RECORD = 'revision.json';

// The record in the run root, whichever revision it is of, or null.
function storedRecord(root) {
  const text = readPresent(path.join(root, RECORD), 'utf8');
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    fail(`revise: ${path.join(root, RECORD)} is damaged (not JSON); the writes it recorded are unknown; without the file its record counts as lost`);
  }
}

// The record of the revision that stands in the ledger `lines`, or null.
function readRecord(root, lines) {
  const record = storedRecord(root);
  return record && record.id === lastId(lines) ? record : null;
}

// The same record, or the refusal of `revise <verb>` on a machine that lacks it.
function ownRecord(root, lines, verb) {
  return readRecord(root, lines) || fail(`revise ${verb}: this machine holds no record of the plan revision begun ${getHeader(lines, 'Revision')}; only the machine that holds it finishes or aborts it, and where that machine or its record is lost, /superdev:plan with Revise replaces the revision`);
}

module.exports = { RECORD, storedRecord, readRecord, ownRecord };
