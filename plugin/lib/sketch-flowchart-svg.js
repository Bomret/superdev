'use strict';

// sketch-flowchart-svg.js: a parsed flowchart laid out top to bottom by the vendored dagre and drawn as one `<svg>`:
// rectangles in each node's mark or classDef colours, edge paths from dagre's points ending in an arrowhead, and edge labels
// on a background. Every id carries the diagram's ordinal, so two diagrams on one page share none (ADR 0324).

const { layout } = require('./sketch-dagre.js');
const { bounds, esc, marker, num, svg, text, textWidth } = require('./sketch-svg.js');

const NODE_PAD = 14;
const NODE_HEIGHT = 34;
const LABEL_PAD = 4;
const LABEL_HEIGHT = 18;
const INK = '#0f172a';
const LINE = '#94a3b8';
const PLAIN = { fill: '#f8fafc', stroke: '#cbd5e1', width: 1 };

// Lays the flowchart out. Throws nothing a source can cause: the parse has already refused every bad input.
function layoutFlowchart(chart) {
  const sized = chart.nodes.map((n) => ({ id: n.id, width: textWidth(n.label) + 2 * NODE_PAD, height: NODE_HEIGHT }));
  const edges = chart.edges.map((e) => ({
    from: e.from,
    to: e.to,
    width: e.label === undefined ? 0 : textWidth(e.label) + 2 * LABEL_PAD,
    height: e.label === undefined ? 0 : LABEL_HEIGHT,
  }));
  return { sized, edges, placed: layout(sized, edges) };
}

function drawFlowchart(chart, laid, ordinal) {
  const { sized, edges, placed } = laid;
  const arrow = `sk${ordinal}-arrow`;
  const parts = [marker(ordinal, LINE)];
  placed.edges.forEach((e, i) => {
    const d = e.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${num(p.x)},${num(p.y)}`).join(' ');
    const mark = chart.edges[i].mark && chart.classDefs.get(chart.edges[i].mark);
    parts.push(`<path d="${d}" fill="none" stroke="${mark ? mark.stroke : LINE}" stroke-width="${mark ? 2.5 : 1.5}"`
      + `${chart.edges[i].mark === 'del' ? ' stroke-dasharray="6 3"' : ''} marker-end="url(#${arrow})"/>`);
  });
  chart.nodes.forEach((n, i) => {
    const { x, y } = placed.nodes[i];
    const { width, height } = sized[i];
    const style = { ...PLAIN, ...(n.cls ? chart.classDefs.get(n.cls) : {}) };
    if (n.unverified) {
      const mark = chart.classDefs.get('unverified');
      Object.assign(style, n.cls ? { dash: mark.dash } : mark);
    }
    parts.push(`<rect x="${num(x - width / 2)}" y="${num(y - height / 2)}" width="${num(width)}" height="${num(height)}"`
      + ` rx="4" fill="${esc(style.fill)}" stroke="${esc(style.stroke)}" stroke-width="${style.width}"`
      + `${style.dash ? ` stroke-dasharray="${style.dash}"` : ''}/>`);
    parts.push(text(n.label, x, y, INK));
  });
  chart.edges.forEach((e, i) => {
    if (e.label === undefined) return;
    const { x, y } = placed.edges[i];
    const { width, height } = edges[i];
    parts.push(`<rect x="${num(x - width / 2)}" y="${num(y - height / 2)}" width="${num(width)}" height="${num(height)}"`
      + ' fill="#ffffff"/>');
    parts.push(text(e.label, x, y, INK));
  });
  return svg(bounds(extent(laid)), parts.join(''));
}

// Every corner and point the drawing covers. dagre's own graph size leaves out a self-loop's bend and label.
function extent({ sized, edges, placed }) {
  const corners = (x, y, w, h) => [{ x: x - w / 2, y: y - h / 2 }, { x: x + w / 2, y: y + h / 2 }];
  return [
    ...placed.nodes.flatMap((p, i) => corners(p.x, p.y, sized[i].width, sized[i].height)),
    ...placed.edges.flatMap((e, i) => [...e.points, ...corners(e.x, e.y, edges[i].width, edges[i].height)]),
  ];
}

module.exports = { drawFlowchart, layoutFlowchart };
