'use strict';

// Suite for `scope.js branch delete` (ADR 0274, INV-0204, INV-0203, INV-0009): how the verb deletes a run's scope
// branch that base contains, locally, as its remote-tracking ref, and on the remote, leased on the tip it tested, and the
// run's integration branch with it (ADR 0354).
// Real git repositories and a real bare remote throughout. The repository and its remote are built once into a
// template and copied for each case.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { scopePath, writeOperatorConfig } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');
const { verbBranchDelete } = require('../plugin/lib/branch-delete.js');
const { declineWithReason } = require('./proc-receive-hook');

after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const BRANCH = 'feat/delete-me';
const made = [];

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function tmp(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  made.push(dir);
  return dir;
}

function commit(repo, file, body, msg) {
  fs.writeFileSync(path.join(repo, file), body);
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', msg], repo);
  return git(['rev-parse', 'HEAD'], repo);
}

// `main` and the scope branch both on a bare `origin`, the branch's work squash-merged into `main`, so base contains
// the branch by its tree and not by ancestry.
const template = templateOnce((dir) => {
  const repo = path.join(dir, 'repo');
  const origin = path.join(dir, 'origin');
  fs.mkdirSync(repo);
  fs.mkdirSync(origin);
  git(['init', '-q', '--bare', '-b', 'main'], origin);
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 'test@example.com'], repo);
  git(['config', 'user.name', 'test'], repo);
  git(['config', 'maintenance.auto', 'false'], repo);
  commit(repo, 'README.md', 'x\n', 'init');
  git(['remote', 'add', 'origin', origin], repo);
  git(['checkout', '-q', '-b', BRANCH], repo);
  commit(repo, 'design.md', 'plan\n', 'docs: plan');
  git(['checkout', '-q', 'main'], repo);
  git(['merge', '-q', '--squash', BRANCH], repo);
  git(['commit', '-q', '-m', 'docs: plan (#1)'], repo);
  git(['push', '-q', 'origin', 'main', BRANCH], repo);
}, 'scope-branch-delete-template-');

function fixture({ ledger = `# Ledger — delete-me\n\n**Stage:** shipped\n**Branch:** ${BRANCH}\n` } = {}) {
  const copy = copyFixture(template(), 'scope-branch-delete-');
  made.push(copy);
  const repo = path.join(copy, 'repo');
  const origin = path.join(copy, 'origin');
  git(['remote', 'set-url', 'origin', origin], repo);
  const root = tmp('scope-branch-delete-root-');
  if (ledger !== null) fs.writeFileSync(path.join(root, 'ledger.md'), ledger);
  return { repo, origin, root };
}

function del(f, extra = ['--remote', 'origin'], env = {}) {
  const result = spawnDecided(
    process.execPath,
    [scopePath, 'branch', 'delete', '--root', f.root, '--base', 'main', ...extra],
    { cwd: f.repo, encoding: 'utf8', env: { ...process.env, ...env } }
  , 'scope.js branch delete');
  const lines = {};
  for (const l of result.stdout.split('\n')) {
    const [ref, word] = l.split(' ');
    if (['local', 'tracking', 'remote'].includes(ref)) lines[ref] = { word, line: l };
  }
  return { status: result.status, out: result.stdout, err: result.stderr, lines };
}

