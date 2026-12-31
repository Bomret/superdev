'use strict';

// Suite for `scope.js push` (ADR 0167, INV-0169): how the verb puts a run's scope branch on the remote, decided
// from the remote tip it read and the run's record of pushed tips. Real git repositories and a real bare remote throughout: the git plumbing and
// the lease are the thing under test, not a stub over them. Each case builds its own fixture.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { scopePath, fetchBound, writeOperatorConfig } = require('./scope-setup');
const { verbPush } = require('../plugin/lib/push.js');
const { copyFixture, templateOnce } = require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');
const { declineWithReason } = require('./proc-receive-hook');

after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const BRANCH = 'feat/push-me';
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

// A repository with `main` pushed to a bare `origin`, the scope branch cut from `main` carrying one commit, and a
// run root whose ledger names the branch.
// The repository and its remote are built once into a template and copied for each case.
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
  git(['push', '-q', 'origin', 'main'], repo);
  git(['checkout', '-q', '-b', BRANCH], repo);
  commit(repo, 'design.md', 'plan\n', 'docs: plan');
  git(['checkout', '-q', 'main'], repo);
}, 'scope-push-template-');

function fixture({ ledger = `# Ledger — push-me\n\n**Stage:** planned\n**Branch:** ${BRANCH}\n` } = {}) {
  const copy = copyFixture(template(), 'scope-push-');
  made.push(copy);
  const repo = path.join(copy, 'repo');
  const origin = path.join(copy, 'origin');
  git(['remote', 'set-url', 'origin', origin], repo);
  const root = tmp('scope-push-root-');
  if (ledger !== null) fs.writeFileSync(path.join(root, 'ledger.md'), ledger);
  return { repo, origin, root };
}

function push(f, extra = [], env = {}, base = 'main') {
  const result = spawnDecided(
    process.execPath,
    [scopePath, 'push', '--root', f.root, '--remote', 'origin', '--base', base, ...extra],
    // A set `SUPERDEV_PUSH_TIMEOUT_MS` changes nothing: one millisecond would end every healthy call.
    { cwd: f.cwd || f.repo, encoding: 'utf8', env: { ...process.env, SUPERDEV_PUSH_TIMEOUT_MS: '1', ...env } }
  , 'scope.js push');
  return { status: result.status, out: result.stdout, err: result.stderr, word: result.stdout.split(/\s/)[0] };
}

const remoteTip = (f) => {
  const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${BRANCH}`], { cwd: f.origin, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};
const localTip = (f) => git(['rev-parse', BRANCH], f.repo);

test('#no-remote-branch: the remote holds no such branch, so a plain push puts the local tip there with an upstream.', () => {
  const f = fixture();
  const r = push(f);
  assert.strictEqual(r.status, 0, `push exits 0: ${r.err}`);
  assert.strictEqual(r.word, 'pushed', `prints the outcome: ${r.out}`);
  assert.strictEqual(remoteTip(f), localTip(f), 'the remote holds the local tip');
  assert.strictEqual(git(['rev-parse', '--abbrev-ref', `${BRANCH}@{upstream}`], f.repo), `origin/${BRANCH}`, 'an upstream is set');
});

test('#ancestor-and-equal-tip: a remote tip equal to the local tip, then one the local tip descends from, each pushes by fast-forward.', () => {
  const f = fixture();
  git(['push', '-q', 'origin', BRANCH], f.repo);
  const equal = push(f);
  assert.strictEqual(equal.status, 0, `an equal tip exits 0: ${equal.err}`);
  assert.strictEqual(equal.word, 'pushed', `an equal tip prints pushed: ${equal.out}`);
  git(['checkout', '-q', BRANCH], f.repo);
  commit(f.repo, 'more.md', 'append\n', 'docs: append');
  git(['checkout', '-q', 'main'], f.repo);
  const ahead = push(f);
  assert.strictEqual(ahead.status, 0, `a descendant tip exits 0: ${ahead.err}`);
  assert.strictEqual(ahead.word, 'pushed', `a descendant tip prints pushed: ${ahead.out}`);
  assert.strictEqual(remoteTip(f), localTip(f), 'the remote holds the new local tip');
});

// A remote copy left by a squash-merged run under the same label: base holds its content, and the local branch
// was re-pointed to base, so the remote tip is no ancestor of the local one. `recorded` says whether the verb pushed it.
const staleRemote = (recorded = true) => {
  const f = fixture();
  if (recorded) assert.strictEqual(push(f).word, 'pushed');
  else git(['push', '-q', 'origin', BRANCH], f.repo);
  const stale = localTip(f);
  git(['merge', '-q', '--squash', BRANCH], f.repo);
  git(['commit', '-q', '-m', 'feat: squashed (#1)'], f.repo);
  git(['push', '-q', 'origin', 'main'], f.repo);
  git(['branch', '-q', '-f', BRANCH, 'main'], f.repo);
  return { f, stale };
};

test('#contained-remote-tip: a tip this machine pushed and base holds is overwritten through a lease on that exact tip.', () => {
  const { f } = staleRemote();
  const r = push(f);
  assert.strictEqual(r.status, 0, `a contained tip exits 0: ${r.err}`);
  assert.strictEqual(r.word, 'overwritten', `a contained tip prints overwritten: ${r.out}`);
  assert.strictEqual(remoteTip(f), localTip(f), 'the remote holds the re-pointed local tip');
});

test('#base-other-remote: a base spelled with another configured remote\'s prefix names its remote-tracking ref, as in handover.', () => {
  const { f } = staleRemote();
  git(['remote', 'add', 'upstream', f.origin], f.repo);
  git(['fetch', '-q', 'upstream'], f.repo);
  const r = push(f, [], {}, 'upstream/main');
  assert.deepStrictEqual([r.status, r.word], [0, 'overwritten'], r.out + r.err);
  assert.strictEqual(remoteTip(f), localTip(f));
});

test('#squash-merged-leftover: a tip base holds by content alone, with no record of a push, is refused, and the output says how a person resolves it.', () => {
  const { f, stale } = staleRemote(false);
  const r = push(f);
  assert.deepStrictEqual([r.status, r.word], [3, 'refused'], r.out + r.err);
  assert.strictEqual(remoteTip(f), stale, 'the remote keeps its tip');
  assert.match(r.out, /is not on this machine's record of pushed tips/, r.out);
  assert.match(r.out, /^  [0-9a-f]+ docs: plan$/m, 'lists the commit');
  assert.match(r.out, /delete or rename the remote branch/, r.out);
  assert.doesNotMatch(r.out, /--force/, r.out);
});

for (const [host, word] of [['kept', 'overwritten'], ['deleted', 'pushed']]) {
  test(`#replanned-${host}: a new run under a closed run's scope name reads ${word} where the host ${host} the old branch.`, () => {
    const f = fixture();
    f.root = path.join(f.repo, '.superdev', 'scopes', 'push-me');
    fs.mkdirSync(f.root, { recursive: true });
    fs.writeFileSync(path.join(f.root, 'ledger.md'), `# Ledger — push-me\n\n**Stage:** closed\n**Branch:** ${BRANCH}\n`);
    assert.strictEqual(push(f).word, 'pushed');
    git(['merge', '-q', '--squash', BRANCH], f.repo);
    git(['commit', '-q', '-m', 'feat: squashed (#1)'], f.repo);
    git(['push', '-q', 'origin', 'main'], f.repo);
    if (host === 'deleted') git(['branch', '-q', '-D', BRANCH], f.origin);
    // `open` cuts the new plan's branch over the contained one and rotates the closed ledger.
    const opened = spawnDecided(process.execPath, [scopePath, 'open', BRANCH, '--base', 'main', '--remote', 'origin'], { cwd: f.repo, encoding: 'utf8' }, 'scope.js open');
    assert.strictEqual(opened.status, 0, opened.stdout + opened.stderr);
    const r = push(f);
    assert.strictEqual(r.word, word, r.out + r.err);
    assert.strictEqual(remoteTip(f), localTip(f));
  });
}

