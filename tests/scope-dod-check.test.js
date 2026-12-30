'use strict';

// Suite for plugin/scripts/scope.js's `dod-check` verb: an anchor body's Absorbs line against its
// `(triage <ref>)` citations, its `Reachable:` criterion, and its `Release risk:` categories (ADR 0233,
// INV-0189, INV-0137), and, with a slices map holding several components, each line's owner on a shared anchor
// (ADR 0311, INV-0233), and, with --plan, its one Structural line (ADR 0331). The shared directory and `call` come from tests/scope-setup.js.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { call } = require('./scope-setup');

// A well-formed Definition of Done: one Reachable criterion and the shared release-risk form.
const REACHABLE = '- [ ] Reachable: `/superdev:plan` runs it — 01';
const RISK = '- [ ] Release risk: none — rollback, deploy-window data compatibility, production visibility: nothing deploys; consumer compatibility: below 1.0.0 — scope';
const body = (absorbs, ...criteria) =>
  ['# Epic', '', 'Intro prose.', '', '## Definition of Done', '', ...criteria, REACHABLE, RISK, '', '## Non-goals', '', '- none', '', ...(absorbs === null ? [] : [`**Absorbs:** ${absorbs}`, ''])].join('\n');
const refusal = (r) => {
  assert.ok(!r.ok, 'dod-check refuses');
  return r.err.split('\n').slice(1);
};

let r;

test('A well-formed anchor passes with no output.', () => {
  r = call(['dod-check'], body('#158', '- [ ] Closes the gap (triage #158) — 01'));
  assert.ok(r.ok, 'a well-formed anchor passes: ' + (r.err || ''));
  assert.strictEqual(r.out, '', 'a pass prints nothing');
});

test('The #164 shape: #158 is absorbed but appears only in a prose Source: sentence.', () => {
  r = call(['dod-check'], body('#158', '- [ ] Closes the gap — 01').replace('Intro prose.', 'Source: triage #158 (triage #158).'));
  assert.deepStrictEqual(refusal(r), ['Absorbs entry #158 is cited by no criterion']);
  assert.match(r.err, /^dod-check refused:/, 'the refusal opens with its header');
});

test('An unabsorbed citation, a citation with no Absorbs line, and a record cited by two criteria.', () => {
  r = call(['dod-check'], body('#1', '- [ ] a (triage #1) — 01', '- [ ] b (triage #2) — 01'));
  assert.deepStrictEqual(refusal(r), ['citation (triage #2) names no Absorbs entry']);
  r = call(['dod-check'], body(null, '- [ ] a (triage #2) — 01'));
  assert.deepStrictEqual(refusal(r), ['citation (triage #2) with no Absorbs line']);
  r = call(['dod-check'], body('#1', '- [ ] a (triage #1) — 01', '- [ ] b (triage #1) — 01'));
  assert.deepStrictEqual(refusal(r), ['#1 is cited by 2 criteria']);
});

test('Two citations in one criterion, and one record cited twice in one criterion, pass.', () => {
  r = call(['dod-check'], body('#1, #2', '- [ ] a (triage #1) and (triage #2), again (triage #1) — 01'));
  assert.ok(r.ok, 'several citations in one criterion pass: ' + (r.err || ''));
});

test('Prose, a fence, an inline code span, a verdict note, and a tag count for nothing.', () => {
  const shaped = [
    '# Epic',
    '',
    'Prose (triage #1), Reachable: and rollback, consumer compatibility.',
    '',
    '## Definition of Done',
    '',
    '```',
    '- [ ] fenced (triage #1)',
    '- [ ] Reachable: fenced',
    '```',
    '- [ ] code `(triage #1)` and `Reachable:` — 01',
    '- [ ] `Reachable:` led by a code span — 01',
    '- [x] judged — 01 — met: (triage #1) Reachable: seen',
    '- [ ] tagged — #1',
    '- [ ] Release risk: rollback, production visibility — scope',
    '- [ ] noted — 01 — accepted: deploy-window data compatibility',
    '',
    '**Absorbs:** #1',
    '',
  ].join('\n');
  r = call(['dod-check'], shaped);
  assert.deepStrictEqual(refusal(r), [
    'Absorbs entry #1 is cited by no criterion',
    'no criterion begins with Reachable:',
    'no Release risk: criterion names deploy-window data compatibility',
    'no Release risk: criterion names consumer compatibility',
  ]);
  assert.doesNotMatch(r.err, /judged|tagged|noted|Prose|fenced/, 'a problem line quotes no other body text');
});

