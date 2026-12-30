'use strict';

// Suite for `scope.js handover` (ADR 0354): the one call that pushes a run's scope branch, its integration branch,
// and its open slice branches.
// Real git repositories and a real bare remote throughout, copied from one template for each case.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { scopePath, writeOperatorConfig } = require('./scope-setup');
const { copyFixture, templateOnce, SILENT_REMOTE } = require('./fixture-git');
const { spawnDecided, boundFromSamples } = require('./spawn-verdict');

const SCOPE = 'push-me';
const BRANCH = `feat/${SCOPE}`;
const INTEGRATION = `integration/${SCOPE}`;
const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function commit(repo, file, body, msg) {
  fs.writeFileSync(path.join(repo, file), body);
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', msg], repo);
  return git(['rev-parse', 'HEAD'], repo);
}

function identify(repo) {
  git(['config', 'user.email', 'test@example.com'], repo);
  git(['config', 'user.name', 'test'], repo);
}

// `main` pushed to a bare `origin`; the scope branch and the integration branch each carry one commit of their own.
const template = templateOnce((dir) => {
  const repo = path.join(dir, 'repo');
  const origin = path.join(dir, 'origin');
  fs.mkdirSync(repo);
  fs.mkdirSync(origin);
  git(['init', '-q', '--bare', '-b', 'main'], origin);
  git(['init', '-q', '-b', 'main'], repo);
  identify(repo);
  git(['config', 'maintenance.auto', 'false'], repo);
  commit(repo, 'README.md', 'x\n', 'init');
  git(['remote', 'add', 'origin', origin], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  for (const [branch, file] of [[BRANCH, 'design.md'], [INTEGRATION, 'batch.md']]) {
    git(['checkout', '-q', '-b', branch, 'main'], repo);
    commit(repo, file, 'work\n', `docs: ${file}`);
  }
  git(['checkout', '-q', 'main'], repo);
}, 'scope-handover-template-');

// The run root's directory name is the scope. `doc` is the text of `docs/agents/code-management.md`, or null for none.
function fixture({ stage = 'implementing', branch = BRANCH, doc = null } = {}) {
  const copy = copyFixture(template(), 'scope-handover-');
  made.push(copy);
  const repo = path.join(copy, 'repo');
  const origin = path.join(copy, 'origin');
  git(['remote', 'set-url', 'origin', origin], repo);
  const root = path.join(copy, 'runs', SCOPE);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'ledger.md'), `# Ledger — ${SCOPE}\n\n**Stage:** ${stage}\n**Branch:** ${branch}\n`);
  if (doc !== null) {
    fs.mkdirSync(path.join(repo, 'docs', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'docs', 'agents', 'code-management.md'), doc);
  }
  return { copy, repo, origin, root };
}

function handover(f, { remote = 'origin', base = 'main', env = {}, cwd = f.repo, final = false } = {}) {
  const args = [scopePath, 'handover', ...(final ? ['--final'] : []), '--root', f.root, '--base', base];
  if (remote !== null) args.push('--remote', remote);
  const r = spawnDecided(process.execPath, args, { cwd, encoding: 'utf8', env: { ...process.env, ...env } }, 'scope.js handover');
  // One line per branch starts at the margin; every detail line is indented.
  return { status: r.status, out: r.stdout, err: r.stderr, lines: r.stdout.split('\n').filter((l) => l && !l.startsWith(' ')) };
}

const tip = (cwd, branch) => {
  const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};
const both = [`pushed ${BRANCH}`, `pushed ${INTEGRATION}`];

// A git on PATH that runs `body` first and then the real git, which `$real` names; the env that puts it there.
function gitShim(f, body) {
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = path.join(f.copy, 'bin');
  fs.mkdirSync(bin);
  hook(path.join(bin, 'git'), `real='${realGit}'\n${body}\nexec "$real" "$@"`);
  return { PATH: `${bin}${path.delimiter}${process.env.PATH}` };
}

const hook = (file, body) => fs.writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });

// A second clone commits on `branch` and pushes it, so the remote holds a commit this repository lacks. Returns the clone.
function foreignCommit(f, branch) {
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-handover-other-'));
  made.push(other);
  git(['clone', '-q', f.origin, other], f.repo);
  identify(other);
  git(['checkout', '-q', '-b', branch], other);
  commit(other, 'foreign.md', 'someone else\n', 'docs: a foreign plan');
  git(['push', '-q', 'origin', branch], other);
  return other;
}

for (const [refused, pushed] of [[BRANCH, INTEGRATION], [INTEGRATION, BRANCH]]) {
  test(`#refused-${refused}: a remote tip holding commits this machine lacks is refused and listed, ${pushed} is still pushed, and no overwrite command is shown.`, () => {
    const f = fixture();
    const foreign = tip(foreignCommit(f, refused), refused);
    const r = handover(f);
    assert.strictEqual(r.status, 5, r.out + r.err);
    assert.deepStrictEqual(r.lines, [BRANCH, INTEGRATION].map((b) => `${b === refused ? 'refused' : 'pushed'} ${b}`), r.out);
    assert.strictEqual(tip(f.origin, refused), foreign, 'the remote keeps its tip');
    assert.strictEqual(tip(f.origin, pushed), tip(f.repo, pushed), 'the other branch landed');
    assert.match(r.out, /docs: a foreign plan/, 'lists the commit');
    assert.match(r.out, new RegExp(`run by hand: git push -u origin ${refused}`), r.out);
    assert.doesNotMatch(r.out, /--force|\+refs/, r.out);
  });
}

test('#base-with-remote-prefix: a base spelled origin/main is asked of the remote by its branch name, so a foreign tip is refused and listed.', () => {
  const f = fixture();
  foreignCommit(f, BRANCH);
  const r = handover(f, { base: 'origin/main' });
  assert.deepStrictEqual(r.lines, [`refused ${BRANCH}`, `pushed ${INTEGRATION}`], r.out + r.err);
  assert.match(r.out, /docs: a foreign plan/, r.out);
});

// Local work, never pushed, that holds the content of a remote tip this machine pushed: on the local base branch, or under a
// tag spelled like base. Only a base that names the local branch authorizes the overwrite.
const UNPUSHED_SQUASH = [
  ['local-branch', 'main', 'overwritten'],
  ['local-branch', 'heads/main', 'overwritten'],
  ['local-branch', 'origin/main', 'refused'],
  ['local-branch', 'refs/remotes/origin/main', 'refused'],
  ['tag', 'main', 'refused'],
  ['tag', 'refs/heads/main', 'refused'],
];
for (const [holder, base, word] of UNPUSHED_SQUASH) {
  test(`#unpushed-squash-${holder}-${base}: the content of a tip this machine pushed on a local ${holder} main reads ${word} under base ${base}.`, () => {
    const f = fixture();
    handover(f);
    const [pushed, fork] = [tip(f.repo, BRANCH), tip(f.repo, 'main')];
    if (holder === 'tag') git(['checkout', '-q', '--detach'], f.repo);
    git(['merge', '-q', '--squash', BRANCH], f.repo);
    git(['commit', '-q', '-m', 'feat: squashed, not pushed'], f.repo);
    if (holder === 'tag') git(['tag', 'main'], f.repo);
    commitOn(f, BRANCH, 'again.md', fork);
    const r = handover(f, { base });
    assert.deepStrictEqual(r.lines, [`${word} ${BRANCH}`, `pushed ${INTEGRATION}`], r.out + r.err);
    assert.strictEqual(tip(f.origin, BRANCH), word === 'refused' ? pushed : tip(f.repo, BRANCH));
  });
}

// Where a remote tip this machine never pushed is part of a history: only the remote's own base authorizes the overwrite.
const mergeTo = (repo, commitish) => git(['merge', '-q', '--no-ff', '-m', 'chore: merge', commitish], repo);
const IN_HISTORY = {
  'remote-base-unfetched': ['overwritten', () => {}],
  'remote-base-fetched': ['overwritten', (f) => git(['pull', '-q', '--ff-only', 'origin', 'main'], f.repo)],
  'remote-base-and-squashed-here': ['overwritten', (f, foreign) => {
    git(['fetch', '-q', 'origin', BRANCH], f.repo);
    git(['merge', '-q', '--squash', foreign], f.repo);
    git(['commit', '-q', '-m', 'feat: squashed, not pushed'], f.repo);
  }],
  'local-base-alone': ['refused', (f, foreign) => (git(['fetch', '-q', 'origin', BRANCH], f.repo), mergeTo(f.repo, foreign))],
  'tag-alone': ['refused', (f) => (git(['fetch', '-q', 'origin', BRANCH], f.repo), git(['tag', 'main', 'FETCH_HEAD'], f.repo))],
};
for (const [name, [word, here]] of Object.entries(IN_HISTORY)) {
  test(`#in-history-${name}: a remote tip this machine never pushed reads ${word}.`, () => {
    const f = fixture();
    const other = foreignCommit(f, BRANCH);
    const foreign = tip(other, BRANCH);
    if (word === 'overwritten') {
      git(['checkout', '-q', 'main'], other);
      mergeTo(other, BRANCH);
      git(['push', '-q', 'origin', 'main'], other);
    }
    here(f, foreign);
    const r = handover(f);
    assert.deepStrictEqual(r.lines, [`${word} ${BRANCH}`, `pushed ${INTEGRATION}`], r.out + r.err);
    assert.strictEqual(tip(f.origin, BRANCH), word === 'refused' ? foreign : tip(f.repo, BRANCH));
  });
}

