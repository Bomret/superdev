'use strict';

// printable.js: the one definition of what outside text may reach the terminal (INV-0216). It strips terminal escape
// sequences (CSI and OSC), the C0 and C1 control characters, DEL, U+2028 and U+2029, and the bidirectional overrides,
// embeddings, isolates, and marks. Routing keeps its own definition (`lib/route.js`).

const printable = (v) =>
  String(v ?? '')
    .replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)?/g, '')
    .replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, '');

module.exports = { printable };
