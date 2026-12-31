'use strict';

// The scanner for a citation of a document an install lacks (the `shipped-citations` check, INV-0286, ADR 0367). It
// reads every Markdown file at any depth of the shipped skills, agents, and references, `AGENTS.md` excepted. It reads
// each file whole, fenced text included, with a wrapped line joined to the next. A gap is a
// pointer to superdev's own glossary for a term, a number or file of superdev's own ADRs and invariants, or the
// known-issues path. Each gap names the file, the 1-based line the form starts on, and the matched text. A tree that is
// absent, or that holds no such file, is a `missing` gap.
//
// A parenthesis that names a design document beside `CONTEXT.md` lists documents and passes, unless a bold or italic
// term stands directly before it: it is then a pointer for that term.
//
// Any other mention of `CONTEXT.md` passes, because it means the consumer repository's own glossary. So does an id-format
// example in EXAMPLES, in its own document and inside its own surrounding text alone.
// simplicity: the pointer patterns name spellings of English, so a paraphrase passes ("look the term up in `CONTEXT.md`"),
// and so does an arrow to a plain term outside a parenthesis. Add a spelling to POINTERS when one turns up.

const fs = require('node:fs');
const path = require('node:path');

const { docPath, missingDoc } = require('../lib');
const { filesUnder } = require('./walkers');

const TREES = ['skills', 'agents', 'references'];

// `[document, the example with its surrounding text]`. Whitespace in the text matches any run of it.
const EXAMPLES = [
  ['references/domain-modeling.md', '### INV-0001 Class: architecture'],
  ['references/target-architecture.md', 'by its id alone, such as `INV-0042`'],
];

const NAME = '`?(?:[\\w.-]+/)*CONTEXT\\.md`?';
const TERM = '(\\*\\*|\\*|_)[^*_\\n]+\\1';
const ARROW = ' *(?:→|->) *';

const POINTERS = [
  // The owner of a term: `CONTEXT.md`'s **X**, `CONTEXT.md` → *X*, `CONTEXT.md` *X*.
  new RegExp(`${NAME}(?:['’]s)?(?:${ARROW}| +)["“]?${TERM}`, 'g'),
  new RegExp(`${TERM} +(?:in|of|from) +${NAME}`, 'g'),
  // The end of a term list. A comma after the name makes it a list of documents.
  new RegExp(`${TERM}: *${NAME}(?!\`? *,)`, 'g'),
  new RegExp(`\\b(?:(?:see|defined in) +${NAME}|as +${NAME} +(?:defines|has|states))`, 'gi'),
  new RegExp(`(?<=\\])\\(${NAME}(?:#[^()\\s]*)?\\)`, 'g'),
  /superdev['’]s (?:own )?(?:glossary|`?CONTEXT\.md`?)/gi,
];

const TERM_BEFORE = new RegExp(`${TERM} *$`);
const PARENTHESIS = /\((?:[^()\n]|\([^()\n]*\))*\)/g;
// The name as one whole item of a parenthesis, so a clause that only mentions the file passes.
const ITEM = new RegExp(`(?:^|[,;:&+]|\\band|\\bor) *(?:see +)?${NAME} *(?:$|[,;:&+→*_"“]|->|and\\b|or\\b)`, 'i');
// The name alone, directly after the consumer repository's glossary.
const ALONE = new RegExp(`^\\(${NAME}\\)$`);
const CONSUMER_GLOSSARY = /\b(?:repository|project)\b[^.()\n]{0,30}\bglossary *$/i;
const DESIGN_DOCUMENT = /README\.md|AGENTS\.md|docs\/(?:adr\/(?!\d)|invariants\.md|architecture\.md)/;

const CITATION = new RegExp([
  '(?:docs/)?\\badr/\\d{4}[\\w.-]*',
  '\\b0\\d{3}-[a-z0-9-]+\\.md\\b',
  '(?:docs/)?\\bknown-issues(?:\\.md)?\\b',
  '\\b(?:ADR|INV)s?(?: *(?:number|no\\.))?[ `*_#-]*\\d{3,4}(?!\\d)',
  '\\b(?:invariant|decision)s?(?: number)?[ `*_#-]*0\\d{3}(?!\\d)',
].join('|'), 'gi');

// The text with each line break inside a paragraph, and the indent or quote marker after it, replaced by as many
// spaces, so an offset into it is the same offset into the document. A blank line keeps its break.
const joinWraps = (text) =>
  text.replace(/\r?\n(?![ \t>]*(?:\r?\n|$))[ \t>]*/g, (wrap) => ' '.repeat(wrap.length));

function pointers(flat) {
  const hits = [];
  for (const m of flat.matchAll(PARENTHESIS)) {
    const inner = m[0].slice(1, -1);
    if (!ITEM.test(inner)) continue;
    if (DESIGN_DOCUMENT.test(inner) && !TERM_BEFORE.test(flat.slice(0, m.index))) continue;
    if (ALONE.test(m[0]) && CONSUMER_GLOSSARY.test(flat.slice(Math.max(0, m.index - 80), m.index))) continue;
    hits.push(m);
  }
  // A form two patterns match is one gap: the first pattern to reach it reports it.
  for (const pattern of POINTERS) {
    for (const m of flat.matchAll(pattern)) {
      const end = m.index + m[0].length;
      if (!hits.some((h) => m.index < h.index + h[0].length && h.index < end)) hits.push(m);
    }
  }
  return hits;
}

function exampleRanges(flat, rel, examples) {
  return examples
    .filter(([document]) => document === rel)
    .flatMap(([, place]) => {
      const words = place.split(' ').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      return [...flat.matchAll(new RegExp(words.join('\\s+'), 'g'))].map((m) => [m.index, m.index + m[0].length]);
    });
}

const slashed = (from, to) => path.relative(from, to).split(path.sep).join('/');

function scanShippedCitations(root) {
  const gaps = [];
  for (const tree of TREES) {
    const dir = docPath(root, tree);
    const files = filesUnder(dir).filter((file) => file.endsWith('.md') && path.basename(file) !== 'AGENTS.md').sort();
    if (files.length === 0) gaps.push(missingDoc(tree));
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      const flat = joinWraps(text);
      const examples = exampleRanges(flat, slashed(path.dirname(dir), file), EXAMPLES);
      const cited = [...flat.matchAll(CITATION)].filter((m) => !examples.some(([from, to]) => m.index >= from && m.index < to));
      for (const m of [...pointers(flat), ...cited].sort((a, b) => a.index - b.index)) {
        gaps.push({ source: slashed(root, file), line: text.slice(0, m.index).split('\n').length, text: m[0].replace(/\s+/g, ' ') });
      }
    }
  }
  return gaps;
}

module.exports = { scanShippedCitations };