test('#base-not-on-remote: a base the remote has no branch of is named, never read as an unreachable remote.', () => {
  const f = fixture();
  git(['branch', '-q', 'release', 'main'], f.repo);
  foreignCommit(f, BRANCH);
  const r = handover(f, { base: 'release' });
  assert.deepStrictEqual(r.lines, [`push-failed ${BRANCH}`, `pushed ${INTEGRATION}`], r.out + r.err);
  assert.match(r.out, /the remote has no branch release to judge its tip against/, r.out);
});

test('#squash-merged-leftover: a remote tip base holds by content alone, which this machine never pushed, is refused, and the output says how a person resolves it.', () => {
  const f = fixture();
  const other = foreignCommit(f, BRANCH);
  git(['checkout', '-q', 'main'], other);
  git(['merge', '-q', '--squash', BRANCH], other);
  git(['commit', '-q', '-m', 'feat: squashed (#1)'], other);
  git(['push', '-q', 'origin', 'main'], other);
  git(['branch', '-q', '-f', BRANCH, 'main'], f.repo);
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [`refused ${BRANCH}`, `pushed ${INTEGRATION}`], r.out + r.err);
  assert.strictEqual(tip(f.origin, BRANCH), tip(other, BRANCH), 'the remote keeps its tip');
  assert.match(r.out, /is not on this machine's record of pushed tips/, r.out);
  assert.match(r.out, /docs: a foreign plan/, 'lists the commit');
  assert.match(r.out, /delete or rename the remote branch/, r.out);
  assert.doesNotMatch(r.out, /--force/, r.out);
  // The command it prints works once the person did that.
  git(['branch', '-q', '-D', BRANCH], f.origin);
  git(['push', '-q', '-u', 'origin', BRANCH], f.repo);
  assert.deepStrictEqual(handover(f).lines, both);
});

// A second clone that has the scope branch this machine handed over.
function otherMachine(f) {
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-handover-other-'));
  made.push(other);
  git(['clone', '-q', f.origin, other], f.repo);
  identify(other);
  git(['checkout', '-q', BRANCH], other);
  return other;
}

// What the other machine does to the handed-over branch so that its tip takes work back, and whether base took the branch first.
const TAKEN_BACK = {
  'nothing-landed': (other) => git(['revert', '--no-edit', 'origin/main..HEAD'], other),
  landed: (other) => {
    git(['checkout', '-q', 'main'], other);
    git(['merge', '-q', '--squash', BRANCH], other);
    git(['commit', '-q', '-m', 'feat: squashed (#1)'], other);
    git(['push', '-q', 'origin', 'main'], other);
    git(['checkout', '-q', BRANCH], other);
    git(['rm', '-q', 'faulty.md'], other);
    git(['commit', '-q', '-m', 'fix: drop faulty'], other);
  },
};
for (const [name, takeBack] of Object.entries(TAKEN_BACK)) {
  test(`#taken-back-${name}: a remote tip of another machine that takes back the branch's work is refused and keeps its commit.`, () => {
    const f = fixture();
    git(['checkout', '-q', BRANCH], f.repo);
    commit(f.repo, 'faulty.md', 'faulty\n', 'feat: faulty');
    handover(f);
    const other = otherMachine(f);
    takeBack(other);
    git(['push', '-q', 'origin', BRANCH], other);
    const theirs = tip(other, BRANCH);
    commit(f.repo, 'more.md', 'more\n', 'docs: more');
    git(['checkout', '-q', 'main'], f.repo);
    const r = handover(f);
    assert.deepStrictEqual(r.lines, [`refused ${BRANCH}`, `pushed ${INTEGRATION}`], r.out + r.err);
    assert.strictEqual(tip(f.origin, BRANCH), theirs, 'the remote keeps its tip');
  });
}

// A branch whose first part base took, and what another machine then does to it. Its tip equals a state base holds or held, so
// content alone would let a push drop the other machine's commit.
const landContent = (other, msg) => {
  git(['checkout', '-q', 'main'], other);
  git(['checkout', '-q', BRANCH, '--', '.'], other);
  git(['commit', '-q', '-m', msg], other);
  git(['push', '-q', 'origin', 'main'], other);
  git(['checkout', '-q', BRANCH], other);
};
const HELD_BY_CONTENT = {
  'reverts-unlanded-work': (other) => git(['revert', '--no-edit', 'HEAD'], other),
  'rewritten-by-hand': (other) => {
    git(['reset', '-q', '--hard', 'HEAD~1'], other);
    git(['commit', '-q', '--amend', '-m', 'docs: reworded elsewhere'], other);
  },
  'landed-in-two-parts': (other) => {
    landContent(other, 'feat: second part (#2)');
    git(['revert', '--no-edit', 'HEAD'], other);
  },
};
for (const [name, act] of Object.entries(HELD_BY_CONTENT)) {
  test(`#held-by-content-${name}: another machine's tip is refused and keeps its commit once part of the branch is on base.`, () => {
    const f = fixture();
    handover(f);
    const other = otherMachine(f);
    landContent(other, 'feat: first part (#1)');
    git(['checkout', '-q', BRANCH], f.repo);
    commit(f.repo, 'design.md', 'second\n', 'docs: second part');
    git(['checkout', '-q', 'main'], f.repo);
    assert.deepStrictEqual(handover(f).lines, both);
    git(['pull', '-q', '--ff-only'], other);
    act(other);
    git(['push', '-q', '-f', 'origin', BRANCH], other);
    commitOn(f, BRANCH, 'more.md');
    const r = handover(f);
    assert.deepStrictEqual(r.lines, [`refused ${BRANCH}`, `pushed ${INTEGRATION}`], r.out + r.err);
    assert.strictEqual(tip(f.origin, BRANCH), tip(other, BRANCH), 'the remote keeps its tip');
  });
}

// The bound is taken from this run: ten times the slowest of three healthy remote listings, never below 1000 ms.
const measuredBound = (f) => boundFromSamples(() => git(['ls-remote', 'origin'], f.repo));

test('#one-bound: against an unresponsive remote the first call spends the one bound, and each branch not reached is named.', () => {
  const f = fixture();
  const bound = measuredBound(f);
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: bound } });
  git(['config', 'remote.origin.uploadpack', SILENT_REMOTE], f.repo);
  const r = handover(f);
  assert.strictEqual(r.status, 3, r.out + r.err);
  assert.deepStrictEqual(r.lines, [`timed-out ${BRANCH}`, `not-attempted ${INTEGRATION}`], r.out);
  assert.match(r.out, new RegExp(`bound of ${bound} ms \\(code-host\\.pushTimeoutMs`), r.out);
  for (const branch of [BRANCH, INTEGRATION]) assert.match(r.out, new RegExp(`run by hand: git push -u origin ${branch}`), r.out);
});

test('#refetch-shares-the-bound: a fetch of base the bound ends reads timed-out, and the next branch is not attempted.', () => {
  const f = fixture();
  // The remote's base moved too, so its tip has to be fetched, by a git whose fetch of base never answers.
  const other = foreignCommit(f, BRANCH);
  git(['checkout', '-q', 'main'], other);
  commit(other, 'base.md', 'base\n', 'docs: base moves');
  git(['push', '-q', 'origin', 'main'], other);
  const env = gitShim(f, 'if [ "$1" = fetch ]; then for a; do last="$a"; done; if [ "$last" = refs/heads/main ]; then exec sleep 900; fi; fi');
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: measuredBound(f) } });
  const r = handover(f, { env });
  assert.deepStrictEqual(r.lines, [`timed-out ${BRANCH}`, `not-attempted ${INTEGRATION}`], r.out + r.err);
  assert.strictEqual(tip(f.origin, INTEGRATION), null);
});

test('#calls-add-up: calls that each answer within the bound spend it together, and the call that passes it reads timed-out.', () => {
  const f = fixture();
  const bound = measuredBound(f);
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: bound } });
  // Each listing and push takes six tenths of the bound, so either alone fits it and the two together do not.
  const env = gitShim(f, `case "$1" in ls-remote|push) sleep ${(bound * 0.6) / 1000};; esac`);
  const r = handover(f, { env });
  assert.deepStrictEqual(r.lines, [`timed-out ${BRANCH}`, `not-attempted ${INTEGRATION}`], r.out + r.err);
});

