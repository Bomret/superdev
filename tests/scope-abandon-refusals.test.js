'use strict';

// Suite for `scope.js abandon` (ADR 0288, INV-0211, INV-0009), one topic: the states, base spellings, and unanswered reads
// at which both subverbs refuse or name an item unknown, the run lock included. `tests/scope-abandon-setup.js` builds the
// fixtures.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { fakeGit, calls } = require('./fake-git.js');
const { BRANCH, git, fixture, inv, find, apply, lineFor, detour, abandonCall, unreadableDoc } = require('./scope-abandon-setup');

test('a run lock under an hour old refuses at planned and at implementing, naming the lock and when it goes stale', () => {
  for (const stage of ['planned', 'implementing']) {
    const f = fixture({ stage });
    fs.writeFileSync(path.join(f.root, 'run.lock'), 'plan abc123\n');
    const r = inv(f);
    assert.strictEqual(r.status, 1);
    assert.strictEqual(r.out, '');
    assert.match(r.err, /run\.lock/);
    assert.match(r.err, /plan abc123/);
    assert.match(r.err, /goes stale at \d{4}-\d\d-\d\dT/);
  }
});

test('a run lock over an hour old is listed and does not refuse', () => {
  const f = fixture();
  const lock = path.join(f.root, 'run.lock');
  fs.writeFileSync(lock, 'plan abc123\n');
  const old = new Date(Date.now() - 2 * 3600 * 1000);
  fs.utimesSync(lock, old, old);
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.ok(find(r, 'lock').includes('stale'));
});

test('a run lock that is a directory refuses', () => {
  const f = fixture();
  fs.mkdirSync(path.join(f.root, 'run.lock'));
  const r = inv(f);
  assert.strictEqual(r.status, 1);
  assert.match(r.err, /not a regular file/);
});

test('a run at shipped or closed refuses naming /superdev:wrap-up; documented-unreviewed and submitted are inventoried', () => {
  for (const stage of ['shipped', 'closed']) {
    const r = inv(fixture({ stage }));
    assert.strictEqual(r.status, 1);
    assert.match(r.err, /\/superdev:wrap-up/);
  }
  for (const stage of ['documented-unreviewed', 'submitted']) {
    const r = inv(fixture({ stage }));
    assert.strictEqual(r.status, 0, r.err);
    assert.ok(find(r, 'run-root').includes(`stage=${stage}`));
  }
});

test('an absent ledger, an unreadable ledger, and a stage outside the stage rank each refuse', () => {
  const none = fixture();
  fs.rmSync(path.join(none.root, 'ledger.md'));
  assert.match(inv(none).err, /no ledger/);
  const dir = fixture();
  fs.rmSync(path.join(dir.root, 'ledger.md'));
  fs.mkdirSync(path.join(dir.root, 'ledger.md'));
  const unreadable = inv(dir);
  assert.strictEqual(unreadable.status, 1);
  assert.match(unreadable.err, /cannot be read/);
  const odd = inv(fixture({ ledger: `**Stage:** sideways\n**Branch:** ${BRANCH}\n` }));
  assert.strictEqual(odd.status, 1);
  assert.match(odd.err, /sideways/);
});

test('a run whose ledger was edited outside scope.js is still inventoried', () => {
  const f = fixture();
  const edited = inv(f);
  fs.appendFileSync(path.join(f.root, 'ledger.md'), '\nedited by hand\n');
  fs.writeFileSync(path.join(f.root, 'digest.json'), '{"stale":true}\n');
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.strictEqual(r.items.length, edited.items.length);
});

test('a --root that is a symlink leading outside .superdev/scopes refuses', () => {
  const f = fixture();
  const outside = path.join(f.copy, 'elsewhere');
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, 'ledger.md'), `**Stage:** implementing\n**Branch:** ${BRANCH}\n`);
  const link = path.join(f.repo, '.superdev', 'scopes', 'linked');
  fs.symlinkSync(outside, link);
  const r = inv(f, { root: link });
  assert.strictEqual(r.status, 1);
  assert.match(r.err, /no run root/);
});

