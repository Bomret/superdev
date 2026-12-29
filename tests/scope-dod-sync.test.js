'use strict';

// Suite for plugin/scripts/scope.js's `dod-sync` verb: an anchor body on stdin brought in line with a run's dod.md in one pass,
// and the pairing it shares with `dod compare` and `route`. Each case runs the CLI, so stdout, stderr, and the exit status are
// read as a caller reads them.

const { test } = require('node:test');
const assert = require('node:assert');
const cp = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const scope = require.resolve('../plugin/scripts/scope.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-dod-sync-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));

let n = 0;
const body = (...lines) => ['# Epic', '', '## Definition of Done', '', ...lines, '', '## Non-goals', '', '- none', ''].join('\n');
// A run root whose dod.md holds `lines`; null writes none.
const runRoot = (lines) => {
  const root = path.join(dir, `run-${n++}`);
  fs.mkdirSync(root);
  if (lines) fs.writeFileSync(path.join(root, 'dod.md'), body(...lines));
  return root;
};
const cli = (args, stdin) => cp.spawnSync(process.execPath, [scope, ...args], { input: stdin, encoding: 'utf8', cwd: dir });
const sync = (anchor, dodLines, ...flags) => cli(['dod-sync', '--root', runRoot(dodLines), ...flags], anchor);

test('Several differing lines are rewritten in one call, each with the verdict and note of dod.md.', () => {
  const r = sync(
    body('- [ ] one — 01', '- [x] two — 02 — met: old', '- [ ] three — 03 — met: kept'),
    ['- [x] one — 01 — met: tests pass', '- [ ] two — 02 — not met: red', '- [x] three — 03 — met: other words']
  );
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, body('- [x] one — 01 — met: tests pass', '- [ ] two — 02 — not met: red', '- [ ] three — 03 — met: kept'));
});

test('Backticks, emphasis, dash kinds, and a criterion holding a dash pair, and the anchor keeps its own text.', () => {
  const anchor = body('- [ ] the `code marks` hold – **always** — 01', '- [ ] Reachable: none — entrance unchanged — scope');
  const r = sync(anchor, ['- [x] the code marks hold - always — 01 — met: a', '- [x] Reachable: none -- entrance unchanged — scope — met: b']);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, body('- [x] the `code marks` hold – **always** — 01 — met: a', '- [x] Reachable: none — entrance unchanged — scope — met: b'));
});

test('A Definition of Done without tags pairs line by line, and a unique text pairs across different tags.', () => {
  const r = sync(body('- [ ] one', '- [ ] two', '- [ ] three — #5'), ['- [x] one — met: a', '- [ ] two — not met: b', '- [x] three — 05 — met: c']);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, body('- [x] one — met: a', '- [ ] two — not met: b', '- [x] three — #5 — met: c'));
});

test('A dod.md line with no anchor line, an ambiguous pair, and a line judged on the anchor alone are named and unchanged; the rest is written.', () => {
  const anchor = body(
    '- [ ] written — 01',
    '- [ ] twice — 02',
    '- [ ] twice — 03',
    '- [x] judged here — 04 — met: anchor',
    '- [x] only on the anchor — 05 — met: anchor',
    '- [ ] unjudged extra — 06'
  );
  const r = sync(anchor, ['- [x] written — 01 — met: a', '- [x] twice — 07 — met: b', '- [ ] judged here — 04', '- [x] nowhere — 08 — met: c']);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, anchor.replace('- [ ] written — 01', '- [x] written — 01 — met: a'));
  assert.deepStrictEqual(r.stderr.trimEnd().split('\n').sort(), [
    'dod-sync: ambiguous\t07\ttwice',
    'dod-sync: judged on the anchor alone\t04\tjudged here',
    'dod-sync: judged on the anchor alone\t05\tonly on the anchor',
    'dod-sync: no anchor line\t08\tnowhere',
  ]);
});