test('#local-reads-unbilled: time a local read takes is no part of the bound the network calls share.', () => {
  const f = fixture();
  const bound = 2 * measuredBound(f);
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: bound } });
  // Each read of a local tip alone takes longer than the whole bound.
  const env = gitShim(f, `if [ "$1" = for-each-ref ]; then sleep ${(bound * 1.2) / 1000}; fi`);
  const r = handover(f, { env });
  assert.deepStrictEqual(r.lines, both, r.out + r.err);
});

// Each way a handover fails to reach or move a branch has a word of its own, and no output shows the remote's URL or a
// token. `set` breaks the fixture; `opts` are handover's.
const REMOTE_DOC = (value) => `# Code management\n\n- **Remote**: \`${value}\` (test).\n`;
// A shim line that makes `git <verb>` fail the way a host rejecting the credential does.
const rejectedCredential = (verb) => `if [ "$1" = ${verb} ]; then echo "fatal: Authentication failed for 'https://user:SECRET@example.invalid/r.git/'" >&2; exit 128; fi`;
const FAILURES = [
  ['no-remote-value', { doc: '# Code management\n' }, () => ({ remote: null })],
  ['config-unreadable', {}, (f) => (fs.mkdirSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'), { recursive: true }), { remote: null })],
  ['unknown-remote', { doc: REMOTE_DOC('https://user:SECRET@example.invalid/r.git') }, () => ({ remote: null })],
  ['unknown-remote', {}, () => ({ remote: 'upstream' })],
  ['unreachable', {}, (f) => (git(['remote', 'set-url', 'origin', 'https://user:SECRET@127.0.0.1:1/r.git'], f.repo), {})],
  ['credential-rejected', {}, (f) => ({ env: gitShim(f, rejectedCredential('ls-remote')) })],
  ['remote-rejected', {}, (f) => (hook(path.join(f.origin, 'hooks', 'pre-receive'), 'echo "branch is protected" >&2\nexit 1'), {})],
  ['hook-refused', {}, (f) => (hook(path.join(f.repo, '.git', 'hooks', 'pre-push'), 'echo "no" >&2\nexit 1'), {})],
  ['hook-refused', {}, (f) => {
    const hooks = path.join(f.repo, 'my-hooks');
    fs.mkdirSync(hooks);
    hook(path.join(hooks, 'pre-push'), 'exit 1');
    git(['config', 'core.hooksPath', 'my-hooks'], f.repo);
    return {};
  }],
];
FAILURES.forEach(([word, make, set], i) => {
  test(`#outcome-${i}-${word}: each branch reads ${word}, with a hand command and no remote URL or token.`, () => {
    const f = fixture(make);
    const r = handover(f, set(f));
    assert.deepStrictEqual(r.lines, [`${word} ${BRANCH}`, `${word} ${INTEGRATION}`], r.out + r.err);
    assert.strictEqual(r.status, 3, r.out);
    for (const branch of [BRANCH, INTEGRATION]) {
      assert.match(r.out, new RegExp(`run by hand: git push -u \\S+ ${branch}`), r.out);
      assert.strictEqual(tip(f.origin, branch), null, 'nothing landed');
    }
    assert.doesNotMatch(r.out + r.err, /SECRET|example\.invalid|127\.0\.0\.1/, r.out + r.err);
    assert.ok(!r.out.includes(f.origin), `no remote path: ${r.out}`);
  });
});

test('#hook-output: a hook refusal reads hook-refused, whatever the hook itself prints.', () => {
  const f = fixture();
  hook(path.join(f.repo, '.git', 'hooks', 'pre-push'), 'echo "curl: returned error: 401" >&2\necho "fatal: unable to access \'https://example.invalid/\'" >&2\nexit 1');
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [`hook-refused ${BRANCH}`, `hook-refused ${INTEGRATION}`], r.out + r.err);
});

test('#moved-before-push: a push git itself rejects reads as a moved remote branch, also with a pre-push hook that passed.', () => {
  const f = fixture();
  hook(path.join(f.repo, '.git', 'hooks', 'pre-push'), 'exit 0');
  git(['checkout', '-q', '-b', 'ahead', BRANCH], f.repo);
  const ahead = commit(f.repo, 'ahead.md', 'ahead\n', 'docs: ahead');
  git(['checkout', '-q', 'main'], f.repo);
  // The remote moves to a commit this machine holds, between the listing and the push of the scope branch.
  const env = gitShim(f, `if [ "$1" = push ]; then case "$*" in *${BRANCH}*) "$real" push -q origin ${ahead}:refs/heads/${BRANCH};; esac; fi`);
  const r = handover(f, { env });
  assert.deepStrictEqual(r.lines, [`push-failed ${BRANCH}`, `pushed ${INTEGRATION}`], r.out + r.err);
  assert.match(r.out, /the remote branch moved since it was read/, r.out);
});

for (const [kind, hooksDir] of [['default', '.git/hooks'], ['configured', 'my-hooks']]) {
  test(`#hook-from-subdirectory-${kind}: a refusal of the ${kind} pre-push hook reads hook-refused from a subdirectory too.`, () => {
    const f = fixture();
    const dir = path.join(f.repo, hooksDir);
    fs.mkdirSync(dir, { recursive: true });
    hook(path.join(dir, 'pre-push'), 'exit 1');
    if (kind === 'configured') git(['config', 'core.hooksPath', hooksDir], f.repo);
    const sub = path.join(f.repo, 'sub');
    fs.mkdirSync(sub);
    const r = handover(f, { cwd: sub });
    assert.deepStrictEqual(r.lines, [`hook-refused ${BRANCH}`, `hook-refused ${INTEGRATION}`], r.out + r.err);
  });
}

// Each local read a handover takes an answer from, killed once by a signal as its bound would kill it: that branch states
// no verdict and names the read, and the other branch is still pushed. `prepare` brings the fixture to the read.
const ahead = (f) => {
  git(['push', '-q', 'origin', BRANCH], f.repo);
  git(['checkout', '-q', BRANCH], f.repo);
  commit(f.repo, 'more.md', 'more\n', 'docs: more');
  git(['checkout', '-q', 'main'], f.repo);
};
const KILLED = [
  ['local-tip', 'for-each-ref', `*for-each-ref*refs/heads/${BRANCH}`, 1, () => {}],
  ['remote-tip-present', 'cat-file', 'cat-file*', 1, ahead],
  ['fetched-tip-present', 'cat-file', 'cat-file*', 2, (f) => foreignCommit(f, BRANCH)],
  ['fast-forward', 'merge-base', 'merge-base --is-ancestor*', 1, ahead],
  ['base-history', 'merge-base', 'merge-base --is-ancestor*', 2, (f) => foreignCommit(f, BRANCH)],
  // A tip this machine pushed. The first `merge-tree` probes for `--write-tree`; the second compares the tip with base.
  ['containment', 'merge-tree', 'merge-tree*', 2, (f) => (handover(f), commitOn(f, BRANCH, 'again.md', 'main'))],
  ['hook-path', 'rev-parse', 'rev-parse --git-path*', 1, (f) => hook(path.join(f.repo, '.git', 'hooks', 'pre-push'), `grep -q ${BRANCH} && exit 1\nexit 0`)],
];
for (const [name, verb, pattern, nth, prepare] of KILLED) {
  test(`#killed-${name}: a ${verb} read a signal ended is no verdict for that branch, and the next branch is still pushed.`, () => {
    const f = fixture();
    prepare(f);
    const count = path.join(f.copy, 'count');
    const env = gitShim(f, `case "$*" in ${pattern.replace(/ /g, '\\ ')}) echo x >> '${count}'; [ $(wc -l < '${count}') -eq ${nth} ] && kill -9 $$;; esac`);
    const r = handover(f, { env });
    assert.deepStrictEqual(r.lines, [`no-verdict ${BRANCH}`, `pushed ${INTEGRATION}`], r.out + r.err);
    assert.strictEqual(r.status, 5);
    assert.match(r.out, new RegExp(`git ${verb} was ended by signal SIGKILL`), r.out);
  });
}

test('#killed-top-level: a killed read of the top level is no verdict for each branch, never an unreadable configuration.', () => {
  const f = fixture({ doc: REMOTE_DOC('origin') });
  const r = handover(f, { remote: null, env: gitShim(f, 'case "$*" in *--show-toplevel*) kill -9 $$;; esac') });
  assert.deepStrictEqual(r.lines, [`no-verdict ${BRANCH}`, `no-verdict ${INTEGRATION}`], r.out + r.err);
  assert.strictEqual(r.status, 3);
  assert.match(r.out, /git rev-parse was ended by signal SIGKILL/, r.out);
});

// A remote may answer a listing and refuse at the push, as a public one does with a credential it rejects.
const atPush = (line) => `if [ "$1" = push ]; then echo "${line}" >&2; exit 128; fi`;
const PUSH_FAILURES = [
  ['credential-rejected', 'credential-rejected', rejectedCredential('push')],
  ['unreachable', 'unreachable', atPush("fatal: unable to access 'https://user:SECRET@example.invalid/r.git/'")],
  ['lease-rejected', 'push-failed', 'if [ "$1" = push ]; then echo " ! [rejected] a -> a (stale info)" >&2; echo "error: failed to push some refs" >&2; exit 1; fi'],
];
for (const [name, word, body] of PUSH_FAILURES) {
  test(`#push-${name}: a push that fails this way reads ${word}, with no remote URL or token.`, () => {
    const f = fixture();
    const r = handover(f, { env: gitShim(f, body) });
    assert.deepStrictEqual(r.lines, [`${word} ${BRANCH}`, `${word} ${INTEGRATION}`], r.out + r.err);
    if (name === 'lease-rejected') assert.match(r.out, /the remote branch moved since it was read/, r.out);
    assert.doesNotMatch(r.out + r.err, /SECRET|example\.invalid/, r.out + r.err);
  });
}

// The remote's branch moves or goes between the listing and the fetch that brings its tip here.
for (const [name, fetch] of [['tip', 'exit 0'], ['branch', `echo "fatal: couldn't find remote ref refs/heads/${BRANCH}" >&2; exit 128`]]) {
  test(`#vanished-${name}: a remote ${name} gone before its fetch reads as a moved remote branch.`, () => {
    const f = fixture();
    foreignCommit(f, BRANCH);
    const r = handover(f, { env: gitShim(f, `if [ "$1" = fetch ]; then ${fetch}; fi`) });
    assert.deepStrictEqual(r.lines, [`push-failed ${BRANCH}`, `pushed ${INTEGRATION}`], r.out + r.err);
    assert.match(r.out, /the remote branch moved since it was read/, r.out);
  });
}

test('#moved-base: a remote base whose listed tip the fetch does not bring reads as a moved remote base branch.', () => {
  const f = fixture();
  const other = foreignCommit(f, BRANCH);
  git(['checkout', '-q', 'main'], other);
  commit(other, 'base.md', 'base\n', 'docs: base moves');
  git(['push', '-q', 'origin', 'main'], other);
  const r = handover(f, { env: gitShim(f, 'if [ "$1" = fetch ]; then case "$*" in *refs/heads/main) exit 0;; esac; fi') });
  assert.deepStrictEqual(r.lines, [`push-failed ${BRANCH}`, `pushed ${INTEGRATION}`], r.out + r.err);
  assert.match(r.out, /the remote base branch moved since it was read/, r.out);
});

test('#remote-value: with no --remote the Remote: value of the code-management document names the remote.', () => {
  const f = fixture({ doc: REMOTE_DOC('origin') });
  const r = handover(f, { remote: null });
  assert.deepStrictEqual(r.lines, both, r.out + r.err);
});

for (const stage of ['shipped', 'closed']) {
  test(`#stage-${stage}: a ${stage} run pushes nothing, so no deleted branch comes back, and exits 0.`, () => {
    const f = fixture({ stage });
    const r = handover(f);
    assert.strictEqual(r.status, 0, r.out + r.err);
    assert.strictEqual(r.out, `nothing the run is at stage ${stage}\n`);
    for (const branch of [BRANCH, INTEGRATION]) assert.strictEqual(tip(f.origin, branch), null);
  });
}

test('#no-remote: a repository with no remote has nothing to push and exits 0.', () => {
  const f = fixture();
  git(['remote', 'remove', 'origin'], f.repo);
  const r = handover(f, { remote: null });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.strictEqual(r.out, 'nothing the repository has no remote\n');
});

const SPELLINGS = [
  ['main', 'main'],
  ['main', 'origin/main'],
  ['main', 'refs/heads/main'],
  ['refs/heads/main', 'main'],
  ['heads/main', 'refs/remotes/origin/main'],
  ['Main', 'main'],
];
SPELLINGS.forEach(([branch, base], i) => {
  test(`#base-spelling-${i}: a ledger branch ${branch} under base ${base} is refused and nothing is pushed.`, () => {
    const f = fixture({ branch });
    commit(f.repo, 'unpushed.md', 'local only\n', 'chore: unpushed on base');
    const before = tip(f.origin, 'main');
    const r = handover(f, { base });
    assert.strictEqual(r.status, 1, r.out + r.err);
    assert.match(r.err, /never pushes base/, r.err);
    assert.strictEqual(tip(f.origin, 'main'), before);
    assert.strictEqual(tip(f.origin, INTEGRATION), null);
  });
});

test('#base-is-integration: an integration branch that is the base is not pushed, and the scope branch is.', () => {
  const f = fixture();
  git(['push', '-q', 'origin', INTEGRATION], f.repo);
  const before = tip(f.origin, INTEGRATION);
  commitOn(f, INTEGRATION, 'unpushed.md', INTEGRATION);
  const r = handover(f, { base: `origin/${INTEGRATION}` });
  assert.deepStrictEqual([r.status, r.lines], [0, [`pushed ${BRANCH}`]], r.out + r.err);
  assert.strictEqual(tip(f.origin, INTEGRATION), before);
});

test('#push-flags: no push skips a hook or forces without naming the tip it replaces.', () => {
  const f = fixture();
  handover(f);
  const stale = tip(f.repo, BRANCH);
  git(['merge', '-q', '--squash', BRANCH], f.repo);
  git(['commit', '-q', '-m', 'feat: squashed (#1)'], f.repo);
  git(['push', '-q', 'origin', 'main'], f.repo);
  git(['branch', '-q', '-f', BRANCH, 'main'], f.repo);
  const log = path.join(f.copy, 'argv.log');
  const r = handover(f, { env: gitShim(f, `if [ "$1" = push ]; then echo "$@" >> '${log}'; fi`) });
  assert.deepStrictEqual(r.lines, [`overwritten ${BRANCH}`, `pushed ${INTEGRATION}`], r.out + r.err);
  const pushes = fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => l.split(' '));
  assert.strictEqual(pushes.length, 2);
  for (const argv of pushes) {
    assert.deepStrictEqual(argv.filter((a) => a === '--no-verify' || a === '--force' || a === '-f' || a.startsWith('+')), [], argv.join(' '));
  }
  assert.ok(pushes[0].includes(`--force-with-lease=refs/heads/${BRANCH}:${stale}`), pushes[0].join(' '));
});

