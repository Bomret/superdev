'use strict';

// Suite for plugin/scripts/scope.js's `dod-tags` verb: the criterion-tag rewrite into store notation, the
// check mode without a map, `--adf` on an ADF document, and the refusals, an unreadable --map-file among them (ADR 0209, INV-0182). The shared directory and
// `call` come from tests/scope-setup.js.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnDecided } = require('./spawn-verdict');
const { call, scopePath } = require('./scope-setup');

after(() => {
  fs.rmSync(fileDir, { recursive: true, force: true });
});

const fileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dod-tags-args-'));
let fileCount = 0;
const writeFile = (text) => {
  const p = path.join(fileDir, `f-${fileCount++}.txt`);
  fs.writeFileSync(p, text, 'utf8');
  return p;
};
const mapFile = (pairs) => writeFile(pairs.join('\n') + '\n');
const section = (...lines) => ['# Epic', '', '## Definition of Done', '', ...lines, ''].join('\n');

let r;

test('A tag naming several slices reaches store notation, and dod-line ticks the line by its criterion alone.', () => {
  const map = mapFile(['01 #1388', '02 #1396']);
  r = call(['dod-tags', '--map-file', map], section('- [ ] x — 01, 02'));
  assert.ok(r.ok, 'dod-tags rewrites: ' + (r.err || ''));
  assert.strictEqual(r.out, section('- [ ] x — #1388, #1396'));
  const t = call(
    ['dod-line', '--match-file', writeFile('x'), '--verdict', 'met', '--note-file', writeFile('seen')],
    r.out
  );
  assert.ok(t.ok, 'dod-line ticks the rewritten line: ' + (t.err || ''));
  assert.ok(t.out.includes('- [x] x — #1388, #1396 — met: seen'), t.out);
});

test('A body whose only fence closer is tab-indented is unterminated and refused.', () => {
  r = call(['dod-tags', '--map-file', mapFile(['01 #1388'])], section('- [ ] x — 01', '```', 'y', '\t```'));
  assert.ok(!r.ok && /unterminated fenced code block/.test(r.err), 'a tab-indented closer refuses: ' + r.err);
});

test('A mixed tag rewrites the id and keeps the reference; Jira keys work the same.', () => {
  r = call(['dod-tags', '--map-file', mapFile(['01 #1388'])], section('- [ ] x — 01, #1390'));
  assert.ok(r.ok, r.err);
  assert.strictEqual(r.out, section('- [ ] x — #1388, #1390'));
  r = call(['dod-tags', '--map-file', mapFile(['01 PROJ-1', '02 PROJ-2'])], section('- [ ] x — 01, 02', '- [ ] y — PROJ-3, 01'));
  assert.ok(r.ok, r.err);
  assert.strictEqual(r.out, section('- [ ] x — PROJ-1, PROJ-2', '- [ ] y — PROJ-3, PROJ-1'));
});

test('scope, docs, store tags, judged lines, text outside the section, and trailing whitespace pass unchanged; a second run over the output changes nothing.', () => {
  const body = [
    '# Epic',
    '',
    'Intro with - [ ] a — 01 outside the section',
    '- [ ] outside — 01',
    '',
    '## Definition of Done',
    '',
    '- [ ] a — 01   ',
    '- [ ] b — scope',
    '- [ ] c — docs  ',
    '- [ ] d — #1400',
    '- [x] e — 01 — met: done',
    '- [ ] f — 01 — not met: later',
    '',
    '## Non-goals',
    '',
    '- [ ] g — 07',
    '',
  ].join('\n');
  const map = mapFile(['01 #1388']);
  r = call(['dod-tags', '--map-file', map], body);
  assert.ok(r.ok, r.err);
  const want = body.replace('- [ ] a — 01   ', '- [ ] a — #1388   ');
  assert.strictEqual(r.out, want);
  const again = call(['dod-tags', '--map-file', map], r.out);
  assert.ok(again.ok, again.err);
  assert.strictEqual(again.out, r.out, 'a second run changes nothing');
});

test('A criterion holding ` — ` keeps its text.', () => {
  r = call(['dod-tags', '--map-file', mapFile(['01 #1388'])], section('- [ ] Reachable: none — entrance unchanged — 01'));
  assert.ok(r.ok, r.err);
  assert.strictEqual(r.out, section('- [ ] Reachable: none — entrance unchanged — #1388'));
});

test('A CRLF body keeps every line ending: bytes outside the section and unchanged lines come out identical.', () => {
  const body = 'intro\r\n## Definition of Done\r\n- [ ] a — 01\r\n- [ ] b — scope\r\nmixed\nend\r\n';
  r = call(['dod-tags', '--map-file', mapFile(['01 #5'])], body);
  assert.ok(r.ok, r.err);
  assert.strictEqual(r.out, body.replace('— 01', '— #5'));
});

