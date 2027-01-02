'use strict';

// ledger-lifecycle.js: the verbs that create a ledger and move a run along, `init`, `stage`, `step`, and `slice`.

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { printable, visible } = require('./printable.js');
const { readLock } = require('./run-lock.js');
const { listAgentSessions } = require('./agent-sessions.js');
const { SESSION_ID_RE } = require('./session-transcript.js');
const {
  checkSliceId, CHANGE_TYPES, SLUG_RE, DRAFT_PREFIX, SLICE_STATUSES, STAGES, stageMoveAllowed,
  ledgerPath, readLines, writeLines, headerRe, getHeader, insertHeader, setHeader, refuseUnderRevision, readBullets, tableRowIndexes, sanitizeCell, splitRow,
} = require('./ledger.js');
const { mainWorkTree } = require('./main-work-tree.js');
const { appendTrace, TRACE_FILE } = require('./trace-log.js');
const { REVIEW_LOG, readSide, writeSide, withRunLock, underRunLock } = require('./run-digest.js');
const { checkRun } = require('./run-check.js');
const { writeFileAtomic } = require('./atomic-write.js');
const { checkDodWritten, checkDodSettled } = require('./dod-gate.js');
const { prototypeBlock } = require('./prototype-branch.js');
const { PUSH_RECORD, carryOver } = require('./push-record.js');
const { FETCH_PENDING } = require('./fetch-pending.js');
const { clearSkip } = require('./handover-skip.js');
const { markBuilt } = require('./tier.js');

