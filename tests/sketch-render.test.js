'use strict';

// Suite for plugin/scripts/sketch-render.js, the design sketch renderer (ADR 0324, INV-0054, INV-0248). Every case runs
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

// Renders `files` and asserts exit 1 with the line `sketch-render: refused: <fragment>[:<line>]: <reason>`.
function assertRefused(files, fragment, line, reason, what, args = []) {
  const { r, page } = render(files, args);
  assert.strictEqual(r.status, 1, `${what}: exit 1 (${r.stderr})`);
  const lines = r.stderr.trimEnd().split('\n');
  assert.strictEqual(lines.length, 1, `${what}: one stderr line`);
  const m = /^sketch-render: refused: ([^:]+?)(?::(\d+))?: (.+)$/.exec(lines[0]);
  assert.ok(m, `${what}: refusal shape (${lines[0]})`);
  assert.strictEqual(m[1], fragment, `${what}: fragment`);
  assert.strictEqual(m[2], line === undefined ? undefined : String(line), `${what}: line`);
  assert.match(m[3], reason, `${what}: reason`);
  return page;
}

const NOW_AFTER = 'now: n\nafter: a\n';
const withFiles = (extra) => ({ ...FULL, ...extra });

test('A fragment with an unknown, repeated, or missing field, or another line, is refused with its fragment and line.', () => {
  assertRefused(withFiles({ header: 'problem: p\nsolution: s\nspeed: fast\n' }), 'header', 3, /unknown field "speed"/, 'unknown header field');
  assertRefused(withFiles({ header: 'problem: p\nsolution: s\nproblem: q\n' }), 'header', 3, /repeated/, 'repeated single field');
  assertRefused(withFiles({ header: 'problem: p\n' }), 'header', undefined, /missing required field "solution"/, 'missing solution');
  assertRefused(withFiles({ header: 'problem: p\nsome words\nsolution: s\n' }), 'header', 2, /not a field line/, 'a stray line');
  assertRefused(withFiles({ 'decisions/3': 'decision: d\n' }), 'decisions/3', undefined, /missing required field "why"/, 'missing why');
  assertRefused(withFiles({ 'decisions/3': 'decision: d\nwhy: w\nwhy: x\n' }), 'decisions/3', 3, /repeated/, 'repeated why');
  assertRefused(withFiles({ 'components/scope': 'name: scope.js (CLI)\n' + NOW_AFTER }), 'components/scope', undefined, /missing required field "why"/, 'missing component why');
  assertRefused(withFiles({ 'components/scope': CHANGED + 'color: red\n' }), 'components/scope', 7, /unknown field "color"/, 'unknown component field');
});

test('A dangling, self, or cyclic supersedes is refused; a cycle names its lowest-numbered decision.', () => {
  assertRefused(withFiles({ 'decisions/3': 'decision: d\nwhy: w\nsupersedes: 99\n' }), 'decisions/3', 3, /does not exist/, 'dangling');
  assertRefused(withFiles({ 'decisions/3': 'decision: d\nwhy: w\nsupersedes: 3\n' }), 'decisions/3', 3, /itself/, 'self');
  assertRefused(withFiles({ 'decisions/3': 'decision: d\nwhy: w\nsupersedes: x\n' }), 'decisions/3', 3, /no decision number/, 'not a number');
  assertRefused(withFiles({
    'decisions/1': 'decision: a\nwhy: w\nsupersedes: 3\n',
    'decisions/2': 'decision: b\nwhy: w\n',
    'decisions/3': 'decision: c\nwhy: w\nsupersedes: 4\n',
    'decisions/4': 'decision: d\nwhy: w\nsupersedes: 1\n',
  }), 'decisions/1', undefined, /cycle/, 'a cycle');
  assertRefused(withFiles({ 'decisions/x': 'decision: d\nwhy: w\n' }), 'decisions/x', undefined, /no decision fragment name/, 'a non-numeric decision name');
  assertRefused(withFiles({ 'decisions/02': 'decision: d\nwhy: w\n' }), 'decisions/2', undefined, /repeats the decision number 2/, 'a repeated number');
});

