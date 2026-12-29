'use strict';

// containment.js: the containment test (ADR 0053, ADR 0065), whether `<base>` already holds `<branch>`'s work, judged on content rather than ancestry.

const { localRead, refResolves } = require('./git-spawn.js');
const { boundedNetwork, readRemoteTip, branchName, baseRef } = require('./remote-ref.js');
const { fail } = require('./refusal.js');

// `references/scope-branch.md` `## Containment`. Exported for any hook, script, or module that judges containment; the
// `contained` verb prints it, and this touches no ledger.
//
// A Containment verdict is one of three strings:
//   'contained'         — base already holds every byte of branch's work
//   'not-contained'     — branch carries content base does not hold, checked only after the refetch
//                          below has had its say
//   'could-not-resolve' — branch names no ref this repository can find at all: a different situation
//                          from "not contained" a consumer must warn about differently
//
// `hooks/scope-prune.js` mirrors the same git plumbing (`containedInBase`, `supportsWriteTree`,
// `qualifyBranchRefs`) without ADR 0065's refetch — it is a `Stop` hook firing on every finished turn,
// and a stale local base only defers a reap the TTL has already delayed. This export is not that hook:
// a not-contained verdict against the local base refetches `<base>` from `<remote>` and retests against
// the commit the remote's branch names before it answers, because a code host squash-merges the pull request and the operator's
// clone learns nothing until somebody pulls.
//
// Every git call here is a real answer to read off its exit status (a conflict, an unresolved ref, a git
// without `--write-tree`), not an error to propagate. A git call that cannot even start (no git on PATH)
// reads as `status !== 0` exactly like a real nonzero exit, which keeps the fail-closed direction: every
// path that cannot answer falls toward 'not-contained' or 'could-not-resolve', never toward 'contained'.
// Every local read carries the local-read bound (`read` below, ADR 0290). A local read a signal ended
// carries no verdict (INV-0009): the test answers 'not-contained' and names that read in the result's
// `unread` field, never 'contained' or 'could-not-resolve' (INV-0003). The refetch carries its own, shorter
// `timeout` (below): a dropped VPN or a firewalled host leaves `git fetch` itself blocked on the network
// with nothing to read off, so the fail-closed exit status this comment describes never arrives on its
// own there.
//
// `--end-of-options` opens every args array below, ahead of `base`/`ref`/`branch` — every one of them a
// revision-shaped string, and nothing here requires it came from trusted config. Git's own option parser
// cannot otherwise tell `base = '--upload-pack=/some/script'` from a real option, and `git fetch` really
// does run whatever `--upload-pack` names.

// Short enough to be tolerable inside an interactive command, and an order of magnitude past a healthy
// LAN or VPN round trip to the code host: a black-holed remote degrades to the local verdict in seconds,
// never in the minutes a kernel TCP timeout would otherwise take.
const FETCH_TIMEOUT_MS = 5000;

// The record of one containment test's local reads: `unread` holds the first read a signal ended, as `{ verb, signal }`, or
// null. `judgeContainment` makes one per call, and `hooks/scope-prune.js` makes one per branch it runs the tiers on.
const newReads = () => ({ unread: null });

// A local read with the local-read bound. A read a signal ended is recorded in `reads.unread`, and its result still reads as
// a failed call to the code below, which falls toward not contained.
function read(reads, args, cwd, opts) {
  const result = localRead(args, cwd, opts);
  if (result.status === null && result.signal != null && reads.unread === null) reads.unread = { verb: args[0], signal: result.signal };
  return result;
}

