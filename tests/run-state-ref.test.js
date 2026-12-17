'use strict';

// Suite for the run-state push of `scope.js step clear` and `step block` (ADR 0202, INV-0179, INV-0009). Real
// repositories and a real bare remote throughout. The repository and its remote are built once per process, and each case
// works in its own copy.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { scopePath, writeOperatorConfig } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { assertSpawnDecided, SPAWN_CEILING_MS } = require('./spawn-verdict');
const { pushRunState } = require('../plugin/lib/run-state-ref.js');
const { declineWithReason } = require('./proc-receive-hook');

after(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});

const SCOPE = 'push-scope';
const made = [];

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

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
  fs.mkdirSync(path.join(repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'docs', 'agents', 'code-management.md'), '# CM\n\n- **Remote:** `origin`. Confirm.\n');
  fs.writeFileSync(path.join(repo, 'README.md'), 'x\n');
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  git(['remote', 'add', 'origin', origin], repo);
}, 'run-state-ref-template-');

function fixture({ scope = SCOPE, files = true, doc = true } = {}) {
  const copy = copyFixture(template(), 'run-state-ref-');
  made.push(copy);
  const repo = path.join(copy, 'repo');
  const origin = path.join(copy, 'origin');
  git(['remote', 'set-url', 'origin', origin], repo);
  if (!doc) fs.rmSync(path.join(repo, 'docs'), { recursive: true });
  const root = path.join(repo, '.superdev', 'scopes', scope);
  fs.mkdirSync(path.join(root, 'reports', 'S1'), { recursive: true });
  fs.writeFileSync(path.join(root, 'ledger.md'), '# Ledger — x\n\n**Stage:** planned\n**Step:** implement\n');
  if (files) {
    fs.writeFileSync(path.join(root, 'dod.md'), 'dod\n');
    fs.writeFileSync(path.join(root, 'trace.jsonl'), '{"ts":"2026-01-01T00:00:00.000Z","slice":"scope","kind":"step","op":"set","name":"implement"}\n');
    fs.writeFileSync(path.join(root, 'interfaces.md'), 'iface\n');
    fs.writeFileSync(path.join(root, 'reports', 'S1', 'progress.md'), 'p\n');
  } else {
    fs.rmSync(path.join(root, 'reports'), { recursive: true });
  }
  return { repo, origin, root };
}

function step(f, sub = 'clear', env = {}) {
  const r = spawnSync(process.execPath, [scopePath, 'step', sub, '--root', f.root], {
    cwd: f.repo,
    encoding: 'utf8',
    timeout: SPAWN_CEILING_MS,
    killSignal: 'SIGKILL',
    env: { ...process.env, ...env },
  });
  assertSpawnDecided(r, 'scope.js step ' + sub);
  return r;
}

