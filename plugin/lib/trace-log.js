'use strict';

// trace-log.js: the run trace's line layout (ADR 0117, INV-0117): the single writer of `<run-root>/trace.log`, its reader, and the field codec.

const fs = require('fs');
const path = require('path');
const { readBytes, stateOf, sameState, readSide, writeSide, withRunLock } = require('./run-digest.js');

// The run trace is `<run-root>/trace.log`, one event per line, space-separated:
//   <ISO-8601 UTC timestamp> <slice id|scope> <agent id|main> <kind> <kind fields...>
// `appendTrace` is its single writer. Kinds and their fields:
//   run <full|selector|path|timing> <pass|fail|unknown> <sha|unknown> <clean|dirty|unknown> <files> <ms> <command> <dir> <tree-hash> [reused=<timestamp>] [since=<ref>] [start=<run id>] [tail=<path>]   (written only by `scope.js test`; <files>: the run's test files, `encodePaths`, `-` for none; <ms>: the run's duration in whole milliseconds; <command>: the raw command as typed, through `traceField`, read with `untraceField`; <dir>: the directory the command ran in, relative to the run tree's root, `/`-separated, `.` at the root, a directory outside the tree as `..` or an absolute path; <tree-hash>: `treeHash`'s hash of the working tree at the run's start and end, `-` where the two differ or HEAD moved, `unknown` where git could not answer (ADR 0315, INV-0235); `reused=<timestamp>` ends a line the verb wrote in place of a run, naming the run it matched; `since=<ref>` ends the line of a `test path --since <ref>` run, whose files are every changed test-path file, helpers included, so the line names no file as a file run does (ADR 0313); `tail=<path>` ends the line of a failing run inside a run tree, after every other mark, and names the run's Output tail as a run-root-relative path, `tails/<run id>.log`, which `scope.js test` wrote before the line and which may since have been deleted (the newest 20 tails of a run root stay), a tail that could not be written leaves the line without the mark, and a reader finds a mark by its prefix; a line an older release wrote ends at <command> or <dir>, and a `focused` or `whole` line one wrote parses and backs no evidence)
// `start=<run id>` follows `since=` and precedes `tail=` on the `run` line of a run that executed its command (a reused pass has none), and names the `run-start` line of the same run id.
//   run-start <run id> <kind> <pid> <boot stamp> [<process start>]   (<process start>: the verb's start time in epoch milliseconds from `ps`, absent where `ps` cannot say;written only by `scope.js test` inside a run tree, once it holds the test slot and before its command starts, never as kind `run`; <run id>: `newRunId`'s id; <kind>: the run's kind; <pid>: the verb's pid; <boot stamp>: `test-slots.js`'s boot stamp in whole milliseconds; no field is caller-chosen, ADR 0316, INV-0117; `run-starts.js` reads it as running, ended, or ended unrecorded)
//   ledger <verb> <args>     (written only by the ledger-writing verbs of this CLI, after they succeed, and by `docs restart`, whose `ledger docs restart` line is the run's one doc-pass review restart claim, INV-0229)
//   tamper <ledger.md|trace.log>     (written only by a scope.js verb that writes to a run, when the file no longer matches the run's digest, ADR 0227)
// A trace an older release wrote can also hold `edit` and dispatch lines (ADR 0328), `verdict` and `final-verdict` lines (ADR 0197), and `revert <paths>` and
// `restore <paths>` lines (ADR 0227), and lines of a kind `LEGACY_TRACE_KINDS` in `scripts/scope.js` lists: no writer appends them, and every reader tolerates them.
// Every field is escaped so none holds a control character or a line separator: no field can start
// a new line. No CLI verb takes a caller-chosen event; `trace` only reads.
function traceField(v) {
  // An absent or empty field renders `-`, so every line keeps its field positions.
  if (v === undefined || v === null || v === '') return '-';
  return String(v).replace(/[\\\x00-\x20\x7f\u0085\u2028\u2029]/g, (c) => {
    if (c === '\\') return '\\\\';
    if (c === ' ') return '\\x20';
    if (c === '\n') return '\\n';
    if (c === '\r') return '\\r';
    if (c === '\t') return '\\t';
    return '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0');
  });
}

// The exact inverse of `traceField`, for a reader that re-writes a field it read back (`-` stays `-`).
function untraceField(v) {
  return String(v).replace(/\\(x20|n|r|t|u[0-9a-f]{4}|\\)/g, (m, c) => {
    if (c === '\\') return '\\';
    if (c === 'x20') return ' ';
    if (c === 'n') return '\n';
    if (c === 'r') return '\r';
    if (c === 't') return '\t';
    return String.fromCharCode(parseInt(c.slice(1), 16));
  });
}

// A changed-path set as one `run` line field (ADR 0175): each path with `%`, `,`, and a leading `-` as `%25`, `%2C`, `%2D`,
// joined by `,`, so a comma splits paths only and no path reads as the absent-field `-`. `traceField` then escapes the rest.
// An empty set is the absent field.
const encodePaths = (paths) => paths.map((p) => p.replace(/%|,|^-/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())).join(',');
// The inverse, from a field as `readTrace` returns it (still escaped): the exact set, `[]` for the absent field.
const decodePaths = (field) => (field === undefined || field === '-' ? [] : untraceField(field).split(',').map((p) => p.replace(/%(25|2C|2D)/g, (m, h) => String.fromCharCode(parseInt(h, 16)))));

