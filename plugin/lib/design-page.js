'use strict';

// design-page.js: the `design name` and `design move` verbs, which give a draft design page a free name and move a page and its source to the feature's name in the main working tree.

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { SLUG_RE } = require('./ledger.js');
const { mainWorkTree } = require('./main-work-tree.js');

const DRAFT = 'draft-';

function designDir(cwd) {
  const main = mainWorkTree(cwd);
  if (main === null) fail('design: not inside a git repository');
  return path.join(main, '.superdev', 'design');
}

const usageFail = (msg) => fail(msg, { exitCode: 2 });

// `draft-<slug>` for the text, `-2`, `-3` … while the page or the source of that name exists.
function verbName(cwd, args) {
  if (args.length !== 1) usageFail('design name needs one <text>');
  const dir = designDir(cwd);
  const slug = args[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'sketch';
  const taken = (n) => fs.existsSync(path.join(dir, `${n}.html`)) || fs.existsSync(path.join(dir, 'src', n));
  let name = DRAFT + slug;
  for (let i = 2; taken(name); i++) name = `${DRAFT}${slug}-${i}`;
  console.log(name);
}

// Moves the source directory and the page from `<from>` to `<to>`, replacing a page or source already there.
function verbMove(cwd, args) {
  if (args.length !== 2) usageFail('design move needs <from> <to>');
  const [from, to] = args;
  if (!SLUG_RE.test(from)) usageFail(`design move: <from> "${from}" is not a draft name or a slug`);
  if (!SLUG_RE.test(to)) usageFail(`design move: <to> "${to}" is not a slug`);
  if (to.startsWith(DRAFT)) usageFail(`design move: <to> "${to}" starts with "${DRAFT}", which only a draft page takes`);
  const dir = designDir(cwd);
  const pairs = [[path.join(dir, `${from}.html`), path.join(dir, `${to}.html`)], [path.join(dir, 'src', from), path.join(dir, 'src', to)]];
  const moved = [];
  for (const [src, dest] of pairs) {
    if (!fs.existsSync(src)) continue;
    fs.rmSync(dest, { recursive: true, force: true });
    fs.renameSync(src, dest);
    moved.push(dest);
  }
  if (moved.length === 0) console.log('missing');
  else for (const p of moved) console.log(p);
}

function verbDesign(cwd, args) {
  const [sub, ...rest] = args;
  if (sub === 'name') return verbName(cwd, rest);
  if (sub === 'move') return verbMove(cwd, rest);
  return usageFail(`unknown design subcommand "${sub || ''}" — use name|move`);
}

module.exports = { verbDesign };
