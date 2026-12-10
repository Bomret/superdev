'use strict';

// sketch-flowchart.js: a design sketch diagram fragment's flowchart parsed from the subset the reference prescribes, or a
// refusal naming the fragment and the line (ADR 0324). A parsed flowchart is `{ nodes, edges, classDefs }`: nodes
// `{ id, label, cls, clsLine }` in order of first appearance, edges `{ from, to, label }` in source order (an option's overlay,
// built in sketch-question.js, adds `mark` to an edge or node: `add` or `del`), and class definitions by name as
// `{ fill, stroke, width }`, the renderer's marks included, where `unverified` also carries `dash`. A node holds one class, and the `unverified` mark is a separate
// flag `{ unverified, unverifiedLine }` beside it.

const { fail } = require('./refusal.js');
const { mermaidText, significant } = require('./sketch-source.js');

const ID = /^[A-Za-z_][A-Za-z0-9_]*/;
const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const REFUSED_WORDS = /^(subgraph|end|style|linkStyle|click)\b/;

// The style of a `classDef`: `fill:` and `stroke:` a hex colour, `stroke-width:<n>px`, comma-separated, with one
// optional trailing `;`. Anything else refuses.
function classStyle(text, refuse) {
  const style = {};
  const body = text.endsWith(';') ? text.slice(0, -1) : text;
  for (const part of body.split(',')) {
    const m = /^(fill|stroke|stroke-width):(.*)$/.exec(part.trim());
    if (!m) refuse(`classDef style "${part.trim()}" is outside fill, stroke, and stroke-width`);
    const [, key, value] = m;
    if (key === 'stroke-width') {
      const w = /^([0-9]+)px$/.exec(value);
      if (!w) refuse(`stroke-width "${value}" is no whole number of px`);
      style.width = Number(w[1]);
    } else {
      if (!HEX.test(value)) refuse(`${key} "${value}" is no # hex colour of 3 or 6 digits`);
      style[key] = value;
    }
  }
  return style;
}

