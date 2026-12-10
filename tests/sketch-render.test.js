'use strict';

// Suite for plugin/scripts/sketch-render.js, the design sketch renderer (ADR 0321, INV-0054, INV-0243). Every case runs
// the CLI through its real argv on a source directory of fragments under a `.superdev/design/src/` folder inside a
// temporary directory the suite made, and reads the page it wrote beside `src/`.

const { test, after } = require('node:test');
const assert = require('node:assert');
const cp = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const made = [];
after(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});

const CLI = path.join(__dirname, '..', 'plugin', 'scripts', 'sketch-render.js');

function tmpDir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sketch-render-'));
  made.push(d);
  return d;
}

function run(args, cwd) {
  return cp.spawnSync(process.execPath, [CLI, ...args], { cwd: cwd || tmpDir(), encoding: 'utf8' });
}

// Writes each `files` entry (relative path to text) under `.superdev/design/src/<name>/` in a fresh directory, and
// returns the source directory and the page path.
function design(files, name = 'feat-x') {
  const root = tmpDir();
  const src = path.join(root, '.superdev', 'design', 'src', name);
  fs.mkdirSync(src, { recursive: true });
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(src, rel)), { recursive: true });
    fs.writeFileSync(path.join(src, rel), text);
  }
  return { root, src, page: path.join(root, '.superdev', 'design', `${name}.html`) };
}

const HEADER = 'problem: Plans start blind.\nsolution: A living page.\nwin: One picture.\nwin: Cheap updates.\n';
const BEFORE = [
  'flowchart TB',
  '  A[Planner] -->|reads| B["scope.js (CLI)"]',
  '  B -->|writes| C[Ledger]',
  '  class B chg',
  '  class C del',
  '',
].join('\n');
const AFTER = [
  'flowchart TB',
  '  A[Planner] -->|reads| B["scope.js (CLI)"]',
  '  B -->|renders| D[Renderer]',
  '  B --> E[Plain]',
  '  class B chg',
  '  class D add',
  '',
].join('\n');
const CHANGED = 'kind: CLI\nname: scope.js (CLI)\nwhy: It renders now.\nnow: Reads only.\nafter: Reads and renders.\nshapes: Ledger, Page\n';
const DELETED = 'name: Ledger\nwhy: The page replaces it.\n';
const FULL = {
  header: HEADER,
  'before.mmd': BEFORE,
  'after.mmd': AFTER,
  'decisions/1': 'decision: Render in Node.\nwhy: Node is installed.\n',
  'decisions/2': 'decision: Render in Bun.\nwhy: Faster.\ninstead of: Node\nadr: 0321\nsupersedes: 1\n',
  'decisions/10': 'decision: Tenth.\nwhy: Sorts last.\n',
  'components/scope': CHANGED,
  'components/ledger': DELETED,
};

function svgs(page) {
  return page.match(/<svg[\s\S]*?<\/svg>/g) || [];
}

function render(files, args = [], name) {
  const d = design(files, name);
  const r = run([...args, d.src], d.root);
  return { ...d, r, page: fs.existsSync(d.page) ? fs.readFileSync(d.page, 'utf8') : null };
}

test('--help and -h print the usage on stdout, exit 0, and write nothing.', () => {
  for (const flag of ['--help', '-h']) {
    const d = design(FULL);
    const r = run([flag, d.src], d.root);
    assert.strictEqual(r.status, 0, r.stderr);
    assert.match(r.stdout, /usage: node sketch-render\.js/);
    assert.ok(!fs.existsSync(d.page), 'no page written');
  }
});

test('A mistaken call exits 2 with one stderr line that is no refusal, and writes no page.', () => {
  const d = design(FULL);
  const srcDir = path.dirname(d.src);
  const outside = path.join(d.root, 'feat-x');
  fs.mkdirSync(outside);
  const nested = path.join(d.src, 'deeper');
  fs.mkdirSync(nested);
  const file = path.join(srcDir, 'feat-x.html');
  fs.writeFileSync(file, '<p>x</p>');
  const badSlug = path.join(srcDir, 'bad.name');
  fs.mkdirSync(badSlug);
  const cases = {
    'no argument': [],
    'a missing source': [path.join(srcDir, 'gone')],
    'a file (the single-file form)': [file],
    'a directory outside .superdev/design/src/': [outside],
    'a directory nested deeper under src/': [nested],
    'a name SLUG_RE refuses': [badSlug],
    'a second path': [d.src, d.src],
    'an unknown flag': ['--nope', d.src],
  };
  for (const [name, args] of Object.entries(cases)) {
    const r = run(args, d.root);
    assert.strictEqual(r.status, 2, `${name}: exit 2 (${r.stderr})`);
    const lines = r.stderr.trimEnd().split('\n');
    assert.strictEqual(lines.length, 1, `${name}: one stderr line`);
    assert.match(lines[0], /^sketch-render: mistaken call: /, `${name}: told apart from a refusal`);
  }
  assert.ok(!fs.existsSync(d.page), 'no page written');
});