test('#missing-scope-branch: a ledger branch this repository lacks reads missing, and the integration branch is still pushed.', () => {
  const f = fixture({ branch: 'feat/not-here' });
  const r = handover(f);
  assert.deepStrictEqual(r.lines, ['missing feat/not-here', `pushed ${INTEGRATION}`], r.out + r.err);
  assert.strictEqual(r.status, 5);
});

test('#option-shaped-branch: a ledger branch that begins with -- is read as a missing branch, never as an option, nothing is pushed, and no hand command names it.', () => {
  const f = fixture({ branch: '--force' });
  git(['branch', '-q', '-D', INTEGRATION], f.repo);
  const before = git(['for-each-ref'], f.origin);
  const r = handover(f);
  assert.deepStrictEqual([r.status, r.lines], [3, ['missing --force']], r.out + r.err);
  assert.doesNotMatch(r.out, /run by hand/, r.out);
  assert.strictEqual(git(['for-each-ref'], f.origin), before, 'the remote is unchanged');
});

test('#missing-hint: a branch absent here gets no hand command, also where the remote is unusable, and a branch that exists keeps its own.', () => {
  const f = fixture({ branch: '--force' });
  const r = handover(f, { remote: 'upstream' });
  assert.deepStrictEqual([r.status, r.lines], [3, ['unknown-remote --force', `unknown-remote ${INTEGRATION}`]], r.out + r.err);
  const hints = r.out.split('\n').filter((l) => l.includes('run by hand'));
  assert.deepStrictEqual(hints, [`  run by hand: git push -u <remote> ${INTEGRATION}`], r.out);
});

test('#tag-namesake: a tag spelled like the integration branch is no branch, so only the scope branch is pushed.', () => {
  const f = fixture();
  git(['branch', '-q', '-D', INTEGRATION], f.repo);
  git(['tag', `refs/heads/${INTEGRATION}`, 'main'], f.repo);
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [`pushed ${BRANCH}`], r.out + r.err);
});

test('#both-branches: a handover puts both branches on the remote, their new commits too, and an up-to-date branch reads pushed.', () => {
  const f = fixture();
  const first = handover(f);
  assert.strictEqual(first.status, 0, first.out + first.err);
  assert.deepStrictEqual(first.lines, both, first.out);
  for (const branch of [BRANCH, INTEGRATION]) assert.strictEqual(tip(f.origin, branch), tip(f.repo, branch), branch);
  for (const [branch, file] of [[BRANCH, 'more.md'], [INTEGRATION, 'batch2.md']]) {
    git(['checkout', '-q', branch], f.repo);
    commit(f.repo, file, 'new\n', `docs: ${file}`);
  }
  git(['checkout', '-q', 'main'], f.repo);
  const second = handover(f);
  assert.deepStrictEqual(second.lines, both, second.out);
  for (const branch of [BRANCH, INTEGRATION]) assert.strictEqual(tip(f.origin, branch), tip(f.repo, branch), branch);
  const third = handover(f);
  assert.strictEqual(third.status, 0, third.out + third.err);
  assert.deepStrictEqual(third.lines, both, third.out);
  assert.strictEqual(third.err, '', 'no error');
});

