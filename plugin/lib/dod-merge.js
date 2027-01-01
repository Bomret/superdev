'use strict';

// dod-merge.js: the merge of two copies of one Definition of Done, line by line, and the `dod-merge` verb that
// writes `<run-root>/dod.md` through it (references/dod-ticks.md, ADR 0206, ADR 0353).

const fs = require('fs');
const path = require('path');
const { ledgerPath, splitLines, splitRow, tableRowIndexes } = require('./ledger.js');
const { parseDodLineReadings, renderJudgedLine, collapseWhitespace, readOptionFile, DOD_LINE_RE } = require('./dod-line.js');
const { readCriterionLine, pairCriteria } = require('./dod-compare.js');
const { fail, readPresent } = require('./refusal.js');
const { takeOption } = require('./options.js');
const { readAnchorBody, readPublished } = require('./run-state.js');
const { withRunLock, writeSealed } = require('./run-digest.js');

// `base` decides the criteria, their order, and their tags. A base checklist line pairs first with the one line of
// `other` holding its criterion and tag as written, whitespace runs aside. The lines left pair through `pairCriteria`
// (lib/dod-compare.js), every tag as written, and across differing tags only for a text that one line on each side
// carries before the first pass, and where `handedOver`, a test of the two tags, does not hold. A base line takes its partner's
// verdict and note when the partner carries a note.
// Where `reopened`, a test of a criterion's text, holds for the base line, a partner with no note opens that line again: an empty
// box and no note. Every other base line stays.
// Returns the merged text and how many base lines that changed.
function mergeDod(base, other, { reopened = () => false, handedOver = () => false } = {}) {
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
  const mine = own.flat();
  const exact = new Map(mine.filter((a) => asWritten.get(a.exact)?.length === 1).map((a) => [a, asWritten.get(a.exact)[0]]));
  const taken = new Set(exact.values());
  const rest = pairCriteria(theirLines.filter((t) => !taken.has(t)), mine.filter((a) => !exact.has(a)));
  const once = (items, text) => items.filter((c) => c.text === text).length === 1;
  const across = [...rest.partner].filter(([a, t]) => a.key === t.key || (once(mine, a.text) && once(theirLines, a.text) && !handedOver(a.tag, t.tag)));
  const partner = new Map([...exact, ...across]);
  let kept = 0;
  const merged = lines.map((line, i) => {
    const theirs = partner.get(own[i][0]);
    if (!theirs) return line;
    const [{ prefix, criterion, tag }] = parseDodLineReadings(line);
    const open = theirs.verdict === 'none';
    if (open && !reopened(criterion)) return line;
    const [{ verdict, note }] = parseDodLineReadings(theirs.line);
    const judged = open ? `${prefix}[ ] ${criterion}${tag ? ` — ${tag}` : ''}` : renderJudgedLine(prefix, criterion, tag, verdict, note);
    if (judged !== line) kept += 1;
    return judged;
  });
  return { text: merged.join('\n'), kept };
}

// The ledger lines the anchor `body` publishes for the run at `root`, none where no body is given or it holds no state an adopt or a
// follow could read.
function publishedLines(root, body) {
  if (body === undefined) return [];
  try {
    return readPublished(root, body).lines || [];
  } catch (e) {
    if (!e.isRefusal) throw e;
    return [];
  }
}

// Whether a criterion tagged `now` has a slice as owner that its earlier tag `before` did not name and that neither the ledger of
// `root` nor the state the anchor `body` publishes, where one is given, holds as merged. Its verdict was given under another owner and
// ends (ADR 0356). A slice id and the store reference of its ledger row name one slice, and an untagged criterion of a run with one
// slice names that slice. An id no row resolves can be any reference, so it decides nothing. A run root with no ledger resolves none,
// and an untagged criterion decides nothing there.
function handedOverIn(root, body) {
  const text = readPresent(ledgerPath(root), 'utf8');
  const [rows, published] = [text === null ? [] : splitLines(text), publishedLines(root, body)].map((lines) => tableRowIndexes(lines).map((i) => splitRow(lines[i])));
  const issues = new Map([...published, ...rows].map(([id, issue]) => [id, issue]));
  const merged = new Set([...published, ...rows].filter((cells) => cells[5] === 'merged').map(([, issue]) => issue));
  const slicesOf = (tag) => {
    if (tag === '-' && rows.length < 2) return rows.map(([, issue]) => issue);
    return tag.split(/,\s*/).map((t) => issues.get(t) || t).filter((t) => /^#?\d+$|^[A-Z][A-Z0-9_]*-\d+$/.test(t));
  };
  return (now, before) => {
    if (before === '-' && !rows.length) return false;
    const [owners, earlier] = [now, before].map(slicesOf);
    if ([...owners, ...earlier].some((t) => /^\d+$/.test(t))) return false;
    return owners.some((t) => !earlier.includes(t) && !merged.has(t));
  };
}

// Writes the anchor's Definition of Done to `<run-root>/dod.md`, keeping each verdict an existing copy carries, except where the
// anchor gave the criterion a new owner (`handedOverIn`). An absent `dod.md` is written from the anchor with no verdict kept; a `dod.md`
// present but unreadable refuses (`readPresent`), so its verdicts are never overwritten. The read, the write, and the reseal of
// `dod.md`'s digest run inside one hold of the run's lock (lib/run-digest.js). `--anchor-body <path>` holds the anchor's whole body: a
// switch hands it, with `--component` for the repository's own section of an ADF document, because this machine does not know yet which slices merged elsewhere.
function verbDodMerge(root, args, anchorText) {
  const bodyFile = takeOption(args, '--anchor-body', 'dod-merge: ');
  const component = takeOption(args, '--component', 'dod-merge: ');
  if (component !== undefined && bodyFile === undefined) fail('dod-merge: --component goes with --anchor-body');
  if (args.length) fail(`dod-merge: unrecognized argument "${args[0]}"`);
  if (!anchorText.trim()) fail('dod-merge needs the Definition of Done on stdin');
  const body = bodyFile === undefined ? undefined : readAnchorBody(readOptionFile('--anchor-body', bodyFile), 'dod-merge', component);
  fs.mkdirSync(root, { recursive: true });
  const { kept } = withRunLock(root, () => {
    const local = readPresent(path.join(root, 'dod.md'), 'utf8');
    const merged = local === null ? { text: anchorText, kept: 0 } : mergeDod(anchorText, local, { handedOver: handedOverIn(root, body) });
    writeSealed(root, 'dod.md', 'dod', merged.text);
    return merged;
  });
  console.log(`dod-merge: kept ${kept} verdict${kept === 1 ? '' : 's'} from the existing dod.md`);
}

module.exports = { mergeDod, verbDodMerge };
