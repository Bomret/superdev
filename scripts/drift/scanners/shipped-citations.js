'use strict';

// The scanner for a citation of a document an install lacks (the `shipped-citations` check, INV-0286, ADR 0367). It
// reads each document in DOCUMENTS whole, fenced text included, with a wrapped line joined to the next. A gap is a
// pointer to superdev's own glossary for a term, a number or file of superdev's own ADRs and invariants, or the
// known-issues path. Each gap names the file, the 1-based line the form starts on, and the matched text. A listed document
// that is absent is a `missing` gap.
//
// Any other mention of `CONTEXT.md` passes, because it means the consumer repository's own glossary. So does an id-format
// example in EXAMPLES, in its own document and inside its own surrounding text alone.
// simplicity: the pointer patterns name spellings of English, so a paraphrase passes ("look the term up in `CONTEXT.md`"),
// and so does an arrow to a plain term outside a parenthesis. Add a spelling to POINTERS when one turns up.

const path = require('node:path');

const { docPath, readDoc, missingDoc } = require('../lib');

const DOCUMENTS = [
  'agents/doc-reader.md',
  'agents/doc-writer.md',
  'agents/document-step.md',
  'agents/final-reviewer.md',
  'agents/implementer.md',
  'agents/intent-challenger.md',
  'agents/review-step.md',
  'agents/ship-step.md',
  'agents/simplicity-reviewer.md',
  'agents/slice-readiness-reviewer.md',
  'agents/slice-reviewer.md',
  'agents/submit-pr-step.md',
  'agents/test-auditor.md',
  'agents/test-gap-auditor.md',
  'agents/test-reviewer.md',
  'agents/verify-ship-step.md',
  'agents/wrap-up-step.md',
  'references/assignee.md',
  'references/plan-authoring.md',
  'references/plan-chain.md',
  'references/plan-contract.md',
  'references/plan-extend.md',
  'references/plan-repair.md',
  'references/plan-revise.md',
  'references/store-records.md',
  'skills/abandon/SKILL.md',
  'skills/afk/SKILL.md',
  'skills/brainstorm/SKILL.md',
  'skills/conduct/SKILL.md',
  'skills/document/SKILL.md',
  'skills/implement/SKILL.md',
  'skills/plan/SKILL.md',
  'skills/publish-kb/SKILL.md',
  'skills/review/SKILL.md',
  'skills/review-tests/SKILL.md',
  'skills/setup/SKILL.md',
  'skills/ship/SKILL.md',
  'skills/status/SKILL.md',
  'skills/submit-pr/SKILL.md',
  'skills/sweep/SKILL.md',
  'skills/upgrade/SKILL.md',
  'skills/verify-ship/SKILL.md',
  'skills/wrap-up/SKILL.md',
];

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
    if (!ITEM.test(inner) || DESIGN_DOCUMENT.test(inner)) continue;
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

function scanShippedCitations(root, documents = DOCUMENTS) {
  const gaps = [];
  for (const rel of documents) {
    const text = readDoc(root, rel);
    if (text === null) {
      gaps.push(missingDoc(rel));
      continue;
    }
    const source = path.relative(root, docPath(root, rel)).split(path.sep).join('/');
    const flat = joinWraps(text);
    const examples = exampleRanges(flat, rel, EXAMPLES);
    const cited = [...flat.matchAll(CITATION)].filter((m) => !examples.some(([from, to]) => m.index >= from && m.index < to));
    for (const m of [...pointers(flat), ...cited].sort((a, b) => a.index - b.index)) {
      gaps.push({ source, line: text.slice(0, m.index).split('\n').length, text: m[0].replace(/\s+/g, ' ') });
    }
  }
  return gaps;
}

module.exports = { scanShippedCitations };