// Bare name -> the ref `merge-tree`/`merge-base` can actually resolve: the bare name itself when a
// local `refs/heads/<name>` exists (gitrevisions(7) already walks to it), and `<remote>/<name>` for a
// name that survives only as a remote-tracking ref — mirroring `hooks/scope-prune.js`'s
// `qualifyBranchRefs`, because a bare name only ever resolves the unqualified `refs/remotes/<name>`
// shape on its own, never `refs/remotes/<remote>/<name>` (ADR 0053).
function qualifyBranch(reads, branch, cwd) {
  if (refResolves(branch, cwd)) return branch;
  const refs = read(reads, ['for-each-ref', '--format=%(refname)', 'refs/remotes'], cwd);
  if (refs.status !== 0) return branch;
  for (const raw of refs.stdout.split('\n')) {
    const ref = raw.trim();
    if (!ref.startsWith('refs/remotes/')) continue;
    const rest = ref.slice('refs/remotes/'.length);
    const cut = rest.indexOf('/');
    if (cut < 1) continue;
    if (rest.slice(cut + 1) === branch) return rest; // '<remote>/<branch>'
  }
  return branch;
}

// `--write-tree` needs git 2.38 (2022-10-02). Probing costs one `merge-tree` of `HEAD` with itself,
// whose result tree already exists, so the probe writes no object of its own. A probe a signal ended answers no support
// either, and the caller reads `reads.unread` before it reads the answer.
function supportsWriteTree(reads, cwd) {
  return read(reads, ['merge-tree', '--write-tree', '--end-of-options', 'HEAD', 'HEAD'], cwd).status === 0;
}

// One local test against whatever `base` the caller hands (a branch name on the first pass,
// a commit id on the second) — the tree comparison ADR 0053 states, or the ancestry fallback for a
// git without `--write-tree`. Four answers, because the history tiers run on only the two that leave the
// question open (ADR 0082), and the third tier tells a conflict from a failure:
//   'contained'    — base already holds every byte of the branch's work
//   'differs'      — the merge is clean and would still change base, so the branch carries content
//                    base does not hold; decisive, and the probe never runs
//   'conflict'     — the merge conflicts (`merge-tree` exit 1): base does not hold the branch as it stands,
//                    though its history still may
//   'inconclusive' — the comparison could not settle it: a failed `merge-tree`, an unreadable tree, or the
//                    ancestry fallback, which a squash-merge defeats by construction
function containedAgainst(reads, ref, base, cwd, writeTreeSupported) {
  if (writeTreeSupported) {
    const merged = read(reads, ['merge-tree', '--write-tree', '--end-of-options', base, ref], cwd);
    if (merged.status === 1) return 'conflict';
    if (merged.status !== 0) return 'inconclusive';
    // `--verify` ahead of `--end-of-options`: bare `rev-parse` echoes an unrecognized flag back on
    // stdout instead of treating it as the end-of-options marker, which would corrupt the tree-hash
    // comparison below for every caller, not only an option-shaped `base`.
    const baseTree = read(reads, ['rev-parse', '--verify', '--quiet', '--end-of-options', base + '^{tree}'], cwd);
    if (baseTree.status !== 0) return 'inconclusive';
    return merged.stdout.trim() === baseTree.stdout.trim() ? 'contained' : 'differs';
  }
  return read(reads, ['merge-base', '--is-ancestor', '--end-of-options', ref, base], cwd).status === 0
    ? 'contained'
    : 'inconclusive';
}

// The scan the probe below refuses to start past. A cap on commits, never on wall clock: one
// repository state gives one verdict, where a machine-load-dependent bound gives two (ADR 0082).
const PROBE_COMMIT_CAP = 1000;

// A patch stream over a range of up to `PROBE_COMMIT_CAP` commits runs well past `spawnSync`'s own 1 MiB
// default, and an overrun reports as a failed call — a not-contained verdict the repository did not earn.
const PROBE_MAX_BUFFER = 256 * 1024 * 1024;

// `git patch-id --stable` over `input`, returning the set of patch ids it hashed. One id per commit
// for a `git log -p` stream, and exactly one for a plain diff. Empty on an empty diff, which reads as
// "no id to match" at both call sites, and `null` on a failed call, which answers nothing.
function patchIds(reads, input, cwd) {
  // stdin is `pipe` here alone: `gitSpawn`'s own default ignores it, and every other call in this
  // module writes nothing to git.
  const hashed = read(reads, ['patch-id', '--stable'], cwd, {
    input,
    stdio: ['pipe', 'pipe', 'ignore'],
    maxBuffer: PROBE_MAX_BUFFER,
  });
  if (hashed.status !== 0) return null;
  return new Set(
    hashed.stdout
      .split('\n')
      .map((line) => line.trim().split(' ')[0])
      .filter(Boolean)
  );
}