const refAt = (repo, ref) => {
  const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', ref], { cwd: repo, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};
const localTip = (f) => refAt(f.repo, `refs/heads/${BRANCH}`);
const trackingTip = (f, remote = 'origin') => refAt(f.repo, `refs/remotes/${remote}/${BRANCH}`);
const remoteTip = (f) => refAt(f.origin, `refs/heads/${BRANCH}`);
const allRefs = (f) => [localTip(f), trackingTip(f), remoteTip(f)];

// A git on PATH that runs `action` before it forwards the call, for each call named by `name`.
const fakeGit = (name, action) => {
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = tmp('scope-branch-delete-bin-');
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\nif [ "$1" = ${name} ]; then ${action}; fi\nexec '${realGit}' "$@"\n`);
  fs.chmodSync(path.join(bin, 'git'), 0o755);
  return { PATH: `${bin}${path.delimiter}${process.env.PATH}` };
};

// A branch that carries one commit base does not hold.
const notContained = (f) => {
  git(['checkout', '-q', BRANCH], f.repo);
  commit(f.repo, 'extra.md', 'more\n', 'docs: more');
  git(['checkout', '-q', 'main'], f.repo);
};

test('#module: the verb\'s module exports the entry `scope.js branch delete` calls.', () => {
  assert.strictEqual(typeof verbBranchDelete, 'function', 'lib/branch-delete.js exports verbBranchDelete');
});

// The remote comes from the `Remote:` value of code-management.md, with no `--remote` given.
test('#contained: a contained branch with a configured remote: every ref is gone, every line reads deleted, exit 0.', () => {
  const f = fixture();
  fs.mkdirSync(path.join(f.repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'), '- **Remote:** `origin`. Confirm with `git remote -v`.\n');
  const r = del(f, []);
  assert.strictEqual(r.status, 0, `exits 0: ${r.out} ${r.err}`);
  for (const ref of ['local', 'tracking', 'remote']) assert.strictEqual(r.lines[ref] && r.lines[ref].word, 'deleted', `${ref} reads deleted: ${r.out}`);
  assert.deepStrictEqual(allRefs(f), [null, null, null], 'the local ref, the tracking ref, and the remote branch are gone');
  assert.notStrictEqual(refAt(f.origin, 'refs/heads/main'), null, 'the remote base stays');
});

test('#remote-gone: a remote already gone reads deleted — the host deleted the branch on merge; its line reads gone, exit 0.', () => {
  const f = fixture();
  git(['branch', '-q', '-D', BRANCH], f.origin);
  const r = del(f);
  assert.strictEqual(r.status, 0, `exits 0: ${r.out} ${r.err}`);
  assert.strictEqual(r.lines.remote.word, 'gone', `the remote line reads gone: ${r.out}`);
  assert.strictEqual(r.lines.local.word, 'deleted', `the local line reads deleted: ${r.out}`);
  assert.strictEqual(r.lines.tracking.word, 'deleted', `the tracking line reads deleted: ${r.out}`);
  assert.deepStrictEqual(allRefs(f), [null, null, null], 'no ref is left');
});

test('#moved-remote: a remote moved past the tested tip is kept — its commits stay, its line names both tips, exit 4.', () => {
  const f = fixture();
  const tested = localTip(f);
  git(['checkout', '-q', BRANCH], f.repo);
  const moved = commit(f.repo, 'late.md', 'late\n', 'docs: late');
  git(['reset', '-q', '--hard', tested], f.repo);
  git(['checkout', '-q', 'main'], f.repo);
  git(['push', '-q', 'origin', `${moved}:refs/heads/${BRANCH}`], f.repo);
  git(['update-ref', `refs/remotes/origin/${BRANCH}`, tested], f.repo);
  const r = del(f);
  assert.strictEqual(r.status, 4, `exits 4: ${r.out} ${r.err}`);
  assert.strictEqual(r.lines.remote.word, 'kept-moved', `the remote line reads kept-moved: ${r.out}`);
  assert.ok(r.lines.remote.line.includes(tested) && r.lines.remote.line.includes(moved), `names both tips: ${r.out}`);
  assert.match(r.out, /git push/, `names the command to run by hand: ${r.out}`);
  assert.strictEqual(remoteTip(f), moved, 'the remote keeps its commits');
  assert.strictEqual(trackingTip(f), tested, 'the tracking ref stays beside the kept remote branch');
});

test('#lease-rejected: a remote that moves between the read and the push rejects the lease, which reads kept-moved.', () => {
  const f = fixture();
  git(['checkout', '-q', BRANCH], f.repo);
  const moved = commit(f.repo, 'race.md', 'race\n', 'docs: race');
  git(['reset', '-q', '--hard', 'HEAD~1'], f.repo);
  git(['checkout', '-q', 'main'], f.repo);
  git(['push', '-q', 'origin', `${moved}:refs/heads/moved-later`], f.repo);
  const r = del(f, ['--remote', 'origin'], fakeGit('push', `git --git-dir='${f.origin}' update-ref refs/heads/${BRANCH} ${moved}`));
  assert.strictEqual(r.status, 4, `exits 4: ${r.out} ${r.err}`);
  assert.strictEqual(r.lines.remote.word, 'kept-moved', `a rejected lease reads kept-moved: ${r.out}`);
  assert.strictEqual(remoteTip(f), moved, 'the remote keeps its commits');
});

test('#hook-declined: a remote whose pre-receive hook declines the delete reads failed and quotes the `! [remote rejected]` line, never kept-moved, also when the hook prints git\'s lease-rejection lines: only git\'s own lease rejection reads moved.', () => {
  const f = fixture();
  const before = remoteTip(f);
  const hook = path.join(f.origin, 'hooks', 'pre-receive');
  fs.mkdirSync(path.dirname(hook), { recursive: true });
  fs.writeFileSync(hook, `#!/bin/sh\necho "protected branch" >&2\necho " ! [rejected] x -> refs/heads/${BRANCH} (stale info)" >&2\necho " ! [rejected] x -> refs/heads/${BRANCH} (fetch first)" >&2\necho "declined  ! [rejected] x -> refs/heads/${BRANCH} (stale info)" >&2\nexit 1\n`);
  fs.chmodSync(hook, 0o755);
  const r = del(f);
  assert.strictEqual(r.status, 4, `exits 4: ${r.out} ${r.err}`);
  assert.strictEqual(r.lines.remote.word, 'failed', `a declined push reads failed: ${r.out}`);
  assert.ok(r.lines.remote.line.includes(`: ! [remote rejected] ${BRANCH} (pre-receive hook declined); run by hand`), `quotes the remote's refusal: ${r.out}`);
  assert.strictEqual(remoteTip(f), before, 'the remote branch stays');
});

