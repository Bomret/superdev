'use strict';

// Suite for plugin/scripts/scope.js's `dod-merge` verb: writing `<run-root>/dod.md` from the anchor's text while
// keeping the verdicts a local copy already carries (references/dod-ticks.md, ADR 0206). The shared directory
// and `call` come from tests/scope-setup.js.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { call, tmp } = require('./scope-setup');

const root = path.join(tmp, '.superdev', 'scopes', 'merge-scope');
const dod = path.join(root, 'dod.md');
const merge = (anchor) => call(['dod-merge', '--root', root], anchor);

test('#fresh: no dod.md yet; the anchor\'s text is written as it is.', () => {
  const anchor = '- [ ] works — 01\n- [ ] fast — 02\n';
  const r = merge(anchor);
  assert.ok(r.ok, r.err);
  assert.strictEqual(fs.readFileSync(dod, 'utf8'), anchor);
});

test('#keeps-local: a noted local line keeps its verdict; a noteless local line takes the anchor\'s note; a line only the local copy carries is dropped; a line only the anchor carries is added.', () => {
  fs.writeFileSync(dod, [
    '- [x] works — 01 — met: the test passes',
    '- [ ] fast — 02',
    '- [ ] gone — 03 — met: stale',
    '',
  ].join('\n'));
  const anchor = [
    '## Definition of Done',
    '- [ ] works — 01',
    '- [x] fast — 02 — met: 80 ms after the fix',
    '- [ ] new — 04',
    '',
  ].join('\n');
  const r = merge(anchor);
  assert.ok(r.ok, r.err);
  assert.match(r.out, /dod-merge: kept 1 verdict/, r.out);
  assert.strictEqual(fs.readFileSync(dod, 'utf8'), [
    '## Definition of Done',
    '- [x] works — 01 — met: the test passes',
    '- [x] fast — 02 — met: 80 ms after the fix',
    '- [ ] new — 04',
    '',
  ].join('\n'));
});

test('#local-note-wins: the two copies note one line differently; the local verdict stays.', () => {
  fs.writeFileSync(dod, '- [x] works — 01 — met: the test passes\n');
  const r = merge('- [ ] works — 01 — not met: stopped before the fix\n');
  assert.ok(r.ok, r.err);
  assert.match(r.out, /dod-merge: kept 1 verdict/, r.out);
  assert.strictEqual(fs.readFileSync(dod, 'utf8'), '- [x] works — 01 — met: the test passes\n');
});

test('#anchor-tags: the local verdict moves onto the anchor\'s line, which keeps its own tag and order.', () => {
  fs.writeFileSync(dod, '- [ ] fast — 02 — not met: 3 s\n- [x] works — 01 — met: a\n');
  const r = merge('- [ ] works — #11 — ceiling: old\n- [ ] fast — #12\n- [ ] added — #13\n');
  assert.ok(r.ok, r.err);
  assert.strictEqual(fs.readFileSync(dod, 'utf8'), '- [x] works — #11 — met: a\n- [ ] fast — #12 — not met: 3 s\n- [ ] added — #13\n');
});

test('#empty-note: a local line whose note is empty carries no verdict; the anchor line stays.', () => {
  fs.writeFileSync(dod, '- [x] works — 01 — met: \n- [x] fast — 02 — met:\n');
  const anchor = '- [ ] works — 01 — not met: red\n- [ ] fast — 02\n';
  const r = merge(anchor);
  assert.ok(r.ok, r.err);
  assert.match(r.out, /dod-merge: kept 0 verdicts/, r.out);
  assert.strictEqual(fs.readFileSync(dod, 'utf8'), anchor);
});

test('#ambiguous: two local lines pair with one anchor line; the anchor line stays as it is.', () => {
  fs.writeFileSync(dod, '- [x] works — 01 — met: a\n- [ ] works — 01 — not met: b\n');
  const r = merge('- [ ] works — 01\n');
  assert.ok(r.ok, r.err);
  assert.strictEqual(fs.readFileSync(dod, 'utf8'), '- [ ] works — 01\n');
});

test('#ambiguous-noteless: a noteless local line counts among the lines that pair; every anchor line stays.', () => {
  fs.writeFileSync(dod, '- [x] works — 01 — met: a\n- [ ] works — 02\n');
  const anchor = '- [x] works — 01 — met: a\n- [ ] works — 02 — not met: b\n';
  const r = merge(anchor);
  assert.ok(r.ok, r.err);
  assert.strictEqual(fs.readFileSync(dod, 'utf8'), anchor);
});


test('#own-tag: of two local lines with one criterion, the one with the anchor line\'s tag decides, noted or not.', () => {
  fs.writeFileSync(dod, '- [x] works — 01 — met: a\n- [ ] works — 02\n');
  const r = merge('- [ ] works — 01\n- [ ] works — 02\n');
  assert.ok(r.ok, r.err);
  assert.strictEqual(fs.readFileSync(dod, 'utf8'), '- [x] works — 01 — met: a\n- [ ] works — 02\n');
});