// A second clone of the remote, on the scope branch.
const otherMachine = (f) => {
  const other = tmp('scope-push-other-');
  git(['clone', '-q', '-b', BRANCH, f.origin, other], f.repo);
  git(['config', 'user.email', 'test@example.com'], other);
  git(['config', 'user.name', 'test'], other);
  return other;
};
const commitHere = (f, file, body) => {
  git(['checkout', '-q', BRANCH], f.repo);
  commit(f.repo, file, body, `docs: ${file}`);
  git(['checkout', '-q', 'main'], f.repo);
};

// Where a remote tip this machine never pushed is part of a history: only the remote's own base authorizes the overwrite.
const IN_HISTORY = {
  'remote-base-unfetched': ['overwritten', () => {}],
  'remote-base-fetched': ['overwritten', (f) => git(['pull', '-q', '--ff-only', 'origin', 'main'], f.repo)],
  'remote-base-and-squashed-here': ['overwritten', (f) => {
    git(['fetch', '-q', 'origin', BRANCH], f.repo);
    git(['merge', '-q', '--squash', 'FETCH_HEAD'], f.repo);
    git(['commit', '-q', '-m', 'feat: squashed, not pushed'], f.repo);
  }],
  'local-base-alone': ['refused', (f) => {
    git(['fetch', '-q', 'origin', BRANCH], f.repo);
    git(['merge', '-q', '--no-ff', '-m', 'chore: merge', 'FETCH_HEAD'], f.repo);
  }],
};
for (const [name, [word, here]] of Object.entries(IN_HISTORY)) {
  test(`#in-history-${name}: a remote tip this machine never pushed reads ${word}.`, () => {
    const f = fixture();
    git(['push', '-q', 'origin', BRANCH], f.repo);
    const other = otherMachine(f);
    const foreign = commit(other, 'theirs.md', 'theirs\n', 'docs: theirs');
    git(['push', '-q', 'origin', BRANCH], other);
    if (word === 'overwritten') {
      git(['checkout', '-q', 'main'], other);
      git(['merge', '-q', '--no-ff', '-m', 'chore: merge', BRANCH], other);
      git(['push', '-q', 'origin', 'main'], other);
    }
    commitHere(f, 'mine.md', 'mine\n');
    here(f);
    const r = push(f);
    assert.strictEqual(r.word, word, r.out + r.err);
    assert.strictEqual(remoteTip(f), word === 'refused' ? foreign : localTip(f));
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
    assert.strictEqual(push(f).word, 'pushed');
    const other = otherMachine(f);
    landContent(other, 'feat: first part (#1)');
    commitHere(f, 'design.md', 'second\n');
    assert.strictEqual(push(f).word, 'pushed');
    git(['pull', '-q', '--ff-only'], other);
    act(other);
    git(['push', '-q', '-f', 'origin', BRANCH], other);
    const theirs = remoteTip(f);
    commitHere(f, 'more.md', 'more\n');
    const r = push(f);
    assert.strictEqual(r.word, 'refused', r.out + r.err);
    assert.strictEqual(remoteTip(f), theirs, 'the remote keeps its tip');
  });
}