// Slice branches. `slices(f, { <id>: <status> })` writes the ledger's rows; `[<status>, <range>]` records a merge range too.
const SLICE = `slice/${SCOPE}/01`;
function slices(f, rows) {
  const table = Object.entries(rows).map(([id, value]) => {
    const [status, range = '—'] = [value].flat();
    return `| ${id} | #1 | t | behavior | — | ${status} | ${range} |`;
  });
  fs.appendFileSync(path.join(f.root, 'ledger.md'), ['', '| id | issue | title | type | depends-on | status | range |', '|---|---|---|---|---|---|---|', ...table, ''].join('\n'));
}

// Commits `file` on `branch`, cut from `from` where given, and returns the new tip.
function commitOn(f, branch, file, from) {
  git(['checkout', '-q', ...(from ? ['-B', branch, from] : [branch])], f.repo);
  const sha = commit(f.repo, file, `${file}\n`, `feat: ${file}`);
  git(['checkout', '-q', 'main'], f.repo);
  return sha;
}

test('#slice-new-and-added: an open slice branch reaches the remote, and so do the commits added to it later.', () => {
  const f = fixture();
  slices(f, { '01': 'in-progress' });
  for (const from of [BRANCH, undefined]) {
    const local = commitOn(f, SLICE, from ? 'one.md' : 'two.md', from);
    const r = handover(f);
    assert.deepStrictEqual(r.lines, [...both, `pushed ${SLICE}`], r.out + r.err);
    assert.strictEqual(r.status, 0);
    assert.strictEqual(tip(f.origin, SLICE), local);
  }
});

test('#slice-not-covered: a merged slice, a slice with no commit of its own, a slice without a branch, and another scope\'s slice are not pushed.', () => {
  const f = fixture();
  slices(f, { '01': 'merged', '02': 'in-progress', '03': 'in-progress', '04': 'todo', '05': 'blocked' });
  commitOn(f, SLICE, 'one.md', BRANCH);
  git(['branch', '-q', `slice/${SCOPE}/02`, BRANCH], f.repo);
  // Cut from the integration branch, which slices of a wide refactor merge into.
  git(['branch', '-q', `slice/${SCOPE}/03`, INTEGRATION], f.repo);
  commitOn(f, `slice/${SCOPE}/05`, 'five.md', BRANCH);
  commitOn(f, 'slice/other/05', 'other.md', BRANCH);
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [...both, `pushed slice/${SCOPE}/05`], r.out + r.err);
  assert.deepStrictEqual(git(['for-each-ref', '--format=%(refname:short)', 'refs/heads/slice'], f.origin), `slice/${SCOPE}/05`);
});

// A run whose slice 01 one handover pushed; `pushed` is that tip.
function pushedSlice(f) {
  slices(f, { '01': 'in-progress' });
  const pushed = commitOn(f, SLICE, 'one.md', BRANCH);
  handover(f);
  assert.strictEqual(tip(f.origin, SLICE), pushed);
  return pushed;
}

// Another machine adds a commit on top of the remote's `branch` and pushes it. Returns the new remote tip.
function foreignOnTop(f, branch) {
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-handover-other-'));
  made.push(other);
  git(['clone', '-q', '-b', branch, f.origin, other], f.repo);
  identify(other);
  const foreign = commit(other, 'foreign.md', 'someone else\n', 'feat: another machine');
  git(['push', '-q', 'origin', branch], other);
  return foreign;
}

test('#slice-rewritten: a rebased slice branch replaces the tip this machine pushed, under a lease naming that tip.', () => {
  const f = fixture();
  const old = pushedSlice(f);
  const log = path.join(f.copy, 'argv.log');
  const env = gitShim(f, `if [ "$1" = push ]; then echo "$@" >> '${log}'; fi`);
  const rewritten = commitOn(f, SLICE, 'rewritten.md', BRANCH);
  const r = handover(f, { env });
  assert.deepStrictEqual(r.lines, [...both, `overwritten ${SLICE}`], r.out + r.err);
  assert.strictEqual(r.status, 0);
  assert.strictEqual(tip(f.origin, SLICE), rewritten);
  const argv = fs.readFileSync(log, 'utf8').trim().split('\n').pop().split(' ');
  assert.ok(argv.includes(`--force-with-lease=refs/heads/${SLICE}:${old}`), argv.join(' '));
});

for (const fetched of [false, true]) {
  test(`#slice-moved-elsewhere-${fetched ? 'fetched' : 'unfetched'}: a remote slice branch another machine moved is refused and keeps its commits${fetched ? ', also right after a plain git fetch here' : ''}.`, () => {
    const f = fixture();
    pushedSlice(f);
    const foreign = foreignOnTop(f, SLICE);
    commitOn(f, SLICE, 'rewritten.md', BRANCH);
    if (fetched) {
      git(['fetch', '-q', 'origin'], f.repo);
      assert.strictEqual(git(['rev-parse', `refs/remotes/origin/${SLICE}`], f.repo), foreign, 'the tracking ref names the foreign tip');
    }
    const r = handover(f);
    assert.deepStrictEqual(r.lines, [...both, `refused ${SLICE}`], r.out + r.err);
    assert.strictEqual(r.status, 5);
    assert.match(r.out, /feat: another machine/, 'lists the commit');
    assert.doesNotMatch(r.out, /--force/, r.out);
    assert.strictEqual(tip(f.origin, SLICE), foreign);
  });
}

test('#slice-no-record: with no recorded tip a fast-forward is pushed, and any other remote tip is refused with its commits listed.', () => {
  const f = fixture();
  slices(f, { '01': 'in-progress', '02': 'in-progress' });
  const second = `slice/${SCOPE}/02`;
  // Both branches were pushed by hand, so no handover recorded them; then 01 gains a commit and 02 is rewritten.
  for (const b of [SLICE, second]) {
    commitOn(f, b, 'by-hand.md', BRANCH);
    git(['push', '-q', 'origin', b], f.repo);
  }
  const kept = tip(f.origin, second);
  const added = commitOn(f, SLICE, 'more.md');
  commitOn(f, second, 'rewritten.md', BRANCH);
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [...both, `pushed ${SLICE}`, `refused ${second}`], r.out + r.err);
  assert.match(r.out, /feat: by-hand\.md/, r.out);
  assert.strictEqual(tip(f.origin, SLICE), added);
  assert.strictEqual(tip(f.origin, second), kept);
});

test('#slice-moves-during-push: a slice branch its agent rewrites while it is pushed is still this machine\'s own at the next handover.', () => {
  const f = fixture();
  slices(f, { '01': 'in-progress' });
  const later = commitOn(f, SLICE, 'later.md', BRANCH);
  const judged = commitOn(f, SLICE, 'judged.md', BRANCH);
  const env = gitShim(f, `if [ "$1" = push ]; then case "$*" in *${SLICE}*) "$real" update-ref refs/heads/${SLICE} ${later};; esac; fi`);
  const first = handover(f, { env });
  assert.deepStrictEqual(first.lines, [...both, `pushed ${SLICE}`], first.out + first.err);
  assert.strictEqual(tip(f.origin, SLICE), judged, 'the commit the handover judged landed');
  const second = handover(f);
  assert.deepStrictEqual(second.lines, [...both, `overwritten ${SLICE}`], second.out + second.err);
  assert.strictEqual(tip(f.origin, SLICE), later);
});

// A handover whose push of the slice branch the bound ends, before the remote took it or right after. The branch is
// rewritten in between, so the next handover has to know what the remote holds.
for (const [taken, before] of [[true, 'recorded'], [false, 'recorded'], [true, 'built-on'], [false, 'built-on']]) {
  test(`#slice-cut-off-${taken ? 'taken' : 'not-taken'}-${before}: after a push the bound cut off the next handover succeeds, the earlier remote tip ${before} and the push ${taken ? '' : 'not '}taken.`, () => {
    const f = fixture();
    let old;
    if (before === 'recorded') old = pushedSlice(f);
    else {
      // The remote tip comes from another machine, and the local branch is cut from it, so no push here recorded it.
      slices(f, { '01': 'in-progress' });
      git(['push', '-q', 'origin', `${BRANCH}:refs/heads/${SLICE}`], f.repo);
      old = foreignOnTop(f, SLICE);
      git(['fetch', '-q', 'origin'], f.repo);
      git(['branch', '-q', '--no-track', SLICE, old], f.repo);
    }
    const cut = commitOn(f, SLICE, 'cut.md');
    writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: measuredBound(f) } });
    const env = gitShim(f, `if [ "$1" = push ]; then case "$*" in *${SLICE}*) ${taken ? '"$real" "$@"; ' : ''}exec sleep 900;; esac; fi`);
    const first = handover(f, { env });
    assert.deepStrictEqual(first.lines, [...both, `timed-out ${SLICE}`], first.out + first.err);
    assert.strictEqual(tip(f.origin, SLICE), taken ? cut : old);
    const rewritten = commitOn(f, SLICE, 'rewritten.md', BRANCH);
    const second = handover(f, { final: true });
    assert.deepStrictEqual(second.lines, [...both, `overwritten ${SLICE}`], second.out + second.err);
    assert.strictEqual(tip(f.origin, SLICE), rewritten);
  });
}

