'use strict';

// handover.js: the `handover` verb, which puts a run's scope branch, integration branch, and open slice branches on the
// remote in one call (ADR 0354).
//
// The scope and integration branch take the push mode of `scope.js push`. An open slice branch is `slice/<scope>/<id>` of a
// row not at `merged` that holds a commit of its own, and `push-record.js` says which remote tip its push may replace. One
// branch's failure keeps no other from being pushed. It then deletes the remote branch of each slice whose merge a scope or
// integration tip it pushed holds, as `slice-merge.js` judges it (INV-0204). The
// verb prints `<outcome> <branch>` per branch, its details and hand command indented below it, or `nothing <reason>`.
// Outcomes: pushed, overwritten, refused, missing, invalid-name, no-verdict, timed-out, not-attempted, no-remote-value,
// config-unreadable, unknown-remote, unreachable, credential-rejected, remote-rejected, hook-refused, push-failed, and for a
// landed slice deleted, kept, delete-failed, which change no exit status. After a
// timeout or an unreachable remote, the later calls of the same step print `skipped <reason>` and start no network call,
// until its `--final` call tries once more (`handover-skip.js`). The verb writes those two records to the run root and
// nothing else.

const fs = require('fs');
const path = require('path');
const { localRead, refuseKilled, resolveCommit } = require('./git-spawn.js');
const { drivePath } = require('./drive-path.js');
const { resolveRemote } = require('./remote.js');
const { fail } = require('./refusal.js');
const { checkSliceId, readLines, getHeader, tableRowIndexes, splitRow } = require('./ledger.js');
const { parseArgs, gitCall, shownRemote, shellWord, boundEnded, pushTimeoutMs, CREDENTIAL_RE, UNREACHABLE_RE, leaseRejected, remoteRejection, statusLine, gitOwnText } = require('./push.js');
const { judgeContainment } = require('./containment.js');
const { printable } = require('./printable.js');
const { knownTips, recordTips, stillAt, recordConfirmed } = require('./push-record.js');
const { mergedSlices, sliceMerged, listRemoteSlices, slicesListed } = require('./slice-merge.js');
const { deleteLeased } = require('./branch-delete.js');
const { skipped, recordSkip, clearSkip } = require('./handover-skip.js');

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

// The outcomes that say the remote was away, after which the later calls of the step are skipped.
const AWAY = ['timed-out', 'unreachable'];

const NOT_ATTEMPTED = ['not-attempted', 'the time all pushes of this handover share was spent'];

// The outcome of a network call that did not succeed: `call` is null where it never started.
function networkFailure(cwd, call) {
  if (call === null) return NOT_ATTEMPTED;
  if (call.signal != null) return ['timed-out', `a network call was ${boundEnded(cwd, call.signal)}`];
  return [CREDENTIAL_RE.test(gitOwnText(call.stderr)) ? 'credential-rejected' : 'unreachable'];
}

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

// One push of `refspec` with `flags`, as `[word]` where it landed and as the failure's outcome otherwise.
function pushOnce(cwd, network, remote, flags, refspec, word) {
  const pushed = network(['push', ...flags, '--end-of-options', remote, refspec]);
  if (pushed === null || pushed.signal != null) return networkFailure(cwd, pushed);
  return pushed.status === 0 ? [word] : pushFailure(cwd, remote, pushed);
}

const isAncestor = (cwd, tip, local) => answered('merge-base', ['merge-base', '--is-ancestor', '--end-of-options', tip, local], cwd).status === 0;

// The commits `range` holds, one printable line each, or a line saying `shown` could not be listed.
function commitLines(cwd, range, shown) {
  const listed = localRead(['log', '--oneline', '--no-decorate', '--end-of-options', range], cwd);
  return listed.status === 0 ? listed.stdout.split('\n').filter(Boolean).map(printable) : [`(could not list ${shown})`];
}

