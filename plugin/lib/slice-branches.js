'use strict';

// slice-branches.js: the `slice-branches` verb, which lists a run's local and remote slice branches as merged or unmerged and, with
// `--delete-merged`, deletes the merged ones (ADR 0354, INV-0204).
//
// `slice-merge.js` judges each branch against one commit: the scope branch the remote holds, read live. Where the remote has no such
// branch, that commit is the local scope branch once the remote's base contains it. With no remote it is the local scope branch.
// Every branch is judged before the first is deleted, so a local read a signal ended refuses with nothing deleted. All network calls
// share one bound. A remote branch it deleted is noted in the record of pushed tips. The verb prints one line per branch: `<merged|unmerged> <local|remote> <branch> <tip>`, or a deleted one's line
// in the words of `branch-delete.js`.

const path = require('path');
const { fail } = require('./refusal.js');
const { readLines, getHeader } = require('./ledger.js');
const { parseArgs } = require('./push.js');
const { readConfigDoc } = require('./config-doc.js');
const { spelledBase } = require('./config.js');
const { resolveRemote, shownRemote } = require('./remote.js');
const { judgeContainment } = require('./containment.js');
const { visible } = require('./printable.js');
const { answered, localTip, sharedBound, networkFailure, remoteTip } = require('./handover.js');
const { mergedSlices, sliceMerged, slicePrefix, listRemoteSlices, slicesListed } = require('./slice-merge.js');
const { deleteLocal, deleteLeased, shownDelete, DONE_WORDS, GATE_EXIT, KEPT_EXIT } = require('./branch-delete.js');
const { recordDeleted } = require('./push-record.js');
const { remotesFor, baseHome } = require('./remote-ref.js');

// The run's local slice branches as `{ name, tip }`. A failed listing refuses: it never reads as no branch (INV-0194).
function localSlices(cwd, scope) {
  const listed = answered('for-each-ref', ['for-each-ref', '--format=%(objectname)%09%(refname)', slicePrefix(scope)], cwd);
  if (listed.status !== 0) fail(`slice-branches: git cannot list the local slice branches (exit ${listed.status})`);
  return slicesListed(listed.stdout, scope);
}

// The commit every slice branch is judged against, as `{ holder }`, null where nothing on the remote is known to hold the run's
// merges, or `{ failure }`, the outcome of a network call that did not succeed.
function findHolder(cwd, network, remote, branch) {
  const local = localTip(cwd, branch);
  if (!remote) return { holder: local };
  const moved = ['unreachable', 'a remote branch moved while it was read'];
  const scope = remoteTip(cwd, network, remote, `refs/heads/${branch}`, moved);
  if (scope.failure || scope.tip) return { failure: scope.failure, holder: scope.tip };
  if (!local) return { holder: null };
  const base = spelledBase(readConfigDoc(cwd, 'code-management.md', null, 'slice-branches') || '') || 'main';
  // A base with another remote's prefix is no branch of `remote`.
  const home = baseHome(base, remote, remotesFor(cwd, base, 'slice-branches'));
  const onRemote = home.remote === remote ? remoteTip(cwd, network, remote, `refs/heads/${home.name}`, moved) : { tip: null };
  if (onRemote.failure) return { failure: onRemote.failure };
  if (!onRemote.tip) return { holder: null };
  const judged = judgeContainment(cwd, onRemote.tip, local, null);
  if (judged.unread) fail(`git ${judged.unread.verb} was ended by signal ${judged.unread.signal} — no verdict`, { noVerdict: judged.unread });
  return { holder: judged.verdict === 'contained' ? local : null };
}

function verbSliceBranches(cwd, args) {
  const del = args.includes('--delete-merged');
  const { root, remote: given, base } = parseArgs(args.filter((a) => a !== '--delete-merged'), 'slice-branches', ['--root']);
  if (base !== undefined) fail('slice-branches: unrecognized argument "--base"');
  const ledger = readLines(root);
  const branch = getHeader(ledger, 'Branch');
  if (!branch) fail(`slice-branches: the ledger under ${root} carries no **Branch:** line`);
  const scope = path.basename(path.resolve(cwd, root));
  const remote = resolveRemote(cwd, given, 'slice-branches');
  const network = sharedBound(cwd);
  const local = localSlices(cwd, scope);
  const show = (word, place, { name, tip }) => console.log(visible(`${word} ${place} ${name} ${tip}`));

  const listed = remote ? network(listRemoteSlices(remote, scope)) : { status: 0, stdout: '' };
  const { failure, holder } = listed && listed.status === 0 ? findHolder(cwd, network, remote, branch) : { failure: networkFailure(cwd, listed) };
  if (failure) {
    const [word, detail] = failure;
    console.log(visible(`unknown remote ${shownRemote(remote)}: ${word}${detail ? `, ${detail}` : ''}; nothing deleted`));
    for (const b of local) show('unknown', 'local', b);
    process.exitCode = GATE_EXIT;
    return;
  }

  const merged = mergedSlices(ledger);
  // Only a row at `merged` is a candidate: an open slice's branch is unmerged whatever any history holds.
  const judge = (place) => (b) => {
    const id = b.name.slice(`slice/${scope}/`.length);
    return { ...b, place, landed: holder !== null && merged.has(id) && sliceMerged(cwd, root, holder, b.name, b.tip, merged.get(id)) };
  };
  const judged = [...local.map(judge('local')), ...slicesListed(listed.stdout, scope).map(judge('remote'))];
  for (const b of judged) {
    if (!del || !b.landed) {
      show(b.landed ? 'merged' : 'unmerged', b.place, b);
      continue;
    }
    const line = b.place === 'local' ? deleteLocal(cwd, b.name, b.tip) : shownDelete(remote, b.name, deleteLeased(cwd, network, remote, b.name, b.tip));
    console.log(visible(line));
    if (!DONE_WORDS.includes(line.split(' ')[1])) process.exitCode = KEPT_EXIT;
    else if (b.place === 'remote') recordDeleted(root, b.name);
  }
}

module.exports = { verbSliceBranches, localSlices };
