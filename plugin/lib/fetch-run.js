'use strict';

// fetch-run.js: the `fetch-run` verb, which brings an adopted run's branches from the remote to this machine (ADR 0354).
//
// It lists the remote live and fetches the ledger's branch, `integration/<scope>`, and `slice/<scope>/<id>` of each ledger
// row. Every branch is judged before the first is written, so a listing or fetch that did not succeed, a diverged branch,
// and a local read a signal ended leave every local branch as it was. It prints `<outcome> <branch> <tip>` per branch:
// `created`, `forwarded` (with its worktree), `current`, `ahead` (the local branch holds more), and `not-in-ledger` for a
// listed slice branch no row names, which it does not fetch. A stop prints `diverged`, `missing`, `moved` (the remote branch
// was replaced or deleted during the call), `blocked`, or the network outcome of `handover.js`, and exits 3. It writes branches,
// `<run-root>/pushed-tips.json`, and the removal of `<run-root>/fetch-pending`, and no ledger row.
//
// `--first-start` fetches and writes nothing and reads no ledger. It names each slice branch and the integration branch the
// remote already holds under the scope's name as `taken`, with the command that deletes it, and exits 3, or prints
// `free <scope>`: slice ids repeat between runs, so a run that starts beside them would later take them for its own work.

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { drivePath } = require('./drive-path.js');
const { localRead, listWorktrees } = require('./git-spawn.js');
const { SLUG_RE, readLines, getHeader, tableRowIndexes, splitRow } = require('./ledger.js');
const { parseArgs, shellWord } = require('./push.js');
const { shownRemote } = require('./remote.js');
const { visible } = require('./printable.js');
const { answered, localTip, sharedBound, networkFailure, invalidSliceName } = require('./handover.js');
const { ancestor, slicePrefix } = require('./slice-merge.js');
const { knownTips, recordTips, recordConfirmed } = require('./push-record.js');
const { clearPending } = require('./fetch-pending.js');
const { missingRef } = require('./remote-ref.js');

const STOP_EXIT = 3;

// Both lines can name a branch, a remote, or a hand command, so each prints through `visible` (INV-0216).
function stop(line, detail) {
  console.log(visible(line));
  if (detail) console.log(visible(`  ${detail}`));
  process.exitCode = STOP_EXIT;
}

const stopNetwork = (remote, [word, detail]) => stop(`${word} ${shownRemote(remote)}`, detail);

// The branches a listing names, each name to its tip. A line that is no commit id and branch ref is none.
function listed(stdout) {
  const lines = stdout.split('\n').map((l) => /^([0-9a-f]{40,64})\trefs\/heads\/(.+)$/.exec(l)).filter(Boolean);
  return new Map(lines.map(([, tip, name]) => [name, tip]));
}

// The live listing of the run's branches on `remote`: `branch` where given, the integration branch, and every slice branch.
const listRun = (network, remote, scope, branch) =>
  network(['ls-remote', '--end-of-options', remote, ...(branch ? [`refs/heads/${branch}`] : []), `refs/heads/integration/${scope}`, `${slicePrefix(scope)}*`]);

// The listed branches that belong to the run, as `{ wanted, foreign }`: `foreign` names each slice branch no id of `ids` has.
function runBranches(cwd, onRemote, scope, branch, ids) {
  const prefix = `slice/${scope}/`;
  const wanted = [branch, `integration/${scope}`].filter((name) => onRemote.has(name));
  const foreign = [];
  for (const name of onRemote.keys()) {
    if (!name.startsWith(prefix)) continue;
    const id = name.slice(prefix.length);
    // Only an id a row holds and a branch name takes reaches a git argument or a path.
    if (ids.has(id) && !invalidSliceName(cwd, id, name)) wanted.push(name);
    else foreign.push(name);
  }
  return { wanted, foreign };
}

// Brings the listed tips of `wanted` to this machine and writes no ref. Returns null, or the stop as `{ word, name, detail }`,
// `name` the branch that moved meanwhile or null for a network outcome of `handover.js`.
function fetchTips(cwd, network, remote, onRemote, wanted) {
  if (!wanted.length) return null;
  // `--refmap=` moves no remote-tracking ref, and the full ref names reach a clone that fetches a single branch only.
  const fetched = network(['fetch', '--no-tags', '--refmap=', '--end-of-options', remote, ...wanted.map((name) => `refs/heads/${name}`)]);
  // A branch deleted since the listing is no failure of the remote, which answered.
  const deleted = missingRef(fetched);
  if (!deleted && (fetched === null || fetched.status !== 0)) {
    const [word, detail] = networkFailure(cwd, fetched);
    return { word, name: null, detail };
  }
  const gone = deleted
    ? wanted.find((name) => `refs/heads/${name}` === deleted) || null
    : wanted.find((name) => answered('cat-file', ['cat-file', '-e', `${onRemote.get(name)}^{commit}`], cwd).status !== 0);
  return deleted || gone ? { word: 'moved', name: gone, detail: 'the remote branch moved while it was fetched; run the call again' } : null;
}

// What the local branch `name` needs to hold `tip`, as `{ name, tip, local, word }`.
function judge(cwd, name, tip) {
  const local = localTip(cwd, name);
  if (!local) return { name, tip, local, word: 'created' };
  if (local === tip) return { name, tip, local, word: 'current' };
  const behind = ancestor(cwd, local, tip);
  const ahead = ancestor(cwd, tip, local);
  if (behind === null || ahead === null) fail(`fetch-run: git cannot compare the local and the remote ${visible(name)}; nothing changed`);
  return { name, tip, local, word: behind ? 'forwarded' : ahead ? 'ahead' : 'diverged' };
}

