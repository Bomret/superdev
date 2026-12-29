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
const { answered, localTip, sharedBound } = require('./handover.js');
const { listed, listRun, runBranches, fetchTips } = require('./fetch-run.js');
const { localSlices } = require('./slice-branches.js');
const { knownTips } = require('./push-record.js');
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
  const onRemote = listed(listing.stdout);
  const { wanted } = runBranches(cwd, onRemote, scope, branch, new Set([...rowIds(ledger), ...rowIds(published.lines)]));
  fetchTips(cwd, network, remote, onRemote, wanted);

  const local = [branch, `integration/${scope}`].map((name) => ({ name, tip: localTip(cwd, name) })).filter((b) => b.tip).concat(localSlices(cwd, scope));
  const localTips = local.map((b) => b.tip);
  // A remote tip this machine pushed or built on is no news, also where the local branch was rewritten since.
  const news = wanted.filter((name) => !knownTips(root, name).includes(onRemote.get(name)) && !heldBy(cwd, onRemote.get(name), localTips));
  const stage = getHeader(ledger, 'Stage');
  const later = stage !== published.stage && stageMoveAllowed(stage, published.stage);
  if (!later && !news.length) return { word: 'current', details: [] };

  const remoteTips = wanted.map((name) => onRemote.get(name));
  const own = local.filter((b) => !heldBy(cwd, b.tip, remoteTips)).map((b) => `local ${printable(b.name)} ${b.tip}`);
  const work = [...own, ...holdingTrees(cwd, root, local.map((b) => b.name)).flatMap(treeWork)];
  const details = [
    ...(stage === published.stage ? [] : [`stage ${stage} here, ${published.stage} published`]),
    ...work,
    ...news.map((name) => `remote ${name} ${onRemote.get(name)}`),
  ];
  // A later stage here is a record the remote lacks, as a commit of its own is.
  const ownStage = stage !== published.stage && !later;
  return { word: work.length || ownStage ? 'diverged' : 'behind', stage: published.stage, details };
}

function verbFollow(cwd, args, body) {
  const { root: given, remote, base } = parseArgs(args.filter((a) => a !== '--apply'), 'follow', ['--root', '--remote']);
  if (base !== undefined) fail('follow: unrecognized argument "--base"');
  const root = path.resolve(cwd, given);
  if (!SLUG_RE.test(path.basename(root))) fail(`follow: the run root's name "${printable(path.basename(root))}" is no scope name`);
  const ledger = readLines(root);
  if (!hasRunState(body)) return;
  const verdict = compare(cwd, root, remote, ledger, readPublished(root, body));
  console.log([[verdict.word, verdict.stage].filter(Boolean).join(' '), ...verdict.details.map((l) => `  ${l}`)].join('\n'));
  if (verdict.word !== 'current') process.exitCode = STOP_EXIT;
}

module.exports = { verbFollow };
