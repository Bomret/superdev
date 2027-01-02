'use strict';

// adf-from-md.js: Markdown converted to an Atlassian Document Format (ADF) document, for `adf from-md` (ADR 0355,
// INV-0278).
//
// It reads headings, paragraphs, hard breaks, nested and mixed lists, GFM tables, fenced code with its language, block
// quotes, rules, links, autolinks, bold, italic, strikethrough, inline code, and backslash escapes. Everything else,
// raw HTML, images, reference links, and links with no http, https, or mailto destination included, stays literal
// text. An unterminated fence runs to the end of its container as code.
//
// A checklist line and an anchor line are each a paragraph of their own, their text literal and inline code excepted,
// because the edit verbs and the store's anchor read compare that text. A checklist line loses its `- `. An anchor line
// counts outside lists and quotes, so a quoted or listed label never reads as one.
//
// The content rules of a node are those of https://developer.atlassian.com/cloud/jira/platform/apis/document/: a list
// item and a quote hold paragraphs, lists, and code blocks (`toNested` degrades every other block to them), a text
// node is never empty, `code` combines with `link` alone, and a code block's text has no mark.
//
// Cost grows linearly with the input. Each scan either moves forward or is held by a cap below.
//
// simplicity: a line-based subset, no setext heading and no indented code block: both stay literal text.

const { inlineNodes } = require('./adf-paragraph.js');
const { fenceOpener, fenceCloses } = require('./md-sections.js');

// The bold label that opens an anchor line.
const ANCHOR_LABEL = '\\*\\*(?:Scope|Blocked by feature|(?:Deploy|Recommended tier)(?: \\([^()\\n]*\\))?|Repairs|Absorbs|Intent|Structural|Gate|Gate cleared):';
const ANCHOR = new RegExp(`^\\s*${ANCHOR_LABEL}\\*\\*`);
const CHECKLIST = /^\s*-\s+\[[ xX]\](?:\s|$)/;
const HEADING = /^ {0,3}(#{1,6})(?=[ \t]|$)/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const QUOTE = /^ {0,3}> ?/;
const ITEM = /^( *)([-*+]|\d{1,9}[.)])(?:[ \t]([\s\S]*))?$/;
const SEPARATOR_CELL = /^:?-+:?$/;
// simplicity: lists and quotes past this depth stay text, which keeps the cost of nesting linear.
const MAX_DEPTH = 16;
// simplicity: a wider table stays text, which keeps the padding of its short rows linear.
const MAX_COLUMNS = 64;
// simplicity: a link destination with more open parentheses stays text, which keeps the scan of it linear.
const MAX_PARENS = 8;

const textNode = (text, marks) => (marks && marks.length ? { type: 'text', text, marks } : { type: 'text', text });
const block = (type, content, attrs) => ({ type, ...(attrs ? { attrs } : {}), ...(content.length ? { content } : {}) });

// --- inline ------------------------------------------------------------------

