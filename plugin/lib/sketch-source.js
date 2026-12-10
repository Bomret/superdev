'use strict';

// sketch-source.js: a design sketch's source directory read into fragments, or a refusal naming the fragment and,
// where one line holds the fault, the line (ADR 0321, INV-0243). The directory holds `header`, `before.mmd`,
// `after.mmd`, `decisions/<n>`, `components/<name>`, `mockups/<name>.html`, and `question/`. Every fragment passes the whole-source scan, and
// a card fragment is a list of `<field>: <text>` lines over its kind's closed set of fields. Diagram text is read as
// plain text with no entity decoding.

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { scanSource } = require('./sketch-scan.js');
const { checkWireframe } = require('./sketch-wireframe.js');

// Mermaid's own entity codes for angle brackets.
function mermaidText(s) {
  return s.replace(/#lt;/g, '<').replace(/#gt;/g, '>');
}

// The diagram's lines that are neither blank nor a `%%` comment.
function significant(lines) {
  return lines.filter((l) => l.text.trim() !== '' && !l.text.trim().startsWith('%%'));
}

// Each card kind's fields: `one` written at most once, `many` repeatable, and the ones a fragment must hold.
const KINDS = {
  header: { fields: { problem: 'one', solution: 'one', win: 'many' }, required: ['problem', 'solution'] },
  decision: {
    fields: { decision: 'one', why: 'one', 'instead of': 'one', adr: 'one', supersedes: 'one' },
    required: ['decision', 'why'],
  },
  component: {
    fields: { kind: 'one', name: 'one', why: 'one', now: 'one', after: 'one', shapes: 'one' },
    required: ['name', 'why'],
  },
  question: { fields: { question: 'one', screen: 'one' }, required: ['question'] },
};

// Dotfiles and editor backups are no part of the source.
function ignored(name) {
  return name.startsWith('.') || name.endsWith('~') || name.endsWith('.swp');
}

function entries(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => !ignored(e.name))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

// Refuses an entry that is a symlink, or is not the kind of entry the source holds there.
function expect(e, rel, wantDir) {
  if (e.isSymbolicLink()) fail('a symbolic link is no fragment', { fragment: rel });
  if (wantDir ? !e.isDirectory() : !e.isFile()) fail(wantDir ? 'is no directory' : 'is no regular file', { fragment: rel });
}

// Runs `fn`, and names the fragment on a refusal it raises, in place of the diagram ordinal the parsers carry.
function inFragment(rel, fn) {
  try {
    return fn();
  } catch (e) {
    if (e.isRefusal) {
      e.fragment = rel;
      delete e.block;
    }
    throw e;
  }
}

// A fragment's lines as `{ line, text }`, after the whole-source scan.
function readLines(file, rel) {
  const text = fs.readFileSync(file, 'utf8');
  inFragment(rel, () => scanSource(text));
  return text.split(/\r?\n/).map((t, i) => ({ line: i + 1, text: t }));
}

// A card fragment's fields: each single field `{ text, line }`, each repeatable field a list of them.
function parseFields(lines, rel, kind) {
  const { fields, required } = KINDS[kind];
  const out = {};
  for (const { line, text } of lines) {
    if (text.trim() === '') continue;
    const m = /^([a-z]+(?: [a-z]+)*):[ \t]*(.*?)\s*$/.exec(text);
    if (!m) fail('not a field line; a line reads "<field>: <text>"', { fragment: rel, line });
    const [, name, value] = m;
    if (!Object.hasOwn(fields, name)) fail(`unknown field "${name}" for a ${kind}`, { fragment: rel, line });
    if (value === '') fail(`field "${name}" has no text`, { fragment: rel, line });
    const entry = { text: value, line };
    if (fields[name] === 'many') (out[name] = out[name] || []).push(entry);
    else if (out[name]) fail(`field "${name}" is repeated; it is first written on line ${out[name].line}`, { fragment: rel, line });
    else out[name] = entry;
  }
  for (const r of required) if (!out[r]) fail(`missing required field "${r}"`, { fragment: rel });
  return out;
}

// The cards under `<dir>/`, each `{ id, rel, f }` with `id` its file name.
function readCards(root, dirName, kind, nameOk) {
  const cards = [];
  for (const e of entries(path.join(root, dirName))) {
    const rel = `${dirName}/${e.name}`;
    expect(e, rel, false);
    if (!nameOk.test(e.name)) fail(`is no ${kind} fragment name`, { fragment: rel });
    cards.push({ id: e.name, rel, f: parseFields(readLines(path.join(root, rel), rel), rel, kind) });
  }
  return cards;
}

// A mockup file's lines after the whole-source scan and the wireframe check, or its refusal.
function readWireframe(file, rel) {
  const text = fs.readFileSync(file, 'utf8');
  inFragment(rel, () => {
    scanSource(text);
    checkWireframe(text);
  });
  return { text, lines: text.split(/\r?\n/).map((t, i) => ({ line: i + 1, text: t })) };
}

// The mockups under `mockups/`, each `{ name, rel, text }`.
function readMockups(root) {
  return entries(path.join(root, 'mockups')).map((e) => {
    const rel = `mockups/${e.name}`;
    expect(e, rel, false);
    const m = /^([A-Za-z0-9_-]+)\.html$/.exec(e.name);
    if (!m) fail('is no mockup fragment name; a mockup is "<name>.html"', { fragment: rel });
    return { name: m[1], rel, text: readWireframe(path.join(root, rel), rel).text };
  });
}

// The open question held in `question/`: `{ fields, options }`, `fields` the `question` fragment's fields or null,
// each option `{ letter, kind, rel, lines }`. An option is one file `<letter>.mmd` (a flowchart delta) or
// `<letter>.html` (a wireframe, with `text`).
function readQuestion(root, held) {
  const q = { fields: null, options: [] };
  for (const e of held) {
    const rel = `question/${e.name}`;
    expect(e, rel, false);
    const file = path.join(root, rel);
    const letter = /^([a-z])\.(mmd|html)$/.exec(e.name);
    if (e.name === 'question') q.fields = parseFields(readLines(file, rel), rel, 'question');
    else if (letter && letter[2] === 'html') q.options.push({ letter: letter[1], kind: 'html', rel, ...readWireframe(file, rel) });
    else if (letter) q.options.push({ letter: letter[1], kind: 'mmd', rel, lines: readLines(file, rel) });
    else fail('is no question fragment name; a question holds "question" and one "<letter>.mmd" or "<letter>.html" per option', { fragment: rel });
  }
  return q;
}

// The source at `dir`: `{ header, before, after, decisions, components, mockups, question }`, a diagram `{ rel, lines }`,
// `header` the fields or null, decisions and components their cards, `question` the open question or null. A final
// read refuses a `question/` holding any entry.
function readSource(dir, { final }) {
  const src = { header: null, before: null, after: null, decisions: [], components: [], mockups: [], question: null };
  let found = false;
  for (const e of entries(dir)) {
    const rel = e.name;
    const file = path.join(dir, rel);
    found = true;
    if (rel === 'header') {
      expect(e, rel, false);
      src.header = parseFields(readLines(file, rel), rel, 'header');
    } else if (rel === 'before.mmd' || rel === 'after.mmd') {
      expect(e, rel, false);
      src[rel === 'before.mmd' ? 'before' : 'after'] = { rel, lines: readLines(file, rel) };
    } else if (rel === 'decisions') {
      expect(e, rel, true);
      src.decisions = readCards(dir, rel, 'decision', /^[0-9]+$/);
    } else if (rel === 'components') {
      expect(e, rel, true);
      src.components = readCards(dir, rel, 'component', /^.+$/);
    } else if (rel === 'mockups') {
      expect(e, rel, true);
      src.mockups = readMockups(dir);
    } else if (rel === 'question') {
      expect(e, rel, true);
      const held = entries(file);
      if (final && held.length > 0) fail('an open question is still held; settle it before the final render', { fragment: `question/${held[0].name}` });
      if (held.length > 0) src.question = readQuestion(dir, held);
    } else {
      fail('belongs to no fragment kind of a design sketch source', { fragment: rel });
    }
  }
  if (!found) fail('the source holds no fragment', { fragment: '.' });
  return src;
}

module.exports = { inFragment, mermaidText, readSource, significant };
