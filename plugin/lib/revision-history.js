'use strict';

// revision-history.js: the `**Revisions:**` line of a ledger, the history of the run's plan revisions, and which of two machines' histories is the later one (ADR 0356).
//
// The line holds one entry per event, the oldest first, joined by `, `:
//   `begun <id>`      a revision began.
//   `taken <id>`      a machine with no local record of the standing revision replaced it.
//   `finished <id>`   it was applied. The word `slices` follows the id where it added, edited, or dropped a slice.
//   `aborted <id>`    the machine that began it ended it with nothing written to the store.
// After them stands a digest per criterion opened again, each after a space: on `finished` the ones the revision opened, on `begun` and
// `taken` the ones the stored plan of that machine opens. A digest stands for the text, because the anchor's own checklist holds the
// criteria. An id is random, so two machines never write the same entry, and no comparison reads a clock. `finished` and `aborted`
// repeat the id of the entry they end. A revision stands exactly while the last entry is a `begun` or a `taken` one. Two entries are one
// where kind and id agree, whatever stands after them.

const crypto = require('crypto');
const { fail } = require('./refusal.js');
const { getHeader, setHeader, insertHeader } = require('./ledger.js');
const { collapseWhitespace } = require('./dod-line.js');

const ENTRY_RE = /^(?:aborted [0-9a-f]{8}|(?:(?:begun|taken) [0-9a-f]{8}|finished [0-9a-f]{8}(?: slices)?)(?: [0-9a-f]{12})*)$/;
const idOf = (entry) => entry.split(' ')[1];
const nameOf = (entry) => entry.split(' ', 2).join(' ');
const isStanding = (entry) => /^(?:begun|taken) /.test(entry || '');

// The entries of the ledger `lines`, or a refusal where the line is damaged.
function historyOf(lines) {
  const value = getHeader(lines, 'Revisions');
  const entries = value === null ? [] : value.split(', ');
  if (!entries.every((e) => ENTRY_RE.test(e))) fail('the **Revisions:** line holds no history of plan revisions');
  if (isStanding(entries.at(-1)) !== (getHeader(lines, 'Revision') !== null)) fail('the **Revision:** line and the last entry of the **Revisions:** line disagree');
  return entries;
}

// The id of the last entry, which the local record of a standing revision names.
const lastId = (lines) => idOf(historyOf(lines).at(-1));

// Adds an entry of `kind` to the history of `lines`, which still hold the state before it, and returns its id: a new one, or for an
// end the one of the revision it ends. `given` is the id of an entry the
// anchor shows already. `reopened` holds the texts of the criteria a finished revision opened again, and `changed` says that it changed slices.
function addEntry(lines, kind, { reopened = [], changed = false, given = crypto.randomBytes(4).toString('hex') } = {}) {
  const entries = historyOf(lines);
  const id = isStanding(`${kind} `) ? given : idOf(entries.at(-1));
  writeHistory(lines, [...entries, withDigests(`${kind} ${id}${changed ? ' slices' : ''}`, reopened)]);
  return id;
}

const withDigests = (name, reopened) => [name, ...new Set(reopened.map(digestOf))].join(' ');

// Names the criteria `reopened`, which the stored plan opens again, in the standing entry of `lines`. Returns whether that changed it.
function namePlanned(lines, reopened) {
  const entries = historyOf(lines);
  const entry = withDigests(nameOf(entries.at(-1)), reopened);
  if (entry === entries.at(-1)) return false;
  writeHistory(lines, [...entries.slice(0, -1), entry]);
  return true;
}

// The digest of a criterion's text, runs of whitespace aside.
const digestOf = (criterion) => crypto.createHash('sha256').update(collapseWhitespace(criterion)).digest('hex').slice(0, 12);

function writeHistory(lines, entries) {
  if (getHeader(lines, 'Revisions') === null) insertHeader(lines, 'Revisions', entries.join(', '));
  else setHeader(lines, 'Revisions', entries.join(', '));
}

