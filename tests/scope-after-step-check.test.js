'use strict';

// Suite for plugin/scripts/scope.js's `check baseline` and `check after` verbs (INV-0256, ADR 0334). Each case runs the real
// CLI in a child process from a copy of one fixture repository: main (c1), a feature branch `feat/demo` that is the run
// `demo`'s scope branch, and a bare remote `origin`. A case that needs git to be ended by a signal runs the CLI with a
// `git` wrapper first on PATH that kills itself on `for-each-ref` and hands every other call to the real git.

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
const realGit = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['git'], { encoding: 'utf8' }).split(/\r?\n/)[0].trim();

// Opens the implementing run `slug` (scope branch `feat/<slug>`) in `dir`, its dod.md written first.
const initRun = (dir, slug) => {
  const root = path.join(dir, '.superdev', 'scopes', slug);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), '## Definition of Done\n\n- [ ] The first thing holds — #1\n- [ ] The second thing holds — scope\n');
  const r = spawnSync(process.execPath, [scopePath, 'init', `feat/${slug}`, 'implementing'], { cwd: dir, input: sliceJson, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, 'fixture init: ' + r.stderr);
};

const template = templateOnce((dir) => {
  git(dir, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'a.txt'), '1\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'c1');
  git(dir, 'switch', '-q', '-c', 'feat/demo');
  fs.writeFileSync(path.join(dir, 'a.txt'), '2\n');
  git(dir, 'commit', '-q', '-am', 'c2');
  git(dir, 'switch', '-q', 'main');
  fs.writeFileSync(path.join(dir, '.gitignore'), '.superdev/\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'ignore');
  const bare = dir + '-origin.git';
  git(dir, 'init', '-q', '--bare', '-b', 'main', bare);
  git(dir, 'remote', 'add', 'origin', bare);
  git(dir, 'push', '-q', 'origin', 'main');
  initRun(dir, 'demo');
}, 'scope-after-step-');

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const fresh = () => {
  const repo = copyFixture(template(), 'scope-after-step-case-');
  made.push(repo, repo + '-bin');
  const root = path.join(repo, '.superdev', 'scopes', 'demo');
  const sc = (argv, env) => {
    const r = spawnDecided(process.execPath, [scopePath, ...argv], { cwd: repo, encoding: 'utf8', env: env || process.env }, 'scope.js ' + argv.join(' '));
    return r;
  };
  const baseline = (id = 'd1', env) => sc(['check', 'baseline', '--dispatch', id, '--root', root], env);
  const after = (id = 'd1', env) => sc(['check', 'after', '--dispatch', id, '--root', root], env);
  const bullets = () => sc(['get', 'degraded', '--root', root]).stdout.split('\n').filter(Boolean);
  return { repo, root, sc, baseline, after, bullets };
};

test('a file written into the main checkout is one bullet naming the dispatch', () => {
  const f = fresh();
  assert.match(f.baseline().stdout, /baseline recorded d1/);
  fs.writeFileSync(path.join(f.repo, 'stray.txt'), 'x\n');
  const r = f.after();
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(f.bullets().filter((b) => /after-step/.test(b)).length, 1);
  assert.match(f.bullets()[0], /^after-step check: main checkout status changed.* during dispatch d1 \(\d{4}-\d{2}-\d{2}\)$/);
  // The same drift reported again is the same bullet, recorded once: a baseline taken before the stray file, then `after`.
  fs.rmSync(path.join(f.repo, 'stray.txt'));
  f.baseline();
  fs.writeFileSync(path.join(f.repo, 'stray.txt'), 'x\n');
  assert.strictEqual(f.after().status, 0);
  assert.strictEqual(f.bullets().filter((b) => /after-step/.test(b)).length, 1, 'a repeated report collapses to one bullet');
});

test('an edit of .git/config, of a hook, a new local branch, and a new outside worktree are one bullet each', () => {
  const f = fresh();
  f.baseline('d2');
  git(f.repo, 'config', 'user.nickname', 'zz');
  fs.mkdirSync(path.join(f.repo, '.git', 'hooks'), { recursive: true });
  fs.writeFileSync(path.join(f.repo, '.git', 'hooks', 'pre-commit'), '#!/bin/sh\n');
  git(f.repo, 'branch', 'stray');
  const outside = f.repo + '-outside';
  made.push(outside);
  git(f.repo, 'worktree', 'add', '-q', '-b', 'wt-branch', outside);
  assert.strictEqual(f.after('d2').status, 0);
  const b = f.bullets().join('\n');
  assert.match(b, /\.git\/config section \[user\] added during dispatch d2/);
  assert.match(b, /\.git\/hooks\/pre-commit added during dispatch d2/);
  assert.match(b, /ref refs\/heads\/stray added/);
  assert.match(b, /worktree .*-outside added during dispatch d2/);
  assert.match(b, /ref refs\/heads\/wt-branch added/);
});

test('another live run, this run\'s slicetree, a push -u, a fetch, and its own merge raise nothing', () => {
  const f = fresh();
  f.baseline('d3');
  initRun(f.repo, 'other');
  git(f.repo, 'branch', 'feat/other');
  git(f.repo, 'branch', 'slice/other/01');
  git(f.repo, 'worktree', 'add', '-q', path.join(f.repo, '.superdev', 'scopes', 'other', 'scopetree'), 'feat/other');
  git(f.repo, 'worktree', 'add', '-q', path.join(f.root, 'slicetrees', '01'), '-b', 'slice/demo/01', 'feat/demo');
  git(f.repo, 'worktree', 'remove', '--force', path.join(f.root, 'slicetrees', '01'));
  git(f.repo, 'push', '-q', '-u', 'origin', 'feat/demo');
  git(f.repo, 'fetch', '-q', 'origin');
  git(f.repo, 'merge', '-q', '--no-ff', '-m', 'merge', 'feat/demo');
  const r = f.after('d3');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /^clean d3/);
  assert.deepStrictEqual(f.bullets().filter((b) => /after-step/.test(b)), []);
});

