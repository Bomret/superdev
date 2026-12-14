'use strict';

// run-check.js: the digest check every scope.js verb that writes to a run makes before its write (ADR 0227, INV-0117).

const path = require('path');
const { readBytes, stateOf, sameState, readSide, writeSide, withRunLock } = require('./run-digest.js');
const { TRACE_FILE } = require('./trace-log.js');
const { readPresent } = require('./refusal.js');

const FILES = [['ledger.md', 'ledger'], [TRACE_FILE, 'journal']];

// Compares `ledger.md` and `trace.jsonl` of `root` with the run's digest. A file that differs, and a file deleted while its digest
// is present, each print one warning on stderr naming the file. The digest then seals what is on disk and the verb goes on; no
// record is written for the edit. A file with no digest, as in a run an older release wrote, is sealed and reported on no stream.
// A ledger present but unreadable refuses before any report or digest write. The check holds the digest lock, so no reader sees
// a file new under an old digest. Returns true when `trace.jsonl` differed from a digest that was present, so a caller that reads
// the trace as a record of what happened (`docs restart`) can treat the edited trace as untrusted.
function checkRun(root) {
  let traceEdited = false;
  withRunLock(root, () => {
    const side = readSide(root);
    let changed = false;
    for (const [name, key] of FILES) {
      const now = stateOf((name === 'ledger.md' ? readPresent : readBytes)(path.join(root, name)));
      if (sameState(side[key], now)) continue;
      if (side[key]) {
        process.stderr.write(`scope.js: ${name} in ${root} was changed outside scope.js\n`);
        if (name === TRACE_FILE) traceEdited = true;
      }
      changed = true;
      if (now === null) delete side[key];
      else side[key] = now;
    }
    if (changed) writeSide(root, side);
  });
  return traceEdited;
}

module.exports = { checkRun };
