'use strict';

// Suite for plugin/scripts/scope.js's `dod-line --adf`: the tick on a Jira description as an ADF document
// (references/plan-contract.md → Definition of Done ticks, INV-0277). The shared `call` comes from tests/scope-setup.js.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');
const { call, scopePath } = require('./scope-setup');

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

const card = (url) => ({ type: 'inlineCard', attrs: { url } });

test('A criterion holding inline code, a card, a link, or bold text is found by its text, and those nodes survive the tick.', () => {
  const linked = { type: 'text', text: 'the docs', marks: [{ type: 'link', attrs: { href: 'https://example.test/d' } }] };
  const cases = [
    ['`scope.js` runs', [text('[ ] '), text('scope.js', 'code'), text(' runs — 01')]],
    ['see https://example.test/x now', [text('[ ] see '), card('https://example.test/x'), text(' now — 01')]],
    ['read the docs', [text('[ ] read '), linked, text(' — 01')]],
    ['a bold claim', [text('[ ] a '), text('bold', 'strong'), text(' claim')]],
    ['ping @Ann today', [text('[ ] ping '), { type: 'mention', attrs: { id: 'a1', text: '@Ann' } }, text(' today')]],
  ];
  for (const [criterion, content] of cases) {
    const r = tick(dod(p(...structuredClone(content))), criterion);
    assert.ok(r.ok, `${criterion}: ${r.err}`);
    const [first, ...rest] = content;
    const want = [{ ...first, text: first.text.replace('[ ]', '[x]') }, ...rest, text(' — met: seen')];
    assert.deepStrictEqual(r.doc, dod(p(...want)), criterion);
  }
});

test('A criterion in a list item, a panel, and one of several lines of a paragraph is ticked.', () => {
  const list = (line) => node('bulletList', node('listItem', p(line)));
  const panel = (line) => ({ type: 'panel', attrs: { panelType: 'note' }, content: [p(line)] });
  const expand = (line) => ({ type: 'expand', attrs: { title: 't' }, content: [p(line)] });
  for (const wrap of [list, panel, expand]) {
    const r = tick(dod(wrap('[ ] the widget renders')), 'the widget renders');
    assert.ok(r.ok, r.err);
    assert.strictEqual(JSON.stringify(r.doc).includes('[x] the widget renders'), true, r.out);
  }
  const br = { type: 'hardBreak' };
  const r = tick(dod(p('[ ] first', br, '[ ] second — 01', br, '[ ] third')), 'second');
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(r.doc, dod(p('[ ] first', br, '[x] second — 01', ' — met: seen', br, '[ ] third')));
});

test('A checklist line in a code block, or outside the Definition of Done section, is never matched.', () => {
  const code = { type: 'codeBlock', content: [text('[ ] the widget renders')] };
  const document = doc(
    p('[ ] the widget renders'),
    { type: 'panel', attrs: { panelType: 'info' }, content: [heading(2, 'Definition of Done'), code, p('[ ] the gadget spins'), heading(3, 'Sub'), p('[ ] the lever moves')] },
    heading(2, 'Non-goals'),
    p('[ ] the widget renders'),
  );
  const r = tick(document, 'the widget renders');
  assert.ok(!r.ok && r.out === '' && /no checklist line matches/.test(r.err), r.err || r.out);
  const inside = tick(document, 'the lever moves');
  assert.ok(inside.ok && inside.out.includes('[x] the lever moves'), inside.err);
  const headless = tick(doc(code, p('[ ] the widget renders')), 'the widget renders');
  assert.ok(headless.ok, 'a body with no such heading matches anywhere: ' + headless.err);
  assert.deepStrictEqual(headless.doc.content[0], code);
});

test('A line that carries a note has it replaced and its box unticked, its card kept.', () => {
  const tag = card('https://acme.atlassian.net/browse/PROJ-12');
  const judged = dod(p('[x] a — ', tag, ' — met: old ', text('code', 'code'), ' text'));
  const r = tick(judged, 'a', { note: 'new', verdict: 'not-met' });
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(r.doc, dod(p('[ ] a — ', tag, ' — not met: new')));
});

test('With --component, only the line whose qualified tag names that component is ticked.', () => {
  const r = tick(dod(p('[ ] c — scope (API)'), p('[ ] c — scope (Web)')), 'c', { extra: ['--tag-file', writeFile('scope'), '--component', 'API'] });
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(r.doc, dod(p('[x] c — scope (API)', ' — met: seen'), p('[ ] c — scope (Web)')));
});

// Every text node of a document, in order.
const textNodes = (n, found = []) => {
  if (n.type === 'text') found.push(n);
  for (const child of n.content || []) textNodes(child, found);
  return found;
};

