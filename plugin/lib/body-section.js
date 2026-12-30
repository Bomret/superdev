'use strict';

// body-section.js: the `body-section` verb, one section of an issue body replaced, added, or compared with new text (ADR 0356).
// The body is Markdown or an ADF document (INV-0277), read on stdin and printed whole.
//
// A section runs from its heading to the next heading of the same or a higher level. In an ADF document only a heading that is
// a direct child of the root counts. A protected line inside the section belongs to its own reader: an anchor line, a gate
// marker, a dependency line, or a prototype line. It survives the edit, before or after the new text as it stood before or
// after the section's first own text.

const { fail } = require('./refusal.js');
const { takeOption, takeSwitch } = require('./options.js');
const { maskFencedLines, headingKeyOf, headingLevel, hasSetextHeading, startsWithGateMarker } = require('./md-sections.js');
const { markdownToAdf, ANCHOR_LABEL } = require('./adf-from-md.js');
const { adfToMarkdown } = require('./adf-to-md.js');
const { parseAdf, paragraphLines } = require('./adf-paragraph.js');
const { readOptionFile, shown } = require('./dod-line.js');
const { localPathScrubber } = require('./local-paths.js');
const { drivePath } = require('./drive-path.js');
const { mainWorkTree } = require('./main-work-tree.js');
const { printableLines } = require('./printable.js');

