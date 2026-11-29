'use strict';

// Fixture repositories commit regardless of the maintainer's global git config: a global
// `commit.gpgsign` whose signer is unavailable would fail every fixture commit with status 128 (#780).
const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `fail-to-pass` verb (ADR 0134, ADR 0182): the environment a run reads, the test paths and
// the checkout it runs from, the hooks it never runs, a command that cannot start, a git that cannot put the files back or clear
// what the first run left, and a run trace that cannot take the control run line or the outcome line. Every scenario writes only inside the
// fixture's own temporary directory (root AGENTS.md, *Every shipped executable has a suite in `tests/`, named for it*).

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { f2pFixture, verif } = require('./scope-setup');


const { D, git, probe, CMD, scenario, checkout, leftover, hooked, done } = f2pFixture();
after(() => {
  done();
});

const argsProbe = 'printf "%s|" "$@" >> "$F2P_LOG"; echo >> "$F2P_LOG"\n';

let s, r;
test('The test paths come from the tip, even where the range changed the verification file itself: a file only the tip\'s test paths name stays as it is, and the command names it.', () => {
  s = scenario({
    base: { 'src.txt': 'a\n', 'spec-files/x': 'one\n', 'docs/agents/verification.md': verif('sh tests/t.sh base') },
    tip: {
      'src.txt': 'b\n',
      'spec-files/x': 'two\n',
      'docs/agents/verification.md': verif('sh tests/t.sh tip', null, '\n## Test paths\n\n- `spec-files/`\n- `tests/`\n'),
      'tests/t.sh': argsProbe + 'cat spec-files/x >> "$F2P_LOG"\ngrep -q b src.txt\n',
    },
    cmd: 'sh tests/t.sh spec-files/x',
  });
  r = s.run(s.range);
  assert.equal(r.stdout.trim(), 'outcome: fail-to-pass (control=0,put-back=1)', r.stderr);
  assert.deepEqual(s.ran(), ['spec-files/x|', 'two', 'spec-files/x|', 'two'], 'the command runs twice, and a file the tip\'s test paths name stays as it is');
});

// The command runs at the tree root.
test('The configuration is read from the tree root, whatever directory the verb runs from: a subdirectory of the scopetree finds the tip\'s `## Test paths`, where a cwd-relative read finds none.', () => {
  s = scenario({
    base: { 'src.txt': 'a\n', 'spec-files/x': 'one\n', 'docs/agents/verification.md': verif('sh tests/t.sh tip', null, '\n## Test paths\n\n- `spec-files/`\n- `tests/`\n') },
    tip: { 'src.txt': 'b\n', 'spec-files/x': 'two\n', 'tests/t.sh': argsProbe + 'cat spec-files/x >> "$F2P_LOG"\ngrep -q b src.txt\n' },
    cmd: 'sh tests/t.sh spec-files/x',
  });
  for (const sub of ['docs', 'docs/agents']) {
    fs.rmSync(s.log, { force: true });
    // An empty trace holds no control to reuse (ADR 0215), so each run runs both.
    fs.rmSync(path.join(s.root, 'trace.log'), { force: true });
    fs.rmSync(path.join(s.root, 'digest.json'), { force: true });
    r = s.run(s.range, { cwd: path.join(s.tree, sub) });
    assert.equal(r.stdout.trim(), 'outcome: fail-to-pass (control=0,put-back=1)', `a run from ${sub} runs at the tree root: ${r.stderr}`);
    assert.deepEqual(s.ran(), ['spec-files/x|', 'two', 'spec-files/x|', 'two'], `a run from ${sub} reads the configured test paths`);
  }
  // The changed-path listing is the range's whole change set as well, where the operator's git config limits `git diff` to
  // the cwd (`diff.relative`).
  git(s.repo, ['config', 'diff.relative', 'true']);
  r = s.run(s.range, { cwd: path.join(s.tree, 'docs') });
  assert.equal(r.stdout.trim(), 'outcome: fail-to-pass (control=0,put-back=1)', `a \`diff.relative\` config does not narrow the changed paths: ${r.stderr}`);
  git(s.repo, ['config', '--unset', 'diff.relative']);
});

