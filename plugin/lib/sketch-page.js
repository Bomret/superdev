'use strict';

// sketch-page.js: a design sketch's source turned into its page, every diagram parsed and every card derived before
// any text is produced, or a refusal (ADR 0321). The page skeleton is the renderer's: header text, the before and
// after diagrams as inline `<svg>`, then the mockups as wireframes, then decision and component cards, with the stylesheet inline. Every text taken
// from a fragment is HTML-escaped once. A forming page carries a five-second refresh with no URL.

const { fail } = require('./refusal.js');
const { inFragment, significant } = require('./sketch-source.js');
const { MARKS, STYLESHEET } = require('./sketch-style.js');
const { parseFlowchart } = require('./sketch-flowchart.js');
const { drawFlowchart, layoutFlowchart } = require('./sketch-flowchart-svg.js');
const { parseSequence } = require('./sketch-sequence.js');
const { drawSequence } = require('./sketch-sequence-svg.js');
const { componentCards, decisionCards } = require('./sketch-cards.js');
const { esc } = require('./sketch-svg.js');
const { applyOption, checkQuestion, overlayChart, parseOption, settledText } = require('./sketch-question.js');

// A diagram fragment `{ rel, lines }` parsed and drawn as `{ kind, chart, svg }`; `ordinal` keeps ids apart.
function diagram({ rel, lines }, ordinal, final) {
  return inFragment(rel, () => {
    const sig = significant(lines);
    if (sig.length === 0) return fail('the diagram is empty', { line: 1 });
    const head = sig[0].text.trim();
    if (head === 'flowchart TB') {
      const chart = parseFlowchart(lines, ordinal, MARKS);
      if (final) {
        const open = chart.nodes.find((n) => n.unverified);
        if (open) fail(`the node "${open.label}" is still marked unverified; check it against the code before the final render`, { line: open.unverifiedLine });
      }
      return { kind: 'flowchart', chart, svg: drawFlowchart(chart, layoutFlowchart(chart), ordinal) };
    }
    if (head === 'sequenceDiagram') return { kind: 'sequence', svg: drawSequence(parseSequence(lines, ordinal), ordinal) };
    return fail(`diagram type "${head}" is not supported; the first line is "flowchart TB" or "sequenceDiagram"`, { line: sig[0].line });
  });
}

const p = (cls, label, text) => `<p class="${cls}">${label ? `<span class="label">${esc(label)}</span> ` : ''}${esc(text)}</p>`;

function summary(header) {
  if (!header) return '';
  const wins = (header.win || []).map((w) => `<li>${esc(w.text)}</li>`).join('');
  return '<section class="summary" id="summary">'
    + p('problem', 'Problem.', header.problem.text) + p('solution', 'Solution.', header.solution.text)
    + (wins ? `<h2>Wins</h2><ul class="wins">${wins}</ul>` : '') + '</section>';
}

function diagrams(before, after) {
  const fig = (id, title, d) => `<figure class="diagram" id="${id}"><figcaption>${title}</figcaption>${d.svg}</figure>`;
  const shown = [before && fig('before', 'Before', before), after && fig('after', 'After', after)].filter(Boolean);
  if (shown.length === 0) return '';
  const legend = '<p class="legend"><span class="add">Added</span><span class="chg">Changed</span>'
    + '<span class="del">Deleted</span><span class="unverified">Unverified</span></p>';
  return `<section id="diagrams"><div class="diagrams ${shown.length === 1 ? 'one' : 'two'}">${shown.join('')}</div>${legend}</section>`;
}

function decisionSection(cards) {
  if (cards.length === 0) return '';
  const html = cards.map((c) => {
    const f = c.f;
    return `<article class="card decision${c.supersededBy.length ? ' superseded' : ''}" id="decision-${c.n}">`
      + `<h3><span class="num">${c.n}</span>${esc(f.decision.text)}</h3>`
      + p('why', 'Why.', f.why.text)
      + (f['instead of'] ? p('instead', 'Instead of.', f['instead of'].text) : '')
      + (f.adr ? p('adr', 'ADR.', f.adr.text) : '')
      + (c.supersededBy.length
        ? `<p class="note">Superseded by ${c.supersededBy.map((n) => `<a href="#decision-${n}">decision ${n}</a>`).join(', ')}.</p>` : '')
      + '</article>';
  });
  return `<section id="decisions"><h2>Decisions</h2><div class="cards">${html.join('')}</div></section>`;
}

// The open question: its text and each option as the whole after flowchart with the option's marks, side by side.
// Each option's svg takes the ordinal after the diagrams' own (3, 4, ...).
function requireFlowchart(q, after) {
  const refuse = (msg) => fail(msg, { fragment: q.options[0].rel });
  if (!after) refuse('an option marks the after diagram, and the source holds no after.mmd');
  if (after.kind !== 'flowchart') {
    refuse('options need a flowchart, and after.mmd is a sequenceDiagram; an option marks the added and removed nodes and edges of the after flowchart');
  }
}

function screenSection(mockups) {
  if (mockups.length === 0) return '';
  const figs = mockups.map((m) => `<figure class="screen" id="screen-${m.name}"><figcaption>${esc(m.name)}</figcaption>${m.text.trim()}</figure>`);
  return `<section id="screens"><h2>Screens</h2><div class="screens">${figs.join('')}</div></section>`;
}

