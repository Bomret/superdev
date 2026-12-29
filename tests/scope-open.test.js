'use strict';

// Suite for `scope.js open`: how a `/superdev:plan` run is set up or rejoined in one call — the lock check, the cut
// or reuse of the scope branch, the run lock, the empty `planned` ledger, and the plan step. Real git repositories
// and a real bare remote throughout. Each case builds its own fixture.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { scopePath, call, fetchBound, writeOperatorConfig } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');
const { STALENESS_MS } = require('../plugin/lib/run-lock.js');
const { fakeGit } = require('./fake-git');

after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const BRANCH = 'feat/open-me';
const made = [];

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function tmp(prefix) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  made.push(dir);
  return dir;
}

function commit(repo, file, body, msg) {
  fs.writeFileSync(path.join(repo, file), body);
  git(['add', file], repo);
  git(['commit', '-q', '-m', msg], repo);
  return git(['rev-parse', 'HEAD'], repo);
}

// A repository with `main` pushed to a bare `origin`.
// It is built once into a template and copied for each case.
const template = templateOnce((dir) => {
  const repo = path.join(dir, 'repo');
  const origin = path.join(dir, 'origin');
  fs.mkdirSync(repo);
  fs.mkdirSync(origin);
  git(['init', '-q', '--bare', '-b', 'main'], origin);
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 'test@example.com'], repo);
  git(['config', 'user.name', 'test'], repo);
  commit(repo, 'README.md', 'x\n', 'init');
  git(['remote', 'add', 'origin', origin], repo);
  git(['push', '-q', 'origin', 'main'], repo);
}, 'scope-open-template-');

function fixture() {
  const copy = copyFixture(template(), 'scope-open-');
  made.push(copy);
  const repo = path.join(copy, 'repo');
  const origin = path.join(copy, 'origin');
  git(['remote', 'set-url', 'origin', origin], repo);
  const root = path.join(repo, '.superdev', 'scopes', 'open-me');
  return { repo, origin, root, scopetree: path.join(root, 'scopetree'), lock: path.join(root, 'run.lock') };
}

function open(f, extra = [], label = BRANCH) {
  const result = spawnDecided(process.execPath, [scopePath, 'open', label, '--base', 'main', ...extra], {
    cwd: f.repo,
    encoding: 'utf8'
  }, 'scope.js open');
  const lines = result.stdout.split('\n');
  const nonce = (lines.find((l) => l.startsWith('lock ')) || '').slice('lock '.length);
  return { status: result.status, out: result.stdout, err: result.stderr, word: lines[0], nonce };
}

const ledger = (f) => fs.readFileSync(path.join(f.root, 'ledger.md'), 'utf8');
const trace = (f) => fs.readFileSync(path.join(f.root, 'trace.jsonl'), 'utf8');
const count = (text, re) => (text.match(re) || []).length;
const scope = (f, ...argv) => execFileSync(process.execPath, [scopePath, ...argv, '--root', f.root], { cwd: f.repo, encoding: 'utf8' });
const age = (file, ms) => {
  const t = (Date.now() - ms) / 1000;
  fs.utimesSync(file, t, t);
};

