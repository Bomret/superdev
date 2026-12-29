'use strict';

// handover.js: the `handover` verb, which puts a run's scope branch and integration branch on the remote in one call (ADR 0354).
//
// Each branch takes the push mode of `scope.js push`, and one branch's failure keeps no other from being pushed. The
// verb prints `<outcome> <branch>` per branch, its details and hand command indented below it, or `nothing <reason>`.
// Outcomes: pushed, overwritten, refused, missing, no-verdict, timed-out, not-attempted, no-remote-value, config-unreadable,
// unknown-remote, unreachable, credential-rejected, remote-rejected, hook-refused, push-failed. It writes nothing to the run.

const fs = require('fs');
const path = require('path');
const { localRead, refuseKilled } = require('./git-spawn.js');
const { drivePath } = require('./drive-path.js');
const { resolveRemote } = require('./remote.js');
const { fail } = require('./refusal.js');
const { takeOption, takeRootOption } = require('./options.js');
const { readLines, getHeader } = require('./ledger.js');
const { gitCall, shownRemote, boundEnded, pushTimeoutMs, CREDENTIAL_RE, leaseRejected, remoteRejection, statusLine, gitOwnText } = require('./push.js');
const { judgeContainment, unreadMark } = require('./containment.js');
const { printable } = require('./printable.js');

// Every branch pushed (or nothing to push) exits 0. A usage refusal exits 1.
const SOME_PUSHED_EXIT = 5;
const NONE_PUSHED_EXIT = 3;

function parseArgs(args) {
  const opts = {};
  const flags = { '--root': 'root', '--remote': 'remote', '--base': 'base' };
  const ownFlag = (v) => Object.hasOwn(flags, v);
  const rest = [...args];
  while (rest.length) {
    const flag = rest[0];
    if (!ownFlag(flag)) fail(`handover: unrecognized argument "${flag}"`);
    opts[flags[flag]] = flag === '--root' ? takeRootOption(rest, 'handover: ') : takeOption(rest, flag, 'handover: ', ownFlag);
  }
  for (const flag of ['--root', '--base']) if (opts[flags[flag]] === undefined) fail(`handover needs ${flag} <value>`);
  return opts;
}

// A local read whose answer a branch's outcome stands on. One a signal ended refuses as no verdict (INV-0009), and the
// verb reports that branch as `no-verdict`.
function answered(verb, args, cwd) {
  const result = localRead(args, cwd);
  refuseKilled(verb, result);
  return result;
}

// The commit `refs/heads/<branch>` itself names, or null. `for-each-ref` reads no other namespace, where `rev-parse`
// would fall back to a tag or remote-tracking ref of that spelling.
function localTip(cwd, branch) {
  const ref = `refs/heads/${branch}`;
  const listed = answered('for-each-ref', ['for-each-ref', '--format=%(objectname) %(refname)', ref], cwd);
  const line = (listed.stdout || '').split('\n').find((l) => l.slice(l.indexOf(' ') + 1) === ref);
  return line ? line.slice(0, line.indexOf(' ')) : null;
}

// The one time bound every network call of a handover shares (`code-host.pushTimeoutMs`). Only the time spent in those
// calls is taken off it, so a local read keeps its own bound. `left` is what remains, 0 once it is spent. A call the
// bound ended spends all of it, whatever the clock then reads.
function sharedBound(cwd) {
  let remaining = pushTimeoutMs(cwd);
  const left = () => remaining;
  const ended = () => { remaining = 0; };
  // Runs `network` under what remains, `ms`, and takes its duration off the bound.
  const timed = (network) => {
    const start = Date.now();
    const result = network(remaining);
    remaining = Math.max(0, remaining - (Date.now() - start));
    return result;
  };
  // A git network call under what remains, or null where nothing remains and it did not start.
  const call = (args) => {
    if (!remaining) return null;
    const result = timed((ms) => gitCall(args, cwd, true, ms));
    if (result.signal != null) ended();
    return result;
  };
  return { left, ended, timed, call };
}

const NOT_ATTEMPTED = ['not-attempted', 'the time all pushes of this handover share was spent'];

// The outcome of a network call that did not succeed: `call` is null where it never started.
function networkFailure(cwd, call) {
  if (call === null) return NOT_ATTEMPTED;
  if (call.signal != null) return ['timed-out', `a network call was ${boundEnded(cwd, call.signal)}`];
  return [CREDENTIAL_RE.test(gitOwnText(call.stderr)) ? 'credential-rejected' : 'unreachable'];
}

// Git's own words for a remote it could not talk to.
const UNREACHABLE_RE = /^fatal: (unable to access|Could not read from remote repository)|does not appear to be a git repository/m;