test('a tag a fetch auto-follows raises nothing', () => {
  const f = fresh();
  git(f.repo, 'tag', 'v1');
  git(f.repo, 'push', '-q', 'origin', 'v1');
  git(f.repo, 'tag', '-d', 'v1');
  f.baseline('d5');
  git(f.repo, 'fetch', '-q', '--tags', 'origin');
  const r = f.after('d5');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /^clean d5/);
  assert.deepStrictEqual(f.bullets().filter((b) => /after-step/.test(b)), []);
});

test('a tag moved with tag -f or deleted is reported', () => {
  const f = fresh();
  git(f.repo, 'tag', 'v2');
  git(f.repo, 'tag', 'v3');
  git(f.repo, 'commit', '-q', '--allow-empty', '-m', 'next');
  f.baseline('d6');
  git(f.repo, 'tag', '-f', 'v2');
  git(f.repo, 'tag', '-d', 'v3');
  const r = f.after('d6');
  assert.strictEqual(r.status, 0, r.stderr);
  const b = f.bullets().join('\n');
  assert.match(b, /ref refs\/tags\/v2 moved/);
  assert.match(b, /ref refs\/tags\/v3 deleted/);
});

test('a non-base branch moved onto the scope tip is reported', () => {
  const f = fresh();
  git(f.repo, 'branch', 'other-b');
  f.baseline('d10');
  git(f.repo, 'branch', '-f', 'other-b', 'feat/demo');
  f.after('d10');
  assert.match(f.bullets().join('\n'), /ref refs\/heads\/other-b moved from/);
});

test('the base branch fast-forwarded to a fetched remote base that moved raises nothing', () => {
  const f = fresh();
  f.baseline('d11');
  const clone = f.repo + '-clone';
  made.push(clone);
  git(f.repo, 'clone', '-q', git(f.repo, 'remote', 'get-url', 'origin'), clone);
  fs.writeFileSync(path.join(clone, 'r.txt'), 'r\n');
  git(clone, 'add', 'r.txt');
  git(clone, 'commit', '-q', '-m', 'remote');
  git(clone, 'push', '-q', 'origin', 'main');
  git(f.repo, 'fetch', '-q', 'origin');
  git(f.repo, 'merge', '-q', '--ff-only', 'origin/main');
  assert.match(f.after('d11').stdout, /^clean d11/);
});

test('the base branch landing on a squash commit with the scope tip\'s tree raises nothing', () => {
  const f = fresh();
  git(f.repo, 'switch', '-q', 'feat/demo');
  git(f.repo, 'merge', '-q', '--no-edit', 'main');
  git(f.repo, 'switch', '-q', 'main');
  f.baseline('d12');
  git(f.repo, 'merge', '-q', '--squash', 'feat/demo');
  git(f.repo, 'commit', '-q', '-m', 'squash');
  assert.match(f.after('d12').stdout, /^clean d12/);
});

test('an outside worktree switched onto a live run\'s branch is reported', () => {
  const f = fresh();
  const outside = f.repo + '-outside2';
  made.push(outside);
  git(f.repo, 'worktree', 'add', '-q', '--detach', outside);
  f.baseline('d13');
  git(outside, 'switch', '-q', 'feat/demo');
  f.after('d13');
  assert.match(f.bullets().join('\n'), /worktree .*-outside2 switched from detached to feat\/demo/);
});

