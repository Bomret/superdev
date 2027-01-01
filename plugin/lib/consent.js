'use strict';

// consent.js: the `consent --root` verb, the merge consent kind a scope holds, read from its run trace and the afk record: `typed`, `yes`,
// `quoted`, `carried`, `afk`, or `none` (ADR 0263, ADR 0268, ADR 0334, ADR 0345, INV-0196). The verb reads and writes nothing. `consent pending` and
// `consent record` in `consent-record.js`, `consent quote` in `consent-quote.js`, `consent withdraw` in `consent-withdraw.js`, and `consent review` in
// `consent-review.js` write the `consent` trace records this verb reads.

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
// no consent for that step. A recorded consent before the last submit step is withdrawn, as a carried one is. A `withdraw` record ends every kind,
// and no later block carries a consent until a new one is recorded; one recorded while that ship step still runs counts. Only `quoted` keeps to
// `quotedState` instead. Where `quoted` is false, a quoted consent counts for nothing. A `review` record, the claim of a review ship started, turns a
// standing `typed` or `yes` into `carried`, so the next ship step asks about deployment terms the operator has not seen (ADR 0370).
function judge(records, quoted) {
  const { ship, held, lifted } = sinceSubmit(records);
  if (held) return held;
  if (quoted && quotedState(records).standing) return 'quoted';
  return ship === 'blocked' && !lifted ? 'carried' : 'none';
}

// The state the last submit step's successors leave: `ship`, null where no ship step has been set, else 'running', 'blocked', or 'ended' for the
// latest one; `held`, the recorded consent standing, 'typed', 'yes', or 'carried' once a review claim took it; and `lifted`, whether a withdrawal has no `typed` or `yes` record after it.
function sinceSubmit(records) {
  const start = lastSubmit(records);
  let ship = null;
  let held = null;
  let lifted = false;
  for (const [i, r] of records.entries()) {
    if (r.kind === 'consent') {
      if (r.op === 'withdraw') {
        held = null;
        lifted = true;
      } else if (r.op === 'record' && (r.source === 'typed' || r.source === 'yes') && (ship !== 'running' || lifted)) {
        lifted = false;
        if (start >= 0 && i > start) held = r.source;
      } else if (r.op === 'review' && held) {
        held = 'carried';
      }
      continue;
    }
    if (r.kind !== 'step' || start < 0 || i <= start) continue;
    if (ship === 'running') {
      ship = r.op === 'block' && r.name === 'ship' ? 'blocked' : 'ended';
      if (ship === 'ended') held = null;
    }
    if (r.op === 'set' && r.name === 'ship') ship = 'running';
  }
  return { ship, held, lifted };
}

// The consent kinds a withdrawal ends, as `consent withdraw` names them. A ship step running on no recorded consent holds the one its block would carry.
function standingKinds(records) {
  const { ship, held, lifted } = sinceSubmit(records);
  const kinds = [held, quotedState(records).standing ? 'quoted' : null].filter(Boolean);
  return kinds.length || lifted || (ship !== 'running' && ship !== 'blocked') ? kinds : ['carried'];
}

// Whether a later `void` record cancels the quoted record at `i`: the one `consent quote` wrote for that entry and then refused.
const voided = (records, i) => records.slice(i + 1).some((v) => v.kind === 'consent' && v.op === 'void' && v.entry === records[i].entry);

// Whether a quoted consent stands, `endedAt`, the time of the last event that withdrew consent, or null, and `terms`, those of the last quoted
// record (INV-0271). It reads the whole trace: a
// quote counts from its record on, before the submit step and while a ship step runs included, and a ship step that ends in anything but its own
// block withdraws it, as a `withdraw` record does. A ship step set again over a running one is that step again.
function quotedState(records) {
  let running = false;
  let standing = false;
  let endedAt = null;
  let terms;
  for (const [i, r] of records.entries()) {
    if (r.kind === 'consent') {
      if (r.op === 'record' && r.source === 'quoted' && !voided(records, i)) {
        standing = true;
        terms = r.terms;
      }
      if (r.op === 'withdraw') {
        standing = false;
        endedAt = r.ts;
      }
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
  return { standing, endedAt, terms };
}

// Whether ship may start one scope review (INV-0289): the latest ship step after the last submit step ended blocked, a consent stands, and no
// `review` record follows the last consent recorded for it. Records before index `from` count for no consent.
function reviewStartFree(records, from) {
  const start = lastSubmit(records);
  const given = records.findLastIndex((r, i) => r.kind === 'consent' && r.op === 'record' && (r.source === 'quoted' ? !voided(records, i) : i > start));
  return given >= from && given >= 0 && sinceSubmit(records).ship === 'blocked' && judge(records, true) !== 'none'
    && !records.slice(given).some((r) => r.kind === 'consent' && r.op === 'review');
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
    else if (isStep(r, 'set', 'ship') || (r.kind === 'consent' && r.op === 'withdraw')) fresh = false;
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

// Whether `root`'s run lock names a conductor, whatever its session. `unreadable` is the answer for a lock that cannot be read: true for a caller that
// grants, so a quoted consent fails closed, and false for one that withdraws.
function conductorHolds(root, unreadable = true) {
  try {
    const held = readLock(path.join(root, 'run.lock'), 'consent');
    return held !== null && held.first.toLowerCase().startsWith('conducted ');
  } catch {
    return unreadable;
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

// The time of the last withdrawal, or null. A consent counts only where the operator's message or answer is newer.
const withdrawnAt = (records) => records.reduce((at, r) => (r.kind === 'consent' && r.op === 'withdraw' ? r.ts : at), null);

module.exports = { verbConsent, consentKind, conductedBy, conductorHolds, quotedState, standingKinds, withdrawnAt, afkCovers, sealedTrace, lastSubmit, reviewStartFree };
