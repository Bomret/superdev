'use strict';

// consent.js: the `consent --root` verb, the merge consent kind a scope holds, read from its run trace and the afk record: `typed`, `yes`,
// `carried`, `afk`, or `none` (ADR 0263, ADR 0268, ADR 0334, INV-0196). The verb reads and writes nothing. `consent pending` and `consent record`,
// which write the `consent` trace records this verb reads, live in `consent-record.js`.

const path = require('path');
const { fail } = require('./refusal.js');
const { takeOption } = require('./options.js');
const { readTrace, TRACE_FILE } = require('./trace-log.js');
const { readBytes, stateOf, sameState, readSide } = require('./run-digest.js');
const { SESSION_ID_RE } = require('./session-transcript.js');
const { coversScope } = require('./afk-record.js');

const isStep = (r, op, name) => r.kind === 'step' && r.op === op && (name === undefined || r.name === name);

// The index in `records` of the last `step` record setting submit, or `-1`.
const lastSubmit = (records) => records.reduce((at, r, i) => (isStep(r, 'set', 'submit') ? i : at), -1);

// The merge consent kind the trace holds as of the start of the current ship step: `typed` or `yes` for a recorded consent, `carried` where the
// latest ship step after the last `step` record setting submit ended in a `step` record blocking ship, else `none`. A ship step ends at the
// first `step` record after it: a block naming ship carries the consent, and any other end withdraws it, a recorded consent included. A
// ship step that blocks and is set again is one ship step, so its waits never withdraw. A `consent` record written while a ship step runs is
// no consent for that step. A recorded consent before the last submit step is withdrawn, as a carried one is.
function judge(records) {
  const start = lastSubmit(records);
  if (start < 0) return 'none';
  let ship = null; // null: no ship step yet; 'running', 'blocked', or 'ended' for the latest one
  let held = null; // 'typed' or 'yes': the recorded consent standing
  for (const r of records.slice(start + 1)) {
    if (r.kind === 'consent') {
      if (r.op === 'record' && (r.source === 'typed' || r.source === 'yes') && ship !== 'running') held = r.source;
      continue;
    }
    if (r.kind !== 'step') continue;
    if (ship === 'running') {
      ship = r.op === 'block' && r.name === 'ship' ? 'blocked' : 'ended';
      if (ship === 'ended') held = null;
    }
    if (r.op === 'set' && r.name === 'ship') ship = 'running';
  }
  return held || (ship === 'blocked' ? 'carried' : 'none');
}

// `consent --root` prints `typed`, `yes`, `carried`, `afk`, or `none`. A trace that differs from the digest sidecar reads `none`, and so does an
// absent trace with no afk consent. Read-only verbs skip `checkRun`, so the digest comparison lives here. Afk consent reads the afk record only
// where `--session` names a session id (the main session's, which every step dispatch carries) and the run's own slug is the scope.
function verbConsent(cwd, root, args) {
  const session = takeOption(args, '--session', 'consent: ');
  if (args.length) fail(`consent: unrecognized argument "${args[0]}"`);
  if (session !== undefined && !SESSION_ID_RE.test(session)) fail(`consent: --session "${session}" is not a session id`);
  console.log(consentKind(cwd, root, session));
}

// The verdict `consent --root` prints for a validated `session` (or none): the one read the pull-request merge verb shares.
function consentKind(cwd, root, session) {
  const bytes = readBytes(path.join(root, TRACE_FILE));
  if (bytes !== null && !sameState(readSide(root).journal, stateOf(bytes))) return 'none';
  const kind = bytes === null ? 'none' : judge(readTrace(bytes.toString('utf8')));
  return kind === 'none' && session !== undefined && afkCovers(cwd, session, path.basename(root)) ? 'afk' : kind;
}

// `afk consent`'s verdict for `slug`. An unreadable or damaged afk record, or a directory outside a repository, reads as no consent.
function afkCovers(cwd, session, slug) {
  try {
    return coversScope(cwd, session, slug);
  } catch {
    return false;
  }
}

module.exports = { verbConsent, consentKind, judge, lastSubmit };