for (const mode of ['GIT_GLOB_PATHSPECS', 'GIT_NOGLOB_PATHSPECS', 'GIT_ICASE_PATHSPECS']) {
  test(`An operator environment that sets a global pathspec mode gives the same outcome: git refuses such a mode beside the verb's \`--literal-pathspecs\`, so the verb's git calls run without it. (${mode})`, () => {
    fs.rmSync(path.join(s.root, 'trace.log'), { force: true });
    fs.rmSync(path.join(s.root, 'digest.json'), { force: true });
    r = s.run(s.range, { env: { [mode]: '1' } });
    assert.equal(r.stdout.trim(), 'outcome: fail-to-pass (control=0,put-back=1)', `a ${mode}=1 environment gives the same outcome: ${r.stderr}`);
  });
}

let before, sentinel;
test('Creating, restoring in, and removing the worktree runs no git hook, and the checkout keeps its state', () => {
  s = scenario({
    base: { 'src.txt': 'a\n', 'docs/agents/verification.md': verif(CMD, CMD) },
    tip: { 'src.txt': 'b\n', 'tests/t.sh': probe + 'grep -q b src.txt\n' },
  });
  before = [checkout(s.repo), checkout(s.tree)];
  sentinel = hooked(s);
  r = s.run(s.range);
  assert.equal(r.stdout.trim(), 'outcome: fail-to-pass (control=0,put-back=1)', r.stderr);
  assert.ok(!fs.existsSync(sentinel), 'creating, restoring in, and removing the worktree ran no hook: ' + (fs.existsSync(sentinel) ? fs.readFileSync(sentinel, 'utf8') : ''));
  assert.deepEqual(leftover(s), [], 'an outcome leaves no worktree directory');
  assert.deepEqual([checkout(s.repo), checkout(s.tree)], before, 'and the checkout keeps its HEAD, branches, index, working tree, and worktrees');
});

// The scenario above has the same base and tip, so it runs again with the shim; its earlier run left one trace line
// and two log lines.
let realGit, shim, tracedBefore;
test('An error after the worktree exists (the put-back fails) removes it too, and the checkout keeps its state.', () => {
  realGit = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  shim = path.join(D, 'bin');
  fs.mkdirSync(shim, { recursive: true });
  fs.writeFileSync(path.join(shim, 'git'), `#!/bin/sh\nfor a in "$@"; do [ "$a" = restore ] && { echo 'shim: restore refused' >&2; exit 1; }; done\nexec ${realGit} "$@"\n`, { mode: 0o755 });
  // An empty trace holds no control to reuse (ADR 0215), so the control runs.
  fs.rmSync(path.join(s.root, 'trace.log'), { force: true });
  fs.rmSync(path.join(s.root, 'digest.json'), { force: true });
  tracedBefore = s.trace();
  fs.rmSync(s.log, { force: true });
  r = s.run(s.range, { env: { PATH: shim + path.delimiter + process.env.PATH } });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /could not put the files back/);
  assert.deepEqual(s.ran(), ['docs|src.txt|tests|'], 'the control ran and the second run did not');
  assert.deepEqual(s.trace(), tracedBefore, 'an error writes no outcome line');
  assert.deepEqual(leftover(s), [], 'an error leaves no worktree directory');
  assert.deepEqual([checkout(s.repo), checkout(s.tree)], before, 'and the checkout as it was');
});

// Each starts from an empty trace.
for (const [label, shape] of [['reset', '--literal-pathspecs reset -q --hard '], ['clean', '--literal-pathspecs clean -ffdxq']]) {
  test(`A git that cannot clear what the first run left, on the exact \`reset\` or \`clean\` call the verb makes between the runs, is an error: exit 1 naming the step, no outcome line, no worktree, and the checkout as it was. (${label})`, () => {
    s = scenario({
      base: { 'src.txt': 'a\n', 'docs/agents/verification.md': verif(CMD, CMD) },
      tip: { 'src.txt': 'b\n', 'tests/t.sh': probe + 'grep -q b src.txt\n' },
    });
    before = [checkout(s.repo), checkout(s.tree)];
    const clearShim = path.join(s.dir, 'bin');
    fs.mkdirSync(clearShim);
    fs.writeFileSync(path.join(clearShim, 'git'), `#!/bin/sh\ncase "$*" in *${JSON.stringify(shape)}*) echo 'shim: ${label} refused' >&2; exit 1;; esac\nexec ${realGit} "$@"\n`, { mode: 0o755 });
    r = s.run(s.range, { env: { PATH: clearShim + path.delimiter + process.env.PATH } });
    assert.equal(r.status, 1, `a failed ${label} exits 1: ` + r.stdout + r.stderr);
    assert.match(r.stderr, new RegExp(`could not clear what the first run left: shim: ${label} refused`), `the error names the clear step (${label})`);
    assert.deepEqual(s.ran(), ['docs|src.txt|tests|'], `the control ran and the second run did not (${label})`);
    assert.deepEqual(s.trace(), [], `a failed ${label} writes no outcome line`);
    assert.deepEqual(leftover(s), [], `a failed ${label} leaves no worktree directory`);
    assert.deepEqual([checkout(s.repo), checkout(s.tree)], before, `and the checkout as it was (${label})`);
  });
}