// The scope or integration branch by the push mode of `scope.js push` (ADR 0167, INV-0169), as `[outcome, ...details]`.
// `localBase` is the full ref `base` names here.
function handoverBranch(cwd, network, remote, base, localBase, name, local) {
  const ref = `refs/heads/${name}`;
  const push = (flags, word) => pushOnce(cwd, network, remote, ['-u', ...flags], `${ref}:${ref}`, word);
  const { tip, failure } = remoteTip(cwd, network, remote, ref, MOVED);
  if (failure) return failure;
  if (!tip || isAncestor(cwd, tip, local)) return push([], 'pushed');
  const judge = (against) => {
    const result = judgeContainment(cwd, against, tip, null);
    // A local read a signal ended leaves the not-contained answer no verdict (INV-0009).
    if (result.unread) fail(`git ${result.unread.verb} was ended by signal ${result.unread.signal}`, { noVerdict: result.unread });
    return result;
  };
  // The base this machine holds judges first, at no network cost, then the remote's own base where that is another commit.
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
  return ['refused', `the remote branch at ${tip} carries commits base ${base} does not hold:`, ...commitLines(cwd, `${judged.judgedBase}..${tip}`, `${base}..${tip}`)];
}

// The ledger rows not at `merged`, as `{ id, name }` with the slice branch each names in `scope`, one per id.
function openSlices(ledger, scope) {
  const ids = tableRowIndexes(ledger).map((i) => splitRow(ledger[i])).filter((cells) => cells[5] !== 'merged').map((cells) => cells[0]);
  return [...new Set(ids)].map((id) => ({ id, name: `slice/${scope}/${id}` }));
}

// Why a slice's branch name is unusable, as one printable line, or null. The id is judged before git reads the name it forms.
function invalidSliceName(cwd, id, name) {
  try {
    checkSliceId(id);
  } catch (e) {
    if (!e.isRefusal) throw e;
    return printable(e.message);
  }
  return answered('check-ref-format', ['check-ref-format', `refs/heads/${name}`], cwd).status === 0 ? null : 'git takes no branch of that name';
}

// Whether `local` holds a commit that none of the local `branches` holds. A read git answers with a failure counts as one,
// so the work is pushed.
function hasOwnCommit(cwd, local, branches) {
  const held = branches.map((b) => localTip(cwd, b)).filter(Boolean).map((sha) => `^${sha}`);
  const own = answered('rev-list', ['rev-list', '--max-count=1', local, ...held], cwd);
  return own.status !== 0 || own.stdout.trim() !== '';
}

// One slice branch, as `[outcome, ...details]`: a fast-forward where the remote has no tip or one `local` is built on, a
// push under a lease on a tip the record of `root` knows, and a refusal on any other (INV-0169).
function handoverSlice(cwd, network, remote, root, name, local) {
  const ref = `refs/heads/${name}`;
  const { tip, failure } = remoteTip(cwd, network, remote, ref, MOVED);
  if (failure) return failure;
  const known = knownTips(root, name);
  const forward = !tip || isAncestor(cwd, tip, local);
  if (!forward && !known.includes(tip)) {
    return ['refused', `the remote branch at ${tip} is no tip this machine pushed or built on, and holds commits the local branch does not:`, ...commitLines(cwd, `${local}..${tip}`, `${local}..${tip}`)];
  }
  // Written before the push, so a push cut off with an unknown result leaves a record of what the remote may hold: a remote
  // tip `local` is built on, or `local` itself.
  try {
    recordTips(root, name, [...known, ...(forward && tip ? [tip] : []), local]);
  } catch (e) {
    return ['push-failed', `the record of pushed tips cannot be written (${e.code || e.message}), so nothing was pushed`];
  }
  // The push names the commit judged and recorded: an implementer may move the branch meanwhile. A push of a commit takes no `-u`.
  const outcome = pushOnce(cwd, network, remote, forward ? [] : [`--force-with-lease=${ref}:${tip}`], `${local}:${ref}`, forward ? 'pushed' : 'overwritten');
  if (outcome[0] === 'pushed' || outcome[0] === 'overwritten') {
    try {
      recordTips(root, name, [local]);
    } catch { /* the record written before the push already holds this tip */ }
  }
  return outcome;
}

