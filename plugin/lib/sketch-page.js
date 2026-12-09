'use strict';

// sketch-page.js: a design sketch's source turned into its rendered page, every block parsed and laid out before
// any text is produced, or a refusal (ADR 0319). Each block's text is replaced by its `<svg>`, and every byte
// outside the blocks' text passes through.

const { fail } = require('./refusal.js');
const { blocks, significant } = require('./sketch-source.js');
const { scanSource } = require('./sketch-scan.js');
const { parseFlowchart } = require('./sketch-flowchart.js');
const { drawFlowchart, layoutFlowchart } = require('./sketch-flowchart-svg.js');
const { parseSequence } = require('./sketch-sequence.js');
const { drawSequence } = require('./sketch-sequence-svg.js');

// The block parsed and laid out, ready to draw, by the diagram type its first significant line names.
function prepare(block) {
  const sig = significant(block.lines);
  if (sig.length === 0) {
    const line = block.lines[0].line;
    return fail('the block is empty', { block: block.ordinal, line });
  }
  const head = sig[0].text.trim();
  if (head === 'flowchart TB') {
    const chart = parseFlowchart(block.lines, block.ordinal);
    const laid = layoutFlowchart(chart);
    return () => drawFlowchart(chart, laid, block.ordinal);
  }
  if (head === 'sequenceDiagram') {
    const chart = parseSequence(block.lines, block.ordinal);
    return () => drawSequence(chart, block.ordinal);
  }
  return fail(`diagram type "${head}" is not supported; the first line is "flowchart TB" or "sequenceDiagram"`,
    { block: block.ordinal, line: sig[0].line });
}

function renderPage(text) {
  scanSource(text);
  const found = blocks(text);
  const drawers = found.map(prepare);
  let out = '';
  let at = 0;
  found.forEach((b, i) => {
    out += text.slice(at, b.start) + drawers[i]();
    at = b.end;
  });
  return out + text.slice(at);
}

module.exports = { renderPage };