function questionSection(q, after) {
  checkQuestion(q);
  if (q.options[0].kind === 'html') {
    const figs = q.options.map((o) => `<figure class="screen option" id="option-${o.letter}"><figcaption>Option ${o.letter.toUpperCase()}</figcaption>${o.text.trim()}</figure>`);
    return `<section id="question"><h2>Open question</h2>${p('question', '', q.fields.question.text)}`
      + `<div class="screens options">${figs.join('')}</div></section>`;
  }
  requireFlowchart(q, after);
  const figs = q.options.map((o, i) => inFragment(o.rel, () => {
    const chart = overlayChart(applyOption(after.chart, parseOption(o.lines)), after.chart.classDefs);
    return `<figure class="diagram option" id="option-${o.letter}"><figcaption>Option ${o.letter.toUpperCase()}</figcaption>`
      + `${drawFlowchart(chart, layoutFlowchart(chart), i + 3)}</figure>`;
  }));
  return `<section id="question"><h2>Open question</h2>${p('question', '', q.fields.question.text)}`
    + `<div class="diagrams options">${figs.join('')}</div></section>`;
}

const BADGE = { added: 'Added', changed: 'Changed', deleted: 'Deleted' };

function componentSection(cards) {
  if (cards.length === 0) return '';
  const html = cards.map((c) => {
    const f = c.f;
    const edges = c.interactions.map((e) => `<li>${e.verb === undefined ? '' : `<span class="verb">${esc(e.verb)}</span>`}<span class="to">${esc(e.to)}</span></li>`);
    const shapes = f.shapes ? f.shapes.text.split(',').map((s) => s.trim()).filter(Boolean).map((s) => `<code>${esc(s)}</code>`).join(', ') : '';
    return `<article class="card component status-${c.status}">`
      + `<span class="badge">${BADGE[c.status]}</span>`
      + (f.kind ? `<div class="kind">${esc(f.kind.text)}</div>` : '')
      + `<h3>${esc(f.name.text)}</h3>`
      + p('why', '', f.why.text)
      + (c.status === 'changed' ? p('now', 'Now.', f.now.text) + p('after', 'After.', f.after.text) : '')
      + (edges.length ? `<ul class="edges">${edges.join('')}</ul>` : '')
      + (shapes ? `<p class="shapes">${shapes}</p>` : '')
      + '</article>';
  });
  return `<section id="components"><h2>Components</h2><div class="cards">${html.join('')}</div></section>`;
}

// The page for the source `src` of the design named `name`. `final` leaves out the refresh and refuses an
// unverified mark.
function renderPage(src, name, { final }) {
  const before = src.before && diagram(src.before, 1, final);
  const after = src.after && diagram(src.after, 2, final);
  const decisions = decisionCards(src.decisions);
  if (src.components.length > 0) {
    const seq = [before, after].find((d) => d && d.kind === 'sequence');
    if (seq) {
      fail(`component cards need a flowchart, and ${seq === before ? 'before.mmd' : 'after.mmd'} is a sequenceDiagram; a card reads its status from the node marks, and a deleted card from the before flowchart`,
        { fragment: src.components[0].rel });
    }
  }
  const components = componentCards(src.components, before && before.chart, after && after.chart);
  return '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
    + (final ? '' : '<meta http-equiv="refresh" content="5">\n')
    + `<title>${esc(name)}</title>\n<style>\n${STYLESHEET}\n</style>\n</head>\n<body>\n<h1>${esc(name)}</h1>\n`
    + [summary(src.header), diagrams(before, after), screenSection(src.mockups), src.question && questionSection(src.question, after),
      decisionSection(decisions), componentSection(components)].filter(Boolean).join('\n')
    + '\n</body>\n</html>\n';
}

// The source with option `letter` of its question settled, and the file that changes: for flowchart options
// `after.mmd`, the after diagram being what the option's overlay showed; for wireframe options `mockups/<screen>.html`,
// created or replaced by the option. The question is gone. The source is returned changed in memory only, for the
// caller to render and then write: `{ file, text, src }`.
function settle(src, letter) {
  const q = src.question;
  checkQuestion(q);
  const opt = q.options.find((o) => o.letter === letter);
  if (opt.kind === 'html') {
    const name = q.fields.screen.text;
    const mockup = { name, rel: `mockups/${name}.html`, text: opt.text };
    const mockups = [...src.mockups.filter((m) => m.name !== name), mockup].sort((a, b) => (a.name < b.name ? -1 : 1));
    return { file: mockup.rel, text: opt.text, src: { ...src, mockups, question: null } };
  }
  const after = src.after && diagram(src.after, 2, false);
  requireFlowchart(q, after);
  const text = inFragment(opt.rel, () => settledText(applyOption(after.chart, parseOption(opt.lines)), after.chart.classDefs));
  const lines = text.split('\n').map((t, i) => ({ line: i + 1, text: t }));
  return { file: 'after.mmd', text, src: { ...src, after: { rel: src.after.rel, lines }, question: null } };
}

module.exports = { renderPage, settle };