test('A card naming no node, two nodes, or an unmarked neighbour, and now: on a non-changed card, is refused.', () => {
  assertRefused(withFiles({ 'components/x': 'name: Ghost\nwhy: w\n' }), 'components/x', 1, /labels no node/, 'unmatched');
  assertRefused(withFiles({ 'after.mmd': AFTER + '  F[Renderer]\n', 'components/r': 'name: Renderer\nwhy: w\n' }), 'components/r', 1, /labels 2 nodes in after\.mmd/, 'two nodes');
  assertRefused(withFiles({ 'components/p': 'name: Planner\nwhy: w\n' }), 'components/p', 1, /neither add nor chg/, 'unmarked neighbour');
  assertRefused(withFiles({ 'components/r': 'name: Renderer\nwhy: w\nnow: n\n' }), 'components/r', 3, /changed component/, 'now: on an added card');
  assertRefused(withFiles({ 'components/ledger': DELETED + NOW_AFTER }), 'components/ledger', 3, /changed component/, 'now: on a deleted card');
  assertRefused(withFiles({ 'components/scope': 'name: scope.js (CLI)\nwhy: w\nnow: n\n' }), 'components/scope', undefined, /missing required field "after"/, 'a changed card lacks after:');
});

test('A classDef naming a mark is refused, and the fragment names its line.', () => {
  for (const mark of ['add', 'chg', 'del', 'unverified']) {
    assertRefused(withFiles({ 'after.mmd': AFTER + `  classDef ${mark} fill:#fff,stroke:#000\n` }), 'after.mmd', 7, new RegExp(`classDef ${mark}`), `classDef ${mark}`);
  }
});

test('A stray file, an unknown subdirectory, or a misplaced entry is refused.', () => {
  assertRefused(withFiles({ 'notes.txt': 'x' }), 'notes.txt', undefined, /no fragment kind/, 'a stray file');
  assertRefused(withFiles({ 'extra/a': 'x' }), 'extra', undefined, /no fragment kind/, 'an unknown subdirectory');
  assertRefused(withFiles({ 'decisions/5/deep': 'x' }), 'decisions/5', undefined, /no regular file/, 'a directory in decisions/');
});

test('A named pipe where a fragment belongs is refused as no regular file.', (t) => {
  const d = design(FULL);
  fs.rmSync(path.join(d.src, 'header'));
  if (cp.spawnSync('mkfifo', [path.join(d.src, 'header')]).status !== 0) return t.skip('mkfifo is unavailable here');
  const r = run([d.src], d.root);
  assert.strictEqual(r.status, 1, r.stderr);
  assert.match(r.stderr, /^sketch-render: refused: header: is no regular file/);
});

test('A question entry that is a symlink or a plain file is refused.', () => {
  const d = design(FULL);
  fs.symlinkSync(d.src, path.join(d.src, 'question'));
  assert.match(run([d.src], d.root).stderr, /^sketch-render: refused: question: a symbolic link is no fragment/);
  fs.rmSync(path.join(d.src, 'question'));
  fs.writeFileSync(path.join(d.src, 'question'), 'x');
  assert.match(run([d.src], d.root).stderr, /^sketch-render: refused: question: is no directory/);
});

test('A card whose name labels a node only in an unmarked before.mmd is a deleted card.', () => {
  const { r, page } = render(withFiles({ 'before.mmd': BEFORE + '  G[Gone]\n', 'components/gone': 'name: Gone\nwhy: w\n' }));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(page, /status-deleted[\s\S]*<h3>Gone<\/h3>/);
});

test('A symlink in the source is refused, whatever it points to.', () => {
  const d = design(FULL);
  const target = path.join(d.root, 'elsewhere.txt');
  fs.writeFileSync(target, 'problem: p\nsolution: s\n');
  fs.rmSync(path.join(d.src, 'header'));
  fs.symlinkSync(target, path.join(d.src, 'header'));
  const r = run([d.src], d.root);
  assert.strictEqual(r.status, 1, r.stderr);
  assert.match(r.stderr, /^sketch-render: refused: header: a symbolic link is no fragment/);
  fs.rmSync(path.join(d.src, 'header'));
  fs.writeFileSync(path.join(d.src, 'header'), HEADER);
  fs.symlinkSync(d.src, path.join(d.src, 'decisions', 'loop'));
  assert.match(run([d.src], d.root).stderr, /refused: decisions\/loop: a symbolic link/);
});