test('#slice-hand-command: a slice id holding shell syntax is one quoted word of the hand command.', () => {
  const f = fixture();
  slices(f, { '01;echo$IFS\'x': 'in-progress' });
  const name = `slice/${SCOPE}/01;echo$IFS'x`;
  commitOn(f, name, 'one.md', BRANCH);
  hook(path.join(f.repo, '.git', 'hooks', 'pre-push'), 'exit 1');
  const r = handover(f);
  assert.ok(r.lines.includes(`hook-refused ${name}`), r.out + r.err);
  assert.ok(r.out.includes(`run by hand: git push -u origin 'slice/${SCOPE}/01;echo$IFS'\\''x'\n`), r.out);
});

// The run root where `init` puts it, under the repository's own `.superdev/`, which no fixture commit takes in.
function underSuperdev(f) {
  const root = path.join(f.repo, '.superdev', 'scopes', SCOPE);
  fs.mkdirSync(path.dirname(root), { recursive: true });
  fs.renameSync(f.root, root);
  fs.appendFileSync(path.join(f.repo, '.git', 'info', 'exclude'), '.superdev/\n.gitignore\n');
  return { ...f, root };
}
const scopeCli = (f, args, input = '') => spawnDecided(process.execPath, [scopePath, ...args], { cwd: f.repo, encoding: 'utf8', input }, `scope.js ${args[0]}`);
const freshRun = (f) => scopeCli(f, ['init', BRANCH, 'planned'], JSON.stringify({ anchor: '#1', slices: [{ id: '01', issue: '#2', title: 't', type: 'behavior', status: 'in-progress' }] }));
const closeRun = (f) => {
  const ledger = path.join(f.root, 'ledger.md');
  fs.writeFileSync(ledger, fs.readFileSync(ledger, 'utf8').replace('**Stage:** implementing', '**Stage:** closed'));
};

test('#slice-record-rotated: a fresh run of a closed run\'s scope name knows none of its pushed slice tips.', () => {
  const f = underSuperdev(fixture());
  const old = pushedSlice(f);
  closeRun(f);
  const init = freshRun(f);
  assert.strictEqual(init.status, 0, init.stderr);
  commitOn(f, SLICE, 'rewritten.md', BRANCH);
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [...both, `refused ${SLICE}`], r.out + r.err);
  assert.strictEqual(tip(f.origin, SLICE), old);
});

// A run of a closed run's scope name, whose scope and integration branch this machine pushed and base took as squashes.
for (const [host, word] of [['kept', 'overwritten'], ['deleted', 'pushed']]) {
  test(`#replanned-${host}: a new run under a closed run's scope name reads ${word} where the host ${host} the old branches.`, () => {
    const f = underSuperdev(fixture());
    assert.deepStrictEqual(handover(f).lines, both);
    const old = tip(f.repo, BRANCH);
    for (const branch of [BRANCH, INTEGRATION]) {
      git(['merge', '-q', '--squash', branch], f.repo);
      git(['commit', '-q', '-m', `feat: squashed ${branch}`], f.repo);
      if (host === 'deleted') git(['branch', '-q', '-D', branch], f.origin);
    }
    git(['push', '-q', 'origin', 'main'], f.repo);
    closeRun(f);
    assert.strictEqual(freshRun(f).status, 0);
    for (const branch of [BRANCH, INTEGRATION]) commitOn(f, branch, 'again.md', 'main');
    const r = handover(f);
    assert.deepStrictEqual(r.lines, [`${word} ${BRANCH}`, `${word} ${INTEGRATION}`], r.out + r.err);
    for (const branch of [BRANCH, INTEGRATION]) assert.strictEqual(tip(f.origin, branch), tip(f.repo, branch));
    // The new run's own push takes the place of the old run's tip in the record.
    git(['push', '-q', '-f', 'origin', `${old}:refs/heads/${BRANCH}`], f.repo);
    assert.deepStrictEqual(handover(f).lines, [`refused ${BRANCH}`, `pushed ${INTEGRATION}`]);
  });
}

test('#slice-record-stuck: a record that cannot be removed stops the rotation, and the closed ledger stays.', () => {
  const f = underSuperdev(fixture());
  closeRun(f);
  fs.mkdirSync(path.join(f.root, 'pushed-tips.json'));
  const init = freshRun(f);
  assert.strictEqual(init.status, 1, init.stdout);
  assert.match(init.stderr, /pushed-tips\.json/);
  assert.match(fs.readFileSync(path.join(f.root, 'ledger.md'), 'utf8'), /\*\*Stage:\*\* closed/);
});

test('#slice-record-adopted: an adopted run keeps the pushed tips its run root holds.', () => {
  const f = fixture();
  pushedSlice(f);
  const published = scopeCli(f, ['publish', '--root', f.root]);
  assert.strictEqual(published.status, 0, published.stderr);
  fs.rmSync(path.join(f.root, 'ledger.md'));
  fs.writeFileSync(path.join(f.root, 'dod.md'), '- [ ] The fixture run is done\n');
  const adopted = scopeCli(f, ['adopt', '--root', f.root], published.stdout);
  assert.strictEqual(adopted.status, 0, adopted.stderr);
  const rewritten = commitOn(f, SLICE, 'rewritten.md', BRANCH);
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [...both, `overwritten ${SLICE}`], r.out + r.err);
  assert.strictEqual(tip(f.origin, SLICE), rewritten);
});

test('#slice-record-unwritable: a record that cannot be written pushes no slice branch, and names the reason.', () => {
  const f = fixture();
  slices(f, { '01': 'in-progress' });
  commitOn(f, SLICE, 'one.md', BRANCH);
  fs.mkdirSync(path.join(f.root, 'pushed-tips.json'));
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [...both, `push-failed ${SLICE}`], r.out + r.err);
  assert.match(r.out, /the record of pushed tips cannot be written/, r.out);
  assert.strictEqual(tip(f.origin, SLICE), null);
});

test('#slice-invalid-id: a slice id that forms no branch name of this scope reads invalid-name, and every other branch is still pushed.', () => {
  const f = fixture();
  slices(f, { 'a/b': 'in-progress', 'c:d': 'in-progress', '01': 'in-progress' });
  commitOn(f, `slice/${SCOPE}/a/b`, 'nested.md', BRANCH);
  commitOn(f, SLICE, 'one.md', BRANCH);
  const r = handover(f);
  assert.deepStrictEqual(r.lines.slice(2).sort(), [`invalid-name slice/${SCOPE}/a/b`, `invalid-name slice/${SCOPE}/c:d`, `pushed ${SLICE}`], r.out + r.err);
  assert.strictEqual(r.status, 5);
  assert.doesNotMatch(r.out, /run by hand/, 'an invalid name goes into no hand command');
  assert.strictEqual(tip(f.origin, `slice/${SCOPE}/a/b`), null);
});

test('#slice-invalid-id-printable: an invalid slice id and its reason show the id\'s control, bidirectional, and zero-width characters as escapes.', () => {
  const f = fixture();
  slices(f, { 'a/b\u009b31m\u202e\u200bz': 'in-progress' });
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [...both, `invalid-name slice/${SCOPE}/a/b\\u{9b}31m\\u{202e}\\u{200b}z`], r.out + r.err);
  assert.match(r.out, /slice id "a\/b\\u\{9b\}31m\\u\{202e\}\\u\{200b\}z" is refused/, JSON.stringify(r.out));
  assert.doesNotMatch(r.out, /[\u009b\u202e\u200b]/, JSON.stringify(r.out));
});

test('#hand-command-printable: the hand command names a branch with a zero-width character as an escape, never a branch without it.', () => {
  const odd = 'feat/pa\u200by';
  const f = fixture({ branch: odd });
  git(['branch', '-q', odd, 'main'], f.repo);
  git(['remote', 'set-url', 'origin', path.join(f.copy, 'gone')], f.repo);
  const r = handover(f);
  assert.ok(r.lines.includes('unreachable feat/pa\\u{200b}y'), r.out + r.err);
  assert.ok(r.out.includes("run by hand: git push -u origin 'feat/pa\\u{200b}y'"), JSON.stringify(r.out));
});

