'use strict';

// revision.js: the `revise` verbs that start, record, and end a plan revision: `begin`, `plan`, `published`, `writing`, `wrote`, `writes`, and `abort` (ADR 0356).
// `revise check` and `revise apply` are in `revise-apply.js`.
//
// A revision stands while the ledger holds `**Revision:** <started at, UTC>`. Its local record, `<run-root>/revision.json`, is
// `{ id, elsewhere?, plan, published?, states }`: `id` the one of the last entry of the revision history (`revision-history.js`),
// `elsewhere` true where the revision began on another machine, `plan` the approved plan or null, `published` true once the anchor
// showed that last entry or the store carries no run state, and `states` each write's `{ state, ref? }` by its item, an absent one
// being open. `begin` writes the record and the published run state carries the ledger's lines alone, so a
// revision with no record of its id came from another machine or lost its record, and what it wrote to the store is unknown.

const fs = require('fs');
const path = require('path');
const { fail, readPresent } = require('./refusal.js');
const { takeOption } = require('./options.js');
const { SESSION_ID_RE } = require('./session-transcript.js');
const { headerRe, getHeader, insertHeader, readLines, writeLines } = require('./ledger.js');
const { historyOf, lastId, addEntry, namePlanned, writeHistory, carryAborted } = require('./revision-history.js');
const { publishedHistory } = require('./run-state.js');
const { appendTrace, readRunTrace } = require('./trace-log.js');
const { withRunLock } = require('./run-digest.js');
const { writeFileAtomic } = require('./atomic-write.js');
const { readLock, lockJudge } = require('./run-lock.js');
const { conductorHolds, standingKinds } = require('./consent.js');
const { activePending } = require('./consent-record.js');
const { batchCovers } = require('./afk-record.js');
const { readBack, visible } = require('./printable.js');

const RECORD = 'revision.json';
// The stages a revision starts at. From `submitted` on the pull request is under review by people, so the plan stands.
const REVISABLE = ['planned', 'implementing', 'merged', 'reviewed', 'documented-unreviewed', 'documented'];
const REMEDY = 'plan a new feature that waits on this one instead';

// The local record of the revision that stands in the ledger `lines`, or null.
function readRecord(root, lines) {
  const text = readPresent(path.join(root, RECORD), 'utf8');
  if (text === null) return null;
  let record;
  try {
    record = JSON.parse(text);
  } catch {
    fail(`revise: ${path.join(root, RECORD)} is damaged (not JSON); the writes it recorded are unknown`);
  }
  return record && record.id === lastId(lines) ? record : null;
}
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
// holder nor a standing step marks a run between two steps, where nothing works.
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

