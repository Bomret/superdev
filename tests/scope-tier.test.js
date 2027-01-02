'use strict';

// Suite for plugin/scripts/scope.js's `tier` and `tier set` verbs (INV-0055, INV-0056): the recorded tier with its reason, what makes
// it `unknown`, the simplicity skip, read from the ledger's tier record and its slice rows, and the slices built at lite, which `slice` and
// `tier set` name. Every case writes its own ledger in one temporary directory, the one over `init` in the shared one.

const { test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { call, RANGE, scopeRoot, writeDod } = require('./scope-setup');

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-tier-')));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const TABLE = ['| id | issue | title | type | depends-on | status | range |', '|----|-------|-------|------|------------|--------|-------|'];
const FULL = '**Tier:** full — one slice rewrites the login';
const LITE = '**Tier:** lite — small slices in one module';
const B = ['behavior'];
let n = 0;
// A run root whose ledger holds the `tiers` lines and the given `[type, status]` rows (a string is one raw row line).
const rootWith = (tiers, rows) => {
  const root = path.join(dir, 'run' + n++);
  fs.mkdirSync(root);
  const body = rows.map((r, i) => (typeof r === 'string' ? r : `| ${String(i + 1).padStart(2, '0')} | #${i + 1} | t${i + 1} | ${r[0]} | — | ${r[1] || 'todo'} | — |`));
  fs.writeFileSync(path.join(root, 'ledger.md'), ['# Run state', '', '**Stage:** implementing', ...tiers, '', ...TABLE, ...body, ''].join('\n'));
  return root;
};
const ok = (root, ...argv) => {
  const r = call([...argv, '--root', root]);
  assert.ok(r.ok, `${argv.join(' ')} should not refuse: ${r.err}`);
  return r.out;
};
const tier = (tiers, rows) => ok(rootWith(tiers, rows), 'tier').split('\n');
const ledger = (root) => fs.readFileSync(path.join(root, 'ledger.md'), 'utf8');
const records = (root) => ledger(root).split('\n').filter((l) => l.startsWith('**Tier:**'));

test('tier set records each tier with its reason, and tier, get tier, and state show it.', () => {
  for (const value of ['lite', 'full']) {
    const root = rootWith([], [B, B]);
    ok(root, 'tier', 'set', value, '--reason', 'one slice rewrites the login');
    assert.deepStrictEqual(records(root), [`**Tier:** ${value} — one slice rewrites the login`]);
    assert.deepStrictEqual(ok(root, 'tier').split('\n'), [`tier: ${value}`, `simplicity: ${value === 'full' ? 'skip' : 'dispatch'}`, 'reason: one slice rewrites the login']);
    assert.strictEqual(ok(root, 'get', 'tier'), `${value} — one slice rewrites the login`);
    assert.ok(ok(root, 'state').split('\n').includes(`tier: ${value} — one slice rewrites the login`));
  }
});

test('tier set refuses another value, a missing, empty, or blank reason, a reason with a line break, a stray argument, and lite over a recorded full, and changes nothing.', () => {
  const root = rootWith([FULL], [B]);
  const before = ledger(root);
  for (const argv of [
    ['medium', '--reason', 'r'], ['Full', '--reason', 'r'], ['unknown', '--reason', 'r'], ['unjudged', '--reason', 'r'], ['--reason', 'r'],
    ['full'], ['full', '--reason'], ['full', '--reason', ''], ['full', '--reason', ' \t'], ['full', '--reason', '\u200b'],
    ...['\n', '\r', '\u2028', '\u2029'].map((br) => ['full', '--reason', `a${br}b`]),
    ['full', 'extra', '--reason', 'r'],
    ['lite', '--reason', 'small slices'],
  ]) {
    assert.ok(!call(['tier', 'set', ...argv, '--root', root]).ok, JSON.stringify(argv));
    assert.strictEqual(ledger(root), before, JSON.stringify(argv));
  }
});

test('tier set gives a recorded tier a new reason and moves lite to full, on the one line.', () => {
  const root = rootWith([LITE], [B]);
  for (const value of ['lite', 'full', 'full']) {
    ok(root, 'tier', 'set', value, '--reason', 'judged again');
    assert.deepStrictEqual(records(root), [`**Tier:** ${value} — judged again`]);
  }
});

// Each record no reader can take, with the cause `tier` names.
const DAMAGED = [
  [['**Tier:**'], /unreadable tier record/],
  [['**Tier:** lite'], /unreadable tier record: lite/],
  [['**Tier:** lite — '], /unreadable tier record/],
  [['**Tier:** lite - small slices'], /unreadable tier record/],
  [['**Tier:** Lite — small slices'], /unreadable tier record/],
  [['**Tier:** medium — small slices'], /unreadable tier record: medium/],
  [['**Tier:** lite — small\u2028slices'], /unreadable tier record: lite — smallslices/],
  [['**Tier:** lite — \u200b'], /unreadable tier record/],
  [[LITE, LITE], /2 tier records/],
  [[LITE, FULL], /2 tier records/],
];

test('A ledger with no record, a malformed one, or two is unknown, and tier names the cause.', () => {
  for (const [lines, cause] of [[[], /no tier record/], ...DAMAGED]) {
    const root = rootWith(lines, [B, B]);
    const out = ok(root, 'tier').split('\n');
    assert.deepStrictEqual(out.slice(0, 2), ['tier: unknown', 'simplicity: dispatch'], lines.join());
    assert.match(out[2], cause);
    assert.strictEqual(out.length, 3);
    if (lines.length) assert.match(ok(root, 'get', 'tier'), /^unknown — /);
    else assert.strictEqual(ok(root, 'get', 'tier'), 'absent');
  }
});

test('tier set leaves one clean record in place of a malformed or a doubled one.', () => {
  for (const [lines] of DAMAGED) {
    const root = rootWith([...lines, '**Docs:** inline'], [B]);
    const rest = ledger(root).split('\n').filter((l) => !l.startsWith('**Tier:**'));
    ok(root, 'tier', 'set', 'full', '--reason', 'judged again');
    assert.deepStrictEqual(records(root), ['**Tier:** full — judged again'], lines.join());
    assert.deepStrictEqual(ledger(root).split('\n').filter((l) => !l.startsWith('**Tier:**')), rest);
  }
});

test('tier set refuses lite over a malformed or a doubled record of which one line reads full, and takes it over any other.', () => {
  for (const lines of [[LITE, FULL], [FULL, LITE], ['**Tier:** full'], ['**Tier:** Full — big'], ['**Tier:** `full` - big']]) {
    const root = rootWith(lines, [B]);
    const before = ledger(root);
    assert.ok(!call(['tier', 'set', 'lite', '--reason', 'small slices', '--root', root]).ok, lines.join());
    assert.strictEqual(ledger(root), before);
  }
  for (const lines of [[LITE, LITE], ['**Tier:** lite - the full set is small'], ['**Tier:**']]) {
    const root = rootWith(lines, [B]);
    ok(root, 'tier', 'set', 'lite', '--reason', 'small slices');
    assert.deepStrictEqual(records(root), ['**Tier:** lite — small slices']);
  }
});

test('Two ledgers with the same rows print the tier each one records, whatever the number of slices.', () => {
  for (const rows of [[B], [B, B, B, B, B]]) {
    assert.strictEqual(tier([LITE], rows)[0], 'tier: lite');
    assert.strictEqual(tier([FULL], rows)[0], 'tier: full');
  }
});

test('The simplicity reviewer is skipped only on a full record whose every row is behavior, rows of every status included.', () => {
  assert.strictEqual(tier([FULL], [['behavior', 'merged'], B])[1], 'simplicity: skip');
  assert.strictEqual(tier([FULL], [B, ['mechanical', 'merged']])[1], 'simplicity: dispatch');
  assert.strictEqual(tier([FULL], [B, ['docs']])[1], 'simplicity: dispatch');
  assert.strictEqual(tier([LITE], [B, B, B, B])[1], 'simplicity: dispatch');
});

test('A full run of behavior slices alone that holds a slice built at lite gets the simplicity reviewer.', () => {
  const rows = [['behavior', 'merged'], B];
  assert.deepStrictEqual(tier([FULL, '**Built at lite:** 01'], rows).slice(0, 2), ['tier: full', 'simplicity: dispatch']);
  assert.deepStrictEqual(tier([FULL], rows).slice(0, 2), ['tier: full', 'simplicity: skip']);
});

test('Under a readable record, no rows, a malformed row, and a type outside the three are unknown, each naming its cause.', () => {
  for (const [rows, cause] of [
    [[], /no slice rows/],
    [[B, '| 05 | #5 | broken | behavior | — |'], /\| 05 \| #5 \| broken \| behavior \| — \|/],
    [[B, ['Behavior']], /slice 02 has type "Behavior"/],
    [[['feature']], /slice 01 has type "feature"/],
  ]) {
    const out = tier([FULL], rows);
    assert.deepStrictEqual(out.slice(0, 2), ['tier: unknown', 'simplicity: dispatch']);
    assert.match(out[2], cause);
  }
});

const built = (root) => ok(root, 'get', 'built-at-lite');

test('On a lite run a slice moved to in-progress, or straight to merged, is named once in the list, also after repeated writes.', () => {
  const root = rootWith([LITE], [B, B, B, B]);
  assert.strictEqual(built(root), 'absent');
  ok(root, 'slice', '02', 'blocked');
  assert.strictEqual(built(root), 'absent');
  for (const status of ['in-progress', 'in-progress', 'merged', 'merged']) {
    ok(root, 'slice', '03', status);
    assert.strictEqual(built(root), '03', status);
  }
  ok(root, 'slice', '01', 'merged', '--range', RANGE);
  assert.strictEqual(built(root), '03, 01');
  assert.deepStrictEqual(ledger(root).split('\n').filter((l) => l.startsWith('**Built at lite:**')), ['**Built at lite:** 03, 01']);
});

test('On a full run a slice write adds nothing, and a slice started at lite stays named once it merges.', () => {
  const root = rootWith([LITE], [B, B, B]);
  ok(root, 'slice', '01', 'in-progress');
  ok(root, 'tier', 'set', 'full', '--reason', 'the next slice is risky');
  for (const id of ['01', '02']) for (const status of ['in-progress', 'in-review', 'merged']) ok(root, 'slice', id, status);
  ok(root, 'slice', '03', 'merged');
  assert.strictEqual(built(root), '01');
});

test('A slice started at full and merged while the record reads lite is named.', () => {
  const root = rootWith([FULL], [B, B]);
  ok(root, 'slice', '01', 'in-progress');
  assert.strictEqual(built(root), 'absent');
  fs.writeFileSync(path.join(root, 'ledger.md'), ledger(root).replace(FULL, LITE));
  ok(root, 'slice', '01', 'merged');
  assert.strictEqual(built(root), '01');
});

test('A slice the store reported as merged at run init is not named, by a tier record or by a range it is given later.', () => {
  const root = writeDod(scopeRoot('store-merged'));
  const slices = [['01', 'merged'], ['02', 'todo']].map(([id, status]) => ({ id, issue: `#${id}`, title: 't', type: 'behavior', status }));
  assert.ok(call(['init', 'feat/store-merged', 'implementing'], JSON.stringify({ anchor: '#1 — a', slices })).ok);
  ok(root, 'tier', 'set', 'lite', '--reason', 'small slices');
  ok(root, 'slice', '01', 'merged', '--range', RANGE);
  assert.strictEqual(built(root), 'absent');
});

test('A tier record on a run with no readable one names each slice past todo, a merged row without a range excepted, and one over a readable record names none.', () => {
  const rows = ['todo', 'in-progress', 'in-review', 'blocked', 'merged'].map((status) => ['behavior', status]);
  rows.push(`| 06 | #6 | t6 | behavior | — | merged | ${RANGE} |`);
  for (const tiers of [[], ['**Tier:** full'], [LITE, LITE]]) {
    for (const value of ['lite', 'full']) {
      if (value === 'lite' && tiers.includes('**Tier:** full')) continue;
      const root = rootWith([...tiers, '**Built at lite:** 04'], rows);
      ok(root, 'tier', 'set', value, '--reason', 'judged again');
      assert.strictEqual(built(root), '04, 02, 03, 06', `${value} over ${tiers}`);
    }
  }
  for (const tiers of [[LITE], [FULL]]) {
    const root = rootWith(tiers, rows);
    ok(root, 'tier', 'set', 'full', '--reason', 'judged again');
    assert.strictEqual(built(root), 'absent', tiers.join());
  }
});

test('Refusals: no --root, a missing ledger, a stray argument.', () => {
  assert.ok(!call(['tier']).ok, 'tier needs --root');
  assert.ok(!call(['tier', '--root', path.join(dir, 'absent')]).ok, 'tier refuses a root with no ledger');
  assert.ok(!call(['tier', 'extra', '--root', rootWith([FULL], [B])]).ok);
});

test('tier writes nothing: the run root\'s files are byte-identical after a call.', () => {
  const root = rootWith([LITE], [B, B]);
  const snap = () => fs.readdirSync(root).map((f) => [f, fs.readFileSync(path.join(root, f), 'utf8')]);
  const before = snap();
  ok(root, 'tier');
  assert.deepStrictEqual(snap(), before, 'tier wrote no file in the run root');
});

test('A reason quoting a ledger cell or row prints no control or invisible character, and the tier still reads unknown.', () => {
  const EVIL = '\u001b[31m\u009b\u200b';
  for (const [rows, want] of [
    [[[`x${EVIL}y`]], 'slice 01 has type "xy"'],
    [[`| 0${EVIL}5 | #5 | broken |`], '| 05 | #5 | broken |'],
  ]) {
    const out = tier([FULL], rows);
    assert.strictEqual(out[0], 'tier: unknown');
    assert.ok(out[2].includes(want), JSON.stringify(out[2]));
    assert.ok(!/[\u0000-\u001f\u007f-\u009f\u200b]/.test(out[2]), JSON.stringify(out[2]));
  }
});

test('The reason shows an invisible character of a slice id as an escape.', () => {
  const root = rootWith([FULL], [['odd']]);
  fs.writeFileSync(path.join(root, 'ledger.md'), ledger(root).replace('| 01 |', '| 0\u200b1 |'));
  assert.ok(ok(root, 'tier').includes('slice 0\\u{200b}1 has type "odd"'));
});
