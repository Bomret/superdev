'use strict';

// Suite for plugin/scripts/scope.js's `interfaces` verb (ADR 0353): `<run-root>/interfaces.md` rebuilt from the slice
// merges the scope branch and a local `integration/<scope>` hold over a range. Each case runs the real CLI in a child
// process from a copy of one fixture repository.

const { test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { copyFixture, templateOnce } = require('./fixture-git');
const { scopePath, sliceJson } = require('./scope-setup');
const { spawnDecided } = require('./spawn-verdict');

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();

// main: one commit. feat/demo: cut from it and checked out. A run root `demo` at `implementing`.
const template = templateOnce((dir) => {
  git(dir, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'a.txt'), '1\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'c1');
  git(dir, 'switch', '-q', '-c', 'feat/demo');
  const root = path.join(dir, '.superdev', 'scopes', 'demo');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), '## Definition of Done\n\n- [ ] The first thing holds — #1\n');
  const r = spawnSync(process.execPath, [scopePath, 'init', 'feat/demo', 'implementing'], { cwd: dir, input: sliceJson, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, 'fixture init: ' + r.stderr);
}, 'scope-interfaces-');

const realGit = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['git'], { encoding: 'utf8' }).split(/\r?\n/)[0].trim();

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

// The message of a slice merge: the slice line, then the block, where `lines` holds any interface.
const sliceMessage = (id, lines, scope = 'demo') =>
  [`feat(${scope}): merge slice ${id}`, '', `Merged slice: slice/${scope}/${id}`, ...(lines.length ? ['', 'Interfaces decided:', ...lines, 'End of interfaces.'] : []), ''].join('\n');

const fresh = () => {
  const repo = copyFixture(template(), 'scope-interfaces-case-');
  made.push(repo);
  const root = path.join(repo, '.superdev', 'scopes', 'demo');
  const file = path.join(root, 'interfaces.md');
  const base = git(repo, 'rev-parse', 'main');
  let n = 0;
  // Cuts `branch` from the checked-out branch, commits one new file on it, and merges it back with `message`.
  const merge = (branch, message, { keep = false } = {}) => {
    const into = git(repo, 'branch', '--show-current');
    git(repo, 'switch', '-q', '-c', branch);
    fs.writeFileSync(path.join(repo, `f${++n}.txt`), `${n}\n`);
    git(repo, 'add', `f${n}.txt`);
    git(repo, 'commit', '-q', '-m', `work ${n}`);
    git(repo, 'switch', '-q', into);
    git(repo, 'merge', '-q', '--no-ff', '-m', message, branch);
    if (!keep) git(repo, 'branch', '-q', '-D', branch);
  };
  const slice = (id, lines, opts) => merge(`slice/demo/${id}`, sliceMessage(id, lines), opts);
  const run = ({ rangeBase = base, env } = {}) =>
    spawnDecided(process.execPath, [scopePath, 'interfaces', '--root', root, '--base', rangeBase], { cwd: repo, encoding: 'utf8', env: env || process.env }, 'scope.js interfaces');
  // The verb's output lines and the file it wrote.
  const rebuild = () => {
    const r = run();
    assert.strictEqual(r.status, 0, 'interfaces exits 0: ' + r.stderr);
    return { out: r.stdout.split('\n').filter(Boolean), text: fs.readFileSync(file, 'utf8') };
  };
  return { repo, root, file, merge, slice, run, rebuild };
};

test('two merged slices rebuild in merge order, whatever the file held, and a second run changes nothing', () => {
  const f = fresh();
  f.slice('02', ['- `b()` returns a list', '- `c.js` owns the parsing']);
  f.slice('01', ['- `a(x)` reads x']);
  fs.writeFileSync(f.file, 'a hand-written line\n');
  const first = f.rebuild();
  assert.strictEqual(first.text, '# Interfaces — demo\n\n## 02\n- `b()` returns a list\n- `c.js` owns the parsing\n\n## 01\n- `a(x)` reads x\n');
  assert.deepStrictEqual(first.out, ['merged 02', 'merged 01']);
  assert.deepStrictEqual(f.rebuild(), first);
});

test('a base merge, another scope\'s merge, and a merge without a block add no section, and each slice merge prints', () => {
  const f = fresh();
  f.slice('01', ['- `a(x)` reads x']);
  git(f.repo, 'switch', '-q', 'main');
  fs.writeFileSync(path.join(f.repo, 'base.txt'), 'base\n');
  git(f.repo, 'add', 'base.txt');
  git(f.repo, 'commit', '-q', '-m', 'base moves');
  git(f.repo, 'switch', '-q', 'feat/demo');
  git(f.repo, 'merge', '-q', '--no-ff', '-m', 'chore(demo): merge main', 'main');
  f.merge('slice/other/01', sliceMessage('01', ['- `other()`'], 'other'), { keep: true });
  f.slice('02', []);
  // No slice line: the branch tip as the second parent counts it, and a branch that is no merged tip counts nothing.
  f.merge('slice/demo/03', "Merge branch 'slice/demo/03'", { keep: true });
  git(f.repo, 'branch', 'slice/demo/04');
  const { out, text } = f.rebuild();
  assert.deepStrictEqual(out, ['merged 01', 'merged 02', 'merged 03']);
  assert.strictEqual(text, '# Interfaces — demo\n\n## 01\n- `a(x)` reads x\n');
});

