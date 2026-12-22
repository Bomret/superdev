'use strict';

// The scanner for the fixed store texts that named superdev (the `no-tool-named-store-text` check, INV-0269, ADR 0343). No file
// at any depth under `plugin/`, code comments included, holds `superdev:run-state`, `via /superdev:abandon` (with or without
// `Abandoned` before it), `/superdev:plan "<the finding>"`, a plan command with `"…"` in backticks followed by `line`, or
// `copy-pasteable /superdev:plan`, a backtick before the slash optional. Any run of whitespace, a line break included, separates
// the words, and matching is case-sensitive. Each gap names its file and the 1-based line the form starts on.
// A file it cannot read throws, so `drift-check.js`'s `runChecks` reports the check as failed.
// ceiling: a paraphrase walks past, a form a comment marker (`//`, `>`) splits across lines too, and so does a file with a
// NUL byte, read as binary.

const fs = require('node:fs');
const path = require('node:path');

const PRUNED = new Set(['node_modules', '.git']);
const FORBIDDEN = /superdev:run-state|(?:Abandoned\s+)?via\s+\/superdev:abandon|copy-pasteable\s+`?\/superdev:plan|\/superdev:plan\s+"<the\s+finding>"|`\/superdev:plan\s+"…"`\s+line/g;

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

function scanNoToolNamedStoreText(root) {
  const gaps = [];
  for (const file of filesUnder(path.join(root, 'plugin'))) {
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes('\u0000')) continue;
    const source = path.relative(root, file).split(path.sep).join('/');
    for (const match of text.matchAll(FORBIDDEN)) {
      gaps.push({ source, line: text.slice(0, match.index).split('\n').length });
    }
  }
  return gaps.sort((a, b) => (a.source < b.source ? -1 : a.source > b.source ? 1 : a.line - b.line));
}

module.exports = { scanNoToolNamedStoreText };