test('#slice-set-back: a confirmed push leaves the pushed tip alone in the record, so a remote branch set back to an earlier tip of this machine is refused.', () => {
  const f = fixture();
  const first = pushedSlice(f);
  commitOn(f, SLICE, 'second.md', BRANCH);
  assert.ok(handover(f).lines.includes(`overwritten ${SLICE}`));
  git(['update-ref', `refs/heads/${SLICE}`, first], f.origin);
  commitOn(f, SLICE, 'third.md', BRANCH);
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [...both, `refused ${SLICE}`], r.out + r.err);
  assert.strictEqual(tip(f.origin, SLICE), first);
});

// A slice that landed. `land` merges `branch` into `into` as the full playbook does, deletes the local branch, and returns
// the range the ledger records. `rows` replaces the ledger's slice table.
function land(f, branch, into = BRANCH) {
  const range = `${git(['merge-base', into, branch], f.repo)}..${tip(f.repo, branch)}`;
  git(['checkout', '-q', into], f.repo);
  git(['merge', '-q', '--no-ff', '-m', `feat: merge\n\nMerged slice: ${branch}`, branch], f.repo);
  git(['checkout', '-q', 'main'], f.repo);
  git(['branch', '-q', '-D', branch], f.repo);
  return range;
}
function rows(f, table) {
  const ledger = path.join(f.root, 'ledger.md');
  fs.writeFileSync(ledger, fs.readFileSync(ledger, 'utf8').split('\n| id |')[0]);
  slices(f, table);
}
const remoteSlices = (f) => git(['for-each-ref', '--format=%(refname:short)', 'refs/heads/slice'], f.origin).split('\n').filter(Boolean);

for (const into of [BRANCH, INTEGRATION]) {
  test(`#landed-${into}: a slice that landed on ${into} loses its remote branch, a second handover names it no more, and an open slice keeps its own.`, () => {
    const f = fixture();
    pushedSlice(f);
    const open = `slice/${SCOPE}/011`;
    commitOn(f, open, 'open.md', BRANCH);
    const range = land(f, SLICE, into);
    rows(f, { '01': ['merged', range], '011': 'in-progress' });
    const r = handover(f);
    assert.deepStrictEqual(r.lines, [...both, `pushed ${open}`, `deleted ${SLICE}`], r.out + r.err);
    assert.strictEqual(r.status, 0);
    assert.deepStrictEqual(remoteSlices(f), [open]);
    assert.deepStrictEqual(handover(f).lines, [...both, `pushed ${open}`]);
  });
}

test('#landed-no-range: a merged row with no recorded range keeps its remote branch, whatever the pushed history says of its merge.', () => {
  const f = fixture();
  pushedSlice(f);
  land(f, SLICE);
  rows(f, { '01': 'merged' });
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [...both, `kept ${SLICE}`], r.out + r.err);
  assert.deepStrictEqual(remoteSlices(f), [SLICE]);
});

for (const recorded of ['range', 'no-range']) {
  test(`#landed-reused-name-${recorded}: base's merge of an earlier run's slice of the same name is not taken for this one's, whose own merge failed to reach the remote, with ${recorded} recorded.`, () => {
    const f = fixture();
    commitOn(f, SLICE, 'earlier.md', 'main');
    land(f, SLICE, 'main');
    for (const branch of [BRANCH, INTEGRATION]) {
      git(['checkout', '-q', branch], f.repo);
      git(['merge', '-q', '-m', 'chore: merge main', 'main'], f.repo);
    }
    git(['push', '-q', 'origin', 'main'], f.repo);
    const pushed = pushedSlice(f);
    const range = land(f, SLICE);
    rows(f, { '01': recorded === 'range' ? ['merged', range] : 'merged' });
    hook(path.join(f.repo, '.git', 'hooks', 'pre-push'), `grep -q ${BRANCH} && exit 1\nexit 0`);
    const r = handover(f);
    assert.deepStrictEqual(r.lines, [`hook-refused ${BRANCH}`, `pushed ${INTEGRATION}`, `kept ${SLICE}`], r.out + r.err);
    assert.strictEqual(tip(f.origin, SLICE), pushed);
  });
}

test('#landed-push-failed: a landed slice keeps its remote branch while the push of the branch that holds its merge fails.', () => {
  const f = fixture();
  pushedSlice(f);
  rows(f, { '01': ['merged', land(f, SLICE)] });
  hook(path.join(f.repo, '.git', 'hooks', 'pre-push'), `grep -q ${BRANCH} && exit 1\nexit 0`);
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [`hook-refused ${BRANCH}`, `pushed ${INTEGRATION}`, `kept ${SLICE}`], r.out + r.err);
  assert.deepStrictEqual(remoteSlices(f), [SLICE]);
});

test('#landed-rebased: a slice rebased after its last push loses its remote branch once it lands.', () => {
  const f = fixture();
  const old = pushedSlice(f);
  commitOn(f, SLICE, 'rewritten.md', BRANCH);
  rows(f, { '01': ['merged', land(f, SLICE)] });
  assert.notStrictEqual(spawnSync('git', ['merge-base', '--is-ancestor', old, BRANCH], { cwd: f.repo }).status, 0, 'the pushed tip did not land');
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [...both, `deleted ${SLICE}`], r.out + r.err);
  assert.deepStrictEqual(remoteSlices(f), []);
});

test('#landed-wip-on-top: a remote slice branch at a pushed commit on top of the recorded range is kept, since no other branch holds that commit.', () => {
  const f = fixture();
  pushedSlice(f);
  const range = land(f, SLICE);
  const wip = commitOn(f, SLICE, 'wip.md', range.split('..')[1]);
  rows(f, { '01': 'in-progress' });
  assert.deepStrictEqual(handover(f).lines, [...both, `pushed ${SLICE}`]);
  rows(f, { '01': ['merged', range] });
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [...both, `kept ${SLICE}`], r.out + r.err);
  assert.strictEqual(tip(f.origin, SLICE), wip);
});

test('#landed-moved: a landed slice\'s remote branch that another machine moved is kept and named with its tip.', () => {
  const f = fixture();
  pushedSlice(f);
  const foreign = foreignOnTop(f, SLICE);
  rows(f, { '01': ['merged', land(f, SLICE)] });
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [...both, `kept ${SLICE}`], r.out + r.err);
  assert.ok(r.out.includes(foreign), r.out);
  assert.strictEqual(r.status, 0, 'every push landed');
  assert.strictEqual(tip(f.origin, SLICE), foreign);
});

test('#landed-moves-after-judged: a remote slice branch that moves between its judgment and its delete is kept and named.', () => {
  const f = fixture();
  pushedSlice(f);
  const moved = commitOn(f, 'moved', 'moved.md', SLICE);
  git(['push', '-q', 'origin', 'moved'], f.repo);
  rows(f, { '01': ['merged', land(f, SLICE)] });
  const env = gitShim(f, `if [ "$1" = push ]; then case "$*" in *--delete*) "$real" --git-dir='${f.origin}' update-ref refs/heads/${SLICE} ${moved};; esac; fi`);
  const r = handover(f, { env });
  assert.deepStrictEqual(r.lines, [...both, `kept ${SLICE}`], r.out + r.err);
  assert.strictEqual(tip(f.origin, SLICE), moved);
});

test('#landed-scope-moves-during-push: a scope tip its branch left before the push is neither recorded as confirmed nor taken for the holder of a landed slice.', () => {
  const f = fixture();
  pushedSlice(f);
  const before = tip(f.repo, BRANCH);
  rows(f, { '01': ['merged', land(f, SLICE)] });
  const env = gitShim(f, `if [ "$1" = push ]; then case "$*" in *${BRANCH}:*) "$real" update-ref refs/heads/${BRANCH} ${before};; esac; fi`);
  const r = handover(f, { env });
  assert.deepStrictEqual(r.lines, [...both, `kept ${SLICE}`], r.out + r.err);
  assert.strictEqual(tip(f.origin, BRANCH), before);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(f.root, 'pushed-tips.json'), 'utf8')).confirmed[BRANCH], before);
});

test('#landed-no-commit: a merged row whose remote branch holds no commit of its own is not taken for merged.', () => {
  const f = fixture();
  git(['push', '-q', 'origin', `${BRANCH}:refs/heads/${SLICE}`], f.repo);
  commitOn(f, SLICE, 'one.md', BRANCH);
  const second = `slice/${SCOPE}/02`;
  git(['push', '-q', 'origin', `${BRANCH}:refs/heads/${second}`], f.repo);
  const at = tip(f.repo, BRANCH);
  rows(f, { '01': ['merged', land(f, SLICE)], '02': ['merged', `${at}..${at}`] });
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [...both, `kept ${SLICE}`, `kept ${second}`], r.out + r.err);
  assert.deepStrictEqual(remoteSlices(f), [SLICE, second]);
});