test('#base-with-remote-prefix: a base spelled origin/main is asked of the remote by its branch name, so a foreign tip is refused.', () => {
  const f = fixture();
  assert.strictEqual(push(f).word, 'pushed');
  const other = otherMachine(f);
  commit(other, 'theirs.md', 'theirs\n', 'docs: theirs');
  git(['push', '-q', 'origin', BRANCH], other);
  commitHere(f, 'mine.md', 'mine\n');
  const r = push(f, [], {}, 'origin/main');
  assert.strictEqual(r.word, 'refused', r.out + r.err);
  assert.match(r.out, /docs: theirs/);
});

// What another machine does to the pushed branch so that its tip takes work back, with nothing landed or after base took it.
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
    assert.strictEqual(push(f).word, 'pushed');
    const other = tmp('scope-push-other-');
    git(['clone', '-q', f.origin, other], f.repo);
    git(['config', 'user.email', 'test@example.com'], other);
    git(['config', 'user.name', 'test'], other);
    git(['checkout', '-q', BRANCH], other);
    takeBack(other);
    git(['push', '-q', 'origin', BRANCH], other);
    const theirs = remoteTip(f);
    commit(f.repo, 'more.md', 'more\n', 'docs: more');
    git(['checkout', '-q', 'main'], f.repo);
    const r = push(f);
    assert.strictEqual(r.word, 'refused', r.out + r.err);
    assert.strictEqual(remoteTip(f), theirs, 'the remote keeps its tip');
  });
}

test('#remote-moved-before-the-push: a pre-push hook moves the remote after the verb\'s fetch, so the lease no longer matches, the push is rejected, and the remote keeps the newer tip.', () => {
  const { f, stale } = staleRemote();
  const other = tmp('scope-push-other-');
  git(['clone', '-q', '-b', BRANCH, f.origin, other], f.repo);
  git(['config', 'user.email', 'test@example.com'], other);
  git(['config', 'user.name', 'test'], other);
  const newer = commit(other, 'theirs.md', 'theirs\n', 'docs: theirs');
  const hook = path.join(f.repo, '.git', 'hooks', 'pre-push');
  fs.writeFileSync(hook, `#!/bin/sh\ngit -C '${other}' push -q origin ${BRANCH} >/dev/null 2>&1\nexit 0\n`);
  fs.chmodSync(hook, 0o755);
  const r = push(f);
  assert.notStrictEqual(r.status, 0, `a rejected lease push exits nonzero: ${r.out}`);
  assert.notStrictEqual(r.status, 1, 'a rejected push is no usage refusal');
  assert.strictEqual(r.word, 'push-failed', `a rejected lease push prints push-failed: ${r.out}`);
  assert.notStrictEqual(newer, stale, 'the fixture moved the remote');
  assert.strictEqual(remoteTip(f), newer, 'the remote keeps the newer tip');
  assert.match(r.out, new RegExp(`git push -u origin ${BRANCH}`), 'names the command to run by hand');
});

test('#remote-declined: a push the remote\'s pre-receive hook declines reads push-failed and quotes the `! [remote rejected]` line.', () => {
  const f = fixture();
  const hook = path.join(f.origin, 'hooks', 'pre-receive');
  fs.writeFileSync(hook, '#!/bin/sh\necho "branch is protected" >&2\nexit 1\n', { mode: 0o755 });
  const r = push(f);
  assert.strictEqual(r.word, 'push-failed', r.out);
  assert.strictEqual(r.out.split('\n')[1], `! [remote rejected] ${BRANCH} -> ${BRANCH} (pre-receive hook declined)`, r.out);
  assert.strictEqual(remoteTip(f), null, 'nothing landed');
});

test('#proc-receive-escapes: a push the remote declines with escapes in its reason prints push-failed with the reason\'s text and no control character, and exits 3.', () => {
  const f = fixture();
  declineWithReason(f.origin,'policy \u001b[2J\u001b]0;pwned\u0007says \u001b[31mno\u001b[0m');
  const r = push(f);
  assert.strictEqual(r.status, 3, r.out + r.err);
  assert.strictEqual(r.word, 'push-failed', r.out);
  assert.strictEqual(r.out.split('\n')[1], `! [remote rejected] ${BRANCH} -> ${BRANCH} (policy says no)`, JSON.stringify(r.out));
  assert.doesNotMatch(r.out, /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/, JSON.stringify(r.out));
  assert.strictEqual(remoteTip(f), null, 'nothing landed');
});

const { lastLine, remoteRejection } = require('../plugin/lib/push.js');
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/;

