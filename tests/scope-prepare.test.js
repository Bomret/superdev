'use strict';

// Fixture repositories commit regardless of the maintainer's global git config: a global
// `commit.gpgsign` whose signer is unavailable would fail every fixture commit with status 128 (#780).
const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `prepare <tree>` verb: it runs the prepare command a worktree's own
// `docs/agents/verification.md` states at that worktree's root (ADR 0218). Every case writes only inside its own temporary
// directory (root AGENTS.md, *Every shipped executable has a suite in `tests/`, named for it*).

const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { PROBE_LIFE_S, SPAWN_CEILING_MS, VERDICT_WINDOW_MS, spawnDecided } = require('./spawn-verdict');
const { scopePath } = require('./scope-setup');

after(() => {
  fs.rmSync(D, { recursive: true, force: true });
});

const D = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-prepare-')));
const git = (cwd, argv) => {
  const r = spawnDecided('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...argv], { cwd, encoding: 'utf8' }, 'git ' + argv[0]);
  assert.equal(r.status, 0, 'git ' + argv.join(' ') + ': ' + r.stderr);
  return r.stdout.trim();
};
const verification = (extra) => '# V\n\n```sh\ntrue\n```\n\n```sh\ntrue {paths}\n```\n' + extra;
const section = (body) => `\n## Prepare command\n\n${body}\n`;
// A worktree of `repo` on a branch of its own whose `verification.md` carries `extra`.
const worktree = (repo, name, extra) => {
  const tree = path.join(D, name);
  git(repo, ['worktree', 'add', '-q', '-b', name, tree]);
  fs.writeFileSync(path.join(tree, 'docs', 'agents', 'verification.md'), verification(extra));
  git(tree, ['commit', '-q', '-am', name]);
  return tree;
};
const prepare = (tree, o = {}) => {
  const r = spawnDecided(process.execPath, [scopePath, 'prepare', tree], { cwd: repo, encoding: 'utf8', ...o }, 'scope.js prepare');
  return r;
};

const repo = path.join(D, 'repo');
fs.mkdirSync(path.join(repo, 'docs', 'agents'), { recursive: true });
git(repo, ['init', '-q', '-b', 'main']);
// The invoking checkout states a command of its own, which no case below may run.
fs.writeFileSync(path.join(repo, 'docs', 'agents', 'verification.md'), verification(section('`echo invoking >> "$P_LOG"`')));
git(repo, ['add', '-A']);
git(repo, ['commit', '-q', '-m', 'base']);
const log = path.join(D, 'log');
const env = { ...process.env, P_LOG: log };
const logged = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean) : []);

let tree, r;
test('The named tree\'s own command runs at its root, its output on stderr and nothing on stdout.', () => {
  tree = worktree(repo, 'cmd', section('`echo "ran $(pwd)" >> "$P_LOG"; echo PREPARED-OUT; echo PREPARED-ERR >&2`'));
  r = prepare(tree, { env, cwd: path.join(repo, 'docs') });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, '', 'nothing on stdout');
  assert.match(r.stderr, /PREPARED-OUT/, "the command's stdout goes to stderr");
  assert.match(r.stderr, /PREPARED-ERR/);
  assert.deepEqual(logged(), [`ran ${tree}`], "the tree's own command ran once, at the tree root");
  fs.rmSync(log);
});