// Writing a whole tree can take longer than a read. SIGTERM lets git remove its own lock files.
const MOVE_BOUND = { timeout: 540000, killSignal: 'SIGTERM' };

// Brings the local branch to the judged tip, a checked-out one together with its files. Returns null, or why it did not move.
// The branch itself says whether it moved: a call ended during a hook may have moved it (INV-0009).
function move(cwd, { name, tip, local }, trees) {
  const tree = trees.find((t) => t.branch === name);
  if (tree) {
    const dir = drivePath(tree.path);
    if (!fs.existsSync(dir)) return 'its worktree is registered and its directory is gone; git worktree prune removes the entry';
    // By default git replaces an ignored file at a path `tip` tracks, and no status of the worktree names that file.
    localRead(['-c', 'merge.autoStash=false', 'merge', '--ff-only', '--no-overwrite-ignore', '--quiet', '--end-of-options', tip], dir, MOVE_BOUND);
  } else {
    // The old value guards the write: an empty one says that the ref must not exist.
    localRead(['update-ref', '--end-of-options', `refs/heads/${name}`, tip, local || ''], cwd);
  }
  if (localTip(cwd, name) === tip) return null;
  return tree ? 'git did not move its worktree; look for local changes, an ignored file at a path the remote tracks, or an unfinished merge there' : 'git did not write the branch';
}

// The branches the remote holds under the scope's name before the run's first slice, as the output of `--first-start`.
function showTaken(scope, remote, onRemote) {
  // ls-remote matches the integration branch's name against the tail of each ref, so the names are judged again.
  const taken = [...onRemote].filter(([name]) => name === `integration/${scope}` || name.startsWith(`slice/${scope}/`));
  if (!taken.length) return console.log(`free ${scope}`);
  for (const [name, tip] of taken) {
    // A name that does not print whole goes into no command: the escaped spelling names no branch.
    stop(`taken ${name} ${tip}`, visible(name) === name ? `delete by hand: git push ${shownRemote(remote)} --delete ${shellWord(name)}` : 'its name holds characters that do not print');
  }
}

function verbFetchRun(cwd, args) {
  const firstStart = args.includes('--first-start');
  const { root: given, remote, base } = parseArgs(args.filter((a) => a !== '--first-start'), 'fetch-run', ['--root', '--remote']);
  if (base !== undefined) fail('fetch-run: unrecognized argument "--base"');
  const root = path.resolve(cwd, given);
  const scope = path.basename(root);
  if (!SLUG_RE.test(scope)) fail(`fetch-run: the run root's name "${visible(scope)}" is no scope name`);
  const network = sharedBound(cwd);
  const ledger = firstStart ? null : readLines(root);
  const branch = ledger && getHeader(ledger, 'Branch');
  if (ledger && !branch) fail(`fetch-run: the ledger under ${root} carries no **Branch:** line`);

  const listing = listRun(network, remote, scope, branch);
  if (listing === null || listing.status !== 0) return stopNetwork(remote, networkFailure(cwd, listing));
  const onRemote = listed(listing.stdout);
  if (firstStart) return showTaken(scope, remote, onRemote);
  const ids = new Set(tableRowIndexes(ledger).map((i) => splitRow(ledger[i])[0]));
  if (!onRemote.has(branch) && !localTip(cwd, branch)) return stop(`missing ${branch}`, 'neither the remote nor this machine has the scope branch');
  const { wanted, foreign } = runBranches(cwd, onRemote, scope, branch, ids);
  const unfetched = fetchTips(cwd, network, remote, onRemote, wanted);
  if (unfetched) return stop(`${unfetched.word} ${unfetched.name === null ? shownRemote(remote) : unfetched.name}`, unfetched.detail);

  const judged = wanted.map((name) => judge(cwd, name, onRemote.get(name)));
  const diverged = judged.filter((b) => b.word === 'diverged');
  for (const b of diverged) stop(`diverged ${b.name} ${b.tip}`, `the local branch at ${b.local} and the remote one each hold commits the other lacks`);
  if (diverged.length) return;
  const worktrees = judged.some((b) => b.word === 'forwarded') ? listWorktrees(cwd) : { trees: [] };
  if (worktrees.failure) fail(`fetch-run: ${worktrees.failure}; nothing changed`);

  let clean = true;
  for (const b of judged) {
    const blocked = b.word === 'created' || b.word === 'forwarded' ? move(cwd, b, worktrees.trees) : null;
    if (blocked) {
      stop(`blocked ${b.name} ${b.tip}`, blocked);
      clean = false;
      continue;
    }
    // The local branch holds the remote tip here, so a later push may replace it (INV-0169).
    if (b.name.startsWith(`slice/${scope}/`)) recordTips(root, b.name, [...knownTips(root, b.name), b.tip]);
    recordConfirmed(root, b.name, b.tip);
    console.log(visible(`${b.word} ${b.name} ${b.tip}`));
  }
  for (const name of foreign) console.log(visible(`not-in-ledger ${name} ${onRemote.get(name)}`));
  if (clean) clearPending(root);
}

module.exports = { verbFetchRun, listed, listRun, runBranches, fetchTips, MOVE_BOUND };