test('#fresh-cut: no branch, no ledger — the branch is cut from base into the scopetree, and the lock, the empty planned ledger, and the plan step are written.', () => {
  const f = fixture();
  const r = open(f);
  assert.strictEqual(r.status, 0, `open exits 0: ${r.err}`);
  assert.strictEqual(r.word, 'cut', `prints the outcome first: ${r.out}`);
  assert.ok(r.out.includes(`root ${f.root}`), `prints the run root: ${r.out}`);
  assert.match(r.nonce, /^[0-9a-f]+$/, 'prints the lock nonce');
  assert.strictEqual(git(['rev-parse', '--abbrev-ref', 'HEAD'], f.scopetree), BRANCH, 'the scopetree holds the scope branch');
  assert.strictEqual(git(['rev-parse', 'HEAD'], f.scopetree), git(['rev-parse', 'main'], f.repo), 'cut from base');
  assert.strictEqual(fs.readFileSync(f.lock, 'utf8'), `plan ${r.nonce}\n`, 'the lock names the nonce');
  const l = ledger(f);
  assert.match(l, /\*\*Stage:\*\* planned/, 'the ledger enters at planned');
  assert.match(l, /\*\*Anchor:\*\* pending/, 'the anchor reads pending');
  assert.match(l, /\*\*Step:\*\* plan/, 'the plan step stands');
  assert.match(fs.readFileSync(path.join(f.repo, '.gitignore'), 'utf8'), /^\.superdev\/$/m, '.superdev/ is git-ignored');
  assert.strictEqual(trace(f).split('\n').filter(Boolean).length, 1, 'the trace holds one record, no init');
  assert.strictEqual(count(trace(f), /"kind":"step","op":"set","name":"plan"/g), 1, 'the step is traced');

  // #repeat: the same run calls again with its nonce — nothing is cut, the step is not traced twice.
  const again = open(f, ['--lock', r.nonce]);
  assert.strictEqual(again.status, 0, `the repeat exits 0: ${again.err}`);
  assert.strictEqual(again.word, 'existing', `the repeat reads existing: ${again.out}`);
  assert.strictEqual(again.nonce, r.nonce, 'the repeat keeps the nonce');
  assert.strictEqual(count(trace(f), /"kind":"step","op":"set","name":"plan"/g), 1, 'a repeat call records no second start');

  // #locked: another session, while the step stands and the lock is fresh, is stopped and writes nothing.
  const before = ledger(f);
  const other = open(f);
  assert.strictEqual(other.status, 3, `a second session exits 3: ${other.out}`);
  assert.strictEqual(other.word, 'locked', `prints locked: ${other.out}`);
  assert.strictEqual(ledger(f), before, 'the ledger is unchanged');
  assert.strictEqual(fs.readFileSync(f.lock, 'utf8'), `plan ${r.nonce}\n`, 'the lock is unchanged');

  // #finished-run: once the earlier run cleared its step, a fresh lock no longer holds the run.
  scope(f, 'step', 'clear');
  const next = open(f);
  assert.strictEqual(next.status, 0, `a later run exits 0: ${next.err}`);
  assert.strictEqual(next.word, 'existing', `a later run reads existing: ${next.out}`);
  assert.notStrictEqual(next.nonce, r.nonce, 'a later run writes its own nonce');
  assert.strictEqual(count(trace(f), /"kind":"step","op":"set","name":"plan"/g), 2, 'a later run records a start of its own');

  // #stale-lock: a lock past the bound holds nothing, even with a step standing.
  age(f.lock, STALENESS_MS + 60000);
  const late = open(f);
  assert.strictEqual(late.status, 0, `a stale lock lets the run in: ${late.err}`);
  assert.strictEqual(late.word, 'existing');
});