test('No section: one note naming the section and /superdev:setup, exit 0, nothing run.', () => {
  const bare = worktree(repo, 'bare', '');
  r = prepare(bare, { env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr.trim().split('\n').length, 1, 'one note: ' + r.stderr);
  assert.match(r.stderr, /## Prepare command/);
  assert.match(r.stderr, /\/superdev:setup/);
  assert.deepEqual(logged(), [], 'nothing ran');
});

test('`none`: exit 0 silently.', () => {
  r = prepare(worktree(repo, 'none', section('`none`')), { env });
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', ''], 'none prepares nothing, silently');
  assert.deepEqual(logged(), []);
});

test('A failing command exits 3, naming the command and its exit; a signal ends one the same way.', () => {
  r = prepare(worktree(repo, 'failing', section('`exit 4`')), { env });
  assert.equal(r.status, 3, r.stderr);
  assert.match(r.stderr, /`exit 4`/);
  assert.match(r.stderr, /\b4\b/);
  r = prepare(worktree(repo, 'signalled', section('`kill -TERM $$`')), { env });
  assert.equal(r.status, 3, r.stderr);
  assert.match(r.stderr, /SIGTERM/);
});

test('A command that succeeds but changes a tracked file exits 3, naming the command and the change; an untracked file it writes is no tracked change.', () => {
  r = prepare(worktree(repo, 'dirtying', section('`echo x >> docs/agents/verification.md`')), { env });
  assert.equal(r.status, 3, r.stderr);
  assert.match(r.stderr, /`echo x >> docs\/agents\/verification.md`.*tracked file/);
  r = prepare(worktree(repo, 'untracked', section('`echo x > made.txt`')), { env });
  assert.equal(r.status, 0, r.stderr);
});

let edited;
test('The rule reads what the preparation changed, not the tree\'s state after it: a tracked edit the tree already held is no change of the preparation, and a change the preparation makes on top of one still is.', () => {
  edited = (name, command) => {
    const t = worktree(repo, name, section(command));
    for (const f of ['a.txt', 'b.txt']) fs.writeFileSync(path.join(t, f), f + '\n');
    git(t, ['add', 'a.txt', 'b.txt']);
    git(t, ['commit', '-q', '-m', 'files']);
    fs.writeFileSync(path.join(t, 'a.txt'), 'edited before\n');
    return t;
  };
  r = prepare(edited('pre-edited-noop', '`true`'), { env });
  assert.equal(r.status, 0, `a tracked edit the tree already held fails no preparation: ${r.stderr}`);
  r = prepare(edited('pre-edited-other', '`echo x >> b.txt`'), { env });
  assert.equal(r.status, 3, `a preparation that changes another tracked file exits 3: ${r.stderr}`);
  assert.match(r.stderr, /changed a tracked file: b\.txt$/m, 'the message names the changed path, and only it');
  r = prepare(edited('pre-edited-same', '`echo x >> a.txt`'), { env });
  assert.equal(r.status, 3, `a preparation that changes an already-edited tracked file exits 3: ${r.stderr}`);
  assert.match(r.stderr, /changed a tracked file: a\.txt$/m, 'a further edit to an already-edited file is named');
});

test('A changed tracked file is named with each unsafe character shown as an escape.', () => {
  const tree = worktree(repo, 'pre-printed', section('`for f in c*.txt; do echo x >> "$f"; done`'));
  const file = 'c\u009b\u200bd.txt';
  fs.writeFileSync(path.join(tree, file), 'c\n');
  git(tree, ['add', file]);
  git(tree, ['commit', '-q', '-m', 'file']);
  r = prepare(tree, { env });
  assert.equal(r.status, 3, r.stderr);
  assert.match(r.stderr, /changed a tracked file: c\\u\{9b\}\\u\{200b\}d\.txt$/m);
});

test('A type change the tree already held, a file turned into a symlink, prints two chunks under one path; the change the preparation makes to a later path is still detected and named.', () => {
  const typed = worktree(repo, 'pre-typechange', section('`echo x >> z`'));
  for (const f of ['link', 'z']) fs.writeFileSync(path.join(typed, f), f + '\n');
  git(typed, ['add', 'link', 'z']);
  git(typed, ['commit', '-q', '-m', 'files']);
  fs.rmSync(path.join(typed, 'link'));
  fs.symlinkSync('z', path.join(typed, 'link'));
  fs.appendFileSync(path.join(typed, 'z'), 'pre\n');
  r = prepare(typed, { env });
  assert.equal(r.status, 3, `a change after a type-changed path exits 3: ${r.stderr}`);
  assert.match(r.stderr, /changed a tracked file: z$/m, 'the message names the changed path, and not the type-changed one');
});

test('The readings run none of the user\'s own diff programs: an external diff configured for the tree never starts.', () => {
  const n = Number(process.env.GIT_CONFIG_COUNT || 0);
  const ext = path.join(D, 'ext-diff.sh');
  fs.writeFileSync(ext, '#!/bin/sh\necho ext-diff >> "$P_LOG"\n', { mode: 0o755 });
  const extEnv = { ...env, GIT_CONFIG_COUNT: String(n + 1), [`GIT_CONFIG_KEY_${n}`]: 'diff.external', [`GIT_CONFIG_VALUE_${n}`]: ext };
  r = prepare(edited('pre-edited-ext', '`true`'), { env: extEnv });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(logged(), [], 'no external diff program ran');
});

test('A preparation that succeeded is skipped while every tracked change since is Markdown, the command is the same, and every untracked path it left is still there; any other change runs the command again.', () => {
  fs.rmSync(log, { force: true });
  const stamped = worktree(repo, 'stamped', section('`echo ran >> "$P_LOG"; mkdir -p deps; touch deps/x`'));
  const commitFile = (rel, body) => {
    fs.mkdirSync(path.dirname(path.join(stamped, rel)), { recursive: true });
    fs.writeFileSync(path.join(stamped, rel), body);
    git(stamped, ['add', '-A', '--', rel]);
    git(stamped, ['commit', '-q', '-m', rel]);
  };
  const runs = () => logged().length;
  r = prepare(stamped, { env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(runs(), 1);
  r = prepare(stamped, { env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(runs(), 1, 'an unchanged tree skips the command');
  assert.equal(r.stderr.trim().split('\n').length, 1, 'a skip prints one note: ' + r.stderr);
  assert.match(r.stderr, /^prepare: skipped `echo ran/);
  commitFile('notes.md', 'x\n');
  fs.writeFileSync(path.join(stamped, 'notes.md'), 'uncommitted\n');
  r = prepare(stamped, { env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(runs(), 1, 'Markdown changes, committed or not, skip the command');
  git(stamped, ['checkout', '-q', '--', 'notes.md']);
  commitFile('tests/a.test.js', 'x\n');
  r = prepare(stamped, { env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(runs(), 2, 'a committed test-path change runs the command again, since a command may compile tests');
  commitFile('src/a.js', 'x\n');
  r = prepare(stamped, { env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(runs(), 3, 'a committed source change runs the command again');
  fs.writeFileSync(path.join(stamped, 'src', 'a.js'), 'uncommitted\n');
  r = prepare(stamped, { env });
  assert.equal(runs(), 4, 'an uncommitted source change runs the command again');
  git(stamped, ['checkout', '-q', '--', 'src/a.js']);
  r = prepare(stamped, { env });
  assert.equal(runs(), 5, 'a preparation over a tracked edit leaves no stamp, so reverting the edit runs the command again');
  r = prepare(stamped, { env });
  assert.equal(runs(), 5, 'the clean tree is stamped again');
  fs.rmSync(path.join(stamped, 'deps'), { recursive: true });
  r = prepare(stamped, { env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(runs(), 6, 'a removed untracked path the preparation left runs the command again');
  fs.writeFileSync(path.join(stamped, 'draft.md'), 'x\n');
  r = prepare(stamped, { env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(runs(), 6, 'a new untracked Markdown file skips the command');
  fs.writeFileSync(path.join(stamped, 'src', 'b.js'), 'x\n');
  r = prepare(stamped, { env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(runs(), 7, 'a new untracked source file runs the command again');
  fs.rmSync(path.join(stamped, 'src', 'b.js'));
  fs.rmSync(path.join(stamped, 'draft.md'));
  r = prepare(stamped, { env });
  assert.equal(runs(), 8, 'the removed file the stamp recorded runs the command again');
  fs.writeFileSync(path.join(stamped, 'deps', 'y.js'), 'x\n');
  r = prepare(stamped, { env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(runs(), 9, 'a new file inside an untracked directory the stamp recorded runs the command again');
  fs.rmSync(path.join(stamped, 'deps', 'y.js'));
  fs.writeFileSync(path.join(stamped, 'docs', 'agents', 'verification.md'), verification(section('`echo again >> "$P_LOG"`')));
  git(stamped, ['commit', '-q', '-am', 'command']);
  r = prepare(stamped, { env });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(logged().slice(-1), ['again'], 'a changed command runs, though verification.md is Markdown');
  // A failing preparation leaves no stamp, so the next call runs the command again.
  const flaky = worktree(repo, 'flaky', section(`\`echo try >> "$P_LOG"; test -e "${path.join(D, 'flaky-ok')}"\``));
  r = prepare(flaky, { env });
  assert.equal(r.status, 3, r.stderr);
  fs.writeFileSync(path.join(D, 'flaky-ok'), '');
  r = prepare(flaky, { env });
  assert.equal(r.status, 0, r.stderr);
  r = prepare(flaky, { env });
  assert.equal(logged().filter((l) => l === 'try').length, 2, 'the call after a failure ran; the one after a success skipped');
  fs.rmSync(log);
});

let plain, other;
test('Refused with exit 1: a path that does not exist, a directory that is no worktree, a subdirectory of a worktree, and a worktree of another repository.', () => {
  plain = path.join(D, 'plain');
  fs.mkdirSync(plain);
  other = path.join(D, 'other');
  fs.mkdirSync(other);
  git(other, ['init', '-q', '-b', 'main']);
  for (const [label, target] of [['a missing path', path.join(D, 'missing')], ['a plain directory', plain], ['a subdirectory', path.join(tree, 'docs')], ['another repository', other]]) {
    r = prepare(target, { env });
    assert.equal(r.status, 1, `${label}: ${r.stderr}`);
    assert.match(r.stderr, /^prepare: /, `${label}: one refusal line`);
  }
  assert.deepEqual(logged(), [], 'no refusal ran anything');
});

let nlTree, fragment;
test('A working tree whose path holds a newline is accepted and prepared at its root; the directory named by the part of that path before the newline is no working tree, so it is refused and nothing runs in it.', () => {
  nlTree = path.join(D, 'nl\nfrag');
  git(repo, ['worktree', 'add', '-q', '-b', 'nl', nlTree]);
  fs.writeFileSync(path.join(nlTree, 'docs', 'agents', 'verification.md'), verification(section('`echo "nl ran" >> "$P_LOG"`')));
  git(nlTree, ['commit', '-q', '-am', 'nl']);
  fragment = path.join(D, 'nl');
  fs.mkdirSync(path.join(fragment, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(fragment, 'docs', 'agents', 'verification.md'), verification(section('`echo "fragment ran" >> "$P_LOG"`')));
  r = prepare(fragment, { env });
  assert.equal(r.status, 1, `the fragment before the newline is refused: ${r.stderr}`);
  assert.match(r.stderr, /is no working tree of this repository/);
  assert.deepEqual(logged(), [], 'nothing ran in the fragment');
  r = prepare(nlTree, { env });
  assert.equal(r.status, 0, `a working tree whose path holds a newline is accepted: ${r.stderr}`);
  assert.deepEqual(logged(), ['nl ran'], "the newline tree's own command ran");
  fs.rmSync(log);
});

test('A listing git cannot produce, from a directory outside any repository, keeps its refusal.', () => {
  r = prepare(nlTree, { env: { ...env, GIT_CEILING_DIRECTORIES: D }, cwd: plain });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /^prepare: git could not list the working trees of this repository$/m);
  assert.deepEqual(logged(), [], 'nothing ran when the listing failed');
});

test('An interrupt ends every process the command started.', () => {
  const pid = path.join(D, 'pid');
  const mark = path.join(D, 'mark');
  // The verb's end and the `gone` poll are verdict windows (VERDICT_WINDOW_MS) shorter than the child's life (PROBE_LIFE_S), so a leaked child fails the case.
  const hang = worktree(repo, 'hang', section(`\`sleep ${PROBE_LIFE_S} & echo $! > "${pid}"; touch "${mark}"; wait\``));
  const driver = spawnDecided('bash', ['-c', `node "${scopePath}" prepare "${hang}" 2>/dev/null & V=$!; for i in $(seq ${SPAWN_CEILING_MS / 50}); do [ -e "${mark}" ] && break; sleep 0.05; done; kill -TERM $V; for i in $(seq ${VERDICT_WINDOW_MS / 100}); do kill -0 $V 2>/dev/null || break; sleep 0.1; done; kill -0 $V 2>/dev/null && { kill -9 $V $(cat "${pid}") 2>/dev/null; echo alive; exit 0; }; wait $V; echo "status $?"; for i in $(seq ${VERDICT_WINDOW_MS / 100}); do kill -0 $(cat "${pid}") 2>/dev/null || { echo gone; exit 0; }; sleep 0.1; done; kill -9 $(cat "${pid}"); echo alive`], { cwd: repo, encoding: 'utf8' }, 'the interrupt driver');
  assert.match(driver.stdout, /status 143/, 'the verb exits 128 plus the signal: ' + driver.stdout + driver.stderr);
  assert.equal(driver.stdout.trim().split('\n').pop(), 'gone', "the command's background child is ended");
});

test('`scope.js help` lists the verb.', () => {
  const help = spawnDecided(process.execPath, [scopePath, '--help'], { encoding: 'utf8' }, 'scope.js --help');
  assert.match(help.stdout, /^ {2}prepare <tree>/m);
});

test('The command the verification document states prints with no control or invisible character.', () => {
  const failing = worktree(repo, 'printed', section('`false # a\u009b\u200bb`'));
  r = prepare(failing, { env });
  assert.match(r.stderr, /^prepare: `false # a\\u\{9b\}\\u\{200b\}b` did not succeed: /m);
});