for (const [tag, brk] of [['newline', '\n'], ['carriage-return', '\r']]) {
  test(`#forged-lease-${tag}: a remote whose rejection reason breaks its line with a ${tag} and forges git's lease-rejection line reads failed, never kept-moved, and quotes git's own remote-rejected line (INV-0216).`, () => {
    const f = fixture();
    const before = remoteTip(f);
    declineWithReason(f.origin, `x${brk} ! [rejected] refs/heads/${BRANCH} (stale info)`);
    const r = del(f);
    assert.strictEqual(r.status, 4, `exits 4: ${r.out} ${r.err}`);
    assert.strictEqual(r.lines.remote.word, 'failed', `a declined delete reads failed: ${r.out}`);
    assert.match(r.lines.remote.line, /: ! \[remote rejected\] .*\(x; run by hand/, `quotes git's own remote-rejected line: ${r.out}`);
    assert.strictEqual(remoteTip(f), before, 'the remote branch stays');
    assert.strictEqual(trackingTip(f), before, 'the tracking ref stays beside the kept remote branch');
  });
}

test('#declined-credential-reason: a declined delete whose reason names a credential failure reads failed, never credential-rejected.', () => {
  const f = fixture();
  declineWithReason(f.origin, 'Authentication failed for you');
  const r = del(f);
  assert.strictEqual(r.status, 4, `exits 4: ${r.out} ${r.err}`);
  assert.strictEqual(r.lines.remote.word, 'failed', `a declined delete reads failed: ${r.out}`);
});

test('#remote-text-credential: a failed delete whose `remote:` line names a credential failure, under a status line other than `! [remote rejected]`, reads failed (INV-0216).', () => {
  const f = fixture();
  const stderr = `remote: Authentication failed for you\\nTo origin\\n ! [remote failure]   ${BRANCH} (remote failed to report status)\\nerror: failed to push some refs\\n`;
  const r = del(f, ['--remote', 'origin'], fakeGit('push', `printf '${stderr}' >&2; exit 1`));
  assert.strictEqual(r.status, 4, `exits 4: ${r.out} ${r.err}`);
  assert.strictEqual(r.lines.remote.word, 'failed', `remote text decides no credential rejection: ${r.out}`);
});

test('#not-contained: a not-contained branch deletes nothing; the verdict is printed, exit 3 (INV-0204).', () => {
  const f = fixture();
  notContained(f);
  const before = allRefs(f);
  const r = del(f);
  assert.strictEqual(r.status, 3, `exits 3: ${r.out} ${r.err}`);
  assert.match(r.out, /^not-contained/, `prints the verdict: ${r.out}`);
  assert.deepStrictEqual(allRefs(f), before, 'no ref is deleted');
});

test('#undecidable: a not-contained answer whose refetch of base failed is undecided; it deletes nothing, exit 3.', () => {
  const f = fixture();
  notContained(f);
  const before = allRefs(f);
  git(['remote', 'set-url', 'origin', path.join(f.origin, 'gone')], f.repo);
  const r = del(f);
  assert.strictEqual(r.status, 3, `exits 3: ${r.out} ${r.err}`);
  assert.match(r.out, /refetch failed/, `marks the refetch: ${r.out}`);
  assert.deepStrictEqual(allRefs(f), before, 'no ref is deleted');
});

test('#nothing-to-judge: neither the local ref nor the remote\'s tracking ref is present: nothing deleted, exit 3.', () => {
  const f = fixture();
  git(['branch', '-q', '-D', BRANCH], f.repo);
  git(['update-ref', '-d', `refs/remotes/origin/${BRANCH}`], f.repo);
  const r = del(f);
  assert.strictEqual(r.status, 3, `exits 3: ${r.out} ${r.err}`);
  assert.notStrictEqual(remoteTip(f), null, 'the remote branch stays');
});

for (const [branch, base] of [['main', 'main'], ['main', 'refs/heads/main'], ['refs/heads/main', 'main'], ['origin/main', 'main'], ['main', 'origin/main'], ['main', 'heads/main'], ['main', 'remotes/origin/main'], ['main', 'upstream/main'], ['Main', 'main']]) {
  test(`#base-guard: a ledger branch naming the base, in any spelling, refuses with exit 1 and deletes nothing. (${branch} on ${base})`, () => {
    const f = fixture({ ledger: `# Ledger\n\n**Branch:** ${branch}\n` });
    git(['remote', 'add', 'upstream', f.origin], f.repo);
    const r = spawnDecided(process.execPath, [scopePath, 'branch', 'delete', '--root', f.root, '--base', base, '--remote', 'origin'], { cwd: f.repo, encoding: 'utf8' }, 'scope.js branch delete');
    assert.strictEqual(r.status, 1, `branch ${branch} against base ${base} refuses: ${r.stdout} ${r.stderr}`);
    assert.match(r.stderr, /base/, `names the base: ${r.stderr}`);
    assert.notStrictEqual(refAt(f.repo, 'refs/heads/main'), null, 'the local base stays');
    assert.notStrictEqual(refAt(f.origin, 'refs/heads/main'), null, 'the remote base stays');
  });
}

test('#base-other-remote: a base spelled with another configured remote\'s prefix names its remote-tracking ref, so a contained branch is deleted.', () => {
  const f = fixture();
  git(['remote', 'add', 'upstream', f.origin], f.repo);
  git(['fetch', '-q', 'upstream'], f.repo);
  const r = spawnDecided(process.execPath, [scopePath, 'branch', 'delete', '--root', f.root, '--base', 'upstream/main', '--remote', 'origin'], { cwd: f.repo, encoding: 'utf8' }, 'scope.js branch delete');
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^contained /, r.stdout);
  assert.deepStrictEqual(allRefs(f), [null, null, null], r.stdout);
});

