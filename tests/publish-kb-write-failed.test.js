'use strict';

// Suite for plugin/scripts/publish-kb.js: a page whose own upsert, patch, or delete call fails reports
// `left staged` under every hierarchy, and `not linked` / `not unlinked` stay for a failed parent-link
// write (INV-0170). The timeout case's HANG_MS comes from this file's own `hangBound()` call
// (AGENTS.md, ADR 0086). Shared fixtures live in tests/publish-kb-setup.js.

const { test } = require('node:test');
const assert = require('node:assert');
const {
  hangBound,
  makeRepo,
  writeKbDoc,
  stagePage,
  call,
  withState,
  withCapture,
  setKbTimeout,
  hangingVerbDoc,
  failingVerbDoc,
  PATCH_VERBS,
  LINKS_LINE,
  isStaged,
  putHome,
  stageLinked,
  stageDelete,
  readState,
  HOME_WITH_CHILD,
} = require('./publish-kb-setup');

const HANG_MS = hangBound();

test('under links, an add whose page write fails reports left staged with the reason, never not linked', () => {
  withCapture((stateFile) => {
    const repo = makeRepo();
    writeKbDoc(repo, failingVerbDoc(LINKS_LINE, 'create', PATCH_VERBS));
    putHome(stateFile);
    stageLinked(repo, 'child.md', 'Child');

    const res = call(['--scope', 'demo'], repo);
    assert.match(res.out, /left staged: Child — .*create exited 1/, res.out);
    assert.doesNotMatch(res.out, /not linked/);
    assert.ok(isStaged(repo, 'child.md'));
  });
});

test('under links, a delete whose call fails reports left staged, never not unlinked', () => {
  withCapture((stateFile) => {
    const repo = makeRepo();
    writeKbDoc(repo, failingVerbDoc(LINKS_LINE, 'delete', PATCH_VERBS));
    putHome(stateFile, HOME_WITH_CHILD, { Child: { id: 'id-child', body: 'c\n' } });
    stageDelete(repo);

    const res = call(['--scope', 'demo'], repo);
    assert.match(res.out, /left staged: Child — .*delete exited 1/, res.out);
    assert.doesNotMatch(res.out, /not unlinked/);
    assert.ok(isStaged(repo, 'child.md'));
  });
});

test('under links, a page that lands but whose link edit fails still reports not linked with reason and fix', () => {
  withCapture((stateFile) => {
    const repo = makeRepo();
    writeKbDoc(repo, failingVerbDoc(LINKS_LINE, 'update', PATCH_VERBS));
    putHome(stateFile);
    stageLinked(repo, 'child.md', 'Child');

    const res = call(['--scope', 'demo'], repo);
    assert.match(res.out, /not linked: Child — .*update exited 1.* — fix: /, res.out);
    assert.ok('Child' in readState(stateFile), 'the page landed');
  });
});

test('under links, a page write that times out reports left staged and stops the run, the rest untried', () => {
  withState((stateFile) => {
    const repo = makeRepo();
    writeKbDoc(repo, hangingVerbDoc(LINKS_LINE, 'create', PATCH_VERBS));
    putHome(stateFile);
    stageLinked(repo, 'a.md', 'Alpha');
    stageLinked(repo, 'b.md', 'Bravo');
    setKbTimeout(repo, HANG_MS);

    const res = call(['--scope', 'demo'], repo);
    assert.match(res.out, new RegExp(`left staged: Alpha — .*create timed out after ${HANG_MS}ms`), res.out);
    assert.doesNotMatch(res.out, /not linked/);
    assert.match(res.out, /stopped after a timeout: 1 page\(s\) left untried/);
    assert.ok(isStaged(repo, 'a.md') && isStaged(repo, 'b.md'));
  });
});

test('under nested, a failed page write reports left staged as before', () => {
  withCapture(() => {
    const repo = makeRepo();
    writeKbDoc(repo, failingVerbDoc('- **Backend:** Some Wiki.', 'create'));
    stagePage(repo, 'demo', 'child.md', 'title: Child\naction: upsert');

    const res = call(['--scope', 'demo'], repo);
    assert.match(res.out, /left staged: Child — .*create exited 1/, res.out);
  });
});
