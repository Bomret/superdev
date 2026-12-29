'use strict';

// Suite for plugin/lib/adf-from-md.js and its verb, `scope.js adf from-md`: Markdown to an Atlassian Document Format
// (ADF) document. `assertValid` states the content rules of https://developer.atlassian.com/cloud/jira/platform/apis/document/
// that every output is held to.

const { test } = require('node:test');
const assert = require('node:assert');
const { call } = require('./scope-setup');
const { timePair } = require('./linear-time');
const { markdownToAdf } = require('../plugin/lib/adf-from-md.js');

const INLINE = ['text', 'hardBreak'];
const NESTED = ['paragraph', 'bulletList', 'orderedList', 'codeBlock'];
const CHILDREN = {
  doc: [...NESTED, 'heading', 'blockquote', 'rule', 'table'],
  paragraph: INLINE,
  heading: INLINE,
  codeBlock: ['text'],
  blockquote: NESTED,
  listItem: NESTED,
  bulletList: ['listItem'],
  orderedList: ['listItem'],
  table: ['tableRow'],
  tableRow: ['tableHeader', 'tableCell'],
  tableHeader: ['paragraph'],
  tableCell: ['paragraph'],
};

function assertValid(node, parent) {
  if (parent) assert.ok(CHILDREN[parent.type].includes(node.type), `${node.type} in ${parent.type}`);
  if (node.type === 'text') {
    assert.ok(node.text.length > 0, 'a text node is empty');
    const marks = (node.marks || []).map((m) => m.type);
    if (parent.type === 'codeBlock') assert.deepStrictEqual(marks, [], 'a mark in a codeBlock');
    if (marks.includes('code')) assert.ok(marks.every((m) => m === 'code' || m === 'link'), `code with ${marks}`);
  } else {
    assert.strictEqual(node.marks, undefined);
  }
  if (['bulletList', 'orderedList', 'listItem', 'blockquote', 'table', 'tableRow', 'tableHeader', 'tableCell'].includes(node.type)) {
    assert.ok(node.content?.length, `${node.type} holds nothing`);
  }
  for (const child of node.content || []) assertValid(child, node);
}

function convert(markdown) {
  const r = call(['adf', 'from-md'], markdown);
  assert.ok(r.ok, r.err);
  const doc = JSON.parse(r.out);
  assertValid(doc);
  return doc;
}

const t = (text, ...marks) => (marks.length ? { type: 'text', text, marks: marks.map((m) => (typeof m === 'string' ? { type: m } : m)) } : { type: 'text', text });
const p = (...content) => (content.length ? { type: 'paragraph', content: content.map((c) => (typeof c === 'string' ? t(c) : c)) } : { type: 'paragraph' });
const node = (type, ...content) => ({ type, content });
const li = (...content) => node('listItem', ...content);
const body = (markdown) => convert(markdown).content;
const link = (href) => ({ type: 'link', attrs: { href } });
const textOf = (n) => (n.type === 'text' ? n.text : n.type === 'hardBreak' ? '\n' : (n.content || []).map(textOf).join(''));

test('Headings, paragraphs, rules, quotes, and fenced code with its language become their nodes.', () => {
  assert.deepStrictEqual(convert('## A title ##\n\none\ntwo\n\n---\n\n> quoted\n\n```js\nlet a;\n\n  b();\n```'), {
    type: 'doc',
    version: 1,
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [t('A title')] },
      p('one two'),
      { type: 'rule' },
      node('blockquote', p('quoted')),
      { type: 'codeBlock', attrs: { language: 'js' }, content: [t('let a;\n\n  b();')] },
    ],
  });
});

test('Bold, italic, strikethrough, inline code, links, autolinks, escapes, and hard breaks become marks and nodes.', () => {
  const md = '**b** *i* _j_ ~~s~~ `c` [l **m**](https://x.test/a_b) <https://y.test> \\*no\\* a_b_c ***bi***  \nnext';
  assert.deepStrictEqual(body(md), [
    p(
      t('b', 'strong'), ' ', t('i', 'em'), ' ', t('j', 'em'), ' ', t('s', 'strike'), ' ', t('c', 'code'), ' ',
      t('l ', link('https://x.test/a_b')), t('m', link('https://x.test/a_b'), 'strong'), ' ',
      t('https://y.test', link('https://y.test')), ' *no* a_b_c ', t('bi', 'strong', 'em'), { type: 'hardBreak' }, 'next',
    ),
  ]);
});

test('Emphasis runs pair as CommonMark pairs them, by the multiple of 3 rule too.', () => {
  // Each expectation is CommonMark's reading of the line, for `*` and `_`.
  for (const [md, expected] of [
    ['**a*b**', [t('a*b', 'strong')]],
    ['*a**b*', [t('a**b', 'em')]],
    ['**x-*.js**', [t('x-*.js', 'strong')]],
    ['see **tests/scope-*.test.js** now', [t('see '), t('tests/scope-*.test.js', 'strong'), t(' now')]],
    ['foo***bar', [t('foo***bar')]],
    ['*foo**bar***', [t('foo', 'em'), t('bar', 'strong', 'em')]],
    ['foo***bar***baz', [t('foo'), t('bar', 'strong', 'em'), t('baz')]],
    ['*foo _bar* baz_', [t('foo _bar', 'em'), t(' baz_')]],
    ['__a_ b_', [t('a b', 'em')]],
    ['**foo*', [t('*'), t('foo', 'em')]],
    ['*foo**', [t('foo', 'em'), t('*')]],
    ['__foo_bar__', [t('foo_bar', 'strong')]],
    ['_a__b_', [t('a__b', 'em')]],
  ]) {
    assert.deepStrictEqual(body(md), [p(...expected)], md);
  }
});

