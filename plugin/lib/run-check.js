'use strict';

// run-check.js: the digest check every scope.js verb that writes to a run makes before its write (ADR 0328, INV-0117).

const fs = require('fs');
const path = require('path');
const { REVIEW_LOG, readBytes, stateOf, sameState, readSide, writeSide, withRunLock } = require('./run-digest.js');
const { TRACE_FILE, readRunTrace } = require('./trace-log.js');
const { readPresent } = require('./refusal.js');
const { visible } = require('./printable.js');

const FILES = [['ledger.md', 'ledger'], [TRACE_FILE, 'journal'], ['dod.md', 'dod']];
// The files read as the ledger is: absent is a state the digest records, and a present file that cannot be read refuses.
const STRICT = new Set(['ledger.md', 'dod.md']);

// The digest of the review log, null for no log, and a state no seal equals for one that cannot be read.
function reviewLogState(root) {
  const file = path.join(root, REVIEW_LOG);
  return stateOf(readBytes(file)) || (fs.existsSync(file) ? {} : null);
}

// Compares `ledger.md`, `trace.jsonl`, and `dod.md` of `root` with the run's digest. A file that differs, and a file deleted while its digest
// is present, each print one warning on stderr naming the file. The digest then seals what is on disk and the verb goes on; no
// record is written for the edit. A file with no digest, as in a run an older release wrote, is sealed and reported on no stream.
// A ledger or `dod.md` present but unreadable refuses before any report or digest write. The check holds the digest lock, so no reader sees
// a file new under an old digest. A `trace.jsonl` that differed from a digest that was present also sets the sidecar's `traceEdited`
// flag, which the reseal leaves standing, so a reader of the trace as a record of what happened (`docs restart`) finds the edit
// whichever verb resealed the trace. An adopt's boundary (`adopted`) counts records of that trace, so a trace that is gone or
// holds fewer records lowers it to what is left.
// The review log is judged apart: one that differs from its seal, or stands with none, is reported once, takes the sidecar's
// `findingsEdited` mark, and is never sealed again, so its readers find it damaged until `findings reset` (INV-0201).
function checkRun(root) {
  withRunLock(root, () => {
    const side = readSide(root);
    let changed = false;
    for (const [name, key] of FILES) {
      const now = stateOf((STRICT.has(name) ? readPresent : readBytes)(path.join(root, name)));
      if (sameState(side[key], now)) continue;
      if (side[key]) {
        process.stderr.write(`scope.js: ${name} in ${visible(root)} was changed outside scope.js\n`);
        if (name === TRACE_FILE) side.traceEdited = true;
      }
      changed = true;
      if (now === null) delete side[key];
      else side[key] = now;
    }
    if (!side.findingsEdited && !sameState(side.findings, reviewLogState(root))) {
      process.stderr.write(`scope.js: ${REVIEW_LOG} in ${visible(root)} was changed outside scope.js\n`);
      side.findingsEdited = true;
      changed = true;
    }
    if (side.adopted > 0) {
      let count = side.adopted;
      // An unreadable trace keeps the boundary: its records may come back.
      try { count = readRunTrace(root).length; } catch { /* keep */ }
      if (count < side.adopted) {
        side.adopted = count;
        changed = true;
      }
    }
    if (changed) writeSide(root, side);
  });
}

module.exports = { checkRun };
