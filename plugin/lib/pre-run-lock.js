'use strict';

// pre-run-lock.js: the `prerun` verb family, the pre-run lock a brainstorm or a plan writes from its start (`.superdev/locks/<session>.lock`
// in the main checkout) and the one listing of every lock that names a holder, pre-run and run locks alike, and of every run lock between
// two steps whose last session still works (ADR 0374, CONTEXT.md **Pre-run lock**,
// **Lock holder**, ADR 0322, INV-0244, INV-0245). `write`, `record`, and `remove` print one line and exit 0 where they cannot write.

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { printableLines, readBack, visible } = require('./printable.js');
const { mainWorkTree, scopesDirFor } = require('./main-work-tree.js');
const { ensureSuperdevIgnored } = require('./ledger-lifecycle.js');
const { readLock, lockJudge } = require('./run-lock.js');
const { SESSION_ID_RE } = require('./session-transcript.js');

// The first line of a pre-run lock. It is no nonce line, so no run-lock nonce match reads it.
const FIRST_LINE = 'pre-run';
const COMMANDS = ['brainstorm', 'plan'];
// Control characters, the Unicode line separators included: a value written after a key never starts a line of its own.
const LINE_BREAKS = /[\p{Cc}\p{Zl}\p{Zp}]+/gu;

const mainTree = (cwd) => mainWorkTree(cwd) || cwd;
const locksDir = (tree) => path.join(tree, '.superdev', 'locks');
const clean = (v) => String(v).replace(LINE_BREAKS, ' ').trim();
// A value as `list` and a `prerun` refusal print it (INV-0216): filtered first, so no escape sequence loses its opening byte to the
// replacement, then each line break and tab left as a space.
const shownValue = (v) => clean(printableLines(v));

// Removes `--session <v>` from `args` and returns `v`, or '' where the flag is absent or has no value. The value is not validated here.
function takeSession(args) {
  const i = args.indexOf('--session');
  if (i < 0) return '';
  const v = args[i + 1];
  const hasValue = v !== undefined && !v.startsWith('--');
  args.splice(i, hasValue ? 2 : 1);
  return hasValue ? v : '';
}

// The path of a session's pre-run lock under the main checkout, or null where the id is no session id.
function lockPathOf(tree, session) {
  return SESSION_ID_RE.test(session) ? path.join(locksDir(tree), `${session.toLowerCase()}.lock`) : null;
}

// The `record=` lines of a session's pre-run lock, or [] where the id is no session id or no readable lock holds any. Reads only.
function preRunRecords(cwd, session) {
  try {
    const p = lockPathOf(mainTree(cwd), session);
    const held = p && readLock(p, 'open');
    return held ? held.holderLines.filter((l) => l.startsWith('record=')) : [];
  } catch {
    return [];
  }
}

function sweep(dir, own, listing, listedAt) {
  if (!listing.ids || !listing.ids.size) return;
  for (const name of fs.readdirSync(dir)) {
    const stem = name.slice(0, -'.lock'.length);
    if (!name.endsWith('.lock') || stem.toLowerCase() === own) continue;
    const p = path.join(dir, name);
    try {
      const st = fs.lstatSync(p);
      if (!st.isFile() || st.mtimeMs > listedAt) continue;
      const held = readLock(p, 'prerun');
      const sid = (held && held.session) || (SESSION_ID_RE.test(stem) ? stem.toLowerCase() : null);
      if (sid && !listing.ids.has(sid)) fs.unlinkSync(p);
    } catch {
      // A lock that cannot be judged stays.
    }
  }
}

