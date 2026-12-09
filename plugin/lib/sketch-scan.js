'use strict';

// sketch-scan.js: the whole-source refusal a design sketch source takes before any block is parsed (ADR 0319,
// INV-0054). It refuses a `<script` tag in any case, an `on<letters>=` attribute inside a tag, a `javascript:`
// attribute value, and a remote reference (`http:`, `https:`, or protocol-relative `//`) as a `src` or `href` value,
// in a CSS `url(`, or in an `@import`. It reads tags, their attributes, and `<style>` blocks, so text between tags
// that mentions an address passes.

const { fail } = require('./refusal.js');
const { lineAt } = require('./sketch-source.js');

const REMOTE = /^(?:https?:|\/\/)/i;
const CSS_URL = /url\(\s*["']?\s*(?:https?:|\/\/)/gi;
const CSS_IMPORT = /@import\s+(?:url\(\s*)?["']?\s*(?:https?:|\/\/)/gi;
const ATTR = /\s([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

// An attribute value as a browser reads it: character references decoded, and the whitespace and control
// characters a URL parser drops removed.
function urlValue(v) {
  return v
    .replace(/&#[xX]([0-9a-fA-F]+);?/g, (_, h) => String.fromCodePoint(Math.min(parseInt(h, 16), 0x10ffff)))
    .replace(/&#([0-9]+);?/g, (_, d) => String.fromCodePoint(Math.min(parseInt(d, 10), 0x10ffff)))
    .replace(/&colon;/gi, ':').replace(/&sol;/gi, '/')
    .replace(/[\u0000- \u007f]/g, '');
}

function scanCss(text, css, base) {
  for (const re of [CSS_URL, CSS_IMPORT]) {
    for (const m of css.matchAll(re)) {
      fail(`a remote reference "${m[0].trim()}" in CSS is not allowed; the page loads nothing from outside itself`,
        { line: lineAt(text, base + m.index) });
    }
  }
}

function scanSource(text) {
  const script = /<script/i.exec(text);
  if (script) fail('a <script> tag is not allowed; the page runs nothing', { line: lineAt(text, script.index) });
  const masked = text.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '));
  for (const tag of masked.matchAll(/<[A-Za-z][^\s/>]*([^>]*)>/g)) {
    const attrsAt = tag.index + tag[0].length - tag[1].length - 1;
    for (const a of tag[1].matchAll(ATTR)) {
      const line = lineAt(text, attrsAt + a.index + 1);
      const name = a[1].toLowerCase();
      const raw = a[2] ?? a[3] ?? a[4] ?? '';
      const value = urlValue(raw);
      if (/^on[a-z]+$/.test(name)) fail(`the event-handler attribute ${a[1]} is not allowed; the page runs nothing`, { line });
      if (/^javascript:/i.test(value)) fail(`a javascript: value of ${a[1]} is not allowed; the page runs nothing`, { line });
      if ((name === 'src' || name === 'href' || name === 'xlink:href') && REMOTE.test(value)) {
        fail(`a remote ${a[1]} "${raw}" is not allowed; the page loads nothing from outside itself`, { line });
      }
      if (name === 'style') scanCss(text, raw, attrsAt + a.index + a[0].indexOf(raw));
    }
  }
  for (const m of masked.matchAll(/(<style\b[^>]*>)([\s\S]*?)<\/style>/gi)) scanCss(text, m[2], m.index + m[1].length);
}

module.exports = { scanSource };
