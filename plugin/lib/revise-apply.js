'use strict';

// revise-apply.js: `revise check` and `revise apply`, which judge a plan revision's envelope and bring the run's records to it (ADR 0356, INV-0280).
//
// Both read `{ "anchor", "slices": [...], "edited": [ids], "dropped": [ids], "reopened": [criterion texts] }` on stdin and the anchor's
// new Definition of Done from `--dod-file`, on a shared anchor the lines `dod-own` prints for this repository. `check` prints what `apply` would do and writes nothing. `apply` writes `dod.md`, then the
// progress logs, then the ledger, whose write ends the revision. A call cut off before that write leaves the revision unfinished,
// and the next one ends in the same state.

const fs = require('fs');
const path = require('path');
const { fail, readPresent } = require('./refusal.js');
const { takeOption } = require('./options.js');
const { headerRe, getHeader, setHeader, insertHeader, readLines, writeLines, splitLines, tableRowIndexes, splitRow, sanitizeCell } = require('./ledger.js');
const { readSliceSpec, sliceRow, anchorLine } = require('./ledger-lifecycle.js');
const { sliceStarts } = require('./slice-start.js');
const { maskFencedLines } = require('./md-sections.js');
const { parseDodLineReadings, renderJudgedLine, collapseWhitespace, dodSectionRange, readOptionFile, shown, DOD_LINE_RE } = require('./dod-line.js');
const { withRunLock, writeSealed } = require('./run-digest.js');
const { appendTrace } = require('./trace-log.js');
const { ownRecord } = require('./revision-record.js');
const { clearLocal } = require('./revision.js');
const { addEntry, reopenedBefore } = require('./revision-history.js');
const { tierRecord, unjudge } = require('./tier.js');
const { readBack, visible } = require('./printable.js');

// What a revision ends: each says that work was judged against the old plan. `Revised` is written anew.
const ENDED = ['Revision', 'Step', 'Docs', 'Suite', 'Rerun', 'Failed', 'Reviewed', 'Covered', 'Waived', 'Revised'];

const blockersOf = (cell) => cell.split(',').map((d) => d.trim()).filter((d) => d && !/^[—–-]$/.test(d));
const listOf = (value) => (value ? value.split(',').map((v) => v.trim()).filter(Boolean) : []);

function readEnvelope(stdin, refuse) {
  const spec = readSliceSpec(stdin);
  if (!spec.anchor.trim()) refuse('the envelope\'s "anchor" is empty');
  for (const key of ['edited', 'dropped', 'reopened']) {
    if (!Array.isArray(spec[key]) || spec[key].some((v) => typeof v !== 'string')) refuse(`the envelope needs "${key}", an array of strings`);
  }
  return spec;
}

// The first dependency cycle among `slices`, as its ids in order, or null.
function findCycle(slices) {
  const blockers = new Map(slices.map((s) => [s.id, blockersOf(s.dep)]));
  const done = new Set();
  const walk = (id, trail) => {
    if (trail.includes(id)) return [...trail.slice(trail.indexOf(id)), id];
    if (done.has(id)) return null;
    for (const next of blockers.get(id) || []) {
      const cycle = walk(next, [...trail, id]);
      if (cycle) return cycle;
    }
    done.add(id);
    return null;
  };
  for (const { id } of slices) {
    const cycle = walk(id, []);
    if (cycle) return cycle;
  }
  return null;
}

