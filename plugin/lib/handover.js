'use strict';

// handover.js: the `handover` verb, which puts a run's scope branch and integration branch on the remote in one call (ADR 0354).
//
// Each branch takes the push mode of `scope.js push`, and one branch's failure keeps no other from being pushed. The
// verb prints `<outcome> <branch>` per branch, its details and hand command indented below it, or `nothing <reason>`.
// Outcomes: pushed, overwritten, refused, missing, no-verdict, timed-out, not-attempted, no-remote-value, config-unreadable,
// unknown-remote, unreachable, credential-rejected, remote-rejected, hook-refused, push-failed. It writes nothing to the run.

const fs = require('fs');
const path = require('path');
const { localRead, refuseKilled, resolveCommit } = require('./git-spawn.js');
const { drivePath } = require('./drive-path.js');
const { resolveRemote } = require('./remote.js');
const { fail } = require('./refusal.js');
const { readLines, getHeader } = require('./ledger.js');
const { parseArgs, gitCall, shownRemote, boundEnded, pushTimeoutMs, CREDENTIAL_RE, leaseRejected, remoteRejection, statusLine, gitOwnText } = require('./push.js');
const { judgeContainment } = require('./containment.js');
const { printable } = require('./printable.js');

// Every branch pushed (or nothing to push) exits 0. A usage refusal exits 1.
const SOME_PUSHED_EXIT = 5;
const NONE_PUSHED_EXIT = 3;

// A local read whose answer a branch's outcome stands on. One a signal ended refuses as no verdict (INV-0009), and the
// verb reports that branch as `no-verdict`.
function answered(verb, args, cwd) {
  const result = localRead(args, cwd);
  refuseKilled(verb, result);
  return result;
}

// The outcome of a branch whose local read a signal ended, from the refusal that names the read.
const noVerdict = (e) => ['no-verdict', `git ${e.noVerdict.verb} was ended by signal ${e.noVerdict.signal}`];

// The commit `refs/heads/<branch>` itself names, or null. `for-each-ref` reads no other namespace, where `rev-parse`
// would fall back to a tag or remote-tracking ref of that spelling.
function localTip(cwd, branch) {
  const ref = `refs/heads/${branch}`;
  const listed = answered('for-each-ref', ['for-each-ref', '--format=%(objectname) %(refname)', ref], cwd);
  const line = (listed.stdout || '').split('\n').find((l) => l.slice(l.indexOf(' ') + 1) === ref);
  return line ? line.slice(0, line.indexOf(' ')) : null;
}

