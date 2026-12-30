'use strict';

// adf-nodes.js: builders of Atlassian Document Format (ADF) nodes, shared by the ADF suites. `text` takes its marks as
// type names or as mark objects, `p` turns a string child into a text node and holds no `content` where it has no
// child, and `dodDoc` is a document that opens with the `## Definition of Done` heading.

const text = (value, ...marks) => (marks.length
  ? { type: 'text', text: value, marks: marks.map((m) => (typeof m === 'string' ? { type: m } : m)) }
  : { type: 'text', text: value });
const p = (...content) => (content.length
  ? { type: 'paragraph', content: content.map((c) => (typeof c === 'string' ? text(c) : c)) }
  : { type: 'paragraph' });
const node = (type, ...content) => ({ type, content });
const heading = (level, value) => ({ type: 'heading', attrs: { level }, content: [text(value)] });
const doc = (...content) => ({ type: 'doc', version: 1, content });
const dodDoc = (...content) => doc(heading(2, 'Definition of Done'), ...content);
const card = (url) => ({ type: 'inlineCard', attrs: { url } });
const link = (href) => ({ type: 'link', attrs: { href } });
const br = { type: 'hardBreak' };

module.exports = { br, card, doc, dodDoc, heading, link, node, p, text };
