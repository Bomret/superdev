'use strict';

// The scanner for a tool name in a document template `/superdev:setup` writes (the `no-tool-named-template` check,
// INV-0269, ADR 0348). It reads every line of each backend seed, and each fenced line of the files in FENCED, whose
// prose is instruction. A seed is what `references/AGENTS.md` states: a `references/*.md` file its table does not
// list, plus the files in OWN_KIND. A FENCED file is no seed. A tool name is superdev's name in any letter case, the
// plugin-root variable, a script under `scripts/` or `hooks/`, a plugin reference file, or a decision or invariant id.
// A reference named like a consumer's own document (OWN_KIND) counts only with its `references/` path. Each gap names
// the file, the 1-based line, and the first name on it. A missing index or named file is a `missing` gap, and an index
// that leaves no backend seed is a gap too.
// ceiling: a command written without superdev's name (`/plan`) passes, and so does a template outside a fence.

const fs = require('node:fs');
const path = require('node:path');

const { docPath, shippedDir, readDoc, missingDoc, fenceLines } = require('../lib');

const INDEX = 'references/AGENTS.md';
const OWN_KIND = ['deployment.md', 'documentation.md'];
const FENCED = ['skills/setup/SKILL.md', 'references/agent-skills-block.md', 'references/verify-skill.md'];

// The names in a directory that end in `ext`. An absent directory holds none.
function namesIn(dir, ext) {
  try {
    return fs.readdirSync(dir).filter((n) => n.endsWith(ext)).sort();
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

function toolName(root, references) {
  const files = [
    ...['scripts', 'hooks'].flatMap((dir) => namesIn(shippedDir(root, dir), '.js')),
    ...references.filter((n) => n !== 'AGENTS.md' && !OWN_KIND.includes(n)),
    ...OWN_KIND.map((n) => `references/${n}`),
  ].map((n) => n.replace(/[.]/g, '\\.'));
  return new RegExp(`superdev|CLAUDE_PLUGIN\\w*|\\b(?:ADR|INV)[ -]?\\d{3,}|(?<![\\w.-])(?:${files.join('|')})(?![\\w-])`, 'i');
}

function scanNoToolNamedTemplate(root) {
  const index = readDoc(root, INDEX);
  if (index === null) return [missingDoc(INDEX)];
  const listed = new Set(index.split('\n')
    .filter((line) => line.startsWith('|'))
    .flatMap((line) => [...line.split('|')[1].matchAll(/`([^`]+)`/g)].map((m) => m[1])));
  const references = namesIn(path.dirname(docPath(root, INDEX)), '.md');
  const backends = references.filter((n) => n !== 'AGENTS.md' && !listed.has(n) && !FENCED.includes(`references/${n}`));
  const gaps = backends.length === 0 ? [{ source: INDEX, noSeeds: true }] : [];
  const name = toolName(root, references);
  const sources = [
    ...[...backends, ...OWN_KIND].map((n) => ({ rel: `references/${n}` })),
    ...FENCED.map((rel) => ({ rel, fenced: true })),
  ];
  for (const { rel, fenced } of sources) {
    const text = readDoc(root, rel);
    if (text === null) {
      gaps.push(missingDoc(rel));
      continue;
    }
    const source = path.relative(root, docPath(root, rel)).split(path.sep).join('/');
    fenceLines(text).forEach(({ line, role }, i) => {
      if (fenced && role !== 'body') return;
      const match = name.exec(line);
      if (match) gaps.push({ source, line: i + 1, name: match[0] });
    });
  }
  return gaps;
}

module.exports = { scanNoToolNamedTemplate };