test('#landed-bound: a delete the shared bound ends reads delete-failed with its hand command, and the next call of the step is skipped.', () => {
  const f = fixture();
  pushedSlice(f);
  rows(f, { '01': ['merged', land(f, SLICE)] });
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: measuredBound(f) } });
  const env = gitShim(f, 'if [ "$1" = push ]; then case "$*" in *--delete*) exec sleep 900;; esac; fi');
  const r = handover(f, { env });
  assert.deepStrictEqual(r.lines, [...both, `delete-failed ${SLICE}`], r.out + r.err);
  assert.match(r.out, /run by hand: git push --force-with-lease=\S+ --delete origin/, r.out);
  assert.deepStrictEqual(remoteSlices(f), [SLICE]);
  assert.strictEqual(handover(f).out, `${SKIPPED}\n`);
});

for (const [name, text, next] of [
  ['unreachable', "fatal: unable to access 'https://user:SECRET@example.invalid/': Could not resolve host", 'skipped'],
  ['hook-refused', "fatal: unable to access 'https://user:SECRET@example.invalid/'\nerror: failed to push some refs to 'origin'", 'pushed'],
]) {
  test(`#landed-${name}: a delete push that reads ${name} is delete-failed, and the step's next handover starts ${next}.`, () => {
    const f = fixture();
    pushedSlice(f);
    rows(f, { '01': ['merged', land(f, SLICE)] });
    const env = gitShim(f, `if [ "$1" = push ]; then case "$*" in *--delete*) printf '%s\\n' "${text}" >&2; exit 128;; esac; fi`);
    const r = handover(f, { env });
    assert.deepStrictEqual(r.lines, [...both, `delete-failed ${SLICE}`], r.out + r.err);
    assert.match(r.out, /run by hand: git push --force-with-lease=\S+ --delete origin/, r.out);
    assert.doesNotMatch(r.out + r.err, /SECRET/);
    assert.deepStrictEqual(remoteSlices(f), [SLICE]);
    assert.strictEqual(handover(f).lines[0].split(' ')[0], next);
  });
}

test('#landed-unlisted: slice branches the remote does not list are none deleted, and the failure is named without a remote URL.', () => {
  const f = fixture();
  pushedSlice(f);
  rows(f, { '01': ['merged', land(f, SLICE)] });
  const env = gitShim(f, `case "$*" in ls-remote*slice/*) echo "fatal: unable to access 'https://user:SECRET@example.invalid/'" >&2; exit 128;; esac`);
  const r = handover(f, { env });
  assert.deepStrictEqual(r.lines, [...both, `delete-failed slice/${SCOPE}/*`], r.out + r.err);
  assert.doesNotMatch(r.out + r.err, /SECRET/);
  assert.deepStrictEqual(remoteSlices(f), [SLICE]);
});

// The calls of one step after a handover that found the remote away. `away` breaks the remote; `calls` counts the network
// git calls a handover starts.
const SKIPPED = 'skipped the remote was unreachable or timed out earlier in this step; the step\'s last handover tries again';
function awayRemote(f, away) {
  const log = path.join(f.copy, 'network.log');
  const env = gitShim(f, `case "$1" in ls-remote|fetch|push) echo "$1" >> '${log}';; esac`);
  if (away === 'timed-out') {
    writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: measuredBound(f) } });
    git(['config', 'remote.origin.uploadpack', SILENT_REMOTE], f.repo);
  } else git(['remote', 'set-url', 'origin', 'https://127.0.0.1:1/r.git'], f.repo);
  const calls = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').length : 0);
  return {
    // One handover in a process of its own, with the network calls it started.
    call: (opts) => {
      const before = calls();
      const r = handover(f, { env, ...opts });
      return { ...r, network: calls() - before };
    },
    back: () => {
      spawnSync('git', ['config', '--unset', 'remote.origin.uploadpack'], { cwd: f.repo });
      git(['remote', 'set-url', 'origin', f.origin], f.repo);
    },
  };
}

for (const away of ['unreachable', 'timed-out']) {
  test(`#skip-${away}: after a handover that read ${away}, later calls of the step start no network call, and its --final call tries once.`, () => {
    const f = fixture();
    const remote = awayRemote(f, away);
    const first = remote.call();
    assert.strictEqual(first.lines[0], `${away} ${BRANCH}`, first.out + first.err);
    assert.ok(first.network > 0, 'the counter sees the network calls of a handover that makes some');
    remote.back();
    for (const nth of ['second', 'third']) {
      const later = remote.call();
      assert.deepStrictEqual([later.out, later.status, later.network], [`${SKIPPED}\n`, 3, 0], nth);
    }
    const last = remote.call({ final: true });
    assert.deepStrictEqual(last.lines, both, last.out + last.err);
    const next = remote.call();
    assert.deepStrictEqual(next.lines, both, `the --final call cleared the record: ${next.out}`);
  });
}

test('#final-away: a --final call that finds the remote away names each branch and leaves no record behind.', () => {
  const f = fixture();
  const remote = awayRemote(f, 'unreachable');
  for (const nth of ['first', 'second']) {
    const r = remote.call({ final: true });
    assert.deepStrictEqual(r.lines, [`unreachable ${BRANCH}`, `unreachable ${INTEGRATION}`], `${nth}: ${r.out}${r.err}`);
  }
  assert.strictEqual(remote.call().lines[0], `unreachable ${BRANCH}`);
});

for (const [name, before] of [['next-step', 'implement'], ['same-step-again', 'review']]) {
  test(`#step-start-${name}: a step that starts after a skipped handover hands over again.`, () => {
    const f = fixture();
    assert.strictEqual(scopeCli(f, ['step', 'set', before, '--root', f.root]).status, 0);
    const remote = awayRemote(f, 'unreachable');
    assert.strictEqual(remote.call().lines[0], `unreachable ${BRANCH}`);
    remote.back();
    // The step before ended with no --final call, as a session that died leaves it.
    const started = scopeCli(f, ['step', 'set', 'review', '--root', f.root]);
    assert.strictEqual(started.status, 0, started.stderr);
    assert.deepStrictEqual(remote.call().lines, both);
  });
}

test('#no-skip: a branch the remote refused is no reason to skip the step\'s next handover.', () => {
  const f = fixture();
  foreignCommit(f, BRANCH);
  for (const nth of ['first', 'second']) assert.deepStrictEqual(handover(f).lines, [`refused ${BRANCH}`, `pushed ${INTEGRATION}`], nth);
});

test('#slice-pushed-by-hand: a slice branch whose handover reached no remote is still this machine\'s own after the hand push and an amend.', () => {
  const f = fixture();
  slices(f, { '01': 'in-progress' });
  const slice = `slice/${SCOPE}/01`;
  commitOn(f, slice, '01.md', BRANCH);
  const away = handover(f, { env: gitShim(f, `if [ "$1" = ls-remote ]; then echo "fatal: unable to access 'x'" >&2; exit 128; fi`) });
  assert.ok(away.lines.includes(`unreachable ${slice}`), away.out + away.err);
  git(['push', '-q', 'origin', slice], f.repo);
  git(['checkout', '-q', slice], f.repo);
  git(['commit', '-q', '--amend', '-m', 'feat: reworded'], f.repo);
  git(['checkout', '-q', 'main'], f.repo);
  const r = handover(f, { final: true });
  assert.ok(r.lines.includes(`overwritten ${slice}`), r.out + r.err);
  assert.strictEqual(tip(f.origin, slice), tip(f.repo, slice));
});

test('#deleted-elsewhere: a branch the remote held and holds no more is not put back, whichever branch it is.', () => {
  const f = fixture();
  slices(f, { '01': 'in-progress' });
  const slice = `slice/${SCOPE}/01`;
  commitOn(f, slice, '01.md', BRANCH);
  assert.strictEqual(handover(f).status, 0);
  for (const name of [BRANCH, INTEGRATION, slice]) git(['branch', '-q', '-D', name], f.origin);
  const r = handover(f);
  assert.strictEqual(r.status, 3, r.out + r.err);
  assert.deepStrictEqual(r.lines, [BRANCH, INTEGRATION, slice].map((n) => `remote-gone ${n}`), r.out);
  assert.match(r.out, /may have landed or deleted it/, r.out);
  for (const name of [BRANCH, INTEGRATION, slice]) assert.strictEqual(tip(f.origin, name), null, name);
});

test('#reopened-slice: a slice branch this machine deleted after its landing is pushed again once its row is open.', () => {
  const f = fixture();
  slices(f, { '01': 'in-progress' });
  const slice = `slice/${SCOPE}/01`;
  commitOn(f, slice, '01.md', BRANCH);
  assert.strictEqual(handover(f).status, 0);
  rows(f, { '01': ['merged', land(f, slice)] });
  assert.match(handover(f).out, new RegExp(`^deleted ${slice}$`, 'm'));
  rows(f, { '01': 'in-progress' });
  commitOn(f, slice, 'again.md', BRANCH);
  const r = handover(f);
  assert.ok(r.lines.includes(`pushed ${slice}`), r.out + r.err);
});