test('A full source renders one self-contained page: inline stylesheet, refresh tag, derived interactions, greyed superseded decision.', () => {
  const { r, page } = render(FULL);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.doesNotMatch(page, /<script/i);
  assert.doesNotMatch(page, /<link\b/i);
  assert.doesNotMatch(page, /(?:src|href)\s*=\s*["']?(?!#)[a-z]*:?\/\//i, 'no external reference');
  assert.doesNotMatch(page, /https?:\/\//i);
  assert.match(page, /<style>[\s\S]+<\/style>/, 'inline stylesheet');
  assert.match(page, /<meta http-equiv="refresh" content="5">/);
  assert.strictEqual(svgs(page).length, 2, 'both diagrams drawn inline');
  const card = (name) => new RegExp(`<article class="card component[^"]*"[^>]*>(?:(?!</article>)[\\s\\S])*?${name}[\\s\\S]*?</article>`).exec(page)[0];
  const changed = card('scope\\.js \\(CLI\\)');
  assert.match(changed, /status-changed/);
  assert.match(changed, /renders[\s\S]*Renderer/, 'a labeled after-diagram edge shows its verb and target');
  assert.match(changed, /<li><span class="to">Plain<\/span><\/li>/, 'an unlabeled edge shows the target alone');
  assert.doesNotMatch(changed, /Planner/, 'an incoming edge is no interaction');
  assert.match(changed, /<code>Ledger<\/code>/, 'shapes in monospace');
  assert.match(changed, /Reads only\./);
  assert.match(changed, /Reads and renders\./);
  assert.match(changed, />CLI</, 'kind shown');
  const deleted = card('Ledger');
  assert.match(deleted, /status-deleted/);
  assert.doesNotMatch(deleted, /<li/, 'a deleted card has no interactions');
  const one = /<article class="card decision superseded"[\s\S]*?<\/article>/.exec(page)[0];
  assert.match(one, /Render in Node\./);
  assert.match(one, /href="#decision-2"/, 'the superseded card points to its replacement');
});

test('A source with only an after diagram renders it at full width, and an absent decisions/ or components/ drops its section.', () => {
  const { r, page } = render({ 'after.mmd': AFTER });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(svgs(page).length, 1);
  assert.match(page, /class="diagrams one"/);
  assert.doesNotMatch(page, /id="decisions"|id="components"|id="before"/);
});

test('.DS_Store and header~ are ignored, decision 10 sorts after 2, and text holding <b>&amp; renders literally and once.', () => {
  const { r, page } = render({
    header: 'problem: a <b>&amp; b\nsolution: s\n',
    '.DS_Store': 'junk',
    'header~': 'problem: stale\n',
    '.header.swp': 'x',
    'after.mmd': AFTER,
    'decisions/10': 'decision: ten\nwhy: w\n',
    'decisions/2': 'decision: two\nwhy: w\n',
    'decisions/1': 'decision: one\nwhy: w\n',
  });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(page.includes('a &lt;b&gt;&amp;amp; b'), 'escaped exactly once');
  assert.ok(!page.includes('stale'));
  const order = [...page.matchAll(/id="decision-(\d+)"/g)].map((m) => m[1]);
  assert.deepStrictEqual(order, ['1', '2', '10']);
});

test('Node ids that name Object.prototype members render, and diagram labels show as text.', () => {
  const ids = ['constructor', 'toString', '__proto__'];
  const flow = `flowchart TB\n${ids.map((id, i) => `  ${id} --> ${ids[(i + 1) % ids.length]}`).join('\n')}\n  X["Map#lt;K,V#gt; &amp; <b>"]\n`;
  const { r, page } = render({ 'after.mmd': flow });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(page.includes('>Map&lt;K,V&gt; &amp;amp; &lt;b&gt;</text>'), 'Mermaid angle codes apply, no entity is decoded');
  const rects = (svgs(page)[0].match(/<rect/g) || []).length;
  assert.strictEqual(rects, 4);
});

test('Rendering the same source twice gives identical bytes, and a trailing-slash path is accepted.', () => {
  const d = design(FULL);
  assert.strictEqual(run([d.src + path.sep], d.root).status, 0);
  const first = fs.readFileSync(d.page);
  assert.strictEqual(run([d.src], d.root).status, 0);
  assert.ok(fs.readFileSync(d.page).equals(first));
});

test('A sequence after.mmd renders without cards.', () => {
  const { r, page } = render({ 'after.mmd': 'sequenceDiagram\n  participant A\n  A->>B: hi\n  B-->>A: ho\n' });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(svgs(page).length, 1);
});

test('The vendored dagre is the pinned @dagrejs/dagre 3.1.4 dist/dagre.min.js, with its own licence beside it.', () => {
  const vendor = path.join(__dirname, '..', 'plugin', 'vendor', 'dagre');
  const sha = require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(vendor, 'dagre.min.js'))).digest('hex');
  assert.strictEqual(sha, '413e0ebe0fe7bfe47140ad029d7ebf9296f6867d181e1d4a12db87b99feaaf61');
  assert.match(fs.readFileSync(path.join(vendor, 'LICENSE'), 'utf8'), /^Copyright \(c\) 2012-2014 Chris Pettitt\n[\s\S]*Permission is hereby granted, free of charge/);
});