const refName = `refs/superdev/${SCOPE}`;
const remoteTip = (f, scope = SCOPE) => {
  const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/superdev/${scope}`], { cwd: f.origin, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};
const remoteFiles = (f) => git(['ls-tree', '-r', '--name-only', refName], f.origin).split('\n').filter(Boolean);
const ledgerOf = (f) => fs.readFileSync(path.join(f.root, 'ledger.md'), 'utf8');

test('#first-push: the ref is absent; the tree holds exactly the handoff items, byte for byte.', () => {
  const f = fixture();
  const r = step(f);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /run-state: sent/);
  assert.deepStrictEqual(remoteFiles(f), ['dod.md', 'interfaces.md', 'reports/S1/progress.md', 'trace.jsonl', 'trace.jsonl.digest']);
  assert.strictEqual(git(['show', `${refName}:interfaces.md`], f.origin), 'iface');
  assert.strictEqual(git(['show', `${refName}:reports/S1/progress.md`], f.origin), 'p');
});

test('#tails: a run root holding an Output tail pushes a ref that holds no tail (INV-0240).', () => {
  const f = fixture();
  fs.mkdirSync(path.join(f.root, 'tails'));
  fs.writeFileSync(path.join(f.root, 'tails', 'abc.log'), 'secret output\n');
  const r = step(f);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(remoteFiles(f), ['dod.md', 'interfaces.md', 'reports/S1/progress.md', 'trace.jsonl', 'trace.jsonl.digest']);
});

test('#block and #parentless: block pushes the same way; a second push is a parentless commit.', () => {
  const f = fixture();
  step(f, 'block');
  const first = remoteTip(f);
  assert.ok(first, 'block pushes');
  fs.appendFileSync(path.join(f.root, 'interfaces.md'), 'more\n');
  const r = step(f, 'block');
  assert.match(r.stdout, /run-state: sent/);
  assert.notStrictEqual(remoteTip(f), first);
  assert.strictEqual(git(['rev-list', '--count', refName], f.origin), '1', 'no history');
  assert.strictEqual(git(['rev-list', '--parents', '-n1', refName], f.origin), remoteTip(f), 'no parent');
});

test('#stage-ends-step: a stage write that closes the standing step sends the ref, so implement\'s ticks in dod.md reach it (ADR 0206); a stage write with no standing step sends nothing.', () => {
  const f = fixture();
  fs.writeFileSync(path.join(f.root, 'dod.md'), '- [x] works — S1 — met: green\n');
  const set = (stage) => {
    const r = spawnSync(process.execPath, [scopePath, 'stage', 'set', stage, '--root', f.root], { cwd: f.repo, encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL' });
    assertSpawnDecided(r, 'scope.js stage set');
    return r;
  };
  const r = set('merged');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /run-state: sent/, r.stdout);
  assert.strictEqual(git(['show', `${refName}:dod.md`], f.origin), '- [x] works — S1 — met: green');
  const tip = remoteTip(f);
  const again = set('reviewed');
  assert.strictEqual(again.status, 0, again.stderr);
  assert.doesNotMatch(again.stdout, /run-state:/, 'no standing step, nothing sent');
  assert.strictEqual(remoteTip(f), tip);
});

test('#closed-sends-nothing: wrap-up deletes the ref before its `stage set closed`, which closes the standing step; that write sends nothing, so a closed run leaves no ref on the remote.', () => {
  const f = fixture();
  fs.writeFileSync(path.join(f.root, 'ledger.md'), '# Ledger — x\n\n**Stage:** shipped\n**Step:** wrap-up\n');
  pushRunState(f.root, f.repo);
  assert.ok(remoteTip(f), 'ref sent');
  const del = spawnSync(process.execPath, [scopePath, 'run-state', 'delete', '--root', f.root], { cwd: f.repo, encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL' });
  assertSpawnDecided(del, 'scope.js run-state delete');
  assert.strictEqual(remoteTip(f), null, 'ref deleted');
  const r = spawnSync(process.execPath, [scopePath, 'stage', 'set', 'closed', '--root', f.root], { cwd: f.repo, encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL' });
  assertSpawnDecided(r, 'scope.js stage set');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.doesNotMatch(ledgerOf(f), /\*\*Step:\*\*/, 'the step closed');
  assert.doesNotMatch(r.stdout, /run-state:/, r.stdout);
  assert.strictEqual(remoteTip(f), null, 'no ref after close');
});

test('#lease: another clone moved the ref; the push refuses, the remote stays, the ledger write is done.', () => {
  const f = fixture();
  step(f, 'block');
  const other = path.join(path.dirname(f.repo), 'other');
  git(['clone', '-q', f.origin, other], path.dirname(f.repo));
  git(['config', 'user.email', 't@e.com'], other);
  git(['config', 'user.name', 't'], other);
  git(['fetch', '-q', 'origin', `${refName}:refs/tmp/x`], other);
  fs.writeFileSync(path.join(other, 'z'), 'z');
  git(['add', 'z'], other);
  git(['commit', '-q', '-m', 'z'], other);
  git(['push', '-q', '--force', 'origin', `HEAD:${refName}`], other);
  const moved = remoteTip(f);
  const r = step(f, 'clear');
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /run-state: refused/);
  assert.strictEqual(remoteTip(f), moved, 'remote unchanged');
  assert.doesNotMatch(ledgerOf(f), /\*\*Step:\*\*/, 'ledger write done');
});

// A remote whose pre-receive hook prints `lines` on stderr and exits 1.
function declineWith(f, lines) {
  const hook = path.join(f.origin, 'hooks', 'pre-receive');
  fs.writeFileSync(hook, `#!/bin/sh\n${lines.map((l) => `echo '${l}' >&2`).join('\n')}\nexit 1\n`, { mode: 0o755 });
  return hook;
}

