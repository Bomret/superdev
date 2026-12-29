'use strict';

// dod-tags.js: the `dod-tags` verb, the rewrite of a Definition of Done's slice-id tags into store notation
// and the check that every unjudged line carries a tag `dod-line` reads (ADR 0209, INV-0182), and, with `--qualify`,
// the rewrite of plain `scope` and `docs` tags into one Repository component's qualified form (ADR 0285). It reads a
// markdown body, or with `--adf` an ADF document it edits in place (INV-0277).

const { fail } = require('./refusal.js');
const { splitLines } = require('./ledger.js');
const { maskFencedLines } = require('./md-sections.js');
const {
  dodLineHasNote, dodSectionRange, readOptionFile, parseDodLineReadings, shown, DOD_LINE_RE, DOD_NO_NOTE_TAG_RE, DOD_EMPTY_NOTE_RE, ADF_DOD_HEADING_RE,
} = require('./dod-line.js');
const { parseAdf, isAdfDocument, paragraphsOf, sectionNodes, paragraphLines, replaceRange } = require('./adf-paragraph.js');
const { takeOption } = require('./options.js');

const SLICE_ID_RE = /^\d+$/;
const STORE_REF_RE = /^(?:#\d+|[A-Z][A-Z0-9_]*-\d+)$/;

// The tag map: one `<id> <reference>` pair per line, the reference in store notation.
function readTagMap(mapFile) {
  const map = new Map();
  const problems = [];
  for (const raw of readOptionFile('--map-file', mapFile).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const [id, ref, ...extra] = line.split(/\s+/);
    if (!SLICE_ID_RE.test(id) || ref === undefined || extra.length) problems.push(`not an "<id> <reference>" pair: ${line}`);
    else if (!STORE_REF_RE.test(ref)) problems.push(`reference not in store notation: ${line}`);
    else if (map.has(id)) problems.push(`duplicate id ${id}: ${line}`);
    else map.set(id, ref);
  }
  if (problems.length) fail('dod-tags refused the map:\n' + problems.map(shown).join('\n'));
  return map;
}

// One checklist line: the edit of its tag (`{ from, to, text }`), null where it stays as it is, or the reason it is refused.
function tagLine(line, map) {
  const m = line.match(DOD_LINE_RE);
  if (!m || dodLineHasNote(line)) return null;
  // The tag is read and edited before an empty note, which stays as written.
  const trimmed = line.replace(DOD_EMPTY_NOTE_RE, '').replace(/\s+$/, '');
  const tagged = trimmed.match(DOD_LINE_RE)[2].match(DOD_NO_NOTE_TAG_RE);
  if (!tagged) {
    const entries = trimmed.slice(trimmed.lastIndexOf(' — ') + 3).split(/,\s*/);
    const joined = trimmed.includes(' — ') && entries.length > 1 && entries.some((e) => e === 'scope' || e === 'docs');
    return { problem: joined ? 'joins scope or docs with other entries' : 'carries no tag dod-line reads' };
  }
  const tag = tagged[2];
  if (!map) return null;
  const parts = tag.split(/,\s*/);
  const missing = parts.filter((p) => SLICE_ID_RE.test(p) && !map.has(p));
  if (missing.length) return { problem: `names slice id ${missing.join(', ')} the map lacks` };
  const rewritten = parts.map((p) => (SLICE_ID_RE.test(p) ? map.get(p) : p)).join(', ');
  // An unchanged tag makes no edit, so a card that stands in it stays a card.
  if (rewritten === tag) return null;
  const from = trimmed.length - tag.length;
  return { from, to: from + tag.length, text: rewritten };
}

// The edit that qualifies a checklist line's plain `scope` or `docs` tag for `component`, judged or unjudged, its note
// kept byte-identical. Null for every other line, an untagged one included.
function qualifyLine(line, component) {
  const m = line.match(DOD_LINE_RE);
  if (!m) return null;
  const [reading] = parseDodLineReadings(line);
  if (reading.tag !== 'scope' && reading.tag !== 'docs') return null;
  const from = line.length - m[2].length + reading.criterion.length + 3;
  return { from, to: from + reading.tag.length, text: `${reading.tag} (${component})` };
}

const edited = (line, edit) => (edit ? line.slice(0, edit.from) + edit.text + line.slice(edit.to) : line);

// A problem quotes store text: printed as one line with no control character (INV-0216).
function refuse(problems) {
  fail('dod-tags refused:\n' + problems.map((p) => `${p.where}: ${p.problem}: ${shown(p.text)}`).join('\n'));
}

const NO_SECTION = 'dod-tags refused: the body carries no ## Definition of Done section';

// The rewrite of an ADF document, printed whole. Edits run from the last line back, so each earlier offset still holds.
function rewriteAdf(raw, rewrite) {
  const doc = parseAdf(raw, 'dod-tags');
  const section = sectionNodes(doc.content, ADF_DOD_HEADING_RE);
  if (!section) fail(NO_SECTION);
  const lines = paragraphsOf(section).flatMap(paragraphLines);
  const edits = lines.map((l) => rewrite(l.text));
  const problems = edits.flatMap((e, i) => (e?.problem ? [{ where: `checklist line ${i + 1}`, problem: e.problem, text: lines[i].text }] : []));
  if (problems.length) refuse(problems);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const { paragraph, from } = lines[i];
    if (edits[i]) replaceRange(paragraph, from + edits[i].from, from + edits[i].to, edits[i].text);
  }
  process.stdout.write(JSON.stringify(doc));
}

