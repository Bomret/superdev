'use strict';

// Suite for `scope.js handover` (ADR 0354): the one call that pushes a run's scope branch and its integration branch.
// Real git repositories and a real bare remote throughout, copied from one template for each case.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { scopePath, writeOperatorConfig } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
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

function handover(f, { remote = 'origin', base = 'main', env = {} } = {}) {
  const args = [scopePath, 'handover', '--root', f.root, '--base', base];
  if (remote !== null) args.push('--remote', remote);
  const r = spawnDecided(process.execPath, args, { cwd: f.repo, encoding: 'utf8', env: { ...process.env, ...env } }, 'scope.js handover');
  // One line per branch starts at the margin; every detail line is indented.
  return { status: r.status, out: r.stdout, err: r.stderr, lines: r.stdout.split('\n').filter((l) => l && !l.startsWith(' ')) };
}

const tip = (cwd, branch) => {
  const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};
const both = [`pushed ${BRANCH}`, `pushed ${INTEGRATION}`];

// A second clone commits on `branch` and pushes it, so the remote holds a commit this repository lacks.
function foreignCommit(f, branch) {
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-handover-other-'));
  made.push(other);
  git(['clone', '-q', f.origin, other], f.repo);
  identify(other);
  git(['checkout', '-q', '-b', branch], other);
  const sha = commit(other, 'foreign.md', 'someone else\n', 'docs: a foreign plan');
  git(['push', '-q', 'origin', branch], other);
  return sha;
}

for (const [refused, pushed] of [[BRANCH, INTEGRATION], [INTEGRATION, BRANCH]]) {
  test(`#refused-${refused}: a remote tip holding commits this machine lacks is refused and listed, ${pushed} is still pushed, and no overwrite command is shown.`, () => {
    const f = fixture();
    const foreign = foreignCommit(f, refused);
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

// A remote copy left by a squash-merged run: base holds its content and the local branch was re-pointed to base.
test('#contained-remote-tip: a remote tip base already holds is overwritten under a lease, also when this machine first has to fetch it.', () => {
  const f = fixture();
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-handover-other-'));
  made.push(other);
  git(['clone', '-q', f.origin, other], f.repo);
  identify(other);
  git(['checkout', '-q', '-b', BRANCH], other);
  commit(other, 'foreign.md', 'landed\n', 'docs: landed');
  git(['push', '-q', 'origin', BRANCH], other);
  git(['checkout', '-q', 'main'], other);
  git(['merge', '-q', '--squash', BRANCH], other);
  git(['commit', '-q', '-m', 'feat: squashed (#1)'], other);
  git(['push', '-q', 'origin', 'main'], other);
  git(['branch', '-q', '-f', BRANCH, 'main'], f.repo);
  const r = handover(f);
  assert.deepStrictEqual(r.lines, [`overwritten ${BRANCH}`, `pushed ${INTEGRATION}`], r.out + r.err);
  assert.strictEqual(r.status, 0);
  assert.strictEqual(tip(f.origin, BRANCH), tip(f.repo, BRANCH));
});

// The bound is taken from this run: ten times the slowest of three healthy remote listings, never below 1000 ms.
const measuredBound = (f) => boundFromSamples(() => git(['ls-remote', 'origin'], f.repo));

test('#one-bound: against an unresponsive remote the first call spends the one bound, and each branch not reached is named.', () => {
  const f = fixture();
  const bound = measuredBound(f);
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: bound } });
  git(['config', 'remote.origin.uploadpack', 'exec sleep 900;'], f.repo);
  const r = handover(f);
  assert.strictEqual(r.status, 3, r.out + r.err);
  assert.deepStrictEqual(r.lines, [`timed-out ${BRANCH}`, `not-attempted ${INTEGRATION}`], r.out);
  assert.match(r.out, new RegExp(`bound of ${bound} ms \\(code-host\\.pushTimeoutMs`), r.out);
  for (const branch of [BRANCH, INTEGRATION]) assert.match(r.out, new RegExp(`run by hand: git push -u origin ${branch}`), r.out);
});

test('#refetch-shares-the-bound: a refetch of base the bound ends reads timed-out, and the next branch is not attempted.', () => {
  const f = fixture();
  foreignCommit(f, BRANCH);
  // A git on PATH whose fetch of base never answers; every other call reaches the real git.
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = path.join(f.copy, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\nif [ "$1" = fetch ]; then for a; do last="$a"; done; if [ "$last" = main ]; then exec sleep 900; fi; fi\nexec '${realGit}' "$@"\n`, { mode: 0o755 });
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: measuredBound(f) } });
  const r = handover(f, { env: { PATH: `${bin}${path.delimiter}${process.env.PATH}` } });
  assert.deepStrictEqual(r.lines, [`timed-out ${BRANCH}`, `not-attempted ${INTEGRATION}`], r.out + r.err);
  assert.strictEqual(tip(f.origin, INTEGRATION), null);
});

// Each way a handover fails to reach or move a branch has a word of its own, and no output shows the remote's URL or a
// token. `set` breaks the fixture; `opts` are handover's.
const REMOTE_DOC = (value) => `# Code management\n\n- **Remote**: \`${value}\` (test).\n`;
const hook = (file, body) => fs.writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
// A git on PATH whose ls-remote answers the way a host rejecting the credential does.
const credentialGit = (f) => {
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = path.join(f.copy, 'bin');
  fs.mkdirSync(bin);
  hook(path.join(bin, 'git'), `if [ "$1" = ls-remote ]; then echo "fatal: Authentication failed for 'https://user:SECRET@example.invalid/r.git/'" >&2; exit 128; fi\nexec '${realGit}' "$@"`);
  return { PATH: `${bin}${path.delimiter}${process.env.PATH}` };
};
const FAILURES = [
  ['no-remote-value', { doc: '# Code management\n' }, () => ({ remote: null })],
  ['config-unreadable', {}, (f) => (fs.mkdirSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'), { recursive: true }), { remote: null })],
  ['unknown-remote', { doc: REMOTE_DOC('https://user:SECRET@example.invalid/r.git') }, () => ({ remote: null })],
  ['unknown-remote', {}, () => ({ remote: 'upstream' })],
  ['unreachable', {}, (f) => (git(['remote', 'set-url', 'origin', 'https://user:SECRET@127.0.0.1:1/r.git'], f.repo), {})],
  ['credential-rejected', {}, (f) => ({ env: credentialGit(f) })],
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

test('#push-flags: no push skips a hook or forces without naming the tip it replaces.', () => {
  const f = fixture();
  git(['push', '-q', 'origin', BRANCH], f.repo);
  const stale = tip(f.repo, BRANCH);
  git(['merge', '-q', '--squash', BRANCH], f.repo);
  git(['commit', '-q', '-m', 'feat: squashed (#1)'], f.repo);
  git(['push', '-q', 'origin', 'main'], f.repo);
  git(['branch', '-q', '-f', BRANCH, 'main'], f.repo);
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = path.join(f.copy, 'bin');
  const log = path.join(f.copy, 'argv.log');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\nif [ "$1" = push ]; then echo "$@" >> '${log}'; fi\nexec '${realGit}' "$@"\n`, { mode: 0o755 });
  const r = handover(f, { env: { PATH: `${bin}${path.delimiter}${process.env.PATH}` } });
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
