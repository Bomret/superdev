'use strict';

// The scanner for the retired hook-written half of the run trace (the `no-retired-trace` check, ADR 0328). No file at any depth
// under `plugin/`, code comments included, and no line of `docs/known-issues.md` names a retired hook, module, reference, verb, flag,
// record kind, or finding: `run-trace.js`, `shell-write-note`, `tree-snapshot` as a whole word, `untraced-writes.md`,
// `scope.js untraced`, `scope.js windows`, `--window` as a whole word, `dispatch-end`, or `Implementer suite run`. Each form is
// matched case-sensitively, so a plain `windows` or `Windows`, `test (windows-latest)`, and the `tree-snapshots/` directory
// `discard` and wrap-up remove pass. Each gap names its file and 1-based line.
// A file it cannot read throws, so `drift-check.js`'s `runChecks` reports the check as failed.
// ceiling: a paraphrase ("the shell write note") walks past, and so does a file with a NUL byte, read as binary.

const fs = require('node:fs');
const path = require('node:path');

const PRUNED = new Set(['node_modules', '.git']);
const FILES = ['docs/known-issues.md'];
const FORBIDDEN = /run-trace\.js|shell-write-note|tree-snapshot\b|untraced-writes\.md|scope\.js untraced|scope\.js windows|--window\b|dispatch-end|Implementer suite run/;

// Every file at any depth below dir, as absolute paths, a pruned directory never entered. An absent dir holds none.
function filesUnder(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  return entries.flatMap((entry) => {
    if (entry.isDirectory()) return PRUNED.has(entry.name) ? [] : filesUnder(path.join(dir, entry.name));
    return entry.isFile() ? [path.join(dir, entry.name)] : [];
  });
}

function scanNoRetiredTrace(root) {
  const gaps = [];
  const files = [...filesUnder(path.join(root, 'plugin')), ...FILES.map((f) => path.join(root, f)).filter((f) => fs.existsSync(f))];
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes('\u0000')) continue;
    const source = path.relative(root, file).split(path.sep).join('/');
    text.split('\n').forEach((line, i) => {
      if (FORBIDDEN.test(line)) gaps.push({ source, line: i + 1 });
    });
  }
  return gaps.sort((a, b) => (a.source < b.source ? -1 : a.source > b.source ? 1 : a.line - b.line));
}

module.exports = { scanNoRetiredTrace };
