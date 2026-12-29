'use strict';

// follow.js: the `follow` verb, which says whether another machine moved this run on, by the remote's branches and the
// published run state (ADR 0354).

const path = require('path');
const { fail } = require('./refusal.js');
const { SLUG_RE, readLines, getHeader, tableRowIndexes, splitRow, stageMoveAllowed } = require('./ledger.js');
const { parseArgs } = require('./push.js');
const { printable } = require('./printable.js');
const { listWorktrees } = require('./git-spawn.js');
const { normalize } = require('./scope-checkout.js');
const { runTrees, inspect, shown } = require('./wip.js');
const { ancestor } = require('./slice-merge.js');
const { answered, localTip, sharedBound, networkFailure } = require('./handover.js');
const { listed, listRun, runBranches, fetchTips } = require('./fetch-run.js');
const { localSlices } = require('./slice-branches.js');
const { knownTips, confirmedTip } = require('./push-record.js');
const { hasRunState, readPublished } = require('./run-state.js');

const STOP_EXIT = 3;

const rowIds = (lines) => tableRowIndexes(lines).map((i) => splitRow(lines[i])[0]);

// Whether one of the commits `tips` holds `commit`. Git's failure to say is a refusal, never an answer.
function heldBy(cwd, commit, tips) {
  const own = answered('rev-list', ['rev-list', '--max-count=1', commit, ...tips.map((t) => `^${t}`)], cwd);
  if (own.status !== 0) fail(`git cannot compare ${commit} with the run's other branches (exit ${own.status})`);
  return own.stdout.trim() === '';
}

// What the worktree `tree` holds that no commit does, one line each: why it takes no commit, and each changed path.
function treeWork(tree) {
  const { paths, reason } = inspect(tree);
  const name = shown(tree.name);
  return [...(reason ? [`local ${name} ${reason}`] : []), ...paths.map((p) => `local ${name} ${p.kind} ${shown(p.path)}`)];
}

// The worktrees that hold the run: its own, and any other that has one of the branches `names` checked out.
function holdingTrees(cwd, root, names) {
  const own = runTrees(cwd, root);
  const listing = listWorktrees(cwd);
  if (listing.failure) fail(listing.failure);
  const others = listing.trees.filter((t) => names.includes(t.branch)).map((t) => ({ ...t, dir: normalize(t.path) })).filter((t) => !own.some((o) => o.dir === t.dir));
  return [...own, ...others.map(({ dir, branch }) => ({ name: dir, dir, branch, expected: branch }))];
}

// The comparison of this machine's run with the remote and the published state `published`, after a fresh fetch.
function compare(cwd, root, remote, ledger, published) {
  const scope = path.basename(root);
  const { branch } = published;
  const network = sharedBound(cwd);
  const listing = listRun(network, remote, scope, branch);
  if (listing === null || listing.status !== 0) fail(networkFailure(cwd, listing).join(' '));
  const onRemote = listed(listing.stdout);
  const { wanted } = runBranches(cwd, onRemote, scope, branch, new Set([...rowIds(ledger), ...rowIds(published.lines)]));
  const unfetched = fetchTips(cwd, network, remote, onRemote, wanted);
  if (unfetched) fail([unfetched.word, unfetched.name, unfetched.detail].filter(Boolean).join(' '));

  const local = [branch, `integration/${scope}`].map((name) => ({ name, tip: localTip(cwd, name) })).filter((b) => b.tip).concat(localSlices(cwd, scope));
  const localTips = local.map((b) => b.tip);
  // A remote tip this machine pushed or built on is no news, also where the local branch was rewritten since.
  const news = wanted.filter((name) => !knownTips(root, name).includes(onRemote.get(name)) && !heldBy(cwd, onRemote.get(name), localTips));
  const stage = getHeader(ledger, 'Stage');
  const later = stage !== published.stage && stageMoveAllowed(stage, published.stage);
  if (!later && !news.length) return { word: 'current', details: [] };

  const remoteTips = wanted.map((name) => onRemote.get(name));
  const shipped = published.stage === 'shipped';
  // Whether following loses no commit of the local branch: the remote holds it, or held it by a push or fetch of this machine
  // where it may be gone since. That is a slice branch rewritten elsewhere, and any branch of a shipped run.
  const safe = (b) => {
    if (heldBy(cwd, b.tip, remoteTips)) return true;
    const confirmed = shipped || b.name.startsWith(`slice/${scope}/`) ? confirmedTip(root, b.name) : null;
    return confirmed !== null && ancestor(cwd, b.tip, confirmed) === true;
  };
  const own = local.filter((b) => !safe(b)).map((b) => `local ${printable(b.name)} ${b.tip}`);
  const work = [...own, ...holdingTrees(cwd, root, local.map((b) => b.name)).flatMap(treeWork)];
  const details = [
    ...(stage === published.stage ? [] : [`stage ${stage} here, ${published.stage} published`]),
    ...work,
    ...news.map((name) => `remote ${name} ${onRemote.get(name)}`),
  ];
  // A later stage here is a record the remote lacks, as a commit of its own is.
  const ownStage = stage !== published.stage && !later;
  return { word: work.length || ownStage ? 'diverged' : shipped ? 'over' : 'behind', stage: published.stage, details };
}

// The verdict on the run as `{ word, stage?, details, published? }`. A published state that cannot be read, and every answer
// the remote or git did not give, reads `unknown` (INV-0009).
function judge(cwd, root, remote, ledger, body) {
  const unknown = (reason) => ({ word: 'unknown', stage: printable(reason), details: [] });
  let published;
  try {
    published = readPublished(root, body);
  } catch (e) {
    if (!e.isRefusal) throw e;
    return unknown(`the published state cannot be read: ${e.message}`);
  }
  const stage = getHeader(ledger, 'Stage');
  if (stage === 'closed') return { word: 'current', details: [] };
  if (published.stage === 'closed') return { word: 'over', stage: 'closed', details: [`stage ${stage} here, closed published`] };
  // A shipped run's branches are deleted or about to be, so they say nothing about it.
  if (stage === 'shipped') return { word: 'current', details: [] };
  try {
    return { ...compare(cwd, root, remote, ledger, published), published };
  } catch (e) {
    if (!e.isRefusal) throw e;
    return unknown(e.message);
  }
}

function show({ word, stage, details }) {
  console.log([[word, stage].filter(Boolean).join(' '), ...details.map((l) => `  ${l}`)].join('\n'));
  if (word !== 'current' && word !== 'unknown') process.exitCode = STOP_EXIT;
}

function verbFollow(cwd, args, body) {
  const { root: given, remote, base } = parseArgs(args.filter((a) => a !== '--apply'), 'follow', ['--root', '--remote']);
  if (base !== undefined) fail('follow: unrecognized argument "--base"');
  const root = path.resolve(cwd, given);
  if (!SLUG_RE.test(path.basename(root))) fail(`follow: the run root's name "${printable(path.basename(root))}" is no scope name`);
  const ledger = readLines(root);
  if (!hasRunState(body)) return;
  show(judge(cwd, root, remote, ledger, body));
}

module.exports = { verbFollow };
