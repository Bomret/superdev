'use strict';

// printable.js: the one definition of what outside text (a store's, a remote's, a backend's, a test's, an agent's) may reach the terminal (INV-0216).
// `printable` drops the unsafe characters, for free text. `visible` shows each of them as an escape, for a name, path, ref, or hand command the
// operator acts on, which must not silently lose a character.
//
// A value a skill or agent reads back from an output line passes `readBack`: it stays as written, so it still names its file or line, unless it
// holds a control character or a line separator, which could forge a line or drive the terminal.
//
// A refusal quotes its value as written: the CLI filters the whole message, line by line, and keeps its line breaks. A site filters a quoted
// value itself only where that value can hold a line break (a CLI argument, a JSON field, a path git lists), so the value forges no line.

// The control characters, the line separators, and every Unicode default-ignorable code point: zero-width characters, the bidirectional marks,
// embeddings, overrides, and isolates, the byte order mark, the soft hyphen, word joiners, variation selectors, and the tag characters. The
// tag block and the supplementary selectors are astral, so the class needs the `u` flag.
const UNSAFE_RE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]|\p{Default_Ignorable_Code_Point}/gu;

const printable = (v) =>
  String(v ?? '')
    .replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)?/g, '')
    .replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(UNSAFE_RE, '');

// `printable` for a text of several lines: each line break and tab stays, and what stands between them is filtered.
const printableLines = (v) => String(v ?? '').split(/([\n\t])/).map((part, i) => (i % 2 ? part : printable(part))).join('');

// Each unsafe character as `\u{<hex>}`; every other character stays.
const visible = (v) => String(v ?? '').replace(UNSAFE_RE, (c) => `\\u{${c.codePointAt(0).toString(16)}}`);

const readBack = (v) => (/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(v) ? visible(v) : String(v));

module.exports = { printable, printableLines, readBack, visible };
