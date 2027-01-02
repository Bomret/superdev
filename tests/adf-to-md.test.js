'use strict';

// Suite for plugin/lib/adf-to-md.js and its verb, `scope.js adf to-md`: an Atlassian Document Format (ADF) document to
// Markdown that readers take line by line, with `adf from-md` for the round trip of a Definition of Done.

const { test } = require('node:test');
const assert = require('node:assert');
const { call } = require('./scope-setup');
const { timePair } = require('./linear-time');
const { adfToMarkdown } = require('../plugin/lib/adf-to-md.js');
const { readCriterionLine, pairCriteria } = require('../plugin/lib/dod-compare.js');
const { parseDodLineReadings, DOD_LINE_RE } = require('../plugin/lib/dod-line.js');
const { maskFencedLines } = require('../plugin/lib/md-sections.js');
const { br, card, doc, link, node, p, text: t } = require('./adf-nodes');

const inline = (c) => (typeof c === 'string' ? t(c) : c);

function print(...content) {
  const r = call(['adf', 'to-md'], JSON.stringify(doc(...content)));
  assert.ok(r.ok, r.err);
  return r.out;
}
const lines = (...content) => print(...content).split('\n').filter(Boolean);
const convert = (markdown) => JSON.parse(call(['adf', 'from-md'], markdown).out);

test('A Definition of Done written with from-md and read with to-md pairs line by line with its source.', () => {
  const source = [
    '- [ ] `scope.js adf` converts **both** ways — 01',
    '- [ ] a text -- with a dash — and_more — PROJ-1, PROJ-2',
    '- [x] a judged line — scope — met: see `tests/`',
    '- [ ] untagged',
  ];
  const r = call(['adf', 'to-md'], JSON.stringify(convert(`## Definition of Done\n\n${source.join('\n')}\n`)));
  assert.ok(r.ok, r.err);
  assert.strictEqual(r.out, `## Definition of Done\n\n${source.join('\n')}\n`);
  const read = (l) => readCriterionLine(l, undefined);
  const dod = source.map(read);
  const anchor = r.out.split('\n').filter((l) => DOD_LINE_RE.test(l)).map(read);
  const { partner, ambiguous } = pairCriteria(dod, anchor, undefined);
  assert.deepStrictEqual(anchor.map((a) => partner.get(a)), dod);
  assert.strictEqual(ambiguous.size, 0);
});

test('A recommended tier line is one literal paragraph after from-md and comes back unchanged from to-md.', () => {
  const line = '**Recommended tier:** lite — *two* small slices, `a_b` among them';
  const source = ['## Definition of Done', '- [ ] a criterion — 01', line, 'prose'];
  const adf = convert(source.join('\n'));
  assert.deepStrictEqual(adf.content[2], p('**Recommended tier:** lite — *two* small slices, ', t('a_b', 'code'), ' among them'));
  assert.deepStrictEqual(lines(...adf.content), source);
});

test('A checklist paragraph prints one line with its dash, inline code in backticks and a card as the edit verbs read it.', () => {
  const out = lines(
    p('[ ] the ', t('a_b', 'code'), ' in ', card('https://x.atlassian.net/browse/PROJ-7'), ' is ', t('bold', 'strong'), ' — 01'),
    node('bulletList', node('listItem', p('[x] listed'))),
    node('blockquote', p('[ ] quoted')),
    p('intro', br, '[ ] after a break', br, '- [ ] dashed'),
  );
  assert.deepStrictEqual(out, ['- [ ] the `a_b` in PROJ-7 is bold — 01', '- [x] listed', '- [ ] quoted', 'intro', '- [ ] after a break', '- [ ] dashed']);
});

test('A table that holds a checklist line prints its cells one after another, so the line stands alone.', () => {
  const cell = (...c) => node('tableCell', p(...c));
  assert.deepStrictEqual(lines(node('table', node('tableRow', cell('[ ] in a cell'), cell('note')))), ['- [ ] in a cell', 'note']);
});