test('Judged anchor lines that duplicate each other are named where the only dod.md line of their text pairs elsewhere.', () => {
  for (const [tag, twin, flags] of [[' — 01', ' — 02', []], [' — scope', '', ['--component', 'web']]]) {
    const anchor = body(`- [ ] A${tag}`, `- [x] A${twin} — met: y`, `- [x] A${twin} — met: y`);
    const r = sync(anchor, [`- [x] A${tag} — met: x`], ...flags);
    assert.strictEqual(r.status, 0, r.stderr);
    const line = `dod-sync: judged on the anchor alone\t${twin ? '02' : '-'}\tA\n`;
    assert.strictEqual(r.stderr, line + line);
  }
});

test('A dod.md line with an empty note counts as not judged, so no tick is written without evidence.', () => {
  const r = sync(body('- [ ] one — 01', '- [x] two — 02 — met: anchor'), ['- [x] one — 01 — met: ', '- [x] two — 02 — met: ']);
  assert.deepStrictEqual([r.status, r.stdout], [3, ''], r.stderr);
  assert.strictEqual(r.stderr, 'dod-sync: judged on the anchor alone\t02\ttwo\ndod-sync: nothing to write\n');
});

test('An empty note on either side reads as no verdict in dod compare, and dod-sync writes the judged side over it.', () => {
  const slicesFile = path.join(dir, 'slices-empty-note.txt');
  fs.writeFileSync(slicesFile, 'API-1 web\n');
  const compare = (anchor, dodLine) => cli(['dod', 'compare', '--root', runRoot([dodLine]), '--component', 'web', '--slices-file', slicesFile], anchor);
  assert.strictEqual(compare(body('- [ ] one — API-1'), '- [x] one — API-1 — met: ').stdout, 'agree\tAPI-1\tone\n');
  const anchor = body('- [x] one — API-1 — met: ');
  assert.strictEqual(compare(anchor, '- [x] one — API-1 — met: a').stdout, 'differs\tAPI-1\tone\n');
  assert.strictEqual(sync(anchor, ['- [x] one — API-1 — met: a']).stdout, body('- [x] one — API-1 — met: a'));
});

test('With a component, judged anchor lines whose tag differs from that of the ambiguous dod.md lines of their text are named.', () => {
  const anchor = body('- [x] A — met: y', '- [x] A — met: y');
  const r = sync(anchor, ['- [x] A — scope — met: x', '- [x] A — scope — met: x'], '--component', 'web');
  assert.deepStrictEqual([r.status, r.stdout], [3, ''], r.stderr);
  assert.deepStrictEqual(r.stderr.trimEnd().split('\n'), [
    'dod-sync: ambiguous\tscope\tA',
    'dod-sync: ambiguous\tscope\tA',
    'dod-sync: judged on the anchor alone\t-\tA',
    'dod-sync: judged on the anchor alone\t-\tA',
    'dod-sync: nothing to write',
  ]);
});

test('A report line carries no control character from the tag.', () => {
  const r = sync(body('- [ ] one — 01'), ['- [x] one — 01 — met: a', '- [x] two — scope (\u001b[31mred) — met: b'], '--component', 'web');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stderr, 'dod-sync: no anchor line\tscope (red)\ttwo\n');
});

test('A second call on the first call\'s output, and a box that differs over one verdict, exit 3 with nothing on stdout.', () => {
  const dod = ['- [x] one — 01 — met: a', '- [ ] two — 02'];
  const first = sync(body('- [ ] one — 01', '- [ ] two — 02'), dod);
  assert.strictEqual(first.status, 0, first.stderr);
  for (const anchor of [first.stdout, body('- [ ] one — 01 — met: other', '- [x] two — 02')]) {
    const r = sync(anchor, dod);
    assert.strictEqual(r.status, 3, r.stderr);
    assert.strictEqual(r.stdout, '');
    assert.strictEqual(r.stderr, 'dod-sync: nothing to write\n');
  }
});

