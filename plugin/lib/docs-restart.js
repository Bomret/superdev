'use strict';

// docs-restart.js: `docs restart`, the claim on a run's one doc-pass review restart (INV-0229). It reads the run's trace and,
// where the restart is still free, records one `ledger docs restart` claim line through the ordinary trace append.

const path = require('path');
const { appendTrace, readTrace } = require('./trace-log.js');
const { readBytes } = require('./run-digest.js');

// True when the trace holds at least one line, no earlier claim, and no `tamper trace.log` line. An absent, unreadable, or empty
// trace is no trusted record, so it reads as spent.
function free(root) {
  const bytes = readBytes(path.join(root, 'trace.log'));
  if (bytes === null) return false;
  const events = readTrace(bytes.toString('utf8'));
  if (!events.length) return false;
  return !events.some((e) => (e.kind === 'ledger' && e.fields[0] === 'docs' && e.fields[1] === 'restart')
    || (e.kind === 'tamper' && e.fields[0] === 'trace.log'));
}

// Prints `started` once the claim line is written, and `spent` in every other case. The caller's `checkRun` has already turned
// an outside edit of the trace into a `tamper trace.log` line.
function verbDocsRestart(root) {
  const claimed = free(root) && appendTrace(root, { kind: 'ledger', fields: ['docs', 'restart'] });
  console.log(claimed ? 'started' : 'spent');
}

module.exports = { verbDocsRestart };