// The opening both history tiers share: the merge base of `base` and `branch`, and the range of commits
// base gained since it. `NO_RANGE` on an empty range or a range past the cap, a decisive answer each
// tier reads as `false`. `null` on a failed `merge-base` or `rev-list --count`, or an unreadable count:
// no answer, which each tier passes on as `null` and its boolean form reads as `false` (INV-0003).
const NO_RANGE = Symbol('no range');
function cappedRange(reads, cwd, base, branch) {
  const found = read(reads, ['merge-base', '--end-of-options', base, branch], cwd);
  if (found.status !== 0) return null;
  const mergeBase = found.stdout.trim();
  if (!mergeBase) return null;

  // The range leads with the merge-base hash, so it is option-shaped under no `base` at all.
  const range = `${mergeBase}..${base}`;
  const counted = read(reads, ['rev-list', '--count', '--end-of-options', range], cwd);
  if (counted.status !== 0) return null;
  const gained = Number(counted.stdout.trim());
  if (!Number.isInteger(gained)) return null;
  if (gained < 1 || gained > PROBE_COMMIT_CAP) return NO_RANGE;
  return { mergeBase, range };
}

// The second tier (ADR 0082), answering `true`, `false`, or `null`. Whether base's history holds a commit
// whose diff equals the branch's cumulative diff from their merge base — the neighbouring, exactly
// decidable question the first tier cannot answer once base has edited the branch's files after taking
// its work. `false` is decisive: the same two commits always give it. `null` means a git call failed or
// a count could not be read, so nothing was decided. `hooks/scope-prune.js` reads the three answers to
// record only a decisive one (INV-0199).
//
// `--end-of-options` opens every revision-taking call for the same reason the rest of this module carries
// it — neither ref is required to have come from trusted config.
//
// `reads` records a read a signal ended, which answers `null`: `judgeContainment` passes its own record, and
// `hooks/scope-prune.js` passes one per branch so it can tell such a `null` from a failed call.
function patchInBaseHistory(cwd, base, branch, reads = newReads()) {
  const capped = cappedRange(reads, cwd, base, branch);
  if (capped === NO_RANGE) return false;
  if (!capped) return null;
  const { mergeBase, range } = capped;

  const diffed = read(reads, ['diff', '--end-of-options', mergeBase, branch], cwd, {
    maxBuffer: PROBE_MAX_BUFFER,
  });
  if (diffed.status !== 0) return null;
  const ids = patchIds(reads, diffed.stdout, cwd);
  if (!ids) return null;
  const [wanted] = ids;
  if (!wanted) return false;

  // One `log -p` piped into one `patch-id`, never a subprocess pair per commit: measured at 0.12s
  // against 1.0s over a 64-commit range (ADR 0082).
  const walked = read(reads, ['log', '-p', '--no-color', '--end-of-options', range], cwd, {
    maxBuffer: PROBE_MAX_BUFFER,
  });
  if (walked.status !== 0) return null;
  const held = patchIds(reads, walked.stdout, cwd);
  return held ? held.has(wanted) : null;
}

// The second tier as a boolean, failing closed per INV-0003: a failed `merge-base`, `diff`, `patch-id`,
// `rev-list`, or `log`, an unreadable count, or a range past the cap each answer `false`, leaving the
// first tier's verdict standing. `hooks/scope-prune.js` is the second caller, which is why the tiers are
// exported rather than kept private to `testContainment`.
function baseHistoryHasPatch(cwd, base, branch, reads = newReads()) {
  return patchInBaseHistory(cwd, base, branch, reads) === true;
}