test('With a component, lines of another component are byte-identical, unreported, and never a refusal, and the tag must match.', () => {
  const anchor = body(
    '- [ ] Reachable: it answers — scope (web)',
    '- [ ] Reachable: it answers — scope (api)',
    '- [x] theirs — scope (api) — met: api',
    '- [x]   their slice — #9 — met: api  ',
    '- [ ] moved tag — #7'
  );
  const r = sync(anchor, ['- [x] Reachable: it answers — scope — met: a', '- [x] moved tag — #5 — met: b'], '--component', 'web');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, anchor.replace('- [ ] Reachable: it answers — scope (web)', '- [x] Reachable: it answers — scope (web) — met: a'));
  assert.strictEqual(r.stderr, 'dod-sync: no anchor line\t#5\tmoved tag\n');
  // A judged line of this component that dod.md does not hold is named.
  const own = sync(body('- [x] extra — scope (web) — met: x', '- [x] more — #5 — met: y'), ['- [ ] kept — #5'], '--component', 'web');
  assert.strictEqual(own.status, 3, own.stderr);
  assert.match(own.stderr, /judged on the anchor alone\tscope\textra\n.*judged on the anchor alone\t#5\tmore\n/);
});

test('dod compare, dod-sync, and route give the same pairs for the same input with --component.', () => {
  const slicesFile = path.join(dir, 'slices.txt');
  fs.writeFileSync(slicesFile, 'API-1 web\n');
  // [dod.md line's criterion and tag, the anchor's lines, whether they pair]
  const table = [
    ['the a - b — API-1', ['the `a` – **b** — API-1'], true],
    ['r — scope', ['r — scope (web)'], true],
    ['r — scope', ['r — scope (api)'], false],
    ['moved — API-1', ['moved — API-2'], false],
    ['twice — API-1', ['twice — API-1', 'twice — API-1'], false],
  ];
  for (const [dodLine, anchorLines, pairs] of table) {
    const root = runRoot([`- [x] ${dodLine} — met: a`]);
    const anchor = body(...anchorLines.map((l) => `- [ ] ${l}`));
    const run = (...args) => cli([...args, '--root', root, '--component', 'web'], anchor);
    const compared = run('dod', 'compare', '--slices-file', slicesFile);
    const synced = run('dod-sync');
    const routed = run('route');
    assert.deepStrictEqual(
      [/^(agree|differs)\t/m.test(compared.stdout), synced.status === 0, !routed.stdout.includes('hand-sync')],
      [pairs, pairs, pairs],
      `${dodLine} | ${anchorLines}: ${compared.stderr}${synced.stderr}${routed.stderr}`
    );
    assert.deepStrictEqual([compared.status, routed.status], [0, 0]);
  }
});

const text = (t, ...marks) => (marks.length ? { type: 'text', text: t, marks: marks.map((type) => ({ type })) } : { type: 'text', text: t });
const p = (...content) => ({ type: 'paragraph', content: content.map((c) => (typeof c === 'string' ? text(c) : c)) });
const node = (type, ...content) => ({ type, content });
const heading = (level, t) => ({ type: 'heading', attrs: { level }, content: [text(t)] });
const card = (url) => ({ type: 'inlineCard', attrs: { url } });
const br = { type: 'hardBreak' };
const adfDoc = (...content) => ({ type: 'doc', version: 1, content: [heading(2, 'Definition of Done'), ...content] });
const syncAdf = (document, dodLines, ...flags) => sync(JSON.stringify(document), dodLines, '--adf', ...flags);

test('With --adf, several differing lines are rewritten in one call and every other node is deep-equal.', () => {
  const others = () => [
    p({ type: 'mention', attrs: { id: 'a1', text: '@Ann' } }, ' please look'),
    { type: 'panel', attrs: { panelType: 'info' }, content: [p('careful')] },
    node('table', node('tableRow', node('tableCell', p('cell')))),
    { type: 'somethingNew', attrs: { x: 1 } },
  ];
  const r = syncAdf(
    adfDoc(...others(), node('bulletList', node('listItem', p('[ ] one — 01'))), p('[x] two — 02', ' — met: old'), p('[ ] three — 03')),
    ['- [x] one — 01 — met: tests pass', '- [ ] two — 02 — not met: red', '- [ ] three — 03']
  );
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(
    JSON.parse(r.stdout),
    adfDoc(...others(), node('bulletList', node('listItem', p('[x] one — 01', ' — met: tests pass'))), p('[ ] two — 02', ' — not met: red'), p('[ ] three — 03'))
  );
});

