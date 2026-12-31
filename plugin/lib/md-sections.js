'use strict';

// md-sections.js: the markdown section rules, the fence rule (`fenceOpener`, `fenceCloses`) every markdown reader shares, the fence masking, the gate marker at a line start, and the heading-keyed section merge that `kb-patch.js`, the Definition-of-Done edit, and the run-state publish and adopt share (ADR 0022, ADR 0027).

const { fail } = require('./refusal.js');
const { splitFrontmatter } = require('./kb-frontmatter.js');

// A markdown ATX heading: up to 3 leading spaces (CommonMark's own limit — a fourth space makes it
// an indented code block, not a heading), 1-6 `#`, a space, then the text. Setext headings
// (`===`/`---` underlines) are still unsupported as a section marker — one notation is what makes
// "does the live page carry this heading" a string comparison rather than a parse. A staged body
// using one has no first ATX heading and refuses below. That reasoning does not extend to the
// *live* page, which is never validated the same way: merge() below separately refuses rather than
// silently swallowing a setext-titled live section into the region being replaced.
const HEADING = /^ {0,3}(#{1,6})\s+\S/;

// A setext heading's underline: 0-3 leading spaces, then a run of only `=` or only `-`, optional
// trailing spaces. CommonMark reads it as a heading only when it directly follows a non-blank line
// with no blank line between — the same shape a `---` divider used as plain content has, so this
// scanner cannot tell the two apart. Anywhere it appears inside the live region about to be
// dropped, merge() below refuses rather than risk deleting a section it cannot see the end of.
const SETEXT_UNDERLINE = /^ {0,3}(=+|-+)[ \t]*$/;

function hasSetextHeading(maskedLines, start, end) {
  for (let i = start + 1; i < end; i += 1) {
    if (SETEXT_UNDERLINE.test(maskedLines[i]) && maskedLines[i - 1].trim() !== '') return true;
  }
  return false;
}

function headingLevel(line) {
  const m = line.match(HEADING);
  return m ? m[1].length : 0;
}

// CommonMark's closed-ATX spelling: an optional trailing closing sequence of one or more `#`,
// preceded by at least one space, itself followed by only spaces. "## A ##" and "## A" name the same
// heading; strip the closing sequence before comparing, same as the trailing-whitespace strip below.
function stripClosingAtx(line) {
  return line.replace(/\s+#+\s*$/, '');
}

// A single heading-identity key, so both sides of the `hits` scan below fold the same three surface
// spellings CommonMark itself treats as one heading: a trailing closed-ATX sequence, leading/trailing
// whitespace, and the whitespace between the marker and the text — CommonMark only requires "a space
// or tab", not exactly one, so "##  A" and "##\tA" name the same heading as "## A". The collapse is
// anchored to the marker at the very start of the line, so it never touches whitespace inside the
// heading text: "## A  B" and "## A B" differ in their text and stay distinct. It also never invents a
// closing sequence stripClosingAtx would not already strip: "## A#" and "## A #x" have no whitespace
// (or have trailing text) before their `#`, so that `#` is heading text, not a closing run, and both
// stay distinct from "## A".
function headingKeyOf(line) {
  return stripClosingAtx(line.trim())
    .trim()
    .replace(/^(#{1,6})\s+/, '$1 ');
}

// scope.js reads a CRLF ledger exactly as an LF one; a wiki page an editor or a web UI wrote gets
// the same treatment. Normalise on the way in, so every comparison below is on LF text.
function readLines(text) {
  return text.replace(/\r\n/g, '\n').split('\n');
}

// The fence a line opens (its run of backticks or tildes), or null: at most three spaces of indentation, three or more
// backticks or tildes, and any info string, which for a backtick fence holds no backtick.
function fenceOpener(line) {
  const m = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
  return m && !(m[1][0] === '`' && m[2].includes('`')) ? m[1] : null;
}

// Whether a line closes the fence `open` opened: the same indentation limit, the same character, at least as long.
function fenceCloses(line, open) {
  return /^ {0,3}(`+|~+)\s*$/.test(line) && line.trim()[0] === open[0] && line.trim().length >= open.length;
}

// maskFencedLines(): a parallel array where every line inside a fenced code block (including the
// fence markers themselves) is blanked, so a `#`/`~~~` shown *inside* an example is never read as a
// heading — not in the staged body, not in the live section being replaced, and not by the `hits`
// duplicate scan. Index-for-index with the input, so a masked index still locates the real line.
// Follows CommonMark's closing-fence rule: a shorter inner fence never closes a longer outer one. An unterminated fence — an LLM or an editor dropping
// the closing marker is routine — would otherwise mask every line after it as fence content in both
// inputs: hiding a following staged section from the "more than one section" refusal, or hiding real
// live headings so the patch appends a duplicate and every later patch of that heading then refuses
// as a 2-times duplicate. Refuse outright instead of guessing where the fence would have closed.
// `verb` names what a caller's refusal describes as not happening — kb-patch.js's two call sites
// both merge, but scope.js's adopt (ADR 0022, ADR 0042) writes instead, so it passes its own verb
// rather than misreporting a write as a merge.
function maskFencedLines(lines, source, verb = 'merged') {
  let fence = null;
  const masked = lines.map((line) => {
    if (fence === null) {
      const opener = fenceOpener(line);
      if (!opener) return line;
      fence = opener;
      return '';
    }
    // CommonMark: a closing fence is the marker alone — a shown ```bash opener inside the open
    // block is content, not a closer.
    if (fenceCloses(line, fence)) fence = null;
    return '';
  });
  if (fence !== null) fail(`${source} has an unterminated fenced code block — nothing is ${verb}`);
  return masked;
}

// YAML frontmatter is the staged file's envelope (title, action), never part of the page body.
function stripFrontmatter(text) {
  const t = text.replace(/\r\n/g, '\n');
  const split = splitFrontmatter(t);
  if (!split) return t; // unterminated → treat the whole file as body; the no-heading refusal catches it
  return t.slice(split.bodyAt);
}

// The staged section: its first heading, and everything until the next heading of the same or
// higher level. A deeper sub-heading belongs to the section; a sibling or a parent ends it. Heading
// detection runs on the fence-masked lines, so an example inside the section never starts or ends it;
// the body sliced out afterwards is the real, unmasked text.
function extractSection(stagedText) {
  const lines = readLines(stripFrontmatter(stagedText));
  const masked = maskFencedLines(lines, 'staged body');
  const start = masked.findIndex((l) => HEADING.test(l));
  if (start === -1) fail('staged page has no heading — a patch names its section by the heading in its body');
  for (let i = 0; i < start; i += 1) {
    if (lines[i].trim() !== '') {
      fail('staged body has content before its first heading — a patch stages one section, starting at its heading');
    }
  }
  const level = headingLevel(masked[start]);
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    const l = headingLevel(masked[i]);
    if (l > 0 && l <= level) {
      end = i;
      break;
    }
  }
  if (end !== lines.length) {
    fail('staged body carries more than one section — a patch stages exactly one, starting at its heading');
  }
  if (hasSetextHeading(masked, start, end)) {
    fail(
      'staged body may carry a setext-titled section before its next heading — cannot tell where it ' +
        'ends, so fix the staged file',
    );
  }
  // Trailing blank lines belong to the gap between sections, not to the section itself.
  const body = lines.slice(start, end);
  while (body.length > 1 && body[body.length - 1].trim() === '') body.pop();
  return { heading: lines[start], level, body };
}

// The merge. Replace the live section carrying the same heading line, or append when it has none.
// Sorting is deliberately absent: where a new section belongs is editorial, and appending is
// correct for the ascending-number case (`ADR summaries`) that motivated ADR 0027.
function merge(liveText, stagedText) {
  const { heading, level, body } = extractSection(stagedText);
  const live = readLines(liveText);
  const maskedLive = maskFencedLines(live, 'live page');

  // A hit must be a real heading line first (HEADING, which already caps indent at 3 spaces — a 4th
  // space or a leading tab makes it an indented code block under CommonMark, never a heading) and only
  // then compared by `headingKeyOf` above — a closed-ATX live heading ("## A ##") still counts as the
  // same heading as its open form, or it would sit on the page as a permanent duplicate: every later
  // patch of "## A" would only ever find the new, open-form section. Trailing whitespace: a wiki web
  // UI's trailing-space reformat of a heading still counts as the same section instead of missing and
  // appending a duplicate. Leading: HEADING accepts up to 3 spaces of indent as CommonMark's own
  // equivalent of a column-0 heading, and the staged heading this is compared against is always
  // column-0 (doc-writer never indents one) — so an indented live target still matches instead of
  // missing, appending a duplicate, and refusing every later patch of that heading as a 2-times
  // duplicate. Without the HEADING gate, an indented code-block line that merely *shows* the heading
  // text — a page documenting this very format is the plausible case — would count as a real hit too.
  const hits = [];
  const headingKey = headingKeyOf(heading);
  for (let i = 0; i < live.length; i += 1) {
    if (HEADING.test(maskedLive[i]) && headingKeyOf(maskedLive[i]) === headingKey) hits.push(i);
  }
  if (hits.length > 1) {
    fail(
      `live page carries "${heading}" ${hits.length} times — which one to replace cannot be resolved, ` +
        'so nothing is merged',
    );
  }

  if (hits.length === 0) {
    const out = live.slice();
    while (out.length && out[out.length - 1].trim() === '') out.pop();
    if (out.length) out.push('');
    return `${out.concat(body).join('\n')}\n`;
  }

  const start = hits[0];
  let end = live.length;
  for (let i = start + 1; i < live.length; i += 1) {
    const l = headingLevel(maskedLive[i]);
    if (l > 0 && l <= level) {
      end = i;
      break;
    }
  }
  if (hasSetextHeading(maskedLive, start, end)) {
    fail(
      `live page section "${heading.trim()}" may carry a setext-titled section before the next ` +
        'ATX heading — cannot tell where it ends, so nothing is merged',
    );
  }
  // Keep the blank-line gap the live page had before the next section, so replacing a section
  // leaves every other byte of the page alone.
  const tail = live.slice(end);
  const gap = [];
  for (let i = end - 1; i > start && live[i].trim() === ''; i -= 1) gap.unshift('');
  return `${live.slice(0, start).concat(body, gap, tail).join('\n')}`;
}

// The gate markers, `**Gate:**` and `**Gate cleared:**`, for `gate check` and `adf to-md`. What may stand before one:
// whitespace, a blockquote run, a heading prefix, a list bullet, or a task label, each also as `adf to-md` escapes it.
const PREFIXES = /^\s*(?:(?:\\?>\s*|\\?#{1,6}\s+|(?:\\?[-*+]|\d+\\?[.)])\s+|\(task(?: done)?\)\s+))*/;
// A marker as `adf to-md` prints a line it does not take as written: its opening escaped, inside link, strikethrough, or
// added bold or italic marks, or bold that closes before the colon. The link's alternative only looks ahead, so that one
// repetition alone reads a run of marks and the cost stays linear.
const MARKED_UP = /^(?:\\\*\\\*|\*{3}|\[(?=[*_~]*\*\*)|\*\*(?:~~)?|~~\*\*)[*_~]*Gate(?: cleared)?[*_~]*:/;
// A marker that starts its line after those prefixes but is no valid line: a mid-line mention (in backticks, say) is prose.
const startsWithGateMarker = (line) => {
  const rest = line.replace(PREFIXES, '');
  return rest.startsWith('**Gate:**') || rest.startsWith('**Gate cleared:**') || MARKED_UP.test(rest);
};

module.exports = { fenceOpener, fenceCloses, maskFencedLines, merge, headingKeyOf, headingLevel, hasSetextHeading, readLines, startsWithGateMarker };