test('A note with inline code and a note with an odd number of backticks produce no empty text node and no invalid mark combination.', () => {
  const line = () => dod(p(text('[ ] the widget renders', 'strong')));
  const cases = [
    ['`a.js` shows `b`', ['a.js', 'b']],
    ['ran `npm test` and a stray ` mark', ['npm test']],
    ['`` empty', []],
    ['one ` only', []],
  ];
  for (const [note, want] of cases) {
    const r = tick(line(), 'the widget renders', { note });
    assert.ok(r.ok, `${note}: ${r.err}`);
    const nodes = textNodes(r.doc);
    for (const n of nodes) {
      assert.notStrictEqual(n.text, '', `${note}: no empty text node`);
      const marks = (n.marks || []).map((m) => m.type);
      assert.ok(!marks.includes('code') || marks.every((m) => m === 'code' || m === 'link'), `${note}: ${marks}`);
    }
    const joined = nodes.slice(2).map((n) => ((n.marks || []).some((m) => m.type === 'code') ? `\`${n.text}\`` : n.text)).join('');
    assert.strictEqual(joined, `[x] the widget renders — met: ${note}`.slice('[x] the widget renders'.length), note);
    const codes = nodes.filter((n) => (n.marks || []).some((m) => m.type === 'code')).map((n) => n.text);
    assert.deepStrictEqual(codes, want, note);
  }
});

test('A tag that Jira turned into a card is read as its issue key, and a criterion pairs whether it holds the key or the card\'s URL.', () => {
  const url = 'https://acme.atlassian.net/browse/PROJ-7';
  const tagged = dod(p('[ ] the widget renders — ', card('https://acme.atlassian.net/browse/PROJ-12')));
  const r = tick(tagged, 'the widget renders', { extra: ['--tag-file', writeFile('PROJ-12')] });
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(r.doc, dod(p('[ ] the widget renders — '.replace('[ ]', '[x]'), card('https://acme.atlassian.net/browse/PROJ-12'), ' — met: seen')));
  for (const [criterion, content] of [
    [`fixes PROJ-7 for good`, ['[ ] fixes ', card(url), ' for good']],
    [`fixes ${url} for good`, ['[ ] fixes PROJ-7 for good']],
    [`fixes ${url} for good`, ['[ ] fixes ', card(url), ' for good']],
  ]) {
    const hit = tick(dod(p(...content)), criterion);
    assert.ok(hit.ok, `${criterion}: ${hit.err}`);
  }
  const prefix = call(['dod-line', '--adf', '--checkout', checkout, '--prefix-file', writeFile(`fixes ${url}`), '--verdict', 'met', '--note-file', writeFile('n')],
    JSON.stringify(dod(p('[ ] fixes PROJ-7 for good'))));
  assert.ok(prefix.ok, prefix.err);
  // A URL that goes on past the key is no issue link.
  const query = tick(dod(p('[ ] see ', card(`${url}?focus=1`))), 'see PROJ-7');
  assert.ok(!query.ok, query.out);
});

test('dod compare pairs an anchor criterion holding a /browse URL with a dod.md criterion holding the key.', () => {
  const root = fs.mkdtempSync(path.join(fileDir, 'root-'));
  fs.writeFileSync(path.join(root, 'dod.md'), ['7', '8', '9'].map((n) => `- [x] fixes PROJ-${n} for good — scope — met: e\n`).join(''));
  const url = (n) => `https://acme.atlassian.net/browse/PROJ-${n}`;
  const r = call(
    ['dod', 'compare', '--root', root, '--component', 'API', '--slices-file', writeFile('#1 API\n')],
    `## Definition of Done\n\n${[url(7), `**${url(8)}**`, `_${url(9)}_`].map((u) => `- [ ] fixes ${u} for good — scope\n`).join('')}`,
  );
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(r.out.split('\n').map((line) => line.split('\t')[0]), ['differs', 'differs', 'differs'], r.out);
});

test('dod-line --adf without --checkout is refused, as are a --checkout that names no checkout, --checkout without --adf, and --adf beside --root.', () => {
  const stdin = JSON.stringify(dod(p('[ ] the widget renders')));
  const args = ['--match-file', writeFile('the widget renders'), '--verdict', 'met', '--note-file', writeFile('n')];
  for (const [argv, message] of [
    [['--adf'], /needs --checkout <path>/],
    [['--adf', '--checkout', ''], /--checkout needs a value/],
    [['--adf', '--checkout', fileDir], /is no git checkout/],
    [['--checkout', checkout], /--checkout goes with --adf/],
    [['--adf', '--checkout', checkout, '--root', fileDir], /--root and --adf/],
  ]) {
    const r = call(['dod-line', ...argv, ...args], stdin);
    assert.ok(!r.ok && r.out === '' && message.test(r.err), `${argv.join(' ')}: ${r.err || r.out}`);
  }
});