const PUNCT = /[\p{P}\p{S}]/u;
const ESCAPABLE = /[!-/:-@[-`{-~]/;
const PLAIN = /[^\\\n`<[\]!*_~]+/y;
const AUTOLINK = /<((?:https?:\/\/|mailto:)[^\s<>]*)>/iy;
const SAFE_URL = /^(?:https?:\/\/|mailto:)/i;
const unescape = (s) => s.replace(/\\([!-/:-@[-`{-~])/g, '$1');

// The `(destination "title")` that opens at `at`, or null. `end` is the offset past its `)`.
function destination(src, at) {
  let j = at + 1;
  const skipSpaces = () => {
    while (src[j] === ' ' || src[j] === '\n') j += 1;
  };
  skipSpaces();
  let url;
  if (src[j] === '<') {
    const from = (j += 1);
    while (j < src.length && !'<>\n'.includes(src[j])) j += 1;
    if (src[j] !== '>') return null;
    url = src.slice(from, j);
    j += 1;
  } else {
    const from = j;
    let depth = 0;
    for (; j < src.length && !/\s/.test(src[j]); j += 1) {
      if (src[j] === '\\' && !/\s/.test(src[j + 1] || '')) j += 1;
      else if (src[j] === '(') {
        if ((depth += 1) > MAX_PARENS) return null;
      } else if (src[j] === ')') {
        if (!depth) break;
        depth -= 1;
      }
    }
    url = src.slice(from, j);
  }
  skipSpaces();
  let title;
  if (src[j] === '"' || src[j] === "'") {
    const close = src.indexOf(src[j], j + 1);
    if (close < 0) return null;
    title = src.slice(j + 1, close).replace(/\n/g, ' ');
    j = close + 1;
    skipSpaces();
  }
  return src[j] === ')' ? { url: unescape(url), title: title && unescape(title), end: j + 1 } : null;
}

// A run of `*`, `_`, or `~~`, with the CommonMark flanking rules that say whether it can open and close emphasis.
function delimiter(src, at, n) {
  const ch = src[at];
  const before = src[at - 1] || ' ';
  const after = src[at + n] || ' ';
  const left = !/\s/.test(after) && (!PUNCT.test(after) || /\s/.test(before) || PUNCT.test(before));
  const right = !/\s/.test(before) && (!PUNCT.test(before) || /\s/.test(after) || PUNCT.test(after));
  const open = ch === '_' ? left && (!right || PUNCT.test(before)) : left;
  const close = ch === '_' ? right && (!left || PUNCT.test(after)) : right;
  return { t: 'delim', ch, n, length: n, open, close };
}

// CommonMark's "multiple of 3" rule, on the lengths the runs were written with: where one of them can both open and
// close, a sum that is a multiple of 3 pairs only two runs that are each one.
const ruledOut = (opener, closer) =>
  (opener.close || closer.open) && (opener.length + closer.length) % 3 === 0 && closer.length % 3 !== 0;

// `src` as tokens: text, code spans, hard breaks, delimiter runs, and links, which hold tokens of their own.
function tokenize(src) {
  // The backtick runs by length, with the first one not yet passed, so finding a closing run never rescans.
  const ticks = new Map();
  for (const run of src.matchAll(/`+/g)) {
    if (!ticks.has(run[0].length)) ticks.set(run[0].length, { at: [], next: 0 });
    ticks.get(run[0].length).at.push(run.index);
  }
  const tokens = [];
  const brackets = [];
  const text = (value) => tokens.push({ t: 'text', text: value });
  const sticky = (re, at) => {
    re.lastIndex = at;
    return re.exec(src);
  };
  const runLength = (at) => {
    let j = at + 1;
    while (src[j] === src[at]) j += 1;
    return j - at;
  };
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const plain = sticky(PLAIN, i);
    const auto = c === '<' && sticky(AUTOLINK, i);
    if (plain) {
      text(plain[0]);
      i += plain[0].length;
    } else if (c === '\\' && ESCAPABLE.test(src[i + 1] || '')) {
      text(src[i + 1]);
      i += 2;
    } else if (c === '\\' && src[i + 1] === '\n') {
      tokens.push({ t: 'break' });
      i += 2;
    } else if (c === '\n') {
      // Two trailing spaces break the line. Any other line end reads as a space.
      const last = tokens[tokens.length - 1];
      let hard = false;
      if (last?.t === 'text') {
        hard = last.text.endsWith('  ');
        last.text = last.text.trimEnd();
      }
      if (hard) tokens.push({ t: 'break' });
      else text(' ');
      i += 1;
    } else if (c === '`') {
      const n = runLength(i);
      const runs = ticks.get(n);
      while (runs && runs.at[runs.next] < i + n) runs.next += 1;
      const close = runs?.at[runs.next];
      if (close === undefined) {
        text(src.slice(i, i + n));
        i += n;
      } else {
        let code = src.slice(i + n, close).replace(/\n/g, ' ');
        if (code.startsWith(' ') && code.endsWith(' ') && code.trim()) code = code.slice(1, -1);
        tokens.push({ t: 'code', text: code });
        i = close + n;
      }
    } else if (auto) {
      tokens.push({ t: 'link', children: [{ t: 'text', text: auto[1] }], attrs: { href: auto[1] } });
      i += auto[0].length;
    } else if (c === '[' || (c === '!' && src[i + 1] === '[')) {
      const image = c === '!';
      brackets.push({ at: tokens.length, pos: i, image });
      text(image ? '![' : '[');
      i += image ? 2 : 1;
    } else if (c === ']' && brackets.length) {
      const opener = brackets.pop();
      const to = src[i + 1] === '(' && destination(src, i + 1);
      const linked = to && !opener.image && SAFE_URL.test(to.url);
      // A link needs text to sit on.
      const bare = linked && !tokens.slice(opener.at + 1).some((token) => token.t !== 'break' && token.text !== '');
      if (!to || bare) {
        text(']');
        i += 1;
      } else if (linked) {
        const children = tokens.splice(opener.at).slice(1);
        tokens.push({ t: 'link', children, attrs: { href: to.url, ...(to.title ? { title: to.title } : {}) } });
        // A link holds no link.
        brackets.length = 0;
        i = to.end;
      } else {
        // An image, or a link this document cannot hold: its source stays as written. The token holds only its offsets,
        // because an outer span can still take it in.
        tokens.length = opener.at;
        tokens.push({ t: 'source', from: opener.pos, to: to.end });
        i = to.end;
      }
    } else if (c === '*' || c === '_' || c === '~') {
      const n = runLength(i);
      if (c === '~' && n !== 2) text(src.slice(i, i + n));
      else tokens.push(delimiter(src, i, n));
      i += n;
    } else {
      text(c);
      i += 1;
    }
  }
  // Each literal source span is read once, after every bracket is settled, so nested spans are never copied again.
  const settle = (list) => {
    for (const token of list) {
      if (token.t === 'source') {
        token.t = 'text';
        token.text = src.slice(token.from, token.to).replace(/\n/g, ' ');
      } else if (token.children) settle(token.children);
    }
  };
  settle(tokens);
  return tokens;
}