test('a **Branch:** line naming base, or not <type>/<scope>, refuses', () => {
  const named = inv(fixture({ ledger: '**Stage:** implementing\n**Branch:** main\n' }));
  assert.strictEqual(named.status, 1);
  assert.match(named.err, /names the base branch/);
  const refMain = inv(fixture({ ledger: '**Stage:** implementing\n**Branch:** refs/heads/main\n' }));
  assert.match(refMain.err, /names the base branch/);
  const odd = inv(fixture({ ledger: '**Stage:** implementing\n**Branch:** feat/other\n' }));
  assert.strictEqual(odd.status, 1);
  assert.match(odd.err, /not <type>\/demo/);
});

test('--prototype naming the base through a remote-qualified --base refuses', () => {
  const f = fixture();
  const r = abandonCall(f, 'inventory', ['--base', 'origin/prototype/y', '--prototype', 'prototype/y', '--remote', 'origin']);
  assert.strictEqual(r.status, 1, r.out);
  assert.match(r.err, /names the base branch/);
});

test('a base named through another configured remote refuses for the scope branch and for --prototype', () => {
  const f = fixture();
  git(['remote', 'add', 'upstream', path.join(f.copy, 'upstream')], f.repo);
  for (const target of [['--root', f.root, '--base', `upstream/${BRANCH}`], ['--prototype', 'prototype/y', '--base', 'upstream/prototype/y']]) {
    const r = abandonCall(f, 'inventory', [...target, '--remote', 'origin']);
    assert.strictEqual(r.status, 1, r.out);
    assert.match(r.err, /names the base branch/);
  }
});

test('a base spelled with another configured remote\'s prefix judges each branch against its remote-tracking ref', () => {
  const f = fixture();
  detour(f);
  git(['remote', 'add', 'upstream', f.origin], f.repo);
  git(['fetch', '-q', 'upstream'], f.repo);
  const run = (base) => abandonCall(f, 'inventory', ['--root', f.root, '--prototype', 'prototype/y', '--remote', 'origin', '--base', base]);
  const r = run('upstream/main');
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(find(r, 'prototype-branch')[3], 'uncontained 1', r.out);
  assert.deepStrictEqual(r.items, run('main').items, r.out);
  // A local branch spelled as the base, holding the scope branch's tip, is no base while the remotes are unread.
  git(['branch', 'upstream/main', BRANCH], f.repo);
  const env = require('./fake-git.js').fakeGit({ match: '^remote$' }).env;
  for (const target of [['--root', f.root, '--prototype', 'prototype/y'], ['--prototype', 'prototype/y']]) {
    const unread = abandonCall(f, 'inventory', [...target, '--remote', 'origin', '--base', 'upstream/main'], { env });
    assert.strictEqual(unread.status, 0, unread.err);
    const judged = unread.items.filter((i) => /-(branch|remote)$/.test(i[0]));
    assert.ok(judged.length >= 1, unread.out);
    for (const item of judged) assert.ok(item.slice(3).some((m) => m.startsWith('unknown remote not read: ')), unread.out);
  }
});

test('#no-verdict-remote: a killed `git remote` read lists every item, the tracking ref at tip - marked unknown, and apply deletes no tracking ref', () => {
  const f = fixture();
  const killed = fakeGit({ match: '^remote$' });
  const plain = inv(f);
  const r = inv(f, { env: killed.env });
  assert.strictEqual(r.status, 0, r.err);
  const tracking = find(r, 'scope-tracking');
  assert.deepStrictEqual(tracking.slice(1, 3), [`refs/remotes/origin/${BRANCH}`, '-'], r.out);
  assert.ok(tracking[3].startsWith('unknown remote not read: '), r.out);
  assert.deepStrictEqual(r.items.map((i) => i[0]), plain.items.map((i) => i[0]), 'every other item is still listed');
  const a = apply(f, r.token, { env: killed.env });
  const line = lineFor(a, `tracking failed refs/remotes/origin/${BRANCH}`);
  assert.ok(line && line.includes('remote not read'), a.out + a.err);
  // `git push --delete` may clear the tracking ref as git's own side effect; apply itself deletes none.
  assert.ok(!calls(killed.log).some((c) => c.startsWith('update-ref -d') && c.includes(`refs/remotes/origin/${BRANCH}`)), 'apply runs no delete of the tracking ref');
  assert.ok(lineFor(a, 'run-root not-reached'), a.out);
  assert.ok(fs.existsSync(f.root), 'the run root stays');
});

