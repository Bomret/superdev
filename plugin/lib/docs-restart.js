'use strict';

// docs-restart.js: `docs restart`, the claim on a run's one doc-pass review restart (INV-0229). It reads the run's trace and,
// where the restart is still free, records one `docs-restart` record through the ordinary trace append.

const path = require('path');
const { appendTrace, readTrace, TRACE_FILE } = require('./trace-log.js');
const { readBytes, readSide } = require('./run-digest.js');

// True when the trace holds at least one record and no earlier claim. An absent, unreadable, or empty trace is no trusted
// record, so it reads as spent, and so does a trace the run's sidecar marks as edited outside scope.js (`traceEdited`, set by
// `checkRun` and left standing by every later reseal). A run whose ledger `adopt` wrote reads as spent too: its earlier claim may be
// on another machine.
function free(root) {
  const { traceEdited, adopted } = readSide(root);
  if (traceEdited || adopted !== undefined) return false;
  const bytes = readBytes(path.join(root, TRACE_FILE));
  if (bytes === null) return false;
  const records = readTrace(bytes.toString('utf8'));
  return records.length > 0 && !records.some((r) => r.kind === 'docs-restart');
}

// Prints `started` once the claim record is written, and `spent` in every other case. The caller has run `checkRun`, so an edit
// made before this call is already in the sidecar.
function verbDocsRestart(root) {
  const claimed = free(root) && appendTrace(root, { kind: 'docs-restart' });
  console.log(claimed ? 'started' : 'spent');
}

module.exports = { verbDocsRestart };