// The third tier, answering `true`, `false`, or `null` as the second does. Whether a commit base gained
// since the merge base holds the branch in its own tree: the tree comparison above, run against each such
// commit that touches a path the branch changed. A squash-merge onto a base that moved first carries diff
// context the branch's cumulative diff lacks, so the patch ids differ and the second tier misses it; the
// squash commit itself still holds every byte of the branch. Needs `--write-tree`. The second tier's count
// gates it, so a range past the cap compares no candidate, and the candidates run oldest first, so the
// squash commit, which sits near the merge base, is compared before the later commits that edit the same
// paths. A candidate whose `merge-tree` conflicts (exit 1) does not hold the branch; any other failure,
// or an unreadable tree, answers `null`, and a read a signal ended answers `null` at once, comparing no further
// candidate. Exported for `hooks/scope-prune.js`, which calls it only where `--write-tree` runs.
function commitInBaseHistory(cwd, base, branch, reads = newReads()) {
  const capped = cappedRange(reads, cwd, base, branch);
  if (capped === NO_RANGE) return false;
  if (!capped) return null;
  const { mergeBase, range } = capped;

  const changed = read(reads, ['diff', '--name-only', '--no-renames', '-z', '--end-of-options', mergeBase, branch], cwd, {
    maxBuffer: PROBE_MAX_BUFFER,
  });
  if (changed.status !== 0) return null;
  const paths = changed.stdout.split('\0').filter(Boolean);
  if (paths.length === 0) return false;

  // `:(literal)` keeps a changed path that looks like a pathspec pattern from matching other paths.
  const listed = read(
    reads,
    ['rev-list', '--reverse', '--end-of-options', range, '--', ...paths.map((p) => `:(literal)${p}`)],
    cwd,
    { maxBuffer: PROBE_MAX_BUFFER }
  );
  if (listed.status !== 0) return null;
  const candidates = listed.stdout.split('\n').map((line) => line.trim()).filter(Boolean);
  let decided = true;
  for (const commit of candidates) {
    const answer = containedAgainst(reads, branch, commit, cwd, true);
    if (reads.unread) return null;
    if (answer === 'contained') return true;
    if (answer === 'inconclusive') decided = false;
  }
  return decided ? false : null;
}

// The third tier as a boolean, failing closed the same way: a failed `merge-base`, `diff`, `rev-list`,
// or comparison answers `false`.
function baseCommitHoldsBranch(cwd, base, branch, reads = newReads()) {
  return commitInBaseHistory(cwd, base, branch, reads) === true;
}

// The second tier, then the third where `--write-tree` runs and no read of the second was ended: the answer a conflicted or
// inconclusive comparison takes.
function heldInHistory(reads, cwd, base, ref, writeTreeSupported) {
  return (
    baseHistoryHasPatch(cwd, base, ref, reads) ||
    (!reads.unread && writeTreeSupported && baseCommitHoldsBranch(cwd, base, ref, reads))
  );
}

