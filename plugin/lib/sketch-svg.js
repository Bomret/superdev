'use strict';

// sketch-svg.js: the SVG text a design sketch diagram is drawn with: XML escaping, fixed-precision numbers, the
// monospace label sizing at 0.6 em per character, and a `<text>` fitted to that width (ADR 0319).

const FONT = 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
const FONT_SIZE = 13;
const CHAR = 0.6 * FONT_SIZE;

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// A coordinate with at most two decimals, never `-0`.
function num(n) {
  const r = Math.round(n * 100) / 100;
  return String(Object.is(r, -0) ? 0 : r);
}

function textWidth(s) {
  return Array.from(s).length * CHAR;
}

// One centred `<text>` whose glyphs every viewer fits to the computed width.
function text(s, x, y, fill) {
  return `<text x="${num(x)}" y="${num(y)}" fill="${fill}" text-anchor="middle" dominant-baseline="central"`
    + ` textLength="${num(textWidth(s))}" lengthAdjust="spacingAndGlyphs">${esc(s)}</text>`;
}

const MARGIN = 12;

// The smallest box holding every point given, grown by a margin: `{ x, y, width, height }`.
function bounds(points) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs) - MARGIN;
  const y = Math.min(...ys) - MARGIN;
  return { x, y, width: Math.max(...xs) + MARGIN - x, height: Math.max(...ys) + MARGIN - y };
}

// The `<svg>` element around `body`: a viewBox of the drawing's box, scaled to its column's width and no wider than
// drawn.
function svg(box, body) {
  return `<svg viewBox="${num(box.x)} ${num(box.y)} ${num(box.width)} ${num(box.height)}" width="100%"`
    + ` style="max-width:${num(box.width)}px;height:auto" role="img" font-family="${FONT}" font-size="${FONT_SIZE}">`
    + `${body}</svg>`;
}

module.exports = { CHAR, FONT_SIZE, bounds, esc, num, svg, text, textWidth };
