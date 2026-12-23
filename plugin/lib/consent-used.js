'use strict';

// consent-used.js: the memory of the messages that already gave a consent, `<main working tree>/.superdev/consent/used.json`,
// `{ "used": [{ id, at }] }`, which `consent quote` and `consent record` write (ADR 0345, INV-0271). It stands outside the run roots, so it outlives
// a run. A forked session copies an entry with its time, so an entry whose id or whose time is listed is used. A caller reads and writes it inside
// the lock of its directory, taken before a run's lock.

const path = require('path');
const { fail, readPresent } = require('./refusal.js');
const { writeFileAtomic } = require('./atomic-write.js');

const usedPath = (main) => path.join(main, '.superdev', 'consent', 'used.json');

// The listed entries of `file`, none where it is absent. Refuses a file that cannot be read or is damaged.
function readUsed(file) {
  const text = readPresent(file, 'utf8');
  if (text === null) return [];
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = null; }
  if (!parsed || !Array.isArray(parsed.used) || parsed.used.some((u) => !u || typeof u.id !== 'string' || typeof u.at !== 'string')) {
    fail(`consent quote: ${file} is damaged; inspect it before any approval is quoted. Nothing recorded`);
  }
  return parsed.used;
}

// Whether the transcript entry `{ id, at }` is listed in `used`. An empty id or time matches nothing.
const isUsed = (used, e) => used.some((u) => (e.id !== '' && u.id === e.id) || (e.at !== '' && u.at === e.at));

const writeUsed = (file, used) => writeFileAtomic(file, JSON.stringify({ used }) + '\n');

module.exports = { usedPath, readUsed, isUsed, writeUsed };
