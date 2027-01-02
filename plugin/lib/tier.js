'use strict';

// tier.js: the run's recorded execution tier, which `tier set` writes to the ledger's `**Tier:**` line, a plan revision marks `unjudged`, and every reader takes from there, the slices built at lite on its `**Built at lite:**` line, and the simplicity skip (INV-0055, INV-0056).

const { fail } = require('./refusal.js');
const { printable, visible } = require('./printable.js');
const { takeOption } = require('./options.js');
const { underRunLock } = require('./run-digest.js');
const { localPathScrubber } = require('./local-paths.js');
const { readLines, writeLines, headerRe, getHeader, setHeader, insertHeader, tableRowIndexes, splitRow } = require('./ledger.js');

const TIERS = ['lite', 'full'];
const TYPES = ['behavior', 'mechanical', 'docs'];
const LABEL = '**Tier:**';
const BUILT = 'Built at lite';
const RECORD_RE = /^(lite|full|unjudged) — (\S.*)$/;

// A record whose value opens with the word `full`, however damaged the rest is.
const READS_FULL = /^[^a-z]*full\b/i;

const recordIndexes = (lines) => lines.flatMap((l, i) => (l.startsWith(LABEL) ? [i] : []));
const valueOf = (line) => line.slice(LABEL.length).trim();

// What makes `reason` no reason a record can hold, or ''.
function reasonFault(reason) {
  if (/[\n\v\f\r\u0085\u2028\u2029]/.test(reason)) return 'the reason must not contain a line break';
  return printable(reason).trim() ? '' : 'the reason is empty';
}

// The tier on record as `{ tier, reason }`, or `{ fault }` naming what is missing or unreadable, with `absent` where no record stands and
// `unjudged` where a plan revision ended the one that stood. No writer of the line leaves any other fault, and an adopted or followed
// snapshot with one is refused.
function tierRecord(lines) {
  const values = recordIndexes(lines).map((i) => valueOf(lines[i]));
  if (!values.length) return { absent: true, fault: 'no tier record in the ledger' };
  if (values.length > 1) return { fault: `${values.length} tier records in the ledger, where one may stand` };
  const m = values[0].match(RECORD_RE);
  if (!m || reasonFault(m[2])) return { fault: `unreadable tier record: ${printable(values[0]) || 'empty'}` };
  return m[1] === 'unjudged' ? { unjudged: true, fault: `unjudged: ${printable(m[2])}` } : { tier: m[1], reason: m[2] };
}

// The first reason the rows leave the tier `unknown`: no rows, a row without the 7 columns, or a type outside the three; '' where
// none applies.
function rowFault(rows) {
  if (!rows.length) return 'no slice rows in the ledger';
  const bad = rows.find((r) => r.cells.length !== 7);
  if (bad) return `malformed slice row: ${printable(bad.raw)}`;
  const odd = rows.find((r) => !TYPES.includes(r.cells[3]));
  return odd ? `slice ${visible(odd.cells[0])} has type "${printable(odd.cells[3])}", outside behavior, mechanical, docs` : '';
}

// The tier of the run at `root`: `{ tier: 'full'|'lite', reason, reviewedPerSlice, openAtLite }`, or `{ tier: 'unknown', reason }`. `reviewedPerSlice` holds
// for a `full` run whose every row, whatever its status, is `behavior` and that names no slice built at lite. `openAtLite` holds while a
// slice named as built at lite has a row that is not `merged`. A fault of the record comes before one of the rows, so a reason that names a slice row leaves the record readable. Reads the ledger only.
function tierOf(root) {
  const lines = readLines(root);
  const record = tierRecord(lines);
  const rows = tableRowIndexes(lines).map((i) => ({ raw: lines[i].trim(), cells: splitRow(lines[i]) }));
  const fault = record.fault || rowFault(rows);
  if (fault) return { tier: 'unknown', reason: fault };
  const named = builtAtLite(lines);
  return {
    ...record,
    reviewedPerSlice: record.tier === 'full' && !named.length && rows.every((r) => r.cells[3] === 'behavior'),
    openAtLite: rows.some((r) => named.includes(r.cells[0]) && r.cells[5] !== 'merged'),
  };
}

// `tier --root <run-root>` prints `tier: full|lite|unknown`, `simplicity: skip|dispatch`, and `reason:`, the recorded reason or, for
// `unknown`, the fault. The simplicity reviewer is skipped only for a run that is `reviewedPerSlice`.
function verbTier(root, args) {
  if (args.length) fail(`tier: unrecognized argument "${args[0]}"`);
  const t = tierOf(root);
  console.log([`tier: ${t.tier}`, `simplicity: ${t.reviewedPerSlice ? 'skip' : 'dispatch'}`, `reason: ${printable(t.reason)}`].join('\n'));
}

