'use strict';

// sketch-question.js: an open question's options applied to the after flowchart, or a refusal naming the option's
// line (ADR 0324). An option is a `flowchart TB` line and then `+ <node or edge>` and `- <node or edge>` lines in the
// flowchart subset. Elements match by parse: a node by id, an edge by source, target, and label. The result of one
// option is a state of marked nodes and edges, drawn as an overlay or written back as the settled after diagram.

const { fail } = require('./refusal.js');
const { significant } = require('./sketch-source.js');
const { MARKS } = require('./sketch-style.js');
const { parseFlowchart } = require('./sketch-flowchart.js');

const edgeText = (e) => `${e.from} -->${e.label === undefined ? '' : `|${e.label}|`} ${e.to}`;

// Refuses a question with no `question` field, fewer than two options, options of both kinds, `.html` options with
// no `screen` field, or a `screen` field over `.mmd` options, naming the fragment.
function checkQuestion(q) {
  if (!q.fields) fail('the question holds no "question" fragment', { fragment: 'question/question' });
  if (q.options.length < 2) fail(`a question holds at least two options, and this one holds ${q.options.length}`, { fragment: 'question' });
  const odd = q.options.find((o) => o.kind !== q.options[0].kind);
  if (odd) fail('a question mixes .mmd and .html options; its options are all flowchart deltas or all wireframes', { fragment: odd.rel });
  const screen = q.fields.screen;
  if (q.options[0].kind === 'html' && !screen) fail('.html options need a "screen: <name>" field in question/question', { fragment: q.options[0].rel });
  if (q.options[0].kind === 'mmd' && screen) fail('a "screen" field belongs to .html options; these options are .mmd', { fragment: 'question/question', line: screen.line });
  if (screen && !/^[A-Za-z0-9_-]+$/.test(screen.text)) fail(`"${screen.text}" is no screen name; a name is letters, digits, "_" and "-"`, { fragment: 'question/question', line: screen.line });
}

// An option's lines as `[{ sign, line, edge, nodes }]` (an edge line) or `[{ sign, line, node }]` (a node line).
function parseOption(lines) {
  const sig = significant(lines);
  if (sig.length === 0 || sig[0].text.trim() !== 'flowchart TB') {
    fail('an option starts with the line "flowchart TB"', { line: sig.length ? sig[0].line : 1 });
  }
  const ops = sig.slice(1).map(({ line, text }) => {
    const m = /^([+-])[ \t]+(\S.*)$/.exec(text.trim());
    if (!m || /^class(Def)?\b/.test(m[2])) fail('an option line reads "+ <node or edge>" or "- <node or edge>"', { line });
    const chart = parseFlowchart([{ line: 1, text: 'flowchart TB' }, { line, text: m[2] }], 0, MARKS);
    return chart.edges.length ? { sign: m[1], line, edge: chart.edges[0], nodes: chart.nodes } : { sign: m[1], line, node: chart.nodes[0] };
  });
  if (ops.length === 0) fail('an option holds no "+" or "-" line', { line: sig[0].line });
  return ops;
}

// Gives the added node `known` the explicit label of `ref`, and refuses a label that differs from one it already holds.
function relabel(known, ref, refuse) {
  if (known.labeled && known.label !== ref.label) {
    refuse(`labels the node ${ref.id} "${ref.label}", but this option already labels it "${known.label}"`);
  }
  Object.assign(known, { label: ref.label, labeled: true });
}