test('A source directory reached through a symlinked path renders.', () => {
  const d = design(FULL);
  const link = path.join(path.dirname(d.src), 'alias');
  fs.symlinkSync(d.src, link);
  const r = run([link], d.root);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(path.dirname(path.dirname(d.src)), 'alias.html')));
});

test('Options and cards over a sequence diagram are refused naming the flowchart requirement.', () => {
  const seq = 'sequenceDiagram\n  A->>B: hi\n';
  assertRefused({ 'after.mmd': seq, 'components/a': 'name: A\nwhy: w\n' }, 'components/a', undefined, /need a flowchart.*after\.mmd is a sequenceDiagram/, 'sequence after');
  assertRefused({ 'before.mmd': seq, 'after.mmd': AFTER, 'components/a': 'name: A\nwhy: w\n' }, 'components/a', undefined, /need a flowchart.*before\.mmd is a sequenceDiagram; .*deleted card from the before flowchart/, 'sequence before');
});

test('A <script>, an event handler, an external reference, or a <meta http-equiv> in any fragment is refused with its fragment and line.', () => {
  assertRefused(withFiles({ header: 'problem: p\nsolution: <script>x</script>\n' }), 'header', 2, /<script>/, 'script in header');
  assertRefused(withFiles({ 'decisions/3': 'decision: d\nwhy: <b onclick="x()">\n' }), 'decisions/3', 2, /event-handler/, 'handler');
  assertRefused(withFiles({ 'components/ledger': DELETED + 'shapes: <a href="https://example.com">x</a>\n' }), 'components/ledger', 3, /href/, 'external href');
  assertRefused(withFiles({ 'after.mmd': AFTER + '  X["<meta http-equiv=refresh content=0>"]\n' }), 'after.mmd', 7, /http-equiv/, 'meta in a diagram');
});

test('A <style> element or a style= attribute in any fragment is refused with its fragment and line, and the word style in prose passes.', () => {
  assertRefused(withFiles({ header: 'problem: p\nsolution: <style>b{}</style>\n' }), 'header', 2, /stylesheet/, 'style element in a header');
  assertRefused(withFiles({ 'decisions/3': 'decision: d\nwhy: <b style="color:red">w</b>\n' }), 'decisions/3', 2, /inline style/, 'style attribute in a card');
  assertRefused(withFiles({ 'after.mmd': AFTER + '  X["<style>b{}</style>"]\n' }), 'after.mmd', 7, /stylesheet/, 'style element in a diagram');
  assertRefused(withFiles({ 'after.mmd': AFTER + '  X["<b style=x>"]\n' }), 'after.mmd', 7, /inline style/, 'style attribute in a diagram');
  assert.strictEqual(render(withFiles({ header: 'problem: The style guide drifts.\nsolution: Restyle it.\n' })).r.status, 0, 'prose passes');
});

test('A diagram refusal names the diagram fragment and the line, and a refused forming render leaves the last good page byte-identical.', () => {
  const d = design(FULL);
  assert.strictEqual(run([d.src], d.root).status, 0);
  const good = fs.readFileSync(d.page);
  fs.writeFileSync(path.join(d.src, 'after.mmd'), 'flowchart TB\n  A --> B\n  A{Bad}\n');
  const r = run([d.src], d.root);
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /^sketch-render: refused: after\.mmd:3: /);
  assert.ok(fs.readFileSync(d.page).equals(good), 'the previous page is untouched');
});

const UNVERIFIED = { 'after.mmd': AFTER + '  class E unverified\n' };

test('--final renders the same source without the refresh tag.', () => {
  const forming = render(FULL);
  const final = render(FULL, ['--final']);
  assert.strictEqual(final.r.status, 0, final.r.stderr);
  assert.doesNotMatch(final.page, /http-equiv|refresh/i);
  assert.strictEqual(final.page.replace(/\n/g, ''), forming.page.replace('<meta http-equiv="refresh" content="5">\n', '').replace(/\n/g, ''));
});