test('#quoted-escapes: lastLine and remoteRejection strip a remote\'s escape sequences and control characters from the line they quote.', () => {
  const stderr = 'remote: hi\nremote: \u001b[2J\u001b]0;pwned\u0007boom\n! [remote rejected] main -> main (pre-receive hook declined \u001b[31mred\u001b[0m)\nerror: failed to push some refs to x\n';
  assert.strictEqual(remoteRejection({ stderr, status: 1 }, 'origin'), '! [remote rejected] main -> main (pre-receive hook declined red)');
  const last = lastLine({ stderr: 'remote: \u001b[2Jcleared\n', status: 1 }, 'origin');
  assert.strictEqual(last, 'remote: cleared');
  assert.doesNotMatch(last, CONTROL_RE);
});

test('#quoted-split-credential: a credential URL split by a whitespace-class control shows as the remote prints, through both functions.', () => {
  for (const sep of ['\v', '\t', '\f', String.fromCharCode(0x2028), '​', '\u{e0041}']) {
    const url = `https://user:SECRET${sep}TOKEN@example.com/r.git`;
    const line = `! [remote rejected] main -> main (see ${url} first)`;
    for (const [remote, shown] of [['origin', 'origin'], ['https://user:x@example.com/r.git', '<remote>']]) {
      const rejected = remoteRejection({ stderr: `${line}\n`, status: 1 }, remote);
      const last = lastLine({ stderr: `fatal: unable to access '${url}': denied\n`, status: 128 }, remote);
      assert.strictEqual(rejected, `! [remote rejected] main -> main (see ${shown} first)`, JSON.stringify(sep));
      assert.strictEqual(last, `fatal: unable to access '${shown}': denied`, JSON.stringify(sep));
    }
  }
});

test('#quoted-printable: non-ASCII printable text passes unchanged, and a tab is removed.', () => {
  assert.strictEqual(lastLine({ stderr: 'remote: café 日本 🚀\n', status: 1 }, 'origin'), 'remote: café 日本 🚀');
  assert.strictEqual(lastLine({ stderr: 'remote: a\tb\n', status: 1 }, 'origin'), 'remote: ab');
});

test('#quoted-empty: a last line of escapes alone is skipped for the line before it, and stderr of escapes alone quotes the exit status.', () => {
  assert.strictEqual(lastLine({ stderr: 'remote: real reason\n\u001b[2J\u001b]0;t\u0007\n', status: 1 }, 'origin'), 'remote: real reason');
  assert.strictEqual(lastLine({ stderr: '\u001b[2J\n\u001b[0m\u0007\n', status: 7 }, 'origin'), 'git exited 7');
});

test('#quoted-carriage-return: CRLF stderr and a carriage return inside a line each quote one segment, never two joined.', () => {
  assert.strictEqual(lastLine({ stderr: 'remote: first\r\nremote: second\r\n', status: 1 }, 'origin'), 'remote: second');
  assert.strictEqual(lastLine({ stderr: 'remote: one\rremote: two\n', status: 1 }, 'origin'), 'remote: two');
  assert.strictEqual(remoteRejection({ stderr: 'remote: x\r! [remote rejected] main -> main (no)\r\n', status: 1 }, 'origin'), '! [remote rejected] main -> main (no)');
});

test('#quoted-remote-line: a `remote: ! [remote rejected]` line reads as no rejection, with or without escapes in it.', () => {
  assert.strictEqual(remoteRejection({ stderr: 'remote: ! [remote rejected] x (y)\nerror: failed\n', status: 1 }, 'origin'), null);
  assert.strictEqual(remoteRejection({ stderr: 'remote: \u001b[2K\u001b[31m! [remote rejected] x (y)\u001b[0m\nerror: failed\n', status: 1 }, 'origin'), null);
  assert.strictEqual(remoteRejection({ stderr: '\u001b[2Kremote: ! [remote rejected] x (y)\n', status: 1 }, 'origin'), null);
});

