'use strict';

// Suite for plugin/scripts/scope.js's `body-section`: one section of an issue body replaced, added, or compared, in a
// Markdown body and in an ADF document (plugin/lib/body-section.js, INV-0276, INV-0277). The shared `call` comes from
// tests/scope-setup.js.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
require('./fixture-git');
const { call } = require('./scope-setup');
const { br, card, doc, heading, node, p, text } = require('./adf-nodes');

const fileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'body-section-'));
after(() => fs.rmSync(fileDir, { recursive: true, force: true }));
let fileCount = 0;
const writeFile = (content) => {
  const file = path.join(fileDir, `f-${fileCount++}.txt`);
  fs.writeFileSync(file, content, 'utf8');
  return file;
};

const checkout = path.join(__dirname, '..');
const edit = (body, newText, { name = '## Acceptance', extra = [] } = {}) =>
  call(['body-section', '--heading', name, '--text-file', writeFile(newText), '--checkout', checkout, ...extra], typeof body === 'string' ? body : JSON.stringify(body));
const edited = (...args) => {
  const r = edit(...args);
  assert.ok(r.ok, r.err);
  return typeof args[0] === 'string' ? r.out : JSON.parse(r.out);
};
const refused = (r, name, reason) => {
  assert.strictEqual(r.ok, false, `not refused: ${r.out}`);
  assert.match(r.err, reason);
  assert.ok(r.err.includes(name), `the refusal names "${name}": ${r.err}`);
  assert.ok(!r.err.includes('\n'), `the refusal is one line: ${r.err}`);
  assert.strictEqual(r.out, '');
};

test('A Markdown section is replaced, and every byte outside it stays, CRLF line ends and a missing final newline included.', () => {
  const body = (nl, section) => ['Lead **x**  ', '', '## Intent', 'why', '', '```', '## Acceptance', '```', '', '## Acceptance', '', ...section, '', '', '## Notes', '', 'end'].join(nl);
  for (const nl of ['\n', '\r\n']) {
    for (const end of ['', nl]) {
      assert.strictEqual(edited(body(nl, ['- [ ] old', '', '### Deep', 'gone']) + end, '- [ ] new\n- [ ] two\n'), body(nl, ['- [ ] new', '- [ ] two']) + end);
    }
  }
  assert.strictEqual(edited('## A\r\n\r\n## Acceptance\r\nold', 'new\ntwo\n'), '## A\r\n\r\n## Acceptance\r\nnew\r\ntwo', 'the last section keeps its missing final newline');
  assert.strictEqual(edited('## Acceptance\n## B\n', 'new'), '## Acceptance\n\nnew\n\n## B\n', 'an empty section takes the text');
  assert.strictEqual(edited('## Acceptance', 'new'), '## Acceptance\n\nnew', 'an empty last section takes the text');
});

test('An ADF section is replaced by the nodes adf from-md makes, and every node outside it stays.', () => {
  const outside = () => [
    p({ type: 'mention', attrs: { id: 'a1', text: '@Ann' } }, ' look'),
    { type: 'panel', attrs: { panelType: 'info' }, content: [heading(2, 'Acceptance'), p('careful')] },
    { type: 'mediaSingle', attrs: { layout: 'center' }, content: [{ type: 'media', attrs: { id: 'm', type: 'file', collection: '' } }] },
  ];
  const body = (...section) => doc(...outside(), heading(2, 'Acceptance'), ...section, heading(2, 'Notes'), ...outside());
  const r = edited(body(p('[ ] old'), heading(3, 'Deep'), p('gone')), '- [ ] new `x`\n\nand **bold**\n');
  assert.deepStrictEqual(r, body(p('[ ] new ', text('x', 'code')), p('and ', text('bold', 'strong'))));
});