test('An unverified node renders marked while forming, and a --final render refuses it and leaves no page.', () => {
  const forming = render(withFiles(UNVERIFIED));
  assert.strictEqual(forming.r.status, 0, forming.r.stderr);
  assert.match(forming.page, /stroke-dasharray="6 3"/, 'the unverified mark is visible');
  const d = design(withFiles(UNVERIFIED));
  assert.strictEqual(run([d.src], d.root).status, 0);
  assert.ok(fs.existsSync(d.page));
  const r = run(['--final', d.src], d.root);
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /^sketch-render: refused: after\.mmd:7: the node "Plain" is still marked unverified/);
  assert.ok(!fs.existsSync(d.page), 'the refusal removes the page');
});

test('A carded added node marked unverified renders while forming and is refused under --final, in either order.', () => {
  const card = { 'components/r': 'name: Renderer\nwhy: w\n' };
  const before = AFTER.replace('  class D add\n', '');
  for (const lines of ['  class D add\n  class D unverified\n', '  class D unverified\n  class D add\n']) {
    const files = withFiles({ 'after.mmd': before + lines, ...card });
    const forming = render(files);
    assert.strictEqual(forming.r.status, 0, `${JSON.stringify(lines)}: ${forming.r.stderr}`);
    assert.match(forming.page, /status-added/, 'the card is added');
    assert.match(forming.page, /stroke-dasharray="6 3"/, 'the dash is drawn');
    const fin = render(files, ['--final']);
    assert.strictEqual(fin.r.status, 1);
    const unverifiedLine = before.split('\n').length - 1 + lines.split('\n').indexOf('  class D unverified') + 1;
    assert.match(fin.r.stderr, new RegExp(`^sketch-render: refused: after\\.mmd:${unverifiedLine}: the node "Renderer" is still marked unverified`));
  }
});

test('A second status class on one node is refused with its line.', () => {
  assertRefused(withFiles({ 'after.mmd': AFTER + '  class D chg\n' }), 'after.mmd', 7, /second class/, 'add then chg');
});

test('A repeated identical status class is refused as a repeated class line.', () => {
  assertRefused(withFiles({ 'after.mmd': AFTER + '  class D add\n' }), 'after.mmd', 7, /repeats its class add, first set on line 6/, 'add twice');
});

const QUESTION = {
  'question/question': 'question: Where does E go?\n',
  'question/a.mmd': 'flowchart TB\n  + F[Cache]\n  + B --> F\n  - B --> E\n  - E\n',
  'question/b.mmd': 'flowchart TB\n  + G[Queue]\n  + D -->|feeds| G\n',
};

test('A render passes over question/ while forming, and a --final render refuses it and leaves no page.', () => {
  const files = withFiles(QUESTION);
  assert.strictEqual(render(files).r.status, 0);
  const d = design(files);
  assert.strictEqual(run([d.src], d.root).status, 0);
  const r = run(['--final', d.src], d.root);
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /^sketch-render: refused: question\/a\.mmd: an open question/);
  assert.ok(!fs.existsSync(d.page));
  fs.rmSync(path.join(d.src, 'question'), { recursive: true });
  fs.mkdirSync(path.join(d.src, 'question'));
  assert.strictEqual(run(['--final', d.src], d.root).status, 0, 'an empty question/ passes');
  assert.ok(fs.existsSync(d.page));
});

test('A refused final render removes a page that an earlier render left.', () => {
  const d = design(FULL);
  assert.strictEqual(run([d.src], d.root).status, 0);
  fs.writeFileSync(path.join(d.src, 'header'), 'problem: p\n');
  assert.strictEqual(run(['--final', d.src], d.root).status, 1);
  assert.ok(!fs.existsSync(d.page));
});

test('The refresh tag carries no URL.', () => {
  const { page } = render(FULL);
  assert.match(page, /<meta http-equiv="refresh" content="5">/);
  assert.doesNotMatch(page, /http-equiv="refresh"[^>]*url/i);
});

test('The vendored dagre is the pinned @dagrejs/dagre 3.1.4 dist/dagre.min.js, with its own licence beside it.', () => {
  const vendor = path.join(__dirname, '..', 'plugin', 'vendor', 'dagre');
  const sha = require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(vendor, 'dagre.min.js'))).digest('hex');
  assert.strictEqual(sha, '413e0ebe0fe7bfe47140ad029d7ebf9296f6867d181e1d4a12db87b99feaaf61');
  assert.match(fs.readFileSync(path.join(vendor, 'LICENSE'), 'utf8'), /^Copyright \(c\) 2012-2014 Chris Pettitt\n[\s\S]*Permission is hereby granted, free of charge/);
});

