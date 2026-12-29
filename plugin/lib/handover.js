'use strict';

// handover.js: the `handover` verb, which puts a run's scope branch and integration branch on the remote in one call (ADR 0354).

const path = require('path');
const { localRead, refuseKilled } = require('./git-spawn.js');
const { fail } = require('./refusal.js');
const { takeOption, takeRootOption } = require('./options.js');
const { readLines, getHeader } = require('./ledger.js');
const { gitCall, shownRemote, boundEnded, pushTimeoutMs } = require('./push.js');
const { judgeContainment } = require('./containment.js');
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

// The commit `refs/heads/<branch>` itself names, or null. `for-each-ref` reads no other namespace, where `rev-parse`
// would fall back to a tag or remote-tracking ref of that spelling.
function localTip(cwd, branch) {
  const ref = `refs/heads/${branch}`;
  const listed = localRead(['for-each-ref', '--format=%(objectname) %(refname)', ref], cwd);
  refuseKilled('for-each-ref', listed);
  const line = (listed.stdout || '').split('\n').find((l) => l.slice(l.indexOf(' ') + 1) === ref);
  return line ? line.slice(0, line.indexOf(' ')) : null;
}

// The one time bound every network call of a handover shares (`code-host.pushTimeoutMs`). `left` is what remains of it,
// 0 once it is spent. A call the bound ended spends it, whatever the clock then reads.
function sharedBound(cwd) {
  const end = Date.now() + pushTimeoutMs(cwd);
  let spent = false;
  const left = () => (spent ? 0 : Math.max(0, end - Date.now()));
  const ended = () => { spent = true; };
  // A git network call under what remains, or null where nothing remains and it did not start.
  const call = (args) => {
    const ms = left();
    if (!ms) return null;
    const result = gitCall(args, cwd, true, ms);
    if (result.signal != null) ended();
    return result;
  };
  return { left, ended, call };
}

const NOT_ATTEMPTED = ['not-attempted', 'the time all pushes of this handover share was spent'];

// The outcome of a network call that did not succeed: `call` is null where it never started.
function networkFailure(cwd, call) {
  if (call === null) return NOT_ATTEMPTED;
  if (call.signal != null) return ['timed-out', `a network call was ${boundEnded(cwd, call.signal)}`];
  return ['unreachable'];
}

// One branch by the push mode of `scope.js push` (ADR 0167, INV-0169), as `[outcome, ...details]`.
function handoverBranch(cwd, bound, remote, base, name, local) {
  const ref = `refs/heads/${name}`;
  const push = (flags, word) => {
    const pushed = bound.call(['push', '-u', ...flags, '--end-of-options', remote, `${ref}:${ref}`]);
    if (pushed === null || pushed.signal != null) return networkFailure(cwd, pushed);
    return pushed.status === 0 ? [word] : ['push-failed'];
  };
  // The remote's tip comes from the call's own stdout, which no parallel fetch can replace, as it can FETCH_HEAD.
  const listed = bound.call(['ls-remote', '--end-of-options', remote, ref]);
  if (listed === null || listed.status !== 0) return networkFailure(cwd, listed);
  // ls-remote matches a pattern against the tail of each ref name, so only the exact name counts.
  const line = listed.stdout.split('\n').find((l) => l.split('\t')[1] === ref);
  if (!line) return push([], 'pushed');
  const tip = line.split('\t')[0];
  if (localRead(['cat-file', '-e', `${tip}^{commit}`], cwd).status !== 0) {
    // `--refmap=` writes no remote-tracking ref: the fetch brings the commits alone.
    const fetched = bound.call(['fetch', '--no-tags', '--refmap=', '--end-of-options', remote, ref]);
    if (fetched === null || fetched.status !== 0) return networkFailure(cwd, fetched);
  }
  if (localRead(['merge-base', '--is-ancestor', '--end-of-options', tip, local], cwd).status === 0) return push([], 'pushed');
  // With nothing left of the bound the local base alone judges, and no refetch runs.
  const ms = bound.left();
  const judged = judgeContainment(cwd, base, tip, ms ? remote : null, { fetchTimeoutMs: ms });
  // The lease names the exact tip judged: a remote that moved since rejects the push.
  if (judged.verdict === 'contained') return push([`--force-with-lease=${ref}:${tip}`], 'overwritten');
  if (!ms) return NOT_ATTEMPTED;
  // A refetch of base that failed or was ended leaves no refusal this verb made (INV-0009).
  if (judged.refetch && judged.refetch.signal != null) bound.ended();
  if (judged.refetch && judged.refetch.status !== 0) return networkFailure(cwd, judged.refetch);
  const ahead = localRead(['log', '--oneline', '--no-decorate', '--end-of-options', `${judged.judgedBase}..${tip}`], cwd);
  const commits = ahead.status === 0 ? ahead.stdout.split('\n').filter(Boolean).map(printable) : [`(could not list ${base}..${tip})`];
  return ['refused', `the remote branch at ${tip} carries commits base ${base} does not hold:`, ...commits];
}

function verbHandover(cwd, args) {
  const { root, remote, base } = parseArgs(args);
  const branch = getHeader(readLines(root), 'Branch');
  if (!branch) fail(`handover: the ledger under ${root} carries no **Branch:** line`);
  const integration = `integration/${path.basename(path.resolve(cwd, root))}`;
  const names = localTip(cwd, integration) ? [branch, integration] : [branch];
  const bound = sharedBound(cwd);
  let done = 0;
  for (const name of names) {
    const local = localTip(cwd, name);
    const [word, ...details] = local ? handoverBranch(cwd, bound, remote, base, name, local) : ['missing', 'no local branch of that name'];
    console.log(`${word} ${name}`);
    for (const line of details) console.log(`  ${line}`);
    if (word === 'pushed' || word === 'overwritten') done++;
    else console.log(`  run by hand: git push -u ${shownRemote(remote)} ${name}`);
  }
  if (done < names.length) process.exitCode = done ? SOME_PUSHED_EXIT : NONE_PUSHED_EXIT;
}

module.exports = { verbHandover };
