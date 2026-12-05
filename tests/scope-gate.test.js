'use strict';

// Suite for plugin/scripts/scope.js's `gate` verb (ADR 0305, INV-0222): which of a slice body's marked gates carry a matching
// Gate-cleared line, the refusals for a malformed Gate or Gate-cleared line, and the cycle check over blocker edges.

const { test } = require('node:test');
const assert = require('node:assert');
const { call } = require('./scope-setup');

const check = (body, ...blockers) => call(['gate', 'check', ...blockers.flatMap((b) => ['--blocker', b])], body);
const cycle = (edges) => call(['gate', 'cycle'], edges);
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

test('A release gate line with no target is refused.', () => {
  refused(check('**Gate:** release #5\n', '#5=API'), /names the producer target/);
});

test('A Gate line naming a key no --blocker passes, and an unknown gate kind, are refused.', () => {
  refused(check('**Gate:** base #9\n', '#5=API'), /#9.*"\*\*Gate:\*\* base #9"/);
  refused(check('**Gate:** weekly #5\n', '#5=API'), /unknown gate kind/);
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
