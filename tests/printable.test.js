'use strict';

// Suite for `lib/printable.js` (INV-0216): the one definition of what outside text may reach the terminal. Each case
// pins one class the filter strips, beside printable text that passes unchanged.

const { test } = require('node:test');
const assert = require('node:assert');
const { printable } = require('../plugin/lib/printable.js');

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

test('printable text, ASCII or not, passes unchanged', () => {
  assert.strictEqual(printable('café 日本 🚀 ! [remote rejected]'), 'café 日本 🚀 ! [remote rejected]');
});

test('null and undefined read as an empty string, and a number as its text', () => {
  assert.strictEqual(printable(null), '');
  assert.strictEqual(printable(undefined), '');
  assert.strictEqual(printable(42), '42');
});
