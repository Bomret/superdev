'use strict';

// Suite for plugin/scripts/scope.js's `gate` verb (ADR 0305, INV-0222): which of a slice body's marked gates carry a matching
// Gate-cleared line, the refusals for a malformed Gate or Gate-cleared line, and the cycle check over blocker edges.

const { test } = require('node:test');
const assert = require('node:assert');
const { call, cli } = require('./scope-setup');

const checkArgs = (blockers) => ['gate', 'check', ...blockers.flatMap((b) => ['--blocker', b])];
const check = (body, ...blockers) => call(checkArgs(blockers), body);
const cycle = (edges) => call(['gate', 'cycle'], edges);
// A refusal is filtered where the CLI prints it, so the printed-text cases run the CLI itself.
const printedCheck = (body, ...blockers) => cli(checkArgs(blockers), body);
const printedCycle = (edges) => cli(['gate', 'cycle'], edges);
const refused = (r, word) => {
  assert.strictEqual(r.ok, false);
  assert.match(r.err, word);
};

test('A slice with two gates and one matching cleared line prints unsatisfied.', () => {
  const body = '**Gate:** base #5\n**Gate:** release #6 Prod API\n**Gate cleared:** base API\n';
  assert.strictEqual(check(body, '#5=API', '#6=Web').out, 'cleared base #5\nopen release #6\nunsatisfied');
});

test('A slice whose every gate has a matching cleared line prints satisfied.', () => {
  const body = '**Gate:** base #5\n**Gate:** release #6 Prod API\n**Gate cleared:** base API\n**Gate cleared:** release Web 1.2.3\n';
  assert.strictEqual(check(body, '#5=API', '#6=Web').out, 'cleared base #5\ncleared release #6\nsatisfied');
});