test('A mention, a panel, a hard break, media, and an unknown node are readable and stop nothing.', () => {
  const out = lines(
    p({ type: 'mention', attrs: { id: 'a', text: '@Ann' } }, ' look', br, 'now ', { type: 'status', attrs: { text: 'WIP' } }, { type: 'somethingInline' }),
    { type: 'panel', attrs: { panelType: 'info' }, content: [p('careful')] },
    node('mediaSingle', { type: 'media', attrs: { id: 'm' } }),
    { type: 'somethingNew', attrs: { x: 1 } },
    { type: 'holder', content: [p('inside')] },
    { type: 'expand', attrs: { title: 'More' }, content: [p('hidden')] },
    { type: '[x] evil' },
  );
  assert.deepStrictEqual(out, ['@Ann look', 'now WIP[node: somethingInline]', '[panel: info]', 'careful', '[node: media]', '[node: somethingNew]', 'inside', 'More', 'hidden', '[node: unknown]']);
});

test('An unknown inline node whose text holds a line end prints every line of it.', () => {
  const unknown = (text) => node('somethingInline', t(text));
  assert.deepStrictEqual(lines(p(unknown('a\nb\nc')), p('[ ] x ', unknown('d\n[ ] e'))), ['a', 'b', 'c', '- [ ] x', '\\[ ] e', '[above: d [ ] e]']);
});

test('A list item or a task that opens with a code block keeps the fence on a line of its own, as the line readers need it.', () => {
  const code = { type: 'codeBlock', content: [t('- [ ] y')] };
  const out = print(
    node('bulletList', node('listItem', code)),
    node('orderedList', node('listItem', code, p('after'))),
    { type: 'taskList', content: [{ type: 'blockTaskItem', attrs: { state: 'TODO' }, content: [code] }] },
  );
  assert.strictEqual(out, ['+', '  ```', '  - [ ] y', '  ```', '', '1.', '   ```', '   - [ ] y', '   ```', '', '   after', '', '- (task)', '  ```', '  - [ ] y', '  ```', ''].join('\n'));
  assert.deepStrictEqual(maskFencedLines(out.split('\n'), 'the output', 'read').filter((l) => DOD_LINE_RE.test(l)), []);
  assert.deepStrictEqual(convert(out).content[0], node('bulletList', node('listItem', code)));
});

test('A code block that list indentation would put past three columns prints unindented, so the line readers see its fence.', () => {
  // The inner line of three backticks would close a fence of three, once the indentation is gone.
  const code = { type: 'codeBlock', content: [t('- [ ] y\n   ```\n- [ ] z')] };
  const item = (...content) => node('listItem', ...content);
  const bullets = (...content) => node('bulletList', item(...content));
  const task = (...content) => ({ type: 'blockTaskItem', attrs: { state: 'TODO' }, content });
  const table = node('table', node('tableRow', node('tableCell', p('[ ] in a cell'), code)));
  const shapes = {
    'two bullet levels': bullets(p('a'), bullets(p('b'), code)),
    'two levels, the item opening with the code': bullets(p('a'), bullets(code)),
    'an item numbered 10': { type: 'orderedList', attrs: { order: 10 }, content: [item(p('a'), code)] },
    'a nested block task': node('taskList', task(p('a')), node('taskList', task(code))),
    'a task in a list item': bullets(p('a'), node('taskList', task(p('b'), code))),
    'a panel in two levels': bullets(p('a'), bullets({ type: 'panel', content: [code] })),
    'a table with a checklist line in two levels': bullets(p('a'), bullets(table)),
  };
  for (const [name, shape] of Object.entries(shapes)) {
    const out = print(shape);
    assert.ok(out.includes('\n````\n- [ ] y\n   ```\n- [ ] z\n````\n'), `${name}: ${out}`);
    const read = maskFencedLines(out.split('\n'), 'the output', 'read').filter((l) => DOD_LINE_RE.test(l));
    assert.deepStrictEqual(read, name.startsWith('a table') ? ['- [ ] in a cell'] : [], `${name}: ${out}`);
  }
  // A quote or a table row prefixes the code, so its indentation stays.
  const quoted = print(bullets(p('a'), bullets(node('blockquote', bullets(code)))));
  assert.ok(quoted.includes('>   - [ ] y\n'), quoted);
  assert.deepStrictEqual(quoted.split('\n').filter((l) => DOD_LINE_RE.test(l)), [], quoted);
});

