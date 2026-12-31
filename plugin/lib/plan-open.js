'use strict';

// plan-open.js: the `open` verb, which sets up or rejoins a `/superdev:plan` run in one idempotent call — the lock
// check, the cut or reuse of the scope branch (references/scope-branch.md `## Cutting the scope branch`), the run
// lock, the empty `planned` ledger, and the plan step.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { takeOption } = require('./options.js');
const { readLines, getHeader, refuseUnderRevision, ledgerPath } = require('./ledger.js');
const { gitSpawn, refResolves, listWorktrees } = require('./git-spawn.js');
const { judgeContainment, refetchMark, unreadMark } = require('./containment.js');
const { resolveRemote } = require('./remote.js');
const { pushTimeoutMs } = require('./push.js');
const { typedBase, refetchRemote } = require('./remote-ref.js');
const { mainWorkTree } = require('./main-work-tree.js');
const { verbInit, verbStep, validateLabel } = require('./ledger-lifecycle.js');
const { appendTrace } = require('./trace-log.js');
const { checkRun } = require('./run-check.js');
const { readLock: readRunLock, lockJudge } = require('./run-lock.js');
const { SESSION_ID_RE } = require('./session-transcript.js');
const { preRunRecords } = require('./pre-run-lock.js');
const { printableLines, visible } = require('./printable.js');

// Every outcome that set up nothing exits with this status, apart from the 1 a refusal exits with.
const STOPPED_EXIT = 3;

// The anchor an empty ledger carries until §6 writes the store and the full `init` replaces it.
const PENDING_ANCHOR = 'pending';

function parseArgs(args) {
  const label = args[0];
  if (!label || label.startsWith('--')) fail('open needs a <type>/<slug> label');
  const opts = { label };
  const flags = { '--base': 'base', '--remote': 'remote', '--lock': 'lock', '--session': 'session' };
  const rest = args.slice(1);
  while (rest.length) {
    const flag = rest[0];
    if (!Object.hasOwn(flags, flag)) fail(`open: unrecognized argument "${flag}"`);
    // A `--session` value that is no session id, an unsubstituted placeholder or an empty one included, only leaves the lock without a holder.
    if (flag === '--session') {
      const value = rest[1] === undefined || rest[1].startsWith('--') ? undefined : rest[1];
      rest.splice(0, value === undefined ? 1 : 2);
      opts.session = value;
    } else opts[flags[flag]] = takeOption(rest, flag, 'open: ');
  }
  if (!opts.base) fail('open needs --base <base-ref>');
  if (opts.lock !== undefined && !/^[0-9a-f]+$/.test(opts.lock)) fail('open: --lock takes lowercase hexadecimal, the nonce a first open prints');
  return opts;
}

