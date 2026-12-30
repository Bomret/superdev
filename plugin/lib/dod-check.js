'use strict';

// dod-check.js: the `dod-check` verb, the check of an anchor body.
// It checks the Absorbs line against the `(triage <ref>)` citations, the `Reachable:` criterion, the `Release risk:`
// categories, and the form of each qualified `scope` or `docs` tag (ADR 0233, INV-0189, INV-0137, ADR 0285).
// With a slices map holding several components, it also checks the owner of each line on a shared anchor.
// It then checks each component's own `Reachable:` and `Release risk:` lines (ADR 0311, INV-0233).
// With `--plan`, the check plan runs before it writes an anchor, it also needs exactly one Structural line,
// `**Structural:** yes — <reason>` or `**Structural:** no — <reason>`, one plain line on a shared anchor too (ADR 0331).

const { fail } = require('./refusal.js');
const { splitLines } = require('./ledger.js');
const { maskFencedLines } = require('./md-sections.js');
const { parseDodLineReadings, dodSectionRange, shown } = require('./dod-line.js');
const { STORE_REF_RE } = require('./dod-tags.js');
const { takeOption } = require('./options.js');
const { readSlices, readEdges, ownerOf, integratingOwner, missingOwnLines } = require('./dod-owner.js');

const ABSORBS_MARKER = '**Absorbs:**';
const STRUCTURAL_MARKER = '**Structural:**';
const VERDICT_RE = /^ (?:yes|no) — (.*)$/;
const CITATION_RE = /\(triage (#\d+|[A-Z][A-Z0-9_]*-\d+)\)/g;
const CODE_SPAN_RE = /(`+)[\s\S]*?\1/g;
const RELEASE_RISK_CATEGORIES = ['rollback', 'deploy-window data compatibility', 'consumer compatibility', 'production visibility'];

const QUALIFIED_START_RE = /^(?:scope|docs) \(/;

// The criterion text of each checklist line, tag and verdict note dropped, inline code spans stripped, and each line
// whose rightmost ` — ` segment before any note starts `scope (` or `docs (` but reads as no tag: a malformed qualified
// tag (ADR 0285).
function criterionTexts(masked) {
  const range = dodSectionRange(masked);
  const lo = range ? range.start + 1 : 0;
  const hi = range ? range.end : masked.length;
  const malformed = [];
  const readings = [];
  for (let i = lo; i < hi; i += 1) {
    const [reading] = parseDodLineReadings(masked[i]);
    if (!reading) continue;
    readings.push({ reading, line: masked[i].trim() });
    const segment = reading.criterion.slice(reading.criterion.lastIndexOf(' — ') + 3).trim();
    if (!reading.tag && reading.criterion.includes(' — ') && QUALIFIED_START_RE.test(segment)) {
      malformed.push(`malformed qualified tag "${segment}": ${masked[i].trim()}`);
    }
  }
  return { malformed, readings };
}

// The release-risk categories that no `Release risk:` criterion among `criteria` names.
function unnamedRiskCategories(criteria) {
  const risk = criteria.filter((c) => c.trim().startsWith('Release risk:')).join('\n').toLowerCase();
  return RELEASE_RISK_CATEGORIES.filter((category) => !risk.includes(category));
}

// On a shared map: each line whose owner cannot be told, with its fix, and, per component, a missing own `Reachable:`
// or `Release risk:` line and each release-risk category its own lines leave unnamed (ADR 0311, INV-0233).
function ownershipProblems(readings, slices, edges) {
  const components = new Set(slices.values());
  const ownCriteria = new Map([...components].map((c) => [c, []]));
  const problems = [];
  for (const { reading, line } of readings) {
    const o = ownerOf(reading.tag, slices, components, { draftIds: true });
    if (o.several) {
      const owner = integratingOwner(o.several, slices, edges);
      const fix = owner ? `owner ${owner.component}: tag it with ${owner.keys.join(', ')}` : 'ask the operator: mark a gate, or name the owner';
      problems.push(`${o.problem}: ${line} — fix: ${fix}`);
    } else if (o.problem) problems.push(`${o.problem}: ${line} — fix: ${o.fix}`);
    else ownCriteria.get(o.owner).push(reading.criterion);
  }
  for (const [component, criteria] of ownCriteria) {
    const missing = missingOwnLines(component, criteria);
    problems.push(...missing);
    if (!criteria.some((c) => c.trim().startsWith('Release risk:'))) continue;
    for (const category of unnamedRiskCategories(criteria)) problems.push(`no Release risk: line ${component} owns names ${category}`);
  }
  return problems;
}

// The entries of the first unfenced Absorbs line, store references only, each once; null with no such line.
function absorbsEntries(masked) {
  const line = masked.find((l) => l.trimStart().startsWith(ABSORBS_MARKER));
  if (line === undefined) return null;
  const entries = line.trimStart().slice(ABSORBS_MARKER.length).split(',').map((e) => e.trim());
  return [...new Set(entries.filter((e) => STORE_REF_RE.test(e)))];
}

// The Structural line problems of a `--plan` check: each unfenced line whose trimmed start is the label is read, so a
// checklist item, a mid-line label, and a label inside a code span count for nothing (ADR 0331, INV-0189).
function structuralProblems(masked) {
  const lines = masked.map((l) => l.trim()).filter((l) => l.startsWith(STRUCTURAL_MARKER));
  if (!lines.length) return [`no Structural line: add "${STRUCTURAL_MARKER} yes — <reason>" or "${STRUCTURAL_MARKER} no — <reason>"`];
  if (lines.length > 1) return [`${lines.length} Structural lines: keep exactly one`];
  const m = VERDICT_RE.exec(lines[0].slice(STRUCTURAL_MARKER.length));
  if (m && m[1].trim() && !m[1].includes('<reason>')) return [];
  return [`malformed Structural line: ${lines[0]} — accepted form "${STRUCTURAL_MARKER} yes — <reason>" or "${STRUCTURAL_MARKER} no — <reason>"`];
}

function verbDodCheck(args, stdinRaw) {
  const planAt = args.indexOf('--plan');
  if (planAt >= 0) args.splice(planAt, 1);
  const slicesFile = takeOption(args, '--slices-file');
  const edgesFile = takeOption(args, '--edges-file');
  if (args.length) fail(`dod-check takes no argument "${args[0]}"`);
  if (edgesFile !== undefined && slicesFile === undefined) fail('dod-check needs --slices-file with --edges-file');
  const slices = slicesFile === undefined ? null : readSlices('dod-check', slicesFile, { draftIds: true });
  const edges = edgesFile === undefined ? new Map() : readEdges('dod-check', edgesFile, slices);
  if (!stdinRaw || !stdinRaw.trim()) fail('dod-check refused: the input is empty');
  const masked = maskFencedLines(splitLines(stdinRaw), 'dod-check input', 'checked');
  const shared = slices !== null && new Set(slices.values()).size > 1;
  if (shared && !dodSectionRange(masked)) fail('dod-check refused: the body carries no ## Definition of Done section');
  const { malformed, readings } = criterionTexts(masked);
  const texts = readings.map((r) => r.reading.criterion.replace(CODE_SPAN_RE, '').trim());
  const absorbs = absorbsEntries(masked);

  // Each reference with the number of criteria citing it, in first-citation order.
  const citedBy = new Map();
  for (const text of texts) {
    for (const ref of new Set([...text.matchAll(CITATION_RE)].map((m) => m[1]))) citedBy.set(ref, (citedBy.get(ref) || 0) + 1);
  }

  const problems = [...malformed];
  for (const ref of absorbs || []) if (!citedBy.has(ref)) problems.push(`Absorbs entry ${ref} is cited by no criterion`);
  for (const ref of citedBy.keys()) {
    if (absorbs === null) problems.push(`citation (triage ${ref}) with no Absorbs line`);
    else if (!absorbs.includes(ref)) problems.push(`citation (triage ${ref}) names no Absorbs entry`);
  }
  for (const [ref, count] of citedBy) if (count > 1) problems.push(`${ref} is cited by ${count} criteria`);
  if (shared) problems.push(...ownershipProblems(readings, slices, edges));
  else {
    if (!texts.some((t) => t.startsWith('Reachable:'))) problems.push('no criterion begins with Reachable:');
    for (const category of unnamedRiskCategories(texts)) problems.push(`no Release risk: criterion names ${category}`);
  }
  if (planAt >= 0) problems.push(...structuralProblems(masked));
  // A problem quotes store text: printed as one line with no control character (INV-0216).
  if (problems.length) fail('dod-check refused:\n' + problems.map(shown).join('\n'));
}

module.exports = { verbDodCheck };