// The new slice table: an existing row keeps its status and range, an edited one that had started reads `todo`, and a new one `todo`.
function judgeSlices(cwd, root, lines, envelope, refuse) {
  const old = new Map(tableRowIndexes(lines).map((i) => splitRow(lines[i])).map((cells) => {
    if (cells.length !== 7) refuse(`the ledger's row "${visible(cells[0])}" does not carry the 7 columns`);
    return [cells[0], { issue: cells[1], title: cells[2], type: cells[3], dep: cells[4], status: cells[5], range: cells[6] }];
  }));
  const states = sliceStarts(cwd, root, lines);
  const { slices, edited, dropped } = envelope;
  const next = new Map(slices.map((s) => [s.id, s]));
  const name = (id) => `slice ${visible(id)}`;
  for (const id of [...edited, ...dropped]) if (!old.has(id)) refuse(`the ledger holds no slice "${visible(id)}"`);
  for (const id of dropped) {
    if (next.has(id)) refuse(`${name(id)} is dropped and still stands in "slices"`);
    if (states.has(id)) refuse(`${name(id)} is ${states.get(id)} and cannot be dropped`);
  }
  for (const id of edited) {
    if (states.get(id) === 'merged') refuse(`${name(id)} is merged and cannot be edited; plan its change as a new slice`);
  }
  for (const s of slices) {
    for (const d of blockersOf(s.dep)) {
      if (!next.has(d)) refuse(`${name(s.id)} waits on ${name(d)}, which is ${dropped.includes(d) ? 'dropped' : 'no slice of the plan'}`);
    }
  }
  const cycle = findCycle(slices);
  if (cycle) refuse(`the dependencies form a cycle: ${cycle.map(visible).join(' -> ')}`);
  for (const [id, row] of old) {
    const now = next.get(id);
    if (!now) {
      if (!dropped.includes(id)) refuse(`${name(id)} is missing from "slices" and is not in "dropped"`);
      continue;
    }
    // A cell of the ledger holds no line break, so the envelope's value is compared as a cell.
    const same = (key) => splitRow(`| ${sanitizeCell(now[key])} |`)[0] === row[key];
    const deps = blockersOf(now.dep);
    const added = deps.filter((d) => !blockersOf(row.dep).includes(d));
    if (!same('issue')) refuse(`${name(id)} changes its issue; a slice keeps its record`);
    if (states.get(id) === 'merged' && !(same('title') && same('type') && !added.length && deps.length === blockersOf(row.dep).length)) refuse(`${name(id)} is merged and cannot be changed`);
    for (const key of ['title', 'type']) if (!same(key) && !edited.includes(id)) refuse(`${name(id)} changes its ${key} and is not in "edited"`);
    const open = states.has(id) && added.find((d) => next.has(d) && states.get(d) !== 'merged');
    if (open) refuse(`${name(id)} has started and cannot newly wait on ${name(open)}, which is not merged`);
  }
  const reworked = edited.filter((id) => states.has(id));
  const table = slices.map((s) => {
    const row = old.get(s.id);
    if (!row) return { ...s, status: 'todo', range: '—' };
    return { ...s, status: reworked.includes(s.id) ? 'todo' : row.status, range: row.range };
  });
  const revised = [...new Set([...listOf(getHeader(lines, 'Revised')), ...reworked])].filter((id) => next.has(id));
  const added = slices.filter((s) => !old.has(s.id)).map((s) => s.id);
  // Each reference a criterion's tag can name a slice by.
  const refs = (list) => new Map(list.flatMap(([id, issue]) => [[id, id], [issue, id]]));
  return {
    table, reworked, revised, added,
    changed: added.length + edited.length + dropped.length > 0,
    lone: old.size === 1 ? [...old.keys()][0] : null,
    droppedRefs: refs(dropped.map((id) => [id, old.get(id).issue])),
    openRefs: refs(table.filter((s) => s.status !== 'merged' && states.get(s.id) !== 'merged').map((s) => [s.id, s.issue])),
  };
}

// The criteria of a Definition of Done, each with the index of its line.
function criteriaOf(lines, source) {
  const masked = maskFencedLines(lines, source, 'revised');
  const { start, end } = dodSectionRange(masked) || { start: 0, end: masked.length };
  return masked.flatMap((line, i) => {
    if (i < start || i >= end || !DOD_LINE_RE.test(line)) return [];
    const [reading] = parseDodLineReadings(line);
    return [{ ...reading, i, text: collapseWhitespace(reading.criterion), owners: reading.tag.split(',').map((t) => t.trim()).filter(Boolean) }];
  });
}

// The new `dod.md`: the file's criteria, order, and tags. An unchanged criterion, paired by its exact text, whitespace aside, keeps the
// verdict and note of `local`, else the file's own. A reopened one has neither. `local` null, a planned run without the file, writes none.
// Another machine's part of this revision can have opened a criterion on the anchor whose old verdict `local`, or a machine that follows
// later, still holds. The envelope then has to name each one that is open in the file and that `openedBefore`, a test of its text, holds for.
function judgeDod(local, file, reopened, openedBefore, { droppedRefs, openRefs, lone }, refuse) {
  const lines = splitLines(file);
  const criteria = criteriaOf(lines, 'the --dod-file');
  if (!criteria.length) refuse('the --dod-file holds no criterion');
  for (const c of criteria) {
    if (c.owners.length && c.owners.every((o) => droppedRefs.has(o))) refuse(`the criterion "${shown(c.criterion)}" belongs to dropped slices alone`);
  }
  const wanted = reopened.map(collapseWhitespace);
  const absent = wanted.find((text) => !criteria.some((c) => c.text === text));
  if (absent !== undefined) refuse(`"reopened" names "${shown(absent)}", which the --dod-file does not hold`);
  if (local === null) return null;

  const free = criteriaOf(splitLines(local), 'dod.md');
  // Of criteria with one text, the one with the same tag comes first.
  const take = (c) => {
    const same = free.filter((l) => l.text === c.text);
    const own = same.find((l) => l.tag === c.tag) || same[0];
    if (own) free.splice(free.indexOf(own), 1);
    return own;
  };
  for (const c of criteria) {
    const own = take(c);
    const blank = `${c.prefix}[ ] ${c.criterion.trimEnd()}${c.tag ? ` — ${c.tag}` : ''}`;
    if (wanted.includes(c.text)) {
      lines[c.i] = blank;
      continue;
    }
    if (!own) refuse(`the criterion "${shown(c.criterion)}" is new and "reopened" lacks it`);
    // An untagged criterion of a run with one slice belongs to that slice.
    const owner = c.owners.find((o) => openRefs.has(o) && !own.owners.some((p) => openRefs.get(p) === openRefs.get(o)) && (own.owners.length || openRefs.get(o) !== lone));
    // Also where no note stands here: a machine that follows can hold the old owner's verdict.
    if (owner) refuse(`the criterion "${shown(c.criterion)}" has the new owner ${visible(owner)}, which is not merged, and "reopened" lacks it`);
    if (!c.note && openedBefore(c.criterion)) refuse(`the criterion "${shown(c.criterion)}" stands open in the --dod-file, an earlier plan of this revision opened it again, and "reopened" lacks it`);
    const judged = own.note ? own : c;
    lines[c.i] = judged.note ? renderJudgedLine(c.prefix, c.criterion.trimEnd(), c.tag, judged.verdict, judged.note) : blank;
  }
  const text = lines.join('\n');
  return text.endsWith('\n') ? text : `${text}\n`;
}