test('With --adf, a line split into several text nodes or holding a card pairs, and so does each line of one paragraph.', () => {
  const lines = (first, second, third) => adfDoc(
    p('[', first, '] the ', text('scope.js', 'code'), ' verb ', text('runs', 'strong'), ' — 01', ...(first === 'x' ? [' — met: a'] : [])),
    p('[', second, '] ', card('https://example.test/browse/ABC-1'), ' is done', ...(second === 'x' ? [' — met: b'] : []), br,
      '[', third, '] ', card('https://example.test/browse/ABC-2'), ' is done', ...(third === 'x' ? [' — met: `c` holds'] : []))
  );
  const want = lines('x', 'x', 'x');
  // The note's code span is a node of its own.
  want.content[2].content.splice(-1, 1, text(' — met: '), text('c', 'code'), text(' holds'));
  const dod = ['- [x] the `scope.js` verb runs — 01 — met: a', '- [x] ABC-1 is done — met: b', '- [x] https://example.test/browse/ABC-2 is done — met: `c` holds'];
  const r = syncAdf(lines(' ', ' ', ' '), dod);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stderr, '');
  assert.deepStrictEqual(JSON.parse(r.stdout), want);
  const second = sync(r.stdout, dod, '--adf');
  assert.deepStrictEqual([second.status, second.stdout, second.stderr], [3, '', 'dod-sync: nothing to write\n']);
});

test('With --adf, unpaired, ambiguous, and anchor-only judged lines are named and unchanged.', () => {
  const rest = () => [p('[ ] twice — 02'), p('[ ] twice — 03'), p('[x] judged here — 04', ' — met: anchor'), p('[x] only on the anchor — 05 — met: anchor')];
  const r = syncAdf(
    adfDoc(p('[ ] written — 01'), ...rest()),
    ['- [x] written — 01 — met: a', '- [x] twice — 07 — met: b', '- [ ] judged here — 04', '- [x] nowhere — 08 — met: c']
  );
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(JSON.parse(r.stdout), adfDoc(p('[x] written — 01', ' — met: a'), ...rest()));
  assert.deepStrictEqual(r.stderr.trimEnd().split('\n').sort(), [
    'dod-sync: ambiguous\t07\ttwice',
    'dod-sync: judged on the anchor alone\t04\tjudged here',
    'dod-sync: judged on the anchor alone\t05\tonly on the anchor',
    'dod-sync: no anchor line\t08\tnowhere',
  ]);
});

test('With --adf and a component, paragraphs of another component are deep-equal and unreported.', () => {
  const theirs = () => [p('[ ] Reachable: it answers — scope (api)'), p('[x] theirs — scope (api) — met: api'), p('[x]   their slice — #9 — met: api  ')];
  const r = syncAdf(adfDoc(p('[ ] Reachable: it answers — scope (web)'), ...theirs()), ['- [x] Reachable: it answers — scope — met: a'], '--component', 'web');
  assert.deepStrictEqual([r.status, r.stderr], [0, '']);
  assert.deepStrictEqual(JSON.parse(r.stdout), adfDoc(p('[ ] Reachable: it answers — scope (web)'.replace('[ ]', '[x]'), ' — met: a'), ...theirs()));
});

