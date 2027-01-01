'use strict';

// consent-review.js: `consent review`, the claim of the one scope review ship starts per recorded merge consent (ADR 0370, INV-0289). It reads the
// run's trace and, where the standing consent allows a start, records one `consent` record of `op` `review` before it prints. The claim stands when
// the session ends right after it.

const { fail } = require('./refusal.js');
const { appendTrace } = require('./trace-log.js');
const { withRunLock, readSide } = require('./run-digest.js');
const { conductorHolds, sealedTrace, reviewStartFree } = require('./consent.js');

// True when `root`'s trace is trusted and its consent still allows a start. An absent or unreadable trace, one edited outside scope.js
// (`traceEdited`, which every later reseal keeps), and a run a conductor holds read as spent. A consent from before an adopt reads as spent
// too: its claim may be on another machine.
function free(root) {
  const { traceEdited, adopted = 0 } = readSide(root);
  if (traceEdited || conductorHolds(root)) return false;
  const records = sealedTrace(root);
  return records !== null && reviewStartFree(records, adopted);
}

// `consent review --root <run-root>` prints `started` once the claim is written, and `spent` in every other case. The caller has run `checkRun`, so
// an edit made before this call is already in the sidecar.
function verbConsentReview(root, args) {
  if (args.length) fail(`consent review: unrecognized argument "${args[0]}"`);
  const claimed = withRunLock(root, () => free(root) && appendTrace(root, { kind: 'consent', op: 'review' }));
  console.log(claimed ? 'started' : 'spent');
}

module.exports = { verbConsentReview };
