'use strict';

// sketch-sequence-svg.js: a parsed sequence diagram drawn as one `<svg>` with no layout library: participants as
// boxes across the top with lifelines below, messages as horizontal arrows in source order with their text above, a
// call solid and a reply dashed, a self-message as a loop beside its lifeline, and each band as a filled rectangle
// behind the messages it wraps. Every id carries the block's ordinal (ADR 0319).

const { bounds, num, svg, text, textWidth } = require('./sketch-svg.js');

const PAD = 14;
const BOX_HEIGHT = 34;
const GAP = 40;
const ROW = 40;
const SELF_WIDTH = 30;
const SELF_HEIGHT = 18;
const TEXT_ABOVE = 10;
const BAND_PAD = 10;
const INK = '#0f172a';
const LINE = '#475569';
const BOX = { fill: '#f8fafc', stroke: '#cbd5e1' };

// Column centres wide enough for every box and every message text between the columns it spans.
function columns(chart) {
  const index = new Map(chart.participants.map((p, i) => [p.id, i]));
  const widths = chart.participants.map((p) => textWidth(p.label) + 2 * PAD);
  const centres = [widths[0] / 2];
  for (let i = 1; i < widths.length; i++) centres.push(centres[i - 1] + widths[i - 1] / 2 + GAP + widths[i] / 2);
  const widen = (from, by) => {
    for (let k = from; k < centres.length; k++) centres[k] += by;
  };
  for (const m of chart.messages) {
    const i = index.get(m.from);
    const j = index.get(m.to);
    if (i === j) {
      if (j + 1 < centres.length) {
        const need = SELF_WIDTH + textWidth(m.text) + 2 * PAD;
        if (centres[j + 1] - centres[j] < need) widen(j + 1, need - (centres[j + 1] - centres[j]));
      }
    } else {
      const [lo, hi] = i < j ? [i, j] : [j, i];
      const need = textWidth(m.text) + 2 * PAD;
      if (centres[hi] - centres[lo] < need) widen(hi, need - (centres[hi] - centres[lo]));
    }
  }
  return { index, widths, centres };
}

// Each message's row and drawn extent: `{ y, x1, x2, self, box }`, `box` the corners its arrow, loop, and text cover.
function rows(chart, { index, centres }) {
  let cursor = BOX_HEIGHT;
  return chart.messages.map((m) => {
    cursor += ROW;
    const y = cursor;
    const x1 = centres[index.get(m.from)];
    const x2 = centres[index.get(m.to)];
    const tw = textWidth(m.text);
    if (x1 === x2) {
      cursor += SELF_HEIGHT;
      const tx = x1 + SELF_WIDTH + PAD / 2 + tw / 2;
      return { y, x1, x2, self: true, tx, ty: y + SELF_HEIGHT / 2,
        box: [{ x: x1, y: y - TEXT_ABOVE }, { x: Math.max(x1 + SELF_WIDTH, tx + tw / 2), y: y + SELF_HEIGHT }] };
    }
    const tx = (x1 + x2) / 2;
    return { y, x1, x2, self: false, tx, ty: y - TEXT_ABOVE,
      box: [{ x: Math.min(x1, x2, tx - tw / 2), y: y - 2 * TEXT_ABOVE }, { x: Math.max(x1, x2, tx + tw / 2), y }] };
  });
}

function drawSequence(chart, ordinal) {
  const cols = columns(chart);
  const placed = rows(chart, cols);
  const bottom = (placed.length ? Math.max(...placed.map((p) => p.box[1].y)) : BOX_HEIGHT) + ROW / 2;
  const arrow = `sk${ordinal}-arrow`;
  const parts = [
    `<defs><marker id="${arrow}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7"`
      + ` orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${LINE}"/></marker></defs>`,
  ];
  const extent = [];
  for (const b of chart.bands) {
    const covered = placed.slice(b.first, b.last + 1).flatMap((p) => p.box);
    const x = Math.min(...covered.map((c) => c.x)) - BAND_PAD;
    const y = Math.min(...covered.map((c) => c.y)) - BAND_PAD;
    const w = Math.max(...covered.map((c) => c.x)) + BAND_PAD - x;
    const h = Math.max(...covered.map((c) => c.y)) + BAND_PAD - y;
    extent.push({ x, y }, { x: x + w, y: y + h });
    parts.push(`<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" fill="rgb(${b.rgb.join(',')})"/>`);
  }
  chart.participants.forEach((p, i) => {
    const c = cols.centres[i];
    const w = cols.widths[i];
    extent.push({ x: c - w / 2, y: 0 }, { x: c + w / 2, y: bottom });
    parts.push(`<line x1="${num(c)}" y1="${num(BOX_HEIGHT)}" x2="${num(c)}" y2="${num(bottom)}" stroke="${BOX.stroke}"`
      + ' stroke-width="1" stroke-dasharray="3 3"/>');
    parts.push(`<rect x="${num(c - w / 2)}" y="0" width="${num(w)}" height="${BOX_HEIGHT}" rx="4" fill="${BOX.fill}"`
      + ` stroke="${BOX.stroke}" stroke-width="1"/>`);
    parts.push(text(p.label, c, BOX_HEIGHT / 2, INK));
  });
  chart.messages.forEach((m, i) => {
    const p = placed[i];
    extent.push(...p.box);
    const style = `class="${m.kind}" fill="none" stroke="${LINE}" stroke-width="1.5"`
      + `${m.kind === 'reply' ? ' stroke-dasharray="5 4"' : ''} marker-end="url(#${arrow})"`;
    if (p.self) {
      const d = `M${num(p.x1)},${num(p.y)} L${num(p.x1 + SELF_WIDTH)},${num(p.y)} L${num(p.x1 + SELF_WIDTH)},${num(p.y + SELF_HEIGHT)}`
        + ` L${num(p.x1 + 2)},${num(p.y + SELF_HEIGHT)}`;
      parts.push(`<path d="${d}" ${style}/>`);
    } else {
      parts.push(`<line x1="${num(p.x1)}" y1="${num(p.y)}" x2="${num(p.x2)}" y2="${num(p.y)}" ${style}/>`);
    }
    if (m.text !== '') parts.push(text(m.text, p.tx, p.ty, INK));
  });
  return svg(bounds(extent), parts.join(''));
}

module.exports = { drawSequence };
