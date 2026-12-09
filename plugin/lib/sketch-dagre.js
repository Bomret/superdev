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
// source order. Returns the node centres, each edge's points and label centre.
function layout(nodes, edges) {
  const d = load();
  const g = new d.graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: 'TB', nodesep: 40, ranksep: 50, edgesep: 20 });
  // graphlib keys plain objects by id, so an id such as `constructor` or `__proto__` reaches `Object.prototype`:
  // the layout sees opaque keys instead.
  const key = new Map(nodes.map((n, i) => [n.id, `n${i}`]));
  for (const n of nodes) g.setNode(key.get(n.id), { width: n.width, height: n.height });
  edges.forEach((e, i) => g.setEdge(key.get(e.from), key.get(e.to), { width: e.width, height: e.height, labelpos: 'c' }, `e${i}`));
  d.layout(g);
  return {
    nodes: nodes.map((n) => ({ x: g.node(key.get(n.id)).x, y: g.node(key.get(n.id)).y })),
    edges: edges.map((e, i) => {
      const l = g.edge(key.get(e.from), key.get(e.to), `e${i}`);
      return { points: l.points.map((p) => ({ x: p.x, y: p.y })), x: l.x, y: l.y };
    }),
  };
}

module.exports = { layout };