test('an outside worktree on a live run\'s branch, removed or switched to another owned branch, is reported', () => {
  const f = fresh();
  git(f.repo, 'branch', 'slice/demo/01', 'feat/demo');
  const gone = f.repo + '-outside3';
  const moved = f.repo + '-outside4';
  made.push(gone, moved);
  git(f.repo, 'worktree', 'add', '-q', gone, 'feat/demo');
  git(f.repo, 'worktree', 'add', '-q', moved, 'slice/demo/01');
  f.baseline('d14');
  git(f.repo, 'worktree', 'remove', gone);
  git(moved, 'switch', '-q', '--detach');
  git(moved, 'switch', '-q', 'feat/demo');
  f.after('d14');
  const b = f.bullets().join('\n');
  assert.match(b, /worktree .*-outside3 removed/);
  assert.match(b, /worktree .*-outside4 switched from slice\/demo\/01 to feat\/demo/);
});

// Commits the configured base branch `develop` on main, then cuts `develop` from it.
const configureDevelop = (f) => {
  fs.mkdirSync(path.join(f.repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'), '- **Base branch:** `develop`.\n');
  git(f.repo, 'add', '.');
  git(f.repo, 'commit', '-q', '-m', 'configure base');
  git(f.repo, 'branch', 'develop');
};

test('a configured base other than main: its move onto the own merge reads clean, and the same move on main is reported', () => {
  const f = fresh();
  configureDevelop(f);
  f.baseline('d15');
  git(f.repo, 'branch', '-f', 'develop', 'feat/demo');
  assert.match(f.after('d15').stdout, /^clean d15/);
  f.baseline('d16');
  git(f.repo, 'update-ref', 'refs/heads/main', 'feat/demo');
  f.after('d16');
  assert.match(f.bullets().join('\n'), /ref refs\/heads\/main moved from/);
});

test('a base-branch move that is neither the own merge nor the fetched remote base is reported', () => {
  const f = fresh();
  f.baseline('d4');
  fs.writeFileSync(path.join(f.repo, 'b.txt'), 'b\n');
  git(f.repo, 'add', 'b.txt');
  git(f.repo, 'commit', '-q', '-m', 'operator');
  f.after('d4');
  assert.match(f.bullets().join('\n'), /ref refs\/heads\/main moved from/);
});

test('a run torn down between baseline and check raises nothing for its own refs', () => {
  const f = fresh();
  initRun(f.repo, 'other');
  git(f.repo, 'branch', 'feat/other');
  git(f.repo, 'branch', 'slice/other/01');
  f.baseline('d5');
  git(f.repo, 'branch', '-D', 'feat/other', 'slice/other/01');
  fs.rmSync(path.join(f.repo, '.superdev', 'scopes', 'other'), { recursive: true, force: true });
  const r = f.after('d5');
  assert.match(r.stdout, /^clean d5/);
});

test('a missing or consumed baseline reads not checked and adds a bullet', () => {
  const f = fresh();
  const r = f.after('nope');
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /^not checked no baseline recorded for dispatch nope/);
  assert.match(f.bullets()[0], /not checked during dispatch nope/);
  f.baseline('d6');
  assert.match(f.after('d6').stdout, /^clean/);
  assert.match(f.after('d6').stdout, /^not checked/);
});

test('a git call ended by a signal reads not checked, never clean', () => {
  const f = fresh();
  const bin = f.repo + '-bin';
  fs.mkdirSync(bin, { recursive: true });
  const wrapper = path.join(bin, 'git');
  fs.writeFileSync(wrapper, `#!/bin/sh\nfor a in "$@"; do if [ "$a" = for-each-ref ]; then kill -9 $$; fi; done\nexec "${realGit}" "$@"\n`, { mode: 0o755 });
  const env = { ...process.env, PATH: bin + path.delimiter + process.env.PATH };
  const base = f.baseline('d7', env);
  assert.match(base.stdout, /^not checked git for-each-ref was ended by signal/);
  const r = f.after('d7');
  assert.match(r.stdout, /^not checked the baseline was not taken/);
  f.baseline('d8');
  const r2 = f.after('d8', env);
  assert.match(r2.stdout, /^not checked git for-each-ref was ended by signal/);
  assert.doesNotMatch(r2.stdout, /clean/);
});

test('a worktree path holding a newline reaches the bullet as one escaped line', { skip: process.platform === 'win32' }, () => {
  const f = fresh();
  f.baseline('d9');
  const odd = f.repo + '-odd\nname';
  made.push(odd);
  git(f.repo, 'worktree', 'add', '-q', '--detach', odd);
  f.after('d9');
  const hit = f.bullets().filter((b) => /worktree/.test(b));
  assert.strictEqual(hit.length, 1);
  assert.match(hit[0], /-odd\\nname added during dispatch d9 \(\d{4}-\d{2}-\d{2}\)$/);
});

test('a dispatch id outside letters, digits, dot, underscore, and hyphen is refused', () => {
  const f = fresh();
  assert.notStrictEqual(f.baseline('../x').status, 0);
});
