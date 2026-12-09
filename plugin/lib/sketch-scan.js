'use strict';

// sketch-scan.js: the whole-source refusal a design sketch source takes before any block is parsed (ADR 0319,
// INV-0054). It reads every tag the way a browser's tokenizer does, quoted attribute values and comments included,
// and refuses: a `<script` tag in any case; an `on<letters>` attribute; a `javascript:` value; a URL-bearing
// attribute (`href`, `src`, and the like) holding anything but a `#fragment`; the attributes that load or embed a
// resource whatever they hold (`srcdoc`, `srcset`, `data`, `poster`, `action`, `formaction`, and the like); a
// `<meta http-equiv>`; CSS `url(`, `src(`, `image-set(`, `@import`, or a backslash escape in a `<style>` block, a
// `style` attribute, or an SVG paint attribute, unless the `url(` holds a `#fragment`; and a `<pre>` whose class
// names `mermaid` in any form but exactly `<pre class="mermaid">`. Text between tags that mentions an address passes.

const { fail } = require('./refusal.js');
const { lineAt } = require('./sketch-source.js');

// Attributes that name a URL: a value other than empty or a `#fragment` points outside the page.
const URL_ATTRS = new Set(['href', 'xlink:href', 'src', 'background', 'longdesc', 'cite', 'codebase', 'classid',
  'archive', 'manifest', 'lowsrc', 'dynsrc', 'icon', 'profile']);
// Attributes that load or embed a resource whatever they hold.
const LOADING_ATTRS = new Set(['srcdoc', 'srcset', 'imagesrcset', 'data', 'poster', 'action', 'formaction', 'ping']);
// SVG presentation attributes that take a CSS `url()`.
const PAINT_ATTRS = new Set(['fill', 'stroke', 'filter', 'mask', 'clip-path', 'cursor', 'marker-start', 'marker-mid',
  'marker-end']);
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", colon: ':', sol: '/', lpar: '(', rpar: ')', num: '#',
  bsol: '\\', Tab: '\t', NewLine: '\n' };

// An attribute value with its character references decoded: the numeric ones and the ones in NAMED.
function decode(v) {
  const code = (n) => String.fromCodePoint(Math.min(n, 0x10ffff));
  return v
    .replace(/&#[xX]([0-9a-fA-F]+);?/g, (_, h) => code(parseInt(h, 16)))
    .replace(/&#([0-9]+);?/g, (_, d) => code(parseInt(d, 10)))
    .replace(/&([A-Za-z]+);/g, (ref, name) => (Object.hasOwn(NAMED, name) ? NAMED[name] : ref));
}

// A URL as a browser reads it: references decoded, and the control characters and spaces a URL parser drops removed.
function urlValue(v) {
  return decode(v).replace(/[\u0000- \u007f]/g, '');
}

function scanCss(text, css, at) {
  // An escape outside a quoted string could spell a function name; inside a string it is a character.
  const bad = /\b(?:url|src)\(\s*["']?\s*(?!#)|image-set\(|@import/i.exec(css)
    || /\\/.exec(css.replace(/"[^"]*"|'[^']*'/g, (s) => ' '.repeat(s.length)));
  if (bad) {
    fail(`"${bad[0].trim()}" in CSS is not allowed; the page loads nothing from outside itself`,
      { line: lineAt(text, at + bad.index) });
  }
}

const SPACE = /[\t\n\f\r ]/;

// The tag whose name starts at `from`, tokenized as an HTML parser does: `{ name, attrs, end }`, each attribute
// `{ name, raw, at }` with `raw` the value as written.
function parseTag(text, from) {
  const n = text.length;
  let i = from;
  while (i < n && !SPACE.test(text[i]) && text[i] !== '/' && text[i] !== '>') i++;
  const name = text.slice(from, i).toLowerCase();
  const attrs = [];
  for (;;) {
    while (i < n && (SPACE.test(text[i]) || text[i] === '/')) i++;
    if (i >= n) return { name, attrs, end: n };
    if (text[i] === '>') return { name, attrs, end: i + 1 };
    const at = i++;
    while (i < n && !SPACE.test(text[i]) && text[i] !== '/' && text[i] !== '>' && text[i] !== '=') i++;
    const attr = { name: text.slice(at, i).toLowerCase(), raw: '', at };
    let j = i;
    while (j < n && SPACE.test(text[j])) j++;
    if (text[j] === '=') {
      j++;
      while (j < n && SPACE.test(text[j])) j++;
      const q = text[j];
      if (q === '"' || q === "'") {
        const close = text.indexOf(q, j + 1);
        attr.raw = text.slice(j + 1, close === -1 ? n : close);
        i = close === -1 ? n : close + 1;
      } else {
        let e = j;
        while (e < n && !SPACE.test(text[e]) && text[e] !== '>') e++;
        attr.raw = text.slice(j, e);
        i = e;
      }
    }
    attrs.push(attr);
  }
}

function scanTag(text, start, tag) {
  const exact = text.slice(start, tag.end) === '<pre class="mermaid">';
  if (tag.name === 'pre' && !exact) {
    const cls = tag.attrs.find((a) => a.name === 'class');
    if (cls && /(?:^|\s)mermaid(?:\s|$)/i.test(decode(cls.raw))) {
      fail('a diagram block is written exactly <pre class="mermaid">, with no other attribute and no other spacing',
        { line: lineAt(text, start) });
    }
  }
  for (const a of tag.attrs) {
    const line = lineAt(text, a.at);
    const value = urlValue(a.raw);
    if (/^on[a-z]+$/.test(a.name)) fail(`the event-handler attribute ${a.name} is not allowed; the page runs nothing`, { line });
    if (/^javascript:/i.test(value)) fail(`a javascript: value of ${a.name} is not allowed; the page runs nothing`, { line });
    if (LOADING_ATTRS.has(a.name)) fail(`the attribute ${a.name} is not allowed; the page loads and embeds nothing`, { line });
    if (URL_ATTRS.has(a.name) && value !== '' && !value.startsWith('#')) {
      fail(`${a.name} "${a.raw}" is not allowed; the page links only to a #fragment of itself`, { line });
    }
    if (a.name === 'attributename' && /^(?:xlink:)?href$/i.test(value)) {
      fail(`an animated ${a.raw} is not allowed; the page links only to a #fragment of itself`, { line });
    }
    if (a.name === 'style' || PAINT_ATTRS.has(a.name)) {
      const css = decode(a.raw);
      if (/&[A-Za-z][A-Za-z0-9]*;/.test(css)) fail(`a named character reference in ${a.name} is not allowed`, { line });
      scanCss(text, css, a.at);
    }
  }
  if (tag.name === 'meta' && tag.attrs.some((a) => a.name === 'http-equiv')) {
    fail('a <meta http-equiv> is not allowed; the page redirects and loads nothing', { line: lineAt(text, start) });
  }
}

function scanSource(text) {
  const script = /<script/i.exec(text);
  if (script) fail('a <script> tag is not allowed; the page runs nothing', { line: lineAt(text, script.index) });
  const open = /<(?=[A-Za-z])/g;
  for (let m = open.exec(text); m; m = open.exec(text)) {
    const tag = parseTag(text, m.index + 1);
    scanTag(text, m.index, tag);
    open.lastIndex = tag.end;
    if (tag.name === 'style') {
      const close = /<\/style/i.exec(text.slice(tag.end));
      const end = close ? tag.end + close.index : text.length;
      scanCss(text, text.slice(tag.end, end), tag.end);
      open.lastIndex = end;
    }
  }
}

module.exports = { scanSource };
