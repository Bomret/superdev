'use strict';

// trace-log.js: the run trace's record layout (ADR 0117, INV-0117): the single writer of `<run-root>/trace.jsonl`, its reader, and the line form `trace` prints.

const fs = require('fs');
const path = require('path');
const { readBytes, stateOf, sameState, readSide, writeSide, withRunLock } = require('./run-digest.js');

// The run trace is `<run-root>/trace.jsonl`, one JSON object per line. `appendTrace` is its single writer. Every record holds
// `ts` (ISO-8601 UTC), `slice` (a slice id or `scope`), and `kind`. The kinds and their further fields:
//   run           `id`, `run` (full|selector|path|timing), `outcome` (pass|fail|unknown), `sha` (a commit or `unknown`), `state`
//                 (the tree state, clean|dirty|unknown), `files` (the run's test files, an array, empty for none), `ms` (the run's
//                 duration in whole milliseconds, `0` on a reused pass), `command` (the raw command as typed), `dir` (the directory
//                 the command ran in, relative to the run tree's root, `/`-separated, `.` at the root, a directory outside the tree as
//                 `..` or an absolute path), `hash` (`treeHash`'s hash of the working tree at the run's start and end, `-` where the
//                 two differ or HEAD moved, `unknown` where git could not answer; ADR 0315, INV-0235), and optionally `since` (the
//                 ref of a `test path --listed <ref>` run, or of a run an older release appended its changed files to, whose files
//                 are every changed test-path file, helpers included, so the record names no file as a file run does, ADR 0313, ADR 0335) and `tail` (a failing run's Output tail inside a run tree, the
//                 run-root-relative path `tails/<id>.log`, which `scope.js test` wrote before the record and which may since have
//                 been deleted: the newest 20 tails of a run root stay). Written only by `scope.js test`. A run that executed its
//                 command shares its `id` with its `start` record; a reused pass is a `run` record of its own id.
//   start         `id` (`newRunId`'s id), `run` (the run's kind), `pid` (the verb's pid), `boot` (`test-slots.js`'s boot stamp in
//                 whole milliseconds), and optionally `procStart` (the verb's start time in epoch milliseconds from `ps`). Written
//                 only by `scope.js test` inside a run tree, once it holds the test slot and before its command starts; no field is
//                 caller-chosen (ADR 0316). `run-starts.js` reads it as running, ended, or ended unrecorded.
//   step          `op` (set|clear|block) and, for `set` and `block`, `name` (the step). Written only by the step verbs, `open`, a `stage set` that closes a
//                 step, and `revise apply` where it ends one.
//   consent       `op` (pending|record|void|withdraw|review|merging|unmerged) and, for `pending`, `question` (the ship question's exact text), `yes` (its yes label), and
//                 `session` (the lowercased id of the session the question is asked in; a record an earlier release wrote has none);
//                 for `record`, `source` (typed|yes|quoted), and for `quoted` also `entry` and `at`, the id and time of the transcript
//                 entry the operator typed, and no text of it (INV-0271), and `terms`, the deploy and CI terms it covers (`posture`, `targets` as
//                 `[name, command]` pairs, `deploy`, `checks`; lib/consent-terms.js). Written only by `scope.js consent pending` and `scope.js consent
//                 record` (lib/consent-record.js), which writes it only from what the `consent` hook handed it (ADR 0334), and by `scope.js
//                 consent quote` (lib/consent-quote.js, ADR 0345). `void`, with `entry`, cancels the earlier `quoted` record of that entry, written only by
//                 `consent quote` where it refuses a record it already appended. `withdraw` ends every consent before it. It is written only by `scope.js consent
//                 withdraw` (lib/consent-withdraw.js), `follow --apply`, and `revise begin`. The first and the last are the two verbs whose caller chooses the event (INV-0117). `merging`, a merge script's start, and `unmerged`, its
//                 end where it surely merged nothing, are written only by `scope.js merge` (lib/merge.js). `review`, the claim of the scope review ship started under
//                 the consent before it, is written only by `consent review` (lib/consent-review.js, INV-0289). `withdraw`, `review`, `merging`, and `unmerged` have no further field.
//   docs-restart  no further field: the run's one doc-pass review restart claim (INV-0229). Written only by `docs restart`.
//   revision      `op` (begin): a plan revision began, so an afk record older than it gives this run no consent (ADR 0356, INV-0281).
//                 Written by `scope.js revise begin` (lib/revision.js), and by
//                 `scope.js follow --apply` where the anchor shows a revision, or a step of one, that the ledger lacks, an aborted one
//                 aside, or where a revision of this machine stands that wrote nothing to the store and that the anchor does not show.
// A line that does not parse to an object of one of these kinds is skipped by every reader. No CLI verb takes a
// caller-chosen record, except `consent withdraw` and `revise begin`; `trace` only reads.
const TRACE_KINDS = ['run', 'start', 'step', 'docs-restart', 'consent', 'revision'];