test('#remote-rejection-redacted: the quoted `! [remote rejected]` line prints no URL or credential, with and without a remote argument.', () => {
  const line = ' ! [remote rejected] main -> main (see https://user:tok@example.com/policy)';
  const stderr = `remote: no\nTo https://user:tok@example.com/r.git\n${line}\nerror: failed to push some refs to 'https://user:tok@example.com/r.git'\n`;
  for (const remote of [undefined, 'origin', 'https://user:tok@example.com/r.git']) {
    const out = remoteRejection({ stderr }, remote);
    assert.strictEqual(out, lastLine({ stderr: line }, remote), 'replaced as lastLine replaces it');
    assert.doesNotMatch(out, /tok|example\.com/, out);
    assert.match(out, /^! \[remote rejected\] main -> main \(see /, out);
  }
});

let foreignRemote;
test('#foreign-remote-tip: the remote branch carries content base does not hold, so the verb pushes nothing and lists the remote tip\'s commits ahead of base.', () => {
  foreignRemote = () => {
    const f = fixture();
    const other = tmp('scope-push-other-');
    git(['clone', '-q', f.origin, other], f.repo);
    git(['config', 'user.email', 'test@example.com'], other);
    git(['config', 'user.name', 'test'], other);
    git(['checkout', '-q', '-b', BRANCH], other);
    const foreign = commit(other, 'foreign.md', 'someone else\n', 'docs: a foreign plan');
    git(['push', '-q', 'origin', BRANCH], other);
    return { f, foreign };
  };
  {
    const { f, foreign } = foreignRemote();
    const r = push(f);
    assert.strictEqual(r.status, 3, `a refusal exits 3: ${r.out} ${r.err}`);
    assert.strictEqual(r.word, 'refused', `prints refused: ${r.out}`);
    assert.strictEqual(remoteTip(f), foreign, 'the remote keeps its tip');
    assert.match(r.out, /docs: a foreign plan/, 'lists the remote tip commits ahead of base');
    assert.doesNotMatch(r.out, /--force/, 'offers no overwriting command');
  }
});

test('#foreign-commit-printable: a listed commit of the remote tip shows no control or bidirectional character of its subject.', () => {
  const f = fixture();
  git(['checkout', '-q', '-b', 'elsewhere', 'main'], f.repo);
  commit(f.repo, 'foreign.md', 'someone else\n', 'docs: \u001b[31ma \u009b\u202eplan');
  git(['push', '-q', 'origin', `elsewhere:refs/heads/${BRANCH}`], f.repo);
  git(['checkout', '-q', 'main'], f.repo);
  const r = push(f);
  assert.strictEqual(r.word, 'refused', r.out + r.err);
  assert.match(r.out, /docs: a plan/, JSON.stringify(r.out));
});

test('#moved-during-push: a tip the branch left before the push is not recorded as confirmed on the remote, and one it still holds is.', () => {
  const f = fixture();
  const read = localTip(f);
  const confirmed = () => JSON.parse(fs.readFileSync(path.join(f.root, 'pushed-tips.json'), 'utf8')).confirmed[BRANCH];
  assert.strictEqual(push(f).word, 'pushed');
  assert.strictEqual(confirmed(), read);
  git(['checkout', '-q', BRANCH], f.repo);
  const next = commit(f.repo, 'next.md', 'next\n', 'docs: next');
  git(['checkout', '-q', 'main'], f.repo);
  const amended = git(['commit-tree', '-p', read, '-m', 'docs: next, amended', `${next}^{tree}`], f.repo);
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = tmp('scope-push-bin-');
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\nif [ "$1" = push ]; then '${realGit}' update-ref refs/heads/${BRANCH} ${amended}; fi\nexec '${realGit}' "$@"\n`, { mode: 0o755 });
  assert.strictEqual(push(f, [], { PATH: `${bin}${path.delimiter}${process.env.PATH}` }).word, 'pushed');
  assert.strictEqual(remoteTip(f), amended);
  assert.strictEqual(confirmed(), read);
});

test('#stale-local-base: the remote base gained a commit the local base lacks, and the foreign remote tip sits on top of it; the refusal lists only the commits the fetched base does not hold.', () => {
  const f = fixture();
  const other = tmp('scope-push-other-');
  git(['clone', '-q', f.origin, other], f.repo);
  git(['config', 'user.email', 'test@example.com'], other);
  git(['config', 'user.name', 'test'], other);
  commit(other, 'landed.md', 'landed\n', 'feat: landed on base');
  git(['push', '-q', 'origin', 'main'], other);
  git(['checkout', '-q', '-b', BRANCH], other);
  commit(other, 'foreign.md', 'someone else\n', 'docs: a foreign plan');
  git(['push', '-q', 'origin', BRANCH], other);
  const r = push(f);
  assert.strictEqual(r.word, 'refused', `prints refused: ${r.out}`);
  assert.match(r.out, /docs: a foreign plan/, 'lists the commit base does not hold');
  assert.doesNotMatch(r.out, /feat: landed on base/, `omits the commit the fetched base holds: ${r.out}`);
});

test('#local-namesake: a local branch of the same name that base holds does not make a foreign remote tip read contained — the verb judges the remote tip itself.', () => {
  const { f, foreign } = foreignRemote();
  git(['branch', '-q', '-f', BRANCH, 'main'], f.repo);
  const r = push(f);
  assert.strictEqual(r.word, 'refused', `a foreign tip behind a contained namesake is refused: ${r.out}`);
  assert.strictEqual(remoteTip(f), foreign, 'the remote keeps its tip');
});

// A fetch that cannot answer: each case reports its own outcome, exits 3, pushes nothing, and leaves the ledger
// as it was.
const undecided = (label, f, word, env) => {
  const ledger = fs.readFileSync(path.join(f.root, 'ledger.md'), 'utf8');
  const before = remoteTip(f);
  const r = push(f, [], env);
  assert.strictEqual(r.word, word, `${label} prints ${word}: ${r.out} ${r.err}`);
  assert.strictEqual(r.status, 3, `${label} exits 3`);
  assert.strictEqual(remoteTip(f), before, `${label} pushes nothing`);
  assert.strictEqual(fs.readFileSync(path.join(f.root, 'ledger.md'), 'utf8'), ledger, `${label} leaves the ledger unchanged`);
  assert.match(r.out, new RegExp(`git push -u origin ${BRANCH}`), `${label} names the command to run by hand`);
  return r;
};

test('#unreachable-remote: the remote\'s URL names no repository.', () => {
  const f = fixture();
  git(['remote', 'set-url', 'origin', path.join(f.origin, 'gone')], f.repo);
  undecided('an unreachable remote', f, 'unreachable');
});

test('#credential-rejected: a git on PATH that answers the remote listing the way a host rejecting the credential does, and forwards every other call to the real git.', () => {
  const f = fixture();
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = tmp('scope-push-bin-');
  fs.writeFileSync(
    path.join(bin, 'git'),
    `#!/bin/sh\nif [ "$1" = ls-remote ]; then echo "fatal: Authentication failed for 'https://example.invalid/r.git/'" >&2; exit 128; fi\nexec '${realGit}' "$@"\n`
    );
  fs.chmodSync(path.join(bin, 'git'), 0o755);
  undecided('a rejected credential', f, 'credential-rejected', { PATH: `${bin}${path.delimiter}${process.env.PATH}` });
});

