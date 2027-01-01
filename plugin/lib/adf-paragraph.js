'use strict';

// adf-paragraph.js: the paragraphs of an Atlassian Document Format (ADF) document, their text, and the edit of a
// part of one paragraph (ADR 0355, INV-0277).

const { fail } = require('./refusal.js');
const { printable } = require('./printable.js');

// The document `raw` holds, read with `JSON.parse`'s `reviver` where one is given. Every other input is refused: no JSON, `null`, or a root that is no `doc` with content.
function parseAdf(raw, verb, reviver) {
  let doc;
  try {
    doc = JSON.parse(raw, reviver);
  } catch {
    fail(`${verb} refused: the input is no ADF document: it is no JSON`);
  }
  if (!doc || doc.type !== 'doc' || !Array.isArray(doc.content)) {
    fail(`${verb} refused: the input is no ADF document: its root is no "doc" node`);
  }
  return doc;
}

// Whether `raw` is an ADF document, for a verb that reads Markdown without `--adf`.
function isAdfDocument(raw) {
  try {
    return JSON.parse(raw)?.type === 'doc';
  } catch {
    return false;
  }
}

// The ADF document `raw` holds, or null where `raw` is Markdown, for a verb that reads either. Refuses, through `parseAdf`, a JSON
// object, an array, or `null` that is no ADF document, and a text that begins as a JSON object and does not parse: a store's error
// answer or a cut-off document.
function adfOrMarkdown(raw, verb) {
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return /^\s*\{\s*"/.test(raw) ? parseAdf(raw, verb) : null;
  }
  return typeof value === 'object' ? parseAdf(raw, verb) : null;
}

// Every paragraph below `nodes`, at any depth, in document order.
function paragraphsOf(nodes, found = []) {
  for (const node of nodes) {
    if (node?.type === 'paragraph') found.push(node);
    else if (Array.isArray(node?.content)) paragraphsOf(node.content, found);
  }
  return found;
}

// The nodes of the section under the first heading, at any depth, whose text `title` matches: its following siblings up
// to the next heading of the same or a higher level. Null where no heading matches.
function sectionNodes(nodes, title) {
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (node?.type === 'heading' && title.test(paragraphText(node))) {
      const level = node.attrs?.level;
      const end = nodes.findIndex((n, j) => j > i && n?.type === 'heading' && n.attrs?.level <= level);
      return nodes.slice(i + 1, end < 0 ? nodes.length : end);
    }
    const inner = Array.isArray(node?.content) ? sectionNodes(node.content, title) : null;
    if (inner) return inner;
  }
  return null;
}

// `text` with every URL that ends in `/browse/<key>` written as the issue key, so the two read as one. Punctuation that
// closes a sentence after the URL stays, and so do the `*` and `_` of Markdown emphasis.
const issueKeys = (text) => text.replace(/https?:\/\/[^\s<>"'()[\]`]+/g, (url) => url.replace(/^.*\/browse\/([A-Z][A-Z0-9_]*-\d+)([.,;:!*_]*)$/, '$1$2'));

const string = (value) => (typeof value === 'string' ? value : '');
const isCode = (node) => (node.marks || []).some((mark) => mark?.type === 'code');

// One inline node's text: a text node's string, in backticks where it is code, a card's URL or issue key, a `hardBreak`
// as a line end, and any other node's `text` attribute or nothing.
function inlineText(node) {
  if (node?.type === 'text') return isCode(node) ? `\`${string(node.text)}\`` : string(node.text);
  if (node?.type === 'inlineCard') return issueKeys(string(node.attrs?.url));
  if (node?.type === 'hardBreak') return '\n';
  return string(node?.attrs?.text);
}

const paragraphText = (paragraph) => (paragraph.content || []).map(inlineText).join('');

// The lines a paragraph holds, each with its offset in the paragraph's text.
function paragraphLines(paragraph) {
  let from = 0;
  return paragraphText(paragraph).split('\n').map((text) => {
    const line = { paragraph, from, text };
    from += text.length + 1;
    return line;
  });
}

// The text nodes of `text`: each span in backticks is a `code` node with that one mark, the rest is unmarked. No node
// is empty, and a backtick with no partner stays text.
function inlineNodes(text) {
  return text.split(/(`[^`]+`)/).flatMap((part, i) => {
    if (!part) return [];
    return [i % 2 ? { type: 'text', text: part.slice(1, -1), marks: [{ type: 'code' }] } : { type: 'text', text: part }];
  });
}

// Puts the string `insert` in place of the text range `from`..`to` of `paragraph`. A range inside one text node edits
// that node's string, so it keeps its marks, unless the string holds a code span. Every node outside the range stays as it is.
function replaceRange(paragraph, from, to, insert) {
  const out = [];
  const nodes = inlineNodes(insert);
  const plain = nodes.length === 1 && !isCode(nodes[0]);
  let at = 0;
  let placed = false;
  const place = () => {
    if (!placed) out.push(...nodes);
    placed = true;
  };
  for (const node of paragraph.content || []) {
    const start = at;
    const end = start + inlineText(node).length;
    at = end;
    if (plain && !placed && node.type === 'text' && !isCode(node) && start <= from && to <= end && from < to) {
      out.push({ ...node, text: node.text.slice(0, from - start) + insert + node.text.slice(to - start) });
      placed = true;
    } else if (end <= from) {
      out.push(node);
    } else if (start >= to) {
      place();
      out.push(node);
    } else if (start >= from && end <= to) {
      place();
      // A node with no text, an attachment for one, is no part of the replaced text.
      if (start === end) out.push(node);
    } else {
      if (node.type !== 'text' || isCode(node)) fail(`the edit would change a part of a ${isCode(node) ? 'code' : `"${printable(node.type)}"`} node, and nothing is written`);
      if (start < from) out.push({ ...node, text: node.text.slice(0, from - start) });
      place();
      if (end > to) out.push({ ...node, text: node.text.slice(to - start) });
    }
  }
  place();
  paragraph.content = out;
}

module.exports = { issueKeys, parseAdf, isAdfDocument, adfOrMarkdown, paragraphsOf, sectionNodes, paragraphText, paragraphLines, inlineNodes, replaceRange };
