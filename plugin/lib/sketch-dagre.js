'use strict';

// sketch-dagre.js: the vendored dagre layout (`vendor/dagre/dagre.min.js`, ADR 0319), run through `node:vm` and read
// back from its `dagre` global. It loads on the first call, never at `require` time (INV-0068).

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FILE = path.join(__dirname, '..', 'vendor', 'dagre', 'dagre.min.js');

let dagre = null;

// The IIFE reads `structuredClone` while it lays out, and `console` only in its timing helper. `Date` and the
// other language built-ins come with the context itself.
function load() {
  if (!dagre) {
    const context = vm.createContext({ structuredClone, console });
    vm.runInContext(fs.readFileSync(FILE, 'utf8'), context, { filename: FILE });
    dagre = context.dagre;
  }
  return dagre;
}

// Lays out a top-to-bottom graph. `nodes` are `{ id, width, height }`, `edges` are `{ from, to, width, height }` in
// source order. Returns the node centres, each edge's points and label centre, and the graph's size.
function layout(nodes, edges) {
  const d = load();
  const g = new d.graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: 'TB', nodesep: 40, ranksep: 50, edgesep: 20, marginx: 12, marginy: 12 });
  for (const n of nodes) g.setNode(n.id, { width: n.width, height: n.height });
  edges.forEach((e, i) => g.setEdge(e.from, e.to, { width: e.width, height: e.height, labelpos: 'c' }, `e${i}`));
  d.layout(g);
  return {
    width: g.graph().width,
    height: g.graph().height,
    nodes: nodes.map((n) => ({ x: g.node(n.id).x, y: g.node(n.id).y })),
    edges: edges.map((e, i) => {
      const l = g.edge(e.from, e.to, `e${i}`);
      return { points: l.points.map((p) => ({ x: p.x, y: p.y })), x: l.x, y: l.y };
    }),
  };
}

module.exports = { layout };