// The trace file's name. Its digest is the run sidecar's `journal` key (`run-digest.js`).
const TRACE_FILE = 'trace.jsonl';

// record: { slice?, kind, ...fields }. The append and the update of the trace's digest (`run-digest.js`) happen under the run's
// digest lock, so a check never reads a new line under an old digest. The digest moves only when the trace matched it before the
// append (or both were absent), so an outside edit stays visible to the next check. A failed write is swallowed: the trace never
// blocks the work it records. Returns whether the line was written, for the one caller that tells its user (`scope.js test`). A
// written line also refreshes the run lock (ADR 0220, INV-0186), so a run that keeps writing records reads as live.
function appendTrace(runRoot, record) {
  try {
    const { slice, kind, ...rest } = record;
    const line = Buffer.from(JSON.stringify({ ts: new Date().toISOString(), slice: slice || 'scope', kind, ...rest }) + '\n', 'utf8');
    withRunLock(runRoot, () => {
      const file = path.join(runRoot, TRACE_FILE);
      const side = readSide(runRoot);
      const before = readBytes(file);
      const sealed = side.journal ? sameState(side.journal, stateOf(before)) : before === null;
      fs.appendFileSync(file, line);
      if (sealed) {
        side.journal = stateOf(before === null ? line : Buffer.concat([before, line]));
        writeSide(runRoot, side);
      }
    });
  } catch {
    // simplicity: silent by design (a recording failure must not fail a ledger verb); ceiling: a failed write loses that record; upgrade: add a stderr diagnostic if silent loss bites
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

// The trace's records, oldest first: each line that parses to an object whose `kind` is one of TRACE_KINDS. A torn line, a
// line holding no object, and a record of any other kind are skipped. A record's fields are read by name, and a missing field
// reads as no evidence.
function readTrace(text) {
  const out = [];
  for (const l of text.split('\n')) {
    if (!l.trim()) continue;
    let r;
    try { r = JSON.parse(l); } catch { continue; }
    if (r && typeof r === 'object' && !Array.isArray(r) && TRACE_KINDS.includes(r.kind)) out.push(r);
  }
  return out;
}

// The run trace of `root` as `readTrace` returns it. An absent file reads as an empty trace.
function readRunTrace(root) {
  let raw = '';
  try {
    raw = fs.readFileSync(path.join(root, TRACE_FILE), 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  return readTrace(raw);
}

// The `run` records that count as test evidence. On a run whose ledger `adopt` wrote (the sidecar's `adopted` count, ADR 0353),
// a pass recorded before the adopt is left out. A failure recorded before it still stands, marked `beforeAdopt`.
function readEvidenceRuns(root) {
  const { adopted = 0 } = readSide(root);
  return readRunTrace(root)
    .map((e, i) => (i < adopted ? { ...e, beforeAdopt: true } : e))
    .filter((e) => e.kind === 'run' && !(e.beforeAdopt && e.outcome === 'pass'));
}

// A value as one JSON line, the line `trace` and the consent verbs print: `JSON.stringify`, with DEL, every C1 control character, U+2028,
// U+2029, and every default-ignorable code point also written as `\uXXXX`, an astral one as its surrogate pair (INV-0216). The line holds no
// raw control or invisible character, and it decodes to the value as written.
const escaped = (c) => c.split('').map((u) => '\\u' + u.charCodeAt(0).toString(16).padStart(4, '0')).join('');
const jsonLine = (record) => JSON.stringify(record).replace(/[\x7f-\x9f\u2028\u2029]|\p{Default_Ignorable_Code_Point}/gu, escaped);

// The flag parser of the read-only trace verbs. Returns `{ flags }`: the value of each of `names` given, read through
// `takeOption`, so each at most once and never empty or starting with `--`. Any other argument is refused, every message naming `verb`.
function traceFlags(verb, args, names) {
  const { fail } = require('./refusal.js');
  const { takeOption } = require('./options.js');
  const flags = {};
  const rest = [...args];
  while (rest.length) {
    const a = rest[0];
    if (!names.includes(a)) fail(`${verb}: unrecognized argument "${a}"`);
    flags[a] = takeOption(rest, a, `${verb}: `);
  }
  return { flags };
}

module.exports = { TRACE_KINDS, TRACE_FILE, appendTrace, readTrace, readRunTrace, readEvidenceRuns, jsonLine, traceFlags };