// The text and hard-break nodes of `tokens`, `link` the mark of the link that holds them. Emphasis is paired by one
// stack per delimiter character, and applied by counting the ranges open at each token.
function marked(tokens, link) {
  const stacks = { '*': [], _: [], '~': [] };
  const edges = tokens.map(() => []);
  // Per kind of closer, the token before which no opener fits it, so a failed search never passes an opener again.
  const bottoms = new Map();
  tokens.forEach((token, k) => {
    if (token.t !== 'delim') return;
    const stack = stacks[token.ch];
    const kind = `${token.ch} ${token.open} ${token.length % 3}`;
    while (token.close && token.n) {
      const bottom = bottoms.get(kind) || 0;
      let at = stack.length - 1;
      while (at >= 0 && stack[at].k >= bottom && ruledOut(stack[at].token, token)) at -= 1;
      if (at < 0 || stack[at].k < bottom) {
        bottoms.set(kind, k);
        break;
      }
      // The openers above the one found can close nothing any more.
      stack.length = at + 1;
      const opener = stack[at];
      const use = token.n >= 2 && opener.token.n >= 2 ? 2 : 1;
      const type = token.ch === '~' ? 'strike' : use === 2 ? 'strong' : 'em';
      edges[opener.k].push([type, 1]);
      edges[k].push([type, -1]);
      opener.token.n -= use;
      token.n -= use;
      if (!opener.token.n) stack.pop();
      // An opener between the two can close nothing any more.
      for (const other of Object.values(stacks)) {
        while (other !== stack && other.length && other[other.length - 1].k > opener.k) other.pop();
      }
    }
    if (token.open && token.n) stack.push({ k, token });
  });

  const open = { strong: 0, em: 0, strike: 0 };
  const out = [];
  let parts = [];
  let marks = [];
  const flush = () => {
    const value = parts.join('');
    if (value) out.push(textNode(value, marks));
    parts = [];
  };
  const add = (value, types) => {
    const next = [...(link ? [link] : []), ...types.map((type) => ({ type }))];
    if (next.map((m) => m.type).join() !== marks.map((m) => m.type).join()) flush();
    marks = next;
    parts.push(value);
  };
  const active = () => Object.keys(open).filter((type) => open[type] > 0);
  tokens.forEach((token, k) => {
    for (const [type, step] of edges[k]) if (step < 0) open[type] -= 1;
    if (token.t === 'text') add(token.text, active());
    else if (token.t === 'delim') add(token.ch.repeat(token.n), active());
    else if (token.t === 'code') add(token.text, ['code']);
    else {
      flush();
      if (token.t === 'break') out.push({ type: 'hardBreak' });
      else {
        const inner = marked(token.children, { type: 'link', attrs: token.attrs });
        for (const node of inner) {
          const outer = node.type === 'text' && !node.marks.some((m) => m.type === 'code') ? active() : [];
          if (outer.length) node.marks = [...node.marks, ...outer.filter((t) => !node.marks.some((m) => m.type === t)).map((type) => ({ type }))];
          out.push(node);
        }
      }
    }
    for (const [type, step] of edges[k]) if (step > 0) open[type] += 1;
  });
  flush();
  return out;
}

const inline = (src) => marked(tokenize(src));

