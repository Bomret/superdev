'use strict';

// dod-sync.js: the `dod-sync` verb, an anchor body brought in line with `<run-root>/dod.md` in one pass (references/dod-ticks.md).

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { takeOption, takeRootOption } = require('./options.js');
const { parseDodLineReadings, renderJudgedLine, DOD_LINE_RE } = require('./dod-line.js');
const { splitLines } = require('./ledger.js');

// `dod-sync --root <run-root> [--component <name>]`, the anchor body on stdin. Every argument is checked before stdin is
// read, so a bad call is refused at once. Returns the sync itself, which takes the stdin text.
function prepareDodSync(args) {
  const root = takeRootOption(args);
  const component = takeOption(args, '--component');
  if (args.length) fail(`dod-sync takes no argument "${args[0]}"`);
  if (!root) fail('dod-sync needs --root <run-root>');
  return (stdinRaw) => {
    const dod = splitLines(fs.readFileSync(path.join(root, 'dod.md'), 'utf8')).filter((l) => DOD_LINE_RE.test(l));
    const out = splitLines(stdinRaw).map((line) => {
      const [a] = parseDodLineReadings(line);
      if (!a) return line;
      const d = dod.map((l) => parseDodLineReadings(l)[0]).find((r) => r.criterion === a.criterion && r.tag === a.tag);
      return d && d.verdict !== a.verdict ? renderJudgedLine(a.prefix, a.criterion, a.tag, d.verdict, d.note) : line;
    });
    process.stdout.write(out.join('\n'));
  };
}

function verbDodSync(args, stdinRaw) {
  prepareDodSync(args)(stdinRaw);
}

module.exports = { prepareDodSync, verbDodSync };
