'use strict';

// Suite for plugin/scripts/scope.js's `review-files` verb and its module lib/review-files.js (ADR 0359, INV-0143): which reviewer
// reads which changed file of a scope's range. Every call is the real CLI in a child process, over a copy of one fixture repository.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { copyFixture, templateOnce } = require('./fixture-git');
const { scopePath } = require('./scope-setup');
const { spawnDecided } = require('./spawn-verdict');

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();
const write = (dir, rel, text) => {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), text);
};
const body = (name) => Array.from({ length: 12 }, (_, i) => `${name} line ${i}\n`).join('');

// main holds one file of each kind to edit, delete, and rename; feat/demo is cut from it, with an empty run root.
const template = templateOnce((dir) => {
  git(dir, 'init', '-q', '-b', 'main');
  for (const n of ['edit', 'drop', 'move']) {
    write(dir, `src/${n}.js`, body(`src ${n}`));
    write(dir, `tests/${n}.test.js`, body(`test ${n}`));
  }
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'c1');
  git(dir, 'switch', '-q', '-c', 'feat/demo');
  fs.mkdirSync(path.join(dir, '.superdev', 'scopes', 'demo'), { recursive: true });
}, 'scope-review-files-');

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const fresh = () => {
  const repo = copyFixture(template(), 'scope-review-files-case-');
  made.push(repo);
  const root = path.join(repo, '.superdev', 'scopes', 'demo');
  const run = (...argv) => spawnDecided(process.execPath, [scopePath, 'review-files', ...argv], { cwd: repo, encoding: 'utf8' }, 'review-files');
  const list = () => {
    const r = run('--base', 'main', '--branch', 'feat/demo', '--root', root);
    assert.strictEqual(r.status, 0, r.stderr);
    return r.stdout;
  };
  const commit = () => {
    git(repo, 'add', '--all', '--', ':!.superdev');
    git(repo, 'commit', '-q', '-m', 'change');
  };
  return { repo, root, run, list, commit };
};

test('An added, a changed, a deleted, and a renamed file of each kind list every path once', () => {
  const f = fresh();
  for (const [dir, ext] of [['src', '.js'], ['tests', '.test.js']]) {
    write(f.repo, `${dir}/new${ext}`, 'a file of its own\n');
    fs.appendFileSync(path.join(f.repo, dir, `edit${ext}`), 'more\n');
    fs.rmSync(path.join(f.repo, dir, `drop${ext}`));
    fs.renameSync(path.join(f.repo, dir, `move${ext}`), path.join(f.repo, dir, `moved${ext}`));
  }
  f.commit();
  const names = ['drop', 'edit', 'move', 'moved', 'new'];
  const want = [...names.map((n) => `code\tsrc/${n}.js`), ...names.map((n) => `test\ttests/${n}.test.js`)];
  assert.deepStrictEqual(f.list().trimEnd().split('\n').sort(), want);
});

test('A renamed file that changes its kind is listed under each kind once', () => {
  const f = fresh();
  fs.renameSync(path.join(f.repo, 'tests', 'move.test.js'), path.join(f.repo, 'src', 'helper.js'));
  f.commit();
  assert.deepStrictEqual(f.list().trimEnd().split('\n').sort(), ['code\tsrc/helper.js', 'test\ttests/move.test.js']);
});

test('The test paths the branch tip configures decide the kind, never the working tree', () => {
  const f = fresh();
  write(f.repo, 'docs/agents/verification.md', '# Verification\n\n## Test paths\n\n- `checks/`\n');
  write(f.repo, 'checks/one.js', 'x\n');
  write(f.repo, 'tests/two.test.js', 'x\n');
  f.commit();
  fs.rmSync(path.join(f.repo, 'docs', 'agents', 'verification.md'));
  assert.deepStrictEqual(f.list().trimEnd().split('\n').sort(), ['code\tdocs/agents/verification.md', 'code\ttests/two.test.js', 'test\tchecks/one.js']);
});

test('A range of one kind prints that kind alone, and a path with a space or an umlaut stays whole', () => {
  const f = fresh();
  write(f.repo, 'src/a file.js', 'x\n');
  write(f.repo, 'src/größe.js', 'x\n');
  f.commit();
  assert.deepStrictEqual(f.list().trimEnd().split('\n').sort(), ['code\tsrc/a file.js', 'code\tsrc/größe.js']);
});

test('An empty range prints none', () => {
  assert.strictEqual(fresh().list(), 'none\n');
});

test('A git failure is refused and prints no list: an unknown base, an unknown branch, a missing tree', () => {
  const f = fresh();
  write(f.repo, 'src/new.js', 'x\n');
  f.commit();
  const refused = (argv, why) => {
    const r = f.run(...argv);
    assert.strictEqual(r.status, 1, argv.join(' '));
    assert.strictEqual(r.stdout, '', argv.join(' ') + ' prints no list');
    assert.match(r.stderr, why);
  };
  refused(['--base', 'nowhere', '--branch', 'feat/demo', '--root', f.root], /base "nowhere"/);
  refused(['--base', 'main', '--branch', 'feat/none', '--root', f.root], /branch "feat\/none"/);
  const tree = git(f.repo, 'rev-parse', 'main^{tree}');
  fs.rmSync(path.join(f.repo, '.git', 'objects', tree.slice(0, 2), tree.slice(2)), { force: true });
  refused(['--base', 'main', '--branch', 'feat/demo', '--root', f.root], /git/);
});

test('A missing flag, a stray argument, and a root that is no directory are refused', () => {
  const f = fresh();
  for (const argv of [['--branch', 'feat/demo', '--root', f.root], ['--base', 'main', '--root', f.root], ['--base', 'main', '--branch', 'feat/demo'],
    ['--base', 'main', '--branch', 'feat/demo', '--root', f.root, 'more'], ['--base', 'main', '--branch', 'feat/demo', '--root', path.join(f.repo, 'absent')]]) {
    assert.strictEqual(f.run(...argv).status, 1, argv.join(' '));
  }
});