test('#base-other-remote-no-refetch: a base with another configured remote\'s prefix is asked of no remote, for the scope branch and the integration branch.', () => {
  const f = fixture();
  git(['remote', 'add', 'upstream', f.origin], f.repo);
  git(['fetch', '-q', 'upstream'], f.repo);
  const run = () => spawnDecided(process.execPath, [scopePath, 'branch', 'delete', '--root', f.root, '--base', 'upstream/main', '--remote', 'origin'], { cwd: f.repo, encoding: 'utf8' }, 'scope.js branch delete');
  const integration = `integration/${path.basename(f.root)}`;
  git(['checkout', '-q', '-b', integration], f.repo);
  commit(f.repo, 'open.md', 'open\n', 'docs: open');
  git(['checkout', '-q', 'main'], f.repo);
  const kept = run();
  assert.match(kept.stdout, new RegExp(`^not-contained ${integration} `, 'm'), kept.stdout + kept.stderr);
  assert.doesNotMatch(kept.stdout, /refetch/, kept.stdout);
  git(['branch', BRANCH, integration], f.repo);
  const scope = run();
  assert.match(scope.stdout, new RegExp(`^not-contained ${BRANCH} `), scope.stdout + scope.stderr);
  assert.doesNotMatch(scope.stdout, /refetch/, scope.stdout);
});

// The ledger branch and the base name no ref, so nothing is deleted; the remote names no repository, so the remote
// branch and its tracking ref stay, and only the contained local ref goes. The base stays in every case.
for (const [label, branch, extra, kept] of [
  ['a ledger branch --upload-pack=x', '--upload-pack=x', ['--base', 'main', '--remote', 'origin'], allRefs],
  ['a ledger branch -D', '-D', ['--base', 'main', '--remote', 'origin'], allRefs],
  ['a --remote --foo', BRANCH, ['--base', 'main', '--remote', '--foo'], (f) => [trackingTip(f), remoteTip(f)]],
  ['a --base --foo', BRANCH, ['--base', '--foo', '--remote', 'origin'], allRefs],
]) {
  test(`#option-shaped: an option-shaped ledger branch, remote, or base reaches git as a name, never as an option. (${label})`, () => {
    const f = fixture({ ledger: `# Ledger\n\n**Branch:** ${branch}\n` });
    const before = kept(f);
    const r = spawnDecided(process.execPath, [scopePath, 'branch', 'delete', '--root', f.root, ...extra], { cwd: f.repo, encoding: 'utf8' }, 'scope.js branch delete');
    assert.notStrictEqual(r.status, 0, `${label} exits nonzero: ${r.stdout} ${r.stderr}`);
    assert.deepStrictEqual(kept(f), before, `${label} deletes no ref past the contained local one: ${r.stdout}`);
    assert.notStrictEqual(refAt(f.repo, 'refs/heads/main'), null, `${label} keeps the local base`);
    assert.notStrictEqual(refAt(f.origin, 'refs/heads/main'), null, `${label} keeps the remote base`);
  });
}

