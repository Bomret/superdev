'use strict';

// Suite for plugin/scripts/scope.js's `interfaces` verb (ADR 0353, ADR 0354): `<run-root>/interfaces.md` rebuilt from the
// slice merges and the completed slices the scope branch and a local `integration/<scope>` hold over a range, and each landed
// slice printed with its range. Each case runs the real CLI in a child process from a copy of one fixture repository.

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

const noRange = (line) => line.replace(/ [0-9a-f]{40}\.\.[0-9a-f]{40}$/, '');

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
  // The verb's output lines.
  const printed = (opts) => {
    const r = run(opts);
    assert.strictEqual(r.status, 0, 'interfaces exits 0: ' + r.stderr);
    return r.stdout.split('\n').filter(Boolean);
  };
  // The output lines without their ranges, and the file the verb wrote.
  const rebuild = () => ({ out: printed().map(noRange), text: fs.readFileSync(file, 'utf8') });
  return { repo, root, file, merge, slice, run, printed, rebuild };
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

test('a slice id from a merge message shows its control and bidirectional characters as escapes', () => {
  const f = fresh();
  f.merge('odd', sliceMessage('0\u001b[31m\u009b\u202e1', []));
  assert.deepStrictEqual(f.printed().map(noRange), ['merged 0\\u{1b}[31m\\u{9b}\\u{202e}1']);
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
  // The slice line alone names a landed slice: a merge without one lands none, whatever branch it took.
  f.merge('slice/demo/03', "Merge branch 'slice/demo/03'", { keep: true });
  const { out, text } = f.rebuild();
  assert.deepStrictEqual(out, ['merged 01', 'merged 02']);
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

test('a commit that marks work in progress lands no slice, and the marker inside a block hides none', () => {
  const f = fresh();
  const mark = 'Work in progress: this commit finishes no slice.';
  f.slice('01', [mark, '- `a(x)` reads x']);
  f.merge('slice/demo/02', `feat(demo): save the unfinished slice\n\n${mark}\n\nMerged slice: slice/demo/02\n`);
  assert.deepStrictEqual(f.rebuild().out, ['merged 01']);
});

test('a slice block without its closing line records no section and names the slice and the line on stderr', () => {
  const f = fresh();
  f.merge('slice/demo/01', 'feat(demo): merge slice 01\n\nMerged slice: slice/demo/01\n\nInterfaces decided:\n- `a(x)` reads x\n');
  f.slice('02', ['- `b()` returns a list']);
  const r = f.run();
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(r.stdout.split('\n').filter(Boolean).map(noRange), ['merged 01', 'merged 02']);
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
  assert.match(r.stdout, /^merged 0\\u\{9b\}\\u\{200b\}1 \S+\nmerged 0\\u\{9b\}\\u\{200b\}2 \S+\n$/);
  assert.strictEqual(r.stderr, 'interfaces: slice 0\\u{9b}\\u{200b}2\'s commit message has no "End of interfaces." line — its interfaces are not recorded\n');
  assert.ok(fs.readFileSync(f.file, 'utf8').includes(`## ${id}\n`), 'the file keeps the id as written');
});

test('a merged line prints a slice id that holds no control character as written', () => {
  const f = fresh();
  f.merge('slice/demo/01', sliceMessage('\u2764\ufe0f', ['- `a()`']));
  const r = f.run();
  assert.match(r.stdout, /^merged \u2764\ufe0f \S+\n$/, r.stderr);
});

// The range each landed slice prints, its id to `<base>..<tip>`.
const ranges = (f) => Object.fromEntries(f.printed().map((l) => l.split(' ').slice(1)));
const rev = (f, ref) => git(f.repo, 'rev-parse', ref);
// One commit on the checked-out branch, its body holding `lines`.
let files = 0;
const commit = (f, ...lines) => {
  fs.writeFileSync(path.join(f.repo, `own${++files}.txt`), `${files}\n`);
  git(f.repo, 'add', `own${files}.txt`);
  git(f.repo, 'commit', '-q', '-m', `feat(demo): own ${files}`, ...(lines.length ? ['-m', lines.join('\n')] : []));
  return rev(f, 'HEAD');
};
const completed = (id, start) => `Completed slice: slice/demo/${id} from ${start}`;

test('a slice merge prints the range from the commit its branch was cut from to its tip, on the scope and on the integration branch', () => {
  const f = fresh();
  const cut = rev(f, 'HEAD');
  git(f.repo, 'switch', '-q', '-c', 'slice/demo/01');
  const tip = commit(f);
  git(f.repo, 'switch', '-q', 'feat/demo');
  commit(f);
  git(f.repo, 'merge', '-q', '--no-ff', '-m', sliceMessage('01', []), 'slice/demo/01');
  assert.deepStrictEqual(ranges(f), { '01': `${cut}..${tip}` });
  git(f.repo, 'switch', '-q', '-c', 'integration/demo');
  const integrationCut = rev(f, 'HEAD');
  f.slice('02', [], { keep: true });
  const second = `${integrationCut}..${rev(f, 'slice/demo/02')}`;
  git(f.repo, 'switch', '-q', 'feat/demo');
  assert.deepStrictEqual(ranges(f), { '01': `${cut}..${tip}`, '02': second });
  // The integrate-and-verify slice names itself on its merge as every slice does. The scope branch still stands where the
  // integration branch was cut, so the options the playbook gives that merge decide whether a merge commit exists.
  const integration = rev(f, 'integration/demo');
  const playbook = fs.readFileSync(path.join(__dirname, '..', 'plugin', 'references', 'implement-full.md'), 'utf8');
  const [, options] = /scopetree merge ([^`]*)-F <file> integration\/<scope>`/.exec(playbook);
  const message = path.join(f.root, 'message.txt');
  fs.writeFileSync(message, 'feat(demo): merge integration/demo\n\nMerged slice: slice/demo/03\n');
  git(f.repo, 'merge', '-q', ...options.trim().split(/\s+/), '-F', message, 'integration/demo');
  git(f.repo, 'branch', '-q', '-D', 'integration/demo');
  assert.deepStrictEqual(ranges(f), { '01': `${cut}..${tip}`, '02': second, '03': `${integrationCut}..${integration}` });
});

test('a slice built on the scope branch lands with the commit that names its start, and prints that range', () => {
  const f = fresh();
  const start = rev(f, 'HEAD');
  commit(f);
  assert.deepStrictEqual(f.printed(), [], 'the first of several commits lands nothing');
  const end = commit(f, completed('01', start));
  commit(f);
  assert.deepStrictEqual(ranges(f), { '01': `${start}..${end}` });
  // A slice whose work an earlier commit already holds ends on an empty commit.
  const next = rev(f, 'HEAD');
  git(f.repo, 'commit', '-q', '--allow-empty', '-m', 'feat(demo): finish', '-m', completed('02', next));
  assert.strictEqual(ranges(f)['02'], `${next}..${rev(f, 'HEAD')}`);
});

test('the block below a completed-slice line records the slice beside those of merges, and a block that never closes still lands the slice', () => {
  const f = fresh();
  const block = (...lines) => ['', 'Interfaces decided:', ...lines];
  commit(f, completed('01', rev(f, 'HEAD')), ...block('- `a(x)` reads x', 'End of interfaces.'));
  f.slice('02', ['- `b()` returns a list']);
  commit(f, completed('03', rev(f, 'HEAD')));
  commit(f, completed('04', rev(f, 'HEAD')), ...block('- `d()` opens the file'));
  const r = f.run();
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(r.stdout.split('\n').filter(Boolean).map(noRange), ['merged 01', 'merged 02', 'merged 03', 'merged 04']);
  assert.strictEqual(fs.readFileSync(f.file, 'utf8'), '# Interfaces — demo\n\n## 01\n- `a(x)` reads x\n\n## 02\n- `b()` returns a list\n');
  assert.strictEqual(r.stderr, 'interfaces: slice 04\'s commit message has no "End of interfaces." line — its interfaces are not recorded\n');
});

test('a completed-slice line on a work-in-progress commit, on a base merge, of another scope, or from a commit the slice was not built on lands nothing', () => {
  const f = fresh();
  const start = rev(f, 'HEAD');
  commit(f, 'Work in progress: this commit finishes no slice.', completed('01', start));
  commit(f, `Completed slice: slice/demo-too/02 from ${start}`);
  commit(f, completed('03', start.slice(0, 12)));
  commit(f, completed('04', 'f'.repeat(40)));
  git(f.repo, 'switch', '-q', '-c', 'aside', 'main');
  const aside = commit(f);
  git(f.repo, 'switch', '-q', 'main');
  commit(f);
  git(f.repo, 'switch', '-q', 'feat/demo');
  commit(f, completed('05', aside));
  git(f.repo, 'merge', '-q', '--no-ff', '-m', 'chore(demo): merge main', '-m', completed('06', start), 'main');
  assert.deepStrictEqual(f.printed(), []);
});

test('an earlier run of the same scope name that base took lands no slice of this run, also over a range base from before it', () => {
  const f = fresh();
  const old = rev(f, 'main');
  // The earlier run's slice merge and completed slice, taken by base in a merge and again as one squash that quotes both lines.
  git(f.repo, 'switch', '-q', '-c', 'earlier', 'main');
  f.slice('01', []);
  const start = rev(f, 'HEAD');
  commit(f, completed('02', start));
  git(f.repo, 'switch', '-q', 'main');
  git(f.repo, 'merge', '-q', '--no-ff', '-m', 'feat: the earlier run', 'earlier');
  git(f.repo, 'switch', '-q', '-c', 'squashed', old);
  const gone = commit(f);
  git(f.repo, 'switch', '-q', 'main');
  commit(f, 'Merged slice: slice/demo/03', completed('04', gone));
  // Once merged into the branch, and once as the commit the branch stands on.
  git(f.repo, 'switch', '-q', 'feat/demo');
  git(f.repo, 'merge', '-q', '--ff-only', 'main');
  assert.deepStrictEqual(f.printed({ rangeBase: old }), []);
  git(f.repo, 'reset', '-q', '--hard', old);
  commit(f);
  git(f.repo, 'merge', '-q', '--no-ff', '-m', 'chore(demo): merge main', 'main');
  assert.deepStrictEqual(f.printed({ rangeBase: old }), []);
});