function write(cwd, session, command) {
  const tree = mainTree(cwd);
  const target = lockPathOf(tree, session);
  if (!target) return 'no session id, no pre-run lock written';
  if (!COMMANDS.includes(command)) return '--command takes brainstorm or plan, no pre-run lock written';
  ensureSuperdevIgnored(tree);
  const dir = locksDir(tree);
  fs.mkdirSync(dir, { recursive: true });
  try {
    if (!fs.lstatSync(target).isFile()) return `${target} is no regular file, no pre-run lock written`;
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const id = session.toLowerCase();
  const listedAt = Date.now();
  const listing = lockJudge().sessions();
  const named = Boolean(listing.ids && listing.ids.has(id));
  fs.writeFileSync(target, [FIRST_LINE, ...(named ? [`command=${command}`, `session=${id}`] : [])].join('\n') + '\n');
  sweep(dir, id, listing, listedAt);
  return null;
}

function record(cwd, session, refs) {
  const target = lockPathOf(mainTree(cwd), session);
  if (!target) return 'no session id, nothing recorded';
  if (!refs.some((r) => clean(r))) return 'no reference given, nothing recorded';
  const held = readLock(target, 'prerun');
  if (!held || !held.session) return 'no pre-run lock names this session, nothing recorded';
  const lines = held.holderLines.filter((l) => !l.startsWith('session=')).concat(held.holderLines.filter((l) => l.startsWith('session=')));
  const added = refs.map(clean).filter(Boolean).map((r) => `record=${r}`).filter((l) => !lines.includes(l));
  const at = lines.findIndex((l) => l.startsWith('session='));
  lines.splice(at, 0, ...added);
  fs.writeFileSync(target, [FIRST_LINE, ...lines].join('\n') + '\n');
  return null;
}

function remove(cwd, session) {
  const target = lockPathOf(mainTree(cwd), session);
  if (!target) return 'no session id, nothing removed';
  try {
    if (fs.lstatSync(target).isFile()) fs.unlinkSync(target);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  return null;
}

// The statuses `claude agents --json` gives a session that still works.
const WORKING = ['busy', 'waiting'];

// The locks of `entries` whose run is between two steps (ADR 0374): a run lock with no holder whose `last` session is not `own`, holds no
// lock of its own, and is listed with a status of `WORKING`. Of several locks that name one session, the newest by mtime alone counts.
// `sessions` is the judge's one reading of the session list, taken only where a lock is left to judge.
function betweenSteps(entries, own, sessions) {
  const holders = new Set(entries.map((e) => e.held.session || e.stem));
  const newest = new Map();
  for (const e of entries) {
    const { session, last, mtimeMs } = e.held;
    if (e.stem || session || !last || last === own || holders.has(last)) continue;
    const other = newest.get(last);
    if (!other || mtimeMs > other.held.mtimeMs) newest.set(last, e);
  }
  if (!newest.size) return new Set();
  const { statuses } = sessions();
  return new Set([...newest.values()].filter((e) => statuses && WORKING.includes(statuses.get(e.held.last))));
}

// One verdict, owner, and detail line per lock that names a holder or is between two steps, in the order the usage text states.
function list(cwd, session) {
  const tree = mainTree(cwd);
  const own = SESSION_ID_RE.test(session) ? session.toLowerCase() : null;
  const entries = [];
  // `stem` is a pre-run lock's file name without its extension, which names the session where the lock has no holder line.
  const add = (p, stem) => {
    try {
      const held = readLock(p, 'prerun');
      if (held) entries.push({ p, held, stem: stem.toLowerCase() });
    } catch {
      // A lock that cannot be read prints no line.
    }
  };
  const names = (dir, only) => {
    try {
      return fs.readdirSync(dir, { withFileTypes: true }).filter(only).map((d) => d.name).sort();
    } catch {
      return [];
    }
  };
  const lockDir = locksDir(tree);
  for (const n of names(lockDir, (d) => d.isFile() && d.name.endsWith('.lock'))) add(path.join(lockDir, n), n.slice(0, -'.lock'.length));
  const scopes = scopesDirFor(tree);
  for (const n of names(scopes, (d) => d.isDirectory())) add(path.join(scopes, n, 'run.lock'), '');
  const judge = lockJudge();
  const cell = (v) => shownValue(v).replace(/\|/g, ' ');
  const between = betweenSteps(entries, own, judge.sessions);
  for (const e of entries) {
    const { p, held } = e;
    if (!held.session && !between.has(e)) continue;
    const session = held.session || held.last;
    const value = (key) => {
      const l = held.session && held.holderLines.find((x) => x.startsWith(`${key}=`));
      return l ? l.slice(key.length + 1) : '';
    };
    // /superdev:status matches each record against the store's listings, so it prints through `readBack` (INV-0216).
    const records = (held.session ? held.holderLines : []).filter((l) => l.startsWith('record=')).map((l) => readBack(l.slice('record='.length)).replace(/\|/g, ' ').trim()).filter(Boolean);
    const listed = judge.sessions();
    const name = (listed.names && listed.names.get(session)) || '';
    console.log([
      !held.session ? 'between' : judge(held).live ? 'live' : 'dead',
      session === own ? 'own' : 'other',
      `${Math.round(held.age / 60000)}m`,
      cell(value('command')) || '-',
      cell(value('step')) || '-',
      records.join(',') || '-',
      session,
      // /superdev:status compares the lock path with the paths it resolves itself (INV-0216).
      readBack(p).replace(/\|/g, ' '),
      // A session name's tab or line break prints as a space, and every other unsafe character as an escape.
      cell(visible(name.replace(/[\t\r\n\u2028\u2029]+/g, ' '))) || '-',
    ].join('\t'));
  }
}

// `prerun write|record|remove|list`. A refusal is a usage error only; every write failure is one line and exit 0.
function verbPrerun(cwd, args) {
  const sub = args[0];
  if (!['write', 'record', 'remove', 'list'].includes(sub)) fail('prerun needs write, record, remove, or list');
  const rest = args.slice(1);
  const session = takeSession(rest);
  let command = '';
  const ci = sub === 'write' ? rest.indexOf('--command') : -1;
  if (ci >= 0) command = rest.splice(ci, 2)[1] || '';
  if (sub === 'list') {
    if (rest.length) fail(`prerun list: unrecognized argument "${rest[0]}"`);
    return list(cwd, session);
  }
  const stray = sub === 'record' ? rest.find((a) => a.startsWith('--')) : rest[0];
  if (stray !== undefined) fail(`prerun ${sub}: unrecognized argument "${stray}"`);
  let problem;
  try {
    problem = sub === 'write' ? write(cwd, session, command) : sub === 'record' ? record(cwd, session, rest) : remove(cwd, session);
  } catch (e) {
    problem = `${e.code || e.message}`;
  }
  if (problem) console.log(`prerun ${sub}: ${shownValue(problem)}`);
}

module.exports = { verbPrerun, preRunRecords };