test('A protected line inside a Markdown section survives in place, in the last section too.', () => {
  const after1 = ['**Gate:** base #5', '**Gate cleared:** base API', '**Depends on:** #3', '**Scope:** feat/x', '- Prototype: prototype/x/y on origin'];
  const body = (own, tail) => ['## Acceptance', '', '**Structural:** yes', '', ...own, '', ...after1, ...tail].join('\n');
  for (const tail of [[''], ['', '## Notes', '']]) {
    assert.strictEqual(edited(body(['old', '```', '**Gate:** shown', '```'], tail), 'new'), body(['new'], tail));
  }
  assert.strictEqual(edited('## Acceptance\n\nold\n**Depends on:** #3\nmore\n\n**Depends on:** #4', 'new'), '## Acceptance\n\nnew\n\n**Depends on:** #3\n\n**Depends on:** #4');
  assert.strictEqual(edited('## Acceptance\n\n**Depends on:** #3\n', 'new'), '## Acceptance\n\nnew\n\n**Depends on:** #3\n', 'with no own text the lines stand after the new text');
  assert.strictEqual(edited('## Acceptance\n\nold\n\n> **Gate:** odd\n', 'new'), '## Acceptance\n\nnew\n\n> **Gate:** odd\n', 'a malformed gate marker is kept for gate check to refuse');
});

test('A protected line inside an ADF section survives in place, in the last section too.', () => {
  const scope = p('**Blocked by feature:** ', card('https://x.test/browse/AB-1'));
  const gate = p(text('Gate:', 'strong'), ' base #5');
  const proto = p('Prototype: prototype/x/y on origin');
  const list = (...items) => node('bulletList', ...items.map((i) => node('listItem', i)));
  for (const tail of [[], [heading(2, 'Notes'), p('n')]]) {
    const r = edited(doc(heading(2, 'Acceptance'), p('**Structural:** yes'), p('old', br, '**Gate:** base #5'), scope, gate, list(p('own'), proto), node('codeBlock', text('**Gate:** shown')), ...tail), 'new');
    assert.deepStrictEqual(r, doc(heading(2, 'Acceptance'), p('**Structural:** yes'), p('new'), p('**Gate:** base #5'), scope, gate, list(proto), ...tail));
  }
});

test('A section edit leaves the recommended tier lines of a body as they were, in Markdown and through adf from-md and to-md.', () => {
  const tiers = ['**Recommended tier:** none — the check gave *no* result', '**Recommended tier (Web):** full — one slice changes the `login` flow'];
  const md = (own) => `## Acceptance\n\n${own}\n\n${tiers.join('\n\n')}\n`;
  assert.strictEqual(edited(md('- [ ] old'), '- [ ] new'), md('- [ ] new'));
  const adf = edited(JSON.parse(call(['adf', 'from-md'], md('- [ ] old')).out), '- [ ] new');
  assert.deepStrictEqual(call(['adf', 'to-md'], JSON.stringify(adf)).out.split('\n').filter(Boolean), md('- [ ] new').split('\n').filter(Boolean));
});

test('A missing heading, a repeated heading, and a body that cannot be read are refused with an empty stdout.', () => {
  refused(edit('## Other\n\nx\n', 'new'), '## Acceptance', /no section/);
  refused(edit(doc(heading(2, 'Other'), node('panel', heading(2, 'Acceptance'))), 'new'), '## Acceptance', /no section/);
  refused(edit('### Acceptance\n', 'new'), '## Acceptance', /no section/);
  refused(edit('## Acceptance\n\n## Acceptance ##\n', 'new'), '## Acceptance', /2 sections/);
  refused(edit(doc(heading(2, 'Acceptance'), heading(2, 'Acceptance')), 'new'), '## Acceptance', /2 sections/);
  refused(edit('## Acceptance\n\n```\nx\n', 'new'), '## Acceptance', /unterminated/);
  refused(edit('## Acceptance\n\nTitle\n---\n', 'new'), '## Acceptance', /setext/);
  refused(edit(' \n', 'new'), '## Acceptance', /empty/);
  refused(edit('{"type":"other"}', 'new'), '## Acceptance', /no ADF document/);
  refused(edit('## Acceptance\n', '\n \n'), '## Acceptance', /empty/);
  refused(edit('## Acceptance\n', 'new', { name: 'Acceptance' }), 'Acceptance', /heading line/);
});