// A node reference at `s[pos]`: its id and, where written, its label. Returns `{ id, label, pos }`.
function nodeRef(s, pos, refuse) {
  const m = ID.exec(s.slice(pos));
  if (!m) refuse(`expected a node id at "${s.slice(pos)}"`);
  const id = m[0];
  let at = pos + id.length;
  let label;
  const rest = s.slice(at);
  if (/^[({>]/.test(rest) || /^\[[([/\\]/.test(rest)) refuse(`node ${id} has a shape other than a rectangle`);
  if (rest.startsWith('["')) {
    const close = rest.indexOf('"]', 2);
    if (close === -1) refuse(`node ${id}'s quoted label is not closed with "]`);
    label = rest.slice(2, close);
    at += close + 2;
  } else if (rest.startsWith('[')) {
    const close = rest.indexOf(']');
    if (close === -1) refuse(`node ${id}'s label is not closed with ]`);
    label = rest.slice(1, close);
    if (/["[]/.test(label)) refuse(`node ${id}'s label holds a quote or bracket; quote the whole label`);
    at += close + 1;
  }
  if (label !== undefined && label.trim() === '') refuse(`node ${id}'s label contains nothing`);
  return { id, label: label === undefined ? undefined : mermaidText(label.trim()), pos: at };
}

function skipSpace(s, pos) {
  while (pos < s.length && (s[pos] === ' ' || s[pos] === '\t')) pos++;
  return pos;
}

// `marks` are the renderer's own classes by name, each already a style: the chart takes them as its classDefs, and a
// `classDef` naming one refuses.
function parseFlowchart(lines, block, marks) {
  const sig = significant(lines);
  const nodes = new Map();
  const edges = [];
  const classDefs = new Map(marks);
  const classLines = [];

  function declare(ref, refuse) {
    const known = nodes.get(ref.id);
    if (!known) {
      nodes.set(ref.id, { id: ref.id, label: ref.label, cls: null });
    } else if (ref.label !== undefined) {
      if (known.label === undefined) known.label = ref.label;
      else if (known.label !== ref.label) refuse(`node ${ref.id} is declared twice with different labels`);
    }
  }

  for (const { line, text } of sig.slice(1)) {
    const refuse = (msg) => fail(msg, { block, line });
    const s = text.trim();
    if (REFUSED_WORDS.test(s)) refuse(`"${REFUSED_WORDS.exec(s)[1]}" is not supported`);
    let m;
    if ((m = /^classDef\s+([A-Za-z_][\w-]*)\s+(\S.*)$/.exec(s))) {
      if (marks.has(m[1])) refuse(`classDef ${m[1]} is refused: the page owns the ${m[1]} mark's colors`);
      classDefs.set(m[1], classStyle(m[2].trim(), refuse));
      continue;
    }
    if ((m = /^class\s+([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s+([A-Za-z_][\w-]*)$/.exec(s))) {
      classLines.push({ line, ids: m[1].split(',').map((x) => x.trim()), name: m[2] });
      continue;
    }
    if (/^class(Def)?\b/.test(s)) refuse(`malformed ${s.split(/\s/)[0]} statement`);
    const from = nodeRef(s, 0, refuse);
    let pos = skipSpace(s, from.pos);
    if (pos === s.length) {
      declare(from, refuse);
      continue;
    }
    const arrow = s.slice(pos);
    if (!arrow.startsWith('-->') || /^-->[->]/.test(arrow)) {
      if (/^[-=.~<ox]/.test(arrow)) refuse(`edge form "${arrow.split(/[\s|A-Za-z]/)[0] || arrow}" is not supported; use --> or -->|verb|`);
      refuse(`unexpected text "${arrow}"`);
    }
    pos = skipSpace(s, pos + 3);
    let label;
    if (s[pos] === '|') {
      const close = s.indexOf('|', pos + 1);
      if (close === -1) refuse('edge label is not closed with |');
      label = s.slice(pos + 1, close).trim();
      if (label.startsWith('"') && label.endsWith('"') && label.length >= 2) label = label.slice(1, -1).trim();
      if (label === '') refuse('edge label contains nothing');
      label = mermaidText(label);
      pos = skipSpace(s, close + 1);
    }
    const to = nodeRef(s, pos, refuse);
    pos = skipSpace(s, to.pos);
    if (pos !== s.length) {
      if (s.slice(pos).startsWith('-->')) refuse('a chained edge is not supported; write one edge per line');
      refuse(`unexpected text "${s.slice(pos)}"`);
    }
    declare(from, refuse);
    declare(to, refuse);
    edges.push({ from: from.id, to: to.id, label });
  }

  for (const c of classLines) {
    const refuse = (msg) => fail(msg, { block, line: c.line });
    if (!classDefs.has(c.name)) refuse(`class ${c.name} has no classDef`);
    for (const id of c.ids) {
      if (!nodes.has(id)) refuse(`class names unknown node ${id}`);
      const node = nodes.get(id);
      if (c.name === 'unverified') {
        Object.assign(node, { unverified: true, unverifiedLine: c.line });
      } else if (node.cls === c.name) {
        refuse(`node ${id} repeats its class ${c.name}, first set on line ${node.clsLine}`);
      } else if (node.cls) {
        refuse(`node ${id} takes a second class ${c.name}; its class ${node.cls} is on line ${node.clsLine}`);
      } else {
        Object.assign(node, { cls: c.name, clsLine: c.line });
      }
    }
  }
  if (nodes.size === 0) fail('the flowchart draws no node', { block, line: sig[0].line });
  for (const n of nodes.values()) {
    n.labeled = n.label !== undefined; // a node the source names by id alone takes its id as label and stays unlabeled
    if (!n.labeled) n.label = n.id;
  }
  return { nodes: [...nodes.values()], edges, classDefs };
}

module.exports = { parseFlowchart };