function nodesAndEdges(svgText) {
  const texts = [...svgText.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]).sort();
  return { texts, paths: (svgText.match(/<path\b/g) || []).length }; // paths count the unlabeled edges too
}

test('A question with two options draws both as full after diagrams with marks, and the page holds no script.', () => {
  const { r, page } = render(withFiles(QUESTION));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.doesNotMatch(page, /<script/i);
  const all = svgs(page);
  assert.strictEqual(all.length, 4, 'before, after, and two options');
  assert.match(page, /Where does E go\?/);
  const [a, b] = all.slice(2);
  assert.ok(['Planner', 'Plain', 'Renderer', 'Cache'].every((l) => a.includes(l)), 'option a holds the whole after diagram plus its addition');
  assert.match(a, /#059669/, 'an addition is marked');
  assert.match(a, /#dc2626/, 'a removal is marked');
  assert.match(b, /Queue/);
  assert.doesNotMatch(b, /Cache/);
  assert.doesNotMatch(b, /#dc2626/, 'option b removes nothing');
});

test('settle applies the option, leaves what its overlay showed, removes question/, and the final render passes.', () => {
  const before = render(withFiles(QUESTION));
  const overlayB = nodesAndEdges(svgs(before.page)[3]);
  const d = design(withFiles(QUESTION));
  const r = run(['settle', d.src, 'b'], d.root);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout.trim(), d.page);
  assert.ok(!fs.existsSync(path.join(d.src, 'question')));
  const after = fs.readFileSync(path.join(d.src, 'after.mmd'), 'utf8');
  assert.match(after, /D -->\|"feeds"\| G/);
  const settled = fs.readFileSync(d.page, 'utf8');
  assert.deepStrictEqual(nodesAndEdges(svgs(settled)[1]), overlayB, 'the after diagram shows what the overlay showed');
  assert.strictEqual(run(['--final', d.src], d.root).status, 0);
  const d2 = design(withFiles(QUESTION));
  assert.strictEqual(run(['settle', d2.src, 'a'], d2.root).status, 0);
  const a = fs.readFileSync(path.join(d2.src, 'after.mmd'), 'utf8');
  assert.doesNotMatch(a, /\bE\b/);
  assert.match(a, /B --> F/);
});

test('A delta that removes an absent edge, adds a present node, or orphans edges is refused naming the line; so is one option.', () => {
  const q = (opt) => withFiles({ 'question/question': 'question: q\n', 'question/a.mmd': opt, 'question/b.mmd': 'flowchart TB\n  + G[Queue]\n' });
  const cases = [
    ['flowchart TB\n  - D --> A\n', 2, /removes the edge D --> A/],
    ['flowchart TB\n  + B[Again]\n', 2, /adds the node B/],
    ['flowchart TB\n  - E\n', 2, /removes the node E but not the edge B --> E/],
    ['flowchart TB\n  + B --> E\n', 2, /adds the edge B --> E/],
    ['flowchart TB\n  - Z\n', 2, /does not hold/],
  ];
  for (const [opt, line, re] of cases) {
    assertRefused(q(opt), 'question/a.mmd', line, re, opt);
  }
  assertRefused(withFiles({ 'question/question': 'question: q\n', 'question/a.mmd': 'flowchart TB\n  + G[Q]\n' }), 'question', undefined, /at least two options/, 'one option');
  const d = design(q('flowchart TB\n  - D --> A\n'));
  const r = run(['settle', d.src, 'a'], d.root);
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /^sketch-render: refused: question\/a\.mmd:2: /);
  assert.ok(fs.existsSync(path.join(d.src, 'question', 'a.mmd')), 'question/ is kept');
  assert.strictEqual(fs.readFileSync(path.join(d.src, 'after.mmd'), 'utf8'), AFTER, 'after.mmd is kept');
});

test('A node an option\'s own edge line adds is labeled by a later "+" node line, in either line order; a node after.mmd holds is still refused.', () => {
  const q = (opt) => withFiles({ 'question/question': 'question: q\n', 'question/a.mmd': opt, 'question/b.mmd': 'flowchart TB\n  + G[Queue]\n' });
  for (const opt of ['flowchart TB\n  + B --> X\n  + X[New]\n', 'flowchart TB\n  + X[New]\n  + B --> X\n']) {
    const { r, page } = render(q(opt));
    assert.strictEqual(r.status, 0, `${JSON.stringify(opt)}: ${r.stderr}`);
    assert.match(svgs(page)[2], /New/);
  }
  assertRefused(q('flowchart TB\n  + X[New]\n  + X[Again]\n'), 'question/a.mmd', 3, /adds the node X/, 'twice');
});

test('An added node takes one label per option: a second, different label is refused in every line order.', () => {
  const q = (opt) => withFiles({ 'question/question': 'question: q\n', 'question/a.mmd': opt, 'question/b.mmd': 'flowchart TB\n  + G[Queue]\n' });
  const twice = /labels the node X "(?:New|Other)", but this option already labels it "(?:Card|New)"/;
  assertRefused(q('flowchart TB\n  + B --> X[Card]\n  + X[New]\n'), 'question/a.mmd', 3, twice, 'edge label then node line');
  assertRefused(q('flowchart TB\n  + X[New]\n  + B --> X[Other]\n'), 'question/a.mmd', 3, twice, 'node line then edge label');
  assertRefused(q('flowchart TB\n  + B --> X[Card]\n  + D --> X[Other]\n'), 'question/a.mmd', 3, twice, 'two edge labels');
  for (const opt of ['flowchart TB\n  + B --> X[Card]\n  + D --> X\n', 'flowchart TB\n  + B --> X[Card]\n  + X[Card]\n', 'flowchart TB\n  + X[Card]\n  + B --> X\n']) {
    const { r, page } = render(q(opt));
    assert.strictEqual(r.status, 0, `${JSON.stringify(opt)}: ${r.stderr}`);
    assert.match(svgs(page)[2], /Card/);
  }
});

test('settle writes the class add on a node the option adds, and matching is by parsed element, not raw text.', () => {
  const q = (opt) => withFiles({ 'question/question': 'question: q\n', 'question/a.mmd': opt, 'question/b.mmd': 'flowchart TB\n  + G[Queue]\n' });
  const d = design(q('flowchart TB\n  + F[Cache]\n  + B --> F\n  - B-->E\n  - E\n'));
  const r = run(['settle', d.src, 'a'], d.root);
  assert.strictEqual(r.status, 0, r.stderr);
  const after = fs.readFileSync(path.join(d.src, 'after.mmd'), 'utf8');
  assert.match(after, /^ {2}class F add$/m);
  assert.doesNotMatch(after, /\bE\b/);
  assert.strictEqual(run(['--final', d.src], d.root).status, 0);
  const e = design(withFiles({ ...QUESTION, 'question/a.mmd': 'flowchart TB\n  + B --> X[Card]\n' }));
  assert.strictEqual(run(['settle', e.src, 'a'], e.root).status, 0);
  assert.match(fs.readFileSync(path.join(e.src, 'after.mmd'), 'utf8'), /^ {2}class X add$/m);
});

test('settle exits 2 on no question, a missing option, or a bad source directory.', () => {
  const d = design(FULL);
  const e = design(withFiles(QUESTION));
  for (const args of [['settle', d.src, 'a'], ['settle', e.src, 'z'], ['settle', e.src, 'ab'], ['settle', e.src], ['settle', path.join(e.root, 'nope'), 'a']]) {
    const r = run(args, d.root);
    assert.strictEqual(r.status, 2, `${args.join(' ')}: ${r.stderr}`);
    assert.match(r.stderr, /^sketch-render: mistaken call: /);
  }
  assert.ok(fs.existsSync(path.join(e.src, 'question')));
});

test('Options over a sequence after.mmd are refused naming the flowchart requirement.', () => {
  assertRefused({ header: HEADER, 'after.mmd': 'sequenceDiagram\n  A->>B: hi\n', ...QUESTION },'question/a.mmd', undefined, /need a flowchart.*after\.mmd is a sequenceDiagram/, 'sequence');
});

const SCREEN = '<div class="wf-screen">\n  <p class="wf-text">Sign in &amp; go</p>\n  <div class="wf-box"><span class="wf-input">Name</span><span class="wf-button">Go</span></div>\n  <ul class="wf-list"><li>One</li><li class="wf-image">Two</li></ul>\n</div>\n';

test('A mockup in the vocabulary renders inside a Screens section after the diagrams with the renderer\'s wireframe look.', () => {
  const { r, page } = render(withFiles({ 'mockups/login.html': SCREEN }));
  assert.strictEqual(r.status, 0, r.stderr);
  const screens = /<section id="screens">[\s\S]*?<\/section>/.exec(page);
  assert.ok(screens, 'a Screens section');
  assert.match(screens[0], /<h2>Screens<\/h2>/);
  assert.match(screens[0], /<div class="wf-screen">/);
  assert.match(screens[0], /Sign in &amp; go/);
  assert.ok(page.indexOf('id="diagrams"') < page.indexOf('id="screens"'), 'after Before/after');
  assert.match(page, /\.wf-screen\s*\{/, 'the stylesheet styles the wireframe classes');
  assert.doesNotMatch(screens[0], /style=/);
});

test('A mockup holding a style, a foreign class, an id, another element, an unknown entity, or bad nesting is refused with fragment and line.', () => {
  const m = (body) => withFiles({ 'mockups/login.html': body });
  const cases = [
    ['<div class="wf-box">\n<span style="color:red">x</span></div>\n', 2, /style/],
    ['<div class="wf-box">\n<p class="btn-primary">x</p></div>\n', 2, /btn-primary/],
    ['<div class="wf-box">\n<img>\n</div>\n', 2, /<img>/],
    ['<div class="wf-box">\n<a>x</a></div>', 2, /<a>/],
    ['<div>\n<form></form></div>', 2, /<form>/],
    ['<div>\n<input></div>', 2, /<input>/],
    ['<div>\n<iframe></iframe></div>', 2, /<iframe>/],
    ['<div>\n<svg></svg></div>', 2, /<svg>/],
    ['<div id="a"></div>', 1, /id/],
    ['<div>\n&copy;</div>', 2, /&copy;/],
    ['<div>\n&nbsp;</div>', 2, /&nbsp;/],
    ['<div>\n<span>x</div>', 2, /<span>|closes/],
    ['<div>\n</p></div>', 2, /<\/p>/],
    ['<div></div>\n<div>', 2, /never closed|<div>/],
    ['<ul>\n<div>x</div></ul>', 2, /ul/],
    ['<p>\n<div>x</div></p>', 2, /<div>/],
    ['<div>\n<!-- c --></div>', 2, /comment/],
    ['<div class="wf-box" data-x="1"></div>', 1, /data-x/],
    ['<div>\n<div class=wf-box data-x=x></div></div>', 2, /vocabulary/],
    ['<div>\n<div/data-x="x"></div></div>', 2, /vocabulary/],
    ['<div>\n<IMG></div>', 2, /<img>/],
    ['<div>\n<DIV DATA-X="x"></DIV></div>', 2, /"data-x"/],
    ['<div>\n</div data-x="x">', 2, /carries more than its name/],
    ['<div>\n<div/></div>', 2, /<div\/> is not allowed/],
    ['<div>\n<div class></div></div>', 2, /"class" is not allowed/],
    ['<ul>\n\nstray<li>x</li></ul>', 3, /<ul> holds only <li>/],
    ['<p class="wf-text">\n<span><div>x</div></span></p>', 2, /<div> is not allowed inside a <p>;/],
    ['<p>\n<span><p>x</p></span></p>', 2, /<p> is not allowed inside a <p>;/],
    ['<p>\n<span><ul></ul></span></p>', 2, /<ul> is not allowed inside a <p>;/],
  ];
  for (const [body, line, re] of cases) assertRefused(m(body), 'mockups/login.html', line, re, body);
  assertRefused(withFiles({ 'mockups/login.txt': 'x' }), 'mockups/login.txt', undefined, /mockup/, 'name');
});

test('Settle lists the Screens in the order the next render does, by mockup file name.', () => {
  const files = withFiles({
    'mockups/a-b.html': '<div class="wf-screen"><p class="wf-text">Screen AB</p></div>\n',
    'mockups/a.html': '<div class="wf-screen"><p class="wf-text">Screen A</p></div>\n',
    'question/question': 'question: Which?\nscreen: a\n',
    'question/a.html': '<div class="wf-screen"><p class="wf-text">Screen A</p></div>\n',
    'question/b.html': '<div class="wf-screen"><p class="wf-text">Screen A2</p></div>\n',
  });
  const d = design(files);
  assert.strictEqual(run(['settle', d.src, 'a'], d.root).status, 0);
  const settled = fs.readFileSync(d.page, 'utf8');
  const again = run([d.src], d.root);
  assert.strictEqual(again.status, 0, again.stderr);
  assert.strictEqual(fs.readFileSync(d.page, 'utf8'), settled);
});

const SCREEN_Q = {
  'mockups/login.html': SCREEN,
  'question/question': 'question: Which login?\nscreen: login\n',
  'question/a.html': '<div class="wf-screen"><p class="wf-text">Option A text</p></div>\n',
  'question/b.html': '<div class="wf-screen"><span class="wf-button">Option B button</span></div>\n',
};

test('Two screen options render side by side, and settle replaces the mockup with the chosen one, creates it when absent, and removes question/.', () => {
  const { r, page } = render(withFiles(SCREEN_Q));
  assert.strictEqual(r.status, 0, r.stderr);
  const q = /<section id="question">[\s\S]*?<\/section>/.exec(page)[0];
  assert.match(q, /Which login\?/);
  assert.ok(q.indexOf('Option A text') !== -1 && q.indexOf('Option B button') > q.indexOf('Option A text'));
  assert.match(q, /class="screens options"/, 'laid out in one side-by-side grid');
  const d = design(withFiles(SCREEN_Q));
  const s = run(['settle', d.src, 'b'], d.root);
  assert.strictEqual(s.status, 0, s.stderr);
  assert.strictEqual(fs.readFileSync(path.join(d.src, 'mockups', 'login.html'), 'utf8'), SCREEN_Q['question/b.html']);
  assert.ok(!fs.existsSync(path.join(d.src, 'question')));
  assert.match(fs.readFileSync(d.page, 'utf8'), /Option B button/);
  assert.strictEqual(run(['--final', d.src], d.root).status, 0);
  const files = withFiles(SCREEN_Q);
  delete files['mockups/login.html'];
  const e = design(files);
  assert.strictEqual(run(['settle', e.src, 'a'], e.root).status, 0);
  assert.strictEqual(fs.readFileSync(path.join(e.src, 'mockups', 'login.html'), 'utf8'), SCREEN_Q['question/a.html']);
});

test('A screen question mixing .mmd and .html options, .html options with no screen, or a screen over .mmd options is refused; a bad option is refused and settle keeps the source.', () => {
  assertRefused(withFiles({ ...SCREEN_Q, 'question/c.mmd': 'flowchart TB\n  + G[Q]\n' }), 'question/c.mmd', undefined, /mixes/, 'mixed');
  assertRefused(withFiles({ ...SCREEN_Q, 'question/question': 'question: q\n' }), 'question/a.html', undefined, /screen/, 'no screen');
  assertRefused(withFiles({ ...QUESTION, 'question/question': 'question: q\nscreen: login\n' }), 'question/question', 2, /screen/, 'screen over mmd');
  assertRefused(withFiles({ ...SCREEN_Q, 'question/b.html': '<div>\n<img></div>' }), 'question/b.html', 2, /<img>/, 'bad option');
  const d = design(withFiles(SCREEN_Q));
  const before = fs.readFileSync(path.join(d.src, 'mockups', 'login.html'), 'utf8');
  fs.writeFileSync(path.join(d.src, 'question', 'a.html'), '<div class="x"></div>');
  const r = run(['settle', d.src, 'b'], d.root);
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /^sketch-render: refused: question\/a\.html:1: /);
  assert.strictEqual(fs.readFileSync(path.join(d.src, 'mockups', 'login.html'), 'utf8'), before);
  assert.ok(fs.existsSync(path.join(d.src, 'question')));
});

test('a mistaken call prints no control or invisible character', () => {
  const r = cp.spawnSync(process.execPath, [CLI, '--x\u001b[31m\u009b\u200by'], { encoding: 'utf8' });
  assert.doesNotMatch(r.stderr, /[\u001b\u009b\u200b]/);
  assert.match(r.stderr, /--xy/);
});
