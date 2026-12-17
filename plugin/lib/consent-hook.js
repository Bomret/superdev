'use strict';

// consent-hook.js: the cheap test `hooks/consent.js` makes before it spawns `scope.js`: whether a directory stands inside a checkout that holds a
// superdev run. It reads directory entries and spawns nothing (ADR 0334).

const fs = require('fs');
const path = require('path');
const { drivePath } = require('./drive-path.js');

// True where `cwd` or an ancestor holds `.superdev/scopes/<scope>/ledger.md`. A scopetree and a slicetree stand under their run root, so the walk
// finds the run from inside them. An unreadable directory holds none, and a non-string `cwd` stands in no run.
function holdsRun(cwd) {
  if (typeof cwd !== 'string' || cwd === '') return false;
  for (let dir = path.resolve(drivePath(cwd)); ; dir = path.dirname(dir)) {
    const scopes = path.join(dir, '.superdev', 'scopes');
    try {
      if (fs.readdirSync(scopes, { withFileTypes: true }).some((d) => d.isDirectory() && fs.existsSync(path.join(scopes, d.name, 'ledger.md')))) return true;
    } catch {
      // no scopes directory at this level
    }
    if (path.dirname(dir) === dir) return false;
  }
}

module.exports = { holdsRun };
