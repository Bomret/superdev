'use strict';

// dod-line.js: the `dod-line` verb, the one-line edit of a Definition-of-Done checklist (references/dod-ticks.md, INV-0014).

const fs = require('fs');
const path = require('path');
const { fail, readPresent } = require('./refusal.js');
const { takeOption, takeRootOption, takeSwitch } = require('./options.js');
const { withRunLock, writeSealed } = require('./run-digest.js');
const { splitLines } = require('./ledger.js');
const { maskFencedLines } = require('./md-sections.js');
const { localPathScrubber } = require('./local-paths.js');
const { drivePath } = require('./drive-path.js');
const { mainWorkTree } = require('./main-work-tree.js');
const { issueKeys, parseAdf, isAdfDocument, paragraphsOf, sectionNodes, paragraphLines, replaceRange } = require('./adf-paragraph.js');
const { helpText } = require('./usage.js');
const { printable } = require('./printable.js');

// The one line edit every store's own `## Definition of Done ticks` section names (`plan-contract.md`
// → *Definition of Done ticks*). `dod-line` writes no ledger and makes no store call. On a body that publishes a run
// this checkout holds, with `--adf` the one `--checkout` names, it reads that run's ledger and refuses while the run lacks the anchor's newest plan (`checkTickedBody` in
// run-state.js, ADR 0356): a store document's tick call names no run root. A store seed
// takes the body out of its fetched response into a file, runs it through `dod-line`, and writes the
// result back only through the gated **Edit an issue's body** chain (`&&` on every exit status, `[ -s ]`
// on the output file). Two modes share
// one match (`pickLine` below): the default, a whole markdown body on stdin/stdout, and `--adf`, a whole ADF
// document (a Jira description) on stdin/stdout, edited in place (INV-0277).
//
// A checklist line is `- [ ] <criterion>[ — <tag>][ — <verdict>: <note>]` (`plan-contract.md`'s line
// format). The tag is slice ids (`01`, `01, 02`), store refs (`#667`, `#672, #673`), a Jira issue key
// (`PROJ-12`, `PROJ-12, PROJ-13` — `references/issue-tracker-jira.md`'s own rewritten notation), the
// literal `scope` or `docs` (a criterion the doc pass settles, ADR 0161), each standing alone, or their qualified
// forms below — never free text. It is absent on a single-slice feature's own DoD (`plan-contract.md`'s
// `### Criterion tags`: "a single-slice feature carries no tags"), or on one untagged line inside an otherwise tagged DoD (`references/dod-ticks.md`'s own "No tags at
// all"). A line with no note takes its tag from the *rightmost* ` — <tag>` at the end of the line,
// greedily handing everything else to the criterion: that is what keeps a criterion carrying its own
// " — " (`plan-authoring.md`'s own worked example, "Reachable: none — entrance unchanged; … — scope")
// intact. A line with a note offers both
// shapes, ` — <tag> — <verdict>: ` and the untagged ` — <verdict>: `, each at its leftmost boundary, and the
// reading with the *shortest* criterion wins, because the note is free text and may quote that same shape
// (a re-write's own earlier note, say): everything past the winning boundary is the note, however many
// look-alike dashes it carries. The order has one ambiguity. A tagged line whose criterion itself holds
// ` — met: ` (`- [ ] A — met: b — 01 — not met: n`) reads `A` / untagged / `met`, the same reading an untagged
// line with a quoted tag-and-verdict note gets, since the two shapes cannot be told apart. Where
// no valid tag suffix exists in either shape, the whole rest of the line is the criterion and the tag is
// empty — rendered with no ` — <tag>` segment at all.
//
// `accepted` is the fourth verdict (ADR 0095): an operator's own decision that an unmet criterion stands
// accepted as unmet. It renders unticked, exactly like `not-met` and `ceiling` — the box never lies about
// what got verified — with its own `accepted:` label on the note.
//
// On a shared anchor (ADR 0285) a `scope` or `docs` tag names its owner's Repository component, `scope (<component>)`
// or `docs (<component>)`, the component non-empty and holding no `,`, `(`, `)`, or ` — `. The pattern below
// excludes the first three only. The name rule excludes ` — ` because `dod-check`'s malformed-tag check reads only a
// line's rightmost ` — ` segment, so a malformed qualified tag whose component holds one (`scope (A — B, C)`) escapes
// it, and a person reads a ` — ` inside a tag like the line's other separators. `plainTag` reads either form as its
// plain `scope` or `docs` where no component is given, and with a `component` given reads only that component's
// qualifier as plain.
const DOD_TAG_TOKEN = '(?:#?\\d+|[A-Z][A-Z0-9_]*-\\d+)';
const DOD_QUALIFIED_TAG = '(?:scope|docs) \\([^,()\\n\\r]+\\)';
const DOD_TAG_PATTERN = `(?:${DOD_QUALIFIED_TAG}|scope|docs|${DOD_TAG_TOKEN}(?:,\\s*${DOD_TAG_TOKEN})*)`;
const QUALIFIED_TAG_RE = /^(scope|docs) \(([^,()\n\r]+)\)$/;

