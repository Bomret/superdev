'use strict';

// printable.js: the one definition of what outside text (a store's, a remote's, a backend's, a test's, an agent's) may reach the terminal (INV-0216). Routing keeps its own
// definition (`lib/route.js`).

const printable = (v) =>
  String(v ?? '')
    .replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)?/g, '')
    .replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '')
    // Every Unicode default-ignorable code point: zero-width characters, the bidirectional marks, embeddings,
    // overrides, and isolates, the byte order mark, the soft hyphen, word joiners, variation selectors, and the tag
    // characters. The tag block and the supplementary selectors are astral, so the class needs the `u` flag.
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '');

// `printable` for a text of several lines: each line break and tab stays, and what stands between them is filtered.
const printableLines = (v) => String(v ?? '').split(/([\n\t])/).map((part, i) => (i % 2 ? part : printable(part))).join('');

module.exports = { printable, printableLines };