test('#locked-before-cut: a fresh lock with no ledger stops the run before anything is cut.', () => {
  const f = fixture();
  fs.mkdirSync(f.root, { recursive: true });
  fs.writeFileSync(f.lock, 'plan abc123\n');
  const r = open(f);
  assert.strictEqual(r.status, 3, `exits 3: ${r.out}`);
  assert.strictEqual(r.word, 'locked');
  assert.ok(!fs.existsSync(f.scopetree), 'no scopetree is cut');
  assert.ok(!fs.existsSync(path.join(f.root, 'ledger.md')), 'no ledger is written');
  assert.strictEqual(spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${BRANCH}`], { cwd: f.repo }).status, 1, 'no branch is created');
});

test('#reused: the name exists and base holds its content — the branch is reused and re-pointed to base.', () => {
  const f = fixture();
  git(['branch', BRANCH, 'main'], f.repo);
  commit(f.repo, 'later.md', 'y\n', 'later');
  const r = open(f);
  assert.strictEqual(r.status, 0, `exits 0: ${r.err}`);
  assert.strictEqual(r.word, 'reused', `prints reused: ${r.out}`);
  assert.strictEqual(git(['rev-parse', 'HEAD'], f.scopetree), git(['rev-parse', 'main'], f.repo), 're-pointed to base');
});

test('#tag-namesake: a tag named like the base branch decides nothing — the cut takes the branch, and an unmerged scope branch stays not-contained.', () => {
  const unmerged = fixture();
  git(['checkout', '-q', '-b', BRANCH], unmerged.repo);
  commit(unmerged.repo, 'work.md', 'w\n', 'real work');
  git(['tag', 'main'], unmerged.repo);
  git(['checkout', '-q', 'refs/heads/main'], unmerged.repo);
  git(['symbolic-ref', 'HEAD', 'refs/heads/main'], unmerged.repo);
  const kept = git(['rev-parse', `refs/heads/${BRANCH}`], unmerged.repo);
  const stopped = open(unmerged);
  assert.deepStrictEqual([stopped.status, stopped.word], [3, 'not-contained'], stopped.out + stopped.err);
  assert.match(stopped.out, /real work/, 'lists the commit at risk');
  assert.strictEqual(git(['rev-parse', `refs/heads/${BRANCH}`], unmerged.repo), kept, 'the branch is not reset');

  const fresh = fixture();
  git(['tag', 'main', git(['commit-tree', '-m', 'elsewhere', 'HEAD^{tree}'], fresh.repo)], fresh.repo);
  const r = open(fresh);
  assert.deepStrictEqual([r.status, r.word], [0, 'cut'], r.out + r.err);
  assert.strictEqual(git(['rev-parse', 'HEAD'], fresh.scopetree), git(['rev-parse', 'refs/heads/main'], fresh.repo), 'cut from the branch');
});

test('#unread-base: a killed read of the base branch stops the cut as not-contained and names the read.', () => {
  const f = fixture();
  git(['branch', BRANCH], f.repo);
  const { env } = fakeGit({ match: '^rev-parse --verify --quiet --end-of-options refs/heads/main' });
  const r = spawnDecided(process.execPath, [scopePath, 'open', BRANCH, '--base', 'main'], { cwd: f.repo, encoding: 'utf8', env }, 'scope.js open');
  assert.deepStrictEqual([r.status, r.stdout.split('\n')[0]], [3, 'not-contained'], r.stdout + r.stderr);
  assert.match(r.stdout, /no verdict/, 'names the read');
});

// The code-management document names the remote every refetch below reaches (INV-0203).
test('#not-contained: the name exists with commits base never took — the commits and the rename remedy are named, and nothing is written.', () => {
  const f = fixture();
  const codeMgmt = (remote) => {
    fs.mkdirSync(path.join(f.repo, 'docs', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'), `# Code host\n\n- **Remote:** \`${remote}\`\n`);
  };
  codeMgmt('origin');
  git(['checkout', '-q', '-b', BRANCH], f.repo);
  commit(f.repo, 'work.md', 'w\n', 'real work');
  git(['checkout', '-q', 'main'], f.repo);
  const r = open(f);
  assert.strictEqual(r.status, 3, `exits 3: ${r.out}`);
  assert.strictEqual(r.word, 'not-contained');
  assert.match(r.out, /real work/, 'lists the commit at risk');
  assert.match(r.out, new RegExp(`remedy: git branch -m ${BRANCH} ${BRANCH}-\\d{4}-\\d{2}-\\d{2}`), 'names the rename remedy');
  assert.doesNotMatch(r.out, /^refetch /m, 'a refetch that brought the base marks nothing');
  assert.ok(!fs.existsSync(f.root), 'nothing is written');

  // A not-contained answer whose refetch ended without a base carries no verdict (INV-0003, INV-0009): the stop names the
  // mark `contained` prints for it, as its last line, with the same exit.
  const failed = open(f, ['--remote', 'nowhere']);
  assert.strictEqual(failed.status, 3, `a failed refetch exits 3: ${failed.out}`);
  assert.strictEqual(failed.word, 'not-contained');
  assert.strictEqual(failed.out.trimEnd().split('\n').pop(), 'refetch failed', `a failed refetch is marked: ${failed.out}`);
  // A configured remote of any name is the one the refetch reaches: an unreachable `upstream` is marked failed while the
  // reachable `origin` stands beside it. An explicit `--remote` wins over the configured value.
  git(['remote', 'add', 'upstream', path.join(f.repo, '..', 'no-such-upstream')], f.repo);
  codeMgmt('upstream');
  const viaUpstream = open(f);
  assert.strictEqual(viaUpstream.status, 3, `exits 3: ${viaUpstream.out}`);
  assert.strictEqual(viaUpstream.out.trimEnd().split('\n').pop(), 'refetch failed', `the configured upstream is refetched: ${viaUpstream.out}`);
  const explicit = open(f, ['--remote', 'origin']);
  assert.strictEqual(explicit.status, 3, `exits 3: ${explicit.out}`);
  assert.doesNotMatch(explicit.out, /^refetch /m, `an explicit --remote origin wins over the configured upstream: ${explicit.out}`);
  codeMgmt('origin');
  // The refetch runs under the operator's `code-host.pushTimeoutMs` bound (`.superdev/info.json`), the bound `contained`
  // takes. A bound this run measured, under a remote that stalls past it but ends well short of the 60 s default: the
  // configured bound ends the refetch, so the stop is marked timed-out rather than failed.
  const bound = fetchBound();
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: bound } });
  const hang = path.join(f.repo, '..', 'hang.sh');
  fs.writeFileSync(hang, `#!/bin/sh\nexec sleep ${Math.ceil(bound / 1000) + 4}\n`, { mode: 0o755 });
  const uploadpack = (script) => git(['config', 'remote.origin.uploadpack', `'${script.replace(/'/g, `'\\''`)}'`], f.repo);
  uploadpack(hang);
  const hung = open(f);
  assert.strictEqual(hung.status, 3, `a refetch its bound ended exits 3: ${hung.out}`);
  assert.strictEqual(hung.out.trimEnd().split('\n').pop(), 'refetch timed-out', `a refetch the configured bound ended is marked: ${hung.out}`);
  // A remote that answers after 6 s, past the 5 s built-in refetch bound, under a configured bound well above that wait plus a
  // healthy fetch (ten of this run's measured bounds, so a loaded machine still clears it): the refetch brings the base, so
  // the stop is the verdict and carries no mark.
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: 6000 + 10 * bound } });
  const slow = path.join(f.repo, '..', 'slow.sh');
  fs.writeFileSync(slow, '#!/bin/sh\nsleep 6\nexec git-upload-pack "$@"\n', { mode: 0o755 });
  uploadpack(slow);
  const late = open(f);
  assert.strictEqual(late.status, 3, `a late refetch still answers not-contained: ${late.out}`);
  assert.doesNotMatch(late.out, /^refetch /m, `a refetch within the configured bound brings the base: ${late.out}`);
  assert.ok(!fs.existsSync(f.root), 'nothing is written');
});

test('#no-configured-remote (INV-0203): no `--remote` and no `Remote:` value — `open` reaches no remote, though one named `origin` exists, and judges against the local base, so the stop carries no refetch mark.', () => {
  const f = fixture();
  git(['remote', 'set-url', 'origin', path.join(f.repo, '..', 'no-such-remote')], f.repo);
  git(['checkout', '-q', '-b', BRANCH], f.repo);
  commit(f.repo, 'work.md', 'w\n', 'real work');
  git(['checkout', '-q', 'main'], f.repo);
  const r = open(f);
  assert.strictEqual(r.status, 3, `exits 3: ${r.out}`);
  assert.strictEqual(r.word, 'not-contained', `stops not-contained: ${r.out}`);
  assert.doesNotMatch(r.out, /^refetch /m, `no refetch ran: ${r.out}`);
});

test('#dirty: a contained branch whose scopetree holds an uncommitted change stops before the reset.', () => {
  const f = fixture();
  git(['branch', BRANCH, 'main'], f.repo);
  git(['worktree', 'add', '-q', f.scopetree, BRANCH], f.repo);
  fs.writeFileSync(path.join(f.scopetree, 'scratch.md'), 'keep me\n');
  const r = open(f);
  assert.strictEqual(r.status, 3, `exits 3: ${r.out}`);
  assert.strictEqual(r.word, 'dirty');
  assert.match(r.out, /scratch\.md/, 'names what status reported');
  assert.ok(fs.existsSync(path.join(f.scopetree, 'scratch.md')), 'the change survives');
  assert.ok(!fs.existsSync(path.join(f.root, 'ledger.md')), 'no ledger is written');
});

test('#dirty-printed: a changed file name prints with each unsafe character shown as an escape.', () => {
  const f = fixture();
  git(['config', 'core.quotepath', 'false'], f.repo);
  git(['branch', BRANCH, 'main'], f.repo);
  git(['worktree', 'add', '-q', f.scopetree, BRANCH], f.repo);
  fs.writeFileSync(path.join(f.scopetree, 'scr\u009b\u200batch.md'), 'x\n');
  const r = open(f);
  assert.strictEqual(r.word, 'dirty');
  assert.ok(r.out.includes('scr\\u{9b}\\u{200b}atch.md'), r.out);
  assert.doesNotMatch(r.out, /[\u009b\u200b]/);
});

test('#held: a different worktree holds the branch.', () => {
  const f = fixture();
  git(['branch', BRANCH, 'main'], f.repo);
  const elsewhere = path.join(tmp('scope-open-elsewhere-'), 'wt');
  git(['worktree', 'add', '-q', elsewhere, BRANCH], f.repo);
  const r = open(f);
  assert.strictEqual(r.status, 3, `exits 3: ${r.out}`);
  assert.strictEqual(r.word, 'held');
  assert.ok(r.out.includes(elsewhere), 'names the holding worktree');
});

test('#held: the holding worktree\'s path holds a newline and is named whole.', () => {
  const f = fixture();
  git(['branch', BRANCH, 'main'], f.repo);
  const elsewhere = path.join(tmp('scope-open-elsewhere-'), 'w\nt');
  git(['worktree', 'add', '-q', elsewhere, BRANCH], f.repo);
  const r = open(f);
  assert.strictEqual(r.word, 'held');
  assert.ok(r.out.includes(elsewhere.replace('\n', '\\u{a}')), 'names the holding worktree whole, on one line: ' + r.out);
});

test('#closed: a closed ledger from a retired label is rotated aside, and the run is cut fresh.', () => {
  const f = fixture();
  fs.mkdirSync(f.root, { recursive: true });
  fs.writeFileSync(path.join(f.root, 'ledger.md'), `# Ledger — open-me\n\n**Stage:** closed\n**Branch:** ${BRANCH}\n`);
  const r = open(f);
  assert.strictEqual(r.status, 0, `exits 0: ${r.err}`);
  assert.strictEqual(r.word, 'cut');
  assert.match(ledger(f), /\*\*Stage:\*\* planned/, 'a new planned ledger');
  assert.ok(fs.readdirSync(f.root).some((n) => /^ledger-closed-/.test(n)), 'the closed ledger is rotated aside');
});

