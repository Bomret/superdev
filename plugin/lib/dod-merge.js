'use strict';

// dod-merge.js: the merge of two copies of one Definition of Done, line by line, and the `dod-merge` verb that
// writes `<run-root>/dod.md` through it (references/dod-ticks.md, ADR 0206, ADR 0353).

const fs = require('fs');
const path = require('path');
const { splitLines } = require('./ledger.js');
const { parseDodLineReadings, dodLineHasNote, renderJudgedLine, collapseWhitespace } = require('./dod-line.js');
const { fail, readPresent } = require('./refusal.js');
const { withRunLock, writeSealed } = require('./run-digest.js');

// `base` decides the criteria, their order, and their tags. A base checklist line takes the verdict and note of the
// line of `other` it pairs with by criterion text, when exactly one line pairs and it carries a note. Of several that
// pair, those with the base line's tag are the ones that count. Every other base line stays.
// Returns the merged text and how many base lines that changed.
function mergeDod(base, other) {
  const others = splitLines(other);
  let kept = 0;
  const lines = splitLines(base).map((line) => {
    const readings = parseDodLineReadings(line);
    const keys = new Set(readings.map((r) => collapseWhitespace(r.criterion)));
    const paired = others.filter((o) => parseDodLineReadings(o).some((r) => keys.has(collapseWhitespace(r.criterion))));
    const sameTag = (t) => readings.some((r) => collapseWhitespace(r.criterion) === collapseWhitespace(t.criterion) && collapseWhitespace(r.tag) === collapseWhitespace(t.tag));
    const hits = paired.length > 1 ? paired.filter((o) => parseDodLineReadings(o).some(sameTag)) : paired;
    if (hits.length !== 1 || !dodLineHasNote(hits[0])) return line;
    const theirs = parseDodLineReadings(hits[0]);
    const pairs = (r) => (t) => collapseWhitespace(t.criterion) === collapseWhitespace(r.criterion);
    const own = readings.find((r) => theirs.some(pairs(r)));
    const { verdict, note } = theirs.find(pairs(own));
    const merged = renderJudgedLine(own.prefix, own.criterion, own.tag, verdict, note);
    if (merged === line) return line;
    kept += 1;
    return merged;
  });
  return { text: lines.join('\n'), kept };
}

// Writes the anchor's Definition of Done to `<run-root>/dod.md`, keeping each verdict an existing copy carries.
// An absent `dod.md` is written from the anchor with no verdict kept; a `dod.md`
// present but unreadable refuses (`readPresent`), so its verdicts are never overwritten. The read, the write, and the reseal of
// `dod.md`'s digest run inside one hold of the run's lock (lib/run-digest.js).
function verbDodMerge(root, anchorText) {
  if (!anchorText.trim()) fail('dod-merge needs the Definition of Done on stdin');
  fs.mkdirSync(root, { recursive: true });
  const { kept } = withRunLock(root, () => {
    const local = readPresent(path.join(root, 'dod.md'), 'utf8');
    const merged = local === null ? { text: anchorText, kept: 0 } : mergeDod(anchorText, local);
    writeSealed(root, 'dod.md', 'dod', merged.text);
    return merged;
  });
  console.log(`dod-merge: kept ${kept} verdict${kept === 1 ? '' : 's'} from the existing dod.md`);
}

module.exports = { mergeDod, verbDodMerge };