test('#local-gone: a local branch deleted by hand: the resolved remote\'s tracking ref is judged and the remote delete is leased on its tip; a tracking ref of another remote, here one base does not contain, is never judged.', () => {
  const f = fixture();
  const tested = localTip(f);
  notContained(f);
  const foreign = localTip(f);
  git(['remote', 'add', 'aaa', f.origin], f.repo);
  git(['update-ref', `refs/remotes/aaa/${BRANCH}`, foreign], f.repo);
  git(['branch', '-q', '-D', BRANCH], f.repo);
  const r = del(f);
  assert.strictEqual(r.status, 0, `exits 0: ${r.out} ${r.err}`);
  assert.strictEqual(r.lines.local.word, 'gone', `the local line reads gone: ${r.out}`);
  assert.strictEqual(r.lines.tracking.word, 'deleted', `the tracking line reads deleted: ${r.out}`);
  assert.strictEqual(r.lines.remote.word, 'deleted', `the remote line reads deleted: ${r.out}`);
  assert.ok(r.out.includes(tested), `names the tested tip: ${r.out}`);
  assert.strictEqual(remoteTip(f), null, 'the remote branch is gone');
  assert.strictEqual(trackingTip(f, 'aaa'), foreign, 'the other remote\'s tracking ref is left to the prune');
});

test('#fallback-ancestor: a `contained` verdict carrying `fallback ancestor` deletes as any contained verdict does.', () => {
  const f = fixture();
  git(['branch', '-q', '-f', BRANCH, 'main'], f.repo);
  git(['push', '-q', '-f', 'origin', BRANCH], f.repo);
  const r = del(f, ['--remote', 'origin'], fakeGit('merge-tree', 'if [ "$2" = "--write-tree" ]; then exit 129; fi'));
  assert.strictEqual(r.status, 0, `exits 0: ${r.out} ${r.err}`);
  assert.match(r.out, /fallback ancestor/, `marks the fallback: ${r.out}`);
  assert.deepStrictEqual(allRefs(f), [null, null, null], 'every ref is gone');
});

test('#no-branch-line: a ledger without a `**Branch:**` line refuses with exit 1 and deletes nothing.', () => {
  const f = fixture({ ledger: '# Ledger\n\n**Stage:** shipped\n' });
  const before = allRefs(f);
  const r = del(f);
  assert.strictEqual(r.status, 1, `exits 1: ${r.out} ${r.err}`);
  assert.match(r.err, /Branch/, `names the missing line: ${r.err}`);
  assert.deepStrictEqual(allRefs(f), before, 'no ref is deleted');
});

test('#no-remote: no `--remote` deletes the local ref alone — with no configured `Remote:` either, no fetch, ls-remote, or push runs, and the remote line reads not-reached (INV-0203).', () => {
  const f = fixture();
  const log = path.join(tmp('scope-branch-delete-log-'), 'calls');
  const r = del(f, [], fakeGit('"$1"', `case "$1" in fetch|push|ls-remote) echo "$1" >> '${log}';; esac`));
  assert.strictEqual(r.status, 0, `exits 0: ${r.out} ${r.err}`);
  assert.strictEqual(r.lines.local.word, 'deleted', `the local line reads deleted: ${r.out}`);
  assert.strictEqual(r.lines.remote.word, 'not-reached', `the remote line reads not-reached: ${r.out}`);
  assert.strictEqual(localTip(f), null, 'the local ref is gone');
  assert.notStrictEqual(remoteTip(f), null, 'the remote branch stays');
  assert.strictEqual(fs.existsSync(log), false, `no network call ran: ${fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''}`);
});

test('#checked-out: a branch a worktree still holds reads kept-checked-out with git\'s reason and the hand command; nothing is forced.', () => {
  const f = fixture();
  const wt = path.join(tmp('scope-branch-delete-wt-'), 'tree');
  git(['worktree', 'add', '-q', wt, BRANCH], f.repo);
  const r = del(f);
  assert.strictEqual(r.status, 4, `exits 4: ${r.out} ${r.err}`);
  assert.strictEqual(r.lines.local.word, 'kept-checked-out', `the local line reads kept-checked-out: ${r.out}`);
  assert.match(r.out, new RegExp(`git branch -D ${BRANCH}`), `names the command to run by hand: ${r.out}`);
  assert.notStrictEqual(localTip(f), null, 'the local ref stays');
});

