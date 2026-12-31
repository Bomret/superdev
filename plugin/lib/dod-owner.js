'use strict';

// dod-owner.js: the owner rule of a Definition-of-Done line on a shared anchor, and the slices map it reads.
// `dod-own`, at run init and in a plan revision, and `dod-check` at plan time apply this one rule (ADR 0285, ADR 0311).

const { fail } = require('./refusal.js');
const { readOptionFile, shown, QUALIFIED_TAG_RE } = require('./dod-line.js');
const { STORE_REF_RE } = require('./dod-tags.js');

// A slices-map key: a store reference, or, where the caller accepts them, a draft slice id.
const DRAFT_ID_RE = /^\d+$/;

// The slices file: one `<key> <component>` pair per line. The component runs to the end of the line.
// `draftIds` admits draft slice ids beside store references.
// Returns the key-to-component map. Refuses under `<verb> refused the slices file:` with one line per problem.
function readSlices(verb, file, { draftIds = false } = {}) {
  const slices = new Map();
  const problems = [];
  const isKey = (k) => STORE_REF_RE.test(k) || (draftIds && DRAFT_ID_RE.test(k));
  for (const raw of readOptionFile('--slices-file', file).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(\S+)\s+(\S.*)$/.exec(line);
    const what = draftIds ? '<key> <component>' : '<store-ref> <component>';
    if (!m || !isKey(m[1])) problems.push(`not a "${what}" pair: ${line}`);
    else if (!slices.has(m[1])) slices.set(m[1], m[2].trim());
    else {
      const two = slices.get(m[1]) !== m[2].trim() ? ', under two components' : '';
      problems.push(`${draftIds ? 'key' : 'reference'} ${m[1]} listed twice${two}: ${line}`);
    }
  }
  if (problems.length) fail(`${verb} refused the slices file:\n` + problems.map(shown).join('\n'));
  return slices;
}

// The owner of a checklist line's tag, as one of three results.
// `owner`: the component that owns the tag.
// `problem` and `fix`: what keeps the owner unknown, and how to fix it.
// `several`: for a tag naming slices of several components, each component with its tagged keys, in tag order.
function ownerOf(tag, slices, components, { draftIds = false } = {}) {
  if (!tag) return { problem: 'untagged line', fix: 'tag it with its slices, or with scope (<component>) or docs (<component>)' };
  if (tag === 'scope' || tag === 'docs') return { problem: `plain ${tag} tag`, fix: `name its repository: ${tag} (<component>)` };
  const q = QUALIFIED_TAG_RE.exec(tag);
  if (q) {
    if (!components.has(q[2])) return { problem: `${tag} names a component no slice carries`, fix: 'name a component the anchor\'s slices carry' };
    return { owner: q[2] };
  }
  const refs = tag.split(/,\s*/);
  if (!draftIds && refs.some((ref) => DRAFT_ID_RE.test(ref))) {
    return { problem: `id-form tag ${tag}`, fix: 'rewrite its slice ids into store references (scope.js dod-tags)' };
  }
  const unknown = refs.filter((ref) => !slices.has(ref));
  if (unknown.length) {
    return { problem: `tag names ${unknown.join(', ')}, which no slice under the anchor is`, fix: 'tag it with slices the anchor holds' };
  }
  const several = new Map();
  for (const ref of refs) {
    const c = slices.get(ref);
    if (!several.has(c)) several.set(c, []);
    several.get(c).push(ref);
  }
  if (several.size > 1) return { problem: `tag names slices of ${[...several.keys()].join(' and ')}`, several };
  return { owner: [...several.keys()][0] };
}

// The edges file: one `<from> <to>` line per `depends-on` edge, `<from>` blocked by `<to>`, each pair once.
// An edge a `**Gate:**` line marks reads `<from> <to> gate`.
// Returns each key's outgoing edges as `{ to, gate }`. Refuses under `<verb> refused the edges file:` with one line
// per problem.
function readEdges(verb, file, slices) {
  const out = new Map();
  const seen = new Set();
  const problems = [];
  for (const raw of readOptionFile('--edges-file', file).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(\S+)\s+(\S+)(?:\s+(gate))?$/.exec(line);
    if (!m) {
      problems.push(`not a "<from> <to>" or "<from> <to> gate" line: ${line}`);
      continue;
    }
    const [, from, to, gate] = m;
    const unknown = [from, to].filter((k) => !slices.has(k));
    if (unknown.length) problems.push(`edge names ${unknown.join(', ')}, which the slices map lacks: ${line}`);
    else if (seen.has(`${from} ${to}`)) problems.push(`edge ${from} ${to} listed twice: ${line}`);
    else if (gate && slices.get(from) === slices.get(to)) problems.push(`gate edge within one component ${slices.get(from)}: ${line}`);
    else {
      seen.add(`${from} ${to}`);
      if (!out.has(from)) out.set(from, []);
      out.get(from).push({ to, gate: Boolean(gate) });
    }
  }
  if (problems.length) fail(`${verb} refused the edges file:\n` + problems.map(shown).join('\n'));
  return out;
}

// The components a slice reaches, over same-component edges and gate edges, as `scope.js gate cycle` models them.
// A gate edge reaches every slice of the producer's component. An unmarked cross-component edge reaches nothing.
function reachedComponents(start, slices, edges, byComponent) {
  const visited = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const k = queue.shift();
    for (const { to, gate } of edges.get(k) || []) {
      let next = [];
      if (gate) next = byComponent.get(slices.get(to));
      else if (slices.get(to) === slices.get(k)) next = [to];
      for (const n of next) {
        if (!visited.has(n)) {
          visited.add(n);
          queue.push(n);
        }
      }
    }
  }
  return new Set([...visited].map((k) => slices.get(k)));
}

// The integrating repository of a line naming several components' slices (`several`, from `ownerOf`).
// It is the one component with a tagged slice that reaches every other tagged component.
// Returns null for no such component, or for more than one.
function integratingOwner(several, slices, edges) {
  const byComponent = new Map();
  for (const [k, c] of slices) {
    if (!byComponent.has(c)) byComponent.set(c, []);
    byComponent.get(c).push(k);
  }
  const owners = [...several].filter(([component, keys]) =>
    keys.some((k) => {
      const reached = reachedComponents(k, slices, edges, byComponent);
      return [...several.keys()].every((c) => c === component || reached.has(c));
    })
  );
  return owners.length === 1 ? { component: owners[0][0], keys: owners[0][1] } : null;
}

// The problem line for each of `Reachable:` and `Release risk:` that none of a component's own criteria begins with.
function missingOwnLines(component, ownCriteria) {
  const problems = [];
  for (const prefix of ['Reachable:', 'Release risk:']) {
    if (!ownCriteria.some((c) => c.trim().startsWith(prefix))) {
      problems.push(`${component} owns no ${prefix} line — fix: add one tagged with its slices or scope (${component})`);
    }
  }
  return problems;
}

module.exports = { readSlices, readEdges, ownerOf, integratingOwner, missingOwnLines };