// Whether `base` holds `tip` together with every change the branch made on the way to it, so replacing `tip` loses
// nothing. Content alone does not say so: a tip that takes the branch's own work back equals an earlier state of it,
// which base can hold. Asked of a tip the containment test reads contained. It still reads as held a tip that takes back work
// base never had, so it authorizes no push over a remote tip (INV-0169): `follow` asks it of this machine's own work, and
// `branch delete` runs on the operator's yes.
//
// A tip in base's history is held. A tip past base has to change something since the fork point. The newest base commit
// that holds its content, base itself first and then each commit base gained since the fork point that touches its
// paths, must also hold the change from each first-parent commit of the branch, and from each of `since`, to `tip`:
// merging that change into it leaves its tree. Only that commit is judged, so an older one that never had the work
// cannot answer for it. The merges run in one `merge-tree --stdin` call and need git 2.40.
//
// Everything else holds nothing: more than `PROBE_COMMIT_CAP` commits on either side, a conflict, a git call that fails,
// a branch squash-merged into base that then merged base back, and a change a base merge brought into the branch that
// base changed again before taking the branch. A read a signal ended throws as no verdict (INV-0009).
function holdsEveryChange(cwd, base, tip, since = []) {
  const reads = newReads();
  const answered = () => {
    if (reads.unread) fail(`git ${reads.unread.verb} was ended by signal ${reads.unread.signal} — no verdict`, { noVerdict: reads.unread });
  };
  const git = (args, opts) => {
    const result = read(reads, args, cwd, { maxBuffer: PROBE_MAX_BUFFER, ...opts });
    answered();
    return result;
  };
  const listed = (args, separator = '\n') => {
    const result = git(args);
    return result.status === 0 ? result.stdout.split(separator).filter(Boolean) : null;
  };
  const past = listed(['rev-list', '--max-count=1', '--end-of-options', `${base}..${tip}`]);
  if (!past) return false;
  if (!past.length) return true;
  const fork = listed(['merge-base', '--end-of-options', base, tip])?.[0];
  if (!fork) return false;
  const paths = listed(['diff', '--name-only', '--no-renames', '-z', '--end-of-options', fork, tip], '\0');
  if (!paths?.length) return false;
  const walked = listed(['rev-list', '--first-parent', '--end-of-options', `${fork}..${tip}`]);
  const gained = listed(['rev-list', '--end-of-options', `${fork}..${base}`, '--', ...paths.map((p) => `:(top,literal)${p}`)]);
  if (!walked || !gained) return false;
  const steps = [...new Set([...walked, ...since])].filter((commit) => commit !== tip);
  if (steps.length > PROBE_COMMIT_CAP || gained.length > PROBE_COMMIT_CAP) return false;
  for (const commit of [base, ...gained]) {
    const held = containedAgainst(reads, tip, commit, cwd, true);
    answered();
    if (held !== 'contained') continue;
    if (!steps.length) return true;
    const tree = listed(['rev-parse', '--verify', '--quiet', '--end-of-options', `${commit}^{tree}`])?.[0];
    const merged = git(['merge-tree', '--write-tree', '--stdin'], { input: steps.map((step) => `${step} -- ${commit} ${tip}\n`).join(''), stdio: ['pipe', 'pipe', 'ignore'] });
    // Each clean merge prints `1`, its tree, and an empty section, each ended by a NUL.
    return Boolean(tree) && merged.status === 0 && merged.stdout === `1\0${tree}\0\0`.repeat(steps.length);
  }
  return false;
}

// The exported test. `remote` is the configured or explicit remote, or null for none (INV-0203). Never throws, and
// safe on any `base`/`branch` string, not only
// one sourced from trusted config: an option-shaped value (`--upload-pack=...`, `-C<path>`) never runs
// as an argument to any git subcommand this function calls, and a genuinely unreachable `remote` degrades
// to the local verdict within `FETCH_TIMEOUT_MS` rather than blocking on the network indefinitely.
function testContainment(cwd, base, branch, remote) {
  return judgeContainment(cwd, base, branch, remote).verdict;
}

// The same test, returning what a caller that must tell an undecided verdict apart needs beside it (INV-0009): `verdict`, `refetch` (the refetch's spawn result, or null when no refetch ran), `judgedBase`
// (the base the verdict was judged against: `base`, or the commit id the refetch brought), and `fallback` (true when
// the git lacks `--write-tree` and the ancestry fallback judged). `fetchTimeoutMs` replaces the refetch's bound. A
// `remote` of null, or none passed, runs no refetch and answers from the local base alone (INV-0203). `unread` names
// the first local read a signal ended as `{ verb, signal }`, or is null: a result that carries one answers
// 'not-contained', whatever the other reads said, and the test runs no further read once one was ended.
function judgeContainment(cwd, base, branch, remote, opts = {}) {
  const reads = newReads();
  try {
    return judgeOnce(reads, cwd, base, branch, remote, opts);
  } catch (e) {
    // `refResolves` refuses a ref read a signal ended (ADR 0290): no verdict, so not contained, naming that read.
    if (!e.noVerdict) throw e;
    const unread = reads.unread || { verb: e.noVerdict.verb, signal: e.noVerdict.signal };
    return { verdict: 'not-contained', refetch: null, judgedBase: base, fallback: false, unread };
  }
}

