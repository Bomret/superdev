'use strict';

// revision.js: the `revise` verbs that start, record, and end a plan revision: `begin`, `replace`, `plan`, `published`, `writing`, `wrote`, `writes`, and `abort` (ADR 0356).
// `revise check` and `revise apply` are in `revise-apply.js`.
//
// A revision stands while the ledger holds `**Revision:** <started at, UTC>`, and `revision-record.js` holds its local record.
// `replace` alone acts on a revision that has none here.

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { takeOption } = require('./options.js');
const { SESSION_ID_RE } = require('./session-transcript.js');
const { headerRe, getHeader, insertHeader, readLines, writeLines } = require('./ledger.js');
const { historyOf, addEntry, namePlanned, writeHistory, carryAborted } = require('./revision-history.js');
const { RECORD, storedRecord, readRecord, ownRecord } = require('./revision-record.js');
const { readAnchorBody, publishedHistory, newestHistory, publishInto } = require('./run-state.js');
const { appendTrace, readRunTrace } = require('./trace-log.js');
const { withRunLock } = require('./run-digest.js');
const { writeFileAtomic } = require('./atomic-write.js');
const { readLock, lockJudge } = require('./run-lock.js');
const { conductorHolds, standingKinds } = require('./consent.js');
const { activePending } = require('./consent-record.js');
const { batchCovers } = require('./afk-record.js');
const { readBack, visible } = require('./printable.js');

// The stages a revision starts at. From `submitted` on the pull request is under review by people, so the plan stands.
const REVISABLE = ['planned', 'implementing', 'merged', 'reviewed', 'documented-unreviewed', 'documented'];
const REMEDY = 'plan a new feature that waits on this one instead';
// What a call with `--snapshot-less` prints. No verb reads the store document, so the caller compares the line with it.
const GATE_OFF = 'publish gate off: --snapshot-less says that this store carries no run state, so no anchor shows the revision to another machine';

// Whether a revision stands in `lines` whose record is this machine's own and shows no store write.
function wroteNothing(root, lines) {
  const record = getHeader(lines, 'Revision') === null ? null : readRecord(root, lines);
  return record !== null && !Object.keys(record.states).length;
}
const takesRevision = (stage) => REVISABLE.includes(stage);
// The ledger `published` with the revision that stands in `lines`, whose history goes on from its own. The record names the last entry,
// so it stays this revision's own.
function carryStanding(published, lines) {
  const shown = historyOf(published);
  const next = [...published];
  if (getHeader(next, 'Revision') === null) insertHeader(next, 'Revision', getHeader(lines, 'Revision'));
  writeHistory(next, historyOf(lines));
  return carryAborted(next, shown);
}
const writeRecord = (root, record) => writeFileAtomic(path.join(root, RECORD), JSON.stringify(record, null, 2) + '\n');

// The ledger's lines while a revision stands, or a refusal.
function standing(root, verb) {
  const lines = readLines(root);
  if (getHeader(lines, 'Revision') === null) fail(`revise ${verb}: no plan revision stands on this run`);
  return lines;
}

// Why the lock `held` stops `session`, or null. A run whose last step record is a block has stopped, and a fresh lock with neither a
// holder nor a standing step marks a run between two steps, where no step runs.
function heldElsewhere(root, held, judge, session, step) {
  if (held === null) return null;
  const revising = held.first.toLowerCase().startsWith('revise ');
  if (held.session === session || held.first.toLowerCase() === `revise ${session}`) return null;
  if (!revising) {
    const last = readRunTrace(root).findLast((r) => r.kind === 'step');
    if ((last && last.op === 'block') || (!held.session && step === null)) return null;
  }
  return judge(held).live ? `another session holds this run (${held.text}, ${Math.round(held.age / 60000)} min old)` : null;
}

// Names `session` as the holder of the run lock, by its first line and, where the session list knows it, by the holder lines.
function takeLock(root, judge, session) {
  const { ids } = judge.sessions();
  const holder = ids && ids.has(session) ? ['command=plan', 'step=plan', `session=${session}`] : [];
  writeFileAtomic(path.join(root, 'run.lock'), [`revise ${session}`, ...holder].join('\n') + '\n');
}

