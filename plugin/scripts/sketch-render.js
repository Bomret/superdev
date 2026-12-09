#!/usr/bin/env node
'use strict';

// sketch-render.js: renders a design sketch's source into the page the operator opens (ADR 0319, INV-0054).
// Reads `.superdev/design/src/<feature-slug>.html`, replaces the text of each `<pre class="mermaid">` block with one
// inline `<svg>`, and writes `.superdev/design/<feature-slug>.html` atomically, creating `.superdev/design/` when
// absent. Everything outside the blocks' text passes through byte for byte. Exit 0 on a written page; exit 1 on a
// render refusal, which writes no page and removes a page already at the output path (an unexpected error removes it too); exit 2 on a mistaken call.
// Each refusal and each mistaken call prints one stderr line. `--help` or `-h` anywhere prints the usage on stdout
// and exits 0, reading nothing (INV-0205).

const fs = require('fs');
const path = require('path');
const { drivePath } = require('../lib/drive-path.js');
const { writeFileAtomic } = require('../lib/atomic-write.js');
const { renderPage } = require('../lib/sketch-page.js');

const USAGE = [
  'usage: node sketch-render.js <source>',
  '  <source> is .superdev/design/src/<feature-slug>.html; writes .superdev/design/<feature-slug>.html',
  '  exit 0: page written; exit 1: source refused, no page left; exit 2: mistaken call',
  '  --help, -h   this text; reads nothing',
].join('\n');

function mistaken(msg) {
  process.stderr.write(`sketch-render: mistaken call: ${msg}\n`);
  process.exit(2);
}

// The output path for a source directly inside a `.superdev/design/src/` folder, or null for any other path.
function pageFor(src) {
  const srcDir = path.dirname(src);
  const designDir = path.dirname(srcDir);
  const ok = path.basename(srcDir) === 'src' && path.basename(designDir) === 'design'
    && path.basename(path.dirname(designDir)) === '.superdev';
  return ok ? path.join(designDir, path.basename(src)) : null;
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(USAGE + '\n');
    return;
  }
  if (args.length === 0) mistaken('no source named');
  if (args.length > 1 || args[0].startsWith('-')) mistaken(`unexpected argument "${args.find((a, i) => i > 0 || a.startsWith('-'))}"`);
  const src = path.resolve(drivePath(args[0]));
  if (!src.endsWith('.html')) mistaken(`${args[0]} does not end in .html`);
  const page = pageFor(src);
  if (!page) mistaken(`${args[0]} is not a file directly inside a .superdev/design/src/ folder`);
  let text;
  try {
    if (!fs.statSync(src).isFile()) mistaken(`${args[0]} is not a file`);
    text = fs.readFileSync(src, 'utf8');
  } catch (e) {
    mistaken(`${args[0]} cannot be read (${e.code || e.message})`);
  }
  let out;
  try {
    out = renderPage(text);
  } catch (err) {
    fs.rmSync(page, { force: true });
    if (!err.isRefusal) throw err;
    const where = err.block ? `block ${err.block}, line ${err.line}` : `line ${err.line}`;
    process.stderr.write(`sketch-render: refused: ${src}: ${where}: ${err.message}\n`);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(page), { recursive: true });
  writeFileAtomic(page, out);
}

if (require.main === module) main();