test('#remote-declined (triage #435): a pre-receive hook declines the push; it reads not sent, quotes the `! [remote rejected]` line, and never moved.', () => {
  const f = fixture();
  declineWith(f, ['push declined by policy']);
  const out = pushRunState(f.root, f.repo);
  assert.match(out, /^run-state: not sent: ! \[remote rejected\] \S+ -> refs\/superdev\/push-scope \(pre-receive hook declined\)$/, out);
  assert.doesNotMatch(out, /moved/, out);
  assert.strictEqual(remoteTip(f), null, 'nothing landed');
});

test('#remote-text-shaped-like-lease: a declining hook that prints git\'s lease-rejection lines still reads not sent, never moved, also behind a U+2028 or a carriage return.', () => {
  const f = fixture();
  declineWith(f, [' ! [rejected]        x -> refs/superdev/push-scope (stale info)', ' ! [rejected]        x -> refs/superdev/push-scope (fetch first)',
    'declined  ! [rejected] x -> refs/superdev/push-scope (stale info)', 'declined\r ! [rejected] x -> refs/superdev/push-scope (fetch first)']);
  const out = pushRunState(f.root, f.repo);
  assert.match(out, /^run-state: not sent: ! \[remote rejected\] .*\(pre-receive hook declined\)$/, out);
  assert.doesNotMatch(out, /moved/, out);
});

// A remote whose proc-receive hook declines every pushed `refs/superdev` ref with `reason`, a reason git prints itself.
function declineRunStateWith(f, reason) {
  declineWithReason(f.origin, reason);
  git(['config', '--add', 'receive.procReceiveRefs', 'refs/superdev'], f.origin);
}
const seenTips = (f) => git(['for-each-ref', '--format=%(refname)', 'refs/superdev-seen/'], f.repo);

for (const [tag, brk] of [['newline', '\n'], ['carriage-return', '\r']]) {
  test(`#forged-lease-${tag}: a declined send whose reason breaks its line with a ${tag} and forges git's lease-rejection line reads not sent, never moved, and records no seen tip (INV-0216).`, () => {
    const f = fixture();
    declineRunStateWith(f, `x${brk} ! [rejected] x -> ${refName} (stale info)`);
    const out = pushRunState(f.root, f.repo);
    assert.match(out, /^run-state: not sent: ! \[remote rejected\] \S+ -> refs\/superdev\/push-scope \(x$/, JSON.stringify(out));
    assert.strictEqual(remoteTip(f), null, 'nothing landed');
    assert.strictEqual(seenTips(f), '', 'no seen tip is recorded');
  });
}

test('#delete-declined-absent-reason: a declined delete whose reason reads `remote ref does not exist` reads not deleted and keeps the seen tip.', () => {
  const { deleteRunState } = require('../plugin/lib/run-state-ref.js');
  const f = fixture();
  assert.match(pushRunState(f.root, f.repo), /run-state: sent/);
  const seen = seenTips(f);
  declineRunStateWith(f, 'remote ref does not exist');
  const out = deleteRunState(f.root, f.repo);
  assert.match(out, /^run-state: not deleted: ! \[remote rejected\] refs\/superdev\/push-scope \(remote ref does not exist\)$/, out);
  assert.ok(remoteTip(f), 'ref kept');
  assert.strictEqual(seenTips(f), seen, 'the seen tip stays');
});

test('#delete-remote-text-absent: a failed delete whose `remote:` line reads `remote ref does not exist`, under a status line other than `! [remote rejected]`, reads not deleted and keeps the seen tip (INV-0216).', () => {
  const f = fixture();
  assert.match(pushRunState(f.root, f.repo), /run-state: sent/);
  const seen = seenTips(f);
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'run-state-ref-bin-'));
  made.push(bin);
  const stderr = `remote: error: unable to delete '${refName}': remote ref does not exist\\nTo origin\\n ! [remote failure]   ${refName} (remote failed to report status)\\nerror: failed to push some refs\\n`;
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\nif [ "$1" = push ]; then printf "${stderr}" >&2; exit 1; fi\nexec '${realGit}' "$@"\n`, { mode: 0o755 });
  const r = spawnSync(process.execPath, [scopePath, 'run-state', 'delete', '--root', f.root], { cwd: f.repo, encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL', env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` } });
  assertSpawnDecided(r, 'scope.js run-state delete');
  assert.match(r.stdout, /run-state: not deleted: /, r.stdout);
  assert.strictEqual(seenTips(f), seen, 'the seen tip stays');
});