// A checklist or anchor line: literal, but for its code spans.
const literal = (line) => block('paragraph', inlineNodes(line));

// --- blocks ------------------------------------------------------------------

const widen = (line) => line.replace(/^[ \t]+/, (space) => space.replace(/\t/g, '    '));
const indentOf = (line) => line.length - line.trimStart().length;
// `line` without its first `columns` columns of indentation, a tab counting four. What follows stays as written, and a
// tab that reaches past the columns leaves spaces.
function dedent(line, columns) {
  let at = 0;
  let column = 0;
  while (column < columns && (line[at] === ' ' || line[at] === '\t')) column += line[at++] === '\t' ? 4 : 1;
  return ' '.repeat(Math.max(column - columns, 0)) + line.slice(at);
}
const isLiteral = (line, depth) => CHECKLIST.test(line) || (depth === 0 && ANCHOR.test(line));

function cellsOf(line) {
  let row = line.trim();
  if (row.startsWith('|')) row = row.slice(1);
  if (row.endsWith('|') && !row.endsWith('\\|')) row = row.slice(0, -1);
  return row.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'));
}

function startsTable(line, next) {
  if (!line.includes('|') || next === undefined || !next.includes('-')) return false;
  const separator = cellsOf(next);
  return separator.every((cell) => SEPARATOR_CELL.test(cell)) && separator.length <= MAX_COLUMNS && cellsOf(line).length === separator.length;
}

// Whether `line` ends the paragraph before it. A list starts one only with a bullet or the number 1.
function interrupts(line, next, depth) {
  if (!line.trim() || fenceOpener(line) || isLiteral(line, depth) || HEADING.test(line) || RULE.test(line)) return true;
  if (depth < MAX_DEPTH) {
    if (QUOTE.test(line)) return true;
    const item = ITEM.exec(widen(line));
    if (item && item[3]?.trim() && (!/\d/.test(item[2]) || parseInt(item[2], 10) === 1)) return true;
  }
  return startsTable(line, next);
}

// The blocks a list item or a quote may hold. Every other block degrades to them and keeps its text.
function toNested(blocks) {
  const out = [];
  for (const node of blocks) {
    if (node.type === 'heading') out.push(block('paragraph', node.content || []));
    else if (node.type === 'rule') out.push(block('paragraph', [textNode('---')]));
    else if (node.type === 'blockquote') for (const child of node.content) out.push(child);
    else if (node.type === 'table') {
      for (const row of node.content) {
        const content = [];
        row.content.forEach((cell, i) => {
          if (i) content.push(textNode(' | '));
          for (const piece of cell.content[0].content || []) content.push(piece);
        });
        out.push(block('paragraph', content));
      }
    } else out.push(node);
  }
  return out.length ? out : [{ type: 'paragraph' }];
}

function fencedBlock(lines, at, open) {
  const indent = indentOf(lines[at]);
  const info = lines[at].trim().slice(open.length).trim();
  const language = info.split(/\s/)[0];
  const rest = info.slice(language.length).trim();
  const code = [];
  let i = at + 1;
  // Up to the fence's own spaces leave a code line. A tab is code and stays.
  for (; i < lines.length && !fenceCloses(lines[i], open); i += 1) {
    let spaces = 0;
    while (spaces < indent && lines[i][spaces] === ' ') spaces += 1;
    code.push(lines[i].slice(spaces));
  }
  const text = code.join('\n');
  // A code block has no place for the words past the language, so they stand before it, as code: no store read takes
  // them for a checklist or anchor line.
  const lead = rest ? block('paragraph', [textNode(rest, [{ type: 'code' }])]) : undefined;
  return { lead, node: block('codeBlock', text ? [textNode(text)] : [], language ? { language } : undefined), next: i + 1 };
}

function tableBlock(lines, at, depth) {
  const header = cellsOf(lines[at]);
  const row = (cells, type) => ({ type: 'tableRow', content: cells.map((cell) => ({ type, content: [block('paragraph', inline(cell))] })) });
  const rows = [row(header, 'tableHeader')];
  let i = at + 2;
  for (; i < lines.length && lines[i].includes('|') && !interrupts(lines[i], undefined, depth); i += 1) {
    let cells = cellsOf(lines[i]);
    // A row with more cells than the header keeps their text in its last cell.
    if (cells.length > header.length) cells = [...cells.slice(0, header.length - 1), cells.slice(header.length - 1).join(' | ')];
    while (cells.length < header.length) cells.push('');
    rows.push(row(cells, 'tableCell'));
  }
  return { node: { type: 'table', content: rows }, next: i };
}

