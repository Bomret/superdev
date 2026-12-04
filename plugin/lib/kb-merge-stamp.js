'use strict';

// kb-merge-stamp.js: the Merge stamp, the `.merge-stamp` file in a scope's staging directory that records the
// commit the scope's squash merge landed as (CONTEXT.md's Merge stamp, ADR 0302). It is no page and no stray
// (INV-0211). `/superdev:ship` writes it through `scope.js staging <scope> --stamp <sha>`, and publish-kb removes
// it when it clears the scope's last staged page (INV-0122).

const fs = require('node:fs');
const path = require('node:path');
const { classifyStagedEntry } = require('./kb-staged-page.js');

const STAMP_NAME = '.merge-stamp';
const SHA_RE = /^(?:[0-9a-fA-F]{40}|[0-9a-fA-F]{64})$/;

function isFullSha(value) {
  return typeof value === 'string' && SHA_RE.test(value);
}

// True when the directory holds a Staged page. Throws the read error (an absent directory reads as false).
function holdsStagedPage(dir) {
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch (e) {
    if (e.code === 'ENOENT') return false;
    throw e;
  }
  return names.some((n) => n.endsWith('.md') && classifyStagedEntry(path.join(dir, n)).kind === 'page');
}

// Writes the stamp atomically (a temp file in the directory, then a rename) when the directory holds a staged
// page. Returns true when it wrote.
function writeStamp(dir, sha) {
  if (!holdsStagedPage(dir)) return false;
  const tmp = path.join(dir, `${STAMP_NAME}.${process.pid}.tmp`);
  try {
    fs.writeFileSync(tmp, `${sha.toLowerCase()}\n`);
    fs.renameSync(tmp, path.join(dir, STAMP_NAME));
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
  return true;
}

// The stamped sha, or null when the directory holds no readable stamp.
function readStamp(dir) {
  try {
    const sha = fs.readFileSync(path.join(dir, STAMP_NAME), 'utf8').trim();
    return isFullSha(sha) ? sha : null;
  } catch {
    return null;
  }
}

// Removes the stamp once the directory holds no `.md` entry. Returns true when it removed one.
function removeStampIfEmptied(dir) {
  try {
    if (fs.readdirSync(dir).some((n) => n.endsWith('.md'))) return false;
    fs.unlinkSync(path.join(dir, STAMP_NAME));
    return true;
  } catch {
    return false;
  }
}

module.exports = { STAMP_NAME, isFullSha, writeStamp, readStamp, removeStampIfEmptied };