test('#refusals: a later stage, a branch the planned ledger does not name, and a missing --base refuse with exit 1.', () => {
  const f = fixture();
  fs.mkdirSync(f.root, { recursive: true });
  fs.writeFileSync(path.join(f.root, 'ledger.md'), `# Ledger — open-me\n\n**Stage:** implementing\n**Branch:** ${BRANCH}\n`);
  const r = open(f);
  assert.strictEqual(r.status, 1, 'a later stage refuses');
  assert.match(r.err, /stage "implementing"/);
  fs.writeFileSync(path.join(f.root, 'ledger.md'), `# Ledger — open-me\n\n**Stage:** planned\n**Branch:** fix/open-me\n`);
  const other = open(f);
  assert.strictEqual(other.status, 1, 'another branch refuses');
  assert.match(other.err, /names the branch fix\/open-me/);
  const noBase = spawnDecided(process.execPath, [scopePath, 'open', BRANCH], { cwd: f.repo, encoding: 'utf8' }, 'scope.js open without --base');
  assert.strictEqual(noBase.status, 1, 'a missing --base refuses');
  assert.match(noBase.stderr, /--base/);
});

test('#in-process refusals: an unresolvable base and a scopetree git cannot read refuse with exit 1 and write nothing.', () => {
  const refused = (f, argv) => {
    const r = call(argv, '', f.repo);
    assert.strictEqual(r.ok, false, `${argv.join(' ')} refuses`);
    assert.strictEqual(r.out, '', `${argv.join(' ')} prints nothing`);
    return r;
  };
  const f = fixture();
  const err = refused(f, ['open', BRANCH, '--base', 'nope']);
  assert.match(err.err, /open: the base nope does not resolve to a commit/);
  assert.strictEqual(err.exitCode, undefined, 'a refusal exits 1');
  assert.ok(!fs.existsSync(f.root), 'an unresolvable base writes no run root');
  assert.strictEqual(git(['branch', '--list', BRANCH], f.repo), '', 'and cuts no branch');

  const g = fixture();
  assert.strictEqual(open(g).status, 0, 'a first open cuts the branch');
  fs.rmSync(path.join(g.root, 'ledger.md'));
  fs.rmSync(g.lock);
  fs.writeFileSync(path.join(g.scopetree, '.git'), 'gitdir: /nonexistent/gitdir\n');
  const broken = refused(g, ['open', BRANCH, '--base', 'main']);
  assert.match(broken.err, /open: git status in .* failed/);
  assert.ok(!fs.existsSync(path.join(g.root, 'ledger.md')) && !fs.existsSync(g.lock), 'an unreadable scopetree writes no ledger and no lock');
});

