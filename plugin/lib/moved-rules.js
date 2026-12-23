'use strict';

// moved-rules.js: the `moved-rules` verb, the rules a store document still carries under a moved rule name a generic
// contract claims, listed, or removed from the document on stdout (ADR 0339, ADR 0348, INV-0262, INV-0263). It reads the
// two files it is handed and the shipped references, and writes nothing.

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { maskFencedLines, headingLevel } = require('./md-sections.js');

// A line-leading bold name: indentation, an optional list marker, then `**…**` and what follows it.
const RULE_LEAD = /^( *)((?:[-*+]|\d+[.)]) +)?\*\*([^*]+?)\*\*(.*)$/;
// The second half of the pair form `**A** and **B:**`.
const PAIR_TAIL = /^ and \*\*([^*]+?)\*\*(.*)$/;
// A rule that states nothing: its whole text after its name is one citation of a contract heading.
const STUB_TEXT = /^[:.]?\s*`[^`]+\.md`'s `### [^`]+`\.?$/;
// A line that ends a sentence, after any closing marks: a bold lead after it opens a rule of its own.
const SENTENCE_END = /[.:][)`*_"']*$/;

const indentOf = (line) => line.length - line.trimStart().length;
const flatten = (lines) => lines.map((l) => l.trim()).filter((l) => l !== '').join(' ').replace(/\s+/g, ' ');
const nameOf = (bold) => bold.trim().replace(/[.:]$/, '').trim();
// A `##` heading's text compared with its trailing parenthesised remark dropped.
const sectionKey = (line) => line.trim().replace(/^##\s+/, '').replace(/\s*\([^)]*\)\s*$/, '').trim();

// The rule a line opens, or null. A bold lead after a list marker always opens one. A bold lead without one opens a rule
// where it starts a paragraph or follows a line that ends a sentence, so a wrapped inline citation opens none.
function ruleAt(masked, i) {
  const m = RULE_LEAD.exec(masked[i]);
  if (!m) return null;
  let name = nameOf(m[3]);
  let rest = m[4];
  const pair = PAIR_TAIL.exec(rest);
  if (pair) {
    name = `${name} and ${nameOf(pair[1])}`;
    rest = pair[2];
  }
  if (!m[2]) {
    const prev = i > 0 ? masked[i - 1].trim() : '';
    const opens = prev === '' || headingLevel(masked[i - 1] || '') > 0 || SENTENCE_END.test(prev);
    if (!opens) return null;
  }
  const indent = m[1].length;
  return { line: i, indent, content: indent + (m[2] ? m[2].length : 0), name, rest };
}

// Every rule of a text, each with its `##` section key and its extent [start, end): its own line, its continuation lines,
// its nested rules and sub-bullets, and its fenced blocks, ending at a heading, a line shallower than its content, or the
// next rule at the same or a shallower indent. Trailing blank lines stay outside it.
function parse(text, source) {
  const raw = text.split('\n');
  const lines = raw.map((l) => l.replace(/\r$/, ''));
  const masked = maskFencedLines(lines, source, 'read');
  const fenced = (i) => masked[i] === '' && lines[i].trim() !== '';
  const opened = masked.map((_, i) => (fenced(i) ? null : ruleAt(masked, i)));
  const rules = [];
  let section = null;
  for (let i = 0; i < lines.length; i += 1) {
    const level = headingLevel(masked[i]);
    if (level === 1 || level === 2) section = level === 2 ? sectionKey(lines[i]) : null;
    const rule = opened[i];
    if (!rule || section === null) continue;
    let end = i + 1;
    let blankRun = false;
    for (let j = i + 1; j < lines.length; j += 1) {
      if (fenced(j)) {
        end = j + 1;
        continue;
      }
      if (lines[j].trim() === '') {
        blankRun = true;
        continue;
      }
      if (headingLevel(masked[j])) break;
      const ind = indentOf(lines[j]);
      if (ind < rule.content) break;
      if (opened[j] && opened[j].indent <= rule.indent) break;
      if (blankRun && rule.content === rule.indent && ind <= rule.indent) break;
      blankRun = false;
      end = j + 1;
    }
    const after = flatten([rule.rest, ...lines.slice(i + 1, end)]);
    rules.push({ ...rule, section, start: i, end, after, text: flatten(lines.slice(i, end)) });
  }
  return { raw, lines, masked, rules };
}

// A name compared with its backticks and `*`/`_` emphasis markers dropped and its surrounding quotes trimmed, inner
// apostrophes kept. A deviation bullet's names and a rule's name both pass through it.
const normName = (s) => s.replace(/[`*_]/g, '').trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();

// The names a `## Seed deviations` bullet records, normalised: the text after `Seed deviation:` up to the first ` — `. The
// whole part is one name, and so is each item of it split on commas, parentheses, and semicolons.
function deviationNames(doc) {
  const names = new Set();
  let inside = false;
  doc.lines.forEach((line, i) => {
    if (headingLevel(doc.masked[i])) inside = /^##\s+Seed deviations\s*$/.test(line.trim());
    if (!inside) return;
    const m = /^\s*[-*+]\s+Seed deviation:\s*(.*)$/.exec(doc.masked[i]);
    if (!m) return;
    let text = m[1];
    for (let j = i + 1; j < doc.lines.length && doc.masked[j].trim() !== '' && indentOf(doc.masked[j]) > 0; j += 1) {
      text += ` ${doc.masked[j].trim()}`;
    }
    const cut = text.indexOf(' — ');
    const part = (cut === -1 ? text : text.slice(0, cut));
    for (const item of [part, ...part.split(/[,;()]/)]) if (normName(item)) names.add(normName(item));
  });
  return names;
}

// The lead of a contract's line claiming a moved rule name.
const CLAIM = '**Moved rule name:** ';

// The moved rule names the generic contracts claim: each such line of a shipped reference.
function contractNames() {
  const dir = path.join(__dirname, '..', 'references');
  const names = new Set();
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md'))) {
    const lines = fs.readFileSync(path.join(dir, file), 'utf8').split(/\r?\n/);
    for (const line of maskFencedLines(lines, file, 'read')) {
      if (line.startsWith(CLAIM)) names.add(line.slice(CLAIM.length).trim());
    }
  }
  return names;
}

// Each document rule under a claimed name the seed does not state itself, in document order. A seed rule that only cites
// its contract states nothing.
function findMoved(seed, doc) {
  const claimed = contractNames();
  const stated = new Set(seed.rules.filter((r) => !STUB_TEXT.test(r.after)).map((r) => r.name));
  const recorded = deviationNames(doc);
  return doc.rules
    .filter((r) => claimed.has(r.name) && !stated.has(r.name))
    .map((r) => ({ ...r, key: `${r.section} :: ${r.name}`, recorded: recorded.has(normName(r.name)) }));
}

function readDoc(file) {
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  if (!stat || !stat.isFile()) fail(`moved-rules: ${file} is not a readable file`);
  try {
    return parse(fs.readFileSync(file, 'utf8'), file);
  } catch (e) {
    if (e.isRefusal) fail(`moved-rules: ${e.message.split('\n')[0]}`);
    fail(`moved-rules: ${file} is not a readable file`);
  }
}

// `moved-rules <seed> <document>` prints `moved <key>` or `recorded <key>` per moved rule in document order, or `none`.
// `moved-rules <seed> <document> --apply <key>…` prints the document without each keyed moved rule's extent, every other
// byte unchanged, and refuses a recorded rule, a rule holding one, a key two rules carry, or a key that is no moved rule.
function verbMovedRules(cwd, args) {
  const [seedFile, docFile, flag, ...keys] = args;
  if (!seedFile || !docFile) fail('moved-rules needs <seed> <document>');
  if (flag !== undefined && flag !== '--apply') fail(`moved-rules: unknown argument ${flag}`);
  if (flag === '--apply' && keys.length === 0) fail('moved-rules: --apply needs at least one <key>');
  const seed = readDoc(path.resolve(cwd, seedFile));
  const doc = readDoc(path.resolve(cwd, docFile));
  const found = findMoved(seed, doc);
  if (flag === undefined) {
    console.log(found.length ? found.map((r) => `${r.recorded ? 'recorded' : 'moved'} ${r.key}`).join('\n') : 'none');
    return;
  }
  for (const key of keys) {
    const hits = found.filter((r) => r.key === key);
    if (hits.length === 0) fail(`moved-rules: "${key}" is no moved rule of ${docFile}`);
    if (hits.length > 1) fail(`moved-rules: "${key}" names two rules of ${docFile}, so it replaces neither`);
    const holdsRecorded = found.some((r) => r.recorded && r.start >= hits[0].start && r.end <= hits[0].end);
    if (holdsRecorded) fail(`moved-rules: "${key}" is or holds a rule a seed deviation has recorded, so it stays`);
  }
  const gone = new Set();
  for (const r of found.filter((f) => keys.includes(f.key))) {
    for (let i = r.start; i < r.end; i += 1) gone.add(i);
  }
  process.stdout.write(doc.raw.filter((_, i) => !gone.has(i)).join('\n'));
}

module.exports = { verbMovedRules };
