'use strict';

// kb-merge-stamp.js: the Merge stamp, the `.merge-stamp` file in a scope's staging directory that records the
// commit the scope's squash merge landed as (CONTEXT.md's Merge stamp, ADR 0302). It is no page and no stray
// (INV-0219). `/superdev:ship` writes it through `scope.js staging <scope> --stamp <sha>`, publish-kb reads it before
// it publishes (`kb-staleness.js`), and removes it when it clears the scope's last staged page (INV-0122).

const fs = require('node:fs');
const path = require('node:path');
const { classifyStagedEntry } = require('./kb-staged-page.js');
const { writeFileAtomic } = require('./atomic-write.js');

const STAMP_NAME = '.merge-stamp';
const SHA_RE = /^(?:[0-9a-fA-F]{40}|[0-9a-fA-F]{64})$/;

function isFullSha(value) {
  return typeof value === 'string' && SHA_RE.test(value);
}

// True when the directory holds a Staged page. An absent directory reads as false. A read error throws, and so does an
// `.md` entry that cannot be read, which names the file.
function holdsStagedPage(dir) {
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch (e) {
    if (e.code === 'ENOENT') return false;
    throw e;
  }
  let found = false;
  for (const n of names.filter((f) => f.endsWith('.md'))) {
    const c = classifyStagedEntry(path.join(dir, n));
    if (c.kind === 'unreadable') throw new Error(`${n} ${c.reason}`);
    if (c.kind === 'page') found = true;
  }
  return found;
}

// Writes the stamp atomically when the directory holds a staged page. Returns true when it wrote.
function writeStamp(dir, sha) {
  if (!holdsStagedPage(dir)) return false;
  writeFileAtomic(path.join(dir, STAMP_NAME), `${sha.toLowerCase()}\n`);
  return true;
}

// Reads the stamp: `{ kind: 'absent' }`, `{ kind: 'sha', sha }` (lowercased), `{ kind: 'malformed', text }` for content
// that is no full hex sha, or `{ kind: 'unreadable', reason }` for any read error other than the file's absence.
function readStamp(dir) {
  let text;
  try {
    text = fs.readFileSync(path.join(dir, STAMP_NAME), 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return { kind: 'absent' };
    return { kind: 'unreadable', reason: e.code || e.message };
  }
  const value = text.trim();
  return isFullSha(value) ? { kind: 'sha', sha: value.toLowerCase() } : { kind: 'malformed', text: value };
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

module.exports = { STAMP_NAME, isFullSha, readStamp, writeStamp, removeStampIfEmptied };