// The after flowchart `chart` with the option's `ops` applied: `{ nodes, edges }`, each element carrying `mark`
// (`add`, `del`, or null for one the option leaves alone).
function applyOption(chart, ops) {
  const nodes = chart.nodes.map((n) => ({ ...n, mark: null }));
  const edges = chart.edges.map((e) => ({ ...e, mark: null }));
  const findNode = (id) => nodes.find((n) => n.id === id);
  const findEdge = (e) => edges.find((x) => x.from === e.from && x.to === e.to && x.label === e.label);
  const dropped = [];
  const implicit = new Set(); // ids this option added through an edge line, not yet labeled by a node line
  for (const op of ops) {
    const refuse = (msg) => fail(msg, { line: op.line });
    const add = op.sign === '+';
    if (op.edge) {
      const hit = findEdge(op.edge);
      if (add) {
        if (hit) refuse(hit.mark === 'del' ? `the edge ${edgeText(op.edge)} is already removed by this option` : `adds the edge ${edgeText(op.edge)}, which the after diagram already holds`);
        for (const n of op.nodes) {
          const known = findNode(n.id);
          if (!known) { nodes.push({ ...n, cls: null, mark: 'add' }); implicit.add(n.id); }
          else if (known.mark === 'add' && n.labeled) relabel(known, n, refuse);
        }
        edges.push({ ...op.edge, mark: 'add' });
      } else {
        if (!hit || hit.mark === 'del') refuse(`removes the edge ${edgeText(op.edge)}, which the after diagram does not hold`);
        if (hit.mark === 'add') edges.splice(edges.indexOf(hit), 1);
        else hit.mark = 'del';
      }
    } else {
      const hit = findNode(op.node.id);
      if (add) {
        if (hit && !implicit.has(hit.id)) refuse(`adds the node ${op.node.id}, which the after diagram already holds`);
        if (hit) { // labels a node an earlier edge line of this option added
          if (op.node.labeled) relabel(hit, op.node, refuse);
          implicit.delete(hit.id);
        }
        else nodes.push({ ...op.node, cls: null, mark: 'add' });
      } else {
        if (!hit || hit.mark === 'del') refuse(`removes the node ${op.node.id}, which the after diagram does not hold`);
        if (hit.mark === 'add') nodes.splice(nodes.indexOf(hit), 1);
        else hit.mark = 'del';
        dropped.push({ id: op.node.id, line: op.line });
      }
    }
  }
  for (const d of dropped) {
    const left = edges.find((e) => e.mark !== 'del' && (e.from === d.id || e.to === d.id));
    if (left) fail(`removes the node ${d.id} but not the edge ${edgeText(left)}`, { line: d.line });
  }
  return { nodes, edges };
}

// The state drawn as a flowchart: an added node takes the `add` mark and a removed one the `del` mark, and each
// edge keeps its `mark` for the drawer.
function overlayChart(state, classDefs) {
  return { nodes: state.nodes.map((n) => ({ ...n, cls: n.mark || n.cls })), edges: state.edges, classDefs };
}

const encode = (s) => s.replace(/</g, '#lt;').replace(/>/g, '#gt;');

// The after.mmd text of the state with every removed element gone: the nodes and edges, then the source's own
// classes. simplicity: comments and blank lines of the old after.mmd are not kept.
function settledText(state, classDefs) {
  const out = ['flowchart TB'];
  const kept = state.nodes.filter((n) => n.mark !== 'del');
  for (const n of kept) out.push(`  ${n.id}["${encode(n.label)}"]`);
  for (const e of state.edges.filter((x) => x.mark !== 'del')) {
    out.push(`  ${e.from} -->${e.label === undefined ? '' : `|"${encode(e.label)}"|`} ${e.to}`);
  }
  for (const [name, s] of classDefs) {
    if (MARKS.has(name)) continue;
    const parts = [s.fill && `fill:${s.fill}`, s.stroke && `stroke:${s.stroke}`, s.width !== undefined && `stroke-width:${s.width}px`];
    out.push(`  classDef ${name} ${parts.filter(Boolean).join(',')}`);
  }
  for (const n of kept) {
    if (n.mark === 'add') out.push(`  class ${n.id} add`);
    else if (n.cls) out.push(`  class ${n.id} ${n.cls}`);
    if (n.unverified) out.push(`  class ${n.id} unverified`);
  }
  return out.join('\n') + '\n';
}

module.exports = { applyOption, checkQuestion, overlayChart, parseOption, settledText };