// `component`, given, strips only that component's qualifier and leaves a foreign one as written.
function plainTag(tag, component) {
  const m = QUALIFIED_TAG_RE.exec(tag);
  return m && (component === undefined || m[2] === component) ? m[1] : tag;
}
const DOD_VERDICTS = {
  met: { marker: 'x', label: 'met' },
  'not-met': { marker: ' ', label: 'not met' },
  ceiling: { marker: ' ', label: 'ceiling' },
  accepted: { marker: ' ', label: 'accepted' },
};
const DOD_NOTE_VERDICT_RE = '(?:met|not met|ceiling|accepted)';
// A checklist line's marker and its text past `] `. The leading `- ` is optional: a markdown body
// carries it, but a line of an ADF paragraph carries only the bracket
// (`references/issue-tracker-jira.md`'s own shape, a `paragraph` node whose line
// begins `[ ] <criterion>`).
// Trailing whitespace is tolerated on either shape (an editor's or a store's own habit) and dropped
// only where a matched line is actually rewritten — an untouched line keeps its own trailing bytes.
// `[^\n\r]` stands for every `.`: a Unicode line or paragraph separator inside a line is text, not a line end.
const DOD_LINE_RE = /^(\s*(?:-\s*)?)\[[ xX]\]\s*([^\n\r]*)$/;
const DOD_WITH_NOTE_TAG_RE = new RegExp(`^([^\\n\\r]+?) — (${DOD_TAG_PATTERN}) — (${DOD_NOTE_VERDICT_RE}): ([^\\n\\r]*?)\\s*$`);
const DOD_WITH_NOTE_NO_TAG_RE = new RegExp(`^([^\\n\\r]+?) — (${DOD_NOTE_VERDICT_RE}): ([^\\n\\r]*?)\\s*$`);
const DOD_NO_NOTE_TAG_RE = new RegExp(`^([^\\n\\r]+) — (${DOD_TAG_PATTERN})\\s*$`);
// The `## Definition of Done` heading — any level, up to 3 leading spaces (CommonMark's own ATX limit)
// — that scopes body-mode matching to the checklist section alone (triage #679's C.3): a checkbox that
// happens to repeat a DoD criterion's text elsewhere in the same document is never a match candidate.
const DOD_SECTION_HEADING_RE = /^\s{0,3}(#{1,6})\s+Definition of Done\b/;
const HEADING_RE = /^\s{0,3}(#{1,6})\s+/;
// The same heading in an ADF document, whose heading text carries no `#`.
const ADF_DOD_HEADING_RE = /^\s*Definition of Done\b/;

// Whitespace-insensitive equality (`--match-file`'s own contract), collapsed within one physical line only:
// a criterion text itself carrying an embedded newline, or a run of spaces a web UI's autoformat
// left behind, still matches the same single-line criterion. A checklist line an editor reflowed onto
// two physical lines is a different, unmatched line — matching never joins lines.
function collapseWhitespace(s) {
  return s.trim().replace(/\s+/g, ' ');
}

// The checklist line's leading marker prefix (the `- ` a markdown body carries, absent from a line of an
// ADF paragraph), its criterion, and its tag (empty when the line carries none, the untagged shapes above).
// Returns every plausible reading, not just one: an untagged criterion that merely ends in something
// shaped like a tag (`- [ ] Retries capped — 3`) reads as tagged `3` under the rightmost-tag rule above,
// so the whole-line-untagged reading is offered alongside it (triage #679's C.1) — a line matches when
// either reading's criterion fits the given text, and rendering keeps whichever one matched. The same offer
// reaches the tag-with-note shape too: `<criterion> — <tag> — <verdict>: <note>` could also be
// `<criterion — tag> — <verdict>: <note>` with an empty tag, once the line already carries a note (Minor
// review find #4) — a tagged criterion that already carries a note is otherwise unreadable by its
// untagged spelling on a re-judge. A line offering two readings still counts once toward the match limit
// below. Each reading also carries the note's `verdict` label (`met`, `not met`, `ceiling`, `accepted`) and its `note`
// text, both empty where the line carries no note. An empty array only when the line carries no task-list marker at all.
function parseDodLineReadings(line) {
  // Shortest criterion first, so a note quoting another line's tag-and-verdict text never outranks the line's own reading.
  return readDodLine(line).sort((a, b) => a.criterion.length - b.criterion.length);
}

function readDodLine(line) {
  const m = line.match(DOD_LINE_RE);
  if (!m) return [];
  const [, prefix, rest] = m;
  const withTagNote = rest.match(DOD_WITH_NOTE_TAG_RE);
  if (withTagNote) {
    // The same C.1 offer as the no-note case below: `<criterion> — <tag> — <verdict>: <note>` could
    // also be `<criterion — tag> — <verdict>: <note>` with an empty tag, so a criterion that merely
    // ends in something tag-shaped is still readable once it already carries a note (Minor review find
    // #4) — matching runs after both readings, and a line offering two still counts once.
    const asUntagged = rest.match(DOD_WITH_NOTE_NO_TAG_RE);
    const tagged = { prefix, criterion: withTagNote[1], tag: withTagNote[2], verdict: withTagNote[3], note: withTagNote[4] };
    return asUntagged
      ? [tagged, { prefix, criterion: asUntagged[1], tag: '', verdict: asUntagged[2], note: asUntagged[3] }]
      : [tagged];
  }
  const withNoteNoTag = rest.match(DOD_WITH_NOTE_NO_TAG_RE);
  if (withNoteNoTag) {
    return [{ prefix, criterion: withNoteNoTag[1], tag: '', verdict: withNoteNoTag[2], note: withNoteNoTag[3] }];
  }
  const tagNoNote = rest.match(DOD_NO_NOTE_TAG_RE);
  if (tagNoNote) {
    return [
      { prefix, criterion: tagNoNote[1], tag: tagNoNote[2], verdict: '', note: '' },
      { prefix, criterion: rest.trimEnd(), tag: '', verdict: '', note: '' },
    ];
  }
  return [{ prefix, criterion: rest.trimEnd(), tag: '', verdict: '', note: '' }];
}

const markerOf = (label) => Object.values(DOD_VERDICTS).find((x) => x.label === label).marker;
const noteSuffix = (label, note) => ` — ${label}: ${note}`;

// A judged line: the box, the criterion, the tag, and the note under the verdict's own `label` (`met`, `not met`, …).
function renderJudgedLine(prefix, criterion, tag, label, note) {
  const tagSuffix = tag ? ` — ${tag}` : '';
  return `${prefix}[${markerOf(label)}] ${criterion}${tagSuffix}${noteSuffix(label, note)}`;
}

// The `## Definition of Done` section's line range in a fence-masked body: from the heading whose text
// starts "Definition of Done" (any level, up to 3 leading spaces) up to the next heading of the same or
// a higher level, or to the end of the body. `null` when the body carries no such heading — a
// single-slice feature's own acceptance-only checklist, say — which is what sends body-mode matching
// back to scanning the whole body, as it always has (triage #679's C.3).
function dodSectionRange(masked) {
  let start = -1;
  let level = 0;
  for (let i = 0; i < masked.length; i += 1) {
    const m = masked[i].match(DOD_SECTION_HEADING_RE);
    if (m) {
      start = i;
      level = m[1].length;
      break;
    }
  }
  if (start < 0) return null;
  let end = masked.length;
  for (let i = start + 1; i < masked.length; i += 1) {
    const m = masked[i].match(HEADING_RE);
    if (m && m[1].length <= level) {
      end = i;
      break;
    }
  }
  return { start, end };
}

// The criterion lines of a `dod.md` body: every checklist line outside a fence, inside the `## Definition of Done` section when
// the body has one, anywhere otherwise. `dod-open` lists them and the `implementing` gate counts them. Refuses, through
// `maskFencedLines`, on an unterminated fence (`source` and `verb` word that refusal).
function dodCriterionLines(text, source, verb) {
  const masked = maskFencedLines(splitLines(text), source, verb);
  const range = dodSectionRange(masked);
  return masked.slice(range ? range.start : 0, range ? range.end : masked.length).filter((l) => DOD_LINE_RE.test(l));
}

// Store or caller text as a message on stderr shows it: one line, with no control character (INV-0216).
const shown = (text) => printable(collapseWhitespace(text));

// The checklist line whose criterion shares the longest common beginning with `wanted` (both whitespace-collapsed), the
// first of equal ones, or null where `lines` holds no checklist line.
function nearestLine(lines, wanted) {
  let near = null;
  let longest = -1;
  for (const line of lines) {
    for (const reading of parseDodLineReadings(line)) {
      const criterion = collapseWhitespace(reading.criterion);
      let shared = 0;
      while (shared < wanted.length && criterion[shared] === wanted[shared]) shared += 1;
      if (shared > longest) {
        near = line;
        longest = shared;
      }
    }
  }
  return near;
}

// The core: find the one non-fenced checklist line whose criterion equals `match.text`, or begins with it where
// `match.prefix` is set, once both sides collapse whitespace, and replace it with the judged line. Matching runs on `maskFencedLines()`'s
// output (md-sections.js's own fence rule), so a line inside a fenced illustrative example is never a
// candidate — the same posture `scope.js`'s own `adopt` marker scan already takes. Candidates are
// further scoped to the `## Definition of Done` section when the body carries one (`dodSectionRange`
// above). Refuses, changing
// nothing, on zero or on two-or-more matching lines; a line offering two matching readings (C.1 above)
// still counts once toward that limit.
//
// `tagMatch`, given, also holds a reading to its tag: `tag` the wanted tag text (empty for an untagged line), and
// `component`, given, the run's own Repository component, under which `scope` and `scope (<component>)` count as one
// tag, and so do `docs` and `docs (<component>)`.
function pickLine(lines, masked, lo, hi, match, tagMatch) {
  // A `/browse/<key>` URL equals its key. A prefix that ends inside such a URL is compared as written too.
  const wanted = collapseWhitespace(match.text);
  const fits = (criterion) => {
    const text = collapseWhitespace(criterion);
    return match.prefix
      ? text.startsWith(wanted) || issueKeys(text).startsWith(issueKeys(wanted))
      : issueKeys(text) === issueKeys(wanted);
  };
  const ownTag = (tag) => {
    const t = collapseWhitespace(tag);
    const m = QUALIFIED_TAG_RE.exec(t);
    return tagMatch.component !== undefined && m && m[2] === tagMatch.component ? m[1] : t;
  };
  const tagOk = (r) => !tagMatch || ownTag(r.tag) === ownTag(tagMatch.tag);
  const hits = [];
  for (let i = lo; i < hi; i += 1) {
    const readings = parseDodLineReadings(masked[i]);
    const reading = readings.find((r) => fits(r.criterion) && tagOk(r));
    if (reading) hits.push({ index: i, reading });
  }
  if (hits.length === 0) {
    const near = nearestLine(masked.slice(lo, hi), wanted);
    const named = near === null ? '' : `\nnearest line: ${shown(near)}`;
    fail(`no checklist line matches criterion "${shown(match.text)}"${named}`);
  }
  if (hits.length > 1) {
    const named = hits.map((h) => `\n  ${shown(lines[h.index])}`).join('');
    fail(`${hits.length} checklist lines match criterion "${shown(match.text)}" — which one to edit cannot be resolved:${named}`);
  }
  return hits[0];
}

const changedLine = (label, criterion) => `dod-line: ${label}: ${shown(criterion)}\n`;

function transformDodLines(lines, match, verdict, note, tagMatch) {
  const masked = maskFencedLines(lines, 'dod-line input', 'edited');
  const range = dodSectionRange(masked);
  const { index: i, reading } = pickLine(lines, masked, range ? range.start : 0, range ? range.end : lines.length, match, tagMatch);
  const { prefix, criterion, tag } = reading;
  const out = lines.slice();
  const { label } = DOD_VERDICTS[verdict];
  out[i] = renderJudgedLine(prefix, criterion, tag, label, note);
  return { lines: out, changed: changedLine(label, criterion) };
}

// The edit of one checklist line of an ADF paragraph, in place, for `dod-line --adf` and `dod-sync --adf`: the box, and
// everything past the tag, or past the criterion of an untagged line. The criterion's and the tag's own nodes stay as they
// are. `line` is one of `paragraphLines`, `reading` one of its `parseDodLineReadings`. The edit moves the offsets of the
// later lines of its paragraph.
function judgeAdfLine({ paragraph, from, text }, { prefix, criterion, tag }, label, note) {
  const rest = text.match(DOD_LINE_RE)[2];
  const kept = text.length - rest.length + criterion.length + (tag ? 3 + tag.length : 0);
  replaceRange(paragraph, from + kept, from + text.length, noteSuffix(label, note));
  replaceRange(paragraph, from + prefix.length + 1, from + prefix.length + 2, markerOf(label));
}

// The lines an ADF body's checklist is read from: those of its `## Definition of Done` section, or of the whole document
// where it has none.
const adfDodLines = (doc) => paragraphsOf(sectionNodes(doc.content, ADF_DOD_HEADING_RE) ?? doc.content).flatMap(paragraphLines);

// The same edit on an ADF document, on the one matched line.
function transformAdfDod(doc, match, verdict, note, tagMatch) {
  const lines = adfDodLines(doc);
  const texts = lines.map((l) => l.text);
  const { index, reading } = pickLine(texts, texts, 0, texts.length, match, tagMatch);
  const { label } = DOD_VERDICTS[verdict];
  judgeAdfLine(lines[index], reading, label, note);
  return changedLine(label, reading.criterion);
}

// A caller-supplied file's text, one trailing newline stripped. Report-derived text (a `"`, a backtick, a `$(`, an embedded newline) reaches
// `dod-line` this way rather than as a shell-interpolated argument (triage #680).
function readOptionFile(flag, filePath) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (e) {
    fail(`${flag} could not read "${filePath}": ${e.message}`);
  }
  return raw.replace(/\r?\n$/, '');
}

// Every argument check and option-file read of one `dod-line` call, done before stdin is read, so a bad call is refused
// at once. Returns the edit itself, which takes the stdin text (ignored with `--root`).
function prepareDodLine(args, cwd) {
  if (!args.length) fail(helpText('dod-line'), { exitCode: 2 });
  const root = takeRootOption(args);
  const matchFile = takeOption(args, '--match-file');
  const prefixFile = takeOption(args, '--prefix-file');
  const verdict = takeOption(args, '--verdict');
  const noteFile = takeOption(args, '--note-file');
  const tagFile = takeOption(args, '--tag-file');
  const component = takeOption(args, '--component');
  const checkout = takeOption(args, '--checkout');
  const adf = takeSwitch(args, '--adf');

  if (args.includes('--match')) fail('dod-line reads the criterion text from a file: give --match-file <path>');
  if (args.includes('--note')) fail('dod-line reads the note from a file: give --note-file <path>');

  if (args.length) fail(`dod-line takes no argument "${args[0]}"`);
  if (adf && root !== undefined) fail('dod-line takes --root and --adf apart: --root edits the run\'s dod.md, --adf a document on stdin');
  if (adf && checkout === undefined) fail('dod-line --adf needs --checkout <path>, the checkout whose paths the note\'s placeholders replace');
  if (!adf && checkout !== undefined) fail('dod-line --checkout goes with --adf');
  // A path that names no checkout would leave that checkout's paths in the note.
  const checkoutPath = adf ? drivePath(checkout) : undefined;
  if (adf && mainWorkTree(checkoutPath) === null) fail(`dod-line --checkout "${checkout}" is no git checkout`);
  if (component !== undefined && tagFile === undefined && !adf) fail('dod-line --component needs --tag-file <path>');
  if (component !== undefined && !component.trim()) fail('dod-line --component needs a component name');
  if ((matchFile === undefined) === (prefixFile === undefined)) {
    fail('dod-line needs one of --match-file <path> (the whole criterion) and --prefix-file <path> (its beginning), and not both');
  }
  const prefix = prefixFile !== undefined;
  const matchFlag = prefix ? '--prefix-file' : '--match-file';
  const match = { text: readOptionFile(matchFlag, prefix ? prefixFile : matchFile), prefix };
  if (!collapseWhitespace(match.text)) fail(`dod-line needs ${matchFlag} <path> to hold the criterion text`);
  if (!DOD_VERDICTS[verdict]) {
    fail(`dod-line needs --verdict one of ${Object.keys(DOD_VERDICTS).join('|')} — got "${verdict || ''}"`);
  }
  if (noteFile === undefined) fail('dod-line needs --note-file <path>');
  const resolvedNote = readOptionFile('--note-file', noteFile);
  if (/[\u2028\u2029]/.test(resolvedNote)) fail('dod-line --note-file must not hold a Unicode line or paragraph separator — it would split the line in a reader that breaks on one');
  if (/[\n\r]/.test(resolvedNote)) fail('dod-line --note-file must not hold a newline — it would inject a free-text line into the body');
  // The verb writes the verdict's own label itself, so a note already opening with it would carry it twice.
  const ownLabel = `${DOD_VERDICTS[verdict].label}:`;
  const unlabelled = resolvedNote.toLowerCase().startsWith(ownLabel)
    ? resolvedNote.slice(ownLabel.length).trimStart()
    : resolvedNote;
  // A tick with no note is invalid (INV-0014).
  if (!unlabelled.trim()) fail('dod-line needs --note-file <path> to hold the note: a tick with no note is invalid');
  // The note alone holds the local-path placeholders (INV-0276): the criterion and the tag stay as they are, so the line
  // still pairs with the anchor's. Without --root the checkout is the one the command runs in.
  const noteText = localPathScrubber(checkoutPath ?? root ?? cwd)(unlabelled);

  const tagMatch = tagFile === undefined ? null : { tag: readOptionFile('--tag-file', tagFile), component };

  const edit = (lines) => transformDodLines(lines, match, verdict, noteText, tagMatch);
  // A success names the changed line on stderr, so stdout stays the body alone.
  return (stdinRaw) => {
    if (root !== undefined) {
      // The run's own copy: read, edit, write, and reseal inside one hold of the run's lock (lib/run-digest.js), as a ledger verb does.
      let changed;
      withRunLock(root, () => {
        const file = path.join(root, 'dod.md');
        const text = readPresent(file, 'utf8');
        if (text === null) fail(`no dod.md at ${file}`);
        const out = edit(splitLines(text));
        writeSealed(root, 'dod.md', 'dod', out.lines.join('\n'));
        changed = out.changed;
      });
      process.stderr.write(changed);
      return;
    }
    // Required here, because run-state.js requires this module through dod-gate.js.
    const { readAnchorBody, checkTickedBody } = require('./run-state.js');
    if (adf) {
      checkTickedBody('dod-line', checkoutPath, readAnchorBody(stdinRaw, 'dod-line', component));
      const doc = parseAdf(stdinRaw, 'dod-line');
      const changed = transformAdfDod(doc, match, verdict, noteText, tagMatch);
      process.stdout.write(JSON.stringify(doc));
      process.stderr.write(changed);
      return;
    }
    if (isAdfDocument(stdinRaw)) fail('dod-line refused: stdin holds an ADF document, so give --adf');
    checkTickedBody('dod-line', cwd, readAnchorBody(stdinRaw, 'dod-line'));
    const out = edit(splitLines(stdinRaw));
    // process.stdout.write, not console.log: console.log always appends its own trailing newline, which
    // would double up on the one splitLines/join already reproduce when stdinRaw itself ended in one.
    process.stdout.write(out.lines.join('\n'));
    process.stderr.write(out.changed);
  };
}

// True when a checklist line carries a verdict note (`met:`, `not met:`, `ceiling:`, `accepted:`) with text in it. A label
// with no text after it is no note (references/dod-ticks.md's `## The note rule`).
function dodLineHasNote(line) {
  return !!parseDodLineReadings(line)[0]?.note;
}

// The empty note a line may end in, as the note patterns above read it: the label, its colon, a space, and nothing but
// whitespace. A colon with no space after it opens no note.
const DOD_EMPTY_NOTE_RE = new RegExp(` — ${DOD_NOTE_VERDICT_RE}: \\s*$`);

module.exports = {
  prepareDodLine, parseDodLineReadings, dodLineHasNote, collapseWhitespace, dodSectionRange, dodCriterionLines, readOptionFile,
  plainTag, renderJudgedLine, shown, adfDodLines, judgeAdfLine, ADF_DOD_HEADING_RE, DOD_LINE_RE, DOD_NO_NOTE_TAG_RE, DOD_EMPTY_NOTE_RE, QUALIFIED_TAG_RE,
};
