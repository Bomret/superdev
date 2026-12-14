'use strict';

// docs-restart.js: `docs restart`, the claim on a run's one doc-pass review restart (INV-0229). It reads the run's trace and,
// where the restart is still free, records one `docs-restart` record through the ordinary trace append.

const path = require('path');
const { appendTrace, readTrace, TRACE_FILE } = require('./trace-log.js');
const { readBytes } = require('./run-digest.js');

// True when the trace holds at least one record and no earlier claim. An absent, unreadable, or empty trace is no trusted
// record, so it reads as spent.
function free(root) {
  const bytes = readBytes(path.join(root, TRACE_FILE));
  if (bytes === null) return false;
  const records = readTrace(bytes.toString('utf8'));
  return records.length > 0 && !records.some((r) => r.kind === 'docs-restart');
}

// Prints `started` once the claim record is written, and `spent` in every other case. `traceEdited` is the caller's `checkRun`
// verdict: a trace that differed from its digest at this call is tampered, so it reads as spent although `checkRun` has resealed it.
function verbDocsRestart(root, traceEdited) {
  const claimed = !traceEdited && free(root) && appendTrace(root, { kind: 'docs-restart' });
  console.log(claimed ? 'started' : 'spent');
}

module.exports = { verbDocsRestart };