// #unreadable: a run lock or a ledger open cannot read refuses with one `open:` line and no stack trace.
const refusal = (r, ...names) => {
  assert.strictEqual(r.status, 1, `exits 1: ${r.out}${r.err}`);
  const lines = r.err.trimEnd().split('\n');
  assert.strictEqual(lines.length, 1, `one stderr line: ${r.err}`);
  assert.match(lines[0], /^open: /, `the line starts open: ${r.err}`);
  for (const n of names) assert.ok(lines[0].includes(n), `the line names ${n}: ${r.err}`);
};
const noCut = (f) => {
  assert.ok(!fs.existsSync(f.scopetree), 'no scopetree is cut');
  assert.strictEqual(git(['branch', '--list', BRANCH], f.repo), '', 'no branch is cut');
};

test('#lock-dir: a directory at the lock path.', () => {
  const f = fixture();
  fs.mkdirSync(f.lock, { recursive: true });
  refusal(open(f), f.lock, 'EISDIR');
  noCut(f);
  assert.ok(!fs.existsSync(path.join(f.root, 'ledger.md')), 'no ledger is written');
  assert.ok(fs.statSync(f.lock).isDirectory(), 'the directory stays in place');
});

test('#lock-symlink: a dangling symlink at the lock path; nothing is written through it.', () => {
  const f = fixture();
  fs.mkdirSync(f.root, { recursive: true });
  const target = path.join(f.repo, 'elsewhere.lock');
  fs.symlinkSync(target, f.lock);
  refusal(open(f), f.lock, 'symbolic link');
  noCut(f);
  assert.ok(!fs.existsSync(target), 'the link target still does not exist');
  assert.ok(fs.lstatSync(f.lock).isSymbolicLink(), 'the link stays in place');
});

