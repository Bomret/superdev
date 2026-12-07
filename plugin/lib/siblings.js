'use strict';

// siblings.js: the `siblings` verb, the reader of a repository's Sibling repository record (ADR 0310, INV-0234). The sibling
// components come from the `**Sibling repositories:**` bullet of `docs/agents/issue-tracker.md`, each sibling's checkout path
// from the operator configuration's `issue-tracker.siblings` object. It reads and writes nothing else.

const path = require('path');
const { fail } = require('./refusal.js');
const { readConfigDoc } = require('./config-doc.js');
const fs = require('fs');
const { operatorSection } = require('./operator-config.js');
const { mainWorkTree } = require('./main-work-tree.js');

const BULLET_RE = /^[ \t]*-[ \t]*\*\*Sibling repositories:?\*\*:?[ \t]*(.+)$/m;

// The sibling components the document records: `null` where it holds no bullet, `[]` for a recorded `none` (any case,
// backticks allowed), else the comma-separated names in the bullet's order, each trimmed and stripped of surrounding
// backticks.
function recordedSiblings(docText) {
  const m = docText && docText.match(BULLET_RE);
  if (!m) return null;
  const value = m[1].trim();
  if (value.replace(/^`+|`+$/g, '').trim().toLowerCase() === 'none') return [];
  return value.split(',').map((s) => s.trim().replace(/^`+|`+$/g, '').trim()).filter(Boolean);
}

// A path that reads as an absolute checkout path and breaks neither the tab-separated output nor a single-quoted shell word.
const usablePath = (v) => typeof v === 'string' && path.isAbsolute(v) && !/['\n\r\t]/.test(v);

// Prints one `<component>\t<path>` or `<component>\t<absent>` line per recorded sibling, `none` for a recorded no-siblings
// answer, and `absent` where the document records none. An `info.json` that exists but is not valid JSON is named on stderr
// and every sibling path reads `absent`. A malformed `issue-tracker.siblings` value, or one malformed entry, is
// named on stderr and reads `absent`. A path entry for a component the document does not list is ignored.
function verbSiblings(cwd, args) {
  if (args.length) fail(`siblings: unrecognized argument "${args[0]}"`);
  const components = recordedSiblings(readConfigDoc(cwd, 'issue-tracker.md', null, 'siblings'));
  if (components === null) return console.log('absent');
  if (!components.length) return console.log('none');
  const infoPath = path.join(mainWorkTree(cwd, { timeout: 10000, killSignal: 'SIGKILL' }) || cwd, '.superdev', 'info.json');
  if (fs.existsSync(infoPath)) {
    try { JSON.parse(fs.readFileSync(infoPath, 'utf8')); } catch (e) {
      process.stderr.write(`superdev: .superdev/info.json is not valid JSON (${e.message}); every sibling path reads absent\n`);
    }
  }
  let paths = operatorSection(cwd, 'issue-tracker').siblings;
  if (paths !== undefined && (!paths || typeof paths !== 'object' || Array.isArray(paths))) {
    process.stderr.write('superdev: .superdev/info.json issue-tracker.siblings is not an object of component to absolute path; every sibling path reads absent\n');
    paths = {};
  }
  paths = paths || {};
  for (const component of components) {
    const value = Object.hasOwn(paths, component) ? paths[component] : undefined;
    if (value !== undefined && !usablePath(value)) {
      process.stderr.write(`superdev: .superdev/info.json issue-tracker.siblings.${component} is not an absolute path without a quote, tab, carriage return, or newline; it reads absent\n`);
    }
    console.log(`${component}\t${usablePath(value) ? value : 'absent'}`);
  }
}

module.exports = { verbSiblings };