// The one time bound every network call of a handover shares (`code-host.pushTimeoutMs`), as the function that runs such a
// git call under what remains of it, or answers null where nothing remains and the call did not start. Only the time spent
// in those calls is taken off it, so a local read keeps its own bound. A call the bound ended spends all of it, whatever
// the clock then reads.
function sharedBound(cwd) {
  let remaining = pushTimeoutMs(cwd);
  return (args) => {
    if (!remaining) return null;
    const start = Date.now();
    const result = gitCall(args, cwd, true, remaining);
    remaining = result.signal != null ? 0 : Math.max(0, remaining - (Date.now() - start));
    return result;
  };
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
const BASE_MOVED = ['push-failed', 'the remote base branch moved since it was read'];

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

// The full ref a `--base` spelling names here: a remote's prefix names its remote-tracking ref, and a bare name the local
// branch, never the tag of that name git would resolve first.
function baseRef(base, remotes) {
  if (base.startsWith('refs/')) return base;
  if (/^(heads|remotes)\//.test(base)) return `refs/${base}`;
  return `refs/${remotes.some((r) => base.startsWith(`${r}/`)) ? 'remotes' : 'heads'}/${base}`;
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
    // A killed read of the top level is a refusal too, and the document was then never read.
    if (e.noVerdict) return { unusable: noVerdict(e) };
    if (!e.isRefusal) throw e;
    return { unusable: ['config-unreadable', e.message] };
  }
  if (!remote) return { unusable: ['no-remote-value', 'docs/agents/code-management.md names no Remote: value'] };
  if (!remotes.includes(remote)) return { unusable: ['unknown-remote', 'the remote named is no configured remote of this repository'] };
  return { remote };
}

// The commit the remote's branch `ref` names, brought to this machine: `{ tip }`, null where the remote has no such branch,
// or `{ failure }`, the outcome of a call that did not succeed or `moved` where the branch moved between the calls.
function remoteTip(cwd, network, remote, ref, moved) {
  // The tip comes from the call's own stdout, which no parallel fetch can replace, as it can FETCH_HEAD.
  const listed = network(['ls-remote', '--end-of-options', remote, ref]);
  if (listed === null || listed.status !== 0) return { failure: networkFailure(cwd, listed) };
  // ls-remote matches a pattern against the tail of each ref name, so only the exact name counts.
  const line = listed.stdout.split('\n').find((l) => l.split('\t')[1] === ref);
  if (!line) return { tip: null };
  const tip = line.split('\t')[0];
  const held = () => answered('cat-file', ['cat-file', '-e', `${tip}^{commit}`], cwd).status === 0;
  if (held()) return { tip };
  // `--refmap=` writes no remote-tracking ref: the fetch brings the commits alone.
  const fetched = network(['fetch', '--no-tags', '--refmap=', '--end-of-options', remote, ref]);
  if (noSuchRef(fetched)) return { failure: moved };
  if (fetched === null || fetched.status !== 0) return { failure: networkFailure(cwd, fetched) };
  return held() ? { tip } : { failure: moved };
}

// One branch by the push mode of `scope.js push` (ADR 0167, INV-0169), as `[outcome, ...details]`. `localBase` is the full
// ref `base` names here.
function handoverBranch(cwd, network, remote, base, localBase, name, local) {
  const ref = `refs/heads/${name}`;
  const push = (flags, word) => {
    const pushed = network(['push', '-u', ...flags, '--end-of-options', remote, `${ref}:${ref}`]);
    if (pushed === null || pushed.signal != null) return networkFailure(cwd, pushed);
    return pushed.status === 0 ? [word] : pushFailure(cwd, remote, pushed);
  };
  const { tip, failure } = remoteTip(cwd, network, remote, ref, MOVED);
  if (failure) return failure;
  if (!tip) return push([], 'pushed');
  if (answered('merge-base', ['merge-base', '--is-ancestor', '--end-of-options', tip, local], cwd).status === 0) return push([], 'pushed');
  // The base this machine holds judges first, at no network cost, then the remote's own base where that is another commit.
  const judge = (against) => {
    const result = judgeContainment(cwd, against, tip, null);
    // A local read a signal ended leaves the not-contained answer no verdict (INV-0009).
    if (result.unread) fail(`git ${result.unread.verb} was ended by signal ${result.unread.signal}`, { noVerdict: result.unread });
    return result;
  };
  let judged = judge(localBase);
  if (judged.verdict !== 'contained') {
    const from = branchName(base, [remote]);
    const fresh = remoteTip(cwd, network, remote, `refs/heads/${from}`, BASE_MOVED);
    if (fresh.failure) return fresh.failure;
    if (!fresh.tip) return ['push-failed', `the remote has no branch ${printable(from)} to judge its tip against`];
    if (fresh.tip !== resolveCommit(localBase, cwd)) judged = judge(fresh.tip);
  }
  // The lease names the exact tip judged: a remote that moved since rejects the push.
  if (judged.verdict === 'contained') return push([`--force-with-lease=${ref}:${tip}`], 'overwritten');
  const ahead = localRead(['log', '--oneline', '--no-decorate', '--end-of-options', `${judged.judgedBase}..${tip}`], cwd);
  const commits = ahead.status === 0 ? ahead.stdout.split('\n').filter(Boolean).map(printable) : [`(could not list ${base}..${tip})`];
  return ['refused', `the remote branch at ${tip} carries commits base ${base} does not hold:`, ...commits];
}

function verbHandover(cwd, args) {
  const { root, remote: given, base } = parseArgs(args, 'handover', ['--root', '--base']);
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
  const network = sharedBound(cwd);
  let total = 0;
  let done = 0;
  for (const name of [branch, integration]) {
    let outcome;
    try {
      const local = localTip(cwd, name);
      // A run with no local integration branch has none to push.
      if (!local && name === integration) continue;
      outcome = unusable || (local ? handoverBranch(cwd, network, remote, base, baseRef(base, remotes), name, local) : ['missing', 'no local branch of that name']);
    } catch (e) {
      if (!e.noVerdict) throw e;
      outcome = noVerdict(e);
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
