'use strict';

// sketch-cards.js: a design sketch's decision and component cards derived from the fragments and the parsed
// diagrams, or a refusal naming the fragment and its line (ADR 0321). Decisions sort by number and carry what
// supersedes them. A component's status and interactions are read from the diagrams, never written.

const { fail } = require('./refusal.js');

// The decisions in numeric order, each `{ n, rel, f, supersedes, supersededBy }`: `supersedes` the number it replaces
// or null, `supersededBy` the numbers of the decisions that replace it.
function decisionCards(decisions) {
  const cards = decisions.map((d) => ({ n: Number(d.id), rel: d.rel, f: d.f, supersedes: null, supersededBy: [] }))
    .sort((a, b) => a.n - b.n);
  const byNumber = new Map();
  for (const c of cards) {
    if (byNumber.has(c.n)) fail(`repeats the decision number ${c.n} of ${byNumber.get(c.n).rel}`, { fragment: c.rel });
    byNumber.set(c.n, c);
  }
  for (const c of cards) {
    const field = c.f.supersedes;
    if (!field) continue;
    const refuse = (msg) => fail(msg, { fragment: c.rel, line: field.line });
    if (!/^[0-9]+$/.test(field.text)) refuse(`supersedes "${field.text}" is no decision number`);
    const target = Number(field.text);
    if (target === c.n) refuse('a decision cannot supersede itself');
    if (!byNumber.has(target)) refuse(`supersedes decision ${target}, which does not exist`);
    c.supersedes = target;
    byNumber.get(target).supersededBy.push(c.n);
  }
  const looped = cards.filter((c) => {
    let at = c;
    for (let i = 0; i < cards.length && at.supersedes !== null; i++) {
      at = byNumber.get(at.supersedes);
      if (at === c) return true;
    }
    return false;
  });
  if (looped.length > 0) fail('is part of a supersession cycle', { fragment: looped[0].rel });
  return cards;
}

// The nodes of `chart` labeled `name`.
function labeled(chart, name) {
  return chart ? chart.nodes.filter((n) => n.label === name) : [];
}

// The component cards in file-name order, each `{ rel, f, status, interactions }`: `status` added, changed, or
// deleted, `interactions` the outgoing edges of the card's node in the after diagram as `{ verb, to }`.
function componentCards(components, before, after) {
  return components.map((c) => {
    const name = c.f.name.text;
    const refuse = (msg, field = 'name') => fail(msg, { fragment: c.rel, line: c.f[field].line });
    const inAfter = labeled(after, name);
    const inBefore = labeled(before, name);
    if (inAfter.length > 1) refuse(`the name "${name}" labels ${inAfter.length} nodes in after.mmd`);
    if (inBefore.length > 1) refuse(`the name "${name}" labels ${inBefore.length} nodes in before.mmd`);
    let status;
    if (inAfter.length === 1) {
      const mark = inAfter[0].cls;
      if (mark === 'add') status = 'added';
      else if (mark === 'chg' && inBefore.length === 1 && inBefore[0].cls === 'chg') status = 'changed';
      else if (mark === 'chg') refuse(`the node "${name}" is marked chg in after.mmd and not in before.mmd`);
      else refuse(`the node "${name}" in after.mmd is marked neither add nor chg, so it has no card`);
    } else if (inBefore.length === 1) {
      status = 'deleted';
    } else {
      refuse(`the name "${name}" labels no node in before.mmd or after.mmd`);
    }
    for (const field of ['now', 'after']) {
      if (status === 'changed' && !c.f[field]) fail(`missing required field "${field}" on a changed component`, { fragment: c.rel });
      if (status !== 'changed' && c.f[field]) refuse(`field "${field}" belongs to a changed component, and this one is ${status}`, field);
    }
    const interactions = status === 'deleted' ? [] : after.edges.filter((e) => e.from === inAfter[0].id)
      .map((e) => ({ verb: e.label, to: after.nodes.find((n) => n.id === e.to).label }));
    return { rel: c.rel, f: c.f, status, interactions };
  });
}

module.exports = { componentCards, decisionCards };
