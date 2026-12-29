'use strict';

// Suite for plugin/scripts/scope.js's `dod compare` verb: an anchor's owned Definition-of-Done lines compared with a run's
// dod.md, one verdict per line, and its refusals. The shared directory and `call` come from tests/scope-setup.js.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { call } = require('./scope-setup');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-dod-compare-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const body = (...lines) => ['# Epic', '', '## Definition of Done', '', ...lines, '', '## Non-goals', '', '- none', ''].join('\n');
const slices = (...pairs) => {
  const f = path.join(dir, `slices-${n++}.txt`);
  fs.writeFileSync(f, pairs.join('\n') + '\n');
  return f;
};
const SINGLE = slices('API-1 web');
const SHARED = slices('API-1 web', 'API-2 api');
// A run root whose dod.md holds `lines`; null writes none.
const runRoot = (lines) => {
  const root = path.join(dir, `run-${n++}`);
  fs.mkdirSync(root);
  if (lines) fs.writeFileSync(path.join(root, 'dod.md'), lines.join('\n') + '\n');
  return root;
};
const compare = (anchor, dodLines, { file = SINGLE, component = 'web' } = {}) =>
  call(['dod', 'compare', '--root', runRoot(dodLines), '--component', component, '--slices-file', file], anchor);
const verdicts = (r) => r.out.split('\n').filter(Boolean).map((l) => l.split('\t')[0]);

test('Backticks, an en dash, and bold text in an anchor line agree with the plain dod.md line.', () => {
  const r = compare(body('- [ ] the `code marks` hold – always, **bold** too — API-1'), ['- [ ] the code marks hold - always, bold too — API-1']);
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(verdicts(r), ['agree']);
});

test('A ticked box with note met: agrees with an unticked box with met:; a ticked box with no note differs.', () => {
  let r = compare(body('- [x] it holds — API-1 — met: done'), ['- [ ] it holds — API-1 — met: seen']);
  assert.deepStrictEqual(verdicts(r), ['agree']);
  r = compare(body('- [x] it holds — API-1'), ['- [ ] it holds — API-1 — met: seen']);
  assert.deepStrictEqual(verdicts(r), ['differs']);
});

test('A scope (web) anchor line pairs with a plain scope line under --component web, and a sibling line is never reported.', () => {
  const reach = 'Reachable: it answers';
  const risk = 'Release risk: none — rollback: nothing deploys';
  const r = compare(
    body(`- [ ] ${reach} — scope (web)`, `- [ ] ${risk} — scope (web)`, '- [ ] it reaches api — scope (api)', `- [ ] ${reach} api — scope (api)`, `- [ ] ${risk} api — scope (api)`),
    [`- [ ] ${reach} — scope`, `- [ ] ${risk} — scope`], { file: SHARED });
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(verdicts(r), ['agree', 'agree']);
  assert.ok(!/api/.test(r.out), 'a sibling line is never reported');
});

test('Two criteria normalising alike report ambiguous; an extra dod.md line and an unpaired anchor line are named.', () => {
  let r = compare(body('- [ ] a `b` — API-1', '- [ ] a b — API-1', '- [ ] lonely — API-1'), ['- [ ] a b — API-1', '- [ ] extra — API-1']);
  assert.deepStrictEqual(verdicts(r), ['ambiguous', 'ambiguous', 'unpaired anchor', 'unpaired dod.md']);
  r = compare(body('- [ ] a — API-1'), ['- [ ] a — API-1', '- [ ] a — API-1']);
  assert.deepStrictEqual(verdicts(r), ['ambiguous']);
});

test('A missing, unreadable, or criterion-less dod.md refuses with exit 2 and no dod.md; nothing prints.', () => {
  const anchor = body('- [ ] it holds — API-1');
  for (const root of [runRoot(null), runRoot([]), runRoot(['no criteria here'])]) {
    const r = call(['dod', 'compare', '--root', root, '--component', 'web', '--slices-file', SINGLE], anchor);
    assert.ok(!r.ok);
    assert.strictEqual(r.err, 'no dod.md');
    assert.strictEqual(r.exitCode, 2);
    assert.strictEqual(r.out, '');
  }
  const dirRoot = runRoot(null);
  fs.mkdirSync(path.join(dirRoot, 'dod.md'));
  const r = call(['dod', 'compare', '--root', dirRoot, '--component', 'web', '--slices-file', SINGLE], anchor);
  assert.strictEqual(r.err, 'no dod.md');
  assert.strictEqual(r.exitCode, 2);
  assert.strictEqual(r.out, '');
});

test('A foreign scope or docs qualifier stays as written, so it pairs with no plain line; the run\'s own qualifier reads plain.', () => {
  let r = compare(body('- [ ] it holds — scope (web)'), ['- [ ] it holds — scope (api)']);
  assert.deepStrictEqual(verdicts(r), ['unpaired anchor', 'unpaired dod.md']);
  assert.match(r.out, /unpaired dod\.md\tscope \(api\)\t/);
  r = compare(body('- [ ] it holds — docs (web)'), ['- [ ] it holds — docs']);
  assert.deepStrictEqual(verdicts(r), ['agree']);
});

test('Two dod.md lines that normalise alike are ambiguous even when no anchor line pairs them.', () => {
  const r = compare(body('- [ ] other — API-1'), ['- [ ] a x — API-1', '- [ ] a `x` — API-1']);
  assert.deepStrictEqual(verdicts(r), ['unpaired anchor', 'ambiguous', 'ambiguous']);
});

test('A verdict line carries no control character from the tag or the criterion.', () => {
  const r = compare(body('- [ ] a \u001b[31mred — scope (web)'), ['- [ ] b — scope (\u001b[31mred)']);
  assert.ok(r.ok, r.err);
  assert.strictEqual(r.out, 'unpaired anchor\tscope\ta red\nunpaired dod.md\tscope (\\u{1b}[31mred)\tb');
});

test('A bad slices file refuses in dod compare\'s wording.', () => {
  const bad = slices('not a pair');
  const r = compare(body('- [ ] a — API-1'), ['- [ ] a — API-1'], { file: bad });
  assert.ok(!r.ok);
  assert.match(r.err, /^dod compare refused the slices file:/);
});

test('A missing or wrong dod subcommand refuses with exit 1 and names the subcommand.', () => {
  for (const args of [['dod'], ['dod', 'nope']]) {
    const r = call(args, '');
    assert.ok(!r.ok);
    assert.match(r.err, /^dod takes the subcommand compare, not "/);
  }
});

test('An anchor refusal dod-own would make exits 1 with dod-own\'s lines and prints no verdict.', () => {
  const r = compare(body('- [ ] nobody owns me'), ['- [ ] nobody owns me'], { file: SHARED });
  assert.ok(!r.ok);
  assert.strictEqual(r.exitCode, undefined);
  assert.match(r.err, /dod-own refused:\nuntagged line: - \[ \] nobody owns me — fix: /);
  assert.strictEqual(r.out, '');
});

test('A verdict line shows an invisible character of a tag as an escape.', () => {
  const r = compare(body('- [ ] a — scope (web)'), ['- [ ] b — scope (r\u200bd)']);
  assert.ok(r.ok, r.err);
  assert.ok(r.out.includes('unpaired dod.md\tscope (r\\u{200b}d)\tb'), r.out);
});