// The verb still exits 0, prints the outcome, and warns once for each line.
test('A trace that cannot take a line after the verb\'s gates passed: each run of the command replaces `trace.log` with a directory, so the control run line and the outcome line both fail to append.', () => {
  s = scenario({
    base: { 'src.txt': 'a\n', 'docs/agents/verification.md': verif(CMD, CMD) },
    tip: { 'src.txt': 'b\n', 'tests/t.sh': probe + 'grep -q b src.txt\n' },
    cmd: `T="$F2P_DIR/repo/.superdev/scopes/demo/trace.log"; rm -f "$T"; mkdir -p "$T"; ${CMD}`,
  });
  r = s.run(s.range);
  assert.equal(r.status, 0, 'a failed append still exits 0: ' + r.stderr);
  assert.equal(r.stdout.trim(), 'outcome: fail-to-pass (control=0,put-back=1)', 'the outcome is printed');
  assert.match(r.stderr, /fail-to-pass: the control run line could not be written to the run trace/, 'the control run line failure is warned');
  assert.match(r.stderr, /fail-to-pass: the outcome line could not be written to the run trace/, 'the outcome line failure is warned');
  assert.ok(fs.statSync(path.join(s.root, 'trace.log')).isDirectory(), 'the trace the command replaced holds no line');
});

test('Run from the repository\'s main checkout, outside every run tree, the verb runs and records nothing.', () => {
  s = scenario({
    base: { 'src.txt': 'a\n', 'docs/agents/verification.md': verif(CMD, CMD) },
    tip: { 'src.txt': 'b\n', 'tests/t.sh': probe + 'grep -q b src.txt\n' },
  });
  r = s.run(s.range, { cwd: s.repo });
  assert.equal(r.stdout.trim(), 'outcome: fail-to-pass (control=0,put-back=1)', r.stderr);
  assert.deepEqual(s.trace(), [], 'no run root, no trace line');
  assert.deepEqual(fs.readdirSync(path.join(s.repo, '.superdev')), ['scopes'], 'and no worktree directory stays');
});

test('Outside a run root, in a repository that has no `.superdev/` yet and does not ignore it, the verb ignores it through the repository\'s `info/exclude`, so the checkout\'s working tree stays byte for byte as it was, and removes the empty directory it created.', () => {
  s = scenario({
    bare: true,
    base: { '.gitignore': 'node_modules/\n', 'src.txt': 'a\n', 'docs/agents/verification.md': verif(CMD, CMD) },
    tip: { 'src.txt': 'b\n', 'tests/t.sh': probe + 'grep -q b src.txt\n' },
  });
  const ignoreFile = fs.readFileSync(path.join(s.repo, '.gitignore'), 'utf8');
  r = s.run(s.range, { cwd: s.repo });
  assert.equal(r.stdout.trim(), 'outcome: fail-to-pass (control=0,put-back=1)', r.stderr);
  assert.ok(!fs.existsSync(path.join(s.repo, '.superdev')), 'the `.superdev/` directory the verb created is removed');
  assert.equal(fs.readFileSync(path.join(s.repo, '.gitignore'), 'utf8'), ignoreFile, 'the checkout\'s `.gitignore` is as it was');
  assert.equal(git(s.repo, ['status', '--porcelain=v1', '-uall']), '', 'and its working tree is clean');
  assert.match(git(s.repo, ['check-ignore', '-v', '.superdev/x']), /info\/exclude:\d+:\.superdev\/\s+\.superdev\/x$/, '`.superdev/` is ignored through `info/exclude`');
});