test('#paired-as-compared: an issue URL pairs with its key, emphasis and backticks aside; the anchor\'s text and tag stay.', () => {
  fs.writeFileSync(dod, '- [x] ships `https://acme.atlassian.net/browse/PROJ-1` -- **fast** — PROJ-2 — met: a\n');
  const r = merge('- [ ] ships PROJ-1 — fast — PROJ-2\n');
  assert.ok(r.ok, r.err);
  assert.match(r.out, /dod-merge: kept 1 verdict/, r.out);
  assert.strictEqual(fs.readFileSync(dod, 'utf8'), '- [x] ships PROJ-1 — fast — PROJ-2 — met: a\n');
});

// Lines whose text or tag only the exact comparison tells apart: the existing dod.md's verdicts stay on a resume.
const keeps = (local, anchor, merged, kept) => {
  fs.writeFileSync(dod, local);
  const r = merge(anchor);
  assert.ok(r.ok, r.err);
  assert.match(r.out, new RegExp(`dod-merge: kept ${kept} verdict`), r.out);
  assert.strictEqual(fs.readFileSync(dod, 'utf8'), merged);
};

test('#exact-qualifier: lines differing only in the scope qualifier keep their own verdicts.', () => {
  const anchor = '- [ ] Release risk: none — scope (web)\n- [ ] Release risk: none — scope (api)\n';
  const local = '- [x] Release risk: none — scope (web) — met: a\n- [ ] Release risk: none — scope (api)\n';
  keeps(local, anchor, local, 1);
});

test('#exact-asterisk: lines differing only in an asterisk inside inline code keep their own verdicts.', () => {
  const local = '- [x] lists `a*` — 01 — met: a\n- [x] lists `a` — 01 — met: b\n';
  keeps(local, '- [ ] lists `a*` — 01\n- [ ] lists `a` — 01\n', local, 2);
});

test('#exact-underscore: untagged lines differing only in an underscore keep their own verdicts.', () => {
  const local = '- [x] reads foo_bar — met: a\n- [x] reads foobar — met: b\n';
  keeps(local, '- [ ] reads foo_bar\n- [ ] reads foobar\n', local, 2);
});

test('#exact-twice: one local line against two identical anchor lines gives both its verdict.', () => {
  keeps('- [x] works — 01 — met: a\n', '- [ ] works — 01\n- [ ] works — 01\n', '- [x] works — 01 — met: a\n- [x] works — 01 — met: a\n', 2);
});

test('#handed-over: a criterion the anchor gives an owner the local line lacks takes no verdict from it, unless that owner is merged or is the same slice in another spelling.', () => {
  const row = (id, issue, status = 'todo') => `| ${id} | ${issue} | t | behavior | — | ${status} | — |\n`;
  const several = row('01', '#11', 'merged') + row('02', '#12', 'in-progress') + row('03', '#13');
  for (const [rows, local, anchor, kept] of [
    [several, '#11', '#12', false],
    [several, '#11', '#11, #12', false],
    [several, '#11', '#14', false],
    [several, '01', '#12', false],
    [several, 'scope', '#12', false],
    [several, '', '#12', false],
    [several, '01', '#11', true],
    [several, '02, 03', '#12, #13', true],
    [several, '#12', '#11', true],
    [several, '#12, #13', '#13', true],
    [several, '#12', 'scope', true],
    [row('01', '#11'), '', '#11', true],
    [row('01', '#11'), '', '#12', false],
    // With no ledger, a slice id can be any store reference.
    [null, 'PROJ-1', 'PROJ-2', false],
    [null, '01', '#12', true],
    [null, '', '#12', true],
  ]) {
    const own = path.join(tmp, '.superdev', 'scopes', 'handed-scope');
    fs.rmSync(own, { recursive: true, force: true });
    fs.mkdirSync(own, { recursive: true });
    if (rows) fs.writeFileSync(path.join(own, 'ledger.md'), `# Ledger — handed-scope\n\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n${rows}`);
    const line = (box, tag) => `- [${box}] works${tag && ` — ${tag}`}`;
    fs.writeFileSync(path.join(own, 'dod.md'), `${line('x', local)} — met: a\n`);
    const r = call(['dod-merge', '--root', own], `${line(' ', anchor)}\n`);
    assert.ok(r.ok, r.err);
    assert.strictEqual(fs.readFileSync(path.join(own, 'dod.md'), 'utf8'), kept ? `${line('x', anchor)} — met: a\n` : `${line(' ', anchor)}\n`, `${rows ? rows.split('\n').length - 1 : 'no'} rows: ${local} to ${anchor}`);
  }
});

test('#other-tag: the first pass leaves one line of a repeated text; it takes no verdict from another tag.', () => {
  const local = '- [x] works — 01 — met: a\n- [x] works — 03 — met: c\n';
  keeps(local, '- [ ] works — 01\n- [ ] works — 02\n', '- [x] works — 01 — met: a\n- [ ] works — 02\n', 1);
});
