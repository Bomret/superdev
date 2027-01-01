'use strict';

// Suite for plugin/scripts/scope.js's owed doc pass (ADR 0370, INV-0050): `docs owe`, `docs owed`, and `docs settle` on the
// ledger's `**Docs owed:**` line, its independence from the `**Docs:**` record, its refusals, its `status` note, and its round trip through
// `publish` and `adopt`. The shared directory, `call`, `cli`, and the init payload come from tests/scope-setup.js.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { tmp, call, cli, sliceJson, writeDod, scopeRoot, dated } = require('./scope-setup');

// A fresh run at `implementing` under its own slug, returning the `--root` arguments.
const freshRun = (slug) => {
  writeDod(scopeRoot(slug));
  const r = call(['init', `feat/${slug}`, 'implementing'], sliceJson);
  assert.ok(r.ok, 'init should pass: ' + (r.err || ''));
  return ['--root', scopeRoot(slug)];
};
const ledgerText = (R) => fs.readFileSync(path.join(R[1], 'ledger.md'), 'utf8');

test('docs owed prints none on a fresh run, and each reason docs owe stored from stdin, one per line, a repeated one once.', () => {
  const R = freshRun('owed-add');
  assert.strictEqual(call(['docs', 'owed', ...R]).out, 'none');
  // Through the CLI: `docs owe` takes its reason from stdin.
  const first = cli(['docs', 'owe', ...R], 'README.md: the `$(x)` "usage" line\n');
  assert.ok(first.ok, first.err);
  assert.ok(call(['docs', 'owe', ...R], 'scripts/AGENTS.md: the verb list\n').ok);
  assert.ok(call(['docs', 'owe', ...R], 'README.md: the `$(x)` "usage" line\n').ok, 'a repeated reason succeeds');
  assert.strictEqual(call(['docs', 'owed', ...R]).out, `${dated('README.md: the `$(x)` "usage" line')}\n${dated('scripts/AGENTS.md: the verb list')}`);
});

test('docs owe refuses an empty reason and one holding a newline, and writes nothing.', () => {
  const R = freshRun('owed-empty');
  const before = ledgerText(R);
  for (const text of ['', '\n', '  \n', 'one\ntwo\n']) {
    const r = call(['docs', 'owe', ...R], text);
    assert.ok(!r.ok && /docs owe/.test(r.err), `${JSON.stringify(text)} refused: ${r.err}`);
  }
  assert.strictEqual(ledgerText(R), before);
});

test('docs settle removes every reason and succeeds with none; docs set and docs clear leave the reasons standing.', () => {
  const R = freshRun('owed-settle');
  const before = ledgerText(R);
  assert.ok(call(['docs', 'settle', ...R]).ok, 'settle with no reason');
  assert.strictEqual(ledgerText(R), before, 'and writes nothing');
  for (const t of ['a.md', 'b.md']) assert.ok(call(['docs', 'owe', ...R], t).ok);
  assert.ok(call(['docs', 'set', 'inline@abc', ...R]).ok);
  assert.ok(call(['docs', 'clear', ...R]).ok);
  assert.strictEqual(call(['get', 'docs', ...R]).out, 'absent');
  assert.strictEqual(call(['docs', 'owed', ...R]).out, `${dated('a.md')}\n${dated('b.md')}`);
  assert.ok(call(['docs', 'set', 'inline@abc', ...R]).ok);
  assert.ok(call(['docs', 'settle', ...R]).ok);
  assert.strictEqual(call(['docs', 'owed', ...R]).out, 'none');
  assert.strictEqual(call(['get', 'docs', ...R]).out, 'inline@abc', 'settle leaves the Docs record');
});

test('status lists the owed reasons of a run as one docs owed note, at shipped too, and none once they are settled.', () => {
  const R = freshRun('owed-status');
  const note = () => call(['status']).out.split('\n').filter((l) => l.startsWith('| owed-status | docs owed |'));
  assert.deepStrictEqual(note(), [], 'no reason, no note');
  for (const t of ['a.md: the verb list', 'b.md']) assert.ok(call(['docs', 'owe', ...R], t).ok);
  const row = `| owed-status | docs owed | ${dated('a.md: the verb list')}, ${dated('b.md')} |`;
  assert.deepStrictEqual(note(), [row]);
  assert.ok(call(['stage', 'set', 'shipped', ...R]).ok);
  assert.deepStrictEqual(note(), [row], 'a shipped run keeps the note');
  assert.ok(call(['docs', 'settle', ...R]).ok);
  assert.deepStrictEqual(note(), []);
});

test('docs owe, owed, and settle refuse an argument they do not know, and docs owed refuses a run with no ledger.', () => {
  const R = freshRun('owed-args');
  const before = ledgerText(R);
  for (const sub of ['owe', 'owed', 'settle']) {
    const r = call(['docs', sub, 'README.md', ...R], 'README.md');
    assert.ok(!r.ok && r.err.includes(`docs ${sub}: unrecognized argument "README.md"`), `${sub}: ${r.err}`);
  }
  assert.strictEqual(ledgerText(R), before);
  const gone = call(['docs', 'owed', '--root', path.join(tmp, 'no-such-run')]);
  assert.ok(!gone.ok && gone.out === '', 'an unreadable ledger is refused, never none: ' + gone.err);
  const unknown = call(['docs', 'owing', ...R]);
  assert.ok(!unknown.ok && /owe\|owed\|settle/.test(unknown.err), unknown.err);
});

test('publish and adopt carry the owed reasons to another checkout; a payload with two **Docs owed:** lines is refused.', () => {
  const R = freshRun('owed-adopt');
  for (const t of ['a.md', 'b.md']) assert.ok(call(['docs', 'owe', ...R], t).ok);
  const published = 'Anchor text above.\n\n' + call(['publish', ...R]).out + '\n';
  const other = path.join(tmp, 'other-checkout', 'owed-adopt');
  writeDod(other);
  const a = call(['adopt', '--root', other], published);
  assert.ok(a.ok, 'adopt passes: ' + a.err);
  assert.strictEqual(call(['docs', 'owed', '--root', other]).out, `${dated('a.md')}\n${dated('b.md')}`);
  const twin = path.join(tmp, 'twin-checkout', 'owed-adopt');
  writeDod(twin);
  const d = call(['adopt', '--root', twin], published.replace('**Docs owed:**', '**Docs owed:**\n- smuggled\n**Docs owed:**'));
  assert.ok(!d.ok && /more than one \*\*Docs owed:\*\* line/.test(d.err), 'a doubled line is refused: ' + d.err);
});

test('docs --help names owe, owed, and settle.', () => {
  const r = cli(['docs', '--help']);
  for (const sub of ['owe', 'owed', 'settle']) assert.match(r.out, new RegExp(`^ {2}docs ${sub} `, 'm'));
});