// A remote the verb cannot reach: the remote line names its outcome and the hand command, never deleted, exit 4. The
// tracking ref stays as the clone's pointer to the surviving remote branch.
const unreached = (label, f, word, env) => {
  const before = remoteTip(f);
  const tracking = trackingTip(f);
  const r = del(f, ['--remote', 'origin'], env);
  assert.strictEqual(r.status, 4, `${label} exits 4: ${r.out} ${r.err}`);
  assert.strictEqual(r.lines.remote.word, word, `${label} reads ${word}: ${r.out}`);
  assert.match(r.lines.remote.line, /git push/, `${label} names the command to run by hand: ${r.out}`);
  assert.strictEqual(remoteTip(f), before, `${label} deletes no remote branch`);
  assert.strictEqual(trackingTip(f), tracking, `${label} keeps the tracking ref: ${r.out}`);
  assert.strictEqual(r.lines.tracking.word, 'not-reached', `${label} reads the tracking line not-reached: ${r.out}`);
  return r;
};

test('#unreachable: the remote\'s URL names no repository.', () => {
  const f = fixture();
  const realOrigin = f.origin;
  git(['remote', 'set-url', 'origin', path.join(f.origin, 'gone')], f.repo);
  unreached('an unreachable remote', { ...f, origin: realOrigin }, 'failed');
});

test('#credential-rejected: a host that rejects the credential.', () => {
  const f = fixture();
  unreached('a rejected credential', f, 'credential-rejected', fakeGit('ls-remote', `echo "fatal: Authentication failed for 'https://example.invalid/r.git/'" >&2; exit 128`));
});

test('#timed-out: an upload-pack that stalls past the verb\'s own bound; the killed call carries no verdict.', () => {
  const f = fixture();
  git(['config', 'remote.origin.uploadpack', 'sleep 3;'], f.repo);
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: 500 } });
  const r = unreached('a call its bound ended', f, 'timed-out');
  assert.match(r.lines.remote.line, /code-host\.pushTimeoutMs/, `names the key that sets the bound: ${r.out}`);
});