function quoteBlock(lines, at, depth) {
  const inner = [];
  let i = at;
  for (; i < lines.length; i += 1) {
    if (QUOTE.test(lines[i])) inner.push(lines[i].replace(QUOTE, ''));
    else if (inner[inner.length - 1].trim() && !interrupts(lines[i], lines[i + 1], depth)) inner.push(lines[i]);
    else break;
  }
  return { node: { type: 'blockquote', content: toNested(parseBlocks(inner, depth + 1)) }, next: i };
}

function listBlock(lines, at, depth) {
  const ordered = /\d/.test(ITEM.exec(widen(lines[at]))[2]);
  const items = [];
  let order;
  let i = at;
  while (i < lines.length) {
    const line = widen(lines[i]);
    const item = ITEM.exec(line);
    if (!item || /\d/.test(item[2]) !== ordered || RULE.test(line) || isLiteral(line, depth)) break;
    if (ordered && order === undefined) order = parseInt(item[2], 10);
    const indent = item[1].length;
    const after = indent + item[2].length;
    // A tab after the marker starts the content at the next tab stop.
    const column = lines[i].trimStart()[item[2].length] === '\t' ? after + 4 - (after % 4) : after + 1;
    const body = [item[3] || ''];
    let blanks = [];
    for (i += 1; i < lines.length; i += 1) {
      const next = widen(lines[i]);
      if (!next.trim()) {
        blanks.push(dedent(lines[i], column));
      } else if (indentOf(next) >= indent + 2) {
        for (const blank of blanks) body.push(blank);
        blanks = [];
        body.push(dedent(lines[i], Math.min(indentOf(next), column)));
      } else if (!blanks.length && body[body.length - 1].trim() && !ITEM.test(next) && !interrupts(next, lines[i + 1], depth)) {
        body.push(lines[i]);
      } else break;
    }
    items.push({ type: 'listItem', content: toNested(parseBlocks(body, depth + 1)) });
    // Blank lines between two items keep one list.
  }
  const node = { type: ordered ? 'orderedList' : 'bulletList', ...(ordered && order !== 1 ? { attrs: { order } } : {}), content: items };
  return { node, next: i };
}

function paragraphBlock(lines, at, depth) {
  let end = at + 1;
  while (end < lines.length && !interrupts(lines[end], lines[end + 1], depth)) end += 1;
  // The line ends stay, for the tokenizer to read them as spaces or hard breaks.
  const source = lines.slice(at, end).map((line) => line.trimStart());
  return { node: block('paragraph', inline(source.join('\n').trimEnd())), next: end };
}

function parseBlocks(lines, depth) {
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = fenceOpener(line);
    let found;
    if (!line.trim()) {
      i += 1;
      continue;
    } else if (fence) {
      found = fencedBlock(lines, i, fence);
    } else if (isLiteral(line, depth)) {
      const checklist = CHECKLIST.test(line);
      found = { node: literal(checklist ? line.replace(/^\s*-\s+/, '').trimEnd() : line.trim()), next: i + 1 };
    } else if (HEADING.test(line)) {
      const [mark, hashes] = HEADING.exec(line);
      let title = line.slice(mark.length).trim();
      let end = title.length;
      while (title[end - 1] === '#') end -= 1;
      // A closing run of `#` stands apart from the title.
      if (!end || /[ \t]/.test(title[end - 1])) title = title.slice(0, end).trimEnd();
      found = { node: block('heading', inline(title), { level: hashes.length }), next: i + 1 };
    } else if (RULE.test(line)) {
      found = { node: { type: 'rule' }, next: i + 1 };
    } else if (depth < MAX_DEPTH && QUOTE.test(line)) {
      found = quoteBlock(lines, i, depth);
    } else if (depth < MAX_DEPTH && ITEM.test(widen(line))) {
      found = listBlock(lines, i, depth);
    } else if (startsTable(line, lines[i + 1])) {
      found = tableBlock(lines, i, depth);
    } else {
      found = paragraphBlock(lines, i, depth);
    }
    if (found.lead) blocks.push(found.lead);
    blocks.push(found.node);
    i = found.next;
  }
  return blocks;
}

function markdownToAdf(markdown) {
  return { type: 'doc', version: 1, content: parseBlocks(markdown.split(/\r\n|[\n\r\u2028\u2029]/), 0) };
}

module.exports = { markdownToAdf, ANCHOR_LABEL };
