'use strict';

// Suite for `scope.js staging <scope> [--count | --line]`: the staged-pages line the close steps print and the
// verb's strict argument handling (INV-0121, INV-0123). Each case reads the main working tree's
// `.superdev/kb-pending/<scope>/` from a linked worktree.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { call } = require('./scope-setup');

after(() => {
  fs.rmSync(wt, { recursive: true, force: true });
  fs.rmSync(main, { recursive: true, force: true });
});

const callIn = (argv, cwd) => call(argv, '', cwd);
const git = (args, cwd) => execFileSync('git', args, { cwd, stdio: 'ignore' });

const main = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-staging-')));
git(['init', '-q', '-b', 'main'], main);
git(['config', 'user.email', 'test@example.com'], main);
git(['config', 'user.name', 'Test'], main);
fs.writeFileSync(path.join(main, 'f'), 'x');
git(['add', '.'], main);
git(['commit', '-q', '-m', 'init'], main);
const wt = path.join(main, '..', path.basename(main) + '-wt');
git(['worktree', 'add', '-q', '-b', 'feat/wt', wt], main);
const pending = path.join(main, '.superdev', 'kb-pending');
const dir = path.join(pending, 'demo');
const couldNot = /could not be read/;
const PAGE = '---\ntitle: T\naction: upsert\n---\nbody\n';
const canLock = process.platform !== 'win32' && !(process.getuid && process.getuid() === 0);

test('Two pages print the exact line with the main working tree\'s directory, run from a linked worktree.', () => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'a.md'), PAGE);
  fs.writeFileSync(path.join(dir, 'b.md'), PAGE);
  fs.writeFileSync(path.join(dir, 'stray.txt'), 'x\n');
  assert.strictEqual(
    callIn(['staging', 'demo', '--line'], wt).out,
    `2 staged knowledge-base page(s) wait in ${dir}. /superdev:wrap-up keeps them.`,
    '--line prints the exact line',
  );
});

test('A directory named page.md is no page, for --line and --count.', () => {
  fs.mkdirSync(path.join(dir, 'page.md'));
  assert.strictEqual(callIn(['staging', 'demo', '--count'], wt).out, '2', '--count skips a directory named page.md');
  assert.ok(callIn(['staging', 'demo', '--line'], wt).out.startsWith('2 staged'), '--line skips a directory named page.md');
});

test('A scope with no staged pages prints nothing and exits 0.', () => {
  const none = callIn(['staging', 'absent', '--line'], wt);
  assert.ok(none.ok && none.out === '', 'a missing directory prints nothing');
  fs.mkdirSync(path.join(pending, 'empty'));
  fs.mkdirSync(path.join(pending, 'empty', 'only.md'));
  const empty = callIn(['staging', 'empty', '--line'], wt);
  assert.ok(empty.ok && empty.out === '', 'a directory holding no page file prints nothing');
});

test('A staging path that is a file: --line prints the could-not-read line with no count; --count reports a failure.', () => {
  fs.writeFileSync(path.join(pending, 'afile'), 'x');
  const file = callIn(['staging', 'afile', '--line'], wt);
  assert.ok(file.ok && couldNot.test(file.out) && !/\d/.test(file.out), 'a file at the path prints the could-not-read line, no count: ' + file.out);
  assert.strictEqual(file.out.split('\n').length, 1, 'one line');
  const fileCount = callIn(['staging', 'afile', '--count'], wt);
  assert.ok(!fileCount.ok && fileCount.out === '', '--count reports a read failure other than a missing directory');
});

test('An unreadable directory reads the same way (skipped where permissions do not bind, as for root).', () => {
  if (process.platform !== 'win32' && !(process.getuid && process.getuid() === 0)) {
    const locked = path.join(pending, 'locked');
    fs.mkdirSync(locked);
    fs.writeFileSync(path.join(locked, 'a.md'), PAGE);
    fs.chmodSync(locked, 0o000);
    try {
      const l = callIn(['staging', 'locked', '--line'], wt);
      assert.ok(couldNot.test(l.out) && !/\d/.test(l.out), 'an unreadable directory prints the could-not-read line: ' + l.out);
      assert.ok(!callIn(['staging', 'locked', '--count'], wt).ok, '--count reports the unreadable directory');
    } finally {
      fs.chmodSync(locked, 0o755);
    }
  }
});

test('An operator note with no frontmatter and a page with an unknown action count as none (INV-0217).', () => {
  const d = path.join(pending, 'notes');
  fs.mkdirSync(d);
  fs.writeFileSync(path.join(d, 'page.md'), PAGE);
  fs.writeFileSync(path.join(d, '_notes.md'), 'just a note\n');
  fs.writeFileSync(path.join(d, 'pub.md'), '---\ntitle: T\naction: publish\n---\n');
  assert.strictEqual(callIn(['staging', 'notes', '--count'], wt).out, '1', '--count counts the one page');
  assert.ok(callIn(['staging', 'notes', '--line'], wt).out.startsWith('1 staged'), '--line counts the one page');
  fs.rmSync(path.join(d, 'page.md'));
  const none = callIn(['staging', 'notes', '--line'], wt);
  assert.ok(none.ok && none.out === '', 'notes alone print no line');
  assert.strictEqual(callIn(['staging', 'notes', '--count'], wt).out, '0');
});

