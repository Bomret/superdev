'use strict';

// dod-merge.js: the merge of two copies of one Definition of Done, line by line, and the `dod-merge` verb that
// writes `<run-root>/dod.md` through it (references/dod-ticks.md, ADR 0206, ADR 0353).

const fs = require('fs');
const path = require('path');
const { splitLines } = require('./ledger.js');
const { parseDodLineReadings, renderJudgedLine, collapseWhitespace, DOD_LINE_RE } = require('./dod-line.js');
const { readCriterionLine, pairCriteria } = require('./dod-compare.js');
const { fail, readPresent } = require('./refusal.js');
const { withRunLock, writeSealed } = require('./run-digest.js');

// `base` decides the criteria, their order, and their tags. A base checklist line pairs first with the one line of
// `other` holding its criterion and tag as written, whitespace runs aside. The lines left pair through `pairCriteria`
// (lib/dod-compare.js), every tag as written, and across differing tags only for a text that one line on each side
// carries before the first pass. A base line takes its partner's verdict and note when the partner carries a note.
// Every other base line stays.
// Returns the merged text and how many base lines that changed.
function mergeDod(base, other) {
  const read = (line) => {
    if (!DOD_LINE_RE.test(line)) return [];
    const [{ criterion, tag }] = parseDodLineReadings(line);
    const exact = `${collapseWhitespace(criterion)}\u0000${collapseWhitespace(tag)}`;
    // The component `''` names no qualifier, so each one stays part of its tag.
    return [{ ...readCriterionLine(line, ''), exact, line }];
  };
  const lines = splitLines(base);
  const own = lines.map(read);
  const theirLines = splitLines(other).flatMap(read);
  const asWritten = new Map();
  for (const t of theirLines) asWritten.set(t.exact, [...(asWritten.get(t.exact) || []), t]);
  // Base lines written alike share the one line of `other` written as they are.
  const exact = new Map(own.flat().filter((a) => asWritten.get(a.exact)?.length === 1).map((a) => [a, asWritten.get(a.exact)[0]]));
  const taken = new Set(exact.values());
  const rest = pairCriteria(theirLines.filter((t) => !taken.has(t)), own.flat().filter((a) => !exact.has(a)));
  const textOf = (c) => c.key.split('\u0000')[0];
  const once = (items, text) => items.filter((c) => textOf(c) === text).length === 1;
  const across = [...rest.partner].filter(([a, t]) => a.key === t.key || (once(own.flat(), textOf(a)) && once(theirLines, textOf(a))));
  const partner = new Map([...exact, ...across]);
  let kept = 0;
  const merged = lines.map((line, i) => {
    const theirs = partner.get(own[i][0]);
    if (!theirs || theirs.verdict === 'none') return line;
    const [{ prefix, criterion, tag }] = parseDodLineReadings(line);
    const [{ verdict, note }] = parseDodLineReadings(theirs.line);
    const judged = renderJudgedLine(prefix, criterion, tag, verdict, note);
    if (judged !== line) kept += 1;
    return judged;
  });
  return { text: merged.join('\n'), kept };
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

module.exports = { verbDodMerge };