test('The Absorbs line: the first unfenced one, malformed entries ignored, a repeat counted once, both notations.', () => {
  const fencedFirst = body('#1, foo, #1, PROJ-7, 12', '- [ ] a (triage #1) (triage PROJ-7) — 01').replace(
    'Intro prose.',
    '```\n**Absorbs:** #9\n```'
  );
  r = call(['dod-check'], fencedFirst + '\n**Absorbs:** #5\n');
  assert.ok(r.ok, 'the first unfenced Absorbs line counts, malformed entries ignored, a repeat once: ' + (r.err || ''));
  r = call(['dod-check'], body('PROJ-7', '- [ ] a — 01'));
  assert.deepStrictEqual(refusal(r), ['Absorbs entry PROJ-7 is cited by no criterion']);
});

test('No Reachable criterion, and each unnamed release-risk category, on its own line.', () => {
  const bare = ['## Definition of Done', '', '- [ ] Release risk: rollback — scope', '- [ ] work — 01', ''].join('\n');
  r = call(['dod-check'], bare);
  assert.deepStrictEqual(refusal(r), [
    'no criterion begins with Reachable:',
    'no Release risk: criterion names deploy-window data compatibility',
    'no Release risk: criterion names consumer compatibility',
    'no Release risk: criterion names production visibility',
  ]);
});

test('A lone-slice body with no Definition of Done heading is read whole; a judged anchor by its criterion text.', () => {
  const lone = ['## Acceptance', '', '- [x] fixed (triage #4) — met: seen', REACHABLE.replace('- [ ]', '- [x]') + ' — met: ok', RISK, '', '**Absorbs:** #4', ''].join('\n');
  r = call(['dod-check'], lone);
  assert.ok(r.ok, 'a lone-slice judged body passes: ' + (r.err || ''));
});

test('Every problem in one run; CRLF reads like LF; an empty body refuses.', () => {
  const many = ['## Definition of Done', '', '- [ ] a (triage #2) — 01', '- [ ] b (triage #2) — 01', '', '**Absorbs:** #1', ''].join('\n');
  const lf = call(['dod-check'], many);
  assert.deepStrictEqual(refusal(lf), [
    'Absorbs entry #1 is cited by no criterion',
    'citation (triage #2) names no Absorbs entry',
    '#2 is cited by 2 criteria',
    'no criterion begins with Reachable:',
    'no Release risk: criterion names rollback',
    'no Release risk: criterion names deploy-window data compatibility',
    'no Release risk: criterion names consumer compatibility',
    'no Release risk: criterion names production visibility',
  ]);
  const crlf = call(['dod-check'], many.replace(/\n/g, '\r\n'));
  assert.strictEqual(crlf.err, lf.err, 'CRLF reads like LF');
  r = call(['dod-check'], body('#158', '- [ ] Closes the gap (triage #158) — 01').replace(/\n/g, '\r\n'));
  assert.ok(r.ok, 'a CRLF well-formed body passes: ' + (r.err || ''));
  for (const empty of ['', '  \n\t\n']) {
    r = call(['dod-check'], empty);
    assert.ok(!r.ok, 'an empty body refuses');
    assert.match(r.err, /dod-check refused: the input is empty/);
  }
});

test('An unterminated fenced code block refuses, checking nothing: no problem line, though the body has problems.', () => {
  r = call(['dod-check'], ['## Definition of Done', '', '- [ ] a (triage #2) — 01', '', '```', 'unclosed'].join('\n'));
  assert.ok(!r.ok, 'an unclosed fence refuses');
  assert.match(r.err, /unterminated fenced code block/);
  assert.doesNotMatch(r.err, /dod-check refused|Reachable|Release risk|triage/, 'no problem line is checked');
});

test('A body whose only fence closer is tab-indented is unterminated.', () => {
  r = call(['dod-check'], ['## Definition of Done', '', '- [ ] a (triage #2) — 01', '', '```', 'x', '\t```'].join('\n'));
  assert.ok(!r.ok && /unterminated fenced code block/.test(r.err), 'a tab-indented closer refuses');
});