test('#first-send-lease: a machine that never saw the ref sends with an empty lease against a ref another clone put there; it reads moved.', () => {
  const f = fixture();
  const other = git(['-c', 'user.name=t', '-c', 'user.email=t@e', 'commit-tree', git(['mktree'], f.origin), '-m', 'other'], f.origin);
  git(['update-ref', refName, other], f.origin);
  const out = pushRunState(f.root, f.repo);
  assert.match(out, /^run-state: refused, the remote ref moved since this machine last saw it: /, out);
  assert.strictEqual(remoteTip(f), other, 'remote unchanged');
});

test('#delete-declined: a run-state delete the remote declines quotes the `! [remote rejected]` line.', () => {
  const { deleteRunState } = require('../plugin/lib/run-state-ref.js');
  const f = fixture();
  assert.match(pushRunState(f.root, f.repo), /run-state: sent/);
  declineWith(f, ['deletes are not allowed']);
  const out = deleteRunState(f.root, f.repo);
  assert.match(out, /^run-state: not deleted: ! \[remote rejected\] refs\/superdev\/push-scope \(pre-receive hook declined\)$/, out);
  assert.ok(remoteTip(f), 'ref kept');
});

test('#remote-rejection-redacted: the quoted `! [remote rejected]` line prints no URL or credential, with and without a remote argument.', () => {
  const { remoteRejection, lastLine } = require('../plugin/lib/push.js');
  const line = ' ! [remote rejected] main -> main (see https://user:tok@example.com/policy)';
  const stderr = `remote: no\nTo https://user:tok@example.com/r.git\n${line}\nerror: failed to push some refs to 'https://user:tok@example.com/r.git'\n`;
  for (const remote of [undefined, 'origin', 'https://user:tok@example.com/r.git']) {
    const out = remoteRejection({ stderr }, remote);
    assert.strictEqual(out, lastLine({ stderr: line }, remote), 'replaced as lastLine replaces it');
    assert.doesNotMatch(out, /tok|example\.com/, out);
    assert.match(out, /^! \[remote rejected\] main -> main \(see /, out);
  }
  assert.strictEqual(remoteRejection({ stderr: 'remote: ! [remote rejected] x (y)\nerror: failed\n' }), null, 'a remote: line is the remote\'s own text');
});

test('#unreachable and #unknown remote: reported, status 0, ledger written.', () => {
  const f = fixture();
  git(['remote', 'set-url', 'origin', path.join(f.origin, 'missing')], f.repo);
  const r = step(f);
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /run-state: not sent/);
  assert.doesNotMatch(ledgerOf(f), /\*\*Step:\*\*/);
  const g = fixture();
  git(['remote', 'remove', 'origin'], g.repo);
  const r2 = step(g);
  assert.strictEqual(r2.status, 0);
  assert.match(r2.stdout, /run-state: not sent/);
});

// The step names the configured bound and still clears the step.
test('#hung-worktree: a pre-push hook outlasts the bound, with `info.json` only in the main checkout, read by a step run from a linked worktree.', () => {
  const f = fixture();
  const hook = path.join(f.repo, '.git', 'hooks', 'pre-push');
  fs.writeFileSync(hook, '#!/bin/sh\nexec sleep 8\n');
  fs.chmodSync(hook, 0o755);
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: 1500 } });
  const wtDir = fs.mkdtempSync(path.join(os.tmpdir(), 'run-state-ref-wt-'));
  made.push(wtDir);
  const wt = path.join(wtDir, 'tree');
  git(['worktree', 'add', '-q', '--detach', wt], f.repo);
  const r = step({ ...f, repo: wt }, 'clear');
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /bound of 1500 ms \(code-host\.pushTimeoutMs in \.superdev\/info\.json/);
  assert.strictEqual(remoteTip(f), null);
  assert.doesNotMatch(ledgerOf(f), /\*\*Step:\*\*/);
});

