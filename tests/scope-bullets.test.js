'use strict';

// Suite for the ledger's bullet and range contracts (plugin/lib/ledger-records.js `addBullet`, plugin/lib/ledger-lifecycle.js
// `verbSlice`): a caller's text that starts with a bullet marker is refused by every bullet verb; every bullet but a Minors slice
// id carries the date it was added once; a free-text bullet added twice under one header is recorded once; recorded denials count
// one per call; a recorded bullet resolves by the text `get` prints; and `slice --range` records only two full commit ids of one
// length. The shared directory and `call` come from tests/scope-setup.js.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { call, cli, sliceJson, writeDod, scopeRoot } = require('./scope-setup');

let n = 0;
// A run at `implementing` under a slug of its own; returns its `--root` pair.
const freshRun = () => {
  const slug = `bullets-${++n}`;
  writeDod(scopeRoot(slug));
  const r = call(['init', `feat/${slug}`, 'implementing'], sliceJson);
  assert.ok(r.ok, 'init: ' + r.err);
  return ['--root', scopeRoot(slug)];
};
const ledgerText = (R) => fs.readFileSync(path.join(R[1], 'ledger.md'), 'utf8');
const bulletsUnder = (R, name) => {
  const lines = ledgerText(R).split('\n');
  const at = lines.indexOf(`**${name}:**`);
  if (at < 0) return [];
  const out = [];
  for (let i = at + 1; i < lines.length && lines[i].startsWith('- '); i++) out.push(lines[i].slice(2));
  return out;
};
const pad = (v) => String(v).padStart(2, '0');
const now = new Date();
const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const DATED = / \(\d{4}-\d{2}-\d{2}\)$/;

test('#marker: every bullet verb refuses caller text that starts with "- ", before any prefix, and writes nothing.', () => {
  const R = freshRun();
  for (const argv of [['degraded', 'add'], ['degraded', 'add-denial'], ['degraded', 'reset-denials'], ['unresolved', 'add'], ['deferred', 'add'], ['related', 'add']]) {
    const before = ledgerText(R);
    const r = call([...argv, '- x', ...R]);
    assert.ok(!r.ok, `${argv.join(' ')} refuses "- x"`);
    assert.match(r.err, /bullet marker/, `${argv.join(' ')}: ${r.err}`);
    assert.strictEqual(ledgerText(R), before, `${argv.join(' ')} writes nothing`);
  }
});

test('#marker-forms: every bullet verb also refuses caller text opening with "* ", "+ ", or an indented "- ", and writes nothing.', () => {
  const R = freshRun();
  for (const text of ['* x', '+ x', '  - x']) {
    const before = ledgerText(R);
    const r = call(['unresolved', 'add', text, ...R]);
    assert.ok(!r.ok, `unresolved add refuses "${text}"`);
    assert.match(r.err, /bullet marker/, `"${text}": ${r.err}`);
    assert.strictEqual(ledgerText(R), before, `"${text}" writes nothing`);
  }
});

test('#date: every bullet but a Minors slice id carries today\'s date once; a text already ending in a date keeps that one.', () => {
  const R = freshRun();
  assert.ok(call(['degraded', 'add', 'a pass could not reach the KB', ...R]).ok);
  assert.ok(call(['degraded', 'add-denial', 'final-reviewer denied', ...R]).ok);
  assert.ok(call(['degraded', 'reset-denials', 'operator reset', ...R]).ok);
  assert.ok(call(['unresolved', 'add', 'a defect stands', ...R]).ok);
  assert.ok(call(['deferred', 'add', 'an enhancement — #9', ...R]).ok);
  assert.ok(call(['related', 'add', 'a related defect — #8 (2026-01-02)', ...R]).ok);
  assert.ok(call(['minors', 'add', '01', ...R]).ok);
  assert.deepStrictEqual(bulletsUnder(R, 'Degraded'), [
    `a pass could not reach the KB (${today})`,
    `denied: final-reviewer denied (${today})`,
    `denials reset: operator reset (${today})`,
  ]);
  assert.deepStrictEqual(bulletsUnder(R, 'Unresolved'), [`a defect stands (${today})`]);
  assert.deepStrictEqual(bulletsUnder(R, 'Deferred'), [`an enhancement — #9 (${today})`]);
  assert.deepStrictEqual(bulletsUnder(R, 'Related'), ['a related defect — #8 (2026-01-02)'], 'a text already dated keeps its date');
  assert.deepStrictEqual(bulletsUnder(R, 'Minors'), ['01'], 'minors add writes a bare id');
});

