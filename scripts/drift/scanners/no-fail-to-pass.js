'use strict';

// The scanner for the removed fail-to-pass run (the `no-fail-to-pass` check, INV-0237). Shipped prose and code name no
// fail-to-pass run, verb, outcome, or finding: no file under `plugin/` or `mods/superdev-view/` holds a `fail-to-pass`,
// `pass-to-pass`, or `failToPass` spelling, in any case and with a hyphen, underscore, or space between the words, or
// the `f2p` word. Each gap names its file and 1-based line.
// A file it cannot read throws, so `drift-check.js`'s `runChecks` reports the check as failed.
// ceiling: a paraphrase ("the discrimination run") walks past, and so does a file with a NUL byte, read as binary.

const fs = require('node:fs');
const path = require('node:path');

const { filesUnder } = require('./walkers');

const ROOTS = ['plugin', path.join('mods', 'superdev-view')];
const FORBIDDEN = /fail[-_ ]?to[-_ ]?pass|pass[-_ ]?to[-_ ]?pass|\bf2p\b/i;

function scanNoFailToPass(root) {
  const gaps = [];
  for (const file of ROOTS.flatMap((dir) => filesUnder(path.join(root, dir)))) {
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes('\u0000')) continue;
    const source = path.relative(root, file).split(path.sep).join('/');
    text.split('\n').forEach((line, i) => {
      if (FORBIDDEN.test(line)) gaps.push({ source, line: i + 1 });
    });
  }
  return gaps.sort((a, b) => (a.source < b.source ? -1 : a.source > b.source ? 1 : a.line - b.line));
}

module.exports = { scanNoFailToPass };
