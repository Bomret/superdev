'use strict';

// Suite for `scope.js abandon` (ADR 0288, INV-0211, INV-0009), one topic: how the teardown deletes slice branches and the
// integration branch in each place. `tests/scope-abandon-setup.js` builds the fixtures.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { writeOperatorConfig } = require('./scope-setup');
const { boundFromSamples } = require('./spawn-verdict');
const { SCOPE, BRANCH, git, fixture, inv, find, apply, refExists, lineFor, abandonCall, shimEnv, INTEGRATION, PLACES, handedOver, advanceElsewhere } = require('./scope-abandon-setup');

const originBranches = (f) => git(['for-each-ref', '--format=%(refname:short)', 'refs/heads/'], f.origin).split('\n').sort();

test('apply deletes every slice and integration branch of the scope locally, as a tracking ref, and on the remote, a tip this machine lacks included', () => {
  const f = handedOver();
  const elsewhere = advanceElsewhere(f, `slice/${SCOPE}/02`);
  const r = apply(f, inv(f).token);
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.ok(r.lines.includes(`remote deleted origin slice/${SCOPE}/02 was ${elsewhere}`), r.out);
  assert.deepStrictEqual(originBranches(f), ['main', `slice/${SCOPE}-two/01`]);
  for (const name of [`slice/${SCOPE}/01`, `slice/${SCOPE}/02`, INTEGRATION]) for (const ref of PLACES(name)) assert.ok(!refExists(f.repo, ref), ref);
  assert.ok(!fs.existsSync(f.root));
});

test('a remote slice or integration branch that moved during the apply is kept and named with its tracking ref and the run root', () => {
  for (const name of [`slice/${SCOPE}/02`, INTEGRATION]) {
    const f = handedOver();
    const { token } = inv(f);
    const moved = advanceElsewhere(f, name, { push: false });
    const r = apply(f, token, { hook: `git -C '${path.join(f.copy, 'other')}' push -q origin HEAD:refs/heads/${name}` });
    assert.strictEqual(r.status, 4, r.out);
    const line = lineFor(r, `remote kept-moved origin ${name}`);
    assert.ok(line && line.includes(moved) && line.includes('run by hand'), r.out);
    assert.ok(lineFor(r, `tracking not-reached refs/remotes/origin/${name}`), r.out);
    assert.deepStrictEqual(originBranches(f), ['main', name, `slice/${SCOPE}-two/01`].sort());
    assert.ok(refExists(f.repo, `refs/remotes/origin/${name}`));
    assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
  }
});

test('a remote that stops answering during the apply spends one shared bound, and every tracking ref and the run root stay', () => {
  const f = handedOver();
  const { token } = inv(f);
  const before = originBranches(f);
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: boundFromSamples(() => git(['ls-remote', 'origin'], f.repo)) } });
  const r = apply(f, token, { env: shimEnv(f, 'if [ "$1" = push ]; then exec sleep 900; fi') });
  assert.strictEqual(r.status, 4, r.out + r.err);
  const remotes = [`slice/${SCOPE}/01`, `slice/${SCOPE}/02`, INTEGRATION, BRANCH];
  assert.deepStrictEqual(r.lines.filter((l) => l.startsWith('remote ')).map((l) => l.split(/[ :]/).slice(1, 4).join(' ')),
    remotes.map((name, i) => `${i ? 'not-attempted' : 'timed-out'} origin ${name}`), r.out);
  for (const name of remotes) assert.ok(refExists(f.repo, `refs/remotes/origin/${name}`), name);
  assert.deepStrictEqual(originBranches(f), before);
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('a failed remote listing is named for every branch of the run and deletes no remote branch', () => {
  const f = handedOver();
  const env = shimEnv(f, 'if [ "$1" = ls-remote ]; then echo "fatal: boom" >&2; exit 128; fi');
  const before = originBranches(f);
  const r = inv(f, { env });
  assert.strictEqual(r.status, 0, r.err);
  for (const [kind, ref] of [['slice-remote', `slice/${SCOPE}/`], ['integration-remote', INTEGRATION], ['scope-remote', BRANCH]]) {
    assert.deepStrictEqual(find(r, kind).slice(1), [`origin refs/heads/${ref}`, '-', 'unknown ls-remote failed: fatal: boom'], r.out);
  }
  const a = apply(f, r.token, { env });
  assert.strictEqual(a.status, 4, a.out);
  for (const name of [`slice/${SCOPE}/`, INTEGRATION, BRANCH]) assert.ok(lineFor(a, `remote failed origin ${name}: the inventory could not read`), a.out);
  assert.deepStrictEqual(originBranches(f), before);
  assert.ok(refExists(f.repo, `refs/remotes/origin/slice/${SCOPE}/02`), 'the tracking ref stays beside its remote branch');
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('with no remote configured the local integration branch goes with the slice branches and the exit is 0', () => {
  const f = handedOver();
  git(['remote', 'remove', 'origin'], f.repo);
  fs.rmSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'));
  const r = apply(f, inv(f, { extra: [] }).token, { extra: [] });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.deepStrictEqual(git(['for-each-ref', '--format=%(refname)'], f.repo).split('\n'), ['refs/heads/main']);
  assert.ok(!fs.existsSync(f.root));
});

test('an integration branch that is the base is deleted in no place', () => {
  const f = handedOver();
  const args = ['--root', f.root, '--base', INTEGRATION, '--remote', 'origin'];
  const a = abandonCall(f, 'apply', [...args, '--token', abandonCall(f, 'inventory', args).token]);
  assert.strictEqual(a.status, 4, a.out + a.err);
  assert.ok(lineFor(a, `remote failed origin ${INTEGRATION} names the base branch`), a.out);
  assert.ok(originBranches(f).includes(INTEGRATION));
  for (const ref of PLACES(INTEGRATION)) assert.ok(refExists(f.repo, ref), ref);
});

test('no code-management.md and no --remote keeps the no-remote inventory: no remote branch', () => {
  const f = fixture();
  fs.rmSync(path.join(f.repo, 'docs'), { recursive: true });
  const r = inv(f, { extra: [] });
  assert.strictEqual(r.status, 0, r.err);
  assert.strictEqual(find(r, 'scope-remote'), undefined);
});

test('a tag spelled like base does not stand for the base branch, so the scope branch keeps its uncontained mark', () => {
  const f = fixture();
  git(['tag', 'main', BRANCH], f.repo);
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(find(r, 'scope-branch').slice(3), ['uncontained 1']);
});

test('a hand command quotes a branch name that holds shell syntax', () => {
  const f = fixture();
  const name = `slice/${SCOPE}/a;b`;
  git(['branch', name, 'main'], f.repo);
  git(['checkout', '-q', name], f.repo);
  const r = apply(f, inv(f).token);
  assert.ok(r.out.includes(`git branch -D '${name}'`), r.out);
});
