'use strict';

// Suite for plugin/scripts/scope.js's `dod-line --adf`: the tick on a Jira description as an ADF document
// (references/plan-contract.md → Definition of Done ticks, INV-0277). The shared `call` comes from tests/scope-setup.js.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { call } = require('./scope-setup');

const fileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dod-line-adf-'));
after(() => fs.rmSync(fileDir, { recursive: true, force: true }));
let fileCount = 0;
const writeFile = (text) => {
  const p = path.join(fileDir, `f-${fileCount++}.txt`);
  fs.writeFileSync(p, text, 'utf8');
  return p;
};

const checkout = path.join(__dirname, '..');
const text = (t, ...marks) => (marks.length ? { type: 'text', text: t, marks: marks.map((type) => ({ type })) } : { type: 'text', text: t });
const p = (...content) => ({ type: 'paragraph', content: content.map((c) => (typeof c === 'string' ? text(c) : c)) });
const node = (type, ...content) => ({ type, content });
const heading = (level, t) => ({ type: 'heading', attrs: { level }, content: [text(t)] });
const doc = (...content) => ({ type: 'doc', version: 1, content });
const dod = (...content) => doc(heading(2, 'Definition of Done'), ...content);

function tick(document, criterion, { note = 'seen', verdict = 'met', extra = [] } = {}) {
  const r = call(
    ['dod-line', '--adf', '--checkout', checkout, '--match-file', writeFile(criterion), '--verdict', verdict, '--note-file', writeFile(note), ...extra],
    JSON.stringify(document),
  );
  return { ...r, doc: r.ok ? JSON.parse(r.out) : null };
}

test('A tick on a description with a mention, a panel, a table, and an unknown node changes the box and the note alone; every other node is deep-equal.', () => {
  const others = () => [
    p({ type: 'mention', attrs: { id: 'a1', text: '@Ann' } }, ' please look'),
    { type: 'panel', attrs: { panelType: 'info' }, content: [p('careful')] },
    node('table', node('tableRow', node('tableCell', p('cell')))),
    { type: 'somethingNew', attrs: { x: 1 } },
  ];
  const r = tick(dod(...others(), p('[ ] the widget renders — 01'), p('[ ] the gadget spins — 02')), 'the widget renders');
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(r.doc, dod(...others(), p('[x] the widget renders — 01', ' — met: seen'), p('[ ] the gadget spins — 02')));
});