test('A cleared line for another producer component or another kind clears nothing.', () => {
  assert.match(check('**Gate:** base #5\n**Gate cleared:** base Web\n', '#5=API').out, /^open base #5\nunsatisfied$/);
  assert.match(check('**Gate:** base #5\n**Gate cleared:** release API 1.0.0\n', '#5=API').out, /^open base #5\nunsatisfied$/);
});

test('A release cleared line with no version, and one with a shell fragment, are refused.', () => {
  refused(check('**Gate:** release #5 Prod\n**Gate cleared:** release\n', '#5=API'), /Gate cleared:\*\* release"/);
  refused(check('**Gate:** release #5 Prod\n**Gate cleared:** release API 1.2.3; rm -rf /\n', '#5=API'), /rm -rf/);
});

test('A base cleared line with a version, and a cleared line of unknown kind, are refused.', () => {
  refused(check('**Gate cleared:** base API 1.0.0\n', '#5=API'), /base API 1\.0\.0/);
  refused(check('**Gate cleared:** deploy API\n'), /deploy API/);
});

test('A release cleared line naming a component and no version is refused, whatever the component holds.', () => {
  refused(check('**Gate:** release #5 Prod\n**Gate cleared:** release API\n', '#5=API'), /Gate cleared:\*\* release API" is no Gate-cleared line/);
  refused(check('**Gate:** release #5 Prod\n**Gate cleared:** release Billing v2\n', '#5=Billing v2'), /release Billing v2" is no Gate-cleared line/);
});

test('A base cleared line whose component ends in a version-like word clears its gate.', () => {
  assert.strictEqual(check('**Gate:** base #5\n**Gate cleared:** base Billing v2\n', '#5=Billing v2').out, 'cleared base #5\nsatisfied');
  assert.strictEqual(check('**Gate:** base #5\n**Gate cleared:** base Service 2\n', '#5=Service 2').out, 'cleared base #5\nsatisfied');
  refused(check('**Gate:** base #5\n**Gate cleared:** base Billing v2 1.0.0\n', '#5=Billing v2'), /carries no version/);
});

test('A Gate line with a tab or double space, or a marker off the line start, is refused by name.', () => {
  refused(check('**Gate:** base\t#5\n', '#5=API'), /malformed Gate line/);
  refused(check('**Gate:** base  #5\n', '#5=API'), /malformed Gate line/);
  refused(check('- **Gate:** base #5\n', '#5=API'), /- \*\*Gate:\*\* base #5/);
  refused(check('**Gate:**base #5\n', '#5=API'), /does not start with/);
  refused(check('  **Gate cleared:** base API\n', '#5=API'), /does not start with/);
  refused(check('> **Gate:** base #5\n', '#5=API'), /does not start with/);
  refused(check('>> **Gate cleared:** base API\n', '#5=API'), /does not start with/);
  refused(check('### **Gate:** base #5\n', '#5=API'), /does not start with/);
  refused(check('- > **Gate:** base #5\n', '#5=API'), /does not start with/);
});

test('A Gate marker mentioned mid-line, inside backticks for example, is left unread.', () => {
  const body = 'A gate line starts with `**Gate:** base <key>` and is cleared by `**Gate cleared:** base <component>`.\n**Gate:** base #5\n';
  assert.strictEqual(check(body, '#5=API').out, 'open base #5\nunsatisfied');
});

test('A Gate or Gate-cleared line inside a fenced code block is a quoted example and left unread.', () => {
  const body = '```\n**Gate:** base #9\n**Gate cleared:** base API\n- **Gate:** base #5\n```\n**Gate:** base #5\n';
  assert.strictEqual(check(body, '#5=API').out, 'open base #5\nunsatisfied');
});

test('A slice body with no Gate line prints satisfied.', () => {
  assert.strictEqual(check('## Spec\n\nplain\n').out, 'satisfied');
});

test('Empty input is refused, so a failed read piped through adf to-md never reads as satisfied.', () => {
  for (const body of ['', '\n', '  \n\t\n']) refused(check(body, 'PROJ-12=API'), /the slice body on stdin is empty/);
  const printed = call(['adf', 'to-md'], 'null');
  assert.strictEqual(printed.ok, false);
  refused(check(printed.out, 'PROJ-12=API'), /the slice body on stdin is empty/);
});

test('A release gate line with no target is refused.', () => {
  refused(check('**Gate:** release #5\n', '#5=API'), /names the producer target/);
});

test('A Gate line naming a key no --blocker passes, and an unknown gate kind, are refused.', () => {
  refused(check('**Gate:** base #9\n', '#5=API'), /#9.*"\*\*Gate:\*\* base #9"/);
  refused(check('**Gate:** weekly #5\n', '#5=API'), /unknown gate kind/);
});

const ESC = '\u001b[31m';
const clean = (r, message) => {
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.err, message);
};

test('A malformed Gate line is refused with no control character.', () => {
  clean(printedCheck(`**Gate:** base  ${ESC}#5\n`, '#5=API'), 'gate: "**Gate:** base  #5" is a malformed Gate line (<kind> <key>[ <target>], single spaces)');
  clean(printedCheck(`**Gate:** ${ESC}weekly #5\n`, '#5=API'), 'gate: unknown gate kind in "**Gate:** weekly #5" (base or release)');
  clean(printedCheck('**Gate:** base\u000b\n', '#5=API'), 'gate: no producer slice key in "**Gate:** base"');
  clean(printedCheck(`**Gate:** release ${ESC}#5\n`, '#5=API'), 'gate: a release gate names the producer target after the key: "**Gate:** release #5"');
  clean(printedCheck(`**Gate:** base ${ESC}#5 Prod\n`, '#5=API'), 'gate: a base gate takes no target: "**Gate:** base #5 Prod"');
});

test('A Gate-cleared refusal and a marker in another form print the line with no control character.', () => {
  clean(printedCheck(`**Gate cleared:** ${ESC}deploy API\n`), 'gate: "**Gate cleared:** deploy API" is no Gate-cleared line (unknown kind)');
  clean(
    printedCheck(`- **Gate:** base ${ESC}#5\n`, '#5=API'),
    'gate: "- **Gate:** base #5" holds a Gate marker but does not start with "**Gate:** " or "**Gate cleared:** "',
  );
});

test('A --blocker refusal and an unnamed Gate key print no control character.', () => {
  clean(printedCheck(`**Gate:** base ${ESC}#9\n`, '#5=API'), 'gate check: the Gate line for #9 names no cross-repository blocker: "**Gate:** base #9"');
  clean(printedCheck('x\n', `${ESC}#5`), 'gate check: --blocker "#5" is not <key>=<component>');
  clean(printedCheck('x\n', `${ESC}#5=API`, `${ESC}#5=API`), 'gate check: --blocker #5 given twice');
});

test('A malformed edge line is refused with no control character.', () => {
  clean(printedCycle(`${ESC}A\n`), 'gate cycle: "A" is not "<from> <to>"');
});

test('An open or cleared line shows a control character in its key as an escape, and matches the key as written.', () => {
  const body = `**Gate:** base ${ESC}#5\n**Gate:** base ${ESC}#6\n**Gate cleared:** base API\n`;
  assert.strictEqual(check(body, `${ESC}#5=API`, `${ESC}#6=Web`).out, 'cleared base \\u{1b}[31m#5\nopen base \\u{1b}[31m#6\nunsatisfied');
});

test('A cycle line shows a control character in its keys as an escape.', () => {
  assert.strictEqual(cycle(`${ESC}A B\nB ${ESC}A\n`).out, 'cycle \\u{1b}[31mA B');
});

test('A key with an emoji and its variation selector prints as written on an output line.', () => {
  const key = '#5\u2764\ufe0f';
  assert.strictEqual(check(`**Gate:** base ${key}\n`, `${key}=API`).out, `open base ${key}\nunsatisfied`);
  assert.strictEqual(cycle(`${key} B\nB ${key}\n`).out, `cycle ${key} B`);
});

test('Edges A1 B1, B1 B2, B2 A1 print the cycle from its smallest key; a diamond prints none.', () => {
  assert.strictEqual(cycle('A1 B1\nB1 B2\nB2 A1\n').out, 'cycle A1 B1 B2');
  assert.strictEqual(cycle('A B\nA C\nB D\nC D\n').out, 'none');
});

// A gate waits on the producer's whole repository, so the skills feed each gated edge as one edge to every slice of the
// producer's repository, beside the same-repository depends-on edges. Gates A1 release B1 and B2 release A2 have no cycle
// over the slices alone, and their repository-expanded form with B1 depends-on B2 and A2 depends-on A1 does.
test('The repository-expanded edges of two crossed gates print the cycle; the gate edges alone print none.', () => {
  assert.strictEqual(cycle('A1 B1\nB2 A2\n').out, 'none');
  assert.strictEqual(cycle('A1 B1\nA1 B2\nB2 A1\nB2 A2\nB1 B2\nA2 A1\n').out, 'cycle A1 B1 B2');
  assert.strictEqual(cycle('A1 B1\nB2 A2\nB1 B2\nA2 A1\n').out, 'cycle A1 B1 B2 A2');
});

test('A cycle reached through a tail starts at its own smallest key.', () => {
  assert.strictEqual(cycle('A B\nB D\nD C\nC B\n').out, 'cycle B D C');
});

// A slice description of a Jira store, read as `plan-contract.md`'s **Read a slice's gates** states: `adf to-md`, then
// the check.
const text = (value, ...marks) => (marks.length ? { type: 'text', text: value, marks } : { type: 'text', text: value });
const strong = { type: 'strong' };
const link = { type: 'link', attrs: { href: 'https://x.atlassian.net/browse/PROJ-12' } };
const card = { type: 'inlineCard', attrs: { url: 'https://x.atlassian.net/browse/PROJ-12' } };
const br = { type: 'hardBreak' };
const p = (...content) => ({ type: 'paragraph', content: content.map((c) => (typeof c === 'string' ? text(c) : c)) });
const node = (type, ...content) => ({ type, content });
const checkAdf = (...content) => {
  const printed = call(['adf', 'to-md'], JSON.stringify({ type: 'doc', version: 1, content }));
  assert.ok(printed.ok, printed.err);
  return check(printed.out, 'PROJ-12=API');
};

test('A Gate or Gate-cleared line that adf to-md does not print as written never reads as satisfied.', () => {
  const forms = (label, rest) => [
    p(`**${label}:** ${rest} `, card),
    p(`**${label}:** ${rest} `, text('PROJ-12', link)),
    p(text(`${label}:`, strong), ` ${rest} PROJ-12`),
    p(text(label, strong), `: ${rest} PROJ-12`),
    p(text(`${label}: ${rest} PROJ-12`, strong)),
    p(text(`${label}:`, strong, { type: 'em' }), ` ${rest} PROJ-12`),
    p(text(`${label}:`, strong, { type: 'strike' }), ` ${rest} PROJ-12`),
    p(text(`${label}:`, strong, link), ` ${rest} PROJ-12`),
    p(text(`**${label}:** ${rest} `, strong), card),
    p('lead', br, `**${label}:** ${rest} PROJ-12`),
    p(`lead\n**${label}:** ${rest} PROJ-12`),
    p(`- **${label}:** ${rest} PROJ-12`),
    p(`> **${label}:** ${rest} PROJ-12`),
    p(`# **${label}:** ${rest} PROJ-12`),
    p(`1. **${label}:** ${rest} PROJ-12`),
    node('taskList', { type: 'taskItem', attrs: { state: 'TODO' }, content: [text(`**${label}:** ${rest} PROJ-12`)] }),
    node('table', node('tableRow', node('tableCell', p('note')), node('tableCell', p(`**${label}:** ${rest} `, card)))),
  ];
  const gates = [...forms('Gate', 'base'), ...forms('Gate', 'release').map((form) => structuredClone(form))];
  for (const content of gates) refused(checkAdf(content), /holds a Gate marker/);
  for (const content of forms('Gate cleared', 'base')) refused(checkAdf(p('**Gate:** base PROJ-12'), content), /holds a Gate marker/);
});

test('A Gate line that adf to-md prints as written is open, and cleared with its Gate-cleared line.', () => {
  const gate = p('**Gate:** base PROJ-12');
  assert.strictEqual(checkAdf(gate).out, 'open base PROJ-12\nunsatisfied');
  assert.strictEqual(checkAdf(gate, p('**Gate cleared:** base API')).out, 'cleared base PROJ-12\nsatisfied');
  assert.strictEqual(checkAdf(p('A gate line is ', text('**Gate:** base <key>', { type: 'code' }), '.'), p('see ', text('Gate:', strong))).out, 'satisfied');
});