// Runs `act(lines, lock)` for `revise <verb> --session <uuid>` in one hold of the digest lock, once the run takes a revision by
// that session, and returns its value. `lock()` takes the run lock for the session.
function forSession(root, verb, args, act) {
  const given = takeOption(args, '--session', `revise ${verb}: `);
  if (args.length) fail(`revise ${verb}: unrecognized argument "${args[0]}"`);
  if (given === undefined || !SESSION_ID_RE.test(given)) fail(`revise ${verb}: --session needs the main session's id`);
  const session = given.toLowerCase();
  const judge = lockJudge();
  // Read before the hold, which lasts for milliseconds.
  judge.sessions();
  return withRunLock(root, () => {
    let lines;
    try {
      lines = readLines(root);
    } catch (e) {
      fail(`revise ${verb}: the run's state cannot be read (${e.isRefusal ? e.message : e.code || e.message}); ${REMEDY}`);
    }
    const stage = getHeader(lines, 'Stage');
    if (!takesRevision(stage)) fail(`revise ${verb}: the run is at stage "${stage || 'none'}", which takes no plan revision; ${REMEDY}`);
    if (conductorHolds(root)) fail(`revise ${verb}: a conductor holds this run, and only an attended run is revised; stop the conductor first`);
    const held = readLock(path.join(root, 'run.lock'), `revise ${verb}`);
    const blocked = heldElsewhere(root, held, judge, session, getHeader(lines, 'Step'));
    if (blocked) fail(`revise ${verb}: ${blocked}; end that session or let it stop, then begin again`);
    return act(lines, () => takeLock(root, judge, session));
  });
}

// `revise begin --root <run-root> --session <uuid>`. The consents end before the line is written, so a cut between them leaves no
// standing revision beside a consent it should have ended. A resumed revision needs a new read-back before its next store write,
// because another machine can have replaced it since the last one.
function begin(cwd, root, args) {
  const out = forSession(root, 'begin', args, (lines, lock) => {
    const started = getHeader(lines, 'Revision');
    if (started !== null) {
      const record = ownRecord(root, lines, 'begin');
      if (record.published && !record.snapshotLess) writeRecord(root, { ...record, published: false });
      lock();
      return [`resumed ${started}${record.elsewhere ? ' replaced' : ''}`];
    }
    const records = readRunTrace(root);
    const kinds = [...standingKinds(records), ...(activePending(records) ? ['waiting'] : [])];
    const batch = batchCovers(cwd, path.basename(root));
    const now = new Date().toISOString();
    if (!appendTrace(root, { kind: 'consent', op: 'withdraw' }) || !appendTrace(root, { kind: 'revision', op: 'begin' })) {
      fail('revise begin: the run trace cannot be written, so an earlier merge consent would stand; no revision began');
    }
    writeRecord(root, { id: addEntry(lines, 'begun'), plan: null, states: {} });
    writeLines(root, insertHeader(lines, 'Revision', now));
    lock();
    return ['begun', ...(kinds.length ? [`ended ${kinds.join(', ')} consent`] : []), ...(batch ? ['ended the unattended batch consent for this run'] : [])];
  });
  console.log(out.join('\n'));
}

// `revise replace --root <run-root> --session <uuid>`, the anchor body `raw` on stdin: replaces the standing revision, whose record another
// machine holds or nobody does any more. It prints the body with the replacement as the newest entry of the history, the producer of
// the store's edit, and leaves the ledger and the run lock as they were. `revise published` writes the ledger once the anchor shows
// the replacement. Where that edit failed, the new record matches no ledger, so the replacement is gone. Where it landed and the
// call after it was cut off, `follow` brings the entry and the record matches it. `--snapshot-less` names a store that carries no
// run state, where the ledger is written at once.
function replace(root, args, raw) {
  const snapshotLess = args[0] === '--snapshot-less';
  if (snapshotLess) args.shift();
  const component = snapshotLess ? undefined : takeOption(args, '--component', 'revise replace: ');
  const out = forSession(root, 'replace', args, (lines) => {
    if (getHeader(lines, 'Revision') === null) fail('revise replace: no plan revision stands on this run');
    if (readRecord(root, lines)) fail('revise replace: this machine holds the record of the revision; finish it with /superdev:plan and Revise');
    const last = historyOf(lines).at(-1);
    const body = snapshotLess ? null : readAnchorBody(raw, 'revise replace', component);
    if (body) newestHistory('revise replace', root, lines, body, 'nothing is replaced');
    const record = { id: addEntry(lines, 'taken'), elsewhere: true, plan: null, states: {} };
    writeRecord(root, snapshotLess ? record : { ...record, replaces: last });
    if (snapshotLess) writeLines(root, lines);
    return snapshotLess ? `replaced\n${GATE_OFF}\n` : publishInto(lines, body);
  });
  process.stdout.write(out);
}

