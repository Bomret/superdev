'use strict';

// Suite for plugin/scripts/sketch-render.js, the design sketch renderer (ADR 0319, INV-0054). Every case runs the CLI
// through its real argv on a source under a `.superdev/design/src/` folder inside a temporary directory the suite
// made, and reads the page it wrote beside `src/`. The whole-source refusal cases include sources a browser's
// tokenizer reads differently from a naive scan: comments, bogus comments, and raw-text elements holding a quote.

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

// Writes `html` as `.superdev/design/src/<slug>.html` in a fresh directory, and returns the source and page paths.
function design(html, slug = 'feat-x') {
  const root = tmpDir();
  const src = path.join(root, '.superdev', 'design', 'src', `${slug}.html`);
  fs.mkdirSync(path.dirname(src), { recursive: true });
  fs.writeFileSync(src, html);
  return { root, src, page: path.join(root, '.superdev', 'design', `${slug}.html`) };
}

test('--help and -h print the usage on stdout, exit 0, and write nothing.', () => {
  for (const flag of ['--help', '-h']) {
    const d = design('<p>x</p>');
    const r = run([flag, d.src], d.root);
    assert.strictEqual(r.status, 0, r.stderr);
    assert.match(r.stdout, /usage: node sketch-render\.js/);
    assert.ok(!fs.existsSync(d.page), 'no page written');
  }
});