test('#ledger-unreadable: a directory at the ledger path.', () => {
  const f = fixture();
  const ledgerAt = path.join(f.root, 'ledger.md');
  fs.mkdirSync(ledgerAt, { recursive: true });
  refusal(open(f), ledgerAt, 'EISDIR');
  noCut(f);
});

test('#lock-write-fails: the lock write after the branch is set up fails; a second open once the cause is gone reuses it.', () => {
  if (process.platform !== 'win32' && process.getuid() !== 0) {
    const f = fixture();
    assert.strictEqual(open(f).status, 0, 'a first open cuts the branch');
    scope(f, 'step', 'clear');
    fs.rmSync(f.lock);
    fs.chmodSync(f.root, 0o555);
    let r;
    try {
      r = open(f);
    } finally {
      fs.chmodSync(f.root, 0o755);
    }
    refusal(r, f.lock, 'EACCES', BRANCH, f.scopetree);
    const again = open(f);
    assert.strictEqual(again.status, 0, `a second open succeeds: ${again.err}`);
    assert.strictEqual(again.word, 'existing', `reuses the branch: ${again.out}`);
  }
});

test('#lock-write-fails, fresh run: the lock write after cut() fails before any ledger exists; a second open reuses the cut.', () => {
  if (process.platform !== 'win32' && process.getuid() !== 0) {
    const f = fixture();
    fs.mkdirSync(f.scopetree, { recursive: true });
    fs.chmodSync(f.root, 0o555);
    let r;
    try {
      r = open(f);
    } finally {
      fs.chmodSync(f.root, 0o755);
    }
    refusal(r, f.lock, 'EACCES', BRANCH, f.scopetree);
    const again = open(f);
    assert.strictEqual(again.status, 0, `a second open of a fresh run succeeds: ${again.err}`);
    assert.strictEqual(again.word, 'reused', `reuses the branch and scopetree: ${again.out}`);
  }
});