test('Refusals that name every offending line and print nothing.', () => {
  const body = section(
    '- [ ] braced — {#1388, #1396}',
    '- [ ] untagged line',
    '- [ ] missing — 03',
    '- [ ] joined — 01, scope',
    '- [ ] fine — 01'
  );
  r = call(['dod-tags', '--map-file', mapFile(['01 #1388'])], body);
  assert.ok(!r.ok, 'refused');
  assert.strictEqual(r.out, '', 'prints nothing');
  for (const n of ['braced', 'untagged line', 'missing', 'joined']) assert.ok(r.err.includes(n), `names ${n}: ${r.err}`);
  assert.ok(!r.err.includes('fine'), r.err);
  r = call(['dod-tags', '--map-file', mapFile(['01 #1388'])], section('- [ ] joined — docs, #12'));
  assert.ok(!r.ok && r.err.includes('joins scope or docs with other entries'), 'docs joined with a reference is refused: ' + r.err);
});

test('Refusals of the map and the body.', () => {
  r = call(['dod-tags', '--map-file', mapFile(['01 #1', '01 #2'])], section('- [ ] x — 01'));
  assert.ok(!r.ok && /duplicate/.test(r.err), 'duplicate id: ' + r.err);
  r = call(['dod-tags', '--map-file', mapFile(['01 {#1}'])], section('- [ ] x — 01'));
  assert.ok(!r.ok && /store notation/.test(r.err), 'bad reference: ' + r.err);
  r = call(['dod-tags', '--map-file', mapFile(['01 #1'])], '');
  assert.ok(!r.ok && /empty/.test(r.err), 'empty body: ' + r.err);
  r = call(['dod-tags', '--map-file', mapFile(['01 #1'])], '# Epic\n\n- [ ] x — 01\n');
  assert.ok(!r.ok && /Definition of Done/.test(r.err), 'no section: ' + r.err);
  for (const bad of [r]) assert.strictEqual(bad.out, '');
});

test('No map: check only.', () => {
  const body = section('- [ ] a — 01, 02', '- [ ] b — scope', '- [ ] c — #4');
  r = call(['dod-tags'], body);
  assert.ok(r.ok, r.err);
  assert.strictEqual(r.out, body);
  r = call(['dod-tags'], section('- [ ] a — {01, 02}'));
  assert.ok(!r.ok && r.err.includes('{01, 02}') && r.out === '', 'check refuses: ' + r.err);
});

// An ADF document with a Definition of Done heading before `content`, and one paragraph of inline content.
const text = (t, ...marks) => (marks.length ? { type: 'text', text: t, marks: marks.map((type) => ({ type })) } : { type: 'text', text: t });
const p = (...content) => ({ type: 'paragraph', content: content.map((c) => (typeof c === 'string' ? text(c) : c)) });
const card = (url) => ({ type: 'inlineCard', attrs: { url } });
const dod = (...content) => ({ type: 'doc', version: 1, content: [{ type: 'heading', attrs: { level: 2 }, content: [text('Definition of Done')] }, ...content] });
const adf = (args, document) => call(['dod-tags', '--adf', ...args], JSON.stringify(document));

test('--adf rewrites tags in every paragraph and line, and leaves every other node as it was.', () => {
  const br = { type: 'hardBreak' };
  const others = () => [p({ type: 'mention', attrs: { id: 'a', text: '@Ann' } }), { type: 'codeBlock', content: [text('[ ] code — 01')] }];
  const before = dod(
    ...others(),
    p('[ ] a ', text('x', 'code'), ' — 01, 02', br, '[ ] b — 02'),
    { type: 'bulletList', content: [{ type: 'listItem', content: [p('[ ] c — ', card('https://acme.atlassian.net/browse/PROJ-3'))] }] },
    { type: 'heading', attrs: { level: 2 }, content: [text('Non-goals')] },
    p('[ ] outside — 07'),
  );
  const want = structuredClone(before);
  want.content[3] = p('[ ] a ', text('x', 'code'), ' — PROJ-1, PROJ-2', br, '[ ] b — PROJ-2');
  r = adf(['--map-file', mapFile(['01 PROJ-1', '02 PROJ-2'])], before);
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(JSON.parse(r.out), want);
});

