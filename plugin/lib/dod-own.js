'use strict';

// dod-own.js: the `dod-own` verb, an anchor's Definition of Done trimmed to the lines one Repository component owns
// on a shared anchor (ADR 0285).

const { fail } = require('./refusal.js');
const { splitLines } = require('./ledger.js');
const { maskFencedLines } = require('./md-sections.js');
const { takeOption, takeSwitch } = require('./options.js');
const { parseDodLineReadings, dodSectionRange, shown, DOD_LINE_RE } = require('./dod-line.js');
const { readSlices, ownerOf, missingOwnLines } = require('./dod-owner.js');

// The fix for a line naming several repositories' slices: `dod-check` derives the integrating repository (ADR 0311).
const SEVERAL_FIX = "tag it with the integrating repository's slices (scope.js dod-check names it)";

// The anchor's Definition-of-Done section as `dod-own` prints it for `component`: an array of lines. Refuses as `dod-own` does.
// `draftIds` reads a tag's draft slice id as a key of `slices`.
function trimAnchor(stdinRaw, component, slices, draftIds = false) {
  const lines = splitLines(stdinRaw || '');
  const masked = maskFencedLines(lines, 'dod-own input', 'trimmed');
  const range = dodSectionRange(masked);
  if (!range) fail('dod-own refused: the body carries no ## Definition of Done section');
  const section = lines.slice(range.start, range.end);
  const components = new Set(slices.values());
  // A shared anchor: the slices file holds a slice of another component.
  const shared = [...components].some((c) => c !== component);
  if (!shared) {
    return section;
  }
  const out = [];
  const problems = [];
  const ownCriteria = [];
  for (let i = range.start; i < range.end; i += 1) {
    if (i === range.start || !DOD_LINE_RE.test(masked[i])) {
      out.push(lines[i]);
      continue;
    }
    const [reading] = parseDodLineReadings(masked[i]);
    const o = ownerOf(reading.tag, slices, components, { draftIds });
    if (o.problem) problems.push(`${o.problem}: ${lines[i].trim()} — fix: ${o.fix || SEVERAL_FIX}`);
    else if (o.owner === component) {
      out.push(lines[i]);
      ownCriteria.push(reading.criterion);
    }
  }
  if (!problems.length) problems.push(...missingOwnLines(component, ownCriteria));
  // A problem quotes store text: printed as one line with no control character (INV-0216).
  if (problems.length) fail('dod-own refused:\n' + problems.map(shown).join('\n'));
  return out;
}

function verbDodOwn(args, stdinRaw) {
  const component = takeOption(args, '--component');
  const slicesFile = takeOption(args, '--slices-file');
  // A drafted plan names a slice with no issue by its draft id, as `dod-check` reads it.
  const draftIds = takeSwitch(args, '--plan');
  if (args.length) fail(`dod-own takes no argument "${args[0]}"`);
  if (component === undefined || !component.trim()) fail('dod-own needs --component <name>');
  if (slicesFile === undefined) fail('dod-own needs --slices-file <path>');
  const slices = readSlices('dod-own', slicesFile, { draftIds });
  process.stdout.write(trimAnchor(stdinRaw, component, slices, draftIds).join('\n') + '\n');
}

module.exports = { verbDodOwn, trimAnchor };