test('A citation quoted inside an untagged line\'s note is no citation: the line reads at its own shortest ` — <verdict>: ` boundary, so the note\'s look-alike ` — 3 — met: ` never widens the criterion.', () => {
  r = call(['dod-check'], body(null, '- [ ] Retries are capped — not met: earlier note read "x (triage #9) — 3 — met: y"'));
  assert.ok(r.ok, 'a citation inside a note is no citation: ' + (r.err || ''));
  assert.strictEqual(r.out, '');
});


test('A malformed qualified tag is refused with its line named; a well-formed one passes.', () => {
  for (const bad of ['scope ()', 'scope (A, B)', 'scope (A (x))']) {
    r = call(['dod-check'], body(null, `- [ ] it holds — ${bad}`));
    assert.deepStrictEqual(refusal(r), [`malformed qualified tag "${bad}": - [ ] it holds — ${bad}`]);
  }
  r = call(['dod-check'], body(null, '- [ ] it holds — docs () — met: seen'));
  assert.deepStrictEqual(refusal(r), ['malformed qualified tag "docs ()": - [ ] it holds — docs () — met: seen']);
  r = call(['dod-check'], body(null, '- [ ] it holds — scope (Billing API)').replace(' — scope\n', ' — scope (Billing API)\n'));
  assert.ok(r.ok, 'a body tagged scope (Billing API) passes: ' + (r.err || ''));
});

// The --plan cases (ADR 0331): a well-formed body with each Structural line given after the Non-goals section.
const planBody = (...lines) => [body(null), ...lines, ''].join('\n');
const plan = (text, ...more) => call(['dod-check', '--plan', ...more], text);

test('With --plan, one well-formed Structural line, yes or no, outside the checklist passes.', () => {
  for (const line of ['**Structural:** no — dod-check gains a flag', '**Structural:** yes — a new seam']) {
    r = plan(planBody(line));
    assert.ok(r.ok && r.out === '', `${line} passes: ` + (r.err || ''));
  }
});

const NO_LINE = 'no Structural line: add "**Structural:** yes — <reason>" or "**Structural:** no — <reason>"';

test('With --plan, no Structural line, or one only a checklist item carries, is refused beside every other problem.', () => {
  assert.deepStrictEqual(refusal(plan(planBody())), [NO_LINE]);
  assert.deepStrictEqual(refusal(plan(planBody().replace(RISK, `${RISK}\n- [ ] **Structural:** no — a reason`))), [NO_LINE]);
  assert.deepStrictEqual(refusal(plan(planBody('**Absorbs:** #4'))), ['Absorbs entry #4 is cited by no criterion', NO_LINE]);
  r = plan(planBody().replace(RISK, `${RISK}\n**Structural:** no — inside the section range`));
  assert.ok(r.ok, 'a plain line inside the Definition of Done section range counts: ' + (r.err || ''));
});

test('With --plan, two Structural lines, or a malformed verdict, separator, or reason, are refused naming the line and the form.', () => {
  assert.deepStrictEqual(refusal(plan(planBody('**Structural:** no — a', '**Structural:** yes — b'))), ['2 Structural lines: keep exactly one']);
  const form = 'accepted form "**Structural:** yes — <reason>" or "**Structural:** no — <reason>"';
  for (const bad of ['**Structural:** Yes — a reason', '**Structural:** no - a reason', '**Structural:** no – a reason', '**Structural:** no — ', '**Structural:** no —   ', '**Structural:** no — <reason>', '**Structural:** no — <reason> TBD', '**Structural:** maybe — a reason', '**Structural:** no']) {
    assert.deepStrictEqual(refusal(plan(planBody(bad))), [`malformed Structural line: ${bad.trim()} — ${form}`], bad);
  }
});

test('With --plan, a label only inside a fence, an inline code span, or mid-line satisfies nothing; CRLF reads like LF.', () => {
  for (const hidden of ['```\n**Structural:** no — fenced\n```', '`**Structural:** no — spanned`', 'Prose names **Structural:** no — mid-line']) {
    assert.deepStrictEqual(refusal(plan(planBody(hidden))), [NO_LINE], hidden);
  }
  r = plan(planBody('**Structural:** no — a reason').replace(/\n/g, '\r\n'));
  assert.ok(r.ok, 'a CRLF body reads as LF: ' + (r.err || ''));
});