// Whether this checkout runs a pre-push hook, `core.hooksPath` included. Git prints a relative path from `cwd`.
function hasPrePushHook(cwd) {
  const at = answered('rev-parse', ['rev-parse', '--git-path', 'hooks/pre-push'], cwd);
  if (at.status !== 0) return false;
  return fs.existsSync(path.resolve(cwd, drivePath(at.stdout.trim())));
}

const MOVED = ['push-failed', 'the remote branch moved since it was read'];

// Git's status line for a push it refused itself because the remote tip, a commit this machine holds, is no ancestor.
const NON_FAST_FORWARD_RE = /^[ \t]*! \[rejected\].*\(non-fast-forward\)/;

// The outcome of a push git answered with a failure. No line of git's or a hook's stderr is quoted but the remote's own
// rejection line, so no output shows a remote URL or a token (INV-0216). A hook that refuses leaves git no status line,
// only its closing `failed to push some refs`. That case is judged first: the hook's own output is part of stderr and
// may read like a credential failure or an unreachable remote.
function pushFailure(cwd, remote, pushed) {
  const status = statusLine(pushed.stderr);
  const own = gitOwnText(pushed.stderr);
  if (status === null && /^error: failed to push some refs/m.test(own) && hasPrePushHook(cwd)) return ['hook-refused', 'the local pre-push hook refused the push'];
  const rejected = remoteRejection(pushed, remote);
  if (rejected) return ['remote-rejected', rejected];
  if (leaseRejected(pushed.stderr) || NON_FAST_FORWARD_RE.test(status || '')) return MOVED;
  if (CREDENTIAL_RE.test(own)) return ['credential-rejected'];
  if (UNREACHABLE_RE.test(own)) return ['unreachable'];
  return ['push-failed', `git exited ${pushed.status}`];
}

// A branch or ref spelling as the branch name alone: without `refs/heads/`, `heads/`, or a remote's prefix.
function branchName(spelling, remotes) {
  const prefixes = ['refs/heads/', 'heads/', ...remotes.flatMap((r) => [`refs/remotes/${r}/`, `remotes/${r}/`, `${r}/`])];
  const prefix = prefixes.find((p) => spelling.startsWith(p));
  return prefix ? spelling.slice(prefix.length) : spelling;
}

// A fetch that failed because the remote has no ref of the name it asked for: the remote answered.
const noSuchRef = (fetched) => Boolean(fetched) && fetched.signal == null && /^fatal: couldn't find remote ref/m.test(gitOwnText(fetched.stderr));

// The remotes `git remote` lists.
function configuredRemotes(cwd) {
  const listed = localRead(['remote'], cwd);
  refuseKilled('remote', listed);
  if (listed.status !== 0) fail(`handover: git cannot list the remotes (exit ${listed.status})`);
  return listed.stdout.split('\n').filter(Boolean);
}

// The configured remote to push to as `{ remote }`, or `{ unusable }`: the outcome every branch then takes. `given` is
// the caller's `--remote`; without one the `Remote:` value of `docs/agents/code-management.md` names it.
function namedRemote(cwd, given, remotes) {
  let remote;
  try {
    remote = resolveRemote(cwd, given, 'handover');
  } catch (e) {
    if (!e.isRefusal) throw e;
    return { unusable: ['config-unreadable', e.message] };
  }
  if (!remote) return { unusable: ['no-remote-value', 'docs/agents/code-management.md names no Remote: value'] };
  if (!remotes.includes(remote)) return { unusable: ['unknown-remote', 'the remote named is no configured remote of this repository'] };
  return { remote };
}

