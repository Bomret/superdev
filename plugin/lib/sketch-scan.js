'use strict';

// sketch-scan.js: the whole-source refusal a design sketch source takes before any block is parsed (ADR 0319,
// INV-0054). It reads every tag the way a browser's tokenizer does: a comment ends at its first `-->` or `--!>`,
// `<!`, `<?`, and `</` before a non-letter run to the first `>`, a quoted value ends at its quote, and the text of
// `title`, `textarea`, `style`, and the other raw-text elements is read as raw text up to its end tag and also as
// markup bounded by that end tag. A `<![CDATA[` section refuses. The scan refuses: a `<script` tag in any case; a
// `<style>` element; a `style` attribute (INV-0243); an `on<letters>` attribute; a `javascript:` value; a URL-bearing
// attribute (`href`, `src`, and the like) holding anything but a `#fragment`; the attributes that load or embed a
// resource whatever they hold (`srcdoc`, `srcset`, `data`, `poster`, `action`, `formaction`, and the like); a
// `<meta http-equiv>`; CSS `url(`, `src(`, `image-set(`, `@import`, or a backslash escape in an SVG paint attribute, unless the `url(` holds a `#fragment`; and a `<pre>` whose class
// names `mermaid` in any form but exactly `<pre class="mermaid">`. Text between tags that mentions an address passes.

const { fail } = require('./refusal.js');

// The 1-based source line holding `offset`.
function lineAt(text, offset) {
  let n = 1;
  for (let i = text.indexOf('\n'); i !== -1 && i < offset; i = text.indexOf('\n', i + 1)) n++;
  return n;
}

// Attributes that name a URL: a value other than empty or a `#fragment` points outside the page.
const URL_ATTRS = new Set(['href', 'xlink:href', 'src', 'background', 'longdesc', 'cite', 'codebase', 'classid',
  'archive', 'manifest', 'lowsrc', 'dynsrc', 'icon', 'profile']);
// Attributes that load or embed a resource whatever they hold.
const LOADING_ATTRS = new Set(['srcdoc', 'srcset', 'imagesrcset', 'data', 'poster', 'action', 'formaction', 'ping']);
// SVG presentation attributes that take a CSS `url()`.
const PAINT_ATTRS = new Set(['fill', 'stroke', 'filter', 'mask', 'clip-path', 'cursor', 'marker-start', 'marker-mid',
  'marker-end']);
// Elements whose content a browser reads as raw text, escapable raw text, or (plaintext) to the end of the source.
const RAW_TEXT = new Set(['title', 'textarea', 'style', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript', 'plaintext']);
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
function parseTag(text, from, limit) {
  const n = limit;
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
        const found = text.indexOf(q, j + 1);
        const close = found === -1 || found >= n ? -1 : found;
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
  if (tag.name === 'style') fail('a <style> element is not allowed; the page owns the stylesheet', { line: lineAt(text, start) });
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
    if (a.name === 'style') fail('an inline style attribute is not allowed; the page owns the presentation', { line });
    if (PAINT_ATTRS.has(a.name)) {
      const css = decode(a.raw);
      if (/&[A-Za-z][A-Za-z0-9]*;/.test(css)) fail(`a named character reference in ${a.name} is not allowed`, { line });
      scanCss(text, css, a.at);
    }
  }
  if (tag.name === 'meta' && tag.attrs.some((a) => a.name === 'http-equiv')) {
    fail('a <meta http-equiv> is not allowed; the page redirects and loads nothing', { line: lineAt(text, start) });
  }
}

const COMMENT_END = /--!?>/g;

// The offset just past the comment or bogus comment opening at `i`, or `limit` where it never closes.
function commentEnd(text, i, limit) {
  let end;
  if (text.startsWith('<!--', i)) {
    if (text[i + 4] === '>') return Math.min(i + 5, limit);
    if (text.startsWith('->', i + 4)) return Math.min(i + 6, limit);
    COMMENT_END.lastIndex = i + 4;
    const m = COMMENT_END.exec(text);
    end = m ? m.index + m[0].length : -1;
  } else {
    const j = text.indexOf('>', i + 2);
    end = j === -1 ? -1 : j + 1;
  }
  return end === -1 || end > limit ? limit : end;
}

// Walks the source as a browser's tokenizer does: a comment ends at its first `-->` or `--!>`, `<!` and `<?` and `</`
// before a non-letter run to the first `>`, and a tag's quoted values end where the quote does. The text of title,
// textarea, style, and the other raw-text elements is read both ways: as raw text, so the walk resumes at the end tag a
// browser stops at, and as markup bounded by that end tag, since a parser that ignores the element (inside a select)
// or a scripting-off browser (noscript) reads it as markup. A quote or comment opened inside it ends there.
function scanSource(text) {
  const script = /<script/i.exec(text);
  if (script) fail('a <script> tag is not allowed; the page runs nothing', { line: lineAt(text, script.index) });
  const cdata = /<!\[CDATA\[/i.exec(text);
  if (cdata) fail('a CDATA section is not allowed; browsers read it as a comment or as text by context', { line: lineAt(text, cdata.index) });
  const limits = [text.length];
  const ends = new Map();
  let i = 0;
  for (;;) {
    i = text.indexOf('<', i);
    if (i === -1) return;
    while (limits.length > 1 && i >= limits[limits.length - 1]) limits.pop();
    const limit = limits[limits.length - 1];
    if (i + 1 >= limit) {
      if (limits.length === 1) return;
      i = limit;
      continue;
    }
    const c = text[i + 1];
    if (c === '!' || c === '?') {
      i = commentEnd(text, i, limit);
    } else if (c === '/') {
      if (/[A-Za-z]/.test(text[i + 2] || '')) i = parseTag(text, i + 2, limit).end;
      else i = commentEnd(text, i, limit);
    } else if (/[A-Za-z]/.test(c)) {
      const tag = parseTag(text, i + 1, limit);
      scanTag(text, i, tag);
      i = tag.end;
      if (RAW_TEXT.has(tag.name)) {
        let end = limit;
        if (tag.name !== 'plaintext') {
          let found = ends.get(tag.name);
          if (!found || (found.at !== -1 && found.at < tag.end)) {
            const re = new RegExp(`</${tag.name}(?=[\\t\\n\\f\\r />]|$)`, 'gi');
            re.lastIndex = tag.end;
            const m = re.exec(text);
            found = { at: m ? m.index : -1 };
            ends.set(tag.name, found);
          }
          if (found.at !== -1 && found.at < limit) end = found.at;
        }
        if (end > tag.end) limits.push(end);
      }
    } else {
      i++;
    }
  }
}

module.exports = { scanSource };
