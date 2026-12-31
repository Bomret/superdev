'use strict';

// slice-start.js: which slices of a run have started or merged, by every sign the ledger, git, and the run root hold (ADR 0356, INV-0280).
//
// One sign is enough, whatever the others say, so a disagreement protects the slice. A slice merged by its row or by a landed
// commit of the run reads `merged`. It reads `started` by its row, the ledger's `**Revised:**` line, a slice branch here or as last
// fetched from a remote, a tip of that branch this run pushed, a slicetree, a progress log, and a commit on the scope branch
// (`references/scope-branch.md`'s **A lite slice's commits**), at every tier, because a revision can move a run to the full tier.

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { localRead, refuseKilled, refResolves } = require('./git-spawn.js');
const { getHeader, tableRowIndexes, splitRow } = require('./ledger.js');
const { mainWorkTree } = require('./main-work-tree.js');
const { readConfigDoc } = require('./config-doc.js');
const { spelledBase } = require('./config.js');
const { parseRemote } = require('./remote.js');
const { baseHome, remotesFor } = require('./remote-ref.js');
const { gitReads, rangeBase } = require('./suite-base-get.js');
const { landedSlices, isWorkInProgress } = require('./interfaces.js');
const { knownTips } = require('./push-record.js');

const DESIGN_DOC_RE = /^(CONTEXT\.md|docs\/adr\/.*|docs\/invariants\.md|docs\/architecture\.md)$/;

// A git read that must answer (INV-0009).
function read(args, cwd) {
  const result = localRead(args, cwd, { maxBuffer: 1 << 28 });
  refuseKilled(args[0], result);
  if (result.status !== 0) fail(`git ${args[0]} failed, so the started slices are unknown`);
  return result.stdout;
}

// The ref the run's base branch is read by: the remote's branch as last fetched, or the local one where there is none.
function baseRefOf(cwd) {
  const main = mainWorkTree(cwd);
  if (main === null) fail(`${cwd} is no git repository`);
  const doc = readConfigDoc(main, 'code-management.md', null, 'revise') || '';
  const named = spelledBase(doc) || 'main';
  const home = baseHome(named, parseRemote(doc), remotesFor(main, named, 'revise'));
  const tracked = `refs/remotes/${home.remote}/${home.name}`;
  return home.remote && refResolves(tracked, main) ? tracked : `refs/heads/${home.name}`;
}

// Whether a commit in `commits` is one of the slice whose store reference is `issue`. Where that is the anchor's reference too, a
// commit that changes only the design documents is the plan's.
function hasCommit(cwd, commits, issue, anchor) {
  if (!/[A-Za-z0-9]/.test(issue)) return false;
  const named = new RegExp(`(?<![\\w/-])${issue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`);
  return commits.some(({ sha, message }) => {
    if (!named.test(message)) return false;
    if (issue !== anchor || isWorkInProgress(message)) return true;
    return !read(['diff-tree', '--root', '--no-commit-id', '--name-only', '-r', '-z', sha], cwd).split('\0').filter(Boolean).every((p) => DESIGN_DOC_RE.test(p));
  });
}

// `merged` or `started` by the id of each slice row of `lines`, the ledger of `root`, that shows a sign of it.
function sliceStarts(cwd, root, lines) {
  const scope = path.basename(root);
  const branch = getHeader(lines, 'Branch');
  if (!branch) fail('the ledger names no scope branch, so the started slices are unknown');
  const base = rangeBase(gitReads(cwd), root, `refs/heads/${branch}`, baseRefOf(cwd));
  const { slices: landed } = landedSlices(cwd, root, base);
  const refs = new Set(read(['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes'], cwd).split('\n')
    .map((ref) => ref.indexOf(`/slice/${scope}/`) < 0 ? '' : ref.slice(ref.indexOf(`/slice/${scope}/`) + `/slice/${scope}/`.length)));
  // The commits a slice merge brought are the merged slice's, also where one names another slice.
  const brought = new Set([...landed.values()].filter((s) => s.byMerge).flatMap((s) => read(['rev-list', s.range, '--'], cwd).split('\n')));
  const commits = [];
  const fields = read(['log', '-z', '--no-merges', '--no-show-signature', '--encoding=UTF-8', '--format=%H%x00%B', `${base}..refs/heads/${branch}`, '--'], cwd).split('\0');
  for (let i = 0; i + 1 < fields.length; i += 2) if (!brought.has(fields[i])) commits.push({ sha: fields[i], message: fields[i + 1] });
  const anchor = (getHeader(lines, 'Anchor') || '').split(/\s+/)[0];
  const revised = (getHeader(lines, 'Revised') || '').split(', ');
  const states = new Map();
  for (const i of tableRowIndexes(lines)) {
    const [id, issue, , , , status] = splitRow(lines[i]);
    if (status === 'merged' || landed.has(id)) states.set(id, 'merged');
    else if (status !== 'todo' || revised.includes(id) || refs.has(id) || knownTips(root, `slice/${scope}/${id}`).length
      || fs.existsSync(path.join(root, 'slicetrees', id)) || fs.existsSync(path.join(root, 'reports', id, 'progress.md'))
      || hasCommit(cwd, commits, issue, anchor)) states.set(id, 'started');
  }
  return states;
}

module.exports = { sliceStarts };