// The ids of the revisions that ended with nothing changed, as either history shows. A revision another machine replaced goes on
// there, so an abort on the machine that began it ends nothing.
function abortedIds(...histories) {
  const goesOn = (id) => histories.some((h) => h.some((e, i) => nameOf(e) === `begun ${id}` && i + 1 < h.length && h[i + 1] !== `aborted ${id}`));
  return new Set(histories.flat().filter((e) => e.startsWith('aborted ')).map(idOf).filter((id) => !goesOn(id)));
}

// How the history `theirs` stands to `mine`. An aborted revision changed nothing, so it counts on neither side.
//   `same`      both hold the same revisions.
//   `later`     theirs goes on from mine.
//   `aborted`   the revision that stands in mine was aborted in theirs.
//   `earlier`   mine goes on from theirs, or aborted the revision that stands there.
//   `apart`     each holds a revision the other lacks.
function compareHistories(mine, theirs) {
  const aborted = abortedIds(mine, theirs);
  const [own, other] = [mine, theirs].map((entries) => entries.filter((e) => !e.startsWith('aborted ') && !aborted.has(idOf(e))));
  if (own.some((e, i) => i < other.length && nameOf(e) !== nameOf(other[i]))) return 'apart';
  if (own.length !== other.length) return own.length < other.length ? 'later' : 'earlier';
  if (isStanding(mine.at(-1)) && aborted.has(idOf(mine.at(-1)))) return 'aborted';
  return isStanding(theirs.at(-1)) && aborted.has(idOf(theirs.at(-1))) ? 'earlier' : 'same';
}

// Whether both histories end on the same standing revision and the plan stored for it opens other criteria again.
function otherPlan(mine, theirs) {
  const [own, other] = [mine.at(-1), theirs.at(-1)];
  return isStanding(own) && isStanding(other) && own !== other && idOf(own) === idOf(other);
}

// Puts the aborted revisions that `theirs` shows and the ledger `lines` lack into the history of `lines`. A machine that never saw such
// a revision publishes over the mark of its end, and a machine that followed it still needs that mark.
function carryAborted(lines, theirs) {
  const mine = historyOf(lines);
  const aborted = abortedIds(mine, theirs);
  const lacking = theirs.filter((e) => aborted.has(idOf(e)) && !mine.some((m) => idOf(m) === idOf(e)));
  if (lacking.length) writeHistory(lines, [...lacking, ...mine]);
  return lines;
}

const finishedIn = (entries) => entries.filter((e) => e.startsWith('finished '));
const finishedCount = (entries) => finishedIn(entries).length;

// Whether one of `entries` names a criterion, as a test of the criterion's text.
function namedIn(entries) {
  const digests = new Set(entries.flatMap((e) => e.split(' ').slice(2)));
  return (criterion) => digests.has(digestOf(criterion));
}

// The finished revisions that `theirs` holds and `mine` lacks.
const finishedSince = (mine, theirs) => finishedIn(theirs).filter((e) => !mine.includes(e));

// Whether one of those opened a criterion again.
const reopenedSince = (mine, theirs) => namedIn(finishedSince(mine, theirs));

// Whether one of those added, edited, or dropped a slice.
const slicesChangedSince = (mine, theirs) => finishedSince(mine, theirs).some((e) => e.split(' ')[2] === 'slices');

// Whether a stored plan of a revision that the one standing in `lines` replaced opens a criterion again.
function reopenedBefore(lines) {
  const entries = historyOf(lines);
  return namedIn(entries.slice(entries.findLastIndex((e) => !isStanding(e)) + 1, -1));
}

module.exports = { historyOf, lastId, addEntry, namePlanned, writeHistory, compareHistories, otherPlan, carryAborted, finishedCount, slicesChangedSince, reopenedSince, reopenedBefore };