test('#no-verdict-base: with `git remote` killed, a base that ends in the branch name refuses in both subverbs, and nothing is deleted', () => {
  const f = fixture();
  git(['remote', 'add', 'upstream', path.join(f.copy, 'upstream')], f.repo);
  git(['branch', 'prototype/y'], f.repo);
  const { env } = fakeGit({ match: '^remote$' });
  for (const target of [['--root', f.root, '--base', `upstream/${BRANCH}`], ['--prototype', 'prototype/y', '--base', 'upstream/prototype/y']]) {
    for (const sub of [['inventory'], ['apply', '--token', '0'.repeat(64)]]) {
      const r = abandonCall(f, sub[0], [...sub.slice(1), ...target, '--remote', 'origin'], { env });
      assert.strictEqual(r.status, 1, r.out);
      assert.match(r.err, /names the base branch/);
    }
  }
  for (const name of [BRANCH, 'prototype/y']) assert.ok(git(['rev-parse', '--verify', `refs/heads/${name}`], f.repo), `${name} stays`);
});

test('#no-verdict-containment: a killed containment read marks the branch item unknown, never uncontained', () => {
  const f = fixture();
  const r = inv(f, { env: fakeGit({ match: '^merge-tree --write-tree --end-of-options refs/heads/main ' }).env });
  assert.strictEqual(r.status, 0, r.err);
  const scope = find(r, 'scope-branch');
  assert.ok(scope.slice(3).some((m) => m.startsWith('unknown merge-tree')), r.out);
  assert.ok(!scope.slice(3).some((m) => m.startsWith('uncontained')), r.out);
});

test('#no-verdict-main-tree: a killed mainWorkTree read refuses with the no-verdict line, never "not inside a git repository"', () => {
  const f = fixture();
  const r = inv(f, { env: fakeGit({ match: '^rev-parse --git-common-dir' }).env });
  assert.notStrictEqual(r.status, 0);
  assert.deepStrictEqual(r.err.trim().split('\n'), ['git rev-parse was ended by signal SIGKILL — no verdict']);
});

test('an unreadable code-management.md with no --remote refuses the inventory and the apply, naming the failure, and removes nothing', () => {
  const f = fixture();
  unreadableDoc(f);
  const r = inv(f, { extra: [] });
  assert.strictEqual(r.status, 1, r.out);
  assert.match(r.err, /abandon: docs\/agents\/code-management\.md cannot be read \(EISDIR\)/);
  assert.strictEqual(r.out, '', 'no item line and no token');
  const a = abandonCall(f, 'apply', ['--root', f.root, '--base', 'main', '--token', 'x']);
  assert.strictEqual(a.status, 1, a.out);
  assert.match(a.err, /cannot be read \(EISDIR\)/);
  assert.ok(fs.existsSync(f.root) && fs.existsSync(f.scopetree), 'the run root and its scopetree stay');
  const d = detour(f);
  const t = abandonCall(f, 'inventory', ['--base', 'main', '--intent-file', '.superdev/brainstorm/x.md', '--prototype', 'prototype/y']);
  assert.strictEqual(t.status, 1, t.out);
  assert.match(t.err, /cannot be read \(EISDIR\)/, 'the detour inventory refuses the same way');
  assert.ok(fs.existsSync(d.intent), 'the intent file stays');
});

test('an unread remote given as a URL with a login names no login in the inventory', () => {
  const f = fixture();
  const bin = path.join(f.copy, 'gitbin');
  fs.mkdirSync(bin);
  const real = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(bin, 'git'), '#!/bin/sh\ncase "$*" in remote) kill -9 $$;; esac\nexec "' + real + '" "$@"\n', { mode: 0o755 });
  const r = inv(f, { extra: ['--remote', 'https://bot:s3cret@example.invalid/r.git'], env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH } });
  assert.strictEqual(r.status, 0, r.err);
  assert.strictEqual(find(r, 'scope-remote')[1], '<remote> refs/heads/feat/demo');
  assert.doesNotMatch(r.out, /s3cret/);
});