test('A mistaken call exits 2 with one stderr line that is no refusal, and writes no page.', () => {
  const d = design('<p>x</p>');
  const nested = path.join(path.dirname(d.src), 'deeper', 'feat-x.html');
  fs.mkdirSync(path.dirname(nested), { recursive: true });
  fs.writeFileSync(nested, '<p>x</p>');
  const plain = path.join(d.root, 'feat-x.html');
  fs.writeFileSync(plain, '<p>x</p>');
  const txt = path.join(path.dirname(d.src), 'feat-x.txt');
  fs.writeFileSync(txt, '<p>x</p>');
  const cases = {
    'no argument': [],
    'a missing source': [path.join(path.dirname(d.src), 'gone.html')],
    'an unreadable source (a directory)': [fs.mkdirSync(path.join(path.dirname(d.src), 'dir.html'), { recursive: true })],
    'a source not ending in .html': [txt],
    'a source outside .superdev/design/src/': [plain],
    'a source nested deeper under src/': [nested],
    'a second argument': [d.src, d.src],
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

// A source page holding each given diagram text in its own `<pre class="mermaid">` block.
function source(...blocks) {
  return [
    '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>t</title>\n',
    '<style>\n  pre.mermaid { margin:0; display:flex; justify-content:center; }\n</style>\n</head>\n<body>\n',
    ...blocks.map((b) => `<figure>\n<pre class="mermaid">\n${b}\n</pre>\n</figure>\n`),
    '</body>\n</html>\n',
  ].join('');
}

const BEFORE = [
  'flowchart TB',
  '  A[Planner] -->|reads| B["scope.js (CLI)"]',
  '  B -->|writes| C[Ledger]',
  '  classDef del fill:#fef2f2,stroke:#dc2626,stroke-width:2px;',
  '  classDef chg fill:#fffbeb,stroke:#d97706,stroke-width:2px;',
  '  class B chg',
  '  class C del',
].join('\n');
const AFTER = [
  'flowchart TB',
  '  A[Planner] -->|reads| B["scope.js (CLI)"]',
  '  B -->|renders| D[Renderer]',
  '  classDef add fill:#ecfdf5,stroke:#059669,stroke-width:2px;',
  '  class D add',
].join('\n');

function svgs(page) {
  return page.match(/<svg[\s\S]*?<\/svg>/g) || [];
}

test('Two flowchart blocks give two <svg> elements, each with its labels, verbs, arrowheads, and classDef colours, and no id shared.', () => {
  const d = design(source(BEFORE, AFTER));
  const r = run([d.src], d.root);
  assert.strictEqual(r.status, 0, r.stderr);
  const page = fs.readFileSync(d.page, 'utf8');
  const [one, two] = svgs(page);
  assert.strictEqual(svgs(page).length, 2, 'one <svg> per block');
  for (const label of ['>Planner<', '>scope.js (CLI)<', '>Ledger<', '>reads<', '>writes<']) assert.ok(one.includes(label), `block 1 shows ${label}`);
  for (const label of ['>Planner<', '>Renderer<', '>renders<']) assert.ok(two.includes(label), `block 2 shows ${label}`);
  for (const svg of [one, two]) {
    assert.match(svg, /<marker /, 'an arrowhead marker');
    assert.match(svg, /marker-end="url\(#[^"]+\)"/, 'edges end in the arrowhead');
    assert.match(svg, /<text[^>]* textLength="[\d.]+" lengthAdjust="spacingAndGlyphs"/, 'text fitted to its computed width');
  }
  assert.match(one, /fill="#fffbeb" stroke="#d97706" stroke-width="2"/, 'block 1 draws the chg class');
  assert.match(one, /fill="#fef2f2" stroke="#dc2626" stroke-width="2"/, 'block 1 draws the del class');
  assert.match(two, /fill="#ecfdf5" stroke="#059669" stroke-width="2"/, 'block 2 draws the add class');
  const ids = [...page.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length >= 2, 'each svg carries an id');
  assert.strictEqual(new Set(ids).size, ids.length, 'no id is shared');
  assert.match(page, /<pre class="mermaid"><svg [^>]*viewBox="-?[\d.]+ -?[\d.]+ [\d.]+ [\d.]+"[^>]*width="100%"/, 'the svg replaces the block text, scaled by viewBox');
});

// The page's text with each `<svg>…</svg>` cut out, to compare with the source with each block's text cut out.
function outsideBlocks(html) {
  return html.replace(/(<pre class="mermaid">)[\s\S]*?(<\/pre>)/g, '$1$2');
}

// Asserts the INV-0054 shape of `html`: no script tag, no event-handler attribute, no `javascript:` value, and no
// remote src, href, url(, or @import.
function assertSelfContained(html, what) {
  assert.doesNotMatch(html, /<script/i, `${what}: no <script`);
  assert.doesNotMatch(html, /<[^>]*\son[a-z]+\s*=/i, `${what}: no on…= attribute in a tag`);
  assert.doesNotMatch(html, /=\s*["']?\s*javascript:/i, `${what}: no javascript: value`);
  assert.doesNotMatch(html, /\b(?:src|href)\s*=\s*["']?\s*(?:https?:|\/\/)/i, `${what}: no remote src or href`);
  assert.doesNotMatch(html, /url\(\s*["']?\s*(?:https?:|\/\/)/i, `${what}: no remote url(`);
  assert.doesNotMatch(html, /@import[^;]*(?:https?:|\/\/)/i, `${what}: no remote @import`);
}

test('The page is self-contained, and everything outside the blocks\' text equals the source byte for byte.', () => {
  const html = source(BEFORE, AFTER).replace('</body>', '<article><p>See https://example.com and //cdn for context.</p></article>\n</body>');
  const d = design(html);
  const r = run([d.src], d.root);
  assert.strictEqual(r.status, 0, r.stderr);
  const page = fs.readFileSync(d.page, 'utf8');
  assertSelfContained(page, 'the page');
  for (const s of svgs(page)) assertSelfContained(s, 'the svg');
  assert.strictEqual(outsideBlocks(page), outsideBlocks(html), 'outside the blocks, the page is the source');
  assert.ok(page.includes('<p>See https://example.com and //cdn for context.</p>'), 'card text mentioning an address renders as written');
});

test('A whole-source refusal exits 1 naming the line and no block, removes a page already there, and leaves the source unchanged.', () => {
  const cases = {
    'a script tag': '<script>alert(1)</script>',
    'a script tag in upper case': '<SCRIPT src="x.js"></SCRIPT>',
    'an event handler': '<div onclick="x()">card</div>',
    'an event handler in mixed case': '<img alt="" ONLOAD="x()">',
    'a javascript: href': '<a href="javascript:alert(1)">x</a>',
    'a javascript: value in single quotes': "<a href=' JavaScript:x'>x</a>",
    'a remote img src': '<img src="https://example.com/a.png">',
    'a protocol-relative link href': '<link rel="stylesheet" href="//cdn.example.com/a.css">',
    'a remote url( in a style attribute': '<div style="background:url(http://example.com/a.png)">x</div>',
    'a remote url( in the style block': '<style>\nbody { background: url( "https://example.com/a.png" ); }\n</style>',
    'a remote @import in the style block': '<style>\n@import "https://example.com/a.css";\n</style>',
    'a protocol-relative @import url(': '<style>\n@import url(//example.com/a.css);\n</style>',
    'a handler after a > inside a quoted value': '<div title="a>b" onclick="alert(1)">x</div>',
    'a handler after a quote in an attribute name': "<a b'c>x</a><div onclick=alert(1) d'>y</div>",
    'a handler with slashes for spaces': '<img/src=x/onerror=alert(1)>',
    'a handler after an empty comment': '<!--><div onclick="x()">y</div>-->',
    'a handler after a comment closed by --!>': '<!-- x --!><div onclick="x()">y</div>',
    'a handler after a comment closed by --!> that holds an open quote': '<!-- <a title=" --!><img src=x onerror=alert(1)><!-- " -->',
    'a handler after a comment that holds an open quote': '<!-- <a title=" --><img src=x onerror=alert(1)><!-- " -->',
    'a handler after a comment that holds a style tag': '<!-- <style> --><img src=x onerror=alert(1)><!-- </style> -->',
    'a handler after the empty comment <!--->': '<!---><img src=x onerror=alert(1)>',
    'a handler after a bogus <! comment that holds an open quote': '<! <a title=" ><img src=x onerror=alert(1)><! " >',
    'a handler after a bogus <? comment that holds an open quote': '<? <a title=" ><img src=x onerror=alert(1)><? " >',
    'a handler after a textarea that holds an open quote': '<textarea><a title="</textarea><img src=x onerror=alert(1)>"></textarea>',
    'a handler after a textarea closed in upper case': '<TEXTAREA><a title="</TEXTAREA ><img src=x onerror=alert(1)>"></TEXTAREA>',
    'a handler after a title that holds an open quote': '<title><a title="</title><img src=x onerror=alert(1)>"></title>',
    'a handler after an xmp that holds an open quote': '<xmp><a title="</xmp><img src=x onerror=alert(1)>"></xmp>',
    'a handler after a noscript that holds an open quote': '<noscript><a title="</noscript><img src=x onerror=alert(1)>"></noscript>',
    'a handler inside a title': '<select><title><img src=x onerror=alert(1)></title></select>',
    'a handler after a plaintext': '<plaintext><img src=x onerror=alert(1)>',
    'a CDATA section': '<svg><![CDATA[ a > b ]]></svg>',
    'a javascript: href spelled with a named reference': '<a href="java&Tab;script:alert(1)">x</a>',
    'a srcdoc': '<iframe srcdoc="&lt;b&gt;x&lt;/b&gt;"></iframe>',
    'a data: iframe src': '<iframe src="data:text/html;base64,PGI+eDwvYj4="></iframe>',
    'a data: img src': '<img src="data:image/png;base64,AAAA">',
    'a relative img src': '<img src="a.png">',
    'a srcset': '<img srcset="https://example.com/a.png 1x">',
    'an object data': '<object data="https://example.com/a.swf"></object>',
    'a video poster': '<video poster="https://example.com/a.png"></video>',
    'a form action': '<form action="https://example.com"></form>',
    'a formaction': '<button formaction="https://example.com">x</button>',
    'a meta refresh': '<meta http-equiv="refresh" content="0;url=https://example.com">',
    'a CSS image-set': '<div style="background:image-set(\'https://example.com/a.png\' 1x)">x</div>',
    'a CSS escape in a style attribute': '<div style="background:u\\72l(https://example.com/a.png)">x</div>',
    'a CSS url( spelled with a character reference': '<div style="background:&#117;rl(https://example.com/a.png)">x</div>',
    'a remote url( in an SVG paint attribute': '<svg><rect fill="url(https://example.com/p.svg#a)"/></svg>',
    'a remote url( after a > in a quoted style': '<div title="a>b" style="background:url(//example.com/a.png)">x</div>',
    'a diagram block with single quotes': "<pre class='mermaid'>flowchart TB</pre>",
    'a diagram block with an extra attribute': '<pre class="mermaid" id="a">flowchart TB</pre>',
    'a diagram block with an attribute first': '<pre id="a" class="mermaid">flowchart TB</pre>',
    'a diagram block with extra whitespace': '<pre  class="mermaid">flowchart TB</pre>',
    'a diagram block in upper case': '<PRE CLASS="mermaid">flowchart TB</PRE>',
    'a diagram block with a second class': '<pre class="mermaid wide">flowchart TB</pre>',
  };
  for (const [name, bad] of Object.entries(cases)) {
    const html = source(BEFORE).replace('</body>', `${bad}\n</body>`);
    const d = design(html);
    fs.writeFileSync(d.page, 'stale page');
    const r = run([d.src], d.root);
    const line = html.split('\n').findIndex((l) => l.includes(bad.split('\n')[bad.includes('\n') ? 1 : 0])) + 1;
    assert.strictEqual(r.status, 1, `${name}: exit 1 (${r.stderr})`);
    assert.match(r.stderr, new RegExp(`^sketch-render: refused: .*: line ${line}: `), `${name}: names line ${line}`);
    assert.doesNotMatch(r.stderr, /block \d/, `${name}: names no block`);
    assert.ok(!fs.existsSync(d.page), `${name}: the stale page is gone`);
    assert.strictEqual(fs.readFileSync(d.src, 'utf8'), html, `${name}: the source is unchanged`);
  }
});

// Renders `html`, with a stale page already at the output path, and asserts a refusal naming `block` and `line`.
function assertRefused(html, block, line, name) {
  const d = design(html);
  fs.writeFileSync(d.page, 'stale page');
  const r = run([d.src], d.root);
  assert.strictEqual(r.status, 1, `${name}: exit 1 (${r.stderr})`);
  assert.match(r.stderr, new RegExp(`^sketch-render: refused: .*: block ${block}, line ${line}: \\S`), `${name}: names block ${block}, line ${line} (${r.stderr})`);
  assert.strictEqual(r.stderr.trimEnd().split('\n').length, 1, `${name}: one stderr line`);
  assert.ok(!fs.existsSync(d.page), `${name}: the stale page is gone`);
  assert.strictEqual(fs.readFileSync(d.src, 'utf8'), html, `${name}: the source is unchanged`);
}

// The 1-based line of the `n`th line of `html` equal to `text` once trimmed.
function lineOf(html, text, n = 1) {
  const lines = html.split(/\r?\n/);
  let seen = 0;
  for (let i = 0; i < lines.length; i++) if (lines[i].trim() === text && ++seen === n) return i + 1;
  throw new Error(`no line ${text}`);
}

test('A block refusal exits 1 naming the block ordinal and the line, removes a page already there, and leaves the source unchanged.', () => {
  const firstLines = ['flowchart LR', 'graph TD', 'sequenceDiagram2', 'pie title x'];
  for (const head of firstLines) {
    const html = source(BEFORE, `${head}\n  A --> B`);
    assertRefused(html, 2, lineOf(html, head), `first line ${head}`);
  }
  const bodyLines = [
    'A(Round)', 'A{Decide}', 'A((Circle))', 'A>Flag]', 'A[(Store)]', 'A[[Sub]]', 'A[/Slant/]',
    'A --- B', 'A -.-> B', 'A ==> B', 'A --x B', 'A <--> B', 'A ---> B',
    'A --> B --> C', 'A -->|x| B -->|y| C',
    'subgraph S', 'style A fill:#fff', 'linkStyle 0 stroke:#f00', 'click A callback',
    'X[Other start]', 'A[ ]', 'A -->| | B', 'A[""]',
    'class Nope chg', 'class X undefinedClass',
    'classDef c fill:red', 'classDef c color:#fff', 'classDef c stroke-width:2', 'classDef c fill:#12345',
    'classDef c fill:#fff;;', 'classDef c fill:#fff;stroke:#000',
    'A[Copy &copy; right]', 'A --> &',
  ];
  for (const bad of bodyLines) {
    const html = source(BEFORE, `flowchart TB\n  X[Start] -->|goes| A\n  classDef chg fill:#fff;\n  ${bad}`);
    assertRefused(html, 2, lineOf(html, bad), bad);
  }
  const empty = source(BEFORE, '%% nothing here\n');
  assertRefused(empty, 2, lineOf(empty, '<pre class="mermaid">', 2), 'an empty block');
});

test('Fragment links, a fragment url(), a quoted > in a value, and a comment mentioning markup render.', () => {
  const extra = '<a href="#top">up</a><div title="a>b" style="background:url(#g)">x</div><!-- a note -->';
  const d = design(source(BEFORE).replace('</body>', `${extra}\n</body>`));
  const r = run([d.src], d.root);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(fs.readFileSync(d.page, 'utf8').includes(extra), 'the extra markup passes through');
});

test('A quote or markup inside comment, title, textarea, or style text hides nothing, and a benign one renders.', () => {
  const extra = '<!-- <a title=" --><p>after</p><!-- " --><textarea>it\'s "x" <b></textarea><TITLE>a <i> b</TITLE ><p>ok</p>'
    + '<style>.a::after { content: "<b>"; }</style>';
  const d = design(source(BEFORE).replace('</body>', `${extra}\n</body>`));
  const r = run([d.src], d.root);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(fs.readFileSync(d.page, 'utf8').includes(extra), 'the markup passes through');
});

test('Node and participant ids that name Object.prototype members render.', () => {
  const ids = ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__'];
  const flow = `flowchart TB\n${ids.map((id, i) => `  ${id} --> ${ids[(i + 1) % ids.length]}`).join('\n')}`;
  const seq = `sequenceDiagram\n${ids.map((id, i) => `  ${id}->>${ids[(i + 1) % ids.length]}: hi`).join('\n')}`;
  const d = design(source(flow, seq));
  const r = run([d.src], d.root);
  assert.strictEqual(r.status, 0, r.stderr);
  const [f, q] = svgs(fs.readFileSync(d.page, 'utf8'));
  assert.strictEqual((f.match(/<rect/g) || []).length, ids.length, 'a box per flowchart node');
  for (const id of ids) assert.ok(f.includes(`>${id}</text>`) && q.includes(`>${id}</text>`), `${id} is drawn in both`);
});

test('A large flowchart of chained edges renders with a box per node.', () => {
  const n = 200;
  const body = Array.from({ length: n - 1 }, (_, i) => `  N${i} --> N${i + 1}`).join('\n');
  const d = design(source(`flowchart TB\n${body}`));
  const r = run([d.src], d.root);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual((svgs(fs.readFileSync(d.page, 'utf8'))[0].match(/<rect/g) || []).length, n);
});

test('Self-loops, cycles, isolated nodes, and a node named only in an edge render.', () => {
  const d = design(source('flowchart TB\n  A --> A\n  A --> B\n  B --> A\n  Lone["Isolated node"]\n  %% a comment\n\n    C[Deep indent]'));
  const r = run([d.src], d.root);
  assert.strictEqual(r.status, 0, r.stderr);
  const [one] = svgs(fs.readFileSync(d.page, 'utf8'));
  for (const label of ['>A<', '>B<', '>Isolated node<', '>Deep indent<']) assert.ok(one.includes(label), label);
  assert.strictEqual((one.match(/<path [^>]*marker-end=/g) || []).length, 3, 'one path per edge');
});

test('Every drawn shape lies inside the viewBox, a labelled self-loop included.', () => {
  const d = design(source('flowchart TB\n  A[Planner] -->|reads| B["scope.js dod-line"]\n  B -->|renders| D[Renderer]\n  B -->|loops| B\n  D -->|calls back| A'));
  assert.strictEqual(run([d.src], d.root).status, 0);
  const [one] = svgs(fs.readFileSync(d.page, 'utf8'));
  const [x0, y0, w, h] = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(one).slice(1).map(Number);
  const inside = (x, y, what) => assert.ok(x >= x0 && x <= x0 + w && y >= y0 && y <= y0 + h, `${what} (${x},${y}) inside ${x0} ${y0} ${w} ${h}`);
  for (const m of one.matchAll(/<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)) {
    const [x, y, rw, rh] = m.slice(1).map(Number);
    inside(x, y, 'rect corner');
    inside(x + rw, y + rh, 'rect corner');
  }
  for (const m of one.matchAll(/<path d="([^"]+)"[^>]*marker-end/g)) {
    for (const p of m[1].matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)) inside(Number(p[1]), Number(p[2]), 'edge point');
  }
});

test('Label text that looks like markup, an ampersand, Mermaid angle codes, and a spaced verb show as text.', () => {
  const html = source([
    'flowchart TB',
    '  A["&lt;/text&gt;&lt;script&gt;x&lt;/script&gt;"] -->|reads and writes| B["Fish &amp; chips"]',
    '  B --> C["Map#lt;K,V#gt;"]',
    '  C --> D["quote &quot;q&quot; &#39;s&#x27;"]',
  ].join('\n'));
  const d = design(html);
  const r = run([d.src], d.root);
  assert.strictEqual(r.status, 0, r.stderr);
  const page = fs.readFileSync(d.page, 'utf8');
  const [one] = svgs(page);
  assert.ok(one.includes('>&lt;/text&gt;&lt;script&gt;x&lt;/script&gt;</text>'), 'the markup-like label is escaped text');
  assert.ok(one.includes('>Fish &amp; chips</text>'), 'the ampersand shows as text');
  assert.ok(one.includes('>Map&lt;K,V&gt;</text>'), '#lt; and #gt; show as angle brackets');
  assert.ok(one.includes('>quote &quot;q&quot; &#39;s&#39;</text>'), 'quotes show as text');
  assert.ok(one.includes('>reads and writes</text>'), 'the spaced verb shows whole');
  assert.doesNotMatch(page, /<script/i, 'the page holds no <script');
});

test('A CRLF source reports the same line numbers as its LF form.', () => {
  const lf = source(BEFORE, 'flowchart TB\n  A --> B\n  A{Bad}');
  const crlf = lf.replace(/\n/g, '\r\n');
  const line = lineOf(lf, 'A{Bad}');
  assertRefused(lf, 2, line, 'LF');
  assertRefused(crlf, 2, line, 'CRLF');
  const scriptLf = lf.replace('</body>', '<script></script>\n</body>');
  const scriptLine = lineOf(scriptLf, '<script></script>');
  for (const html of [scriptLf, scriptLf.replace(/\n/g, '\r\n')]) {
    const d = design(html);
    assert.match(run([d.src], d.root).stderr, new RegExp(`: line ${scriptLine}: `));
  }
  const ok = design(source(BEFORE).replace(/\n/g, '\r\n'));
  assert.strictEqual(run([ok.src], ok.root).status, 0, 'a CRLF source renders');
});

test('Rendering the same source twice gives identical bytes.', () => {
  const d = design(source(BEFORE, AFTER, 'flowchart TB\n  A --> A\n  A --> B\n  B --> A'));
  assert.strictEqual(run([d.src], d.root).status, 0);
  const first = fs.readFileSync(d.page);
  assert.strictEqual(run([d.src], d.root).status, 0);
  assert.ok(fs.readFileSync(d.page).equals(first), 'byte-identical');
});

test('The vendored dagre is the pinned @dagrejs/dagre 3.1.4 dist/dagre.min.js, with its own licence beside it.', () => {
  const vendor = path.join(__dirname, '..', 'plugin', 'vendor', 'dagre');
  const sha = require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(vendor, 'dagre.min.js'))).digest('hex');
  assert.strictEqual(sha, '413e0ebe0fe7bfe47140ad029d7ebf9296f6867d181e1d4a12db87b99feaaf61');
  assert.match(fs.readFileSync(path.join(vendor, 'LICENSE'), 'utf8'), /^Copyright \(c\) 2012-2014 Chris Pettitt\n[\s\S]*Permission is hereby granted, free of charge/);
});

const REFERENCE = path.join(__dirname, '..', 'plugin', 'references', 'design-sketch.md');
const PLAN_SKILL = path.join(__dirname, '..', 'plugin', 'skills', 'plan', 'SKILL.md');

test('The reference\'s skeleton, its placeholders filled with plain words, renders to a page with an <svg> per block and no script.', () => {
  const md = fs.readFileSync(REFERENCE, 'utf8');
  const skeleton = /## The skeleton[\s\S]*?```html\n([\s\S]*?)\n```/.exec(md)[1];
  const html = skeleton.replace(/\{\{[^}]*\}\}/g, 'word');
  const blocks = html.match(/<pre class="mermaid">/g) || [];
  assert.ok(blocks.length >= 2, 'the skeleton holds its diagram blocks');
  const d = design(html);
  const r = run([d.src], d.root);
  assert.strictEqual(r.status, 0, r.stderr);
  const page = fs.readFileSync(d.page, 'utf8');
  assert.strictEqual(svgs(page).length, blocks.length, 'one svg per skeleton block');
  assertSelfContained(page, 'the skeleton page');
});

test('The reference and the plan skill name no CDN and no Mermaid import.', () => {
  for (const file of [REFERENCE, PLAN_SKILL]) {
    const text = fs.readFileSync(file, 'utf8');
    assert.ok(!text.includes('cdn.jsdelivr.net'), `${path.basename(file)} names no cdn.jsdelivr.net`);
    assert.doesNotMatch(text, /import\s+mermaid|<script/i, `${path.basename(file)} carries no Mermaid import and no script`);
  }
});

const SEQUENCE = [
  'sequenceDiagram',
  '  %% the plan step talks to the renderer',
  '  participant P as Plan step',
  '  participant R',
  '  P->>R: render source',
  '  rect rgb(236,253,245)',
  '    R->>D: lay out',
  '    D-->>R: points',
  '  end',
  '  R-->>P: page written',
  '  R->>R: self check',
].join('\n');

test('A flowchart and a sequence diagram give two <svg> elements; the sequence one holds participants, messages by kind, and its band behind the messages it wraps.', () => {
  const d = design(source(AFTER, SEQUENCE));
  const r = run([d.src], d.root);
  assert.strictEqual(r.status, 0, r.stderr);
  const page = fs.readFileSync(d.page, 'utf8');
  const all = svgs(page);
  assert.strictEqual(all.length, 2, 'one <svg> per block');
  const seq = all[1];
  for (const label of ['>Plan step<', '>R<', '>D<', '>render source<', '>lay out<', '>points<', '>page written<', '>self check<']) {
    assert.ok(seq.includes(label), `the sequence shows ${label}`);
  }
  const msgs = [...seq.matchAll(/<(?:line|path) [^>]*class="(call|reply)"[^>]*>/g)];
  assert.deepStrictEqual(msgs.map((m) => m[1]), ['call', 'call', 'reply', 'reply', 'call'], 'messages in source order, by kind');
  for (const m of msgs) {
    if (m[1] === 'reply') assert.match(m[0], /stroke-dasharray=/, 'a reply is dashed');
    else assert.doesNotMatch(m[0], /stroke-dasharray=/, 'a call is solid');
    assert.match(m[0], /marker-end="url\(#sk2-/, 'each message ends in the block\'s own arrowhead');
  }
  const band = /<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="rgb\(236,253,245\)"/.exec(seq);
  assert.ok(band, 'the band is drawn in its rgb fill');
  assert.ok(seq.indexOf(band[0]) < seq.indexOf(msgs[0][0]), 'the band is drawn behind the messages');
  const [, , by, , bh] = band.map(Number);
  const ys = msgs.map((m) => Number(/\by1="([-\d.]+)"|M[-\d.]+,([-\d.]+)/.exec(m[0]).slice(1).find((v) => v !== undefined)));
  assert.ok(ys[1] > by && ys[1] < by + bh && ys[2] > by && ys[2] < by + bh, 'the band covers the messages it wraps');
  assert.ok(!(ys[0] > by && ys[0] < by + bh) && !(ys[3] > by && ys[3] < by + bh), 'and no message outside it');
  const ids = [...page.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.strictEqual(new Set(ids).size, ids.length, 'no id is shared');
});

test('A sequence refusal exits 1 naming the block ordinal and the line, and writes no page.', () => {
  const body = (bad) => `sequenceDiagram\n  participant A\n  A->>B: hello\n  ${bad}\n  B-->>A: bye`;
  const bodyLines = [
    'Note over A: x', 'note right of A: x', 'loop every minute', 'alt ok', 'opt maybe', 'par both', 'autonumber',
    'activate A', 'actor C', 'A->B: open arrow', 'A-->B: dotted open', 'A-xB: cross', 'A--xB: dotted cross',
    'A-)B: async', 'A<<->>B: both', 'A->>+B: activating', 'end',
    'rect rgba(1,2,3,0.5)', 'rect rgb(256,0,0)', 'rect rgb(1,2)', 'rect #fff', 'rect rgb(1.5,2,3)',
    'participant A as One\n  participant A as Two', 'participant Z as  ', 'just words',
  ];
  for (const bad of bodyLines) {
    const html = source(AFTER, body(bad));
    const target = (bad.includes('\n') ? bad.split('\n')[1] : bad).trim();
    assertRefused(html, 2, lineOf(html, target), bad);
  }
  const nested = source(AFTER, 'sequenceDiagram\n  rect rgb(1,2,3)\n  A->>B: x\n  rect rgb(4,5,6)\n  B->>A: y\n  end\n  end');
  assertRefused(nested, 2, lineOf(nested, 'rect rgb(4,5,6)'), 'a nested rect');
  const unclosed = source(AFTER, 'sequenceDiagram\n  A->>B: x\n  rect rgb(1,2,3)\n  B->>A: y');
  assertRefused(unclosed, 2, lineOf(unclosed, 'rect rgb(1,2,3)'), 'a rect without end');
  const silent = source(AFTER, 'sequenceDiagram\n  participant A\n  participant B');
  assertRefused(silent, 2, lineOf(silent, 'sequenceDiagram'), 'a block with no message');
});

test('Sequence text that looks like markup or holds & or " shows as text, and a re-render gives identical bytes.', () => {
  const d = design(source([
    'sequenceDiagram',
    '  participant A as Map#lt;K,V#gt; &amp; co',
    '  A->>B: &lt;/text&gt;&lt;script&gt;x&lt;/script&gt;',
    '  B-->>A: fish &amp; "chips"',
    '  A->>A: loop back',
  ].join('\n')));
  assert.strictEqual(run([d.src], d.root).status, 0);
  const page = fs.readFileSync(d.page, 'utf8');
  const [seq] = svgs(page);
  assert.ok(seq.includes('>Map&lt;K,V&gt; &amp; co</text>'), 'participant label as text');
  assert.ok(seq.includes('>&lt;/text&gt;&lt;script&gt;x&lt;/script&gt;</text>'), 'markup-like message as text');
  assert.ok(seq.includes('>fish &amp; &quot;chips&quot;</text>'), 'ampersand and quotes as text');
  assert.doesNotMatch(page, /<script/i, 'the page holds no <script');
  assert.strictEqual(run([d.src], d.root).status, 0);
  assert.strictEqual(fs.readFileSync(d.page, 'utf8'), page, 'byte-identical');
});

test('A relative source path renders to the page beside src/.', () => {
  const d = design('<p>plain</p>\n');
  const r = run([path.join('.superdev', 'design', 'src', 'feat-x.html')], d.root);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(fs.readFileSync(d.page, 'utf8'), '<p>plain</p>\n');
});