test('Without --plan, a review-scope-shaped body with no Structural line passes as before.', () => {
  r = call(['dod-check'], body('#158', '- [ ] Closes the gap (triage #158) — 01'));
  assert.ok(r.ok && r.out === '', 'no --plan reads no Structural line: ' + (r.err || ''));
});

test('With --plan and a shared map, one plain Structural line passes and none is refused; --plan in any position, a repeated --plan refused, --plan=x unknown.', () => {
  const sharedBody = shared('- [ ] it serves — 01');
  r = call(['dod-check', '--slices-file', SHARED, '--plan'], sharedBody + '\n**Structural:** no — one plain line\n');
  assert.ok(r.ok, 'a shared anchor passes with one plain line: ' + (r.err || ''));
  assert.deepStrictEqual(refusal(plan(sharedBody, '--slices-file', SHARED)), [NO_LINE]);
  r = plan(planBody('**Structural:** no — a'), '--plan');
  assert.ok(!r.ok && /dod-check takes no argument "--plan"/.test(r.err), r.err);
  r = call(['dod-check', '--plan=yes'], planBody('**Structural:** no — a'));
  assert.ok(!r.ok && /dod-check takes no argument "--plan=yes"/.test(r.err), r.err);
});

// The shared-map cases (ADR 0311): a slices map and an edges file written into this suite's own directory.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-dod-check-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let fileCount = 0;
const file = (...lines) => {
  const f = path.join(dir, `f-${fileCount++}.txt`);
  fs.writeFileSync(f, lines.join('\n') + '\n');
  return f;
};
const check = (text, slices, edges) =>
  call(['dod-check', ...(slices ? ['--slices-file', slices] : []), ...(edges ? ['--edges-file', edges] : [])], text);

test('An unknown argument, and --edges-file without --slices-file, are refused.', () => {
  r = call(['dod-check', '--bogus'], body(null));
  assert.ok(!r.ok && /dod-check takes no argument "--bogus"/.test(r.err), r.err);
  r = check(body(null), undefined, file('01 02'));
  assert.ok(!r.ok && /dod-check needs --slices-file with --edges-file/.test(r.err), r.err);
});

test('A one-component map checks exactly what no map checks.', () => {
  const one = file('01 API', '#7 API');
  r = check(body('#158', '- [ ] Closes the gap (triage #158) — 01'), one);
  assert.ok(r.ok && r.out === '', 'a one-component map passes a well-formed body: ' + (r.err || ''));
  r = check(body('#158', '- [ ] Closes the gap — 01'), one);
  assert.deepStrictEqual(refusal(r), ['Absorbs entry #158 is cited by no criterion']);
});

// A shared anchor of API (01, 02) and Web (03, #7), each owning its own Reachable: and four-category Release risk: line.
const SHARED = file('01 API', '02 API', '03 Web', '#7 Web');
const own = (c) => [
  `- [ ] Reachable: ${c} answers — scope (${c})`,
  `- [ ] Release risk: rollback none; deploy-window data compatibility none; consumer compatibility none; production visibility none — scope (${c})`,
];
const shared = (...criteria) => ['# Epic', '', '## Definition of Done', '', ...criteria, ...own('API'), ...own('Web'), '', '## Non-goals', ''].join('\n');

test('On a shared map every line whose owner cannot be told is refused, naming it and its fix.', () => {
  r = check(shared('- [ ] it serves — 01, 02', '- [ ] it shows — #7', '- [ ] the guide — docs (Web)'), SHARED);
  assert.ok(r.ok && r.out === '', 'a shared body whose owners are all clear passes: ' + (r.err || ''));
  const cases = [
    ['- [ ] nobody owns me', 'untagged line: - [ ] nobody owns me — fix: '],
    ['- [ ] it holds — scope', 'plain scope tag: - [ ] it holds — scope — fix: '],
    ['- [ ] the guide — docs', 'plain docs tag: - [ ] the guide — docs — fix: '],
    ['- [ ] elsewhere — scope (Mobile)', 'scope (Mobile) names a component no slice carries: - [ ] elsewhere — scope (Mobile) — fix: '],
    ['- [ ] lost — 09', 'tag names 09, which no slice under the anchor is: - [ ] lost — 09 — fix: '],
  ];
  for (const [line, problem] of cases) {
    r = check(shared(line), SHARED);
    const lines = refusal(r);
    assert.strictEqual(lines.length, 1, `${line} gives one problem: ${r.err}`);
    assert.ok(lines[0].startsWith(problem), `${line} names its problem: ${r.err}`);
  }
});

