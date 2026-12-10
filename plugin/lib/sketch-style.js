'use strict';

// sketch-style.js: the presentation a design sketch page owns (ADR 0321, INV-0243): the stylesheet the page inlines
// and the four marks (`add`, `chg`, `del`, `unverified`) with their diagram colors. A fragment defines none of them.

// Each mark's diagram style, as the flowchart drawer reads it: `{ fill, stroke, width }`, plus `dash` for a dashed outline.
const MARKS = new Map([
  ['add', { fill: '#ecfdf5', stroke: '#059669', width: 2 }],
  ['chg', { fill: '#fffbeb', stroke: '#d97706', width: 2 }],
  ['del', { fill: '#fef2f2', stroke: '#dc2626', width: 2 }],
  ['unverified', { fill: '#f5f3ff', stroke: '#7c3aed', width: 2, dash: '6 3' }],
]);

const STYLESHEET = `
:root { color-scheme: light; --ink:#0f172a; --muted:#64748b; --line:#e2e8f0; --add:#059669; --chg:#d97706; --del:#dc2626; --unverified:#7c3aed; }
* { box-sizing: border-box; }
body { margin:0 auto; max-width:1100px; padding:24px 20px 64px; font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif; color:var(--ink); background:#fff; }
h1 { margin:0 0 4px; font-size:26px; }
h2 { margin:32px 0 12px; font-size:18px; border-bottom:1px solid var(--line); padding-bottom:4px; }
h3 { margin:0 0 6px; font-size:16px; }
.summary p { margin:4px 0; }
.summary .label { font-weight:600; }
.wins { margin:4px 0 0; padding-left:20px; }
.diagrams { display:grid; gap:16px; grid-template-columns:1fr 1fr; }
.diagrams.options { grid-template-columns:repeat(auto-fit,minmax(320px,1fr)); }
.diagrams.one { grid-template-columns:1fr; }
.diagram { border:1px solid var(--line); border-radius:6px; padding:8px; overflow-x:auto; }
.diagram figcaption { color:var(--muted); font-size:12px; text-transform:uppercase; letter-spacing:.04em; margin-bottom:4px; }
.legend { color:var(--muted); font-size:12px; margin:8px 0 0; }
.legend span { margin-right:12px; }
.legend .add { color:var(--add); } .legend .chg { color:var(--chg); } .legend .del { color:var(--del); }
.legend .unverified { color:var(--unverified); text-decoration:underline dashed; }
.cards { display:grid; gap:12px; grid-template-columns:repeat(auto-fill,minmax(320px,1fr)); }
.card { border:1px solid var(--line); border-left:4px solid var(--muted); border-radius:6px; padding:10px 12px; }
.card p { margin:4px 0; }
.card .num { color:var(--muted); margin-right:6px; }
.card .kind { color:var(--muted); font-size:12px; text-transform:uppercase; letter-spacing:.04em; }
.card .badge { float:right; font-size:11px; font-weight:600; text-transform:uppercase; }
.card .shapes code, .card .edges code { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; }
.card .edges { margin:4px 0; padding-left:18px; }
.card .verb { color:var(--muted); }
.card .verb::after { content:" \\2192 "; }
.status-added { border-left-color:var(--add); } .status-added .badge { color:var(--add); }
.status-changed { border-left-color:var(--chg); } .status-changed .badge { color:var(--chg); }
.status-deleted { border-left-color:var(--del); } .status-deleted .badge { color:var(--del); }
.superseded { opacity:.55; }
.superseded h3 { text-decoration:line-through; }
.note { color:var(--muted); font-size:13px; }
.screens { display:grid; gap:16px; grid-template-columns:repeat(auto-fit,minmax(320px,1fr)); }
.screen { margin:0; border:1px solid var(--line); border-radius:6px; padding:8px; }
.screen figcaption { color:var(--muted); font-size:12px; text-transform:uppercase; letter-spacing:.04em; margin-bottom:4px; }
.wf-screen, .wf-box, .wf-text, .wf-button, .wf-input, .wf-image, .wf-list { font-family:"Comic Sans MS","Segoe Print",cursive,sans-serif; color:#475569; }
.wf-screen { background:#f1f5f9; border:2px solid #94a3b8; border-radius:4px; padding:12px; }
.wf-box { background:#f8fafc; border:1.5px dashed #94a3b8; border-radius:3px; padding:8px; margin:6px 0; }
.wf-text { margin:6px 0; color:#64748b; }
.wf-button { display:inline-block; background:#e2e8f0; border:1.5px solid #94a3b8; border-radius:3px; padding:3px 12px; margin:4px 4px 4px 0; }
.wf-input { display:inline-block; min-width:140px; background:#fff; border:1.5px solid #94a3b8; border-radius:3px; padding:3px 8px; margin:4px 4px 4px 0; color:#94a3b8; }
.wf-image { display:block; min-height:60px; background:repeating-linear-gradient(45deg,#e2e8f0,#e2e8f0 6px,#f1f5f9 6px,#f1f5f9 12px); border:1.5px solid #94a3b8; padding:8px; }
.wf-list { margin:6px 0; padding-left:20px; }
`.trim();

module.exports = { MARKS, STYLESHEET };