test('--add-after adds a missing section once, after the named one, and refuses a second call.', () => {
  const opts = { name: '## Non-goals', extra: ['--add-after', '## Intent'] };
  const md = edited('## Intent\r\n\r\nwhy\r\n\r\n### Deep\r\nd\r\n\r\n## Acceptance\r\na', 'none\n', opts);
  assert.strictEqual(md, '## Intent\r\n\r\nwhy\r\n\r\n### Deep\r\nd\r\n\r\n## Non-goals\r\n\r\nnone\r\n\r\n## Acceptance\r\na');
  refused(edit(md, 'none', opts), '## Non-goals', /already/);
  assert.strictEqual(edited('## Intent\nwhy', 'none', opts), '## Intent\nwhy\n\n## Non-goals\n\nnone');
  assert.strictEqual(edited('## Intent\nwhy\n## B\n', 'none', opts), '## Intent\nwhy\n\n## Non-goals\n\nnone\n\n## B\n');
  const adf = edited(doc(heading(2, 'Intent'), p('why'), heading(2, 'Acceptance')), 'none', opts);
  assert.deepStrictEqual(adf, doc(heading(2, 'Intent'), p('why'), heading(2, 'Non-goals'), p('none'), heading(2, 'Acceptance')));
  refused(edit(adf, 'none', opts), '## Non-goals', /already/);
  refused(edit('## Acceptance\n', 'none', opts), '## Intent', /no section/);
});

test('--diff prints the lines that differ between the stored section and the new text, and no body.', () => {
  const extra = ['--diff'];
  const next = '- [ ] one\n- [ ] three\n';
  const want = '  - [ ] one\n- - [ ] two\n- a person\'s **note**\n+ - [ ] three\n';
  assert.strictEqual(edit('## Intent\nwhy\n\n## Acceptance\n\n- [ ] one\n- [ ] two\na person\'s **note**\n\n**Depends on:** #3\n', next, { extra }).out, want);
  assert.strictEqual(edit(doc(heading(2, 'Acceptance'), p('[ ] one'), p('[ ] two'), p("a person's ", text('note', 'strong')), p('**Depends on:** #3')), next, { extra }).out, want);
  assert.strictEqual(edit('## Acceptance\r\n\r\nsame\r\n', 'same', { extra }).out, '');
  assert.strictEqual(edit('## Intent\n', 'none', { name: '## Non-goals', extra: [...extra, '--add-after', '## Intent'] }).out, '+ none\n');
});

test('The checkout path and the home path of the new text come out as placeholders in both forms.', () => {
  const newText = `see ${path.join(checkout, 'a.md')} and ${path.join(os.homedir(), 'b.md')}`;
  for (const body of ['## Acceptance\n', doc(heading(2, 'Acceptance'))]) {
    const out = JSON.stringify(edited(body, newText));
    assert.match(out, /\[checkout\].*\[home\]/);
    assert.ok(!out.includes(os.homedir()), out);
  }
  const bare = call(['body-section', '--heading', '## A', '--text-file', writeFile('x')], '## A\n');
  refused(bare, '--checkout', /needs/);
});

test('New text that holds a protected line, a heading that ends the section, or an open fence is refused.', () => {
  for (const line of ['**Scope:** feat/x', '**Gate:** base #5', '- **Gate cleared:** base API', '**Depends on:** #3', 'Prototype: prototype/x/y on origin']) {
    for (const body of ['## Acceptance\n', doc(heading(2, 'Acceptance'))]) refused(edit(body, `new\n\n${line}\n`), '## Acceptance', /protected line/);
  }
  refused(edit('## Acceptance\n', 'new\n\n## Next\n'), '## Acceptance', /heading/);
  refused(edit('## Acceptance\n', 'Title\n===\n'), '## Acceptance', /setext/);
  refused(edit('## Acceptance\n', '```\nx\n'), '## Acceptance', /unterminated/);
  assert.match(edited('## Acceptance\n', '### Deep\n\n```\n**Gate:** shown\n```\n'), /shown/);
});