function realOrSelf(p) {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

// The path of the worktree that has `branch` checked out, or null.
function worktreeHolding(cwd, branch) {
  const listed = listWorktrees(cwd);
  if (listed.failure) return null;
  const holder = listed.trees.find((t) => t.branch === branch);
  return holder ? holder.path : null;
}

function git(args, cwd) {
  return gitSpawn(args, cwd, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' } });
}

function gitOrFail(args, cwd, what) {
  const r = git(args, cwd);
  if (r.status !== 0) fail(`open: ${what} failed: ${(r.stderr || '').trim() || `git exited ${r.status}`}`);
  return r;
}

// A stop: the outcome word and its lines on stdout, exit 3, nothing written.
function stop(word, lines) {
  return { word, lines, exitCode: STOPPED_EXIT };
}

// Puts `branch` in `scopetree`, creating the worktree when absent. Returns a stop when a different worktree holds it.
function attach(cwd, branch, scopetree) {
  const holder = worktreeHolding(cwd, branch);
  if (holder && realOrSelf(holder) !== realOrSelf(scopetree)) {
    return stop('held', [visible(`the branch ${branch} is checked out in another worktree: ${holder}`)]);
  }
  if (!holder) gitOrFail(['worktree', 'add', '--end-of-options', scopetree, branch], cwd, `git worktree add ${scopetree} ${branch}`);
  return null;
}

// The cut on a run with no live ledger: a new branch from base, or a contained branch reused and re-pointed.
function cut(cwd, branch, base, remote, scopetree) {
  // Never the tag of the base branch's name, which git resolves first.
  let from;
  let asked;
  try {
    from = typedBase(cwd, base, 'open');
    asked = refetchRemote(cwd, base, from, remote);
  } catch (e) {
    if (!e.noVerdict) throw e;
    // A signal ended the read that names base. On a branch that exists, containment is then not judged.
    if (!refResolves(`refs/heads/${branch}`, cwd)) throw e;
    return stop('not-contained', [`the branch ${branch} was not judged against base ${base}`, unreadMark({ unread: e.noVerdict })]);
  }
  const exists = refResolves(`refs/heads/${branch}`, cwd);
  // A remote's tracking ref that does not resolve, with no remote to fetch it from, leaves nothing to judge a branch by.
  const unfetchable = !asked && from === `refs/remotes/${base}`;
  if ((!exists || unfetchable) && !refResolves(from, cwd)) fail(`open: the base ${base} does not resolve to a commit`);
  if (!exists) {
    gitOrFail(['worktree', 'add', '-b', branch, '--end-of-options', scopetree, from], cwd, `git worktree add -b ${branch}`);
    return { word: 'cut' };
  }
  const judged = judgeContainment(cwd, from, `refs/heads/${branch}`, asked, { fetchTimeoutMs: pushTimeoutMs(cwd) });
  if (judged.verdict !== 'contained') {
    const ahead = git(['log', '--oneline', '--no-decorate', '--end-of-options', `${judged.judgedBase}..refs/heads/${branch}`], cwd);
    const commits = ahead.status === 0 ? ahead.stdout.split('\n').filter(Boolean) : [`(could not list ${base}..${branch})`];
    const date = new Date().toISOString().slice(0, 10);
    // A refetch that ended without a base leaves the answer no verdict: its mark is the stop's last line.
    const mark = refetchMark(judged);
    const unread = unreadMark(judged);
    return stop('not-contained', [
      visible(`the branch ${branch} carries commits base ${base} does not hold:`),
      ...commits.map((c) => `  ${c}`),
      visible(`remedy: git branch -m ${branch} ${branch}-${date}`),
      ...(mark ? [mark] : []),
      ...(unread ? [unread] : []),
    ]);
  }
  const held = attach(cwd, branch, scopetree);
  if (held) return held;
  const dirty = git(['status', '--porcelain'], scopetree);
  if (dirty.status !== 0) fail(`open: git status in ${scopetree} failed`);
  if (dirty.stdout.trim()) return stop('dirty', [visible(`the scopetree ${scopetree} holds uncommitted changes:`), ...dirty.stdout.trimEnd().split('\n').map((l) => `  ${visible(l)}`)]);
  // The one reset scope-branch.md's `## Cutting the scope branch` permits: on a branch containment has just proved contained.
  gitOrFail(['reset', '-q', '--hard', judged.judgedBase], scopetree, `git reset --hard ${base}`);
  return { word: 'reused' };
}

function verbOpen(cwd, args) {
  const { label, base, remote, lock, session } = parseArgs(args);
  const { slug } = validateLabel(label);
  const workTree = mainWorkTree(cwd) || cwd;
  const root = path.join(workTree, '.superdev', 'scopes', slug);
  const scopetree = path.join(root, 'scopetree');
  const lockPath = path.join(root, 'run.lock');
  // `open` names no `--root`, so it checks the run's digest itself, once, before it reads or writes a file of the run (ADR 0328).
  // The check runs once, before any path that writes. A refusal, the `locked` stop, and a cut or attach stop write no file of the run.
  // A run that passes them writes `run.lock`, writes the ledger through `verbInit` and `verbStep`, and appends a `step` record
  // beside `verbStep`; a repeat call with the same nonce at step `plan` writes `run.lock` alone.
  try {
    checkRun(root);
  } catch (e) {
    if (e.isRefusal) fail(`open: ${e.message}`);
    throw e;
  }

  let stage = null;
  let step = null;
  if (fs.existsSync(ledgerPath(root))) {
    let lines;
    try {
      lines = readLines(root);
    } catch (e) {
      fail(`open: cannot read the ledger ${ledgerPath(root)}: ${e.code || e.message}`);
    }
    refuseUnderRevision(lines, 'open');
    stage = getHeader(lines, 'Stage');
    step = getHeader(lines, 'Step');
    if (stage === 'planned') {
      const branch = getHeader(lines, 'Branch');
      if (branch !== label) fail(`open: the planned ledger under ${root} names the branch ${branch}, not ${label}`);
    } else if (stage !== 'closed') {
      fail(`open: the ledger under ${root} is at stage "${stage}" — only a planned run takes another plan`);
    }
  }
  const existing = stage === 'planned';

  // A fresh lock held by another nonce and another session stops the run. On a planned ledger the other session counts as live only
  // while its step stands, the rule /superdev:status applies (ADR 0163): a plan run that finished cleared it.
  const held = readRunLock(lockPath, 'open');
  const judge = lockJudge();
  const verdict = held && judge(held);
  // The caller's own session counts as a matching nonce: a plan interrupted before its step block re-runs in the same window (ADR 0322).
  const ownSession = Boolean(held && held.session && session !== undefined && held.session === session.toLowerCase());
  if (held && verdict.live && held.nonce !== lock && !ownSession && (!existing || step !== null)) {
    const age = verdict.bySession ? `held by the live session ${held.session}` : `under an hour old (${Math.round(held.age / 60000)} min)`;
    return report(stop('locked', [`a run lock ${age} names another session: ${held.text}`]));
  }

  let outcome;
  if (existing) {
    outcome = fs.existsSync(scopetree) ? { word: 'existing' } : attach(cwd, label, scopetree) || { word: 'existing' };
  } else {
    outcome = cut(cwd, label, base, resolveRemote(cwd, remote, 'open'), scopetree);
  }
  if (outcome.exitCode) return report(outcome);

  const nonce = lock || crypto.randomBytes(6).toString('hex');
  // Holder lines follow the first line: this call's own, once the session list names its id, else the ones a repeat call of this nonce finds.
  const sessions = session !== undefined && SESSION_ID_RE.test(session) ? judge.sessions() : {};
  const holder = sessions.ids && sessions.ids.has(session.toLowerCase())
    ? ['command=plan', 'step=plan', `session=${session.toLowerCase()}`]
    : lock && held && held.nonce === lock ? held.holderLines : [];
  // The pre-run lock's records join the holder on every call that writes holder lines, a repeat call and a revised label included; the pre-run lock stays.
  if (holder.length) for (const l of preRunRecords(cwd, session || '')) if (!holder.includes(l)) holder.push(l);
  try {
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(lockPath, [`plan ${nonce}`, ...holder].join('\n') + '\n');
  } catch (e) {
    fail(`open: cannot write the run lock ${lockPath}: ${e.code || e.message}; a second open reuses the branch ${label} and the scopetree ${scopetree}`);
  }

  if (!existing) {
    verbInit(cwd, label, 'planned', JSON.stringify({ anchor: PENDING_ANCHOR, slices: [] }), () => {}, true);
  }
  // A repeat call of the same run leaves the step it already set; every new run records a start of its own (ADR 0147).
  if (!(lock && lock === (held && held.nonce) && step === 'plan')) {
    verbStep(root, 'set', 'plan');
    appendTrace(root, { kind: 'step', op: 'set', name: 'plan' });
  }
  return report({ word: outcome.word, lines: [`lock ${nonce}`], root });
}

// A stop's lines can quote the lock's text and commit subjects, so the report prints through `printableLines` (INV-0216). A line that
// names a branch, a path, or a hand command passes `visible` where it is built. A success's `root` line is data its caller reads
// back, so it prints as written.
function report({ word, lines, exitCode, root }) {
  console.log([printableLines(word), ...(root ? [`root ${root}`] : []), printableLines(lines.join('\n'))].join('\n'));
  if (exitCode) process.exitCode = exitCode;
}

module.exports = { verbOpen };