// One branch by the push mode of `scope.js push` (ADR 0167, INV-0169), as `[outcome, ...details]`.
function handoverBranch(cwd, bound, remote, base, name, local) {
  const ref = `refs/heads/${name}`;
  const push = (flags, word) => {
    const pushed = bound.call(['push', '-u', ...flags, '--end-of-options', remote, `${ref}:${ref}`]);
    if (pushed === null || pushed.signal != null) return networkFailure(cwd, pushed);
    return pushed.status === 0 ? [word] : pushFailure(cwd, remote, pushed);
  };
  // The remote's tip comes from the call's own stdout, which no parallel fetch can replace, as it can FETCH_HEAD.
  const listed = bound.call(['ls-remote', '--end-of-options', remote, ref]);
  if (listed === null || listed.status !== 0) return networkFailure(cwd, listed);
  // ls-remote matches a pattern against the tail of each ref name, so only the exact name counts.
  const line = listed.stdout.split('\n').find((l) => l.split('\t')[1] === ref);
  if (!line) return push([], 'pushed');
  const tip = line.split('\t')[0];
  const held = () => answered('cat-file', ['cat-file', '-e', `${tip}^{commit}`], cwd).status === 0;
  if (!held()) {
    // `--refmap=` writes no remote-tracking ref: the fetch brings the commits alone.
    const fetched = bound.call(['fetch', '--no-tags', '--refmap=', '--end-of-options', remote, ref]);
    if (noSuchRef(fetched)) return MOVED;
    if (fetched === null || fetched.status !== 0) return networkFailure(cwd, fetched);
    if (!held()) return MOVED;
  }
  if (answered('merge-base', ['merge-base', '--is-ancestor', '--end-of-options', tip, local], cwd).status === 0) return push([], 'pushed');
  // The refetch asks the remote for base, so containment takes it by its branch name there.
  const from = branchName(base, [remote]);
  // The local base judges first, at no cost to the bound. With nothing left of the bound it judges alone.
  let judged = judgeContainment(cwd, from, tip, null);
  const ms = bound.left();
  if (judged.verdict !== 'contained' && ms) {
    // simplicity: the refetch runs inside the containment test, so the local reads around it are taken off the bound
    // too. Taking off the refetch alone needs `judgeContainment` to report its duration.
    judged = bound.timed((left) => judgeContainment(cwd, from, tip, remote, { fetchTimeoutMs: left }));
  }
  // The lease names the exact tip judged: a remote that moved since rejects the push.
  if (judged.verdict === 'contained') return push([`--force-with-lease=${ref}:${tip}`], 'overwritten');
  if (!ms) return NOT_ATTEMPTED;
  // A refetch of base that failed or was ended leaves no refusal this verb made (INV-0009).
  if (judged.refetch && judged.refetch.signal != null) bound.ended();
  if (noSuchRef(judged.refetch)) return ['push-failed', `the remote has no branch ${printable(from)} to judge its tip against`];
  if (judged.refetch && judged.refetch.status !== 0) return networkFailure(cwd, judged.refetch);
  const ahead = localRead(['log', '--oneline', '--no-decorate', '--end-of-options', `${judged.judgedBase}..${tip}`], cwd);
  const commits = ahead.status === 0 ? ahead.stdout.split('\n').filter(Boolean).map(printable) : [`(could not list ${base}..${tip})`];
  // A local read a signal ended leaves the not-contained answer no verdict: its mark sits beside the answer.
  const unread = unreadMark(judged);
  return ['refused', `the remote branch at ${tip} carries commits base ${base} does not hold:`, ...commits, ...(unread ? [unread] : [])];
}

function verbHandover(cwd, args) {
  const { root, remote: given, base } = parseArgs(args);
  const ledger = readLines(root);
  // A shipped or closed run's branches were deleted or are about to be, so a push would recreate one.
  const stage = getHeader(ledger, 'Stage');
  if (stage === 'shipped' || stage === 'closed') return console.log(`nothing the run is at stage ${stage}`);
  const branch = getHeader(ledger, 'Branch');
  if (!branch) fail(`handover: the ledger under ${root} carries no **Branch:** line`);
  const remotes = configuredRemotes(cwd);
  // Compared in lower case, because a case-insensitive file system resolves `Main` to `main`.
  if (branchName(branch, remotes).toLowerCase() === branchName(base, remotes).toLowerCase()) fail(`handover: the **Branch:** line names the base branch ${base}; handover never pushes base`);
  if (!remotes.length) return console.log('nothing the repository has no remote');
  const integration = `integration/${path.basename(path.resolve(cwd, root))}`;
  const { remote, unusable } = namedRemote(cwd, given, remotes);
  const bound = sharedBound(cwd);
  let total = 0;
  let done = 0;
  for (const name of [branch, integration]) {
    let outcome;
    try {
      const local = localTip(cwd, name);
      // A run with no local integration branch has none to push.
      if (!local && name === integration) continue;
      outcome = unusable || (local ? handoverBranch(cwd, bound, remote, base, name, local) : ['missing', 'no local branch of that name']);
    } catch (e) {
      if (!e.noVerdict) throw e;
      outcome = ['no-verdict', `git ${e.noVerdict.verb} was ended by signal ${e.noVerdict.signal}`];
    }
    const [word, ...details] = outcome;
    total++;
    console.log(`${word} ${name}`);
    for (const line of details) console.log(`  ${line}`);
    if (word === 'pushed' || word === 'overwritten') done++;
    // Only a configured remote's name is shown: any other value may be a URL holding a token.
    else console.log(`  run by hand: git push -u ${remote ? shownRemote(remote) : '<remote>'} ${name}`);
  }
  if (done < total) process.exitCode = done ? SOME_PUSHED_EXIT : NONE_PUSHED_EXIT;
}

module.exports = { verbHandover };