test('A marker that stands alone reads as no rule and as no heading underline.', () => {
  const code = { type: 'codeBlock', content: [t('x')] };
  const item = (...content) => node('listItem', ...content);
  const bullets = (...items) => node('bulletList', ...items);
  // `from-md` gives an empty item the one child ADF requires of it.
  const empty = { type: 'paragraph' };
  for (const [shape, first] of [
    [bullets(item(bullets(item(bullets(item(code)))))), '- - +'],
    [bullets(item(bullets(item(bullets(item(empty)))))), '- - +'],
    [bullets(item(p('a')), item(code)), '- a'],
    [bullets(item(p('a')), item(empty)), '- a'],
  ]) {
    const out = print(shape);
    const printed = out.split('\n');
    assert.strictEqual(printed[0], first, out);
    assert.ok(!printed.some((l) => /^ *(?:- *)*-$|^ *(?:- *){3,}$/.test(l)), out);
    // Code three levels deep prints unindented, so it reads back outside the list.
    if (!out.includes('\n```')) assert.deepStrictEqual(convert(out).content, [shape], out);
  }
});

test('Two paragraphs of a comment read as two lines.', () => {
  assert.strictEqual(print(p('the finding'), p('found on 2026-01-01')), 'the finding\n\nfound on 2026-01-01\n');
});

const STRUCTURE = ['# h', '## ', '```sh', '~~~', '- a', '* a', '+ a', '1. a', '2) a', '> q', '| a |', '---', '***', '___', '===', '--|--', ':-: | -', '   # indented', '**Scope:** feat/x'];

