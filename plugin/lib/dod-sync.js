'use strict';

// dod-sync.js: the `dod-sync` verb, an anchor body brought in line with `<run-root>/dod.md` in one pass (references/dod-ticks.md).

const path = require('path');
const { fail, readPresent } = require('./refusal.js');
const { takeOption, takeRootOption } = require('./options.js');
const { parseDodLineReadings, dodCriterionLines, dodSectionRange, renderJudgedLine, collapseWhitespace, DOD_LINE_RE, QUALIFIED_TAG_RE } = require('./dod-line.js');
const { readCriterionLine, pairCriteria } = require('./dod-compare.js');
const { localPathScrubber } = require('./local-paths.js');
const { maskFencedLines } = require('./md-sections.js');
const { printable } = require('./printable.js');

// True where `text` is an Atlassian Document Format document, whose checklist lines this verb does not read.
function isAdf(text) {
  try {
    return JSON.parse(text).type === 'doc';
  } catch {
    return false;
  }
}

// `dod-sync --root <run-root> [--component <name>]`, the anchor body on stdin. Every argument is checked before stdin is
// read, so a bad call is refused at once. Returns the sync itself, which takes the stdin text.
function prepareDodSync(args) {
  const root = takeRootOption(args);
  const component = takeOption(args, '--component');
  if (args.length) fail(`dod-sync takes no argument "${args[0]}"`);
  if (!root) fail('dod-sync needs --root <run-root>');
  if (component !== undefined && !component.trim()) fail('dod-sync --component needs a component name');
  return (stdinRaw) => {
    const read = (line, index) => ({ ...readCriterionLine(line, component), line, index });
    const file = path.join(root, 'dod.md');
    const text = readPresent(file, 'utf8');
    if (text === null) fail(`dod-sync: no dod.md at ${file}`);
    // A verdict with an empty note is no judgment: copied, it would be a tick without evidence (INV-0014).
    const dod = dodCriterionLines(text, file, 'synced').map(read)
      .map((d) => (parseDodLineReadings(d.line)[0].note ? d : { ...d, verdict: 'none' }));
    if (!dod.length) fail(`dod-sync: ${file} holds no criterion line`);
    if (!stdinRaw.trim()) fail('dod-sync: the body on stdin is empty');
    if (isAdf(stdinRaw)) fail('dod-sync: the body on stdin is an ADF document, and the verb reads Markdown');
    // Each part keeps its own line ending, so an untouched line stays byte-identical.
    const parts = stdinRaw.split(/(?<=\n)/);
    const out = parts.map((p) => p.replace(/\r?\n$/, ''));
    const masked = maskFencedLines(out, 'dod-sync input', 'synced');
    // The `## Definition of Done` section where the body has one, as `dod-line` scopes its match.
    const { start, end } = dodSectionRange(masked) || { start: 0, end: out.length };
    const anchor = masked.flatMap((line, i) => (i >= start && i < end && DOD_LINE_RE.test(line) ? [read(line, i)] : []));
    if (!anchor.length) fail('dod-sync: the body on stdin holds no checklist line');
    const { partner, ambiguous } = pairCriteria(dod, anchor, component);
    const reports = [];
    // Anchor text is store data: printed as one line with no control character (INV-0216).
    const report = (what, c) => reports.push(`dod-sync: ${what}\t${printable(c.tag)}\t${printable(collapseWhitespace(c.label))}\n`);
    const paired = new Set(partner.values());
    for (const d of dod) if (!paired.has(d)) report(ambiguous.has(d) ? 'ambiguous' : 'no anchor line', d);
    const textOf = (c) => c.key.split('\u0000')[0];
    const ambiguousTexts = new Set(dod.filter((d) => ambiguous.has(d)).map(textOf));
    const refsOf = (c) => c.tag.split(/,\s*/).filter((t) => /\d/.test(t));
    const ownRefs = new Set(dod.flatMap(refsOf));
    // Another repository's line on a shared anchor: a qualifier plainTag left, or slice refs none of which dod.md carries.
    const foreign = (c) => component !== undefined
      && (QUALIFIED_TAG_RE.test(c.tag) || (refsOf(c).length > 0 && !refsOf(c).some((r) => ownRefs.has(r))));
    for (const a of anchor) {
      const d = partner.get(a);
      // An ambiguous line whose text an ambiguous dod.md line holds is named by that line's report.
      const alone = d ? d.verdict === 'none' : !(ambiguous.has(a) && ambiguousTexts.has(textOf(a)));
      if (alone && a.verdict !== 'none' && !foreign(a)) report('judged on the anchor alone', a);
    }
    let written = false;
    const scrub = localPathScrubber(root);
    for (const [a, d] of partner) {
      if (a.verdict === d.verdict || d.verdict === 'none') continue;
      const [kept] = parseDodLineReadings(a.line);
      const [judged] = parseDodLineReadings(d.line);
      const line = renderJudgedLine(kept.prefix, kept.criterion, kept.tag, judged.verdict, scrub(judged.note));
      parts[a.index] = line + parts[a.index].slice(out[a.index].length);
      written = true;
    }
    if (!written) fail(`${reports.join('')}dod-sync: nothing to write`, { exitCode: 3 });
    process.stderr.write(reports.join(''));
    process.stdout.write(parts.join(''));
  };
}

function verbDodSync(args, stdinRaw) {
  prepareDodSync(args)(stdinRaw);
}

module.exports = { prepareDodSync, verbDodSync };
