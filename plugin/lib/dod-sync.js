'use strict';

// dod-sync.js: the `dod-sync` verb, an anchor body brought in line with `<run-root>/dod.md` in one pass (references/dod-ticks.md).

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { takeOption, takeRootOption } = require('./options.js');
const { parseDodLineReadings, renderJudgedLine, collapseWhitespace, DOD_LINE_RE, QUALIFIED_TAG_RE } = require('./dod-line.js');
const { splitLines } = require('./ledger.js');
const { readCriterionLine, pairCriteria } = require('./dod-compare.js');
const { printable } = require('./printable.js');

// `dod-sync --root <run-root> [--component <name>]`, the anchor body on stdin. Every argument is checked before stdin is
// read, so a bad call is refused at once. Returns the sync itself, which takes the stdin text.
function prepareDodSync(args) {
  const root = takeRootOption(args);
  const component = takeOption(args, '--component');
  if (args.length) fail(`dod-sync takes no argument "${args[0]}"`);
  if (!root) fail('dod-sync needs --root <run-root>');
  return (stdinRaw) => {
    const read = (line, index) => ({ ...readCriterionLine(line, component), line, index });
    const dod = splitLines(fs.readFileSync(path.join(root, 'dod.md'), 'utf8')).filter((l) => DOD_LINE_RE.test(l)).map(read);
    const out = splitLines(stdinRaw);
    const anchor = out.flatMap((line, i) => (DOD_LINE_RE.test(line) ? [read(line, i)] : []));
    const { partner, ambiguous } = pairCriteria(dod, anchor, component);
    const reports = [];
    // Anchor text is store data: printed as one line with no control character (INV-0216).
    const report = (what, c) => reports.push(`dod-sync: ${what}\t${c.tag}\t${printable(collapseWhitespace(c.label))}\n`);
    const paired = new Set(partner.values());
    for (const d of dod) if (!paired.has(d)) report(ambiguous.has(d) ? 'ambiguous' : 'no anchor line', d);
    const textOf = (c) => c.key.split('\u0000')[0];
    const dodTexts = new Set(dod.map(textOf));
    const refsOf = (c) => c.tag.split(/,\s*/).filter((t) => /\d/.test(t));
    const ownRefs = new Set(dod.flatMap(refsOf));
    // Another repository's line on a shared anchor: a qualifier plainTag left, or slice refs none of which dod.md carries.
    const foreign = (c) => component !== undefined
      && (QUALIFIED_TAG_RE.test(c.tag) || (refsOf(c).length > 0 && !refsOf(c).some((r) => ownRefs.has(r))));
    for (const a of anchor) {
      const d = partner.get(a);
      // An ambiguous line whose text dod.md holds is already named there.
      const alone = d ? d.verdict === 'none' : !(ambiguous.has(a) && dodTexts.has(textOf(a)));
      if (alone && a.verdict !== 'none' && !foreign(a)) report('judged on the anchor alone', a);
    }
    let written = false;
    for (const [a, d] of partner) {
      if (a.verdict === d.verdict || d.verdict === 'none') continue;
      const [kept] = parseDodLineReadings(a.line);
      const [judged] = parseDodLineReadings(d.line);
      out[a.index] = renderJudgedLine(kept.prefix, kept.criterion, kept.tag, judged.verdict, judged.note);
      written = true;
    }
    if (!written) fail(`${reports.join('')}dod-sync: nothing to write`, { exitCode: 3 });
    process.stderr.write(reports.join(''));
    process.stdout.write(out.join('\n'));
  };
}

function verbDodSync(args, stdinRaw) {
  prepareDodSync(args)(stdinRaw);
}

module.exports = { prepareDodSync, verbDodSync };
