'use strict';

// revision-history.js: the `**Revisions:**` line of a ledger, the history of the run's plan revisions, and which of two machines' histories is the later one (ADR 0356).
//
// The line holds one entry per event, the oldest first, joined by `, `:
//   `begun <id>`      a revision began.
//   `finished <id>`   it was applied.
//   `aborted <id>`    it ended with nothing written to the store.
// An id is random, so two machines never write the same entry, and no comparison reads a clock. `finished` and `aborted` repeat the
// id of the entry they follow. A revision stands exactly while the last entry is a `begun` one.

const crypto = require('crypto');
const { fail } = require('./refusal.js');
const { getHeader, setHeader, insertHeader } = require('./ledger.js');

const ENTRY_RE = /^(?:begun|finished|aborted) [0-9a-f]{8}$/;
const idOf = (entry) => entry.split(' ')[1];
const isStanding = (entry) => /^begun /.test(entry || '');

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
// end the one of the revision it ends.
function addEntry(lines, kind) {
  const entries = historyOf(lines);
  const id = isStanding(`${kind} `) ? crypto.randomBytes(4).toString('hex') : idOf(entries.at(-1));
  const value = [...entries, `${kind} ${id}`].join(', ');
  if (entries.length) setHeader(lines, 'Revisions', value);
  else insertHeader(lines, 'Revisions', value);
  return id;
}

// The ids of the revisions that ended with nothing changed, as either history shows.
const abortedIds = (...histories) => new Set(histories.flat().filter((e) => e.startsWith('aborted ')).map(idOf));

// How the history `theirs` stands to `mine`. An aborted revision changed nothing, so it counts on neither side.
//   `same`      both hold the same revisions.
//   `later`     theirs goes on from mine.
//   `aborted`   the revision that stands in mine was aborted in theirs.
//   `earlier`   mine goes on from theirs, or aborted the revision that stands there.
//   `apart`     each holds a revision the other lacks.
function compareHistories(mine, theirs) {
  const aborted = abortedIds(mine, theirs);
  const [own, other] = [mine, theirs].map((entries) => entries.filter((e) => !aborted.has(idOf(e))));
  if (own.some((e, i) => i < other.length && e !== other[i])) return 'apart';
  if (own.length !== other.length) return own.length < other.length ? 'later' : 'earlier';
  if (isStanding(mine.at(-1)) && aborted.has(idOf(mine.at(-1)))) return 'aborted';
  return isStanding(theirs.at(-1)) && aborted.has(idOf(theirs.at(-1))) ? 'earlier' : 'same';
}

const finishedCount = (entries) => entries.filter((e) => e.startsWith('finished ')).length;

module.exports = { historyOf, lastId, addEntry, compareHistories, finishedCount };
