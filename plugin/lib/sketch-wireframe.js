'use strict';

// sketch-wireframe.js: a mockup's markup checked against the closed wireframe vocabulary, or a refusal naming the
// line (ADR 0324, INV-0248). The elements are `div`, `span`, `p`, `ul`, and `li`; an element takes no attribute but
// `class`, whose names come from the wireframe set; text keeps the entity references `&amp;`, `&lt;`, `&gt;`, and
// `&quot;` and refuses any other `&`. Nesting follows what a browser's parser keeps as written: a `p` holds only
// text and `span`, so a `div`, `p`, or `ul` is refused anywhere inside a `p`; a `ul` holds only `li`, and an `li`
// sits in a `ul`. The markup that passes is inserted into the page as it
// stands.

const { fail } = require('./refusal.js');

const ELEMENTS = new Set(['div', 'span', 'p', 'ul', 'li']);
const CLASSES = new Set(['wf-screen', 'wf-box', 'wf-text', 'wf-button', 'wf-input', 'wf-image', 'wf-list']);
const CHILDREN = { p: new Set(['span']), ul: new Set(['li']) };
const BLOCKS = new Set(['div', 'p', 'ul']);

const TAG = /<(\/?)([A-Za-z][A-Za-z0-9-]*)((?:[\t\n\f\r ]+[^\t\n\f\r \/>="']+(?:[\t\n\f\r ]*=[\t\n\f\r ]*(?:"[^"]*"|'[^']*'))?)*)[\t\n\f\r ]*(\/?)>/y;
const ATTR = /([^\t\n\f\r \/>="']+)(?:[\t\n\f\r ]*=[\t\n\f\r ]*(?:"([^"]*)"|'([^']*)'))?/g;

// Throws a refusal when `text` holds anything outside the vocabulary. The caller stamps the fragment.
function checkWireframe(text) {
  // The line of `off`; offsets arrive in non-decreasing order, so the newlines are counted once across the scan.
  let nlPos = 0;
  let nlLine = 1;
  const lineAt = (off) => {
    for (let nl = text.indexOf('\n', nlPos); nl !== -1 && nl < off; nl = text.indexOf('\n', nlPos)) {
      nlLine++;
      nlPos = nl + 1;
    }
    return nlLine;
  };
  const stack = [];
  const refuse = (msg, off) => fail(msg, { line: lineAt(off) });
  const checkText = (s, base) => {
    const bad = /&(?!(?:amp|lt|gt|quot);)/.exec(s);
    if (bad) refuse(`the entity reference "${/^&[#A-Za-z0-9]*;?/.exec(s.slice(bad.index))[0]}" is not allowed; a wireframe keeps only &amp;, &lt;, &gt;, and &quot;`, base + bad.index);
    const parent = stack[stack.length - 1];
    if (parent && parent.name === 'ul' && s.trim() !== '') refuse('a <ul> holds only <li> elements', base + s.search(/\S/));
  };
  let i = 0;
  while (i < text.length) {
    const lt = text.indexOf('<', i);
    const end = lt === -1 ? text.length : lt;
    checkText(text.slice(i, end), i);
    if (lt === -1) break;
    if (text.startsWith('<!--', lt)) refuse('a comment is no wireframe element', lt);
    TAG.lastIndex = lt;
    const m = TAG.exec(text);
    if (!m) refuse('markup that is no element of the wireframe vocabulary (div, span, p, ul, li)', lt);
    const [whole, slash, rawName, attrs, selfClose] = m;
    const name = rawName.toLowerCase();
    if (!ELEMENTS.has(name)) refuse(`the element <${name}> is not in the wireframe vocabulary (div, span, p, ul, li)`, lt);
    if (slash) {
      if (attrs.trim() !== '' || selfClose) refuse(`the end tag </${name}> carries more than its name`, lt);
      const top = stack.pop();
      if (!top) refuse(`the end tag </${name}> closes nothing`, lt);
      if (top.name !== name) refuse(`the end tag </${name}> closes <${top.name}>, opened on line ${top.line}`, lt);
    } else {
      if (selfClose) refuse(`<${name}/> is not allowed; write <${name}></${name}>`, lt);
      const parent = stack[stack.length - 1];
      const inP = stack.some((e) => e.name === 'p');
      const hint = 'a <p> holds only text and <span>, a <ul> only <li>, and an <li> sits in a <ul>';
      if (name !== 'li' && inP && BLOCKS.has(name)) refuse(`<${name}> is not allowed inside a <p>; ${hint}`, lt);
      if (name === 'li' ? !parent || parent.name !== 'ul' : parent && CHILDREN[parent.name] && !CHILDREN[parent.name].has(name)) {
        refuse(`<${name}> is not allowed inside ${parent ? `<${parent.name}>` : 'the top level'}; ${hint}`, lt);
      }
      for (const a of attrs.matchAll(ATTR)) {
        const attr = a[1].toLowerCase();
        if (attr !== 'class' || a[2] === undefined && a[3] === undefined) {
          refuse(`the attribute "${attr}" is not allowed; an element takes only a class from the wireframe set`, lt);
        }
        for (const c of (a[2] !== undefined ? a[2] : a[3]).split(/[\t\n\f\r ]+/).filter(Boolean)) {
          if (!CLASSES.has(c)) refuse(`the class "${c}" is not in the wireframe set (${[...CLASSES].join(', ')})`, lt);
        }
      }
      stack.push({ name, line: lineAt(lt) });
    }
    i = lt + whole.length;
  }
  if (stack.length > 0) {
    const open = stack[stack.length - 1];
    fail(`<${open.name}> is never closed`, { line: open.line });
  }
}

module.exports = { checkWireframe };