// The bound sits in `info.json` only in the main checkout, read by a verb run from a linked worktree.
test('#fetch-bound-worktree: an upload-pack that stalls past the verb\'s own bound; the killed fetch carries no verdict.', () => {
  const f = fixture();
  git(['config', 'remote.origin.uploadpack', 'sleep 3;'], f.repo);
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: 500 } });
  const wt = path.join(tmp('scope-push-wt-'), 'tree');
  git(['worktree', 'add', '-q', '--detach', wt], f.repo);
  const r = undecided('a fetch its bound ended, run from a linked worktree', { ...f, cwd: wt }, 'timed-out');
  assert.match(r.out, /bound of 500 ms \(code-host\.pushTimeoutMs in \.superdev\/info\.json/, `names the bound and the key that sets it: ${r.out}`);
});

// A git on PATH whose reading of the remote's base runs `action` and forwards every other call, the reading of the scope
// branch included, to the real git: the remote tip is read, and only the containment test's refetch of base fails.
const baseFetchGit = (action) => {
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = tmp('scope-push-bin-');
  fs.writeFileSync(
    path.join(bin, 'git'),
    `#!/bin/sh\nif [ "$1" = ls-remote ]; then for a; do last="$a"; done; if [ "$last" = refs/heads/main ]; then ${action}; fi; fi\nexec '${realGit}' "$@"\n`
    );
  fs.chmodSync(path.join(bin, 'git'), 0o755);
  return { PATH: `${bin}${path.delimiter}${process.env.PATH}` };
};

test('#refetch-bound: the containment test\'s refetch of base, ended by the verb\'s own bound, carries no verdict — never a refusal the verb did not make.', () => {
  const { f } = foreignRemote();
  // The bound is this run's, which the healthy branch fetch also clears; `exec` lets the kill land on the sleep.
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: fetchBound() } });
  const r = undecided('a refetch its bound ended', f, 'timed-out', baseFetchGit('exec sleep 900'));
  // The branch fetch's bound names the branch; only the refetch of base names main, so a branch fetch
  // ended under load fails here instead of passing on timed-out alone.
  assert.match(r.out, /the fetch of origin main was ended by its own bound/, `names the refetch of base as the call its bound ended: ${r.out}`);
});

test('#refetch-failed: a refetch of base that fails leaves the remote tip undecided, never refused.', () => {
  const { f } = foreignRemote();
  undecided('a refetch that failed', f, 'unreachable', baseFetchGit("echo 'fatal: unable to access base' >&2; exit 128"));
});

test('#refetch-remote-text: a failed refetch whose remote wrote credential words on its own `remote: ` line reads as unreachable, never credential-rejected (INV-0216).', () => {
  const { f } = foreignRemote();
  undecided('a refetch the remote commented on', f, 'unreachable', baseFetchGit("echo 'remote: Access denied' >&2; echo 'fatal: Could not read from remote repository.' >&2; exit 128"));
});

test('#refetch-locale: a refetch of base the host rejects the credential of reads as credential-rejected, never unreachable, and runs under the C locale, so its stderr is git\'s own English text: a git that words the rejection in another language under any other locale still reads as credential-rejected.', () => {
  const { f } = foreignRemote();
  const action = "if [ \"$LC_ALL\" != C ]; then echo 'fatal: Authentifizierung fehlgeschlagen' >&2; exit 128; fi; echo 'fatal: Authentication failed' >&2; exit 128";
  undecided('a refetch read under the C locale', f, 'credential-rejected', { ...baseFetchGit(action), LC_ALL: 'de_DE.UTF-8' });
});

test('#push-bound: a push its own bound ended reports the bound, never a rejection it did not see.', () => {
  const f = fixture();
  const hook = path.join(f.repo, '.git', 'hooks', 'pre-push');
  // The bound is this run's, which the healthy branch fetch also clears. The hook sleeps well past it.
  const bound = fetchBound();
  fs.writeFileSync(hook, `#!/bin/sh\nexec sleep ${Math.ceil(bound / 1000) + 4}\n`);
  fs.chmodSync(hook, 0o755);
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: bound } });
  const r = push(f);
  assert.strictEqual(r.word, 'timed-out', `a push its bound ended prints timed-out: ${r.out}`);
  assert.match(r.out, /push/, 'names the push as the call its bound ended');
  assert.match(r.out, new RegExp(`bound of ${bound} ms \\(code-host\\.pushTimeoutMs`), `names the bound and its key: ${r.out}`);
  assert.strictEqual(r.status, 3, 'exits 3');
});