// The ledger after the revision.
function newLedger(lines, envelope, { table, revised, changed }) {
  const rows = tableRowIndexes(lines);
  const at = rows.length ? rows[0] : lines.findLastIndex((l) => l.trim().startsWith('|')) + 1;
  const kept = lines.filter((_, i) => !rows.includes(i));
  kept.splice(at, 0, ...table.map(sliceRow));
  addEntry(kept, 'finished', { reopened: envelope.reopened, changed });
  const next = kept.filter((l) => !ENDED.some((name) => headerRe(name).test(l)));
  if (getHeader(next, 'Stage') !== 'planned') setHeader(next, 'Stage', 'implementing');
  setHeader(next, 'Anchor', anchorLine(envelope.anchor));
  if (revised.length) insertHeader(next, 'Revised', revised.join(', '));
  return changed ? unjudge(next, envelope.dropped) : next;
}

// Ends every entry of the slice's progress log as current, where it has one. A second call finds the line and adds none.
function endLog(root, id, started) {
  const file = path.join(root, 'reports', id, 'progress.md');
  const text = readPresent(file, 'utf8');
  if (text === null) return;
  const line = `dispatch: plan revision ${started}`;
  if (splitLines(text).findLast((l) => l.startsWith('dispatch:')) === line) return;
  fs.appendFileSync(file, `${text === '' || text.endsWith('\n') ? '' : '\n'}${line}\n`);
}

// `revise check|apply --root <run-root> --dod-file <path>`, the envelope on stdin.
function verbReviseApply(cwd, root, sub, args, stdin) {
  const refuse = (why) => fail(`revise ${sub}: ${why}; nothing changed`);
  const dodFile = takeOption(args, '--dod-file', `revise ${sub}: `);
  if (dodFile === undefined) fail(`revise ${sub} needs --dod-file <path>, the anchor's new Definition of Done`);
  if (args.length) fail(`revise ${sub}: unrecognized argument "${args[0]}"`);
  const lines = readLines(root);
  const started = getHeader(lines, 'Revision');
  if (started === null) refuse('no plan revision stands on this run');
  const record = ownRecord(root, lines, sub);
  const envelope = readEnvelope(stdin, refuse);
  const file = readOptionFile('--dod-file', dodFile);
  const local = readPresent(path.join(root, 'dod.md'), 'utf8');
  if (local === null && getHeader(lines, 'Stage') !== 'planned') refuse('the run root holds no dod.md');
  const judged = judgeSlices(cwd, root, lines, envelope, refuse);
  const openedBefore = record.elsewhere ? reopenedBefore(lines) : () => false;
  const dod = judgeDod(local, file, envelope.reopened, openedBefore, judged, refuse);
  const next = newLedger(lines, envelope, judged);

  if (sub === 'apply') {
    withRunLock(root, () => {
      if (readLines(root).join('\n') !== lines.join('\n') || readPresent(path.join(root, 'dod.md'), 'utf8') !== local) refuse('the run changed during the call; run it again');
      if (dod !== null) writeSealed(root, 'dod.md', 'dod', dod);
      for (const id of judged.reworked) endLog(root, id, started);
      // The list names the documents judged current for the old plan.
      fs.rmSync(path.join(root, 'docs-current'), { force: true });
      writeLines(root, next);
      clearLocal(root);
    });
    if (getHeader(lines, 'Step') !== null) appendTrace(root, { kind: 'step', op: 'clear' });
  }
  const out = [
    ...judged.added.map((id) => `added ${readBack(id)}`),
    ...envelope.edited.map((id) => `edited ${readBack(id)}`),
    ...envelope.dropped.map((id) => `dropped ${readBack(id)}`),
    ...envelope.reopened.map((text) => `reopened ${shown(text)}`),
    ...(judged.changed && tierRecord(next).unjudged ? ['tier judged again at the next implement start'] : []),
  ];
  if (out.length) console.log(out.join('\n'));
}

module.exports = { verbReviseApply };
