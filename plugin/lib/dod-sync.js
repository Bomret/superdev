'use strict';

// dod-sync.js: the `dod-sync` verb, an anchor body brought in line with `<run-root>/dod.md` in one pass (references/dod-ticks.md).
// The body is Markdown, or with `--adf` an ADF document it edits in place (INV-0277).

const path = require('path');
const { fail, readPresent } = require('./refusal.js');
const { takeOption, takeRootOption } = require('./options.js');
const { parseDodLineReadings, dodCriterionLines, dodSectionRange, renderJudgedLine, judgeAdfLine, collapseWhitespace, ADF_DOD_HEADING_RE, DOD_LINE_RE, QUALIFIED_TAG_RE } = require('./dod-line.js');
const { readCriterionLine, pairCriteria } = require('./dod-compare.js');
const { localPathScrubber } = require('./local-paths.js');
const { maskFencedLines } = require('./md-sections.js');
const { printable } = require('./printable.js');
const { parseAdf, isAdfDocument, paragraphsOf, sectionNodes, paragraphLines } = require('./adf-paragraph.js');

// An anchor body (domain shape): `lines`, the texts of its `## Definition of Done` section, or of the whole body where it
// has none; `judge(i, reading, label, note)`, which rewrites line `i`; and `print()`, the body as it then reads. Judge the
// lines from the last to the first: an ADF edit moves the offsets of the later lines of its paragraph.
function markdownBody(raw, scrub) {
  // Each part keeps its own line ending, so an untouched line stays byte-identical.
  const parts = raw.split(/(?<=\n)/);
  const out = parts.map((p) => p.replace(/\r?\n$/, ''));
  const masked = maskFencedLines(out, 'dod-sync input', 'synced');
  // The `## Definition of Done` section where the body has one, as `dod-line` scopes its match.
  const { start, end } = dodSectionRange(masked) || { start: 0, end: out.length };
  return {
    lines: masked.slice(start, end),
    judge(i, { prefix, criterion, tag }, label, note) {
      const at = start + i;
      parts[at] = renderJudgedLine(prefix, criterion, tag, label, scrub(note)) + parts[at].slice(out[at].length);
    },
    print: () => parts.join(''),
  };
}

function adfBody(raw, scrub) {
  const doc = parseAdf(raw, 'dod-sync');
  const lines = paragraphsOf(sectionNodes(doc.content, ADF_DOD_HEADING_RE) ?? doc.content).flatMap(paragraphLines);
  return {
    lines: lines.map((l) => l.text),
    judge: (i, reading, label, note) => judgeAdfLine(lines[i], reading, label, scrub(note)),
    print: () => JSON.stringify(doc),
  };
}

// `dod-sync --root <run-root> [--component <name>] [--adf]`, the anchor body on stdin. Every argument is checked before stdin is
// read, so a bad call is refused at once. Returns the sync itself, which takes the stdin text.
function prepareDodSync(args) {
  const root = takeRootOption(args);
  const component = takeOption(args, '--component');
  const adfIdx = args.indexOf('--adf');
  const adf = adfIdx >= 0;
  if (adf) args.splice(adfIdx, 1);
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
    if (!adf && isAdfDocument(stdinRaw)) fail('dod-sync: the body on stdin is an ADF document, so give --adf');
    const body = (adf ? adfBody : markdownBody)(stdinRaw, localPathScrubber(root));
    const anchor = body.lines.flatMap((line, i) => (DOD_LINE_RE.test(line) ? [read(line, i)] : []));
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
    const differing = [...partner].filter(([a, d]) => a.verdict !== d.verdict && d.verdict !== 'none');
    if (!differing.length) fail(`${reports.join('')}dod-sync: nothing to write`, { exitCode: 3 });
    // From the last line to the first, as an anchor body asks.
    for (const [a, d] of differing.sort(([x], [y]) => y.index - x.index)) {
      const [kept] = parseDodLineReadings(a.line);
      const [judged] = parseDodLineReadings(d.line);
      body.judge(a.index, kept, judged.verdict, judged.note);
    }
    process.stderr.write(reports.join(''));
    process.stdout.write(body.print());
  };
}

function verbDodSync(args, stdinRaw) {
  prepareDodSync(args)(stdinRaw);
}

module.exports = { prepareDodSync, verbDodSync };