test('#option-shaped-values: a remote or branch shaped like an option reaches git as a name, never as an option.', () => {
  const f = fixture();
  const marker = path.join(f.root, 'ran');
  const asRemote = spawnDecided(
    process.execPath,
    [scopePath, 'push', '--root', f.root, '--remote', `--upload-pack=touch ${marker}`, '--base', 'main'],
    { cwd: f.repo, encoding: 'utf8' }
  , 'scope.js push with an option-shaped remote');
  assert.strictEqual(asRemote.status, 3, `an option-shaped remote pushes nothing: ${asRemote.stdout}`);
  assert.strictEqual(fs.existsSync(marker), false, 'the option-shaped remote never ran as --upload-pack');
  fs.writeFileSync(path.join(f.root, 'ledger.md'), `**Stage:** planned\n**Branch:** --upload-pack=touch ${marker}\n`);
  const asBranch = push(f);
  assert.notStrictEqual(asBranch.status, 0, 'an option-shaped branch pushes nothing');
  assert.strictEqual(fs.existsSync(marker), false, 'the option-shaped branch never ran as --upload-pack');
  assert.strictEqual(remoteTip(f), null, 'the remote holds no branch');
});

test('#no-ledger and #no-branch-line: a usage refusal, exit 1, and nothing pushed.', () => {
  const f = fixture({ ledger: null });
  const r = push(f);
  assert.strictEqual(r.status, 1, 'a run root with no ledger refuses with exit 1');
  assert.match(r.err, /no ledger/, `names the missing ledger: ${r.err}`);
  assert.strictEqual(remoteTip(f), null, 'nothing pushed');
  const g = fixture({ ledger: '# Ledger\n\n**Stage:** planned\n' });
  const s = push(g);
  assert.strictEqual(s.status, 1, 'a ledger with no Branch line refuses with exit 1');
  assert.match(s.err, /Branch/, `names the missing line: ${s.err}`);
  assert.strictEqual(remoteTip(g), null, 'nothing pushed');
});

for (const [branch, base] of [['main', 'main'], ['main', 'origin/main'], ['main', 'refs/heads/main'], ['main', 'heads/main'], ['main', 'refs/remotes/origin/main'], ['main', 'remotes/origin/main'], ['main', 'upstream/main'], ['Main', 'main']]) {
  test(`#branch-is-base: a ledger branch ${branch} under base ${base} refuses with exit 1 and pushes nothing to base, even a local base ahead of the remote one.`, () => {
    const f = fixture({ ledger: `# Ledger\n\n**Stage:** planned\n**Branch:** ${branch}\n` });
    git(['remote', 'add', 'upstream', f.origin], f.repo);
    commit(f.repo, 'unpushed.md', 'local only\n', 'chore: unpushed on base');
    const refs = () => git(['for-each-ref'], f.origin);
    const before = refs();
    const r = push(f, [], {}, base);
    assert.strictEqual(r.status, 1, `a Branch line naming base refuses with exit 1: ${r.out} ${r.err}`);
    assert.match(r.err, /never pushes base/, r.err);
    assert.strictEqual(refs(), before, 'the remote is unchanged');
  });
}

// In process: the refusal is the error `scope.js` prints with exit 1 (#no-ledger above spawns the verb for that
// status).
test('#argument-refusals: each malformed argument list refuses with its message before the ledger is read, so nothing is fetched or pushed.', () => {
  const f = fixture();
  const refuses = (args, message) =>
    assert.throws(() => verbPush(f.repo, args), (e) => e.isRefusal === true && e.message === message, `refuses ${args.join(' ')}`);
  const ok = ['--root', f.root, '--remote', 'origin', '--base', 'main'];
  refuses(['--bogus', 'x', ...ok], 'push: unrecognized argument "--bogus"');
  refuses(['--root', f.root, '--remote', '', '--base', 'main'], 'push: --remote needs a value');
  refuses(['--root', f.root, '--remote', 'origin', '--base'], 'push: --base needs a value');
  refuses([...ok, '--root', f.root], 'push: --root given twice');
  refuses(['--root', f.root, '--remote', 'origin'], 'push needs --base <value>');
  assert.strictEqual(remoteTip(f), null, 'nothing pushed');
});

test('#branch-unresolved: a ledger whose Branch line names no branch of the repository refuses and pushes nothing.', () => {
  const f = fixture({ ledger: '# Ledger\n\n**Stage:** planned\n**Branch:** feat/not-here\n' });
  assert.throws(
    () => verbPush(f.repo, ['--root', f.root, '--remote', 'origin', '--base', 'main']),
    (e) => e.isRefusal === true && e.message === 'push: the branch feat/not-here does not resolve to a commit'
  );
  assert.strictEqual(git(['branch', '--list', 'feat/not-here'], f.repo), '', 'no branch made');
});

