'use strict';

// follow.js: the `follow` verb, which says whether another machine moved this run on, by the remote's branches and the
// published run state (ADR 0354).

const path = require('path');
const { fail } = require('./refusal.js');
const { SLUG_RE, readLines, getHeader, tableRowIndexes, splitRow, stageMoveAllowed } = require('./ledger.js');
const { parseArgs } = require('./push.js');
const { printable } = require('./printable.js');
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
  const remoteSide = [
    ...(later ? [`stage ${stage} here, ${published.stage} published`] : []),
    ...news.map((name) => `remote ${name} ${onRemote.get(name)}`),
  ];
  return remoteSide.length ? { word: 'behind', stage: published.stage, details: remoteSide } : { word: 'current', details: [] };
}

function verbFollow(cwd, args, body) {
  const { root: given, remote, base } = parseArgs(args, 'follow', ['--root', '--remote']);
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
