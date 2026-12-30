'use strict';

// afk-record.js: the `afk` verb of scope.js, the afk record (ADR 0306) written under a lock, and the consent verdict INV-0225 reads from it.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { fail, readPresent } = require('./refusal.js');
const { takeOption } = require('./options.js');
const { localRead, refuseKilled } = require('./git-spawn.js');
const { mainWorkTree } = require('./main-work-tree.js');
const { withRunLock } = require('./run-digest.js');
const { readRunTrace } = require('./trace-log.js');
const { writeFileAtomic } = require('./atomic-write.js');
const { CHANGE_TYPES, SLUG_RE } = require('./ledger.js');
const { VERSION_RE } = require('./conduct-record.js');
const { MAX_DEADLINE_S, deadlineSeconds } = require('./child-run.js');

// The record is `<main working tree>/.superdev/afk/record.json`: `{ run, started, status, mode, deadline?, version, filter?, anchors: [{ key, label, state, session?, reason? }] }`.
// `run` is the UUID init generates and prints, and resume replaces; every anchor, end, and resume write passes it, so a driver whose run was discarded, replaced, or resumed elsewhere writes nothing.
// `deadline` is the Child deadline in seconds (ADR 0336). Init always writes it; a record written before it existed has none, which every
// subverb reads, and only a write that starts a child (`anchor --state running`) refuses, naming discard.
// Only this module reads and writes it. A file that does not parse, or holds a field outside this form, refuses every subverb.
const MODES = ['auto', 'acceptEdits', 'default'];
const STATES = ['pending', 'running', 'closed', 'blocked', 'failed', 'waiting'];
const STATUSES = ['running', 'ended'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ONE_LINE_RE = /^[^\r\n]+$/;
const KEY_RE = /^[^\s:]+$/;

function isLabel(label) {
  const m = /^([^/]+)\/([^/]+)$/.exec(typeof label === 'string' ? label : '');
  return m !== null && CHANGE_TYPES.includes(m[1]) && SLUG_RE.test(m[2]);
}

// A filter is a change type alone or a full Scope name.
const isFilter = (f) => typeof f === 'string' && (CHANGE_TYPES.includes(f) || isLabel(f));

function afkDir(cwd) {
  const mwt = mainWorkTree(cwd);
  if (mwt === null) fail(`afk: not inside a git repository (cwd: ${cwd})`);
  return path.join(mwt, '.superdev', 'afk');
}

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const onlyKeys = (obj, keys) => Object.keys(obj).every((k) => keys.includes(k));

// The parsed record, or a refusal naming `file` where the text is outside the form.
function parseRecord(text, file) {
  const bad = (why) => fail(`afk: ${file} is damaged (${why}); inspect it, or delete it only after checking no afk run is live`);
  let rec;
  try { rec = JSON.parse(text); } catch { return bad('not JSON'); }
  if (!isPlain(rec) || !onlyKeys(rec, ['run', 'started', 'status', 'mode', 'deadline', 'version', 'filter', 'anchors'])) return bad('not a record');
  if (typeof rec.run !== 'string' || !UUID_RE.test(rec.run)) bad('run');
  if (typeof rec.started !== 'string' || Number.isNaN(Date.parse(rec.started))) bad('started');
  if (!STATUSES.includes(rec.status)) bad('status');
  if (!MODES.includes(rec.mode)) bad('mode');
  if (rec.deadline !== undefined && !(Number.isInteger(rec.deadline) && rec.deadline >= 1 && rec.deadline <= MAX_DEADLINE_S)) bad('deadline');
  if (typeof rec.version !== 'string' || !VERSION_RE.test(rec.version)) bad('version');
  if (rec.filter !== undefined && !isFilter(rec.filter)) bad('filter');
  if (!Array.isArray(rec.anchors) || rec.anchors.length === 0) bad('anchors');
  const keys = new Set();
  let running = 0;
  for (const a of rec.anchors) {
    if (!isPlain(a) || !onlyKeys(a, ['key', 'label', 'state', 'session', 'reason'])) bad('anchor');
    if (typeof a.key !== 'string' || !KEY_RE.test(a.key) || keys.has(a.key)) bad('anchor key');
    keys.add(a.key);
    if (!isLabel(a.label)) bad('anchor label');
    if (!STATES.includes(a.state)) bad('anchor state');
    if (a.session !== undefined && (typeof a.session !== 'string' || !UUID_RE.test(a.session))) bad('anchor session');
    if (a.reason !== undefined && (typeof a.reason !== 'string' || !ONE_LINE_RE.test(a.reason))) bad('anchor reason');
    if (a.state === 'running') {
      running += 1;
      if (a.session === undefined) bad('a running anchor without a session');
    }
  }
  if (running > 1) bad('more than one running anchor');
  return rec;
}

// The record at `dir`, or null where the file is absent.
function load(dir) {
  const target = path.join(dir, 'record.json');
  const text = readPresent(target, 'utf8');
  return { target, rec: text === null ? null : parseRecord(text, target) };
}

function write(target, rec) {
  writeFileAtomic(target, JSON.stringify(rec, null, 2) + '\n');
}

function noExtra(verb, args) {
  if (args.length) fail(`afk ${verb}: unrecognized argument "${args[0]}"`);
}

function need(verb, flag, value) {
  if (value === undefined) fail(`afk ${verb} needs ${flag} <value>`);
  return value;
}

// Removes every `--anchor <value>` pair from `args`, in order.
function takeAnchors(args) {
  const out = [];
  for (let i = args.indexOf('--anchor'); i >= 0; i = args.indexOf('--anchor')) {
    const value = args[i + 1];
    if (value === undefined || value === '' || value.startsWith('--')) fail('afk init: --anchor needs a value');
    out.push(value);
    args.splice(i, 2);
  }
  return out;
}

function init(cwd, args) {
  const mode = need('init', '--mode', takeOption(args, '--mode', 'afk init: '));
  const rawDeadline = takeOption(args, '--deadline', 'afk init: ');
  const version = need('init', '--version', takeOption(args, '--version', 'afk init: '));
  const filter = takeOption(args, '--filter', 'afk init: ');
  const given = takeAnchors(args);
  noExtra('init', args);
  if (!MODES.includes(mode)) fail(`afk init: --mode "${mode}" is none of ${MODES.join('|')}`);
  const deadline = deadlineSeconds(rawDeadline, 'afk init');
  if (!VERSION_RE.test(version)) fail(`afk init: --version "${version}" is not a version`);
  if (filter !== undefined && !isFilter(filter)) fail(`afk init: --filter "${filter}" is neither a change type (${CHANGE_TYPES.join('|')}) nor a <type>/<slug> Scope name`);
  if (given.length === 0) fail('afk init needs at least one --anchor <key>:<type>/<slug>');
  const anchors = [];
  const bySlug = new Map();
  for (const g of given) {
    const at = g.indexOf(':');
    const key = at < 0 ? '' : g.slice(0, at);
    const label = at < 0 ? '' : g.slice(at + 1);
    if (!KEY_RE.test(key) || !isLabel(label)) fail(`afk init: --anchor "${g}" is not <key>:<type>/<slug> (a key with no ":", a Scope name)`);
    if (anchors.some((a) => a.key === key)) fail(`afk init: anchor key "${key}" is given twice`);
    const slug = label.slice(label.indexOf('/') + 1);
    const same = anchors[bySlug.get(slug)];
    if (same) fail(`afk init: anchors ${same.key} (${same.label}) and ${key} (${label}) share the slug "${slug}", which names one run root; give each anchor its own slug`);
    bySlug.set(slug, anchors.length);
    anchors.push({ key, label, state: 'pending' });
  }
  const dir = afkDir(cwd);
  const ignored = localRead(['check-ignore', '-q', '--', '.superdev/afk/x'], path.dirname(path.dirname(dir)));
  refuseKilled('check-ignore', ignored);
  if (ignored.status !== 0) fail('afk init: .superdev/ is not git-ignored in this checkout; add ".superdev/" to .gitignore first');
  fs.mkdirSync(dir, { recursive: true });
  withRunLock(dir, () => {
    const { target, rec } = load(dir);
    if (rec && rec.status === 'running') fail('afk init: an afk run is recorded as running; resume or discard it first');
    const next = { run: crypto.randomUUID(), started: new Date().toISOString(), status: 'running', mode, deadline, version, anchors };
    if (filter !== undefined) next.filter = filter;
    write(target, next);
    console.log(`run ${next.run}`);
  });
}

// Takes `--run <id>`; `check(rec)` refuses where the record's run is another one.
function takeRun(verb, args) {
  const run = need(verb, '--run', takeOption(args, '--run', `afk ${verb}: `));
  return (rec) => {
    if (rec.run !== run.toLowerCase()) fail(`afk ${verb}: run id "${run}" is not the recorded run ${rec.run}; this driver's run was discarded or replaced`);
  };
}

function get(cwd, args) {
  noExtra('get', args);
  const { rec } = load(afkDir(cwd));
  if (rec === null) {
    console.log('absent');
    return;
  }
  const lines = [`run ${rec.run}`, `started ${rec.started}`, `status ${rec.status}`, `mode ${rec.mode}`, `deadline ${rec.deadline === undefined ? '-' : rec.deadline}`, `version ${rec.version}`];
  if (rec.filter !== undefined) lines.push(`filter ${rec.filter}`);
  for (const a of rec.anchors) lines.push(`anchor ${a.key} ${a.label} ${a.state} ${a.session || '-'} ${a.reason || '-'}`);
  console.log(lines.join('\n'));
}

// Each write replaces the anchor's state, session, and reason: a field the call omits is dropped, so a caller that keeps the session passes `--session` on every write.
function anchor(cwd, args) {
  const state = need('anchor', '--state', takeOption(args, '--state', 'afk anchor: '));
  const session = takeOption(args, '--session', 'afk anchor: ');
  const reason = takeOption(args, '--reason', 'afk anchor: ');
  const checkRun = takeRun('anchor', args);
  const [key, ...extra] = args;
  noExtra('anchor', extra);
  if (key === undefined) fail('afk anchor needs an anchor key');
  if (!STATES.includes(state)) fail(`afk anchor: --state "${state}" is none of ${STATES.join('|')}`);
  if (session !== undefined && !UUID_RE.test(session)) fail(`afk anchor: --session "${session}" is not a UUID`);
  if (reason !== undefined && !ONE_LINE_RE.test(reason)) fail('afk anchor: --reason is more than one line');
  if (state === 'running' && session === undefined) fail('afk anchor: state running needs --session <uuid>');
  const dir = afkDir(cwd);
  fs.mkdirSync(dir, { recursive: true });
  withRunLock(dir, () => {
    const { target, rec } = load(dir);
    if (rec === null) fail('afk anchor: no afk record');
    checkRun(rec);
    if (rec.status !== 'running') fail('afk anchor: the afk record is not running');
    const a = rec.anchors.find((x) => x.key === key);
    if (!a) fail(`afk anchor: "${key}" is outside the afk set`);
    if (state === 'running' && rec.anchors.some((x) => x !== a && x.state === 'running')) fail('afk anchor: another anchor is already running');
    if (state === 'running' && rec.deadline === undefined) fail('afk anchor: the afk record holds no child deadline, so no child can start from it; discard the run (/superdev:afk\'s Discard answer) and start a fresh one');
    a.state = state;
    delete a.session;
    delete a.reason;
    if (session !== undefined) a.session = session.toLowerCase();
    if (reason !== undefined) a.reason = reason;
    write(target, rec);
  });
}

function end(cwd, args) {
  const checkRun = takeRun('end', args);
  noExtra('end', args);
  const dir = afkDir(cwd);
  fs.mkdirSync(dir, { recursive: true });
  withRunLock(dir, () => {
    const { target, rec } = load(dir);
    if (rec === null) fail('afk end: no afk record');
    checkRun(rec);
    rec.status = 'ended';
    write(target, rec);
  });
}

// Hands a running record to a resuming driver: a fresh run id replaces `--run`'s, so the driver that held the old id refuses its next write.
function resume(cwd, args) {
  const checkRun = takeRun('resume', args);
  noExtra('resume', args);
  const dir = afkDir(cwd);
  fs.mkdirSync(dir, { recursive: true });
  withRunLock(dir, () => {
    const { target, rec } = load(dir);
    if (rec === null) fail('afk resume: no afk record');
    checkRun(rec);
    if (rec.status !== 'running') fail('afk resume: the afk record is not running');
    rec.run = crypto.randomUUID();
    write(target, rec);
    console.log(`run ${rec.run}`);
  });
}

// `consent` where the scope's anchor is the one `running` anchor of a `running` record under `--session`, else `none`.
function consent(cwd, args) {
  const session = need('consent', '--session', takeOption(args, '--session', 'afk consent: '));
  const [scope, ...extra] = args;
  noExtra('consent', extra);
  if (scope === undefined) fail('afk consent needs a <scope>');
  console.log(coversScope(cwd, session, scope) ? 'consent' : 'none');
}

// True where the afk record covers `scope` (a bare slug or a `<type>/<slug>` name) for `session`: the one `consent` verdict, shared with `scope.js consent --session`.
// A record started before the scope's last plan revision began covers it no more: that consent was given for another plan (INV-0281).
function coversScope(cwd, session, scope) {
  const dir = afkDir(cwd);
  const { rec } = load(dir);
  const slug = isLabel(scope) ? scope.split('/')[1] : scope;
  const running = rec && rec.status === 'running' ? rec.anchors.filter((a) => a.state === 'running') : [];
  return running.length === 1 && SLUG_RE.test(slug) && running[0].label.split('/')[1] === slug
    && UUID_RE.test(session) && running[0].session === session.toLowerCase() && !revisedSince(dir, slug, rec.started);
}

// Whether a plan revision of the scope `slug` began after `started`.
function revisedSince(dir, slug, started) {
  const records = readRunTrace(path.join(path.dirname(dir), 'scopes', slug));
  return records.some((r) => r.kind === 'revision' && r.op === 'begin' && Date.parse(r.ts) >= Date.parse(started));
}

// Whether a running batch of any session holds the scope `slug`, for the revision that ends its consent.
function batchCovers(cwd, slug) {
  const dir = afkDir(cwd);
  const { rec } = load(dir);
  return Boolean(rec) && rec.status === 'running' && rec.anchors.some((a) => a.label.split('/')[1] === slug) && !revisedSince(dir, slug, rec.started);
}

const SUBS = { init, get, anchor, end, resume, consent };

function verbAfk(cwd, args) {
  const argv = args.slice();
  const sub = argv.shift();
  if (!Object.prototype.hasOwnProperty.call(SUBS, sub)) fail(`unknown afk subcommand "${sub || ''}" — use init|get|anchor|end|resume|consent`);
  return SUBS[sub](cwd, argv);
}

module.exports = { verbAfk, coversScope, batchCovers };