test('The run against the changed code resolves dependencies as the scope\'s own worktrees do: through the main checkout.', () => {
  s = scenario({
    base: { '.gitignore': '.superdev/\nnode_modules/\n', 'src.txt': 'a\n', 'docs/agents/verification.md': verif('node tests/check.js', 'node tests/check.js') },
    tip: { 'src.txt': 'b\n', 'tests/check.js': "require('dep'); process.exit(require('fs').readFileSync('src.txt', 'utf8').includes('b') ? 0 : 1);\n" },
    cmd: 'node tests/check.js',
  });
  fs.mkdirSync(path.join(s.repo, 'node_modules', 'dep'), { recursive: true });
  fs.writeFileSync(path.join(s.repo, 'node_modules', 'dep', 'index.js'), 'module.exports = 1;\n');
  r = s.run(s.range);
  assert.equal(r.stdout.trim(), 'outcome: fail-to-pass (control=0,put-back=1)', 'a module installed in the main checkout resolves from the worktree: ' + r.stderr);
});

// Inside a run root the line reaches the trace; outside one nothing is written. PATH holds one directory with a link
// to git alone.
for (const bare of [false, true]) {
  test(`A control that cannot start (here no shell on the PATH, so \`sh -c <command>\` cannot spawn) records \`unknown\` naming the start failure, in one line with no stack trace, and leaves no worktree. (${bare})`, () => {
    s = scenario({
      bare,
      base: { 'src.txt': 'a\n', 'docs/agents/verification.md': verif(CMD, CMD) },
      tip: { 'src.txt': 'b\n', 'tests/t.sh': probe },
    });
    const gitOnly = path.join(s.dir, 'git-only');
    fs.mkdirSync(gitOnly);
    fs.symlinkSync(process.env.PATH.split(path.delimiter).map((d) => path.join(d, 'git')).find((p) => fs.existsSync(p)), path.join(gitOnly, 'git'));
    r = s.run(s.range, bare ? { cwd: s.repo, env: { PATH: gitOnly } } : { env: { PATH: gitOnly } });
    const where = bare ? 'outside a run root' : 'inside a run root';
    assert.equal(r.status, 0, `${where}: a start failure is an unknown outcome: ` + r.stderr.slice(0, 2000));
    assert.equal(r.stdout.trim(), 'outcome: unknown (control=start-failed:ENOENT)', `${where}: one unknown line naming the start failure`);
    assert.doesNotMatch(r.stderr, /\n\s+at /, `${where}: no stack trace`);
    const home = bare ? path.join(s.repo, '.superdev') : s.root;
    assert.deepEqual(fs.existsSync(home) ? fs.readdirSync(home).filter((f) => f.startsWith('fail-to-pass-')) : [], [], `${where}: no worktree left`);
    if (bare) assert.ok(!fs.existsSync(home), 'outside a run root nothing is written');
    else {
      assert.deepEqual(s.trace().map((l) => l.split(' ').slice(2, 5).join(' ')), [`fail-to-pass ${s.range} unknown`], 'the trace line reads unknown');
      assert.deepEqual(s.runLines(), [], 'a control that could not start writes no run line');
    }
  });
}

// The verb starts each run as `sh -c <command>`, so a missing script only exits 127; what fails the start is the
// shell itself going missing. PATH holds one directory of links to the tools the verb and the command use, and the
// control run deletes the `sh` link, so the second spawn finds no shell (ENOENT).
test('A second run that cannot start records `unknown` naming the put-back\'s start failure, in one line with no stack trace, and leaves no worktree.', () => {
  s = scenario({
    base: { 'src.txt': 'a\n', 'docs/agents/verification.md': verif(CMD, CMD) },
    tip: { 'src.txt': 'b\n', 'tests/t.sh': probe },
    cmd: `${CMD}; rm -f "$F2P_DIR/bin/sh"`,
  });
  const bin = path.join(s.dir, 'bin');
  fs.mkdirSync(bin);
  for (const tool of ['sh', 'git', 'rm']) {
    const real = process.env.PATH.split(path.delimiter).map((d) => path.join(d, tool)).find((p) => fs.existsSync(p));
    fs.symlinkSync(real, path.join(bin, tool));
  }
  r = s.run(s.range, { env: { PATH: bin } });
  assert.equal(r.status, 0, 'a put-back start failure is an unknown outcome: ' + r.stderr.slice(0, 2000));
  assert.equal(r.stdout.trim(), 'outcome: unknown (control=0,put-back=start-failed:ENOENT)', 'one unknown line naming the put-back start failure');
  assert.doesNotMatch(r.stderr, /\n\s+at /, 'no stack trace');
  assert.deepEqual(fs.readdirSync(s.root).filter((f) => f.startsWith('fail-to-pass-')), [], 'no worktree left');
  assert.deepEqual(s.trace().map((l) => l.split(' ').slice(2, 5).join(' ')), [`fail-to-pass ${s.range} unknown`], 'the trace line reads unknown');
});