function judgeOnce(reads, cwd, base, branch, remote, { fetchTimeoutMs = FETCH_TIMEOUT_MS } = {}) {
  let fallback = false;
  const result = (verdict, refetch = null, judgedBase = base) => ({
    verdict: reads.unread ? 'not-contained' : verdict,
    refetch,
    judgedBase,
    fallback,
    unread: reads.unread,
  });
  const ref = qualifyBranch(reads, branch, cwd);
  if (reads.unread) return result('not-contained');
  if (!refResolves(ref, cwd)) return result('could-not-resolve');

  // A probe a signal ended is no git without `--write-tree`, so it sets no `fallback`.
  const writeTreeSupported = supportsWriteTree(reads, cwd);
  if (reads.unread) return result('not-contained');
  fallback = !writeTreeSupported;
  const local = containedAgainst(reads, ref, base, cwd, writeTreeSupported);
  if (reads.unread) return result('not-contained');
  if (local === 'contained') return result('contained');
  if (local !== 'differs' && heldInHistory(reads, cwd, base, ref, writeTreeSupported)) return result('contained');
  if (remote == null || reads.unread) return result('not-contained');

  // Not contained against the local base — refetch before answering (ADR 0065). A refetch that fails
  // (no remote configured, an unreachable host, a rejected credential) leaves the local verdict
  // standing rather than erroring. Its calls share one bound, which holds a black-holed host to a short
  // wait: `spawnSync` otherwise blocks on the connect for as long as the kernel's own TCP timeout runs,
  // which is minutes, not the "leaves the first verdict standing" scope-branch.md already promises.
  // The failed call's result is kept for `refetchMark`; the verdict reads the status alone.
  const read = readRemoteTip(cwd, boundedNetwork(cwd, fetchTimeoutMs), remote, baseRef(branchName(base, [remote]), []));
  if (!read.tip) {
    // A remote that answered with no such branch, or moved it between the calls, brought no base either.
    const fetched = 'failed' in read ? read.failed || { status: null, signal: 'SIGKILL' } : { status: 1, signal: null };
    // The discriminator ADR 0086 names: `spawnSync` sets `signal` exactly when the `timeout`/
    // `killSignal` ended the call before it could return a status of its own — a killed process
    // carries "No verdict" (INV-0009), never a duration to eyeball. This line fires only on the one case
    // issue #591 needs to self-diagnose: the refetch was actually killed by its own bound. An unkilled
    // failure says nothing here; there was no bound in play to have a finding about.
    if (fetched.signal != null) {
      process.stderr.write(`refetch ended by its own bound (signal ${fetched.signal}) — no verdict\n`);
    }
    return result('not-contained', fetched);
  }
  const fetched = { status: 0, signal: null };
  const fetchedBase = read.tip;
  const fresh = containedAgainst(reads, ref, fetchedBase, cwd, writeTreeSupported);
  if (reads.unread) return result('not-contained', fetched, fetchedBase);
  if (fresh === 'contained') return result('contained', fetched, fetchedBase);
  if (fresh !== 'differs' && heldInHistory(reads, cwd, fetchedBase, ref, writeTreeSupported)) return result('contained', fetched, fetchedBase);
  return result('not-contained', fetched, fetchedBase);
}

// The mark a `judgeContainment` result carries where its refetch ended without a base to judge, so the answer is no verdict
// (INV-0003, INV-0009): `refetch timed-out` where the refetch's own bound ended it, `refetch failed` otherwise, and null where
// no refetch ran or it brought the base. `contained` and `open` print it beside a not-contained answer.
function refetchMark(judged) {
  if (!judged.refetch || judged.refetch.status === 0) return null;
  return judged.refetch.signal != null ? 'refetch timed-out' : 'refetch failed';
}

// The mark a `judgeContainment` result carries where a local read a signal ended left it without a verdict (ADR 0290,
// INV-0009): `local <verb> no verdict`, or null where every local read answered. `contained`, `open`, `push`, and
// `branch delete` print it beside a not-contained answer, as they print `refetchMark`'s.
function unreadMark(judged) {
  return judged.unread ? `local ${judged.unread.verb} no verdict` : null;
}

module.exports = {
  testContainment,
  judgeContainment,
  holdsEveryChange,
  refetchMark,
  unreadMark,
  baseHistoryHasPatch,
  baseCommitHoldsBranch,
  patchInBaseHistory,
  commitInBaseHistory,
};
