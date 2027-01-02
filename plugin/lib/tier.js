'use strict';

// tier.js: the run's recorded execution tier, which `tier set` writes to the ledger's `**Tier:**` line and every reader takes from there, and the simplicity skip (INV-0055, INV-0056).

const { fail } = require('./refusal.js');
const { printable, visible } = require('./printable.js');
const { takeOption } = require('./options.js');
const { underRunLock } = require('./run-digest.js');
const { localPathScrubber } = require('./local-paths.js');
const { readLines, writeLines, insertHeader, tableRowIndexes, splitRow } = require('./ledger.js');

const TIERS = ['lite', 'full'];
const TYPES = ['behavior', 'mechanical', 'docs'];
const LABEL = '**Tier:**';
const RECORD_RE = /^(lite|full) — (\S.*)$/;

// The tier on record as `{ tier, reason }`, or `{ fault }` naming what is missing or unreadable, with `absent` where no record stands.
function tierRecord(lines) {
  const values = lines.filter((l) => l.startsWith(LABEL)).map((l) => l.slice(LABEL.length).trim());
  if (!values.length) return { absent: true, fault: 'no tier record in the ledger' };
  const m = values[0].match(RECORD_RE);
  return { tier: m[1], reason: m[2] };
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

// The tier of the run at `root`: `{ tier: 'full'|'lite', reason, allBehavior }`, or `{ tier: 'unknown', reason }`. A fault of the record comes
// before one of the rows, so a reason that names a slice row leaves the record readable. Reads the ledger only.
function tierOf(root) {
  const lines = readLines(root);
  const record = tierRecord(lines);
  const rows = tableRowIndexes(lines).map((i) => ({ raw: lines[i].trim(), cells: splitRow(lines[i]) }));
  const fault = record.fault || rowFault(rows);
  return fault ? { tier: 'unknown', reason: fault } : { ...record, allBehavior: rows.every((r) => r.cells[3] === 'behavior') };
}

// `tier --root <run-root>` prints `tier: full|lite|unknown`, `simplicity: skip|dispatch`, and `reason:`, the recorded reason or, for
// `unknown`, the fault. The simplicity reviewer is skipped only for a `full` run whose every row, whatever its status, is `behavior`.
function verbTier(root, args) {
  if (args.length) fail(`tier: unrecognized argument "${args[0]}"`);
  const t = tierOf(root);
  console.log([`tier: ${t.tier}`, `simplicity: ${t.tier === 'full' && t.allBehavior ? 'skip' : 'dispatch'}`, `reason: ${printable(t.reason)}`].join('\n'));
}

// `tier set <lite|full> --reason <text> --root <run-root>` records the tier.
function verbTierSet(root, args) {
  const reason = takeOption(args, '--reason', 'tier set: ');
  const [value] = args;
  const lines = readLines(root);
  const line = `${value} — ${localPathScrubber(root)(reason.trim())}`;
  writeLines(root, insertHeader(lines, 'Tier', line));
}

// The value `get tier` prints: the record, `absent`, or `unknown` with the fault.
function tierField(lines) {
  const r = tierRecord(lines);
  return r.absent ? 'absent' : r.fault ? `unknown — ${r.fault}` : `${r.tier} — ${printable(r.reason)}`;
}

module.exports = { verbTier, verbTierSet: underRunLock(verbTierSet), tierOf, tierField };