// Checks the plan `revise plan` takes and returns it: `{ envelope, dod, writes: [{ item, ... }] }`, every item one line of its own name.
function parsePlan(text) {
  const bad = (why) => fail(`revise plan: stdin ${why}; expected {"envelope": {...}, "dod": "<Markdown>", "writes": [{"item": "<name>", ...}]}`);
  let plan;
  try {
    plan = JSON.parse(text);
  } catch {
    bad('is not JSON');
  }
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!isObject(plan) || !isObject(plan.envelope)) bad('holds no "envelope" object');
  if (!Array.isArray(plan.envelope.reopened) || plan.envelope.reopened.some((v) => typeof v !== 'string')) bad('holds an "envelope" with no "reopened", an array of strings');
  if (typeof plan.dod !== 'string' || !plan.dod.trim()) bad('holds no "dod" text');
  if (!Array.isArray(plan.writes)) bad('holds no "writes" array');
  const seen = new Set();
  for (const write of plan.writes) {
    const item = isObject(write) ? write.item : undefined;
    if (typeof item !== 'string' || !item.trim() || item.startsWith('--') || /[\u0000-\u001f\u007f\u2028\u2029]/.test(item)) bad('holds a write whose "item" is no one-line name');
    if (seen.has(item)) bad(`names the item "${item}" twice`);
    seen.add(item);
  }
  return plan;
}

// `revise plan`: stores the approved plan. A second call replaces the texts and keeps each item's state, so it may leave out no item
// whose write has started. The standing entry names the criteria the plan opens again, so a machine that replaces the revision
// later knows them, and a plan that opens others needs its own publish. The ledger is written first: a cut
// before the record leaves the old plan, or none, never a plan the anchor is taken to show. `--snapshot-less` names a store that
// carries no run state, where no publish precedes the writes. The call prints `GATE_OFF` then, and a later one without the flag
// needs the publish again.
function storePlan(root, args, stdin) {
  const snapshotLess = args[0] === '--snapshot-less';
  if (snapshotLess) args.shift();
  if (args.length) fail(`revise plan: unrecognized argument "${args[0]}"`);
  const plan = parsePlan(stdin);
  withRunLock(root, () => {
    const lines = standing(root, 'plan');
    const record = ownRecord(root, lines, 'plan');
    const lost = Object.keys(record.states).find((item) => !plan.writes.some((w) => w.item === item));
    if (lost !== undefined) fail(`revise plan: the item "${visible(lost)}" has a started write, so the new plan must keep it`);
    const renamed = namePlanned(lines, plan.envelope.reopened);
    if (renamed) writeLines(root, lines);
    writeRecord(root, { ...record, plan, snapshotLess, published: snapshotLess || (record.published === true && !record.snapshotLess && !renamed) });
  });
  if (snapshotLess) console.log(GATE_OFF);
}

const stateOf = (record, item) => record.states[item] || { state: 'open' };

// The record of the standing revision with its stored plan, or a refusal.
function planned(root, verb) {
  const record = ownRecord(root, standing(root, verb), verb);
  if (record.plan === null) fail(`revise ${verb}: no plan is stored; store it with revise plan first`);
  return record;
}

// `revise published`: records that the anchor body `raw`, read back after the publish, shows this ledger's last history entry as its own
// last one. Until then `revise writing` refuses, so no store write starts that another machine cannot know of. A
// replacement gets into the ledger here.
function confirmPublished(root, component, raw) {
  withRunLock(root, () => {
    const lines = standing(root, 'published');
    const last = historyOf(lines).at(-1);
    const shown = publishedHistory(readAnchorBody(raw, 'revise published', component), getHeader(lines, 'Branch')).at(-1);
    const waiting = storedRecord(root);
    if (waiting && waiting.replaces === last) {
      if (shown !== `taken ${waiting.id}`) fail('revise published: the anchor does not show the replacement, so nothing is replaced; make no store write');
      addEntry(lines, 'taken', { given: waiting.id });
      writeLines(root, lines);
      const { replaces, ...record } = waiting;
      return writeRecord(root, record);
    }
    const record = planned(root, 'published');
    if (shown !== last) {
      fail('revise published: the anchor does not show this revision as its newest one; make no store write, the revision stays unfinished until /superdev:plan with Revise finishes it');
    }
    writeRecord(root, { ...record, published: true });
  });
}

