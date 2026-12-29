#!/usr/bin/env node
'use strict';

// sketch-render.js: renders a design sketch's source directory into the page the operator opens (ADR 0324, INV-0054,
// INV-0248). Reads `.superdev/design/src/<name>/`, a directory of fragments, and writes `.superdev/design/<name>.html`
// atomically, creating `.superdev/design/` when absent. `<name>` is a slug `lib/ledger.js` accepts. A forming render
// (no `--final`) carries a refresh tag and, on a refusal, leaves the last good page in place. `--final` carries no
// refresh tag, refuses an unverified mark and an open question, and removes the page on a refusal. Exit 0 on a
// written page; exit 1 on a refusal, which prints one stderr line naming the fragment and, where one line holds the
// fault, the line; exit 2 on a mistaken call, one stderr line. `--help` or `-h` anywhere prints the usage on stdout and
// exits 0, reading nothing (INV-0205).

const fs = require('fs');
const path = require('path');
const { drivePath } = require('../lib/drive-path.js');
const { printableLines } = require('../lib/printable.js');
const { writeFileAtomic } = require('../lib/atomic-write.js');
const { SLUG_RE } = require('../lib/ledger.js');
const { readSource } = require('../lib/sketch-source.js');
const { renderPage, settle } = require('../lib/sketch-page.js');

const USAGE = [
  'usage: node sketch-render.js [--final] <source-dir>',
  '  <source-dir> is .superdev/design/src/<name>/; writes .superdev/design/<name>.html',
  '       node sketch-render.js settle <source-dir> <option>',
  '  settle       applies option <letter> of question/ to after.mmd (or writes a wireframe option to mockups/<screen>.html), removes question/, renders forming, prints the page path',
  '  --final      the approval render: no refresh tag; refuses an unverified mark and an open question',
  '  exit 0: page written; exit 1: source refused; exit 2: mistaken call',
  '  --help, -h   this text; reads nothing',
].join('\n');

function mistaken(msg) {
  process.stderr.write(`sketch-render: mistaken call: ${printableLines(msg)}\n`);
  process.exit(2);
}

// The output path for a source directory directly inside a `.superdev/design/src/` folder, or null for any other path.
function pageFor(src) {
  const srcDir = path.dirname(src);
  const designDir = path.dirname(srcDir);
  const ok = path.basename(srcDir) === 'src' && path.basename(designDir) === 'design'
    && path.basename(path.dirname(designDir)) === '.superdev';
  return ok ? path.join(designDir, `${path.basename(src)}.html`) : null;
}

// The source directory and its page path for the argument `arg`, or a mistaken call.
function resolveSource(arg) {
  const src = path.resolve(drivePath(arg));
  const page = pageFor(src);
  if (!page) mistaken(`${arg} is not a directory directly inside a .superdev/design/src/ folder`);
  const name = path.basename(src);
  if (!SLUG_RE.test(name)) mistaken(`${name} is no source directory name: a slug of letters, digits, "_" and "-" (a single .html file is no source)`);
  try {
    if (!fs.statSync(src).isDirectory()) mistaken(`${arg} is not a directory`);
  } catch (e) {
    mistaken(`${arg} cannot be read (${e.code || e.message})`);
  }
  return { src, page, name };
}

// Prints a refusal as its one stderr line and exits 1.
function refused(err) {
  if (!err.isRefusal) throw err;
  const where = err.line ? `${err.fragment}:${err.line}` : err.fragment;
  process.stderr.write(`sketch-render: refused: ${printableLines(`${where}: ${err.message}`)}\n`);
  process.exit(1);
}

// settle <source-dir> <option>: renders the source with the option applied, and only a render that passes writes
// after.mmd or the mockup, removes question/, and writes the page, so a refusal leaves the source as it was.
function settleMain(rest) {
  if (rest.length !== 2 || rest.some((a) => a.startsWith('-'))) mistaken('settle takes a source directory and an option letter');
  if (!/^[a-z]$/.test(rest[1])) mistaken(`${rest[1]} is no option letter; an option is one lowercase letter`);
  const { src: dir, page, name } = resolveSource(rest[0]);
  let out;
  let text;
  let file;
  try {
    const src = readSource(dir, { final: false });
    if (!src.question) mistaken(`${rest[0]} holds no open question`);
    if (!src.question.options.some((o) => o.letter === rest[1])) mistaken(`question/${rest[1]}.mmd or question/${rest[1]}.html does not exist`);
    const settled = settle(src, rest[1]);
    text = settled.text;
    file = settled.file;
    out = renderPage(settled.src, name, { final: false });
  } catch (err) {
    refused(err);
  }
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  writeFileAtomic(path.join(dir, file), text);
  fs.rmSync(path.join(dir, 'question'), { recursive: true, force: true });
  writePage(page, out);
  process.stdout.write(page + '\n');
}

// Writes the rendered page, creating its directory.
function writePage(page, out) {
  fs.mkdirSync(path.dirname(page), { recursive: true });
  writeFileAtomic(page, out);
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(USAGE + '\n');
    return;
  }
  if (args[0] === 'settle') return settleMain(args.slice(1));
  const final = args.includes('--final');
  const rest = args.filter((a) => a !== '--final');
  if (rest.length === 0) mistaken('no source directory named');
  if (rest.length > 1 || rest[0].startsWith('-')) mistaken(`unexpected argument "${rest.find((a, i) => i > 0 || a.startsWith('-'))}"`);
  const { src, page, name } = resolveSource(rest[0]);
  let out;
  try {
    out = renderPage(readSource(src, { final }), name, { final });
  } catch (err) {
    if (final) fs.rmSync(page, { force: true });
    refused(err);
  }
  writePage(page, out);
}

if (require.main === module) main();