test('#unreadable-doc (INV-0213): a code-management.md that cannot be read stops the cut with no --remote, naming the failure; --remote still wins.', () => {
  const f = fixture();
  const doc = path.join(f.repo, 'docs', 'agents', 'code-management.md');
  fs.mkdirSync(doc, { recursive: true });
  git(['branch', BRANCH, 'main'], f.repo);
  const r = open(f);
  assert.strictEqual(r.status, 1, r.out);
  assert.match(r.err, /open: docs\/agents\/code-management\.md cannot be read \(EISDIR\)/);
  assert.strictEqual(fs.existsSync(path.join(f.root, 'ledger.md')), false, 'no ledger written');
  const named = open(f, ['--remote', 'origin']);
  assert.strictEqual(named.status, 0, `--remote is used whatever the document's state: ${named.out}${named.err}`);
});

test('#printed: the lock content and a commit subject print no control or invisible character, each line kept.', () => {
  const EVIL = '\u001b[31m\u009b\u200b';
  const locked = fixture();
  fs.mkdirSync(locked.root, { recursive: true });
  fs.writeFileSync(locked.lock, `plan ab${EVIL}c123\n`);
  const l = open(locked);
  assert.strictEqual(l.word, 'locked', l.out);
  assert.match(l.out, /names another session: plan abc123\n/);
  const ahead = fixture();
  git(['checkout', '-q', '-b', BRANCH], ahead.repo);
  commit(ahead.repo, 'work.md', 'w\n', `real ${EVIL}work`);
  git(['checkout', '-q', 'main'], ahead.repo);
  const n = open(ahead);
  assert.strictEqual(n.word, 'not-contained', n.out);
  assert.match(n.out, /real work\n/);
});

test('#prefix-namesake: a base with a configured remote\'s prefix is never a local branch of that name, so an unmerged scope branch is not reused and no branch is cut from it.', () => {
  const f = fixture();
  git(['remote', 'add', 'upstream', path.join(f.repo, 'nowhere')], f.repo);
  git(['checkout', '-q', '-b', BRANCH], f.repo);
  const work = commit(f.repo, 'work.md', 'w\n', 'real work');
  git(['checkout', '-q', 'main'], f.repo);
  git(['branch', 'upstream/main', work], f.repo);
  const run = (env = process.env) => spawnDecided(process.execPath, [scopePath, 'open', BRANCH, '--base', 'upstream/main', '--remote', 'origin'], { cwd: f.repo, encoding: 'utf8', env }, 'scope.js open');
  const missing = run();
  assert.strictEqual(missing.status, 1, missing.stdout + missing.stderr);
  assert.match(missing.stderr, /base upstream\/main does not resolve/);
  const killed = run(fakeGit({ match: '^remote$' }).env);
  assert.deepStrictEqual([killed.status, killed.stdout.split('\n')[0]], [3, 'not-contained'], killed.stdout + killed.stderr);
  git(['update-ref', 'refs/remotes/upstream/main', 'refs/heads/main'], f.repo);
  const stopped = run();
  assert.deepStrictEqual([stopped.status, stopped.stdout.split('\n')[0]], [3, 'not-contained'], stopped.stdout + stopped.stderr);
  assert.doesNotMatch(stopped.stdout, /refetch/, 'another remote\'s base is asked of no remote');
  git(['branch', '-D', BRANCH], f.repo);
  git(['update-ref', '-d', 'refs/remotes/upstream/main'], f.repo);
  const cut = run();
  assert.strictEqual(cut.status, 1, `no branch is cut from the namesake: ${cut.stdout}`);
});
