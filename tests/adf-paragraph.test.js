'use strict';

// Suite for plugin/lib/adf-paragraph.js: the text of an ADF paragraph and the edit of a part of it (INV-0277).

const { test } = require('node:test');
const assert = require('node:assert');
const { issueKeys, paragraphLines, replaceRange, sectionNodes } = require('../plugin/lib/adf-paragraph.js');

const text = (t, ...marks) => (marks.length ? { type: 'text', text: t, marks: marks.map((type) => ({ type })) } : { type: 'text', text: t });
const p = (...content) => ({ type: 'paragraph', content });

test('A paragraph reads as its lines: code in backticks, a card as its key or URL, other nodes as their text or nothing.', () => {
  const paragraph = p(
    text('a '), text('b', 'code'), { type: 'inlineCard', attrs: { url: 'https://x.test/browse/AB_1-23' } },
    { type: 'hardBreak' }, { type: 'emoji', attrs: { text: ':)' } }, { type: 'status', attrs: {} }, { type: 'inlineCard', attrs: { data: {} } },
    { type: 'inlineCard', attrs: { url: 'https://x.test/browse/AB-1/edit' } },
  );
  assert.deepStrictEqual(paragraphLines(paragraph).map((l) => [l.from, l.text]), [[0, 'a `b`AB_1-23'], [13, ':)https://x.test/browse/AB-1/edit']]);
  assert.deepStrictEqual(paragraphLines({ type: 'paragraph' }).map((l) => l.text), ['']);
});

test('A /browse/<key> URL reads as the key, with the punctuation that closes a sentence, and a URL that goes on stays.', () => {
  assert.strictEqual(issueKeys('(https://x.test/browse/AB-1), see http://x.test/jira/browse/CD-2. Not https://x.test/browse/AB-1?a=1'),
    '(AB-1), see CD-2. Not https://x.test/browse/AB-1?a=1');
});

test('A range inside one text node keeps its marks, and a range over several nodes keeps what lies outside it.', () => {
  const marked = p(text('[ ] done', 'strong'));
  replaceRange(marked, 1, 2, 'x');
  assert.deepStrictEqual(marked, p(text('[x] done', 'strong')));
  const several = p(text('ab'), { type: 'mention', attrs: { text: '@c' } }, text('de', 'em'));
  replaceRange(several, 1, 5, 'Z');
  assert.deepStrictEqual(several, p(text('a'), text('Z'), text('e', 'em')));
});

test('A node with no text inside a replaced range stays.', () => {
  const media = { type: 'mediaInline', attrs: { id: 'f' } };
  const paragraph = p(text('a old '), media, text(' note'));
  replaceRange(paragraph, 1, 11, ' new');
  assert.deepStrictEqual(paragraph, p(text('a'), text(' new'), media));
});

test('An edit that would cut a card, a mention, or a code node apart is refused.', () => {
  for (const node of [{ type: 'mention', attrs: { text: '@abc' } }, text('abc', 'code')]) {
    assert.throws(() => replaceRange(p(text('x '), structuredClone(node)), 0, 4, 'y'), (e) => e.isRefusal && /nothing is written/.test(e.message));
  }
});

test('A section ends at the next sibling heading of the same or a higher level.', () => {
  const heading = (level, t) => ({ type: 'heading', attrs: { level }, content: [text(t)] });
  const a = p(text('a'));
  const b = p(text('b'));
  const panel = { type: 'panel', content: [heading(2, 'Inner'), b] };
  const nodes = [heading(2, 'Goal'), heading(3, 'Definition of Done'), a, panel, heading(2, 'After'), p(text('c'))];
  assert.deepStrictEqual(sectionNodes(nodes, /^Definition/), [a, panel]);
  assert.strictEqual(sectionNodes(nodes, /^Nothing/), null);
});

test('A refused edit names the node type with no control character.', () => {
  assert.throws(() => replaceRange(p(text('x '), { type: '\u001b[31mmention\u0007', attrs: { text: '@c' } }), 0, 3, 'y'), (e) => e.isRefusal && e.message.includes('a "mention" node'));
});
