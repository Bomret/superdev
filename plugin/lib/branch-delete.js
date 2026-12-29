'use strict';

// branch-delete.js: the `branch delete` verb, which deletes a run's scope branch that base contains, locally, as its
// remote-tracking ref, and on the remote, leased on the tip the containment test judged (ADR 0274, INV-0204). The
// remote-tracking ref is deleted only once the remote branch reads deleted or gone. The run's `integration/<scope>` goes
// with it under the same rule (ADR 0354). A branch with no local branch here, at a tip this machine neither pushed nor
// fetched, also reads not contained where it takes back the branch's work (`holdsEveryChange`).

const fs = require('fs');
const path = require('path');
const { localRead, refuseKilled, resolveCommit } = require('./git-spawn.js');
const { fail } = require('./refusal.js');
const { takeOption, takeRootOption } = require('./options.js');
const { readLines, getHeader } = require('./ledger.js');
const { judgeContainment, holdsEveryChange, refetchMark, unreadMark } = require('./containment.js');
const { confirmedTips } = require('./push-record.js');
const { resolveRemote } = require('./remote.js');
const { ancestor } = require('./slice-merge.js');
const { baseRef } = require('./remote-ref.js');
const { gitCall, lastLine, shownRemote, shellWord, boundEnded, pushTimeoutMs, CREDENTIAL_RE, UNREACHABLE_RE, leaseRejected, remoteRejection, remoteDeclined, gitOwnText } = require('./push.js');

// A gate refusal (not contained, undecidable, nothing to judge) deletes nothing and exits 3. A ref kept or failed exits
// 4. A usage refusal exits 1 through `fail`, and so does a read with no verdict (ADR 0290): its one stderr line follows the
// local deletion's line where that deletion already ran.
const GATE_EXIT = 3;
const KEPT_EXIT = 4;
const DONE_WORDS = ['deleted', 'gone', 'not-reached'];

function parseArgs(args) {
  const opts = {};
  const flags = { '--root': 'root', '--base': 'base', '--remote': 'remote' };
  const ownFlag = (v) => Object.hasOwn(flags, v);
  const rest = [...args];
  while (rest.length) {
    const flag = rest[0];
    if (!ownFlag(flag)) fail(`branch delete: unrecognized argument "${flag}"`);
    // A remote or base is free text that may start with `--` and reaches git as an operand. `--root` is a path.
    opts[flags[flag]] = flag === '--root' ? takeRootOption(rest, 'branch delete: ') : takeOption(rest, flag, 'branch delete: ', ownFlag);
  }
  if (opts.root === undefined) fail('branch delete needs --root <run-root>');
  if (opts.base === undefined) fail('branch delete needs --base <base-ref>');
  if (!fs.existsSync(opts.root) || !fs.statSync(opts.root).isDirectory()) fail(`branch delete: --root "${opts.root}" is not a directory`);
  return opts;
}