// A test command's arguments as the `run` line's last field: the path-set encoding, so a space, a comma, a `%`, and a leading
// `-` read back unchanged and an empty list is the absent field `-`. One empty argument is `%00`, which no other list encodes to
// (a `%` always encodes as `%25`), so it reads apart from no arguments. `decodeArgs` takes the field as `readTrace` returns it, and
// reads a line written without the field (`undefined`) as no arguments. Arguments are recorded verbatim, a secret passed as one included.
const encodeArgs = (args) => (args.length === 1 && args[0] === '' ? '%00' : encodePaths(args));
const decodeArgs = (field) => (field === '%00' ? [''] : decodePaths(field));

// event: { slice?, agent?, kind, fields? } as one trace line, newline included.
function traceLine(event) {
  const parts = [new Date().toISOString(), event.slice || 'scope', event.agent || 'main', event.kind, ...(event.fields || [])];
  return parts.map(traceField).join(' ') + '\n';
}

// event: { slice?, agent?, kind, fields? }. The append and the update of the trace's digest (`run-digest.js`) happen under the
// run's digest lock, so a check never reads a new line under an old digest. The digest moves only when the trace matched it
// before the append (or both were absent), so an outside edit stays visible to the next check. A failed write is swallowed:
// the trace never blocks the work it records. Returns whether the line was written, for the one caller that tells its user
// (`scope.js test`). A written line also refreshes the run lock (ADR 0220, INV-0186), so a run that keeps writing trace
// lines reads as live.
function appendTrace(runRoot, event) {
  try {
    const line = Buffer.from(traceLine(event), 'utf8');
    withRunLock(runRoot, () => {
      const file = path.join(runRoot, 'trace.log');
      const side = readSide(runRoot);
      const before = readBytes(file);
      const sealed = side.trace ? sameState(side.trace, stateOf(before)) : before === null;
      fs.appendFileSync(file, line);
      if (sealed) {
        side.trace = stateOf(before === null ? line : Buffer.concat([before, line]));
        writeSide(runRoot, side);
      }
    });
  } catch {
    // simplicity: silent by design (a recording failure must not fail a ledger verb); ceiling: a failed write loses that event; upgrade: add a stderr diagnostic if silent loss bites
    return false;
  }
  refreshLock(runRoot);
  return true;
}

// Sets `<runRoot>/run.lock`'s atime and mtime to now when it is a regular file. `lstat` and `lutimes` follow no
// symlink; nothing is created and the content is untouched. A failure is silent: the line already counts as written.
function refreshLock(runRoot) {
  try {
    const lock = path.join(runRoot, 'run.lock');
    if (!fs.lstatSync(lock).isFile()) return;
    const now = new Date();
    fs.lutimesSync(lock, now, now);
  } catch {
    // simplicity: silent by design (ADR 0220); ceiling: a failed refresh leaves the lock's age as it was
  }
}

// The trace's lines as events, oldest first: { ts, slice, agent, kind, fields }. Fields stay escaped
// (`untraceField` reverses one). The one reader of the line layout, shared by the hook and the verbs.
function readTrace(raw) {
  return raw.split('\n').filter(Boolean).map((l) => {
    const [ts, slice, agent, kind, ...fields] = l.split(' ');
    return { ts, slice, agent, kind, fields };
  });
}

// The run trace of `root`: { lines, events }, `lines` exactly as recorded, oldest first, no empty line, and `events` their
// `readTrace`, index for index. An absent file reads as an empty trace.
function readRunTrace(root) {
  let raw = '';
  try {
    raw = fs.readFileSync(path.join(root, 'trace.log'), 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const lines = raw.split('\n').filter(Boolean);
  return { lines, events: readTrace(raw) };
}

// A line's slice field, decoded.
const sliceOf = (e) => untraceField(e.slice);

// The flag parser of the read-only trace verbs. Returns `{ flags, positional }`: the value of each of `names` given, read through
// `takeOption`, so each at most once and never empty or starting with `--`, and the arguments that start with no `--` where `takesPositional` holds.
// Any other argument is refused, every message naming `verb`.
function traceFlags(verb, args, names, takesPositional) {
  const { fail } = require('./refusal.js');
  const { takeOption } = require('./options.js');
  const flags = {};
  const positional = [];
  const rest = [...args];
  while (rest.length) {
    const a = rest[0];
    if (takesPositional && !a.startsWith('--')) { positional.push(rest.shift()); continue; }
    if (!names.includes(a)) fail(`${verb}: unrecognized argument "${a}"`);
    flags[a] = takeOption(rest, a, `${verb}: `);
  }
  return { flags, positional };
}

module.exports = { traceField, untraceField, encodePaths, decodePaths, encodeArgs, decodeArgs, traceLine, appendTrace, readTrace, readRunTrace, sliceOf, traceFlags };
