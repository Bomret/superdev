'use strict';

// Suite for `lib/printable.js` (INV-0216): the one definition of what outside text may reach the terminal. Each case
// pins one class the filter strips, beside printable text that passes unchanged.

const { test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { printable, visible } = require('../plugin/lib/printable.js');
const { timePair } = require('./linear-time');

test('a CSI escape sequence is stripped, its parameters and final byte with it', () => {
  assert.strictEqual(printable('a\u001b[2Jb\u001b[31mred\u001b[0m'), 'abred');
});

test('an OSC sequence is stripped, terminated by BEL, by ST, or left unterminated', () => {
  assert.strictEqual(printable('a\u001b]0;pwned\u0007b'), 'ab');
  assert.strictEqual(printable('a\u001b]8;;http://x\u001b\\b'), 'ab');
  assert.strictEqual(printable('a\u001b]0;pwned'), 'a');
});

test('C0 control characters, a tab included, and DEL are stripped', () => {
  let c0 = '';
  for (let i = 0; i < 0x20; i++) c0 += String.fromCharCode(i);
  assert.strictEqual(printable(`a${c0}\u007fb`), 'ab');
  assert.strictEqual(printable('a\tb'), 'ab');
});

test('C1 control characters are stripped', () => {
  let c1 = '';
  for (let i = 0x80; i < 0xa0; i++) c1 += String.fromCharCode(i);
  assert.strictEqual(printable(`a${c1}b`), 'ab');
});

test('U+2028 and U+2029 are stripped', () => {
  assert.strictEqual(printable(`a${String.fromCharCode(0x2028)}b${String.fromCharCode(0x2029)}c`), 'abc');
});

test('the bidi overrides, embeddings, isolates, and marks are stripped', () => {
  const bidi = String.fromCharCode(0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069, 0x200e, 0x200f, 0x061c);
  assert.strictEqual(printable(`a${bidi}b`), 'ab');
});

// Each default-ignorable group as code point ranges, inclusive.
const IGNORABLE = [
  ['the soft hyphen and the combining grapheme joiner', [[0xad, 0xad], [0x34f, 0x34f]]],
  ['the Hangul fillers', [[0x115f, 0x1160], [0x3164, 0x3164]]],
  ['the Mongolian free variation selectors and vowel separator', [[0x180b, 0x180f]]],
  ['the zero-width space, non-joiner, and joiner', [[0x200b, 0x200d]]],
  ['the word joiner and the invisible operators', [[0x2060, 0x2064]]],
  ['the variation selectors, supplementary ones included', [[0xfe00, 0xfe0f], [0xe0100, 0xe01ef]]],
  ['the byte order mark', [[0xfeff, 0xfeff]]],
  ['the tag characters', [[0xe0000, 0xe007f]]],
];
for (const [name, ranges] of IGNORABLE) {
  test(`default-ignorable, stripped: ${name}`, () => {
    let s = '';
    for (const [lo, hi] of ranges) for (let c = lo; c <= hi; c++) s += String.fromCodePoint(c);
    assert.strictEqual(printable(`a${s}b`), 'ab');
  });
}

test('text built with invisible joiners or selectors shows without them', () => {
  assert.strictEqual(printable('👨‍👩‍👧'), '👨👩👧');
  assert.strictEqual(printable('🏴\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}'), '🏴');
  assert.strictEqual(printable('a‌b'), 'ab');
});

test('the filter is idempotent', () => {
  for (const x of ['a\u001b]0;x\u001b[31m​b', 'café\u{e0041}日本﻿🚀', '­\u001b\u0007']) {
    assert.strictEqual(printable(printable(x)), printable(x));
  }
});

test('printable text, ASCII or not, passes unchanged', () => {
  assert.strictEqual(printable('café 日本 🚀 ! [remote rejected]'), 'café 日本 🚀 ! [remote rejected]');
});

test('Linear time (ADR 0086, ADR 0149): a run of default-ignorable characters four times as long takes about four times as long to filter when linear, sixteen times when quadratic; the ceiling sits at nine, between them.', () => {
  const run = String.fromCodePoint(0x200b, 0xe0041, 0xfe00, 0xad);
  const make = (n) => `a${run.repeat(n)}b`;
  const [base, big] = timePair(printable, make(5000), make(20000), 9);
  assert.ok(big < 9 * base, `filtering stays about linear: ${base}ns at 5000 runs, four times the input ${big}ns`);
});

test('visible shows each character printable drops as an escape, and keeps every other one', () => {
  assert.strictEqual(visible('a\u001b[31m\t\u009b\u200b\u2028\u{e0041}é🚀'), 'a\\u{1b}[31m\\u{9}\\u{9b}\\u{200b}\\u{2028}\\u{e0041}é🚀');
  assert.strictEqual(visible(null), '');
});

test('null and undefined read as an empty string, and a number as its text', () => {
  assert.strictEqual(printable(null), '');
  assert.strictEqual(printable(undefined), '');
  assert.strictEqual(printable(42), '42');
});

test('a scope.js refusal keeps its line breaks and tabs and prints no escape sequence', () => {
  const scope = path.join(__dirname, '..', 'plugin', 'scripts', 'scope.js');
  const r = spawnSync(process.execPath, [scope, 'branch', 'delete', 'a\tb\nc\u001b[31md'], { encoding: 'utf8' });
  assert.strictEqual(r.status, 1);
  assert.strictEqual(r.stderr, 'branch delete: unrecognized argument "a\tb\ncd"\n');
});
