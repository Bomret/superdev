'use strict';

// run-lock.js: the run lock's reader and its liveness rule, shared by `open` (lib/plan-open.js), `abandon` (lib/abandon.js), and the `lock`
// verb, which prints `/superdev:implement`'s entry liveness verdict (references/scope-mode.md `## The run lock`, INV-0013, INV-0244). Reads only.

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { readLines, getHeader } = require('./ledger.js');
const { listAgentSessions } = require('./agent-sessions.js');
const { SESSION_ID_RE } = require('./session-transcript.js');
const { printable } = require('./printable.js');

// The age past which a run lock is dead.
const STALENESS_MS = 60 * 60 * 1000;

// The holder lines a lock carries after its first line: `key=value` for these keys.
const HOLDER_LINE_RE = /^(command|step|record|session)=/;

// The lock's first line, nonce, text, age in ms, and holder, or null when there is no lock. Anything but a regular file or no file refuses.
// `first` is the first line alone and the only line a nonce is read from. `text` is that same first line, the text every
// message prints and `abandon` hashes (INV-0245). `holderLines` are the holder lines as written, and `session` is the id a `session=` line
// holds when it is a session id, else null. `lastLines` are the `last=` lines a step's end left, and `last` is the session id the first of
// them holds, else null. They name no holder (ADR 0374). `mtimeMs` is the lock's modification time.
function readLock(lockPath, verb) {
  let stat;
  let text;
  try {
    stat = fs.lstatSync(lockPath);
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    fail(`${verb}: cannot read the run lock ${lockPath}: ${e.code || e.message}`);
  }
  if (!stat.isFile()) {
    const kind = stat.isDirectory() ? 'a directory (EISDIR)' : stat.isSymbolicLink() ? 'a symbolic link' : 'another file type';
    fail(`${verb}: the run lock ${lockPath} is ${kind}, not a regular file`);
  }
  try {
    text = fs.readFileSync(lockPath, 'utf8');
  } catch (e) {
    fail(`${verb}: cannot read the run lock ${lockPath}: ${e.code || e.message}`);
  }
  const lines = text.split(/\r?\n/);
  const first = lines[0].trim();
  const m = first.match(/^plan ([0-9a-f]+)$/);
  const holderLines = lines.slice(1).filter((l) => HOLDER_LINE_RE.test(l));
  const sessionLine = holderLines.find((l) => l.startsWith('session='));
  const lastLines = lines.slice(1).filter((l) => l.startsWith('last='));
  const idIn = (l, key) => {
    const id = l ? l.slice(key.length).trim() : '';
    return SESSION_ID_RE.test(id) ? id.toLowerCase() : null;
  };
  return {
    first,
    nonce: m ? m[1] : null,
    age: Date.now() - stat.mtimeMs,
    text: first,
    holderLines,
    session: idIn(sessionLine, 'session='),
    lastLines,
    last: idIn(lastLines[0], 'last='),
    mtimeMs: stat.mtimeMs,
  };
}

// A judge for one verb call: `judge(held)` returns `{ live, bySession }` for a lock `readLock` returned. A lock with a `session` holder line
// is live exactly while a readable, non-empty `claude agents --json` list names that id. A lock without one, and a lock whose list is
// unreadable (the call failed, hung past its bound, or printed no list, an empty one included, or `claude` is missing), is live while its
// mtime is under an hour old (INV-0244). The list is read at most once per judge, and `judge` reads it only for a lock that names a holder.
// `sessions()` returns that one reading, `{ ids, statuses }` or `{ error }`, so a caller that needs the list shares it.
function lockJudge() {
  let listed;
  const sessions = () => (listed = listed || listAgentSessions());
  const judge = (held) => {
    if (held.session) {
      const s = sessions();
      if (s.ids && s.ids.size) return { live: s.ids.has(held.session), bySession: true };
    }
    return { live: held.age < STALENESS_MS, bySession: false };
  };
  return Object.assign(judge, { sessions });
}

// Prints one verdict line for an existing run root: `proceed planned`, `proceed absent`, `proceed stale <age>`, or
// `live <age> <stage> <lock content>`. The age is whole minutes, rounded to the nearest, as `open` reports it, with a `m` suffix.
function verbLock(root) {
  let stage = 'none';
  if (fs.existsSync(path.join(root, 'ledger.md'))) {
    try {
      stage = getHeader(readLines(root), 'Stage') || 'none';
    } catch (e) {
      fail(`lock: cannot read the ledger under ${root}: ${e.code || e.message}`);
    }
  }
  const held = readLock(path.join(root, 'run.lock'), 'lock');
  if (stage === 'planned') return console.log('proceed planned');
  if (!held) return console.log('proceed absent');
  const age = `${Math.round(held.age / 60000)}m`;
  if (!lockJudge()(held).live) return console.log(`proceed stale ${age}`);
  console.log(printable(`live ${age} ${stage} ${held.text.replace(/\s+/g, ' ')}`).trimEnd());
}

module.exports = { STALENESS_MS, readLock, lockJudge, verbLock };
