'use strict';

// consent.js: the `consent --root` verb, the merge consent kind a scope holds, read from its run trace and the afk record: `typed`, `yes`,
// `quoted`, `carried`, `afk`, or `none` (ADR 0263, ADR 0268, ADR 0334, ADR 0345, INV-0196). The verb reads and writes nothing. `consent pending` and
// `consent record` in `consent-record.js` and `consent quote` in `consent-quote.js` write the `consent` trace records this verb reads.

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
// no consent for that step. A recorded consent before the last submit step is withdrawn, as a carried one is. Only `quoted` keeps to
// `quotedState` instead. Where `quoted` is false, a quoted consent counts for nothing.
function judge(records, quoted) {
  const kind = judgeSinceSubmit(records);
  return (kind === 'none' || kind === 'carried') && quoted && quotedState(records).standing ? 'quoted' : kind;
}

function judgeSinceSubmit(records) {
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

// Whether a quoted consent stands, and `endedAt`, the time of the last event that withdrew consent, or null (INV-0271). It reads the whole trace: a
// quote counts from its record on, before the submit step and while a ship step runs included, and a ship step that ends in anything but its own
// block withdraws it. A ship step set again over a running one is that step again.
function quotedState(records) {
  let running = false;
  let standing = false;
  let endedAt = null;
  for (const r of records) {
    if (r.kind === 'consent') {
      if (r.op === 'record' && r.source === 'quoted') standing = true;
      continue;
    }
    if (r.kind !== 'step') continue;
    const setsShip = isStep(r, 'set', 'ship');
    if (running && !setsShip && !isStep(r, 'block', 'ship')) {
      standing = false;
      endedAt = r.ts;
    }
    running = setsShip;
  }
  return { standing, endedAt };
}

// The relayed yes a conducted ship step starts on (INV-0221): `yes` where the last `consent` record after the last submit step is a `yes` and no
// ship step has been set since, so a yes a ship step already started on, one that blocked included, reads `none`. Typed, carried, and afk
// consent read `none`, and a quoted record changes nothing.
function freshYes(records) {
  const start = lastSubmit(records);
  if (start < 0) return 'none';
  let fresh = false;
  for (const r of records.slice(start + 1)) {
    if (r.kind === 'consent' && r.op === 'record' && r.source !== 'quoted') fresh = r.source === 'yes';
    else if (isStep(r, 'set', 'ship')) fresh = false;
  }
  return fresh ? 'yes' : 'none';
}

// `consent --root` prints `typed`, `yes`, `quoted`, `carried`, `afk`, or `none`. A trace that differs from the digest sidecar reads `none`, and so does an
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
  const records = sealedTrace(root);
  console.log(records === null ? 'none' : freshYes(records));
}

// The records of `root`'s trace, or null where the trace is absent or differs from the digest sidecar.
function sealedTrace(root) {
  const bytes = readBytes(path.join(root, TRACE_FILE));
  return bytes !== null && sameState(readSide(root).journal, stateOf(bytes)) ? readTrace(bytes.toString('utf8')) : null;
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

// Whether `root`'s run lock names a conductor, whatever its session. A lock that cannot be read counts as one, so a quoted consent fails closed.
function conductorHolds(root) {
  try {
    const held = readLock(path.join(root, 'run.lock'), 'consent');
    return held !== null && held.first.toLowerCase().startsWith('conducted ');
  } catch {
    return true;
  }
}

// The verdict `consent --root` prints for a validated `session` (or none): the one read the pull-request merge verb shares. `quoted: false` reads no
// quoted consent, as an unattended merge does.
function consentKind(cwd, root, session, { quoted = true } = {}) {
  const bytes = readBytes(path.join(root, TRACE_FILE));
  if (bytes !== null && !sameState(readSide(root).journal, stateOf(bytes))) return 'none';
  const kind = bytes === null ? 'none' : judge(readTrace(bytes.toString('utf8')), quoted);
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

module.exports = { verbConsent, consentKind, conductedBy, conductorHolds, quotedState, sealedTrace, lastSubmit };