// Appended, never read-concat-written: two `init` calls racing each other on the same fresh
// repository at worst leave a duplicate line, where a rewrite could truncate the file.
function ensureSuperdevIgnored(cwd) {
  const gi = path.join(cwd, '.gitignore');
  let giText = '';
  try {
    giText = fs.readFileSync(gi, 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  if (!giText.split('\n').some((l) => l.trim() === '.superdev/' || l.trim() === '.superdev')) {
    fs.appendFileSync(gi, (giText && !giText.endsWith('\n') ? '\n' : '') + '.superdev/\n', 'utf8');
  }
}

// `init`'s entry stage (Critical review finding, ADR 0079): the caller states which stage its own
// ledger enters at, because only the caller knows who is writing it, and no one default fits every
// caller. `/superdev:plan` and an inline run's setup cut the branch and scopetree and enter at `planned`;
// run init's own `fresh` path (no plan ever ran, or an append onto a ledger that was never `planned`)
// enters straight at `implementing`, because no further plan step follows it. No other stage is a valid
// entry point, so `init` refuses anything else by name rather than accepting the full `STAGES` set.
const INIT_ENTRY_STAGES = ['planned', 'implementing'];

// `init` owns a closed ledger's rotation (ADR 0079/0080, ADR 0106): `scope.js` is the sole ledger read and write path
// (ADR 0022), the rotation is a ledger operation, and `references/run-init.md` merely describes it
// rather than instructing a reader to perform it by hand. Renamed aside to `ledger-<stage>-<stamp>.md`, the
// stamp the UTC time as `YYYY-MM-DDTHHMMSS` (`toISOString()`, colons removed) — fine enough that two same-day
// rotations essentially never collide, and the loop below appends `-2`, `-3`, … while either the ledger
// name or the name of another moved file is taken, so it never overwrites one that does. No file is deleted, so ADR 0007's seven-day
// trail and `scope-prune`'s contained-or-gone reap rule (ADR 0053) both stand unchanged. The run's
// `trace.jsonl`, its review log `findings.json`, its `follow-ups.md`, `sweep.md`, and `doc-notes.md`, and its `reports` directory
// move aside first, to `trace-<stage>-<stamp>.jsonl` and the like under the same name stem, so the new run holds only its own records:
// its slices reuse the ids `reports/<id>/` is named by. A file that cannot be
// moved puts every moved one back and stops init, so all stay in place — and when one cannot go back either, init stops
// naming the stranded file's path; a run that lacks one of these files rotates without it. The record of pushed tips is cleared first (ADR 0354): the new run's slice
// branches reuse the names, and a slice tip the old run pushed is none the new run may replace. Its scope and integration tips
// stay as tips a push may replace (`carryOver`), because a host can keep the merged branch under the reused name. The record of
// a fetch still pending goes, because the new run has nothing to fetch. A record that cannot be cleared stops init.
function rotateFinishedLedger(root, stage, log) {
  for (const [name, clear] of [[PUSH_RECORD, () => carryOver(root)], [FETCH_PENDING, () => fs.rmSync(path.join(root, FETCH_PENDING), { force: true })]]) {
    try {
      clear();
    } catch (e) {
      fail(`cannot clear the ${stage} run's ${name} (${e.code || e.message}) — the ledger and its trace stay in place`);
    }
  }
  const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '');
  let stem = `${stage}-${stamp}`;
  // The ledger goes last: while it stands under its name, the run is still the old one.
  const files = [
    [TRACE_FILE, 'trace', '.jsonl'], [REVIEW_LOG, 'findings', '.json'], ['follow-ups.md', 'follow-ups', '.md'], ['sweep.md', 'sweep', '.md'],
    ['doc-notes.md', 'doc-notes', '.md'], ['reports', 'reports', ''], ['ledger.md', 'ledger', '.md'],
  ];
  const destOf = (kind, ext, s) => path.join(root, `${kind}-${s}${ext}`);
  for (let n = 2; files.some(([, kind, ext]) => fs.existsSync(destOf(kind, ext, stem))); n++) stem = `${stage}-${stamp}-${n}`;
  const moved = [];
  for (const [name, kind, ext] of files) {
    const from = path.join(root, name);
    const to = destOf(kind, ext, stem);
    try {
      fs.renameSync(from, to);
      moved.push([name, from, to]);
    } catch (e) {
      if (e.code === 'ENOENT' && name !== 'ledger.md') continue;
      // A file that cannot go back is named by path, so the operator can move it back by hand.
      for (const [movedName, home, dest] of moved.reverse()) {
        try {
          fs.renameSync(dest, home);
        } catch (back) {
          fail(`cannot move the ${stage} run's ${name} aside (${e.code}), and cannot move its ${movedName} back (${back.code}) — the ledger stays in place; move ${dest} back to ${home} by hand`);
        }
      }
      fail(`cannot move the ${stage} run's ${name} aside (${e.code}) — the ledger and the run's other files stay in place`);
    }
  }
  // The files left their names: the new run's start with no digest, and the writes that follow seal them.
  withRunLock(root, () => {
    const side = readSide(root);
    delete side.ledger;
    delete side.journal;
    delete side.traceEdited;
    delete side.findings;
    delete side.findingsEdited;
    delete side.adopted;
    writeSide(root, side);
  });
  log(`rotated ${stage} ledger to ${visible(destOf('ledger', '.md', stem))}`);
}

function validateLabel(label) {
  const cut = label.indexOf('/');
  if (cut < 0) fail(`label "${printable(label)}" has no "/" — a Scope name is <type>/<slug>`);
  const type = label.slice(0, cut);
  const slug = label.slice(cut + 1);
  if (!type) fail(`label "${printable(label)}" has an empty type segment`);
  if (!slug) fail(`label "${printable(label)}" has an empty slug segment`);
  if (!CHANGE_TYPES.includes(type)) fail(`label type "${printable(type)}" is not a change type (${CHANGE_TYPES.join(', ')})`);
  if (!SLUG_RE.test(slug)) fail(`label slug "${printable(slug)}" fails the scope-slug charset [a-zA-Z0-9][a-zA-Z0-9_-]*`);
  if (slug.toLowerCase().startsWith(DRAFT_PREFIX)) fail(`label slug "${slug}" starts with the "${DRAFT_PREFIX}" prefix, which only a draft design sketch takes`);
  return { type, slug };
}

// `log` takes init's own stdout lines; `open` passes one that drops them, since its stdout is its outcome.
// `checked` is true where the caller (`open`) has already checked the run's digest, so the check runs once per verb.
function verbInit(cwd, label, stage, stdinJson, log = console.log, checked = false) {
  if (!INIT_ENTRY_STAGES.includes(stage)) {
    fail(`init needs an entry stage, one of ${INIT_ENTRY_STAGES.join('|')} — got "${stage || ''}"`);
  }
  const { slug } = validateLabel(label);
  const workTree = mainWorkTree(cwd) || cwd;
  const root = path.join(workTree, '.superdev', 'scopes', slug);
  // `init` names no `--root`, so it checks the run's digest itself, once, before it reads or writes a file of the run (ADR 0328).
  if (!checked) checkRun(root);
  // The read of a standing ledger and the write of the new one share one hold (INV-0202), so a `step set` lands before the
  // read or after the write. A run root that does not exist yet takes no lock, and holds no ledger another verb could change.
  return withRunLock(root, () => writeInit(root, workTree, slug, label, stage, stdinJson, log));
}

// The slices `init` and `revise` take on stdin, checked: the envelope with each slice as `{ id, issue, title, type, dep, status, range }`.
function readSliceSpec(stdinJson) {
  let spec;
  try {
    spec = JSON.parse(stdinJson);
  } catch {
    fail('stdin is not JSON — expected {"anchor": "...", "slices": [...]}');
  }
  if (!spec || typeof spec.anchor !== 'string' || !Array.isArray(spec.slices)) {
    fail('stdin JSON must carry an "anchor" string and a "slices" array');
  }

  const seenIds = new Set();
  const slices = spec.slices.map((s, n) => {
    if (s === null || typeof s !== 'object' || Array.isArray(s)) fail(`slice row ${n + 1} is not an object — expected {"id", "issue", "title", "type"}`);
    for (const k of ['id', 'issue', 'title', 'type']) {
      if (typeof s[k] !== 'string' || !s[k]) fail(`slice row missing "${k}"`);
    }
    // tableRowIndexes drops any row whose first cell is `id` (the header row) — a slice actually
    // named that would be written but invisible to every reader, so refuse it here.
    checkSliceId(s.id);
    if (/^id$/i.test(s.id)) fail(`slice id "${s.id}" is reserved (it reads as the table header row)`);
    if (seenIds.has(s.id)) fail(`duplicate slice id "${s.id}"`);
    seenIds.add(s.id);
    const status = s.status || 'todo';
    if (!SLICE_STATUSES.includes(status)) fail(`slice ${s.id} has unknown status "${printable(status)}"`);
    return { id: s.id, issue: s.issue, title: s.title, type: s.type, dep: String(s['depends-on'] || '—'), status, range: s.range || '—' };
  });
  return { ...spec, slices };
}

const sliceRow = (s) => `| ${[s.id, s.issue, s.title, s.type, s.dep, s.status, s.range].map(sanitizeCell).join(' | ')} |`;

// Not sanitizeCell: the Anchor is a header line, not a table cell, and no header reader unescapes `\|` — only the one-line shape matters here.
const anchorLine = (anchor) => anchor.replace(/(\r\n|[\r\n\u2028\u2029])+/g, ' ');

function writeInit(root, workTree, slug, label, stage, stdinJson, log) {
  // The real double-init signal is an existing ledger.md, not the run-root directory: run init
  // writes dod.md into the run root before calling init, so the directory legitimately exists
  // on every fresh run. A ledger at stage `planned` is the one exception (ADR 0079): it names a
  // scope branch a plan cut but no slice has started on, so a re-init over it — an append-mode
  // plan revising it, or `/superdev:plan`'s own §6 filling in the slice table §2 left empty —
  // regenerates the ledger instead of refusing.
  let priorStage;
  let priorStep = null;
  let priorPrototypes = [];
  if (fs.existsSync(ledgerPath(root))) {
    const priorLines = readLines(root);
    refuseUnderRevision(priorLines, 'init');
    priorStage = getHeader(priorLines, 'Stage');
    priorStep = getHeader(priorLines, 'Step');
    priorPrototypes = prototypeBlock(priorLines);
    if (priorStage === 'shipped') {
      // A shipped run is finished only when wrap-up closes it (ADR 0106); re-initialising it would
      // rotate away a ledger verify-ship and wrap-up still read.
      fail(
        `ledger already exists at stage "shipped": ${ledgerPath(root)} — finish that run first with ` +
          '/superdev:verify-ship and /superdev:wrap-up',
      );
    } else if (priorStage !== 'closed' && priorStage !== 'planned') {
      fail(`ledger already exists: ${ledgerPath(root)}`);
    } else if (priorStage === 'planned') {
      log(`ledger already exists at stage "planned" (no slice has run) — overwriting`);
    }
  }

  const spec = readSliceSpec(stdinJson);
  const rows = spec.slices.map(sliceRow);

  // Entering `implementing` needs the written Definition of Done (triage #4), checked before any write below.
  if (stage === 'implementing') checkDodWritten(root);

  if (priorStage === 'closed') {
    // A closed run's ledger — ADR 0007's seven-day trail keeps it on disk past merge, so a new
    // feature reusing a retired label (ADR 0083) lands here. Rotate aside rather than refuse. Done only
    // after every refusal above, so a refused init leaves the finished ledger untouched.
    rotateFinishedLedger(root, priorStage, log);
  }

  // Ensure .superdev/ is git-ignored in the main working tree that holds it — but after every
  // refusal above, so a refused init leaves the repo untouched.
  ensureSuperdevIgnored(workTree);

  const doc = [
    `# Ledger — ${slug}`,
    '',
    `**Stage:** ${stage}`,
    `**Branch:** ${label}`,
    `**Anchor:** ${anchorLine(spec.anchor)}`,
    '',
    '| id | issue | title | type | depends-on | status | range |',
    '|---|---|---|---|---|---|---|',
    ...rows,
    '',
  ];
  // A planned rewrite keeps the standing step (ADR 0147): `/superdev:plan`'s step survives its own re-init.
  if (priorStage === 'planned' && stage === 'planned' && priorStep !== null) insertHeader(doc, 'Step', priorStep);
  // A planned rewrite keeps the record of pushed prototype branches, so it accumulates across plan runs (ADR 0287).
  if (priorStage === 'planned' && priorPrototypes.length) doc.splice(doc.indexOf('', 2), 0, ...priorPrototypes);
  fs.mkdirSync(root, { recursive: true });
  writeLines(root, doc);
  log(root);
  return root;
}

// Rewrites `<root>/run.lock` to its first line, without holder lines and an earlier `last=` line (INV-0244). The mtime then judges a step
// that has ended, blocked, or moved its run. `ended` adds the line `last=<id>` where this process's `CLAUDE_CODE_SESSION_ID` is a session
// id (ADR 0374). A lock with no line to drop and none to add stays unwritten. The new file keeps the lock's mtime. It creates no lock,
// leaves a symbolic link and a non-regular file alone, and renames a replacement file over the lock, so a reader sees the whole old or the
// whole new lock and a failed write leaves the old one.
function stripHolder(root, ended) {
  try {
    const lock = path.join(root, 'run.lock');
    if (!fs.lstatSync(lock).isFile()) return;
    const held = readLock(lock, 'strip');
    if (!held) return;
    const id = process.env.CLAUDE_CODE_SESSION_ID || '';
    const last = ended && SESSION_ID_RE.test(id) ? [`last=${id.toLowerCase()}`] : [];
    if (!last.length && !held.holderLines.length && !held.lastLines.length) return;
    writeFileAtomic(lock, [held.first, ...last].join('\n') + '\n', held.mtimeMs);
  } catch {
    // simplicity: silent by design (a failed strip must not fail a ledger verb); ceiling: the lock keeps its holder and reads by the session list
  }
}

// Names the session of a chain step's `step set` as the run lock's holder (INV-0244, ADR 0329): `<root>/run.lock` becomes its first line and
// `command=<step>`, `step=<step>`, `session=<id>` once a readable `claude agents --json` names `session`. Any other `session`, an absent
// one included, and a listing that cannot be read or names no session, leave the first line alone, so the lock reads by its mtime. Either
// way the `last=` line of an ended step goes (ADR 0374), and the new file keeps the lock's mtime. It
// writes only into an existing regular-file lock, adds no pre-run record, and renames a replacement file over the lock, as `stripHolder` does.
function setHolder(root, step, session) {
  try {
    const lock = path.join(root, 'run.lock');
    if (!fs.lstatSync(lock).isFile()) return;
    const held = readLock(lock, 'step');
    if (!held) return;
    const id = typeof session === 'string' && SESSION_ID_RE.test(session) ? session.toLowerCase() : null;
    const listed = id ? listAgentSessions() : {};
    const holder = listed.ids && listed.ids.has(id) ? [`command=${step}`, `step=${step}`, `session=${id}`] : [];
    if (!holder.length && !held.holderLines.length && !held.lastLines.length) return;
    writeFileAtomic(lock, [held.first, ...holder].join('\n') + '\n', held.mtimeMs);
  } catch {
    // simplicity: silent by design (a failed holder write must not fail the step); ceiling: the lock keeps what it held and reads by it
  }
}

const RELATED_HELD_STAGES = ['reviewed', 'documented-unreviewed', 'documented', 'submitted'];

// Set-only: the read path is `get stage`.
function verbStage(root, sub, value) {
  const lines = readLines(root);
  if (sub !== 'set') fail(`unknown stage subcommand "${sub}" — use set`);
  if (!STAGES.includes(value)) fail(`unknown stage "${value}" (${STAGES.join(', ')})`);
  const cur = getHeader(lines, 'Stage');
  if (cur === null) fail('ledger carries no **Stage:** line — fix the ledger by hand first');
  // A related defect awaiting the scope review holds every stage a pull request precedes from `reviewed` on (ADR 0325,
  // INV-0249). A same-stage write and the post-merge `shipped` and `closed` pass: a merged pull request cannot be held.
  const related = readBullets(lines, 'Related');
  if (cur !== value && RELATED_HELD_STAGES.includes(value) && related.length) {
    fail(`stage "${value}" is held while a related defect awaits the scope review — run /superdev:review first. Standing: ${related.join('; ')}`);
  }
  if (cur !== value) {
    refuseUnderRevision(lines, `the move to stage "${value}"`);
    if (!STAGES.includes(cur)) fail(`ledger carries unknown stage "${cur}" — fix the ledger by hand first`);
    if (!stageMoveAllowed(cur, value)) {
      const allowed = STAGES.filter((s) => s !== cur && stageMoveAllowed(cur, s));
      fail(`stage "${cur}" does not move to "${value}" — allowed: ${allowed.join(', ') || 'none (terminal)'}`);
    }
  }
  // A `planned` run enters `implementing` only with its Definition of Done written (triage #4).
  if (cur === 'planned' && value === 'implementing') checkDodWritten(root);
  if (cur !== value && value === 'closed') checkDodSettled(root);
  // A new stage completes whatever step was open (ADR 0140); a same-stage write leaves it.
  let closed = false;
  if (cur !== value) {
    const at = lines.findIndex((l) => headerRe('Step').test(l));
    if (at >= 0) {
      lines.splice(at, 1);
      closed = true;
    }
  }
  writeLines(root, setHeader(lines, 'Stage', value));
  if (cur !== value) stripHolder(root, true);
  // The trace records the clear as a `step` record. It follows the write, so a failed write leaves no record.
  if (closed) appendTrace(root, { kind: 'step', op: 'clear' });
}

// The chain step a command has started and not yet completed (ADR 0140, run-state `## The ledger`).
// Returns whether the caller records a `step`: `set` always (a repeated step is a new start), `clear` and `block` only when a step stood.
const STEPS = ['plan', 'implement', 'review', 'document', 'submit', 'ship', 'verify-ship', 'wrap-up'];
// The steps that build on the plan, which a standing plan revision holds.
const REVISION_HELD_STEPS = ['implement', 'review', 'document', 'submit', 'ship'];
function verbStep(root, sub, value) {
  const lines = readLines(root);
  const at = lines.findIndex((l) => headerRe('Step').test(l));
  if (sub === 'clear') {
    stripHolder(root, true);
    if (at < 0) return false;
    lines.splice(at, 1);
    writeLines(root, lines);
    return true;
  }
  // `block` records a stop with the step standing (ADR 0147): the ledger stays, so a resumed run reads its own step.
  if (sub === 'block') {
    if (value !== undefined) fail('step block takes no argument');
    stripHolder(root, false);
    return at >= 0;
  }
  if (sub !== 'set') fail(`unknown step subcommand "${sub}" — use set|clear|block`);
  if (!STEPS.includes(value)) fail(`unknown step "${value}" (${STEPS.join(', ')})`);
  if (REVISION_HELD_STEPS.includes(value)) refuseUnderRevision(lines, `the ${value} step`);
  // A remote that was away in an earlier step is tried again in this one (ADR 0354).
  clearSkip(root);
  // Every `set` records a start of its own (ADR 0147), so it returns true even when the ledger line is unchanged.
  if (at >= 0) {
    if (getHeader(lines, 'Step') === value) return true;
    setHeader(lines, 'Step', value);
  } else {
    insertHeader(lines, 'Step', value);
  }
  writeLines(root, lines);
  return true;
}

// A slice's merge range: two full commit ids of one length, lowercase hex, 40 (SHA-1) or 64 (SHA-256), joined by `..`.
const RANGE_RE = /^(?:[0-9a-f]{40}\.\.[0-9a-f]{40}|[0-9a-f]{64}\.\.[0-9a-f]{64})$/;
function checkRange(range) {
  if (!RANGE_RE.test(range)) {
    fail(`--range takes <base>..<tip>, two full commit ids of one length in lowercase hex — got "${range}"`);
  }
}

// `lines` without `id` on the `**Revised:**` line, which names the slices whose work a plan revision sent back until they merge (ADR 0356).
function withoutRevised(lines, id) {
  const value = getHeader(lines, 'Revised');
  if (value === null) return lines;
  const left = value.split(', ').filter((r) => r !== id);
  return left.length ? setHeader(lines, 'Revised', left.join(', ')) : lines.filter((l) => !headerRe('Revised').test(l));
}

function verbSlice(root, id, status, range) {
  checkSliceId(id);
  if (!SLICE_STATUSES.includes(status)) fail(`unknown slice status "${status}" (${SLICE_STATUSES.join(', ')})`);
  if (range !== undefined) checkRange(range);
  const lines = readLines(root);
  const rows = tableRowIndexes(lines);
  for (const i of rows) {
    const cells = splitRow(lines[i]);
    if (cells[0] === id) {
      if (cells.length !== 7) fail(`slice row "${id}" does not carry the 7 ledger columns`);
      // Rebuild the row preserving every other cell verbatim — splitRow unescaped them, so
      // re-sanitizing on the way back out keeps the round-trip lossless.
      const before = cells[5];
      cells[5] = status;
      if (range !== undefined) cells[6] = range;
      lines[i] = '| ' + cells.map(sanitizeCell).join(' | ') + ' |';
      writeLines(root, markBuilt(status === 'merged' ? withoutRevised(lines, id) : lines, id, before, status));
      return;
    }
  }
  fail(`no slice row with id "${id}" in ${ledgerPath(root)}`);
}

module.exports = { ensureSuperdevIgnored, verbInit, verbStage: underRunLock(verbStage), verbStep: underRunLock(verbStep), verbSlice: underRunLock(verbSlice), setHolder, validateLabel, readSliceSpec, sliceRow, anchorLine, STEPS };
