'use strict';

// adf-run-state.js: the published run-state section of an Atlassian Document Format (ADF) document, found and replaced (ADR 0368, INV-0287).
//
// A repository owns the section its Repository component names, or the one with no name. The section is a level-2 heading among the direct children of the root and, before the next heading of level 1 or 2, the
// code block whose text holds a run-state marker. Every other node there belongs to a person and stays.

const { fail } = require('./refusal.js');
const { paragraphText } = require('./adf-paragraph.js');
const { printable } = require('./printable.js');

const sectionName = (component) => (component === undefined ? 'Run state' : `Run state (${component})`);
const SECTION_NAME_RE = /^Run state(?: \([^]+\))?$/;
const quoted = (name) => `"${printable(name)}"`;

// The run-state section of `doc` that `component` names. `isMarker` tests one line of text. `present` says whether its heading
// stands, `others` holds the quoted names of the run-state sections it does not own, and `unowned` says whether a run-state block stands at the root under no run-state heading. `text()` returns the text of its one run-state block and refuses a damaged section by name. `replace(text)` edits `doc`: one
// run-state block that holds `text` directly after the heading, or a new section at the end where the heading is absent.
function runStateSection(doc, component, isMarker) {
  const name = sectionName(component);
  const isBlock = (n) => n?.type === 'codeBlock' && paragraphText(n).split(/\r?\n/).some(isMarker);
  const nodes = doc.content;
  const titles = nodes.map((n) => (n?.type === 'heading' && n.attrs?.level === 2 ? paragraphText(n) : ''));
  const starts = titles.flatMap((title, i) => (title === name ? [i] : []));
  const others = titles.filter((title) => title !== name && SECTION_NAME_RE.test(title)).map(quoted);
  const end = nodes.findIndex((n, i) => i > starts[0] && n?.type === 'heading' && n.attrs?.level <= 2);
  const blocks = starts.length ? nodes.slice(starts[0] + 1, end < 0 ? nodes.length : end)
    .filter(isBlock) : [];
  let sectioned = false;
  const unowned = nodes.some((n, i) => {
    if (n?.type === 'heading' && n.attrs?.level <= 2) sectioned = SECTION_NAME_RE.test(titles[i]);
    return !sectioned && isBlock(n);
  });
  const shown = `anchor body's ${quoted(name)} section`;
  const checkOnce = () => {
    if (starts.length > 1) fail(`anchor body carries the heading ${quoted(name)} ${starts.length} times — which run state is meant cannot be resolved`);
  };
  return {
    present: starts.length > 0,
    others,
    unowned,
    text() {
      if (!starts.length) fail(`anchor body carries no ${quoted(name)} section${others.length ? `, only ${others.join(', ')}` : ''}`);
      checkOnce();
      if (!blocks.length) fail(`${shown} holds no code block with a run-state marker`);
      if (blocks.length > 1) fail(`${shown} holds ${blocks.length} code blocks with a run-state marker — which run state is meant cannot be resolved`);
      return paragraphText(blocks[0]);
    },
    replace(text) {
      checkOnce();
      const block = { type: 'codeBlock', content: [{ type: 'text', text }] };
      if (!starts.length) nodes.push({ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: name }] }, block);
      else {
        const heading = nodes[starts[0]];
        doc.content = nodes.flatMap((n) => (n === heading ? [n, block] : blocks.includes(n) ? [] : [n]));
      }
    },
  };
}

module.exports = { runStateSection };