const ANCHOR_LINE = new RegExp(`^${ANCHOR_LABEL}\\*\\*`);
const PROTOTYPE_LINE = /^(?:[-*+]\s+)?`?Prototype: prototype\//;
function isProtected(line) {
  const text = line.trimStart();
  return ANCHOR_LINE.test(text) || text.startsWith('**Depends on:**') || PROTOTYPE_LINE.test(text) || startsWithGateMarker(line);
}
const isBlank = (line) => !line.trim();
const nameOf = (heading) => `body-section "${shown(heading)}"`;

// The index range of the one section `heading` opens: `start` its heading, `end` past its last member. `headings` holds
// `{ at, key, level }` for each heading of the body, `length` the body's length. Undefined where no heading matches.
function findSection(headings, length, heading) {
  const key = headingKeyOf(heading);
  const hits = headings.filter((h) => h.key === key);
  if (hits.length > 1) fail(`${nameOf(heading)} refused: the body holds ${hits.length} sections with this heading`);
  if (!hits.length) return undefined;
  const [{ at: start, level }] = hits;
  return { start, end: headings.find((h) => h.at > start && h.level <= level)?.at ?? length };
}

// Splits `members`, each `{ kept, ... }`, into the protected ones before the section's first own text and those after it.
// With no own text every protected one counts as after.
function aroundOwnText(members) {
  const own = members.findIndex((m) => !m.kept);
  return own < 0 ? { before: [], after: members } : { before: members.slice(0, own), after: members.slice(own).filter((m) => m.kept) };
}

// --- a body (domain shape): `find(heading)`, `own(section)` (the section's own text as Markdown), `replace(section, text)`,
// and `insertAfter(section, heading, text)`, the last two returning the whole body as printed.

function markdownBody(raw, heading) {
  // Each part keeps its own line ending, so a line outside the section stays byte-identical.
  const parts = raw.split(/(?<=\n)/);
  const lines = parts.map((part) => part.replace(/\r?\n$/, ''));
  const masked = maskFencedLines(lines, `${nameOf(heading)}: the body on stdin`, 'edited');
  const headings = masked.flatMap((line, at) => (headingLevel(line) ? [{ at, key: headingKeyOf(line), level: headingLevel(line) }] : []));
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const members = ({ start, end }) => lines.slice(start + 1, end)
    .map((line, i) => ({ at: start + 1 + i, line, kept: isProtected(masked[start + 1 + i]) }))
    .filter((m) => !isBlank(m.line));
  // The body with `middle` in place of the parts `from`..`to`. A body that ended there with no final line end still does.
  const splice = (from, to, middle) => {
    const head = parts.slice(0, from).join('');
    const open = head && !head.endsWith('\n') ? eol : '';
    const closed = to < parts.length || raw.endsWith('\n');
    return head + open + middle.join(eol) + (closed ? eol : '') + parts.slice(to).join('');
  };
  // The offset past the section's last line of text, and a blank line where the next heading follows it with none.
  const textEnd = ({ start, end }) => {
    let at = end;
    while (at > start + 1 && isBlank(lines[at - 1])) at -= 1;
    return at;
  };
  const gap = (section, at) => (at === section.end && section.end < lines.length ? [''] : []);
  return {
    find(name) {
      const section = findSection(headings, lines.length, name);
      if (section && hasSetextHeading(masked, section.start, section.end)) {
        fail(`${nameOf(name)} refused: the section may hold a setext heading, so where it ends cannot be told`);
      }
      return section;
    },
    own: (section) => members(section).filter((m) => !m.kept).map((m) => m.line).join('\n'),
    replace(section, text) {
      const { before, after } = aroundOwnText(members(section));
      // A run of kept lines stays as it stood, and a blank line parts two runs.
      const run = (kept) => kept.flatMap((m, i) => (i && kept[i - 1].at !== m.at - 1 ? ['', m.line] : [m.line]));
      const to = textEnd(section);
      let from = section.start + 1;
      while (from < to && isBlank(lines[from])) from += 1;
      const lead = to === section.start + 1 ? [''] : [];
      const middle = [...lead, ...(before.length ? [...run(before), ''] : []), ...text.split('\n'), ...(after.length ? ['', ...run(after)] : [])];
      return splice(from, to, [...middle, ...gap(section, to)]);
    },
    insertAfter(section, name, text) {
      const to = textEnd(section);
      return splice(to, to, ['', name.trim(), '', ...text.split('\n'), ...gap(section, to)]);
    },
  };
}

const docOf = (content) => ({ type: 'doc', version: 1, content });
const asMarkdown = (nodes) => (nodes.length ? adfToMarkdown(JSON.stringify(docOf(nodes))) : '');
// Whether `node` holds a protected line as its text or its Markdown form reads. The second finds a gate marker in bold, which
// `gate check` refuses and so must still see.
function holdsProtected(node) {
  if (node?.type === 'codeBlock') return false;
  if (node?.type === 'paragraph' && paragraphLines(node).some((l) => isProtected(l.text))) return true;
  return maskFencedLines(asMarkdown([node]).split('\n'), 'the ADF document', 'edited').some(isProtected);
}

// `node` as section members: a paragraph as one member for each part between hard breaks where only some are protected, a
// list as its items that hold a protected line, and any other node whole.
function adfMembers(node) {
  if (!holdsProtected(node)) return [{ kept: false, node }];
  if (node.type === 'paragraph') {
    const parts = [[]];
    for (const child of node.content) {
      if (child.type === 'hardBreak') parts.push([]);
      else parts[parts.length - 1].push(child);
    }
    const members = parts.filter((content) => content.length).map((content) => ({ type: 'paragraph', content }))
      .map((part) => ({ kept: holdsProtected(part), node: part }));
    return members.every((m) => m.kept) ? [{ kept: true, node }] : members;
  }
  if (node.type === 'bulletList' || node.type === 'orderedList') {
    const items = node.content.filter(holdsProtected);
    if (items.length && items.length < node.content.length) {
      const own = { ...node, content: node.content.filter((item) => !items.includes(item)) };
      return [{ kept: false, node: own }, { kept: true, node: { ...node, content: items } }];
    }
  }
  return [{ kept: true, node }];
}

function adfBody(raw, heading) {
  const doc = parseAdf(raw, nameOf(heading));
  const headings = doc.content.flatMap((node, at) => {
    if (node?.type !== 'heading') return [];
    const level = node.attrs?.level;
    return [{ at, key: headingKeyOf(`${'#'.repeat(level)} ${paragraphLines(node).map((l) => l.text).join(' ')}`), level }];
  });
  const members = ({ start, end }) => doc.content.slice(start + 1, end).filter((n) => n && (n.type !== 'paragraph' || n.content?.length)).flatMap(adfMembers);
  const splice = (from, to, nodes) => JSON.stringify({ ...doc, content: [...doc.content.slice(0, from), ...nodes, ...doc.content.slice(to)] });
  return {
    find: (name) => findSection(headings, doc.content.length, name),
    own: (section) => asMarkdown(members(section).filter((m) => !m.kept).map((m) => m.node)),
    replace(section, text) {
      const { before, after } = aroundOwnText(members(section));
      return splice(section.start + 1, section.end, [...before.map((m) => m.node), ...markdownToAdf(text).content, ...after.map((m) => m.node)]);
    },
    insertAfter: (section, name, text) => splice(section.end, section.end, markdownToAdf(`${name.trim()}\n\n${text}`).content),
  };
}

// Whether stdin holds structured data, which is an ADF document or refused, and never Markdown.
function isStructured(raw) {
  try {
    return typeof JSON.parse(raw) === 'object';
  } catch {
    return false;
  }
}

// The lines of `stored` and `next` as `  ` (both), `- ` (stored alone), and `+ ` (new alone), blank lines left out, or nothing
// where they are equal.
function difference(stored, next) {
  const [a, b] = [stored, next].map((text) => text.split('\n').filter((line) => !isBlank(line)));
  // `common[i][j]`: the length of the longest common subsequence of `a` from `i` and `b` from `j`.
  const common = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
  }
  if (a.length === b.length && common[0][0] === a.length) return '';
  const out = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push(`  ${a[i]}`);
      i += 1;
      j += 1;
    } else if (j >= b.length || (i < a.length && common[i + 1][j] >= common[i][j + 1])) out.push(`- ${a[i++]}`);
    else out.push(`+ ${b[j++]}`);
  }
  return out.join('\n') + '\n';
}

function headingOption(args, flag) {
  const value = takeOption(args, flag);
  if (value !== undefined && (/[\r\n]/.test(value) || !headingLevel(value))) fail(`body-section ${flag} "${shown(value)}" is no heading line such as "## Acceptance"`);
  return value;
}

// The new text of the section, checked: LF line ends, no blank line around it, and this machine's paths as placeholders.
function newText(file, heading, checkout) {
  const refuse = (reason) => fail(`${nameOf(heading)} refused: the text file ${reason}`);
  const lines = readOptionFile('--text-file', file).replace(/\r\n/g, '\n').split('\n');
  while (lines.length && isBlank(lines[0])) lines.shift();
  while (lines.length && isBlank(lines[lines.length - 1])) lines.pop();
  if (!lines.length) refuse('is empty');
  const masked = maskFencedLines(lines, `${nameOf(heading)}: the text file`, 'edited');
  const owned = masked.find(isProtected);
  if (owned !== undefined) refuse(`holds a protected line, which the edit keeps from the body: ${shown(owned)}`);
  const ending = masked.find((line) => headingLevel(line) && headingLevel(line) <= headingLevel(heading));
  if (ending !== undefined) refuse(`holds a heading that ends the section: ${shown(ending)}`);
  if (hasSetextHeading(masked, 0, masked.length)) refuse('may hold a setext heading, which no section reader can tell from a rule');
  return localPathScrubber(checkout)(lines.join('\n'));
}

// `body-section --heading <text> --text-file <path> --checkout <path> [--add-after <heading>] [--diff]`, the body on stdin. Every
// argument is checked before stdin is read. Returns the edit itself, which takes the stdin text.
function prepareBodySection(args) {
  const heading = headingOption(args, '--heading');
  const addAfter = headingOption(args, '--add-after');
  const textFile = takeOption(args, '--text-file');
  const checkout = takeOption(args, '--checkout');
  const diff = takeSwitch(args, '--diff');
  if (args.length) fail(`body-section takes no argument "${args[0]}"`);
  if (heading === undefined) fail('body-section needs --heading <text>, the whole heading line');
  if (textFile === undefined) fail('body-section needs --text-file <path>');
  if (checkout === undefined) fail('body-section needs --checkout <path>, the checkout whose paths the new text\'s placeholders replace');
  // A path that names no checkout would leave that checkout's paths in the text.
  const checkoutPath = drivePath(checkout);
  if (mainWorkTree(checkoutPath) === null) fail(`body-section --checkout "${checkout}" is no git checkout`);
  const text = newText(textFile, heading, checkoutPath);

  return (raw) => {
    if (isBlank(raw)) fail(`${nameOf(heading)} refused: the body on stdin is empty`);
    const structured = isStructured(raw);
    const body = (structured ? adfBody : markdownBody)(raw, heading);
    const section = body.find(heading);
    if (section && addAfter !== undefined) fail(`${nameOf(heading)} refused: the body already holds this section, so --add-after adds none`);
    const absent = (name) => fail(`${nameOf(name)} refused: the body holds no section with this heading`);
    if (!section && addAfter === undefined) absent(heading);
    const previous = section ? undefined : body.find(addAfter) ?? absent(addAfter);
    if (diff) {
      // Both sides take the way through ADF there, so a spelling the document cannot hold is no difference.
      const next = structured ? asMarkdown(markdownToAdf(text).content) : text;
      process.stdout.write(printableLines(difference(section ? body.own(section) : '', next)));
      return;
    }
    process.stdout.write(section ? body.replace(section, text) : body.insertAfter(previous, heading, text));
  };
}

module.exports = { prepareBodySection };
