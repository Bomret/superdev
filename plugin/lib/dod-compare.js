'use strict';

// dod-compare.js: the `dod compare` verb, an anchor's owned Definition-of-Done lines compared with `<run-root>/dod.md`, one verdict per line.

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { takeOption, takeRootOption } = require('./options.js');
const { maskFencedLines } = require('./md-sections.js');
const { parseDodLineReadings, dodCriterionLines, plainTag, collapseWhitespace, shown, DOD_LINE_RE, QUALIFIED_TAG_RE } = require('./dod-line.js');
const { readSlices } = require('./dod-owner.js');
const { issueKeys } = require('./adf-paragraph.js');
const { trimAnchor } = require('./dod-own.js');
const { visible } = require('./printable.js');

// A criterion line (domain shape): its normalised text and plain tag pair it with its counterpart, its verdict (`met`,
// `not met`, `ceiling`, `accepted`, or `none`) is what the two sides compare. An empty note is no judgment, so its line reads
// `none`: copied, it would be a tick without evidence (INV-0014).
function readCriterionLine(line, component) {
  const [r] = parseDodLineReadings(line);
  const text = collapseWhitespace(issueKeys(r.criterion)
    .replace(/`/g, '')
    .replace(/--|[\u2013\u2014]/g, '-')
    .replace(/\*\*|[*_]/g, ''));
  const tag = plainTag(collapseWhitespace(r.tag), component);
  return { key: `${text}\u0000${tag}`, text, label: r.criterion.trim(), tag: tag || '-', verdict: r.note ? r.verdict : 'none' };
}

// The criteria of `<root>/dod.md`. A file that is missing, unreadable, or holds no criterion line refuses with exit 2.
function readDodMd(root, component) {
  const file = path.join(root, 'dod.md');
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    fail('no dod.md', { exitCode: 2 });
  }
  const lines = dodCriterionLines(text, file, 'compared');
  if (!lines.length) fail('no dod.md', { exitCode: 2 });
  return lines.map((l) => readCriterionLine(l, component));
}

const group = (items, keyOf = (c) => c.key) => {
  const m = new Map();
  for (const c of items) m.set(keyOf(c), [...(m.get(keyOf(c)) || []), c]);
  return m;
};

// The one pairing of `dod.md` criteria with anchor criteria, both read by `readCriterionLine`: `dod compare`, `dod-sync`,
// `dod-merge`, and `route` pair through it, `dod-merge` after its own pass over the lines written alike
// (lib/dod-merge.js). Lines pair by normalised text and tag, and a text and tag that two lines of one side carry is
// ambiguous. With no `component`, a text that exactly one line on each side carries pairs also where the tags differ.
// Returns `partner`, each paired anchor item with its `dod.md` item, and `ambiguous`, the items of both sides that more
// than one line could pair.
function pairCriteria(dod, anchor, component) {
  const partner = new Map();
  const ambiguous = new Set();
  const dodBy = group(dod);
  const anchorBy = group(anchor);
  for (const items of [...dodBy.values(), ...anchorBy.values()]) if (items.length > 1) items.forEach((c) => ambiguous.add(c));
  for (const [key, [a, ...more]] of anchorBy) {
    const mine = dodBy.get(key) || [];
    if (mine.length && (more.length || mine.length > 1)) [a, ...more, ...mine].forEach((c) => ambiguous.add(c));
    else if (mine.length) partner.set(a, mine[0]);
  }
  if (component === undefined) {
    const textOf = (c) => c.text;
    const paired = new Set([...partner.keys(), ...partner.values()]);
    const free = (c) => !paired.has(c) && !ambiguous.has(c);
    const anchorByText = group(anchor, textOf);
    for (const [text, mine] of group(dod, textOf)) {
      const theirs = anchorByText.get(text) || [];
      if (!mine.some(free) || !theirs.some(free)) continue;
      if (mine.length === 1 && theirs.length === 1) partner.set(theirs[0], mine[0]);
      else [...mine, ...theirs].filter(free).forEach((c) => ambiguous.add(c));
    }
  }
  return { partner, ambiguous };
}

// The slice ids and store references of a criterion's tag.
const refsOf = (c) => c.tag.split(/,\s*/).filter((t) => /\d/.test(t));

// Whether a criterion, read with the repository's component, is another repository's line on a shared anchor: a qualifier `plainTag`
// left, or slice references none of which `ownRefs` holds.
const foreignTo = (ownRefs) => (c) => QUALIFIED_TAG_RE.test(c.tag) || (refsOf(c).length > 0 && !refsOf(c).some((r) => ownRefs.has(r)));

// `dod compare --root <run-root> --component <name> --slices-file <path>`, the anchor's Definition of Done on stdin: one
// `<verdict><TAB><tag|-><TAB><criterion>` line per owned anchor line (`agree`, `differs`, `unpaired anchor`, or `ambiguous`), then
// an `unpaired dod.md` line for each dod.md line no owned anchor line pairs.
function verbDodCompare(args, stdinRaw) {
  const root = takeRootOption(args);
  const component = takeOption(args, '--component');
  const slicesFile = takeOption(args, '--slices-file');
  if (args.length) fail(`dod compare takes no argument "${args[0]}"`);
  if (!root) fail('dod compare needs --root <run-root>');
  if (component === undefined || !component.trim()) fail('dod compare needs --component <name>');
  if (slicesFile === undefined) fail('dod compare needs --slices-file <path>');
  const slices = readSlices('dod compare', slicesFile);
  const trimmed = trimAnchor(stdinRaw, component, slices);
  const masked = maskFencedLines(trimmed, 'dod-own input', 'trimmed');
  const anchor = trimmed.filter((_, i) => DOD_LINE_RE.test(masked[i])).map((l) => readCriterionLine(l, component));
  const dod = readDodMd(root, component);
  const { partner, ambiguous } = pairCriteria(dod, anchor, component);
  const anchorKeys = new Set(anchor.map((a) => a.key));
  const out = [];
  // Tag and criterion are store data: printed with no control character (INV-0216).
  const line = (verdict, c) => `${verdict}\t${visible(c.tag)}\t${shown(c.label)}`;
  for (const a of anchor) {
    const mine = partner.get(a);
    let verdict;
    if (ambiguous.has(a)) verdict = 'ambiguous';
    else if (!mine) verdict = 'unpaired anchor';
    else verdict = mine.verdict === a.verdict ? 'agree' : 'differs';
    out.push(line(verdict, a));
  }
  for (const d of dod) {
    if (anchorKeys.has(d.key)) continue;
    out.push(line(ambiguous.has(d) ? 'ambiguous' : 'unpaired dod.md', d));
  }
  if (out.length) console.log(out.join('\n'));
}

module.exports = { verbDodCompare, readCriterionLine, pairCriteria, refsOf, foreignTo };
