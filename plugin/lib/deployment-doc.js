'use strict';

// deployment-doc.js: the readers of `docs/agents/deployment.md`: its deploy posture, whose read at a commit the repository does not
// hold brings the configured base from its remote once, and its deploy targets with their commands.

const { fail } = require('./refusal.js');
const { readConfigDoc } = require('./config-doc.js');
const { resolveCommit } = require('./git-spawn.js');
const { parseRemote, spelledBase } = require('./remote.js');
const { baseHome, boundedNetwork, pushTimeoutMs, readRemoteTip, remotesFor } = require('./remote-ref.js');
const { readLines, maskFencedLines, headingLevel, headingKeyOf } = require('./md-sections.js');

const POSTURE_RE = /^Posture:\s*`?(none|manual|auto)`?\s*$/m;

// The value of a deployment document's first valid `Posture:` line, anywhere in it, or null where it has none.
function postureOf(text) {
  const m = POSTURE_RE.exec(text);
  return m ? m[1] : null;
}

// Bring the commit `at`, which the repository does not hold, by one bounded read of the configured base branch (INV-0203), spelled
// as the working tree's `docs/agents/code-management.md` spells it and `main` where it names none. No branch, tracking ref, or tag
// is written. A commit still missing refuses with the one reason, which quotes neither the remote nor its text (INV-0216).
function bringCommit(cwd, at, verb) {
  const refuse = (why) => fail(`${verb}: commit ${at} is not in this repository, and ${why}`);
  const doc = readConfigDoc(cwd, 'code-management.md', null, verb);
  const remote = parseRemote(doc);
  if (remote === null) refuse('docs/agents/code-management.md configures no remote to get it from');
  const base = spelledBase(doc) || 'main';
  const home = baseHome(base, remote, remotesFor(cwd, base, verb));
  const read = readRemoteTip(cwd, boundedNetwork(cwd, pushTimeoutMs(cwd)), home.remote, `refs/heads/${home.name}`);
  if (resolveCommit(at, cwd) !== null) return;
  if (read.failed === null || (read.failed && read.failed.signal != null)) refuse('the time to read the remote ran out (code-host.pushTimeoutMs in .superdev/info.json)');
  if (read.failed) refuse('the remote could not be read');
  if (read.moved) refuse('the remote base branch moved while it was read; run the command again');
  if (read.tip === null) refuse('the remote has no branch of the configured base name');
  refuse('the remote base branch does not hold it');
}

// The deploy posture of `docs/agents/deployment.md`, at `at` where given and at the working tree's top level otherwise, or null
// where the document or the line is absent. `route`'s posture at the merge commit and the `config posture` verb share this one
// reader, so both refuse the same commit and the same document (`lib/config-doc.js`, INV-0213). A commit the repository does not
// hold is brought first; one it holds makes no network call.
function readPosture(cwd, at, verb) {
  if (at && !at.startsWith('-') && resolveCommit(at, cwd) === null) bringCommit(cwd, at, verb);
  const text = readConfigDoc(cwd, 'deployment.md', at, verb);
  return text === null ? null : postureOf(text);
}

// A table row's cells, trimmed: the outer pipes are no cell, and an escaped pipe is a character of its cell.
function cellsOf(line) {
  const cells = line.trim().replace(/^\|/, '').split(/(?<!\\)\|/);
  if (cells.length > 1 && cells[cells.length - 1].trim() === '') cells.pop();
  return cells.map((c) => c.replace(/\\\|/g, '|').trim());
}
// A cell's value, without the one code span that wraps it.
const plain = (cell) => (/^(`+)([^`]+)\1$/.exec(cell) || [null, null, cell])[2].trim();

// The `[name, command]` pairs of a deployment document's `## Targets` table, in its order, empty where the section or the table is absent. A table
// whose names or commands cannot be told apart refuses: no `Name` or `Command` column, a row with more cells than the header, a row with no name, a
// name listed twice, or a second table.
function targetsOf(text, verb) {
  const malformed = (why) => fail(`${verb}: the \`## Targets\` table of docs/agents/deployment.md ${why}`);
  const lines = maskFencedLines(readLines(text), 'docs/agents/deployment.md', 'read');
  const start = lines.findIndex((l) => headingKeyOf(l) === '## Targets');
  if (start < 0) return [];
  const length = lines.slice(start + 1).findIndex((l) => headingLevel(l) > 0 && headingLevel(l) <= 2);
  const section = lines.slice(start + 1, length < 0 ? undefined : start + 1 + length);
  const isRow = (l) => l.includes('|') && l.trim() !== '';
  const rule = section.findIndex((l, i) => i > 0 && isRow(section[i - 1]) && isRow(l) && cellsOf(l).every((c) => /^:?-+:?$/.test(c)));
  if (rule < 0) return section.some((l) => l.trim().startsWith('|')) ? malformed('has no header row') : [];
  const header = cellsOf(section[rule - 1]).map((c) => c.toLowerCase());
  const [name, command] = [header.indexOf('name'), header.indexOf('command')];
  if (name < 0 || command < 0) malformed('has no Name or no Command column');
  let end = rule + 1;
  while (end < section.length && isRow(section[end])) end += 1;
  if (section.slice(end).some((l) => l.trim().startsWith('|'))) malformed('is followed by a second table');
  const targets = [];
  for (const line of section.slice(rule + 1, end)) {
    const cells = cellsOf(line);
    if (cells.every((c) => c === '')) continue;
    if (cells.length > header.length) malformed('has a row with more cells than its header; write a pipe inside a cell as \\|');
    const target = plain(cells[name] || '');
    if (target === '') malformed('has a row with no name');
    if (targets.some(([n]) => n === target)) malformed('lists one name twice');
    targets.push([target, plain(cells[command] || '')]);
  }
  return targets;
}

module.exports = { postureOf, readPosture, targetsOf };