// A git on PATH that runs `action` before it forwards the call, for each call named by `name`.
const fakeGit = (name, action) => {
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = tmp('scope-push-bin-');
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\nif [ "$1" = ${name} ]; then ${action}; fi\nexec '${realGit}' "$@"\n`);
  fs.chmodSync(path.join(bin, 'git'), 0o755);
  return { PATH: `${bin}${path.delimiter}${process.env.PATH}` };
};

test('#fetch-left-nothing: a fetch that exits 0 and does not bring the listed tip leaves no remote tip to judge.', () => {
  const { f } = foreignRemote();
  const r = undecided('a fetch that left no commit', f, 'push-failed', fakeGit('fetch', 'exit 0'));
  assert.match(r.out, /moved since it was read/, `names why: ${r.out}`);
});

test('#log-failed: a refusal whose commit list git cannot print still refuses, naming the range it could not list.', () => {
  const { f, foreign } = foreignRemote();
  const r = push(f, [], fakeGit('log', 'exit 128'));
  assert.strictEqual(r.status, 3, `a refusal exits 3: ${r.out} ${r.err}`);
  assert.strictEqual(r.word, 'refused', `prints refused: ${r.out}`);
  assert.match(r.out, /\(could not list main\.\.[0-9a-f]{40}\)/, `names the range it could not list: ${r.out}`);
  assert.strictEqual(remoteTip(f), foreign, 'the remote keeps its tip');
});


test('#replaced-fetch-head: a parallel fetch that replaces FETCH_HEAD while base is refetched authorizes no overwrite.', () => {
  const { f, foreign } = foreignRemote();
  git(['fetch', '-q', 'origin', BRANCH], f.repo);
  // The remote base moves, so the call has to fetch it, and FETCH_HEAD names the foreign tip right after that fetch.
  const other = tmp('scope-push-other-');
  git(['clone', '-q', f.origin, other], f.repo);
  git(['config', 'user.email', 'test@example.com'], other);
  git(['config', 'user.name', 'test'], other);
  commit(other, 'landed.md', 'landed\n', 'feat: landed on base');
  git(['push', '-q', 'origin', 'main'], other);
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = tmp('scope-push-bin-');
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\nif [ "$1" = fetch ]; then for a; do last="$a"; done; case "$last" in *main) '${realGit}' "$@" || exit $?; printf '%s\\t\\t%s\\n' ${foreign} parallel > .git/FETCH_HEAD; exit 0;; esac; fi\nexec '${realGit}' "$@"\n`, { mode: 0o755 });
  const r = push(f, [], { PATH: `${bin}${path.delimiter}${process.env.PATH}` });
  assert.strictEqual(r.word, 'refused', r.out + r.err);
  assert.strictEqual(remoteTip(f), foreign, 'the remote keeps its tip');
});

test('#tag-namesake-base: a tag spelled like base does not stand for the base branch, so a foreign remote tip is not overwritten.', () => {
  const { f, foreign } = foreignRemote();
  git(['fetch', '-q', 'origin', BRANCH], f.repo);
  git(['tag', 'main', foreign], f.repo);
  const r = push(f);
  assert.strictEqual(r.word, 'refused', r.out + r.err);
  assert.strictEqual(remoteTip(f), foreign, 'the remote keeps its tip');
});

test('#killed-ancestry: an ancestry check a signal ends is no verdict, never a tip that is no ancestor.', () => {
  const f = fixture();
  git(['push', '-q', 'origin', BRANCH], f.repo);
  const before = remoteTip(f);
  const r = push(f, [], fakeGit('merge-base', 'kill -KILL $$'));
  assert.deepStrictEqual([r.status, r.word], [3, 'refused'], r.out + r.err);
  assert.match(r.out, /^local merge-base no verdict$/m);
  assert.strictEqual(remoteTip(f), before);
});

test('#base-not-on-remote: a base the remote has no branch of is named, never read as an unreachable remote.', () => {
  const { f, foreign } = foreignRemote();
  git(['branch', 'gone', 'main'], f.repo);
  const s = spawnDecided(process.execPath, [scopePath, 'push', '--root', f.root, '--remote', 'origin', '--base', 'gone'], { cwd: f.repo, encoding: 'utf8' }, 'scope.js push');
  assert.strictEqual(s.stdout.split('\n')[0], 'push-failed', s.stdout + s.stderr);
  assert.match(s.stdout, /the remote has no branch gone/);
  assert.strictEqual(remoteTip(f), foreign);
});

test('#base-printable: a base the remote has no branch of is named with its zero-width character as an escape.', () => {
  const { f } = foreignRemote();
  git(['branch', 'go\u200bne', 'main'], f.repo);
  const r = push(f, [], {}, 'go\u200bne');
  assert.match(r.out, /the remote has no branch go\\u\{200b\}ne/, r.out + r.err);
});

test('#deleted-elsewhere: a scope branch the remote held and holds no more is not put back.', () => {
  const f = fixture();
  assert.strictEqual(push(f).word, 'pushed');
  git(['branch', '-q', '-D', BRANCH], f.origin);
  const r = push(f);
  assert.deepStrictEqual([r.status, r.word], [3, 'remote-gone'], r.out + r.err);
  assert.strictEqual(remoteTip(f), null);
});

test('#prefix-namesake: a branch the remote holds under a base spelling with another remote\'s prefix is no base to judge the remote tip against.', () => {
  const { f, foreign } = foreignRemote();
  git(['remote', 'add', 'upstream', path.join(f.repo, 'nowhere')], f.repo);
  git(['fetch', '-q', 'origin', BRANCH], f.repo);
  git(['push', '-q', 'origin', `${foreign}:refs/heads/upstream/main`], f.repo);
  const r = push(f, [], {}, 'upstream/main');
  assert.deepStrictEqual([r.status, r.word], [3, 'push-failed'], r.out + r.err);
  assert.match(r.out, /no branch upstream\/main/, r.out);
  assert.strictEqual(remoteTip(f), foreign, 'the remote keeps its tip');
});