test('A plain paragraph with the text of a heading, a fence, a list, or a table, and such a line after a line end, create no structure.', () => {
  for (const text of STRUCTURE) {
    for (const [content, expected] of [[[p(text)], 1], [[p('lead', br, text)], 2], [[p(`lead\n${text}`)], 2], [[p(`lead\r\n${text}`)], 2]]) {
      // A literal anchor line at the start of a paragraph is the one such text that stays.
      if (text === '**Scope:** feat/x' && expected === 1) continue;
      const out = print(...content);
      const read = convert(out).content;
      assert.ok(read.every((b) => b.type === 'paragraph'), `${JSON.stringify(text)} read as ${read.map((b) => b.type)}: ${out}`);
      assert.strictEqual(out.trimEnd().split('\n').length, expected, out);
      assert.ok(!/^(\*\*Scope:|#|```|~~~|[-+*] |\d+[.)] |>|\|)/m.test(out), out);
    }
  }
});

test('A checklist or anchor line after a line end that is no hard break, and an anchor label after a hard break, read as neither.', () => {
  // Every form of a checklist line the edit verbs read: with a dash or none, spaced or not, ticked or not.
  const forms = ['[ ] x', '[x]x', '- [ ] x', '-[ ] x', '-[X] x', '  -  [ ] x'];
  for (const content of [...forms.map((form) => p(`lead\n${form}`)), p('lead\n**Gate:** base PROJ-1'), p('lead', br, '**Deploy:** prod')]) {
    const out = print(content);
    assert.ok(!out.split('\n').some((l) => DOD_LINE_RE.test(l) || l.startsWith('**')), out);
  }
});

test('An anchor line at the start of a paragraph stays literal, in a list item too.', () => {
  assert.deepStrictEqual(lines(p('**Blocked by feature:** ', t('PROJ-1', 'code')), node('bulletList', node('listItem', p('**Deploy (Web):** none')))), [
    '**Blocked by feature:** `PROJ-1`',
    '**Deploy (Web):** none',
  ]);
});

test('An anchor label in bold marks, and a line whose value is a card or a link, do not read as a valid anchor line.', () => {
  for (const content of [
    p(t('Scope:', 'strong'), ' feat/x'),
    p('**Repairs:** ', card('https://x.atlassian.net/browse/PROJ-1')),
    p('**Repairs:** ', t('PROJ-1', link('https://x.test'))),
    p(' ', t('**Scope:** feat/x', 'strong')),
  ]) {
    const out = print(content);
    assert.ok(!/^\s*\*\*(Scope|Repairs):\*\*/m.test(out), out);
    assert.ok(/Scope|Repairs/.test(out), out);
  }
});

test('A task item prints as a list item named a task, never as a checklist line.', () => {
  const item = (state, ...content) => ({ type: 'taskItem', attrs: { localId: '1', state }, content: content.map(inline) });
  const out = lines(node('taskList', item('TODO', '[ ] looks like one', br, '[ ] and this', br, '-[ ] and that'), item('DONE', 'done'), node('taskList', item('TODO', 'nested'))), {
    type: 'blockTaskItem',
    content: [p('[ ] block task')],
  });
  assert.deepStrictEqual(out.slice(0, 5), ['- (task) \\[ ] looks like one', '  \\[ ] and this', '  \\-[ ] and that', '- (task done) done', '  - (task) nested']);
  assert.ok(!out.some((l) => DOD_LINE_RE.test(l)), out.join('\n'));
});

test('Headings, lists, tables, code, quotes, rules, and marks print as Markdown that converts back to the same document.', () => {
  const markdown = [
    '## H', '', 'a **b** *c* ~~d~~ `e` [f](https://x.test) ***g***', '', '- a', '  - b', '', '  c', '- d', '', '3. e', '4. f', '',
    '| h | i |', '| --- | --- |', '| `x\\|y` |  |', '', '> q', '>', '> r', '', '````js', '```', '````', '', '```', '```', '', '---', '',
  ].join('\n');
  const source = convert(markdown);
  const printed = call(['adf', 'to-md'], JSON.stringify(source)).out;
  assert.strictEqual(printed, markdown);
  assert.deepStrictEqual(convert(printed), source);
});

test('A heading keeps one line, and a code block cannot be closed from inside.', () => {
  assert.strictEqual(print({ type: 'heading', attrs: { level: 9 }, content: [t('a'), br, t('- [ ] b')] }), '###### a - [ ] b\n');
  assert.strictEqual(print({ type: 'codeBlock', content: [t('```\n# no heading')] }), '````\n```\n# no heading\n````\n');
});

test('A line end inside a link target, a card URL, or a title creates no line that reads as a checklist line.', () => {
  const evil = 'https://x.test/\r- [ ] evil';
  const out = print(p(t('here', link(evil))), p('see ', card(evil)), { type: 'expand', attrs: { title: 'a\r- [ ] b' }, content: [p('c')] });
  assert.ok(!out.split(/\r|\n/).some((l) => DOD_LINE_RE.test(l)), JSON.stringify(out));
});

test('A deeply nested task list prints a placeholder past the cap.', () => {
  let list = node('taskList', { type: 'taskItem', attrs: { state: 'TODO' }, content: [t('deepest')] });
  for (let i = 0; i < 100; i += 1) list = node('taskList', list);
  assert.ok(print(list).includes('[node: nested]'));
});

test('A checklist line reads the way the edit verbs read it.', () => {
  const [line] = lines(p('[ ] see ', t('the docs', link('https://x.test')), ' — 01 — met: ok'));
  assert.strictEqual(parseDodLineReadings(line)[0].criterion, 'see the docs');
});

test('Empty input and a document of another kind are refused with nothing printed.', () => {
  for (const input of ['', 'plain text', 'null', '{}', '{"type":"paragraph","content":[]}', '{"type":"doc"}', '[1]']) {
    const r = call(['adf', 'to-md'], input);
    assert.strictEqual(r.ok, false, input);
    assert.strictEqual(r.out, '');
  }
});

test('Hostile documents print in linear time.', () => {
  const many = (make) => (n) => JSON.stringify(doc(...Array.from({ length: n }, make)));
  const one = (make) => (n) => JSON.stringify(doc(p(...Array.from({ length: n }, (_, i) => make(i)))));
  const cases = [
    // A table cell's line is read for a gate marker: a bracket before a long run of marks.
    (n) => JSON.stringify(doc(node('table', node('tableRow', node('tableCell', p(`[${'*'.repeat(n * 4)}`)))))),
    many(() => p('- a')),
    one(() => br),
    one((i) => t('a ', i % 2 ? 'em' : 'strong')),
    one(() => t('`')),
    (n) => JSON.stringify(doc(p('`'.repeat(n * 4)))),
    (n) => JSON.stringify(doc(p(`|${'-|'.repeat(n)}x`), p(`${'='.repeat(n * 4)}x`), p(`${'- '.repeat(n)}x`), p(`${'https://a/browse/'.repeat(n)}x`))),
    (n) => JSON.stringify(doc(node('table', node('tableRow', ...Array.from({ length: n / 4 }, () => node('tableCell', p('a')))), ...Array.from({ length: n / 4 }, () => node('tableRow', node('tableCell', p('b'))))))),
    (n) => `{"type":"doc","content":[${'{"type":"blockquote","content":['.repeat(200)}${Array(n).fill(JSON.stringify(p('a'))).join()}${']}'.repeat(200)}]}`,
  ];
  cases.forEach((make, i) => {
    // Four times the input: a linear conversion reads near 4, a quadratic one near 16.
    const [a, b] = timePair(adfToMarkdown, make(1000), make(4000), 10);
    assert.ok(b < a * 10, `case ${i}: ${a} ns, then ${b} ns`);
  });
});

test('A panel\'s kind, a card\'s or a medium\'s address, a link\'s title, and a code language with a space are printed.', () => {
  const media = (attrs, marks) => ({ type: 'media', attrs, ...(marks ? { marks } : {}) });
  const out = lines(
    { type: 'panel', attrs: { panelType: 'custom', panelIconText: 'X' }, content: [p('careful')] },
    { type: 'blockCard', attrs: { url: 'https://x.test/card' } },
    { type: 'embedCard', attrs: { url: 'https://x.test/embed' } },
    node('mediaSingle', media({ type: 'external', url: 'https://x.test/i.png', alt: 'a diagram' }, [link('https://x.test/more')])),
    node('mediaGroup', media({ type: 'file', id: '1', alt: 'notes.pdf' })),
    p('see ', { type: 'mediaInline', attrs: { id: '2', alt: 'log.txt' } }),
    p(t('docs', link('https://x.test'))),
    p({ type: 'text', text: 'titled', marks: [{ type: 'link', attrs: { href: 'https://x.test', title: 'the "big"\none' } }] }),
    { type: 'codeBlock', attrs: { language: 'objective c' }, content: [t('x')] },
  );
  assert.deepStrictEqual(out, [
    '[panel: custom X]', 'careful', 'https://x.test/card', 'https://x.test/embed',
    '[node: media] a diagram https://x.test/i.png https://x.test/more', '[node: media] notes.pdf', 'see [node: mediaInline] log.txt',
    '[docs](https://x.test)', '[titled](https://x.test \'the "big" one\')', '```objective c', 'x', '```',
  ]);
});

test('A checklist line keeps the text the edit verbs read, and a line after it names what they do not: a link\'s address and a date.', () => {
  const content = ['[ ] ship ', t('the docs', link('https://x.test/d')), ' by ', { type: 'date', attrs: { timestamp: '1735689600000' } }, ' — 01'];
  assert.deepStrictEqual(lines(p(...content)), ['- [ ] ship the docs by  — 01', '[above: https://x.test/d, 2025-01-01]']);
});

test('A code language that a fence line cannot hold is named before the block.', () => {
  assert.deepStrictEqual(lines({ type: 'codeBlock', attrs: { language: 'a`b\nc' }, content: [t('x')] }), ['[language: a`b c]', '```', 'x', '```']);
});