test('#no-doc and #no-remote-value: nothing pushed, one note.', () => {
  const f = fixture({ doc: false });
  const r = step(f);
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout.trim().split('\n').length, 1);
  assert.match(r.stdout, /no docs\/agents\/code-management.md/);
  assert.strictEqual(remoteTip(f), null);
  const g = fixture();
  fs.writeFileSync(path.join(g.repo, 'docs', 'agents', 'code-management.md'), '# CM\n');
  const r2 = step(g);
  assert.match(r2.stdout, /no Remote: value/);
  assert.strictEqual(remoteTip(g), null);
});

test('#checkout-untouched (INV-0179): status, index, and HEAD are unchanged across a push.', () => {
  const f = fixture();
  git(['add', '-A', '--', 'docs'], f.repo);
  const snap = () => [git(['status', '--porcelain'], f.repo), git(['write-tree'], f.repo), git(['rev-parse', 'HEAD'], f.repo), git(['symbolic-ref', 'HEAD'], f.repo)];
  const before = snap();
  step(f, 'block');
  assert.ok(remoteTip(f));
  assert.deepStrictEqual(snap(), before);
});

test('#bad-ref-name: a scope git rejects pushes nothing and says so.', () => {
  const f = fixture({ scope: 'bad..name' });
  const r = step(f);
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /no usable ref name/);
  assert.strictEqual(git(['for-each-ref', 'refs/superdev'], f.origin), '');
});

test('#empty: no item exists, an empty tree is pushed.', () => {
  const f = fixture({ files: false });
  const r = step(f);
  assert.match(r.stdout, /run-state: sent/);
  assert.deepStrictEqual(remoteFiles(f), ['trace.jsonl', 'trace.jsonl.digest'], 'only the trace the step itself wrote, with its digest');
});

test('#url-remote: a `Remote:` given as a URL records a seen tip, so a second push succeeds.', () => {
  const f = fixture();
  const url = 'file://' + f.origin;
  fs.writeFileSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'), `# CM\n\n- **Remote:** \`${url}\`.\n`);
  assert.match(step(f, 'block').stdout, /run-state: sent/);
  fs.appendFileSync(path.join(f.root, 'interfaces.md'), 'more\n');
  const r = step(f, 'block');
  assert.match(r.stdout, /run-state: sent/, r.stdout);
  assert.doesNotMatch(r.stdout, /seen tip/);
});

test('#seed-remote: the seeds\' `- **Remote**: ` spelling (colon outside the bold) names the remote too.', () => {
  const f = fixture();
  fs.writeFileSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'), '# CM\n\n- **Remote**: `origin` (GitHub). Confirm with `git remote -v`.\n');
  const r = step(f, 'clear');
  assert.match(r.stdout, /run-state: sent/, r.stdout);
  assert.ok(remoteTip(f), 'the ref is on the remote');
});

test('#seen-unwritable:the push lands but the seen tip cannot be recorded; the line says the next push refuses.', () => {
  const f = fixture();
  fs.writeFileSync(path.join(f.repo, '.git', 'refs', 'superdev-seen'), 'blocker');
  const r = step(f, 'block');
  assert.match(r.stdout, /run-state: sent .*\(recording the seen tip failed, the next send will refuse\)/, r.stdout);
});

test('#empty-tree: a root with none of the handoff items pushes an empty tree.', () => {
  const f = fixture({ files: false });
  fs.rmSync(path.join(f.root, 'trace.jsonl'), { force: true });
  const out = pushRunState(f.root, f.repo);
  assert.match(out, /run-state: sent/, out);
  assert.deepStrictEqual(remoteFiles(f), []);
});