// `revise begin --root <run-root> --session <uuid>`. The consents end before the line is written, so a cut between them leaves no
// standing revision beside a consent it should have ended.
function begin(cwd, root, args) {
  const given = takeOption(args, '--session', 'revise begin: ');
  if (args.length) fail(`revise begin: unrecognized argument "${args[0]}"`);
  if (given === undefined || !SESSION_ID_RE.test(given)) fail('revise begin: --session needs the main session\'s id');
  const session = given.toLowerCase();
  const judge = lockJudge();
  // Read before the hold, which lasts for milliseconds.
  judge.sessions();
  const out = withRunLock(root, () => {
    let lines;
    try {
      lines = readLines(root);
    } catch (e) {
      fail(`revise begin: the run's state cannot be read (${e.isRefusal ? e.message : e.code || e.message}); ${REMEDY}`);
    }
    const stage = getHeader(lines, 'Stage');
    if (!takesRevision(stage)) fail(`revise begin: the run is at stage "${stage || 'none'}", which takes no plan revision; ${REMEDY}`);
    if (conductorHolds(root)) fail('revise begin: a conductor holds this run, and only an attended run is revised; stop the conductor first');
    const held = readLock(path.join(root, 'run.lock'), 'revise begin');
    const blocked = heldElsewhere(root, held, judge, session, getHeader(lines, 'Step'));
    if (blocked) fail(`revise begin: ${blocked}; end that session or let it stop, then begin again`);

    const started = getHeader(lines, 'Revision');
    if (started !== null) {
      takeLock(root, judge, session);
      return [`resumed ${started}${readRecord(root, lines) ? '' : ' no-record'}`];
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
    takeLock(root, judge, session);
    return ['begun', ...(kinds.length ? [`ended ${kinds.join(', ')} consent`] : []), ...(batch ? ['ended the unattended batch consent for this run'] : [])];
  });
  console.log(out.join('\n'));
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
// whose write has started. A machine with no record of the revision takes it over: the history gets a new entry, so the record of the
// machine that began it matches no more once that machine follows. The standing entry names the criteria the plan opens again, so a
// machine that takes over later knows them, and a plan that opens others needs its own publish. The ledger is written first: a cut
// before the record leaves the old plan, or none, never a plan the anchor is taken to show. `--snapshot-less` names a store that
// carries no run state, where no publish precedes the writes.
function storePlan(root, args, stdin) {
  const snapshotLess = args[0] === '--snapshot-less';
  if (snapshotLess) args.shift();
  if (args.length) fail(`revise plan: unrecognized argument "${args[0]}"`);
  const plan = parsePlan(stdin);
  withRunLock(root, () => {
    const lines = standing(root, 'plan');
    const own = readRecord(root, lines);
    const record = own || { id: addEntry(lines, 'taken'), elsewhere: true, states: {} };
    const lost = Object.keys(record.states).find((item) => !plan.writes.some((w) => w.item === item));
    if (lost !== undefined) fail(`revise plan: the item "${visible(lost)}" has a started write, so the new plan must keep it`);
    const renamed = namePlanned(lines, plan.envelope.reopened);
    if (own === null || renamed) writeLines(root, lines);
    writeRecord(root, { ...record, plan, published: snapshotLess || (record.published === true && !renamed) });
  });
}

const stateOf = (record, item) => record.states[item] || { state: 'open' };

// The record of the standing revision with its stored plan, or a refusal.
function planned(root, verb) {
  const record = readRecord(root, standing(root, verb));
  if (record === null) fail(`revise ${verb}: this machine holds no record of the revision; read the store and store the plan with revise plan first`);
  if (record.plan === null) fail(`revise ${verb}: no plan is stored; store it with revise plan first`);
  return record;
}

// `revise published`: records that the anchor `body`, read back after the publish, shows this ledger's last history entry as its own
// last one. Until then `revise writing` refuses, so no store write starts that another machine cannot know of.
function confirmPublished(root, body) {
  withRunLock(root, () => {
    const record = planned(root, 'published');
    const lines = readLines(root);
    if (publishedHistory(body, getHeader(lines, 'Branch')).at(-1) !== historyOf(lines).at(-1)) {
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
    const record = readRecord(root, lines);
    if (record === null) fail('revise abort: this machine holds no record of the revision, so what it wrote to the store is unknown; finish it with /superdev:plan and Revise');
    if (record.elsewhere) fail('revise abort: the revision began on another machine, so what it wrote to the store is unknown; finish it with /superdev:plan and Revise');
    const touched = Object.entries(record.states).map(([item, { state }]) => `${visible(item)} (${state})`);
    if (touched.length) fail(`revise abort: the revision has written to the store: ${touched.join(', ')}; finish it with /superdev:plan and Revise`);
    addEntry(lines, 'aborted');
    writeLines(root, lines.filter((l) => !headerRe('Revision').test(l)));
    clearLocal(root);
  });
  console.log('aborted');
}

const SUBS = ['begin', 'plan', 'published', 'writing', 'wrote', 'writes', 'abort'];

function verbRevise(cwd, root, args, stdin) {
  const sub = args.shift();
  if (sub === 'begin') return begin(cwd, root, args);
  if (sub === 'plan') return storePlan(root, args, stdin);
  if (sub === 'writing' || sub === 'wrote') return mark(root, sub, args);
  if (!SUBS.includes(sub)) fail(`unknown revise subcommand "${sub || ''}" — use ${SUBS.join('|')}|check|apply`);
  if (args.length) fail(`revise ${sub}: unrecognized argument "${args[0]}"`);
  if (sub === 'published') return confirmPublished(root, stdin);
  return sub === 'writes' ? writes(root) : abort(root);
}

module.exports = { verbRevise, clearLocal, readRecord, wroteNothing, takesRevision, carryStanding };