// True where `branch` names `base` in any spelling: the bare name, `refs/heads/<name>`, or `<remote>/<name>`.
function namesBase(branch, base, remote) {
  const bare = (s) => s.replace(/^refs\/heads\//, '').replace(/^refs\/remotes\//, '');
  const b = bare(branch);
  const s = bare(base);
  if (b === s) return true;
  return Boolean(remote) && (s === `${remote}/${b}` || b === `${remote}/${s}`);
}

// Base as its full ref, which no tag of that name answers for.
const fullBase = (base, remote) => baseRef(base, remote ? [remote] : []);

// Whether deleting `tip`, judged contained and named by no local branch, may lose a commit of another machine: one that takes
// the branch's work back reads as held by content. A tip this machine pushed or fetched is its own.
const takesBack = (cwd, root, branch, base, tip) => confirmedTips(root).get(branch) !== tip && !holdsEveryChange(cwd, base, tip);

// Whether `remote` names a configured remote. The read carries the local-read bound, and a read a signal ended refuses as
// no verdict, never as an unnamed remote (ADR 0290).
function isNamedRemote(cwd, remote) {
  const r = localRead(['remote'], cwd);
  refuseKilled('remote', r);
  return r.status === 0 && r.stdout.split('\n').map((l) => l.trim()).includes(remote);
}

function verbBranchDelete(cwd, args) {
  const { root, base, remote: given } = parseArgs(args);
  const branch = getHeader(readLines(root), 'Branch');
  if (!branch) fail(`branch delete: the ledger under ${root} carries no **Branch:** line`);
  const remote = resolveRemote(cwd, given, 'branch delete');
  if (namesBase(branch, base, remote)) fail(`branch delete: the **Branch:** line names the base branch ${base}; branch delete never deletes base`);

  const localRef = `refs/heads/${branch}`;
  const named = remote ? isNamedRemote(cwd, remote) : false;
  const trackingRef = named ? `refs/remotes/${remote}/${branch}` : null;
  const localTip = resolveCommit(localRef, cwd);
  const trackingTip = trackingRef ? resolveCommit(trackingRef, cwd) : null;
  const judgedRef = localTip ? localRef : trackingTip ? trackingRef : null;
  if (!judgedRef) {
    console.log([`nothing-to-judge ${branch}`, `neither ${localRef}${trackingRef ? ` nor ${trackingRef}` : ''} is present`, 'nothing deleted'].join('\n'));
    process.exitCode = GATE_EXIT;
    return;
  }
  // The tested tip, captured before any delete: the remote delete is leased on it.
  const tested = localTip || trackingTip;
  const judged = judgeContainment(cwd, fullBase(base, remote), judgedRef, remote, { fetchTimeoutMs: pushTimeoutMs(cwd) });
  const verdict = judged.verdict === 'contained' && !localTip && takesBack(cwd, root, branch, judged.judgedBase, tested) ? 'not-contained' : judged.verdict;
  const head = [
    `${verdict} ${branch} ${tested}`,
    `base ${resolveCommit(judged.judgedBase, cwd) || 'unresolved'}`,
    `remote ${remote ? shownRemote(remote) : 'none'}`,
  ];
  if (judged.fallback) head.push('fallback ancestor');
  if (verdict !== 'contained') {
    const mark = refetchMark(judged);
    const unread = unreadMark(judged);
    console.log([...head, ...(mark ? [mark] : []), ...(unread ? [unread] : []), 'nothing deleted'].join('\n'));
    process.exitCode = GATE_EXIT;
    return;
  }

  const done = deleteContained(cwd, remote, named, branch, localTip, tested, head);
  const integration = `integration/${path.basename(path.resolve(cwd, root))}`;
  const integrationDone = namesBase(integration, base, remote) || deleteIntegration(cwd, root, integration, base, remote, named, tested);
  if (!done || !integrationDone) process.exitCode = KEPT_EXIT;
}

// Deletes a branch judged contained, in each place, and prints `head` and one line per place. True where every line reads done.
function deleteContained(cwd, remote, named, branch, localTip, tested, head) {
  // The remote goes first, so the tracking ref is deleted only once the remote branch reads deleted or gone. A kept
  // remote branch keeps its tracking ref as the clone's pointer to it. The printed order stays local, tracking, remote.
  const local = deleteLocal(cwd, branch, localTip);
  let onRemote;
  try {
    onRemote = deleteOnRemote(cwd, remote, named, branch, tested, 'remote not-reached no remote is configured or given');
  } catch (e) {
    // A read with no verdict after the local deletion (ADR 0290): report what was deleted, then refuse.
    if (e.noVerdict) console.log([...head, local].join('\n'));
    throw e;
  }
  const { tracking, remoteLine } = onRemote;
  const lines = [local, tracking, remoteLine];
  console.log([...head, ...lines].join('\n'));
  return lines.every((l) => DONE_WORDS.includes(l.split(' ')[1]));
}

// The run's integration branch, once base contains the scope branch at `scopeTip`. Base contains the integration branch where that
// tip has it in its history, or where the containment test says so. Prints nothing where no place holds one. False where it is kept.
function deleteIntegration(cwd, root, branch, base, remote, named, scopeTip) {
  const localTip = resolveCommit(`refs/heads/${branch}`, cwd);
  let tested = localTip || (named ? resolveCommit(`refs/remotes/${remote}/${branch}`, cwd) : null);
  if (!tested && remote) {
    const read = readRemote((args) => gitCall(args, cwd, true), remote, branch);
    if (!read.answered) {
      const why = read.call.signal != null ? boundEnded(cwd, read.call.signal) : lastLine(read.call, remote);
      console.log(`unknown ${branch} on ${shownRemote(remote)}: the ls-remote did not answer: ${why}; nothing deleted`);
      return false;
    }
    tested = read.tip;
  }
  if (!tested) return true;
  if (ancestor(cwd, tested, scopeTip) !== true) {
    const judged = judgeContainment(cwd, fullBase(base, remote), tested, remote, { fetchTimeoutMs: pushTimeoutMs(cwd) });
    const verdict = judged.verdict === 'contained' && !localTip && takesBack(cwd, root, branch, judged.judgedBase, tested) ? 'not-contained' : judged.verdict;
    if (verdict !== 'contained') {
      console.log([`${verdict} ${branch} ${tested}`, refetchMark(judged), unreadMark(judged), 'nothing deleted'].filter(Boolean).join('\n'));
      return false;
    }
  }
  return deleteContained(cwd, remote, named, branch, localTip, tested, [`contained ${branch} ${tested}`]);
}

function deleteLocal(cwd, branch, tip) {
  if (!tip) return `local gone ${branch}`;
  const r = gitCall(['branch', '-D', '--end-of-options', branch], cwd);
  if (r.status === 0) return `local deleted ${branch} was ${tip}`;
  const reason = lastLine(r);
  const word = /used by worktree|checked out at/.test(r.stderr || '') ? 'kept-checked-out' : 'failed';
  return `local ${word} ${branch}: ${reason}; run by hand: git branch -D ${shellWord(branch)}`;
}

// The remote branch and its remote-tracking ref, as `branch delete` and `prototype push --delete` share them: the
// tracking tip read before the remote delete, the remote branch deleted under a lease on `tested`, and the tracking
// ref deleted only once the remote branch reads deleted or gone. `noRemote` is the remote line where no remote is
// resolved.
function deleteOnRemote(cwd, remote, named, branch, tested, noRemote) {
  const trackingRef = named ? `refs/remotes/${remote}/${branch}` : null;
  const trackingTip = trackingRef ? resolveCommit(trackingRef, cwd) : null;
  const remoteLine = remote ? deleteRemote(cwd, remote, branch, tested) : noRemote;
  const remoteWord = remoteLine.split(' ')[1];
  const tracking = trackingTip && !['deleted', 'gone'].includes(remoteWord)
    ? `tracking not-reached ${trackingRef} is kept beside the remote branch, which reads ${remoteWord}`
    : deleteTracking(remote, named, trackingRef, trackingTip, cwd);
  return { tracking, remoteLine };
}

function deleteTracking(remote, named, ref, tip, cwd) {
  if (!remote) return 'tracking not-reached no remote is configured or given';
  if (!named) return `tracking gone ${shownRemote(remote)} names no configured remote, so it keeps no remote-tracking ref`;
  if (!tip) return `tracking gone ${ref}`;
  const r = gitCall(['update-ref', '-d', '--end-of-options', ref], cwd);
  if (r.status === 0) return `tracking deleted ${ref} was ${tip}`;
  return `tracking failed ${ref}: ${lastLine(r)}; run by hand: git update-ref -d ${shellWord(ref)}`;
}

// The remote branch, read first with a bounded `ls-remote`: absent reads gone, equal to the tested tip is deleted under a
// lease on that tip, and any other tip is kept because it moved.
function deleteRemote(cwd, remote, branch, tested) {
  const network = (args) => gitCall(args, cwd, true);
  const read = readRemote(network, remote, branch);
  if (!read.answered) return shownDelete(remote, branch, notDeleted(cwd, remote, branch, 'ls-remote', read.call, tested));
  if (!read.tip) return shownDelete(remote, branch, ALREADY_GONE);
  if (read.tip !== tested) return shownDelete(remote, branch, { word: 'kept-moved', text: ` is at ${read.tip}, past the tested tip ${tested}; ${deleteByHand(remote, branch, read.tip)}` });
  return shownDelete(remote, branch, deleteLeased(cwd, network, remote, branch, tested));
}

const ALREADY_GONE = { word: 'gone', text: ' is already absent' };
// The output line of a remote delete's `{ word, text }`.
const shownDelete = (remote, branch, { word, text }) => `remote ${word} ${shownRemote(remote)} ${branch}${text}`;

function deleteByHand(remote, branch, tip) {
  const ref = `refs/heads/${branch}`;
  return `run by hand: git push ${shellWord(`--force-with-lease=${ref}:${tip}`)} --delete ${shownRemote(remote)} ${shellWord(ref)}`;
}

// The remote branch's tip through `network`, null where the remote has no such branch.
function readRemote(network, remote, branch) {
  const ref = `refs/heads/${branch}`;
  const call = network(['ls-remote', '--end-of-options', remote, ref]);
  if (call === null || call.signal != null || call.status !== 0) return { answered: false, call };
  const hit = call.stdout.split('\n').map((l) => l.split('\t')).find((p) => p[1] === ref);
  return { answered: true, tip: hit ? hit[0].trim() : null };
}

// Why a network call deleted nothing, as `{ word, text, away }`, `away` true where the remote was unreachable or its answer
// timed out. `result` is null where the time its caller's calls share was spent. A push that ends in `failed to push some
// refs` was refused, by the remote or a local pre-push hook whose own output may read like an unreachable remote.
function notDeleted(cwd, remote, branch, call, result, tip) {
  const byHand = deleteByHand(remote, branch, tip);
  if (result === null) return { word: 'not-attempted', text: `: the time these network calls share was spent; ${byHand}` };
  if (result.signal != null) return { word: 'timed-out', text: `: the ${call} was ${boundEnded(cwd, result.signal)}; ${byHand}`, away: true };
  const own = gitOwnText(result.stderr);
  const word = !remoteDeclined(result.stderr) && CREDENTIAL_RE.test(own) ? 'credential-rejected' : 'failed';
  const away = word === 'failed' && UNREACHABLE_RE.test(own) && !/^error: failed to push some refs/m.test(own);
  return { word, text: `: ${remoteRejection(result, remote) || lastLine(result, remote)}; ${byHand}`, away };
}

// The remote branch deleted under a lease on `tip`, the tip its caller judged, as `{ word, text }`, with `notDeleted`'s
// `away` where it did not go through. `network` runs one git call under its caller's bound, or answers null where that bound
// was spent.
function deleteLeased(cwd, network, remote, branch, tip) {
  const ref = `refs/heads/${branch}`;
  const pushed = network(['push', `--force-with-lease=${ref}:${tip}`, '--delete', '--end-of-options', remote, ref]);
  if (pushed && pushed.signal == null) {
    if (pushed.status === 0) return { word: 'deleted', text: ` was ${tip}` };
    if (leaseRejected(pushed.stderr)) {
      // Git rejects the lease on a branch that is gone in the same words as on one that moved.
      const now = readRemote(network, remote, branch);
      if (now.answered && !now.tip) return ALREADY_GONE;
      return { word: 'kept-moved', text: ` moved past the tested tip ${tip} before the push: ${lastLine(pushed, remote)}; ${deleteByHand(remote, branch, now.tip || '<its tip>')}` };
    }
  }
  return notDeleted(cwd, remote, branch, 'push', pushed, tip);
}

module.exports = { verbBranchDelete, deleteLocal, deleteOnRemote, deleteLeased, shownDelete, DONE_WORDS, GATE_EXIT, isNamedRemote, namesBase, KEPT_EXIT };
