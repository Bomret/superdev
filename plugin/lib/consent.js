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
const { readLock } = require('./run-lock.js');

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

// The relayed yes a conducted ship step starts on (INV-0221): `yes` where the last `consent` record after the last submit step is a `yes` and no
// ship step has been set since, so a yes a ship step already started on, one that blocked included, reads `none`. Typed, carried, and afk
// consent read `none`.
function freshYes(records) {
  const start = lastSubmit(records);
  if (start < 0) return 'none';
  let fresh = false;
  for (const r of records.slice(start + 1)) {
    if (r.kind === 'consent' && r.op === 'record') fresh = r.source === 'yes';
    else if (isStep(r, 'set', 'ship')) fresh = false;
  }
  return fresh ? 'yes' : 'none';
}

// `consent --root` prints `typed`, `yes`, `carried`, `afk`, or `none`. A trace that differs from the digest sidecar reads `none`, and so does an
// absent trace with no afk consent. Read-only verbs skip `checkRun`, so the digest comparison lives here. Afk consent reads the afk record only
// where `--session` names a session id (the main session's, which every step dispatch carries) and the run's own slug is the scope.
// `--conducted` prints `yes` or `none` by `freshYes` alone.
function verbConsent(cwd, root, args) {
  const conducted = args.includes('--conducted');
  if (conducted) args.splice(args.indexOf('--conducted'), 1);
  const session = takeOption(args, '--session', 'consent: ');
  if (args.length) fail(`consent: unrecognized argument "${args[0]}"`);
  if (session !== undefined && !SESSION_ID_RE.test(session)) fail(`consent: --session "${session}" is not a session id`);
  if (!conducted) {
    console.log(consentKind(cwd, root, session));
    return;
  }
  const bytes = readBytes(path.join(root, TRACE_FILE));
  const sealed = bytes !== null && sameState(readSide(root).journal, stateOf(bytes));
  console.log(sealed ? freshYes(readTrace(bytes.toString('utf8'))) : 'none');
}

// Whether `root`'s run lock reads `conducted <session>`: the main session conducts this run.
function conductedBy(root, session) {
  try {
    const held = readLock(path.join(root, 'run.lock'), 'consent');
    return held !== null && session !== undefined && held.first.toLowerCase() === `conducted ${session.toLowerCase()}`;
  } catch {
    return false;
  }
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

module.exports = { verbConsent, consentKind, conductedBy, judge, freshYes, lastSubmit };