test('--adf --qualify qualifies plain scope and docs tags, judged and unjudged.', () => {
  r = adf(['--qualify', 'API'], dod(p('[ ] a — scope'), p('[x] b — docs — met: e'), p('[ ] c — PROJ-1')));
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(JSON.parse(r.out), dod(p('[ ] a — scope (API)'), p('[x] b — docs (API) — met: e'), p('[ ] c — PROJ-1')));
});

test('--adf checks without a map, one refusal prints nothing, and --line is refused as an unknown argument.', () => {
  const good = dod(p('[ ] a — PROJ-1'));
  r = adf([], good);
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(JSON.parse(r.out), good);
  r = adf(['--map-file', mapFile(['01 PROJ-1'])], dod(p('[ ] fine — 01'), p('[ ] untagged'), p('[ ] missing — 03')));
  assert.ok(!r.ok && r.out === '' && /untagged/.test(r.err) && /missing/.test(r.err) && !/fine/.test(r.err), r.err || r.out);
  r = adf([], { type: 'doc', version: 1, content: [p('[ ] a — PROJ-1')] });
  assert.ok(!r.ok && r.out === '' && /Definition of Done/.test(r.err), r.err || r.out);
  for (const bad of ['', 'null', '{"type":"paragraph"}', section('- [ ] a — 01')]) {
    r = call(['dod-tags', '--adf'], bad);
    assert.ok(!r.ok && r.out === '' && /dod-tags refused: the input is no/.test(r.err), `${bad}: ${r.err || r.out}`);
  }
  r = call(['dod-tags'], JSON.stringify(good));
  assert.ok(!r.ok && r.out === '' && /give --adf/.test(r.err), r.err || r.out);
  r = call(['dod-tags', '--line'], '[ ] a — PROJ-1');
  assert.ok(!r.ok && r.out === '' && /takes no argument "--line"/.test(r.err), r.err || r.out);
});

test('A line with an empty note is unjudged: its tag is rewritten before the note, which stays byte for byte.', () => {
  // [verdict label, what follows its colon]: a space, then nothing but whitespace
  const ends = [['met', ' '], ['not met', '   '], ['ceiling', ' \t'], ['accepted', ' \u00a0']];
  const map = mapFile(['01 PROJ-1']);
  const lines = (tag, mark) => ends.map(([label, end], i) => `${mark}[x] c${i} — ${tag} — ${label}:${end}`);
  r = call(['dod-tags', '--map-file', map], section(...lines('01', '- ')));
  assert.ok(r.ok, r.err);
  assert.strictEqual(r.out, section(...lines('PROJ-1', '- ')));
  const paragraphs = (tag) => dod(...lines(tag, '').map((l) => p(l)));
  r = adf(['--map-file', map], paragraphs('01'));
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(JSON.parse(r.out), paragraphs('PROJ-1'));
  for (const bad of ['- [ ] untagged — met: ', '- [ ] joined — 01, scope — met: ', '- [ ] missing — 03 — ceiling: ']) {
    r = call(['dod-tags', '--map-file', map], section(bad));
    assert.ok(!r.ok && r.out === '' && r.err.includes(bad.trimEnd()), `${bad}: ${r.err || r.out}`);
  }
  // With no space after its colon a label is no note, so the line carries no tag dod-line reads.
  for (const [label, end] of [['met', ''], ['not met', '\t'], ['ceiling', '\u00a0'], ['accepted', '\t ']]) {
    const bad = `[ ] fast — 01 — ${label}:${end}`;
    for (const args of [[], ['--map-file', map]]) {
      for (const res of [call(['dod-tags', ...args], section(`- ${bad}`)), adf(args, dod(p(bad)))]) {
        assert.ok(!res.ok && res.out === '' && /carries no tag/.test(res.err), `${JSON.stringify(bad)} ${args[0] || 'check'}: ${res.err || res.out}`);
      }
    }
  }
  r = call(['dod-tags', '--qualify', 'API'], section('- [ ] a — scope — met:', '- [ ] b — docs — met: '));
  assert.ok(r.ok, r.err);
  assert.strictEqual(r.out, section('- [ ] a — scope — met:', '- [ ] b — docs (API) — met: '));
});

test('Through the real CLI: --help lists the verb, and stdin reaches it.', () => {
  let res = spawnDecided(process.execPath, [scopePath, '--help'], { encoding: 'utf8' }, 'scope.js --help');
  assert.ok(res.stdout.includes('dod-tags'), 'usage lists dod-tags');
  res = spawnDecided(process.execPath, [scopePath, 'dod-tags', '--map-file', mapFile(['01 #9'])], {
    input: section('- [ ] x — 01'),
    encoding: 'utf8'
  }, 'scope.js dod-tags');
  assert.strictEqual(res.status, 0, res.stderr);
  assert.strictEqual(res.stdout, section('- [ ] x — #9'));
  res = spawnDecided(process.execPath, [scopePath, 'dod-tags'], { input: section('- [ ] x'), encoding: 'utf8' }, 'scope.js dod-tags refusal');
  assert.notStrictEqual(res.status, 0);
  assert.strictEqual(res.stdout, '');
});

