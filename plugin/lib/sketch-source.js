'use strict';

// sketch-source.js: a design sketch source's diagram blocks, the `<pre class="mermaid">` elements, each with its
// ordinal and its decoded lines numbered as the source file counts them, a CRLF counted as one line end (ADR 0319).

const { fail } = require('./refusal.js');

const BLOCK = /<pre class="mermaid">([\s\S]*?)<\/pre>/g;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

// The 1-based source line holding `offset`.
function lineAt(text, offset) {
  let n = 1;
  for (let i = text.indexOf('\n'); i !== -1 && i < offset; i = text.indexOf('\n', i + 1)) n++;
  return n;
}

// One line's text with every numeric character reference and the named ones in NAMED decoded. Any other named
// reference, or a number that is no code point, refuses with the line.
function decodeLine(s, block, line) {
  return s.replace(/&(#[0-9]+|#[xX][0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]*);/g, (ref, body) => {
    if (body[0] !== '#') {
      if (Object.hasOwn(NAMED, body)) return NAMED[body];
      return fail(`character reference ${ref} is not supported`, { block, line });
    }
    const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) || code === 0) {
      return fail(`character reference ${ref} names no character`, { block, line });
    }
    return String.fromCodePoint(code);
  });
}

// Every block in source order: `{ ordinal, start, end, lines }`, `start` and `end` bounding the block's text inside
// its tags, and `lines` its `{ line, text }` entries, HTML-decoded.
function blocks(text) {
  const out = [];
  for (const m of text.matchAll(BLOCK)) {
    const ordinal = out.length + 1;
    const start = m.index + m[0].length - m[1].length - '</pre>'.length;
    const first = lineAt(text, start);
    const lines = m[1].split(/\r?\n/).map((t, i) => ({ line: first + i, text: decodeLine(t, ordinal, first + i) }));
    out.push({ ordinal, start, end: start + m[1].length, lines });
  }
  return out;
}

// Mermaid's own entity codes for angle brackets, applied after the HTML decoding.
function mermaidText(s) {
  return s.replace(/#lt;/g, '<').replace(/#gt;/g, '>');
}

// The block's lines that are neither blank nor a `%%` comment.
function significant(lines) {
  return lines.filter((l) => l.text.trim() !== '' && !l.text.trim().startsWith('%%'));
}

module.exports = { blocks, lineAt, mermaidText, significant };