test('Nested and mixed lists keep their nesting, their kind, and their start number.', () => {
  assert.deepStrictEqual(body('- a\n  - b\n    1. c\n- d\n\n3. e\n\n   more\n4. f\n- g'), [
    node('bulletList', li(p('a'), node('bulletList', li(p('b'), node('orderedList', li(p('c')))))), li(p('d'))),
    { type: 'orderedList', attrs: { order: 3 }, content: [li(p('e'), p('more')), li(p('f'))] },
    node('bulletList', li(p('g'))),
  ]);
});

test('A GFM table has a header row and body rows, and a row with more cells keeps their text.', () => {
  const head = (s) => node('tableHeader', p(s));
  const cell = (...c) => node('tableCell', p(...c));
  assert.deepStrictEqual(body('| a | b |\n|:--|--:|\n| `x\\|y` | 2 |\n| 3 | 4 | 5 |\n| 6 |'), [
    node('table',
      node('tableRow', head('a'), head('b')),
      node('tableRow', cell(t('x|y', 'code')), cell('2')),
      node('tableRow', cell('3'), cell('4 | 5')),
      node('tableRow', cell('6'), cell())),
  ]);
});

test('Empty table cells, empty list items, an empty fence, an empty quote, an empty heading, and bold inline code give a valid document.', () => {
  const content = body('| a | |\n|---|---|\n| | |\n\n-\n- x\n\n```\n```\n\n>\n\n#\n\n**`c`** and [`d`](https://x.test) *`e`*');
  assert.deepStrictEqual(content[2], { type: 'codeBlock' });
  assert.deepStrictEqual(content[5], p(t('c', 'code'), ' and ', t('d', link('https://x.test'), 'code'), ' ', t('e', 'code')));
});

test('A block a list item or a quote cannot hold degrades to one it can and keeps its text.', () => {
  const content = body('> # h\n> > deeper\n> ---\n> | a | b |\n> |---|---|\n> | c | d |\n\n- # i\n\n  > q');
  assert.deepStrictEqual(content, [
    node('blockquote', p('h'), p('deeper'), p('---'), p('a', ' | ', 'b'), p('c', ' | ', 'd')),
    node('bulletList', li(p('i'), p('q'))),
  ]);
});

test('Raw HTML, images, reference links, relative links, and unclosed emphasis stay literal text.', () => {
  for (const md of ['<b>x</b> <!-- y -->', '![a *b*](https://x.test/i_(1).png)', '[a][ref]', '[ref]: https://x.test', '[doc](docs/a_b.md)', '[x](javascript:alert(1))', '**open *and ~~more', 'a ` b', '![a](<x> "t")']) {
    const content = body(md);
    assert.strictEqual(content.map(textOf).join('\n'), md, md);
    assert.ok(content.every((b) => b.content.every((n) => !n.marks)), md);
  }
});

test('An unterminated fence keeps its text.', () => {
  assert.deepStrictEqual(body('a\n\n```sh\nrm x\n- [ ] y'), [p('a'), { type: 'codeBlock', attrs: { language: 'sh' }, content: [t('rm x\n- [ ] y')] }]);
});

test('Adjacent checklist and anchor lines become one literal paragraph each, inline code excepted.', () => {
  const anchors = ['**Scope:** feat/x', '**Blocked by feature:** PROJ-1', '**Deploy:** none', '**Deploy (Web):** prod', '**Repairs:** PROJ-2', '**Absorbs:** PROJ-3', '**Intent:** PROJ-4', '**Structural:** no — *why*', '**Gate:** base PROJ-5', '**Gate cleared:** base Web'];
  const md = ['intro', '- [ ] the `a` **b** [c](https://x.test) — 01', '- [x] d_e_ — scope — met: f', ...anchors, 'outro'].join('\n');
  assert.deepStrictEqual(body(md), [
    p('intro'),
    p('[ ] the ', t('a', 'code'), ' **b** [c](https://x.test) — 01'),
    p('[x] d_e_ — scope — met: f'),
    ...anchors.map((a) => p(a)),
    p('outro'),
  ]);
});

test('A checklist line ends the list before it, and an anchor label in a list item or a quote is no literal anchor line.', () => {
  assert.deepStrictEqual(body('- a\n- [ ] b\n- **Scope:** c\n> **Deploy:** d'), [
    node('bulletList', li(p('a'))),
    p('[ ] b'),
    node('bulletList', li(p(t('Scope:', 'strong'), ' c'))),
    node('blockquote', p(t('Deploy:', 'strong'), ' d')),
  ]);
});