test('A mistyped flag, a flag with no value or another flag as its value, and an unknown argument refuse and print no body.', () => {
  for (const args of [['--mapfile', '/nonexistent'], ['--map-file'], ['--map-file', '--line'], ['--bogus'], ['--map-file', mapFile(['01 #9']), 'extra']]) {
    const r = call(['dod-tags', ...args], section('- [ ] A works — 01'));
    assert.ok(!r.ok && r.out === '', 'dod-tags refuses ' + args.join(' '));
  }
});

test('A --map-file that cannot be read (a directory where the file belongs) refuses naming the option and the path, and prints no rewritten section.', () => {
  const unreadable = path.join(fileDir, 'a-directory');
  fs.mkdirSync(unreadable);
  const r = call(['dod-tags', '--map-file', unreadable], section('- [ ] A works — 01'));
  assert.ok(!r.ok, 'an unreadable --map-file refuses');
  assert.ok(r.err.includes(`--map-file could not read "${unreadable}"`), 'the refusal names --map-file and its path: ' + r.err);
  assert.strictEqual(r.out, '', 'an unreadable --map-file prints no rewritten section');
});

test('--map-file leaves a qualified tag\'s component text as written while rewriting slice ids on other lines.', () => {
  r = call(['dod-tags', '--map-file', mapFile(['01 #10', '02 #20'])], section('- [ ] a — scope (API-2)', '- [ ] b — docs (01)', '- [ ] c — 01, 02'));
  assert.ok(r.ok, 'dod-tags rewrites around qualified tags: ' + (r.err || ''));
  assert.strictEqual(r.out, section('- [ ] a — scope (API-2)', '- [ ] b — docs (01)', '- [ ] c — #10, #20'));
});

test('--qualify qualifies plain scope and docs tags, judged and unjudged, and leaves every other line byte-identical.', () => {
  const lines = ['- [ ] a — scope', '- [x] b — docs — met: x — scope', '- [ ] c — #10', '- [ ] d — scope (Web)', '- [ ] e untagged', '  - [ ] f — docs  '];
  r = call(['dod-tags', '--qualify', 'Billing API'], section(...lines));
  assert.ok(r.ok, 'dod-tags --qualify passes: ' + (r.err || ''));
  assert.strictEqual(r.out, section('- [ ] a — scope (Billing API)', '- [x] b — docs (Billing API) — met: x — scope', '- [ ] c — #10', '- [ ] d — scope (Web)', '- [ ] e untagged', '  - [ ] f — docs (Billing API)  '));
});

test('--qualify refuses a body with no Definition of Done, a --map-file beside it, and a component breaking the name rule.', () => {
  r = call(['dod-tags', '--qualify', 'API'], '# Epic\n\n- [ ] a — scope\n');
  assert.ok(!r.ok && /no ## Definition of Done/.test(r.err), r.err);
  r = call(['dod-tags', '--qualify', 'API', '--map-file', mapFile(['01 #10'])], section('- [ ] a — scope'));
  assert.ok(!r.ok && /--qualify and --map-file/.test(r.err), r.err);
  for (const bad of ['A, B', 'A (x)', 'A — B', '']) {
    r = call(['dod-tags', '--qualify', bad], section('- [ ] a — scope'));
    assert.ok(!r.ok && /--qualify/.test(r.err), `component "${bad}" refuses: ${r.err}`);
  }
});

// A checklist line with no tag, holding a CSI sequence and a bell, and the text a refusal prints of it.
const RAW = '[ ] \u001b[31mred\u001b[0m\u0007 untagged';
const FILTERED = ': [ ] red untagged';

test('A Markdown refusal prints a store line with no control character.', () => {
  r = call(['dod-tags'], section(`- ${RAW}`));
  assert.ok(!r.ok && r.err.endsWith(`- ${FILTERED.slice(2)}`), JSON.stringify(r.err));
  r = call(['dod-tags', '--map-file', mapFile(['01 \u0007#1 x'])], section('- [ ] x — 01'));
  assert.ok(!r.ok && r.err.endsWith('pair: 01 #1 x'), JSON.stringify(r.err));
});

test('An --adf refusal prints a store line with no control character.', () => {
  r = adf([], dod(p(RAW)));
  assert.ok(!r.ok && r.err.endsWith(FILTERED), JSON.stringify(r.err));
});
