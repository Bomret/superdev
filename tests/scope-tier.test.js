'use strict';

// Suite for plugin/scripts/scope.js's `tier` and `tier set` verbs (INV-0055, INV-0056): the recorded tier with its reason, what makes
// it `unknown`, and the simplicity skip, read from the ledger's tier record and its slice rows. Every case writes its own ledger in one
// temporary directory.

const { test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { call } = require('./scope-setup');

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