test('#read-verb: `branch --root` prints the verdict it printed before, and `branch --root delete` reads `delete` as the root path.', () => {
  const f = fixture();
  const run = (args) => {
    const r = spawnDecided(process.execPath, [scopePath, 'branch', ...args], { cwd: f.repo, encoding: 'utf8' }, 'scope.js branch ' + args.join(' '));
    return r;
  };
  const read = run(['--root', f.root]);
  assert.strictEqual(read.status, 0, `the read exits 0: ${read.stderr}`);
  assert.strictEqual(read.stdout.trim(), `ledger ${BRANCH}`, `prints the ledger verdict: ${read.stdout}`);
  const asRoot = run(['--root', 'delete']);
  assert.strictEqual(asRoot.status, 1, `delete as the root path refuses: ${asRoot.stdout}`);
  assert.match(asRoot.stderr, /delete" is not a directory/, `names delete as the root: ${asRoot.stderr}`);
  assert.notStrictEqual(localTip(f), null, 'nothing is deleted');
});

// The run's integration branch, in both places. The scope branch took it in and then rewrote its file, and base holds the
// scope branch squashed, so only the scope branch's history shows that base holds the integration branch's work.
function integrated(f) {
  const name = `integration/${path.basename(f.root)}`;
  git(['checkout', '-q', '-b', name, BRANCH], f.repo);
  const at = commit(f.repo, 'batch.md', 'first\n', 'feat: batch');
  git(['checkout', '-q', BRANCH], f.repo);
  git(['merge', '-q', '--no-ff', '-m', `feat: merge ${name}`, name], f.repo);
  commit(f.repo, 'batch.md', 'second\n', 'fix: batch');
  git(['checkout', '-q', 'main'], f.repo);
  git(['merge', '-q', '--squash', BRANCH], f.repo);
  git(['commit', '-q', '-m', 'feat: batch (#2)'], f.repo);
  git(['push', '-q', 'origin', 'main', BRANCH, name], f.repo);
  const places = () => [refAt(f.repo, `refs/heads/${name}`), refAt(f.repo, `refs/remotes/origin/${name}`), refAt(f.origin, `refs/heads/${name}`)];
  return { name, at, places };
}

for (const where of ['both places', 'the remote alone']) {
  test(`#integration-deleted: the integration branch, in ${where}, goes together with the scope branch.`, () => {
    const f = fixture();
    const { name, places } = integrated(f);
    if (where === 'the remote alone') {
      git(['branch', '-q', '-D', name], f.repo);
      git(['update-ref', '-d', `refs/remotes/origin/${name}`], f.repo);
    }
    const r = del(f);
    assert.strictEqual(r.status, 0, `exits 0: ${r.out} ${r.err}`);
    assert.match(r.out, new RegExp(`^contained ${name} `, 'm'), r.out);
    assert.deepStrictEqual([...allRefs(f), ...places()], [null, null, null, null, null, null], r.out);
  });
}

test('#integration-uncontained: an integration branch holding a commit base lacks is kept in both places and named with its tip, exit 4, and the scope branch goes.', () => {
  const f = fixture();
  const { name, places } = integrated(f);
  git(['checkout', '-q', name], f.repo);
  const tip = commit(f.repo, 'late.md', 'late\n', 'feat: late batch');
  git(['checkout', '-q', 'main'], f.repo);
  git(['push', '-q', 'origin', name], f.repo);
  const r = del(f);
  assert.strictEqual(r.status, 4, `exits 4: ${r.out} ${r.err}`);
  assert.match(r.out, new RegExp(`^not-contained ${name} ${tip}$`, 'm'), r.out);
  assert.deepStrictEqual(places(), [tip, tip, tip], 'the integration branch stays');
  assert.deepStrictEqual(allRefs(f), [null, null, null], 'the scope branch goes');
});

test('#integration-taken-back: an integration branch only the remote names, at a tip that takes its own work back, is kept.', () => {
  const f = fixture();
  const { name, places } = integrated(f);
  git(['checkout', '-q', name], f.repo);
  git(['revert', '--no-edit', 'HEAD'], f.repo);
  const theirs = refAt(f.repo, `refs/heads/${name}`);
  git(['push', '-q', 'origin', name], f.repo);
  git(['checkout', '-q', 'main'], f.repo);
  git(['branch', '-q', '-D', name], f.repo);
  const r = del(f);
  assert.strictEqual(r.status, 4, `exits 4: ${r.out} ${r.err}`);
  assert.match(r.out, new RegExp(`^not-contained ${name} ${theirs}$`, 'm'), r.out);
  assert.strictEqual(places()[2], theirs, 'the remote keeps its tip');
});

test('#integration-moved: a remote integration branch past the tested tip is kept, and named.', () => {
  const f = fixture();
  const { name, at, places } = integrated(f);
  const moved = refAt(f.repo, 'main');
  git(['push', '-q', '-f', 'origin', `main:refs/heads/${name}`], f.repo);
  const r = del(f);
  assert.strictEqual(r.status, 4, `exits 4: ${r.out} ${r.err}`);
  assert.match(r.out, new RegExp(`^remote kept-moved origin ${name} is at ${moved}, past the tested tip ${at}`, 'm'), r.out);
  assert.strictEqual(places()[2], moved);
});

test('#integration-with-scope: a scope branch base does not contain keeps the integration branch too, exit 3.', () => {
  const f = fixture();
  const { at, places } = integrated(f);
  notContained(f);
  const r = del(f);
  assert.strictEqual(r.status, 3, `exits 3: ${r.out} ${r.err}`);
  assert.deepStrictEqual(places(), [at, at, at]);
});

test('#integration-unread: with no local integration branch and a remote that cannot be read, the integration branch is named as unknown, exit 4.', () => {
  const f = fixture();
  git(['remote', 'set-url', 'origin', path.join(f.origin, 'gone')], f.repo);
  const r = del(f);
  assert.strictEqual(r.status, 4, `exits 4: ${r.out} ${r.err}`);
  assert.match(r.out, new RegExp(`^unknown integration/${path.basename(f.root)} `, 'm'), r.out);
});

test('#integration-none: a run with no integration branch prints no line about one.', () => {
  const f = fixture();
  const r = del(f);
  assert.strictEqual(r.status, 0, `exits 0: ${r.out} ${r.err}`);
  assert.doesNotMatch(r.out, /integration/, r.out);
});

test('#usage: a missing, duplicate, or unknown flag, and a --root that is no directory, refuse with exit 1.', () => {
  const f = fixture();
  const run = (args) => {
    const r = spawnDecided(process.execPath, [scopePath, 'branch', 'delete', ...args], { cwd: f.repo, encoding: 'utf8' }, 'scope.js branch delete ' + args.join(' '));
    return r;
  };
  for (const [label, args] of [
    ['no --root', ['--base', 'main']],
    ['no --base', ['--root', f.root]],
    ['a duplicate --base', ['--root', f.root, '--base', 'main', '--base', 'main']],
    ['an unknown flag', ['--root', f.root, '--base', 'main', '--force']],
    ['a leftover word', ['--root', f.root, '--base', 'main', 'extra']],
    ['a --root that is no directory', ['--root', path.join(f.root, 'ledger.md'), '--base', 'main']],
  ]) {
    const r = run(args);
    assert.strictEqual(r.status, 1, `${label} exits 1: ${r.stdout} ${r.stderr}`);
  }
  assert.notStrictEqual(localTip(f), null, 'nothing is deleted');
});

// The no-verdict reads (ADR 0290, INV-0009): a fake git ends one read with SIGKILL and runs every other call.
const { fakeGit: killGit } = require('./fake-git.js');

test('#no-verdict-ref: a killed rev-parse of the branch prints one no-verdict line on stderr, exits nonzero, and is never nothing-to-judge.', () => {
  const f = fixture();
  const before = allRefs(f);
  const r = del(f, ['--remote', 'origin'], { PATH: killGit({ match: `^rev-parse .*refs/heads/${BRANCH}` }).env.PATH });
  assert.notEqual(r.status, 0, 'the verb exits nonzero');
  assert.deepEqual(r.err.trim().split('\n'), ['git rev-parse was ended by signal SIGKILL — no verdict'], 'stderr holds the one no-verdict line');
  assert.doesNotMatch(r.out, /nothing-to-judge/, 'a killed read never reads as an absent branch');
  assert.deepEqual(allRefs(f), before, 'nothing is deleted');
});

test('#no-verdict-remote: a killed `git remote` read refuses as no verdict, never as an unnamed remote.', () => {
  const f = fixture();
  const before = allRefs(f);
  const r = del(f, ['--remote', 'origin'], { PATH: killGit({ match: '^remote$' }).env.PATH });
  assert.notEqual(r.status, 0, 'the verb exits nonzero');
  assert.deepEqual(r.err.trim().split('\n'), ['git remote was ended by signal SIGKILL — no verdict'], 'stderr holds the one no-verdict line');
  assert.deepEqual(allRefs(f), before, 'nothing is deleted');
});

test('#no-verdict-after-local: a tracking read killed after the local deletion reports the local deletion, then the no-verdict line.', () => {
  const f = fixture();
  const local = localTip(f);
  // The verb reads the tracking tip twice: once to judge, once before the remote delete. The second read is killed.
  const r = del(f, ['--remote', 'origin'], { PATH: killGit({ match: `^rev-parse .*refs/remotes/origin/${BRANCH}`, nth: 2 }).env.PATH });
  assert.notEqual(r.status, 0, 'the verb exits nonzero');
  assert.ok(r.out.includes(`local deleted ${BRANCH} was ${local}`), `the local deletion is reported: ${r.out}`);
  assert.deepStrictEqual(r.err.trim().split('\n'), ['git rev-parse was ended by signal SIGKILL — no verdict'], 'stderr holds the one no-verdict line');
  assert.strictEqual(localTip(f), null, 'the local branch is gone');
});

test('an unreadable code-management.md refuses with no --remote, deleting nothing, and --remote still wins (INV-0213)', () => {
  const f = fixture();
  const doc = path.join(f.repo, 'docs', 'agents', 'code-management.md');
  fs.rmSync(doc, { force: true });
  fs.mkdirSync(doc, { recursive: true });
  const before = allRefs(f);
  const r = del(f, []);
  assert.strictEqual(r.status, 1, r.out);
  assert.match(r.err, /branch delete: docs\/agents\/code-management\.md cannot be read \(EISDIR\)/);
  assert.deepStrictEqual(allRefs(f), before, 'nothing deleted');
  const named = del(f);
  assert.strictEqual(named.status, 0, named.err);
  assert.strictEqual(named.lines.remote.word, 'deleted', `--remote is used whatever the document's state: ${named.out}`);
});

test('#nothing-to-judge-printed: a branch name from the ledger prints no control or invisible character.', () => {
  const f = fixture({ ledger: '# Ledger — delete-me\n\n**Stage:** shipped\n**Branch:** feat/x\u001b[31m\u009b\u200by\n' });
  const r = del(f);
  const shown = 'feat/x\\u{1b}[31m\\u{9b}\\u{200b}y';
  assert.strictEqual(r.out, `nothing-to-judge ${shown}\nneither refs/heads/${shown} nor refs/remotes/origin/${shown} is present\nnothing deleted\n`, r.err);
});

test('#verdict-printed: a branch that exists prints with no control or invisible character on every line.', () => {
  const branch = 'feat/x\u009b\u200by';
  const f = fixture({ ledger: `# Ledger — delete-me\n\n**Stage:** shipped\n**Branch:** ${branch}\n` });
  git(['branch', branch, 'main'], f.repo);
  const r = del(f);
  assert.match(r.out, /^contained feat\/x\\u\{9b\}\\u\{200b\}y /, r.out + r.err);
  assert.match(r.out, /^local deleted feat\/x\\u\{9b\}\\u\{200b\}y was /m);
  assert.doesNotMatch(r.out, /[\u009b\u200b]/);
});

test('#tag-namesake-base: a tag spelled like base does not stand for the base branch, so an uncontained branch keeps every ref.', () => {
  const f = fixture();
  notContained(f);
  git(['tag', 'main', BRANCH], f.repo);
  const before = allRefs(f);
  const r = del(f);
  assert.strictEqual(r.status, 3, r.out + r.err);
  assert.match(r.out, /^not-contained /, r.out);
  assert.deepStrictEqual(allRefs(f), before);
});
