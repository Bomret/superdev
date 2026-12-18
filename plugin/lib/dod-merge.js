'use strict';

// dod-merge.js: the merge of two copies of one Definition of Done, line by line, and the `dod-merge` verb that
// writes `<run-root>/dod.md` through it (references/dod-ticks.md, ADR 0206).

const fs = require('fs');
const path = require('path');
const { splitLines } = require('./ledger.js');
const { parseDodLineReadings, dodLineHasNote, collapseWhitespace } = require('./dod-line.js');
const { fail, readPresent } = require('./refusal.js');
const { withRunLock, writeSealed } = require('./run-digest.js');

// `base` decides the criteria and their order. A base checklist line with no note takes the line of `other` it
// pairs with by criterion text, when exactly one line pairs and that line carries a note. Every other base line
// stays. Returns the merged text and how many verdicts it took from `other`.
function mergeDod(base, other) {
  const noted = splitLines(other).filter(dodLineHasNote);
  let kept = 0;
  const lines = splitLines(base).map((line) => {
    const readings = parseDodLineReadings(line);
    if (!readings.length || dodLineHasNote(line)) return line;
    const keys = new Set(readings.map((r) => collapseWhitespace(r.criterion)));
    const hits = noted.filter((o) => parseDodLineReadings(o).some((r) => keys.has(collapseWhitespace(r.criterion))));
    if (hits.length !== 1) return line;
    kept += 1;
    return hits[0];
  });
  return { text: lines.join('\n'), kept };
}

// Writes the anchor's Definition of Done to `<run-root>/dod.md`, keeping each verdict an existing copy carries
// on a line the anchor leaves without a note. An absent `dod.md` is written from the anchor with no verdict kept; a `dod.md`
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