test('With --adf, only the Definition of Done section is synced, and an input that is no ADF document is refused.', () => {
  const dod = ['- [x] one — 01 — met: a'];
  const outside = (line) => ({ type: 'doc', version: 1, content: [p('[ ] one — 01'), heading(2, 'Definition of Done'), p(...line), heading(2, 'Non-goals'), p('[ ] one — 01')] });
  const r = syncAdf(outside(['[ ] one — 01']), dod);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(JSON.parse(r.stdout), outside(['[x] one — 01', ' — met: a']));
  for (const input of [body('- [ ] one — 01'), 'null', '{"type":"paragraph","content":[]}', '{"type":"doc"}', '{']) {
    const refused = sync(input, dod, '--adf');
    assert.deepStrictEqual([refused.status, refused.stdout], [1, ''], input);
    assert.match(refused.stderr, /dod-sync refused: .*ADF document/, input);
  }
});

// The exit status and stdout of a process whose stdin nobody writes to or closes, so a verb that reads it first never exits.
// The ceiling only turns that hang into a failure.
const withOpenStdin = (args) => new Promise((resolve, reject) => {
  const child = cp.spawn(process.execPath, [scope, ...args], { cwd: dir, stdio: ['pipe', 'pipe', 'ignore'] });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  const ceiling = setTimeout(() => child.kill('SIGKILL'), 120000);
  child.on('error', reject);
  child.on('close', (status, signal) => {
    clearTimeout(ceiling);
    child.stdin.destroy();
    if (signal) reject(new Error(`${args.join(' ')}: still running at the ceiling, stdin open (${signal})`));
    else resolve([status, out]);
  });
});

test('A missing, broken, or criterion-free dod.md, a bad body, and a bad call are refused with exit 1 and nothing on stdout.', async () => {
  const anchor = body('- [ ] one — 01');
  const dod = ['- [x] one — 01 — met: a'];
  const unreadable = runRoot(null);
  fs.mkdirSync(path.join(unreadable, 'dod.md'));
  const roots = [runRoot(null), unreadable, runRoot(['```', '- [ ] one']), runRoot(['no criteria'])];
  for (const root of roots) {
    const r = cli(['dod-sync', '--root', root], anchor);
    assert.deepStrictEqual([r.status, r.stdout], [1, ''], r.stderr);
    assert.match(r.stderr, /dod\.md/);
  }
  const adf = JSON.stringify({ version: 1, type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '[ ] one — 01' }] }] });
  for (const [input, message] of [['', /empty/], [' \n\n', /empty/], [body('- [ ] one — 01', '```'), /unterminated/], [body('no list here'), /no checklist line/], [adf, /ADF document/]]) {
    const r = sync(input, dod);
    assert.deepStrictEqual([r.status, r.stdout], [1, ''], r.stderr);
    assert.match(r.stderr, message);
  }
  for (const args of [['dod-sync'], ['dod-sync', '--root', runRoot(dod), '--nope'], ['dod-sync', '--root', runRoot(dod), '--component', ' '], ['dod-sync', '--component', 'web']]) {
    assert.deepStrictEqual(await withOpenStdin(args), [1, ''], args.join(' '));
  }
});

test('CRLF lines and a missing final newline survive, and only the section\'s lines outside a fence are rewritten.', () => {
  const lines = ['- [ ] one — 01', '', '## Definition of Done', '', '- [ ] one — 01  ', '```', '- [ ] one — 01', '```', 'tail  '];
  const anchor = lines.join('\r\n');
  const r = sync(anchor, ['- [x] one — 01 — met: a']);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, anchor.replace('- [ ] one — 01  ', '- [x] one — 01 — met: a'));
});

test('A note naming the checkout or the home directory is written with a placeholder.', () => {
  const root = runRoot([`- [x] one — 01 — met: see ${os.homedir()}/log`]);
  const r = cli(['dod-sync', '--root', root], body('- [ ] one — 01'));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(!r.stdout.includes(os.homedir()), r.stdout);
  assert.strictEqual(r.stdout, body('- [x] one — 01 — met: see [home]/log'));
  const adf = cli(['dod-sync', '--root', root, '--adf'], JSON.stringify(adfDoc(p('[ ] one — 01'))));
  assert.strictEqual(adf.status, 0, adf.stderr);
  assert.deepStrictEqual(JSON.parse(adf.stdout), adfDoc(p('[x] one — 01', ' — met: see [home]/log')));
});
