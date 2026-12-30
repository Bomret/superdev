'use strict';

// dod-gate.js: the checks a stage write makes on the run's Definition of Done: entering `implementing` needs it written, and
// reaching `closed` needs every line settled.

const fs = require('fs');
const path = require('path');
const { fail, readPresent } = require('./refusal.js');
const { dodCriterionLines, shown } = require('./dod-line.js');
const { listCriteria } = require('./dod-open.js');

// Refuses, writing nothing, while the run root's dod.md is missing, unreadable, empty, not a regular file, holds an unterminated fence,
// or holds no criterion line. A criterion line is read the way `dod-line` reads a body (`dodCriterionLines`).
function checkDodWritten(root) {
  const file = path.join(root, 'dod.md');
  const refuse = (problem) =>
    fail(`${file} ${problem} — the implementing stage needs the written Definition of Done (references/run-init.md, "Write the DoD")`);
  let st;
  try {
    st = fs.lstatSync(file);
  } catch (e) {
    if (e.code === 'ENOENT') refuse('is missing');
    throw e;
  }
  if (!st.isFile()) refuse('is not a regular file');
  const text = readPresent(file, 'utf8');
  if (text === null) refuse('is missing');
  if (!text.trim()) refuse('is empty');
  let found;
  try {
    found = dodCriterionLines(text, 'dod.md', 'checked').length > 0;
  } catch (e) {
    if (!e.isRefusal) throw e;
    refuse('has an unterminated fenced code block');
  }
  if (!found) refuse('holds no criterion line');
}

// The close gate (INV-0265): refuses, writing nothing, while the run root's dod.md holds a criterion `dod-open` reads as not settled,
// whatever its tag, or while `dod-open` refuses the file (unreadable, a broken fence, no criterion line). A run root with no dod.md passes.
function checkDodSettled(root) {
  let criteria;
  try {
    if (readPresent(path.join(root, 'dod.md'), 'utf8') === null) return;
    criteria = listCriteria(root);
  } catch (e) {
    if (!e.isRefusal) throw e;
    fail(`stage "closed" is held while dod.md cannot be judged — run /superdev:verify-ship first. ${e.message}`);
  }
  const open = criteria.filter((c) => !c.settled);
  if (open.length) {
    fail(`stage "closed" is held while dod.md holds a line not settled as met or accepted — run /superdev:verify-ship first. Open: ${open.map((c) => shown(c.criterion)).join('; ')}`);
  }
}

module.exports = { checkDodWritten, checkDodSettled };
