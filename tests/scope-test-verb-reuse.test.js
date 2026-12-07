'use strict';

const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `test` verb, the tree hash a run line records and the reuse of a pass at a tree it already
// passed (ADR 0315, INV-0235, INV-0009).

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { testVerbFixture } = require('./scope-setup');

after(() => {
  end();
});

const { D, S, verif, sh, verb, lines, reset, end } = testVerbFixture();

const FILE = 'services/x/tests/a.bats';
const counter = path.join(D, 'count');
// A command that counts its own executions outside the tree, so a count never dirties it.
const COUNT = `echo x >> ${counter}`;
const ran = () => (fs.existsSync(counter) ? fs.readFileSync(counter, 'utf8').split('\n').filter(Boolean).length : 0);
const runPath = (cmd = COUNT, file = FILE) => verb(['path', file, '--', cmd]);
const fresh = () => {
  reset();
  fs.rmSync(counter, { force: true });
  verif('true', 'true');
};
const last = () => lines().at(-1).split(' ');

test('A second identical path run at an unchanged dirty tree runs nothing, prints the matched run, writes one reused pass line, and exits 0', () => {
  fresh();
  fs.writeFileSync(path.join(S, 'dirty.txt'), 'a');
  assert.equal(runPath().status, 0);
  const first = lines();
  assert.equal(first.length, 1);
  assert.match(first[0], / run path pass [0-9a-f]{40} dirty \S+ \S+ \. [0-9a-f]{40}$/, 'the run line ends in the tree hash');
  const r = runPath();
  assert.equal(r.status, 0);
  assert.equal(ran(), 1, 'the command ran once');
  assert.match(r.stdout, /^test: passed at [0-9a-f]{40} by \d{4}-\d\d-\d\dT[\d:.]+Z$/m);
  const all = lines();
  assert.equal(all.length, 2, 'one reused line');
  assert.match(all[1], / run path pass [0-9a-f]{40} dirty \S+ \S+ \. [0-9a-f]{40} reused=\d{4}-/);
});

test('A dirty-tree pass committed unchanged is reused, and the reuse line records the new commit and clean', () => {
  fresh();
  fs.writeFileSync(path.join(S, 'dirty.txt'), 'a');
  runPath();
  sh(S, ['add', '-A']);
  sh(S, ['commit', '-q', '-m', 'take the dirty file']);
  const head = sh(S, ['rev-parse', 'HEAD']);
  assert.equal(runPath().status, 0);
  assert.equal(ran(), 1);
  assert.match(lines().at(-1), new RegExp(` run path pass ${head} clean .* reused=`));
});

test('Editing a tracked file, adding an untracked file, or editing a Markdown file makes the next run execute', () => {
  fresh();
  runPath();
  assert.equal(ran(), 1);
  fs.writeFileSync(path.join(S, FILE), 'edited');
  runPath();
  assert.equal(ran(), 2, 'a tracked edit');
  fs.writeFileSync(path.join(S, 'new.txt'), 'x');
  runPath();
  assert.equal(ran(), 3, 'an untracked file');
  runPath();
  assert.equal(ran(), 3, 'control: nothing changed');
  fs.writeFileSync(path.join(S, 'notes.md'), 'x');
  runPath();
  assert.equal(ran(), 4, 'a Markdown file');
  fs.writeFileSync(path.join(S, 'notes.md'), 'y');
  runPath();
  assert.equal(ran(), 5, 'a Markdown edit');
});