test('#delete: `scope.js run-state delete` removes the remote ref and the local seen ref; no lease.', () => {
  const del = (f, env = {}) => {
    const r = spawnSync(process.execPath, [scopePath, 'run-state', 'delete', '--root', f.root], { cwd: f.repo, encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL', env: { ...process.env, ...env } });
    assertSpawnDecided(r, 'scope.js run-state delete');
    return r;
  };
  const f = fixture();
  step(f);
  assert.ok(remoteTip(f), 'sent');
  const r = del(f);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /run-state: deleted/, r.stdout);
  assert.strictEqual(remoteTip(f), null, 'remote ref gone');
  assert.strictEqual(git(['for-each-ref', 'refs/superdev-seen'], f.repo), '', 'seen ref cleared');
  // A remote ref that moved since this machine saw it is deleted all the same: no lease.
  assert.match(pushRunState(f.root, f.repo), /run-state: sent/);
  const moved = git(['-c', 'user.name=t', '-c', 'user.email=t@e', 'commit-tree', git(['rev-parse', `${refName}^{tree}`], f.origin), '-m', 'moved'], f.origin);
  git(['update-ref', refName, moved], f.origin);
  assert.strictEqual(del(f).status, 0);
  assert.strictEqual(remoteTip(f), null, 'moved ref deleted');
  // Already absent: no error.
  const again = del(f);
  assert.strictEqual(again.status, 0, again.stderr);
  assert.match(again.stdout, /run-state: (no ref|deleted)/, again.stdout);
  // A push git itself fails with the missing-ref wording reports no ref, exit 0 (a local bare repository exits 0 for a
  // missing ref, so a git on PATH stands in; a remote's reason carrying that wording is a decline, #delete-declined-absent-reason).
  assert.match(pushRunState(f.root, f.repo), /run-state: sent/);
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'run-state-ref-bin-'));
  made.push(bin);
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\nif [ "$1" = push ]; then echo "error: unable to delete '${refName}': remote ref does not exist" >&2; exit 1; fi\nexec '${realGit}' "$@"\n`, { mode: 0o755 });
  const absent = del(f, { PATH: `${bin}${path.delimiter}${process.env.PATH}` });
  assert.strictEqual(absent.status, 0, absent.stderr);
  assert.match(absent.stdout, /run-state: no ref /, absent.stdout);
  git(['update-ref', '-d', refName], f.origin);
  // A real failure whose text says "unable to delete" is not an absent ref: reported as not deleted, exit 0.
  assert.match(pushRunState(f.root, f.repo), /run-state: sent/);
  const hook = path.join(f.origin, 'hooks', 'pre-receive');
  fs.writeFileSync(hook, '#!/bin/sh\necho "unable to delete: locked" >&2\nexit 1\n', { mode: 0o755 });
  const locked = del(f);
  assert.strictEqual(locked.status, 0, locked.stderr);
  assert.match(locked.stdout, /run-state: not deleted: /, locked.stdout);
  assert.ok(remoteTip(f), 'ref kept');
  fs.rmSync(hook);
  // No Remote: value: no error.
  const g = fixture({ doc: false });
  const n = del(g);
  assert.strictEqual(n.status, 0, n.stderr);
  assert.match(n.stdout, /run-state: not deleted, /, n.stdout);
  // Unreachable remote: reported, exit 0.
  const h = fixture();
  git(['remote', 'set-url', 'origin', path.join(h.repo, 'nonexistent')], h.repo);
  const u = del(h);
  assert.strictEqual(u.status, 0, u.stderr);
  assert.match(u.stdout, /run-state: not deleted: /, u.stdout);
});


test('#unreadable-doc (INV-0213): a code-management.md that exists but cannot be read is reported by name on send, fetch, and delete, never read as no remote.', () => {
  const { fetchRunState, deleteRunState } = require('../plugin/lib/run-state-ref.js');
  const f = fixture();
  step(f);
  const tip = remoteTip(f);
  assert.ok(tip, 'sent while the document is readable');
  const doc = path.join(f.repo, 'docs', 'agents', 'code-management.md');
  fs.rmSync(doc);
  fs.mkdirSync(doc);
  const failure = /docs\/agents\/code-management\.md cannot be read \(EISDIR\)/;
  fs.writeFileSync(path.join(f.root, 'ledger.md'), '# Ledger — x\n\n**Stage:** planned\n**Step:** implement\n');
  const r = step(f);
  assert.strictEqual(r.status, 0, 'the step end stands: best-effort');
  assert.match(r.stdout, /^run-state: not sent, /m);
  assert.match(r.stdout, failure);
  const g = fixture({ files: false });
  fs.rmSync(path.join(g.repo, 'docs', 'agents', 'code-management.md'));
  fs.mkdirSync(path.join(g.repo, 'docs', 'agents', 'code-management.md'));
  const fetched = fetchRunState(g.root, g.repo);
  assert.match(fetched, /^run-state: not fetched, /);
  assert.match(fetched, failure);
  const deleted = deleteRunState(f.root, f.repo);
  assert.match(deleted, /^run-state: not deleted, /);
  assert.match(deleted, failure);
  assert.strictEqual(remoteTip(f), tip, 'the remote ref stays');
});