test('Run from a temporary directory, a note with a path of the checkout or the home directory is written with the placeholder.', () => {
  // Spelled through the temporary directory as the system names it, which may be a symlink.
  const repo = fs.mkdtempSync(path.join(fileDir, 'repo-'));
  execFileSync('git', ['init', '-q', repo]);
  const home = fs.mkdtempSync(path.join(fileDir, 'home-'));
  const elsewhere = fs.mkdtempSync(path.join(fileDir, 'call-'));
  for (const spelled of [repo, fs.realpathSync(repo)]) {
    const note = `${path.join(spelled, 'a.js')} and ${path.join(home, 'x.log')}`;
    const res = spawnDecided(process.execPath, [scopePath, 'dod-line', '--adf', '--checkout', repo, '--match-file', writeFile('w'), '--verdict', 'met', '--note-file', writeFile(note)], {
      cwd: elsewhere,
      env: { ...process.env, HOME: home, USERPROFILE: home },
      input: JSON.stringify(dod(p('[ ] w'))),
      encoding: 'utf8',
    }, 'scope.js dod-line --adf');
    assert.strictEqual(res.status, 0, res.stderr);
    const written = JSON.parse(res.stdout).content[1].content[1].text;
    assert.strictEqual(written, ` — met: ${path.join('[checkout]', 'a.js')} and ${path.join('[home]', 'x.log')}`);
    assert.strictEqual(res.stderr, 'dod-line: met: w\n');
  }
});

test('A --checkout that is a linked worktree outside the main checkout has its path written as [checkout], as has the checkout dod-line runs in without --adf.', () => {
  const main = fs.mkdtempSync(path.join(fileDir, 'main-'));
  const linked = path.join(fileDir, 'linked');
  execFileSync('git', ['init', '-q', main]);
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'c'], { cwd: main });
  execFileSync('git', ['worktree', 'add', '-q', '--detach', linked], { cwd: main });
  fs.mkdirSync(path.join(linked, 'sub'));
  const args = (note) => ['--match-file', writeFile('w'), '--verdict', 'met', '--note-file', writeFile(note)];
  const replaced = `saw ${path.join('[checkout]', 'a.js')}`;
  for (const given of [linked, path.join(linked, 'sub'), fs.realpathSync(linked)]) {
    const note = `saw ${path.join(given === path.join(linked, 'sub') ? linked : given, 'a.js')}`;
    const r = call(['dod-line', '--adf', '--checkout', given, ...args(note)], JSON.stringify(dod(p('[ ] w'))));
    assert.ok(r.ok, r.err);
    assert.strictEqual(JSON.parse(r.out).content[1].content[1].text, ` — met: ${replaced}`, given);
  }
  const markdown = call(['dod-line', ...args(`saw ${path.join(linked, 'a.js')}`)], '- [ ] w\n', linked);
  assert.ok(markdown.ok, markdown.err);
  assert.strictEqual(markdown.out, `- [x] w — met: ${replaced}\n`);
});

test('No JSON, null, a root other than doc, and a body of the other format are each refused with empty stdout.', () => {
  const args = ['--match-file', writeFile('w'), '--verdict', 'met', '--note-file', writeFile('n')];
  const adfArgs = ['dod-line', '--adf', '--checkout', checkout, ...args];
  for (const bad of ['', 'not json', 'null', '[]', '"doc"', '{"type":"paragraph","content":[]}', '{"type":"doc"}', '- [ ] w\n']) {
    const r = call(adfArgs, bad);
    assert.ok(!r.ok && r.out === '' && /dod-line refused: the input is no/.test(r.err), `${bad}: ${r.err || r.out}`);
  }
  const r = call(['dod-line', ...args], JSON.stringify(dod(p('[ ] w'))));
  assert.ok(!r.ok && r.out === '' && /give --adf/.test(r.err), r.err || r.out);
  const unmatched = call(adfArgs, JSON.stringify(dod(p('[ ] other'))));
  assert.ok(!unmatched.ok && unmatched.out === '' && /nearest line: \[ \] other/.test(unmatched.err), unmatched.err);
});

test('--line is refused as an unknown argument.', () => {
  const r = call(['dod-line', '--line', '--match-file', writeFile('w'), '--verdict', 'met', '--note-file', writeFile('n')], '[ ] w');
  assert.ok(!r.ok && r.out === '' && /takes no argument "--line"/.test(r.err), r.err || r.out);
});
