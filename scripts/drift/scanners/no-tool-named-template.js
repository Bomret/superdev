'use strict';

// The scanner for a tool name in a document template `/superdev:setup` writes (the `no-tool-named-template` check,
// INV-0269, ADR 0348). It reads every line of each backend seed, and each fenced line of the files in FENCED, whose
// prose is instruction. A seed is what `references/AGENTS.md` states: a `references/*.md` file its table does not
// list, plus the files in OWN_KIND. A FENCED file is no seed. A tool name is superdev's name in any letter case, the
// plugin-root variable, a plugin file, or a decision or invariant id. The plugin's file names are read from the tree.
// A script, hook, agent, or reference file counts by its name, and so does `hooks.json` and a hyphenated module name.
// A name a consumer's repository may hold counts only by its plugin path: a one-word module (`lib/`), a reference in
// OWN_KIND or the reference index `AGENTS.md` (`references/`), a skill file (`skills/<name>/SKILL.md`), and
// `plugin/package.json`. Each gap names the file, the 1-based line, and the first name on it. A missing index or named
// file is a `missing` gap. An index that leaves no backend seed is a gap, and so is a FENCED file with no fenced line.
// ceiling: a command written without superdev's name (`/plan`) passes, and so does a template outside a fence. So do
// the plugin manifest `plugin.json`, the license files, and `vendor/`.

const fs = require('node:fs');
const path = require('node:path');

const { docPath, shippedDir, readDoc, missingDoc, fenceLines } = require('../lib');

const INDEX = 'references/AGENTS.md';
const OWN_KIND = ['deployment.md', 'documentation.md'];
const FENCED = ['skills/setup/SKILL.md', 'references/agent-skills-block.md', 'references/verify-skill.md'];

const namesIn = (dir, ext) => fs.readdirSync(dir).filter((n) => n.endsWith(ext)).sort();

function toolName(root, references) {
  const shipped = (dir, ext) => namesIn(shippedDir(root, dir), ext);
  const modules = shipped('lib', '.js');
  const alternatives = (names) => names.map((n) => n.replace(/[.]/g, '\\.')).join('|');
  const files = alternatives([
    ...shipped('scripts', '.js'),
    ...shipped('hooks', '.js'),
    'hooks.json',
    ...shipped('agents', '.md'),
    ...modules.filter((n) => n.includes('-')),
    ...references.filter((n) => n !== 'AGENTS.md' && !OWN_KIND.includes(n)),
    ...[...OWN_KIND, 'AGENTS.md'].map((n) => `references/${n}`),
  ]);
  const paths = alternatives([
    ...modules.map((n) => `lib/${n}`),
    ...shipped('skills', '').map((n) => `skills/${n}/SKILL.md`),
  ]);
  return new RegExp([
    'superdev',
    'CLAUDE_PLUGIN\\w*',
    '\\b(?:ADR|INV)s?[ -]?`?\\d{3,}',
    '\\badr/\\d{4}',
    `(?<![\\w.-])(?:${files})(?![\\w-])`,
    // A path starts here or after `plugin/`, so the same tail under a consumer's own directory passes.
    `(?<![\\w./-])(?:(?:plugin/)?(?:${paths})|plugin/package\\.json)(?![\\w-])`,
  ].join('|'), 'i');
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
    const lines = fenceLines(text);
    // A template that left the file or its fence would otherwise go unread with nothing reported.
    if (fenced && !lines.some((l) => l.role === 'body')) gaps.push({ source, noFence: true });
    lines.forEach(({ line, role }, i) => {
      if (fenced && role !== 'body') return;
      const match = name.exec(line);
      if (match) gaps.push({ source, line: i + 1, name: match[0] });
    });
  }
  return gaps;
}

module.exports = { scanNoToolNamedTemplate };