// `revise writing <item>` before a store write and `revise wrote <item> [--ref <reference>]` after it.
function mark(root, sub, args) {
  const ref = sub === 'wrote' ? takeOption(args, '--ref', 'revise wrote: ') : undefined;
  const [item, extra] = args;
  if (item === undefined) fail(`revise ${sub} needs <item>, a name the stored plan holds`);
  if (extra !== undefined) fail(`revise ${sub}: unrecognized argument "${extra}"`);
  withRunLock(root, () => {
    const record = readRecord(root, standing(root, sub));
    if (record === null || record.plan === null || !record.plan.writes.some((w) => w.item === item)) fail(`revise ${sub}: the stored plan holds no item "${item}"`);
    if (sub === 'writing' && !record.published) fail('revise writing: the anchor is not known to show this revision, so no store write starts; publish the run state and hand the anchor body read back to revise published first');
    if (sub === 'writing' && stateOf(record, item).state === 'landed') fail(`revise writing: the write "${item}" has landed already`);
    // An epic the revision creates has to show it before anything else is written, so the plan's order binds.
    const open = sub === 'writing' && record.plan.writes.slice(0, record.plan.writes.findIndex((w) => w.item === item)).find((w) => stateOf(record, w.item).state !== 'landed');
    if (open) fail(`revise writing: the earlier write "${visible(open.item)}" has not landed; finish it first`);
    record.states[item] = sub === 'writing' ? { state: 'started' } : { state: 'landed', ...(ref === undefined ? {} : { ref }) };
    writeRecord(root, record);
  });
}

// `revise writes`: `<state>\t<item>\t<reference or ->` per write, in the plan's order.
function writes(root) {
  const record = planned(root, 'writes');
  console.log(record.plan.writes.map(({ item }) => {
    const { state, ref } = stateOf(record, item);
    return `${state}\t${readBack(item)}\t${ref === undefined ? '-' : readBack(ref)}`;
  }).join('\n'));
}

// Ends the revision's local traces, once the ledger no longer holds its line: the record, and the run lock, so the next step
// starts with no question about a live session.
function clearLocal(root) {
  for (const name of [RECORD, 'run.lock']) fs.rmSync(path.join(root, name), { force: true });
}

// `revise abort`: ends a revision that wrote nothing to the store.
function abort(root) {
  withRunLock(root, () => {
    const lines = standing(root, 'abort');
    const record = ownRecord(root, lines, 'abort');
    if (record.elsewhere) fail('revise abort: the revision replaced one whose record is lost, so what that one wrote to the store is unknown; finish it with /superdev:plan and Revise');
    const touched = Object.entries(record.states).map(([item, { state }]) => `${visible(item)} (${state})`);
    if (touched.length) fail(`revise abort: the revision has written to the store: ${touched.join(', ')}; finish it with /superdev:plan and Revise`);
    addEntry(lines, 'aborted');
    writeLines(root, lines.filter((l) => !headerRe('Revision').test(l)));
    clearLocal(root);
  });
  console.log('aborted');
}

const SUBS = ['begin', 'replace', 'plan', 'published', 'writing', 'wrote', 'writes', 'abort'];

function verbRevise(cwd, root, args, stdin) {
  const sub = args.shift();
  if (sub === 'begin') return begin(cwd, root, args);
  if (sub === 'replace') return replace(root, args, stdin);
  if (sub === 'plan') return storePlan(root, args, stdin);
  if (sub === 'writing' || sub === 'wrote') return mark(root, sub, args);
  if (!SUBS.includes(sub)) fail(`unknown revise subcommand "${sub || ''}" — use ${SUBS.join('|')}|check|apply`);
  const component = sub === 'published' ? takeOption(args, '--component', 'revise published: ') : undefined;
  if (args.length) fail(`revise ${sub}: unrecognized argument "${args[0]}"`);
  if (sub === 'published') return confirmPublished(root, component, stdin);
  return sub === 'writes' ? writes(root) : abort(root);
}

module.exports = { verbRevise, clearLocal, wroteNothing, takesRevision, carryStanding };