function verbDodTags(args, stdinRaw) {
  const mapFile = takeOption(args, '--map-file');
  const qualify = takeOption(args, '--qualify');
  const adfIdx = args.indexOf('--adf');
  const adf = adfIdx >= 0;
  if (adf) args.splice(adfIdx, 1);
  if (args.includes('--line')) fail('dod-tags takes no --line: give --adf and the whole ADF document on stdin');
  if (args.length) fail(`dod-tags takes no argument "${args[0]}"`);
  if (qualify !== undefined && mapFile !== undefined) fail('dod-tags takes --qualify and --map-file one at a time');
  if (qualify !== undefined && (!qualify.trim() || /[,()]/.test(qualify) || qualify.includes(' — '))) {
    fail(`dod-tags --qualify needs a component name holding no ",", "(", ")", or " — ": got "${qualify}"`);
  }
  const map = mapFile === undefined ? null : readTagMap(mapFile);
  const rewrite = (line) => (qualify !== undefined ? qualifyLine(line, qualify) : tagLine(line, map));

  if (adf) {
    rewriteAdf(stdinRaw, rewrite);
    return;
  }
  if (!stdinRaw || !stdinRaw.trim()) fail('dod-tags refused: the input is empty');
  if (isAdfDocument(stdinRaw)) fail('dod-tags refused: stdin holds an ADF document, so give --adf');
  const lines = splitLines(stdinRaw);
  const masked = maskFencedLines(lines, 'dod-tags input', 'rewritten');
  const range = dodSectionRange(masked);
  if (!range) fail(NO_SECTION);
  const out = lines.slice();
  const problems = [];
  for (let i = range.start + 1; i < range.end; i += 1) {
    if (!masked[i]) continue;
    const r = rewrite(masked[i]);
    if (r?.problem) problems.push({ where: `line ${i + 1}`, problem: r.problem, text: lines[i] });
    else out[i] = edited(masked[i], r);
  }
  if (problems.length) refuse(problems);
  // Each line keeps its own ending, so a CRLF or mixed body comes out byte-identical outside the rewrites.
  const ends = stdinRaw.match(/\r?\n/g) || [];
  process.stdout.write(out.map((l, i) => l + (ends[i] || '')).join(''));
}

module.exports = { verbDodTags, STORE_REF_RE };