// Deletes the remote branch of each `merged` slice whose merge one of `held` holds, the tips this handover put on the
// remote. Yields `{ outcome, name, details, away }` for each branch it judged, `away` true where the remote was away.
function* deleteLanded(cwd, network, remote, root, scope, ledger, held) {
  const merged = mergedSlices(ledger);
  if (!merged.size || !held.length) return;
  const listed = network(listRemoteSlices(remote, scope));
  if (listed === null || listed.status !== 0) {
    const [word, detail] = networkFailure(cwd, listed);
    yield { outcome: 'delete-failed', name: `slice/${scope}/*`, details: [`the remote's slice branches could not be listed: ${detail || word}`], away: AWAY.includes(word) };
    return;
  }
  for (const { name, tip } of slicesListed(listed.stdout, scope)) {
    const id = name.slice(`slice/${scope}/`.length);
    if (!merged.has(id)) continue;
    try {
      if (!held.some((holder) => sliceMerged(cwd, root, holder, name, tip, merged.get(id)))) {
        yield { outcome: 'kept', name, details: [`the remote branch at ${tip} is no tip of a merge the ledger records a range for and this handover pushed`] };
        continue;
      }
    } catch (e) {
      if (!e.noVerdict) throw e;
      yield { outcome: 'kept', name, details: noVerdict(e).slice(1) };
      continue;
    }
    const { word, text, away } = deleteLeased(cwd, network, remote, name, tip);
    if (word === 'gone') continue;
    const outcome = word === 'deleted' ? word : word === 'kept-moved' ? 'kept' : 'delete-failed';
    yield { outcome, name, details: [printable(text.replace(/^:? /, ''))], away };
  }
}

function verbHandover(cwd, args) {
  const final = args.includes('--final');
  const { root, remote: given, base } = parseArgs(args.filter((a) => a !== '--final'), 'handover', ['--root', '--base']);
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
  // Cleared before the try, so a `--final` call that is itself cut off leaves the next step no record.
  if (final) clearSkip(root);
  else if (skipped(root)) {
    console.log('skipped the remote was unreachable or timed out earlier in this step; the step\'s last handover tries again');
    process.exitCode = NONE_PUSHED_EXIT;
    return;
  }
  const scope = path.basename(path.resolve(cwd, root));
  const integration = `integration/${scope}`;
  const { remote, unusable } = namedRemote(cwd, given, remotes);
  const network = sharedBound(cwd);
  // The outcome of one branch, or null where there is nothing of it to push. `id` is a slice's id. It notes the local tip it
  // pushes on `target`.
  const handOver = (target) => {
    const { id, name } = target;
    if (id !== undefined) {
      const invalid = invalidSliceName(cwd, id, name);
      if (invalid) return ['invalid-name', invalid];
    }
    const local = localTip(cwd, name);
    target.local = local;
    // Only the scope branch has to exist: a run may have no integration branch, and a slice not started has no branch.
    if (!local) return name === branch ? unusable || ['missing', 'no local branch of that name'] : null;
    if (id !== undefined) {
      if (!hasOwnCommit(cwd, local, [branch, integration])) return null;
      return unusable || handoverSlice(cwd, network, remote, root, name, local);
    }
    return unusable || handoverBranch(cwd, network, remote, base, baseRef(base, remotes), name, local);
  };
  let total = 0;
  let done = 0;
  // The tips of the scope and integration branch this handover put on the remote: a landed slice is judged against them.
  const held = [];
  // The slices come last, so a spent bound costs the branches that carry landed work last.
  for (const target of [{ name: branch }, { name: integration }, ...openSlices(ledger, scope)]) {
    let outcome;
    try {
      outcome = handOver(target);
    } catch (e) {
      if (!e.noVerdict) throw e;
      outcome = noVerdict(e);
    }
    if (outcome === null) continue;
    const [word, ...details] = outcome;
    const name = printable(target.name);
    total++;
    console.log(`${word} ${name}`);
    for (const line of details) console.log(`  ${line}`);
    if (!final && AWAY.includes(word)) recordSkip(root);
    if (word === 'pushed' || word === 'overwritten') {
      done++;
      // A slice's push names the commit. The other two name the branch.
      if (target.id !== undefined || stillAt(cwd, target.name, target.local)) {
        recordConfirmed(root, target.name, target.local);
        if (target.id === undefined) held.push(target.local);
      }
    }
    // Only a configured remote's name is shown: any other value may be a URL holding a token. An invalid name goes into no command.
    else if (word !== 'invalid-name') console.log(`  run by hand: git push -u ${remote ? shownRemote(remote) : '<remote>'} ${shellWord(name)}`);
  }
  for (const { outcome, name, details, away } of deleteLanded(cwd, network, remote, root, scope, ledger, held)) {
    console.log(`${outcome} ${printable(name)}`);
    for (const line of details) console.log(`  ${line}`);
    if (!final && away) recordSkip(root);
  }
  if (done < total) process.exitCode = done ? SOME_PUSHED_EXIT : NONE_PUSHED_EXIT;
}

module.exports = { verbHandover, answered, localTip, sharedBound, networkFailure, remoteTip, invalidSliceName };