test('On a shared map each component owns its own Reachable: line and Release risk: lines naming all four categories.', () => {
  const noWebReach = ['# Epic', '', '## Definition of Done', '', ...own('API'), own('Web')[1], ''].join('\n');
  assert.deepStrictEqual(refusal(check(noWebReach, SHARED)), ['Web owns no Reachable: line — fix: add one tagged with its slices or scope (Web)']);
  const thinRisk = ['# Epic', '', '## Definition of Done', '', ...own('API'), own('Web')[0], '- [ ] Release risk: rollback none — 03', ''].join('\n');
  assert.deepStrictEqual(refusal(check(thinRisk, SHARED)), [
    'no Release risk: line Web owns names deploy-window data compatibility',
    'no Release risk: line Web owns names consumer compatibility',
    'no Release risk: line Web owns names production visibility',
  ]);
  r = check(shared('- [ ] it serves — 01').replace('## Definition of Done', '## Acceptance'), SHARED);
  assert.ok(!r.ok && /dod-check refused: the body carries no ## Definition of Done section/.test(r.err), r.err);
});

// Four components: API (01, 02), Web (03, #7), Mobile (05), Ops (08), Infra (09), each owning its own lines.
const WIDE = file('01 API', '02 API', '03 Web', '#7 Web', '05 Mobile', '08 Ops', '09 Infra');
const wide = (...criteria) =>
  ['## Definition of Done', '', ...criteria, ...['API', 'Web', 'Mobile', 'Ops', 'Infra'].flatMap(own), ''].join('\n');
const ownerOfLine = (line, ...edges) => refusal(check(wide(line), WIDE, file(...edges)));

test('A line naming several components\' slices names the integrating repository reached through gates.', () => {
  const both = '- [ ] it works end to end — 01, 03';
  assert.deepStrictEqual(ownerOfLine(both, '03 01 gate'), [`tag names slices of API and Web: ${both} — fix: owner Web: tag it with 03`]);
  const hop = '- [ ] it works end to end — 02, #7';
  assert.deepStrictEqual(ownerOfLine(hop, '#7 03', '03 01 gate'), [`tag names slices of API and Web: ${hop} — fix: owner Web: tag it with #7`]);
  const chain = '- [ ] the three work together — 01, 03, 05';
  assert.deepStrictEqual(ownerOfLine(chain, '03 01 gate', '05 #7 gate'), [`tag names slices of API and Web and Mobile: ${chain} — fix: owner Mobile: tag it with 05`]);
  assert.deepStrictEqual(ownerOfLine(both, '03 01 gate', '08 09 gate', '09 08 gate'), [`tag names slices of API and Web: ${both} — fix: owner Web: tag it with 03`],
    'a gate cycle among components the line does not tag leaves the owner unchanged');
});

test('Unmarked cross-component edges, or a gate cycle among the tagged components, name ask the operator.', () => {
  const both = '- [ ] it works end to end — 01, 03';
  const ask = [`tag names slices of API and Web: ${both} — fix: ask the operator: mark a gate, or name the owner`];
  assert.deepStrictEqual(ownerOfLine(both, '03 01'), ask);
  assert.deepStrictEqual(ownerOfLine(both, '03 01 gate', '01 #7 gate'), ask);
});

test('On a headed body and a store-reference map, dod-check accepts exactly what dod-own accepts for every component.', () => {
  const refs = file('API-1 API', 'API-2 API', 'WEB-1 Web');
  const reach = (c) => `- [ ] Reachable: ${c} answers — scope (${c})`;
  const risk = (c) => `- [ ] Release risk: rollback none; deploy-window data compatibility none; consumer compatibility none; production visibility none — scope (${c})`;
  const bodies = [
    [reach('API'), risk('API'), reach('Web'), risk('Web'), '- [ ] it serves — API-1, API-2', '- [x] it shows — WEB-1 — met: seen'],
    [reach('API'), risk('API'), reach('Web'), risk('Web'), '- [ ] both — API-1, WEB-1'],
    [reach('API'), risk('API'), reach('Web'), risk('Web'), '- [ ] early — 01'],
    [reach('API'), risk('API'), reach('Web'), risk('Web'), '- [ ] it holds — scope'],
    [reach('API'), risk('API'), reach('Web'), risk('Web'), '- [ ] nobody owns me'],
    [reach('API'), risk('API'), reach('Web'), risk('Web'), '- [ ] elsewhere — docs (Mobile)'],
    [reach('API'), risk('API'), risk('Web')],
    [reach('API'), reach('Web'), risk('Web')],
    ['- [ ] `x` Reachable: led by a span — scope (API)', risk('API'), reach('Web'), risk('Web')],
  ];
  for (const lines of bodies) {
    const text = ['# Epic', '', '## Definition of Done', '', ...lines, ''].join('\n');
    const checked = check(text, refs).ok;
    const owned = ['API', 'Web'].every((c) => call(['dod-own', '--component', c, '--slices-file', refs], text).ok);
    assert.strictEqual(checked, owned, `dod-check ${checked ? 'accepts' : 'refuses'} and dod-own ${owned ? 'accepts' : 'refuses'}: ${lines.join(' | ')}`);
  }
});

test('A malformed map or edges line, a repeated key or pair, an unknown edge key, and a same-component gate edge are refused.', () => {
  const cases = [
    [file('01 API', 'nonsense'), undefined, 'refused the slices file:\nnot a "<key> <component>" pair: nonsense'],
    [file('01 API', 'x-1 Web'), undefined, 'not a "<key> <component>" pair: x-1 Web'],
    [file('01 API', '01 API'), undefined, 'key 01 listed twice: 01 API'],
    [file('01 API', '01 Web'), undefined, 'key 01 listed twice, under two components: 01 Web'],
    [SHARED, file('01'), 'refused the edges file:\nnot a "<from> <to>" or "<from> <to> gate" line: 01'],
    [SHARED, file('03 01 gated'), 'not a "<from> <to>" or "<from> <to> gate" line: 03 01 gated'],
    [SHARED, file('03 01', '03 01 gate'), 'edge 03 01 listed twice: 03 01 gate'],
    [SHARED, file('03 01 gate', '03 01 gate'), 'edge 03 01 listed twice: 03 01 gate'],
    [SHARED, file('03 99'), 'edge names 99, which the slices map lacks: 03 99'],
    [SHARED, file('02 01 gate'), 'gate edge within one component API: 02 01 gate'],
  ];
  for (const [slices, edges, message] of cases) {
    r = check(shared('- [ ] it serves — 01'), slices, edges);
    assert.ok(!r.ok && r.err.includes(message), `refuses with "${message}": ${r.err}`);
  }
});

test('A refusal prints a store line with no control character, on a lone and on a shared anchor.', () => {
  const raw = '- [ ] \u001b[31mred\u001b[0m\u0007 — scope ()';
  r = call(['dod-check'], body(null, raw));
  assert.deepStrictEqual(refusal(r), ['malformed qualified tag "scope ()": - [ ] red — scope ()']);
  const slices = path.join(os.tmpdir(), `dod-check-raw-${process.pid}.txt`);
  fs.writeFileSync(slices, '1 API\n2 Web\n');
  try {
    r = call(['dod-check', '--slices-file', slices], body(null, raw, '- [ ] \u001b[31muntagged\u0007'));
    for (const line of refusal(r)) assert.ok(!/[\u0000-\u001f]/.test(line), JSON.stringify(line));
    assert.ok(r.err.includes('malformed qualified tag "scope ()": - [ ] red — scope ()') && r.err.includes('untagged line: - [ ] untagged — fix: '), JSON.stringify(r.err));
  } finally {
    fs.rmSync(slices);
  }
});

test('An edges-file refusal prints the line with no control character.', () => {
  r = check(body(null), file('01 API'), file('\u001b[31mbroken\u001b[0m\u0007'));
  assert.ok(!r.ok && r.err.includes('not a "<from> <to>" or "<from> <to> gate" line: broken'), JSON.stringify(r.err));
  assert.ok(!/[\u001b\u0007]/.test(r.err), JSON.stringify(r.err));
});
