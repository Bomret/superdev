'use strict';

// dod-compare.js: the `dod compare` verb, an anchor's owned Definition-of-Done lines compared with `<run-root>/dod.md`, one verdict per line.

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { takeOption, takeRootOption } = require('./options.js');
const { maskFencedLines } = require('./md-sections.js');
const { parseDodLineReadings, dodCriterionLines, plainTag, collapseWhitespace, DOD_LINE_RE } = require('./dod-line.js');
const { readSlices } = require('./dod-owner.js');
const { issueKeys } = require('./adf-paragraph.js');
const { trimAnchor } = require('./dod-own.js');

// A criterion line (domain shape): its normalised text and plain tag pair it with its counterpart, its verdict (`met`,
// `not met`, `ceiling`, `accepted`, or `none`) is what the two sides compare.
function readCriterionLine(line, component) {
  const [r] = parseDodLineReadings(line);
  const text = collapseWhitespace(issueKeys(r.criterion)
    .replace(/`/g, '')
    .replace(/--|[\u2013\u2014]/g, '-')
    .replace(/\*\*|[*_]/g, ''));
  const tag = plainTag(collapseWhitespace(r.tag), component);
  return { key: `${text}\u0000${tag}`, label: r.criterion.trim(), tag: tag || '-', verdict: r.verdict || 'none' };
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

const group = (items) => {
  const m = new Map();
  for (const c of items) m.set(c.key, [...(m.get(c.key) || []), c]);
  return m;
};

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
  const anchorBy = group(anchor);
  const dodBy = group(dod);
  const out = [];
  for (const a of anchor) {
    const mine = dodBy.get(a.key) || [];
    let verdict;
    if (anchorBy.get(a.key).length > 1 || mine.length > 1) verdict = 'ambiguous';
    else if (!mine.length) verdict = 'unpaired anchor';
    else verdict = mine[0].verdict === a.verdict ? 'agree' : 'differs';
    out.push(`${verdict}\t${a.tag}\t${a.label}`);
  }
  for (const d of dod) {
    if (anchorBy.has(d.key)) continue;
    out.push(`${dodBy.get(d.key).length > 1 ? 'ambiguous' : 'unpaired dod.md'}\t${d.tag}\t${d.label}`);
  }
  if (out.length) console.log(out.join('\n'));
}

module.exports = { verbDodCompare };