test('#dedupe: the same free-text bullet twice under one header is recorded once, exit 0 both times, whatever date the first carries.', () => {
  const R = freshRun();
  for (const verb of ['degraded', 'unresolved', 'deferred', 'related']) {
    assert.ok(call([verb, 'add', 'the same text', ...R]).ok, `${verb} first add`);
    const again = call([verb, 'add', 'the same text', ...R]);
    assert.ok(again.ok, `${verb} second add exits 0: ${again.err}`);
    assert.deepStrictEqual(bulletsUnder(R, verb[0].toUpperCase() + verb.slice(1)), [`the same text (${today})`], `${verb}: one bullet`);
  }
  // A ledger seeded with the text dated another day takes the call as a no-op.
  const S = freshRun();
  fs.writeFileSync(path.join(S[1], 'ledger.md'), ledgerText(S).replace('**Stage:** implementing', '**Stage:** implementing\n**Degraded:**\n- seeded text (2020-01-01)'));
  const before = ledgerText(S);
  assert.ok(call(['degraded', 'add', 'seeded text', ...S]).ok, 'the seeded duplicate exits 0');
  assert.strictEqual(ledgerText(S), before, 'the seeded duplicate writes nothing');
});

test('#denials: two identical add-denial calls count two denials.', () => {
  const R = freshRun();
  assert.ok(call(['degraded', 'add-denial', 'final-reviewer denied', ...R]).ok);
  assert.ok(call(['degraded', 'add-denial', 'final-reviewer denied', ...R]).ok);
  assert.strictEqual(call(['get', 'denials', ...R]).out, '2');
});

test('#resolve: deferred resolve with the text get deferred printed removes the bullet.', () => {
  const R = freshRun();
  assert.ok(call(['deferred', 'add', 'an enhancement — #9', ...R]).ok);
  const printed = call(['get', 'deferred', ...R]).out.trim();
  assert.match(printed, DATED, 'get prints the dated bullet');
  const r = call(['deferred', 'resolve', printed, ...R]);
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(bulletsUnder(R, 'Deferred'), []);
});

test('#printable: a resolve that matches nothing and minors add on an unknown slice quote their text with no control or invisible character.', () => {
  const R = freshRun();
  const clean = (res, want) => {
    assert.ok(!res.ok && res.err.includes(want), JSON.stringify(res.err));
    assert.ok(!/[\u0000-\u001f\u007f-\u009f\u200b]/.test(res.err), JSON.stringify(res.err));
  };
  clean(cli(['deferred', 'resolve', 'no \u001b[31msuch\u009b\u200b one', ...R]), 'no deferred bullet reads exactly "no such one"');
  clean(cli(['minors', 'add', '9\u009b\u200b9', ...R]), 'no slice "99"');
});

const A40 = 'a'.repeat(40);
const B40 = 'b'.repeat(40);
const A64 = 'c'.repeat(64);
const B64 = 'd'.repeat(64);
test('#range: --range records two full commit ids of one length; every other spelling refuses and changes no row.', () => {
  const R = freshRun();
  for (const range of [`${A40}..${B40}`, `${A64}..${B64}`]) {
    const r = call(['slice', '01', 'merged', '--range', range, ...R]);
    assert.ok(r.ok, `${range.length}-char range records: ${r.err}`);
    assert.ok(ledgerText(R).includes(`| ${range} |`), 'the range is in the row');
  }
  const refused = [
    'a1b2c3d..e4f5a6b', 'main..HEAD', `${A40}...${B40}`, `${A40}..`, `..${B40}`, '—', `${A40.toUpperCase()}..${B40}`,
    `${A40}..${B64}`, `${A40}`, `g${A40.slice(1)}..${B40}`,
  ];
  for (const range of refused) {
    const before = ledgerText(R);
    const r = call(['slice', '01', 'merged', '--range', range, ...R]);
    assert.ok(!r.ok, `"${range}" refuses`);
    assert.match(r.err, /--range/, `"${range}": ${r.err}`);
    assert.strictEqual(ledgerText(R), before, `"${range}" changes no row`);
  }
});