test('An unreadable .md beside a page: --count refuses naming it, --line prints the could-not-read line.', { skip: !canLock }, () => {
  const d = path.join(pending, 'unread');
  fs.mkdirSync(d);
  fs.writeFileSync(path.join(d, 'page.md'), PAGE);
  fs.writeFileSync(path.join(d, 'y.md'), PAGE);
  fs.chmodSync(path.join(d, 'y.md'), 0o000);
  const l = callIn(['staging', 'unread', '--line'], wt);
  assert.ok(couldNot.test(l.out) && !/\d/.test(l.out), 'the could-not-read line, no count: ' + l.out);
  const c = callIn(['staging', 'unread', '--count'], wt);
  assert.ok(!c.ok && c.out === '', '--count refuses');
  assert.match(c.err, /^staging: cannot read \S*[\\/]y\.md: could not be read \(/, '--count names the unreadable entry, not the directory: ' + c.err);
  assert.doesNotMatch(c.err, /cannot read .*cannot read/, 'the refusal is not wrapped twice');
});

test('Strict arguments: an unknown flag, a second positional, a missing scope, and both forms are refused.', () => {
  for (const bad of [['--line', 'x'], ['x', '--bogus'], ['x', 'y'], ['x', '--count', '--line'], ['--bogus'], ['--line']]) {
    const r = callIn(['staging', ...bad], wt);
    assert.ok(!r.ok && r.out === '', `staging refuses ${JSON.stringify(bad)} with nothing on stdout`);
  }
  assert.strictEqual(callIn(['staging', 'demo'], wt).out, dir, 'the bare form still prints the directory');
  assert.strictEqual(callIn(['--line', 'staging', 'demo'], wt).ok, false, 'a flag before the verb is no scope');
});


const SHA = 'a'.repeat(40);
const stampFile = (d) => path.join(d, '.merge-stamp');

test('--stamp writes .merge-stamp holding the sha beside a staged page and prints that it wrote it.', () => {
  const d = path.join(pending, 'stamped');
  fs.mkdirSync(d);
  fs.writeFileSync(path.join(d, 'p.md'), PAGE);
  const r = callIn(['staging', 'stamped', '--stamp', SHA], wt);
  assert.ok(r.ok, 'the stamp call exits 0');
  assert.match(r.out, /wrote/);
  assert.strictEqual(fs.readFileSync(stampFile(d), 'utf8'), SHA + '\n');
  assert.deepStrictEqual(fs.readdirSync(d).sort(), ['.merge-stamp', 'p.md'], 'no temp file is left behind');
  assert.strictEqual(callIn(['staging', 'stamped', '--count'], wt).out, '1', 'the stamp counts as no page');
});

test('--stamp accepts a 64-hex sha and overwrites an earlier stamp.', () => {
  const d = path.join(pending, 'stamped64');
  const sha256 = 'b'.repeat(64);
  fs.mkdirSync(d);
  fs.writeFileSync(path.join(d, 'p.md'), PAGE);
  fs.writeFileSync(stampFile(d), SHA + '\n');
  assert.ok(callIn(['staging', 'stamped64', '--stamp', sha256], wt).ok);
  assert.strictEqual(fs.readFileSync(stampFile(d), 'utf8'), sha256 + '\n');
});

test('--stamp refuses an unreadable .md entry, naming it, and writes nothing.', { skip: !canLock }, () => {
  const d = path.join(pending, 'stampunread');
  fs.mkdirSync(d);
  fs.writeFileSync(path.join(d, 'p.md'), PAGE);
  fs.writeFileSync(path.join(d, 'y.md'), PAGE);
  fs.chmodSync(path.join(d, 'y.md'), 0o000);
  const r = callIn(['staging', 'stampunread', '--stamp', SHA], wt);
  assert.ok(!r.ok, 'the stamp call exits non-zero');
  assert.match(r.err, /y\.md/, 'the refusal names the unreadable entry');
  assert.ok(!fs.existsSync(stampFile(d)), 'nothing written');
});

test('--stamp writes nothing for an absent directory, an empty one, and one with no staged page.', () => {
  fs.mkdirSync(path.join(pending, 'nopage'));
  fs.writeFileSync(path.join(pending, 'nopage', '_notes.md'), 'just a note\n');
  fs.mkdirSync(path.join(pending, 'stampempty'));
  for (const scope of ['stampabsent', 'stampempty', 'nopage']) {
    const r = callIn(['staging', scope, '--stamp', SHA], wt);
    assert.ok(r.ok, `${scope} exits 0`);
    assert.match(r.out, /not written/);
    assert.ok(!fs.existsSync(stampFile(path.join(pending, scope))), `${scope} holds no stamp`);
  }
  assert.ok(!fs.existsSync(path.join(pending, 'stampabsent')), 'an absent directory is not created');
});

test('--stamp refuses a sha that is not 40 or 64 hex characters, and a missing or flag-like value; nothing is written.', () => {
  const d = path.join(pending, 'refuse');
  fs.mkdirSync(d);
  fs.writeFileSync(path.join(d, 'p.md'), PAGE);
  for (const bad of [['--stamp', 'abc'], ['--stamp', '-x'], ['--stamp'], ['--stamp', 'g'.repeat(40)], ['--stamp', 'a'.repeat(41)], ['--stamp', SHA, '--count']]) {
    const r = callIn(['staging', 'refuse', ...bad], wt);
    assert.ok(!r.ok && r.out === '', `refuses ${JSON.stringify(bad)}`);
    assert.ok(!fs.existsSync(stampFile(d)), 'nothing written');
  }
});
