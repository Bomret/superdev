'use strict';

// consent.js: the `consent` verb, the operator's carried merge consent for a scope, read from its run trace. It reads the run
// root and writes nothing (ADR 0263, ADR 0268, INV-0196).

const path = require('path');
const { fail } = require('./refusal.js');
const { readTrace, TRACE_FILE } = require('./trace-log.js');
const { readBytes, stateOf, sameState, readSide } = require('./run-digest.js');

// True when the latest ship step after the last `step` record setting submit ended in a `step` record blocking ship. A ship step
// ends at the first `step` record after it: a block naming ship carries the consent, and any other end withdraws it.
function carried(records) {
  const steps = records.filter((r) => r.kind === 'step');
  const last = steps.map((r) => r.op === 'set' && r.name === 'submit').lastIndexOf(true);
  if (last < 0) return false;
  let ship = null; // null: no ship step yet; 'running', 'blocked', or 'ended' for the latest one
  for (const r of steps.slice(last + 1)) {
    if (ship === 'running') ship = r.op === 'block' && r.name === 'ship' ? 'blocked' : 'ended';
    if (r.op === 'set' && r.name === 'ship') ship = 'running';
  }
  return ship === 'blocked';
}

// `consent --root` prints `carried` or `none`. An absent, empty, or unreadable trace, a trace with no submit step, and a trace that
// differs from the digest sidecar read `none`. Read-only verbs skip `checkRun`, so the digest comparison lives here.
function verbConsent(root, args) {
  if (args.length) fail(`consent: unrecognized argument "${args[0]}"`);
  const bytes = readBytes(path.join(root, TRACE_FILE));
  const sealed = bytes !== null && sameState(readSide(root).journal, stateOf(bytes));
  console.log(sealed && carried(readTrace(bytes.toString('utf8'))) ? 'carried' : 'none');
}

module.exports = { verbConsent };
