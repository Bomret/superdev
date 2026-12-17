'use strict';

// Suite for `scope.js design name` and `design move` (lib/design-sketch.js) and the `draft-` label refusal: a free draft
// name from an intent, the move of a page and its source to the feature's name from any checkout, and no feature label
// that aliases a draft sketch. Real git repositories, a linked worktree for the cross-checkout case.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { scopePath } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { assertSpawnDecided, SPAWN_CEILING_MS } = require('./spawn-verdict');

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

const template = templateOnce((dir) => {
  git(['init', '-q', '-b', 'main', dir], dir);
  git(['config', 'user.email', 'test@example.com'], dir);
  git(['config', 'user.name', 'test'], dir);
  fs.writeFileSync(path.join(dir, 'README.md'), 'x\n');
  git(['add', '.'], dir);
  git(['commit', '-q', '-m', 'init'], dir);
}, 'design-sketch-template-');

function fixture() {
  const repo = copyFixture(template(), 'design-sketch-');
  made.push(repo);
  const design = path.join(repo, '.superdev', 'design');
  return { repo, design };
}

function put(file, body = 'x') {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
}

function scope(cwd, argv) {
  const r = spawnSync(process.execPath, [scopePath, ...argv], { cwd, encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL' });
  assertSpawnDecided(r, 'scope.js ' + argv.join(' '));
  return r;
}

test('design name prints draft-<slug> with non-ASCII and punctuation runs collapsed to a dash', () => {
  const { repo } = fixture();
  assert.equal(scope(repo, ['design', 'name', 'Über Sketch!']).stdout.trim(), 'draft-ber-sketch');
});

test('design name prints draft-sketch for text that slugs to nothing', () => {
  const { repo } = fixture();
  assert.equal(scope(repo, ['design', 'name', '!!!']).stdout.trim(), 'draft-sketch');
});

test('design name takes the next numeric suffix while a page is present', () => {
  const { repo, design } = fixture();
  put(path.join(design, 'draft-sketch.html'));
  assert.equal(scope(repo, ['design', 'name', '!!!']).stdout.trim(), 'draft-sketch-2');
  put(path.join(design, 'draft-sketch-2.html'));
  assert.equal(scope(repo, ['design', 'name', '!!!']).stdout.trim(), 'draft-sketch-3');
});

test('design name takes the next numeric suffix while only a source directory is present', () => {
  const { repo, design } = fixture();
  put(path.join(design, 'src', 'draft-sketch', 'header.md'));
  assert.equal(scope(repo, ['design', 'name', '!!!']).stdout.trim(), 'draft-sketch-2');
});

test('design move from a linked worktree moves the main working tree page and source together and prints the new path', () => {
  const { repo, design } = fixture();
  const linked = path.join(path.dirname(repo), path.basename(repo) + '-linked');
  made.push(linked);
  git(['worktree', 'add', '-q', '-b', 'side', linked], repo);
  put(path.join(design, 'draft-x.html'), 'page');
  put(path.join(design, 'src', 'draft-x', 'header.md'), 'src');
  const r = scope(linked, ['design', 'move', 'draft-x', 'living-x']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trim().split('\n'), [path.join(design, 'living-x.html'), path.join(design, 'src', 'living-x')]);
  assert.equal(fs.readFileSync(path.join(design, 'living-x.html'), 'utf8'), 'page');
  assert.equal(fs.readFileSync(path.join(design, 'src', 'living-x', 'header.md'), 'utf8'), 'src');
  assert.ok(!fs.existsSync(path.join(design, 'draft-x.html')) && !fs.existsSync(path.join(design, 'src', 'draft-x')));
  assert.ok(!fs.existsSync(path.join(linked, '.superdev', 'design')), 'nothing lands in the linked worktree');
});

test('design move replaces an existing target page and source whole', () => {
  const { repo, design } = fixture();
  put(path.join(design, 'draft-x.html'), 'new');
  put(path.join(design, 'src', 'draft-x', 'a.md'), 'new');
  put(path.join(design, 'living-x.html'), 'old');
  put(path.join(design, 'src', 'living-x', 'stale.md'), 'old');
  assert.equal(scope(repo, ['design', 'move', 'draft-x', 'living-x']).status, 0);
  assert.equal(fs.readFileSync(path.join(design, 'living-x.html'), 'utf8'), 'new');
  assert.deepEqual(fs.readdirSync(path.join(design, 'src', 'living-x')), ['a.md']);
});

test('design move moves the one that exists and prints only its path', () => {
  const { repo, design } = fixture();
  put(path.join(design, 'draft-x.html'), 'page');
  const r = scope(repo, ['design', 'move', 'draft-x', 'living-x']);
  assert.equal(r.stdout.trim(), path.join(design, 'living-x.html'));
});

test('design move prints missing and exits 0 with neither a page nor a source', () => {
  const { repo } = fixture();
  const r = scope(repo, ['design', 'move', 'draft-x', 'living-x']);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), 'missing');
});

test('design move exits 2 for a path, a parent reference, or a draft target', () => {
  const { repo } = fixture();
  for (const argv of [['a/b', 'living-x'], ['draft-x', '../x'], ['../x', 'living-x'], ['draft-x', 'draft-y'], ['draft-x']]) {
    const r = scope(repo, ['design', 'move', ...argv]);
    assert.equal(r.status, 2, argv.join(' ') + ': ' + r.stderr);
  }
});

test('design move exits 2 and leaves the page and source in place where from equals to, in any case', () => {
  const { repo, design } = fixture();
  put(path.join(design, 'living-x.html'), 'page');
  put(path.join(design, 'src', 'living-x', 'a.md'), 'src');
  for (const argv of [['living-x', 'living-x'], ['Living-x', 'living-x']]) {
    const r = scope(repo, ['design', 'move', ...argv]);
    assert.equal(r.status, 2, argv.join(' ') + ': ' + r.stderr);
  }
  assert.equal(fs.readFileSync(path.join(design, 'living-x.html'), 'utf8'), 'page');
  assert.equal(fs.readFileSync(path.join(design, 'src', 'living-x', 'a.md'), 'utf8'), 'src');
});

test('design move exits 2 for a target starting Draft- in any case', () => {
  const { repo } = fixture();
  assert.equal(scope(repo, ['design', 'move', 'living-x', 'Draft-y']).status, 2);
});

test('design name from a linked worktree reads the main working tree page', () => {
  const { repo, design } = fixture();
  const linked = path.join(path.dirname(repo), path.basename(repo) + '-linked-name');
  made.push(linked);
  git(['worktree', 'add', '-q', '-b', 'side', linked], repo);
  put(path.join(design, 'draft-sketch.html'));
  assert.equal(scope(linked, ['design', 'name', '!!!']).stdout.trim(), 'draft-sketch-2');
});

test('scope.js open refuses a feature label whose slug starts Draft- in any case', () => {
  const { repo } = fixture();
  const r = scope(repo, ['open', 'feat/Draft-x', '--base', 'main']);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /prefix/);
});

test('scope.js open refuses a feature label whose slug starts draft-, naming the prefix', () => {
  const { repo } = fixture();
  const r = scope(repo, ['open', 'feat/draft-x', '--base', 'main']);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /draft-/);
  assert.match(r.stderr, /prefix/);
});
