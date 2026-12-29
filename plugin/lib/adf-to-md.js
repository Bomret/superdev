'use strict';

// adf-to-md.js: an Atlassian Document Format (ADF) document printed as Markdown, for `adf to-md` (ADR 0355, INV-0278).
//
// Readers take the output line by line, so the text of the document can create no structure. A checklist paragraph
// prints as its `- ` line and an anchor paragraph as its literal line, both as the edit verbs read them (a code span in
// backticks, a `/browse/` card as its issue key), and neither is ever prefixed by a list or quote marker. A checklist
// line counts at the start of a paragraph and after a `hardBreak`, an anchor line at the start of a paragraph alone.
// Every other line that would read as one of them, or as a heading, a fence, a list, a quote, a rule, or a table, is
// escaped. An anchor paragraph holding a card or a link is such a line, because the store's anchor read takes it for no
// line. A node with no Markdown form prints its text, or a placeholder naming its type.
//
// The line readers take a fence at three columns or less, so a code block that list indentation would put further right
// prints unindented. An item that opens with a code block has its marker on a line of its own, and a bare bullet is `+`,
// because a `-` there can read as a rule or a heading underline.
//
// Cost grows linearly with the input.

const { parseAdf, paragraphLines } = require('./adf-paragraph.js');
const { fenceOpener, startsWithGateMarker } = require('./md-sections.js');
const { ANCHOR_LABEL } = require('./adf-from-md.js');

const CHECKLIST = /^\s*(?:-\s*)?\[[ xX]\]/;
const ANCHOR = new RegExp(`^${ANCHOR_LABEL}\\*\\*`);
const ANCHOR_START = new RegExp(`^${ANCHOR_LABEL}`);
const LINE_END = /\r\n|[\r\u2028\u2029]/g;
// simplicity: past this depth a node prints as a placeholder, which keeps the cost of the line prefixes linear.
const MAX_DEPTH = 32;

const string = (value) => (typeof value === 'string' ? value : '');
const list = (value) => (Array.isArray(value) ? value.filter(Boolean) : []);
const hasMark = (node, type) => list(node.marks).some((mark) => mark.type === type);
const line = (text, literal = false) => ({ text, literal });
const placeholder = (type) => `[node: ${/^[A-Za-z]+$/.test(type) ? type : 'unknown'}]`;

// --- inline ------------------------------------------------------------------

const linkOf = (node) => list(node.marks).find((mark) => mark.type === 'link')?.attrs || {};
// A link target holds no space, so the Markdown link stays whole.
const target = (href) => string(href).replace(/\s/g, '%20');
// What a node with no Markdown form still says beside its type: an alternative text, an address, and a link on it.
const details = (node) => [string(node.attrs?.alt), string(node.attrs?.url) || string(node.attrs?.data?.url), string(linkOf(node).href)]
  .filter(Boolean)
  .map((value) => value.replace(/\n/g, ' '));
const titled = (title) => {
  const value = string(title).replace(/\s+/g, ' ');
  if (!value) return '';
  return value.includes('"') ? ` '${value.replace(/'/g, '"')}'` : ` "${value}"`;
};

// The text of an inline node that is no text node: a card's URL, a mention's or a status's text, a date's day, and
// otherwise the text of its content or a placeholder.
function inlineValue(node) {
  const attrs = node.attrs || {};
  if (node.type === 'inlineCard') return string(attrs.url) || string(attrs.data?.url) || placeholder(node.type);
  if (node.type === 'date') {
    const day = new Date(Number(attrs.timestamp));
    if (!Number.isNaN(day.getTime())) return day.toISOString().slice(0, 10);
  }
  const own = string(node.text) || string(attrs.text) || string(attrs.shortName);
  return own || list(node.content).map(inlineValue).join('') || [placeholder(string(node.type)), ...details(node)].join(' ');
}