test('a merge into the integration branch is read before and after that branch is merged and deleted', () => {
  const f = fresh();
  git(f.repo, 'switch', '-q', '-c', 'integration/demo');
  f.slice('01', ['- `a(x)` reads x']);
  git(f.repo, 'switch', '-q', 'feat/demo');
  const before = f.rebuild();
  assert.deepStrictEqual(before.out, ['merged 01']);
  assert.strictEqual(before.text, '# Interfaces — demo\n\n## 01\n- `a(x)` reads x\n');
  git(f.repo, 'merge', '-q', '--no-ff', '-m', 'refactor(demo): merge integration/demo', 'integration/demo');
  git(f.repo, 'branch', '-q', '-D', 'integration/demo');
  assert.deepStrictEqual(f.rebuild(), before);
});

test('a slice line inside a block names no slice and adds no section', () => {
  const f = fresh();
  f.slice('01', ['Merged slice: slice/demo/02', '- `a(x)` reads x']);
  // A merge whose only slice line stands in its block names none.
  f.merge('topic', 'chore(demo): merge topic\n\nInterfaces decided:\nMerged slice: slice/demo/03\nEnd of interfaces.\n');
  const { out, text } = f.rebuild();
  assert.deepStrictEqual(out, ['merged 01']);
  assert.strictEqual(text, '# Interfaces — demo\n\n## 01\nMerged slice: slice/demo/02\n- `a(x)` reads x\n');
});

test('a slice block without its closing line records no section and names the slice and the line on stderr', () => {
  const f = fresh();
  f.merge('slice/demo/01', 'feat(demo): merge slice 01\n\nMerged slice: slice/demo/01\n\nInterfaces decided:\n- `a(x)` reads x\n');
  f.slice('02', ['- `b()` returns a list']);
  const r = f.run();
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(r.stdout.split('\n').filter(Boolean), ['merged 01', 'merged 02']);
  assert.strictEqual(fs.readFileSync(f.file, 'utf8'), '# Interfaces — demo\n\n## 02\n- `b()` returns a list\n');
  assert.match(r.stderr, /slice 01.*"End of interfaces\."/);
  assert.doesNotMatch(r.stderr, /slice 02/);
});

test('a git call that fails refuses and leaves the present file as it was', { skip: process.platform === 'win32' && 'a sh wrapper on PATH' }, () => {
  const f = fresh();
  f.slice('01', ['- `a(x)` reads x']);
  fs.writeFileSync(f.file, 'kept\n');
  // An environment whose git fails the one subcommand `sub` and hands every other call to the real git.
  const failing = (sub) => {
    const bin = fs.mkdtempSync(path.join(f.repo, '..', 'scope-interfaces-bin-'));
    made.push(bin);
    fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\n[ "$1" = ${sub} ] && exit 128\nexec "${realGit}" "$@"\n`, { mode: 0o755 });
    return { ...process.env, PATH: bin + path.delimiter + process.env.PATH };
  };
  for (const [name, opts] of [['log', { rangeBase: 'no-such-commit' }], ['for-each-ref', { env: failing('for-each-ref') }]]) {
    const r = f.run(opts);
    assert.strictEqual(r.status, 1, name + ': ' + r.stderr);
    assert.strictEqual(r.stdout, '', name);
    assert.match(r.stderr, /interfaces\.md is left as it was/, name);
    assert.strictEqual(fs.readFileSync(f.file, 'utf8'), 'kept\n', name);
  }
});

test('a slice id from a merge message that holds a control character prints escaped, and the file keeps it as written', () => {
  const f = fresh();
  const id = '0\u009b\u200b1';
  f.merge('slice/demo/01', sliceMessage(id, ['- `a()`']));
  f.merge('slice/demo/02', sliceMessage(`0\u009b\u200b2`, ['- x']).replace('End of interfaces.\n', ''));
  const r = f.run();
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, 'merged 0\\u{9b}\\u{200b}1\nmerged 0\\u{9b}\\u{200b}2\n');
  assert.strictEqual(r.stderr, 'interfaces: slice 0\\u{9b}\\u{200b}2\'s merge message has no "End of interfaces." line — its interfaces are not recorded\n');
  assert.ok(fs.readFileSync(f.file, 'utf8').includes(`## ${id}\n`), 'the file keeps the id as written');
});

test('a merged line prints a slice id that holds no control character as written', () => {
  const f = fresh();
  f.merge('slice/demo/01', sliceMessage('\u2764\ufe0f', ['- `a()`']));
  const r = f.run();
  assert.strictEqual(r.stdout, 'merged \u2764\ufe0f\n', r.stderr);
});