test('Two paragraphs of a comment are two paragraphs.', () => {
  assert.deepStrictEqual(body('the finding\r\n\r\nfound on 2026-01-01\r\n'), [p('the finding'), p('found on 2026-01-01')]);
});

test('Empty input, another argument, and another subcommand are refused with nothing printed.', () => {
  for (const [argv, input] of [[['adf', 'from-md'], ''], [['adf', 'from-md'], ' \n\n'], [['adf', 'from-md', '--x'], 'a'], [['adf', 'md'], 'a'], [['adf'], 'a']]) {
    const r = call(argv, input);
    assert.strictEqual(r.ok, false, argv.join(' '));
    assert.strictEqual(r.out, '');
  }
});

test('Deep nesting past the cap stays readable text.', () => {
  for (const md of [`${'> '.repeat(40)}end`, `${'- '.repeat(40)}end`]) {
    assert.ok(JSON.stringify(convert(md)).includes('end'), md);
  }
});

test('Hostile input converts in linear time.', () => {
  const repeated = (unit) => (n) => unit.repeat(n);
  const cases = [
    repeated('**a '), repeated('a** '), repeated('*a_ '), repeated('~~a '), repeated('[a]('), repeated('[a](<'), repeated('[](a "'),
    repeated('!['), repeated('](x '), repeated('` a `` '), repeated('<http://'), repeated('- '), repeated('> '), repeated('| a '),
    repeated('a\n'), repeated('- a\n\n'), repeated('a|b\n'), repeated('- [ ] `a\n'), repeated('```a\n'),
    // Openers the multiple of 3 rule refuses, under closers that search past them again and again.
    (n) => `${'**a '.repeat(n)}${'b*c '.repeat(n)}`,
    // Literal images and links nested in one another, each closer ending a span that holds the ones before it.
    (n) => `${'!['.repeat(n * 4)}${'](a)'.repeat(n * 4)}`,
    (n) => `${'['.repeat(n * 4)}${'](a)'.repeat(n * 4)}`,
    (n) => `${'a'}${' '.repeat(n * 4)}x`,
    (n) => `# ${'#'.repeat(n * 2)} x`,
    (n) => `|${'a|'.repeat(64)}\n|${'-|'.repeat(64)}\n${'|x|\n'.repeat(n / 8)}`,
    (n) => Array.from({ length: Math.ceil(Math.sqrt(n)) }, (_, i) => `${' '.repeat(i)}- a`).join('\n'),
  ];
  cases.forEach((make, i) => {
    const small = make(2000);
    const big = make(8000);
    // Four times the input: a linear conversion reads near 4, a quadratic one near 16.
    const [a, b] = timePair(markdownToAdf, small, big, 10);
    assert.ok(b < a * 10, `case ${i}: ${a} ns, then ${b} ns`);
  });
});

test('The words of a fence info string after the language stand before the code block, and the code stays as written.', () => {
  const code = (language, value) => ({ type: 'codeBlock', attrs: { language }, content: [t(value)] });
  assert.deepStrictEqual(body('```js title="a" extra\nx\n```'), [p(t('title="a" extra', 'code')), code('js', 'x')]);
  assert.deepStrictEqual(body('~~~sh [ ] y\nz'), [p(t('[ ] y', 'code')), code('sh', 'z')]);
  assert.deepStrictEqual(body('- ```js  more\n  x\n  ```'), [node('bulletList', li(p(t('more', 'code')), code('js', 'x')))]);
  assert.deepStrictEqual(body('```js  \nx\n```'), [code('js', 'x')]);
});

test('Code keeps its tabs and leading spaces, in a list item and under an indented fence.', () => {
  const codeOf = (markdown) => {
    let found;
    const find = (n) => (n.type === 'codeBlock' ? (found = textOf(n)) : (n.content || []).forEach(find));
    find(convert(markdown));
    return found;
  };
  assert.strictEqual(codeOf('- ```make\n  all:\n  \trun\n  \t\n  ```'), 'all:\n\trun\n\t');
  assert.strictEqual(codeOf('  ```\n\tx\n  ```'), '\tx');
  assert.strictEqual(codeOf('- a\n\n  - ```\n   y\n    ```'), ' y');
  assert.strictEqual(codeOf('-\t```\n\t\tz\n\t```'), '\tz');
});

test('A backslash before a line end stays in a code span and in literal text, and a link with no text stays literal.', () => {
  assert.deepStrictEqual(body('`a \\\nb`'), [p(t('a \\ b', 'code'))]);
  assert.deepStrictEqual(body('![a\\\nb](u)'), [p('![a\\ b](u)')]);
  assert.strictEqual(textOf(body('[  \n](https://x.test)')[0]), '[\n](https://x.test)');
  assert.deepStrictEqual(body('a\\\nb  \nc \\\\\nd [e](https://x.test/\\\nf)'), [
    p('a', { type: 'hardBreak' }, 'b', { type: 'hardBreak' }, 'c \\ d [e](https://x.test/', { type: 'hardBreak' }, 'f)'),
  ]);
});