function codeSpan(text) {
  const longest = (text.match(/`+/g) || []).reduce((n, run) => Math.max(n, run.length), 0);
  const ticks = '`'.repeat(longest + 1);
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return `${ticks}${pad}${text}${pad}${ticks}`;
}

// `text` inside the markers of `marks`, with its outer whitespace outside them, where Markdown needs it.
function wrap(text, marks) {
  const core = text.trim();
  if (!core) return text;
  let out = marks.code ? codeSpan(core) : core;
  if (marks.strike) out = `~~${out}~~`;
  if (marks.em) out = `*${out}*`;
  if (marks.strong) out = `**${out}**`;
  if (marks.href) out = `[${out}](${marks.href}${marks.title})`;
  return `${text.slice(0, text.length - text.trimStart().length)}${out}${text.slice(text.trimEnd().length)}`;
}

// The inline nodes as Markdown, one string per line. Neighbors with the same marks are wrapped as one.
function markdownLines(nodes) {
  const lines = [[]];
  let run = null;
  const flush = () => {
    if (run) lines[lines.length - 1].push(wrap(run.parts.join(''), run.marks));
    run = null;
  };
  for (const node of nodes) {
    if (node.type === 'hardBreak') {
      flush();
      lines.push([]);
      continue;
    }
    const isText = node.type === 'text';
    const { href, title } = isText ? linkOf(node) : {};
    const marks = isText
      ? { code: hasMark(node, 'code'), strike: hasMark(node, 'strike'), em: hasMark(node, 'em'), strong: hasMark(node, 'strong'), href: target(href), title: titled(title) }
      : {};
    const key = JSON.stringify(marks);
    (isText ? string(node.text) : inlineValue(node)).split('\n').forEach((part, i) => {
      if (i) {
        flush();
        lines.push([]);
      }
      if (!part) return;
      if (run && run.key !== key) flush();
      run ||= { key, marks, parts: [] };
      run.parts.push(part);
    });
  }
  flush();
  return lines.map((parts) => parts.join(''));
}

// `text` as a line that creates no structure and reads as no checklist or anchor line.
function escapeLine(text) {
  const t = text.trimStart();
  if (ANCHOR_START.test(t)) return t.replace(/^\*\*/, '\\*\\*');
  const fence = fenceOpener(t);
  if (fence) return fence.replace(/./g, '\\$&') + t.slice(fence.length);
  if (CHECKLIST.test(t)) return `\\${t}`;
  if (/^(?:#{1,6}(?:\s|$)|[-+*](?:\s|$)|>|\||([-*_])(?:[ \t]*\1){2,}[ \t]*$|=+\s*$|-+\s*$)/.test(t)) return `\\${t}`;
  const ordered = /^(\d{1,9})([.)])(?=\s|$)/.exec(t);
  if (ordered) return `${ordered[1]}\\${t.slice(ordered[1].length)}`;
  // A table's separator row, which makes a table of the line above it.
  const cells = t.trimEnd().replace(/\|$/, '').split('|');
  return t.includes('|') && cells.every((cell) => /^:?-+:?$/.test(cell.trim())) ? `\\${t}` : t;
}

// What a literal line leaves out, because the edit verbs do not read it: a link's address, and the text of a node
// that carries it in no `text` attribute, such as a date.
function unreadOf(nodes) {
  const found = new Set();
  for (const node of nodes) {
    const href = node.type === 'text' ? target(linkOf(node).href) : '';
    if (href && !string(node.text).includes(href)) found.add(href);
    else if (!['text', 'inlineCard', 'hardBreak'].includes(node.type) && !string(node.attrs?.text)) {
      found.add(inlineValue(node).replace(/\n/g, ' '));
    }
  }
  return [...found];
}

// The lines of one paragraph. A `literal` one may be a checklist or an anchor line.
function paragraphToLines(content, literalAllowed) {
  const groups = [[]];
  for (const node of content) {
    if (node.type === 'hardBreak') groups.push([]);
    else groups[groups.length - 1].push(node);
  }
  const unreadable = content.some((node) => node.type === 'inlineCard' || (node.type === 'text' && hasMark(node, 'link')));
  const out = [];
  groups.forEach((group, g) => {
    const before = out.length;
    const raw = paragraphLines({ content: group });
    const rendered = markdownLines(group);
    // A node with no `text` attribute, whose content holds a line end, prints more lines than the edit verbs read.
    for (let i = 0; i < Math.max(raw.length, rendered.length); i += 1) {
      const text = raw[i]?.text || '';
      if (literalAllowed && i === 0 && CHECKLIST.test(text)) out.push(line(`- ${text.replace(/^\s*(?:-\s*)?/, '').trimEnd()}`, true));
      else if (literalAllowed && i === 0 && g === 0 && !unreadable && ANCHOR.test(text)) out.push(line(text.trimEnd(), true));
      else {
        const escaped = escapeLine(rendered[i] || '').trimEnd();
        if (escaped) out.push(line(escaped));
      }
    }
    if (out.length > before && out[before].literal) {
      const unread = unreadOf(group);
      if (unread.length) out.push(line(`[above: ${unread.join(', ')}]`));
    }
  });
  return out;
}

// --- blocks ------------------------------------------------------------------

const INLINE = new Set(['text', 'hardBreak', 'mention', 'emoji', 'inlineCard', 'status', 'date', 'mediaInline', 'placeholder', 'inlineExtension']);
const isChecklist = (block) => block.length > 0 && block.every((l) => l.literal && l.text.startsWith('- '));

// Blocks of lines joined with a blank line between them, none between two checklist blocks.
function joined(blocks, tight = () => false) {
  const out = [];
  let previous = null;
  for (const block of blocks) {
    if (!block.length) continue;
    if (previous && !(isChecklist(previous) && isChecklist(block)) && !tight(block)) out.push(line(''));
    for (const l of block) out.push(l);
    previous = block;
  }
  return out;
}

// A line of a code block, fences included, holds its indentation apart in `column`: whether it prints is decided on the
// sum of all of it. A quote or a table row prefixes the line, which ends that.
const codeLine = (text) => ({ ...line(text), column: 0 });
const isCode = (l) => l?.column !== undefined;
const indented = (l, columns) =>
  isCode(l) ? { ...l, column: l.column + columns } : line(l.text && ' '.repeat(columns) + l.text, l.literal);
const fullText = (l) => (l.text && l.column ? ' '.repeat(l.column) + l.text : l.text);
// Past three columns `fenceOpener` takes no fence, and the code would read as lines of the text.
const printedText = (l) => (l.column > 3 ? l.text : fullText(l));
const bare = (marker) => (marker === '- ' ? '+' : marker.trimEnd());

// The lines of a list item under `marker`. A literal line stays unprefixed, and an item that opens with one has no marker.
// A fence stands on a line below the marker: the line readers take no fence that shares a line with a marker.
function itemLines(lines, marker) {
  if (!lines.length) return [line(bare(marker))];
  const all = isCode(lines[0]) ? [line(bare(marker)), ...lines] : lines;
  return all.map((l, i) => {
    if (l.literal) return l;
    if (i) return indented(l, marker.length);
    // The line put before a fence is the bare marker already.
    return all === lines ? line((marker + l.text).trimEnd()) : l;
  });
}

function listLines(node, depth, context) {
  // A task list nests in a task list directly, so the depth is checked here too.
  if (depth > MAX_DEPTH) return [line(placeholder('nested'))];
  let number = Number.isInteger(node.attrs?.order) ? node.attrs.order : 1;
  const out = [];
  for (const item of list(node.content)) {
    let marker = '- ';
    let lines;
    if (node.type === 'taskList' && item.type !== 'taskList') {
      // A task never reads as a checklist line: the edit verbs cannot tick it.
      const label = item.attrs?.state === 'DONE' ? '(task done)' : '(task)';
      const children = list(item.content);
      const inside = { ...context, literal: false };
      lines = children.every((child) => INLINE.has(child.type))
        ? paragraphToLines(children, false)
        : joined(children.map((child) => blockLines(child, depth + 1, inside)));
      const [first = line(''), ...rest] = isCode(lines[0]) ? [line(''), ...lines] : lines;
      lines = [line(`${label} ${first.text}`.trimEnd()), ...rest];
    } else if (node.type === 'taskList') {
      lines = null;
      for (const l of listLines(item, depth + 1, context)) out.push(indented(l, 2));
    } else {
      if (node.type === 'orderedList') marker = `${number++}. `;
      const children = list(item.content);
      lines = joined(children.map((child) => blockLines(child, depth + 1, context)), (block) => /^(?:- |\d+\. )/.test(block[0].text) && !block[0].literal);
    }
    if (lines) for (const l of itemLines(lines, marker)) out.push(l);
  }
  return out;
}

function tableLines(node, depth, context) {
  const rows = list(node.content).map((row) => list(row.content).map((cell) => joined(list(cell.content).map((child) => blockLines(child, depth + 1, context)))));
  if (!rows.length) return [];
  // A checklist or anchor line cannot stand in a row, and the gate check reads a gate marker at a line start alone, so a
  // table holding either prints its cells one after another.
  if (rows.some((row) => row.some((cell) => cell.some((l) => l.literal || startsWithGateMarker(l.text))))) return joined(rows.flat());
  const print = (cells) => line(`| ${cells.join(' | ')} |`);
  const out = rows.map((row) => print(row.map((cell) => cell.map(fullText).filter(Boolean).join(' ').replace(/\|/g, '\\|'))));
  out.splice(1, 0, print(rows[0].map(() => '---')));
  return out;
}

// The lines of one block node. `context.literal` is false inside a node whose text is never a checklist or anchor line.
function blockLines(node, depth, context = { literal: true }) {
  if (depth > MAX_DEPTH) return [line(placeholder('nested'))];
  const content = list(node.content);
  const children = () => joined(content.map((child) => blockLines(child, depth + 1, context)));
  switch (node.type) {
    case 'paragraph':
      return paragraphToLines(content, context.literal);
    case 'heading': {
      const level = Math.min(Math.max(parseInt(node.attrs?.level, 10) || 1, 1), 6);
      const title = markdownLines(content).join(' ').trim();
      return [line(`${'#'.repeat(level)} ${title}`.trimEnd())];
    }
    case 'codeBlock': {
      const code = content.map((child) => string(child.text)).join('').split('\n');
      const longest = code.reduce((n, l) => Math.max(n, /^ {0,3}(`*)/.exec(l)[1].length), 2);
      const fence = '`'.repeat(longest + 1);
      const language = string(node.attrs?.language);
      const fits = !/[\n`]/.test(language);
      const out = fits ? [] : [line(`[language: ${language.replace(/\n/g, ' ')}]`)];
      out.push(codeLine(fence + (fits ? language : '')));
      for (const l of code) if (content.length) out.push(codeLine(l));
      out.push(codeLine(fence));
      return out;
    }
    case 'blockquote':
      return children().map((l) => (l.literal ? l : line(l.text ? `> ${fullText(l)}` : '>')));
    case 'bulletList':
    case 'orderedList':
    case 'taskList':
      return listLines(node, depth, context);
    case 'taskItem':
    case 'blockTaskItem':
      return listLines({ type: 'taskList', content: [node] }, depth, context);
    case 'table':
      return tableLines(node, depth, context);
    case 'rule':
      return [line('---')];
    default: {
      if (INLINE.has(node.type)) return paragraphToLines([node], false);
      const title = string(node.attrs?.title);
      const own = title ? [line(escapeLine(title.replace(/\n/g, ' ')))] : [];
      const kind = node.type === 'panel' ? [string(node.attrs?.panelType), string(node.attrs?.panelIconText)].filter(Boolean).join(' ') : '';
      if (kind) own.push(line(`[panel: ${kind.replace(/[\n\]]/g, ' ')}]`));
      if (content.length) {
        // A link on a node with content, such as a medium with a caption.
        if (linkOf(node).href) own.push(line(escapeLine(target(linkOf(node).href))));
        const body = content.every((child) => INLINE.has(child.type)) ? paragraphToLines(content, false) : children();
        return joined([own, body]);
      }
      const text = string(node.attrs?.text);
      if (own.length) return own;
      if (text) return [line(escapeLine(text.replace(/\n/g, ' ')))];
      // A card is its address.
      const said = details(node);
      return [line(/Card$/.test(node.type) && said.length ? escapeLine(said.join(' ')) : [placeholder(string(node.type)), ...said].join(' '))];
    }
  }
}

// The Markdown of the ADF document `raw` holds, ending in a line end. Any other input is refused.
function adfToMarkdown(raw) {
  const doc = parseAdf(raw, 'adf to-md', (key, value) => (typeof value === 'string' ? value.replace(LINE_END, '\n') : value));
  const lines = joined(list(doc.content).map((node) => blockLines(node, 0)));
  return lines.map((l) => `${printedText(l)}\n`).join('');
}

module.exports = { adfToMarkdown };