// `tier set <lite|full> --reason <text> --root <run-root>` records the tier on one line, in place of every record that stands. It refuses
// `lite` where one of those reads `full`. Where no record or a damaged one stood, nothing tells how the slices past `todo` were built, so it names them as built at lite.
// Over an `unjudged` record it names none, because the list was kept up to the revision. The reason is stored with the local-path placeholders (INV-0276), because the snapshot publishes it.
function verbTierSet(root, args) {
  const reason = takeOption(args, '--reason', 'tier set: ');
  const [value, extra] = args;
  if (!TIERS.includes(value)) fail(`tier set takes ${TIERS.join(' or ')}, not "${printable(value)}"`);
  if (extra !== undefined) fail(`tier set: unrecognized argument "${printable(extra)}"`);
  if (reason === undefined) fail('tier set needs --reason <text>');
  const fault = reasonFault(reason);
  if (fault) fail(`tier set: ${fault}`);
  const lines = readLines(root);
  const standing = recordIndexes(lines);
  if (value === 'lite' && standing.some((i) => READS_FULL.test(valueOf(lines[i])))) fail('tier set: this run is recorded as full, and tier set moves no run from full to lite');
  const record = `${value} — ${localPathScrubber(root)(reason.trim())}`;
  const old = tierRecord(lines);
  const started = old.fault && !old.unjudged ? startedSlices(lines) : [];
  let next = lines;
  if (standing.length) {
    lines[standing[0]] = `${LABEL} ${record}`;
    next = lines.filter((_, i) => !standing.slice(1).includes(i));
  } else insertHeader(lines, 'Tier', record);
  writeLines(root, withBuiltAtLite(next, started));
}

// The ledger `lines` after a plan revision that changed its slices: a readable record is `unjudged`, so the next implement start judges the
// tier again, and `tier set` takes either value. A damaged record stays, because nothing tells that the list of slices built at lite was kept under it.
// The list loses the ids `dropped` alone.
function unjudge(lines, dropped) {
  const ids = builtAtLite(lines).filter((id) => !dropped.includes(id));
  const next = ids.length ? setHeader(lines, BUILT, ids.join(', ')) : lines.filter((l) => !headerRe(BUILT).test(l));
  const { tier, unjudged } = tierRecord(next);
  return tier || unjudged ? setHeader(next, 'Tier', 'unjudged — a plan revision added, edited, or dropped a slice') : next;
}

// The ids of the rows past `todo`, without a `merged` row that records no range, which the store reported as merged before the run.
const startedSlices = (lines) => tableRowIndexes(lines).map((i) => splitRow(lines[i]))
  .filter((c) => c.length === 7 && c[5] !== 'todo' && !(c[5] === 'merged' && c[6] === '—')).map((c) => c[0]);

// The ids on the `**Built at lite:**` line, the slices that were started or built while the record read `lite`, or started before any
// readable record.
const builtAtLite = (lines) => (getHeader(lines, BUILT) || '').split(', ').filter(Boolean);

// `lines` with `ids` on that line, each named once. Only a plan revision takes an id off (`unjudge`).
function withBuiltAtLite(lines, ids) {
  const named = builtAtLite(lines);
  const fresh = ids.filter((id) => !named.includes(id));
  if (!fresh.length) return lines;
  const value = [...named, ...fresh].join(', ');
  return named.length ? setHeader(lines, BUILT, value) : insertHeader(lines, BUILT, value);
}

// `lines` with the slice `id` named where the record reads `lite` and a write of `status` over `before` starts or merges it. A repeated
// `in-progress` counts, because work at lite follows it. A repeated `merged` does not: it can give a range to a slice the store reported as merged.
const markBuilt = (lines, id, before, status) =>
  tierRecord(lines).tier === 'lite' && (status === 'in-progress' || (status === 'merged' && before !== 'merged')) ? withBuiltAtLite(lines, [id]) : lines;

// The ledger `published`, which a switch writes over the ledger `local`, with the slices built at lite that `local` names and the new slice
// table holds. A local record that reads `full` stands over a published one that does not, unless `revised` says that `published`
// shows a finished plan revision that changed slices and that `local` lacks. Only such a revision moves a run from full to lite.
function carryTier(published, local, revised) {
  const ids = tableRowIndexes(published).map((i) => splitRow(published[i])[0]);
  const next = withBuiltAtLite([...published], builtAtLite(local).filter((id) => ids.includes(id)));
  const full = recordIndexes(local).map((i) => valueOf(local[i])).find((v) => READS_FULL.test(v));
  const { tier, absent } = tierRecord(next);
  if (revised || full === undefined || tier === 'full') return next;
  return absent ? insertHeader(next, 'Tier', full) : setHeader(next, 'Tier', full);
}

// The value `get tier` prints: the record, `absent`, or `unknown` with the fault.
function tierField(lines) {
  const r = tierRecord(lines);
  return r.absent ? 'absent' : r.fault ? `unknown — ${r.fault}` : `${r.tier} — ${printable(r.reason)}`;
}

module.exports = { verbTier, verbTierSet: underRunLock(verbTierSet), tierOf, tierRecord, tierField, unjudge, markBuilt, carryTier };
