'use strict';

// adf-paragraph.js: the paragraphs of an Atlassian Document Format (ADF) document, their text, and the edit of a
// part of one paragraph (ADR 0355, INV-0277).

const { fail } = require('./refusal.js');

// The document `raw` holds. Every other input is refused: no JSON, `null`, or a root that is no `doc` with content.
function parseAdf(raw, verb) {
  let doc;
  try {
    doc = JSON.parse(raw);
  } catch {
    fail(`${verb} refused: the input is no JSON, and --adf reads an ADF document`);
  }
  if (!doc || doc.type !== 'doc' || !Array.isArray(doc.content)) {
    fail(`${verb} refused: the input is no ADF document: its root is no "doc" node`);
  }
  return doc;
}

// Every paragraph below `nodes`, at any depth, in document order.
function paragraphsOf(nodes, found = []) {
  for (const node of nodes) {
    if (node?.type === 'paragraph') found.push(node);
    else if (Array.isArray(node?.content)) paragraphsOf(node.content, found);
  }
  return found;
}

// One inline node's text.
function inlineText(node) {
  return typeof node?.text === 'string' ? node.text : '';
}

const paragraphText = (paragraph) => (paragraph.content || []).map(inlineText).join('');

// Puts the string `insert` in place of the text range `from`..`to` of `paragraph`. A range inside one text node edits
// that node's string, so it keeps its marks. Every node outside the range stays as it is.
function replaceRange(paragraph, from, to, insert) {
  const out = [];
  let at = 0;
  let placed = false;
  const place = () => {
    if (!placed) out.push({ type: 'text', text: insert });
    placed = true;
  };
  for (const node of paragraph.content || []) {
    const start = at;
    const end = start + inlineText(node).length;
    at = end;
    if (!placed && node.type === 'text' && start <= from && to <= end && from < to) {
      out.push({ ...node, text: node.text.slice(0, from - start) + insert + node.text.slice(to - start) });
      placed = true;
    } else if (end <= from) {
      out.push(node);
    } else if (start >= to) {
      place();
      out.push(node);
    } else if (start >= from && end <= to) {
      place();
    } else {
      if (node.type !== 'text') fail(`the edit would change a part of a "${node.type}" node, and nothing is written`);
      if (start < from) out.push({ ...node, text: node.text.slice(0, from - start) });
      place();
      if (end > to) out.push({ ...node, text: node.text.slice(to - start) });
    }
  }
  place();
  paragraph.content = out;
}

module.exports = { parseAdf, paragraphsOf, paragraphText, replaceRange };
