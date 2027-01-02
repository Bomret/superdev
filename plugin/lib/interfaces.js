'use strict';

// interfaces.js: the `interfaces` verb, which rebuilds `<run-root>/interfaces.md` from the interface blocks of the commits that
// land the scope's slices (ADR 0353, ADR 0375) and prints each landed slice with its range (ADR 0354).
//
// Two body lines alone show a landed slice: `Merged slice:` on a merge commit, and `Completed slice:` on the last commit of a
// slice built on the scope branch (`references/commit-messages.md`'s `## A slice merge's body` and `## A completed slice's
// line`). Both are read over the run's own commits: the first parents past the range base, of the scope branch, of a local
// `integration/<scope>`, and of each merge that names that branch. A scope name repeats, and base's history, which a base
// merge brings in as a second parent, can hold the lines of an earlier run.

const path = require('path');
const { fail } = require('./refusal.js');
const { localRead, refuseKilled } = require('./git-spawn.js');
const { readLines, getHeader } = require('./ledger.js');
const { writeFileAtomic } = require('./atomic-write.js');
const { readBack, visible } = require('./printable.js');
const { ancestor } = require('./slice-merge.js');

const OPEN = 'Interfaces decided:';
const CLOSE = 'End of interfaces.';

// The body line of a work-in-progress commit (`references/commit-messages.md`'s `## A work-in-progress commit`). A message
// that holds it tells of no landed slice.
const WIP_LINE = 'Work in progress: this commit finishes no slice.';
const isWorkInProgress = (message) => message.split('\n').some((l) => l.trimEnd() === WIP_LINE);

// A git read that must answer: any other end refuses, so a failed read never reads as "nothing there" (INV-0009).
function read(args, cwd) {
  const result = localRead(args, cwd, { maxBuffer: 1 << 28 });
  refuseKilled(args[0], result);
  if (result.status !== 0) fail(`interfaces: git ${args[0]} failed — interfaces.md is left as it was`);
  return result.stdout;
}

// What a message says above its block: the slice id its `Merged slice:` line names, or undefined, the `{ id, start }` its
// `Completed slice:` line names, or null, whether it names the integration branch, and whether it marks work in progress. Then
// the block's lines, and whether the block lacks its closing line. A block without it is no block.
function parseMessage(message, scope) {
  const lines = message.split('\n').map((l) => l.trimEnd());
  const open = lines.indexOf(OPEN);
  const above = lines.slice(0, open < 0 ? lines.length : open);
  const after = (prefix) => above.find((l) => l.startsWith(prefix))?.slice(prefix.length);
  const completed = /^(.+) from ([0-9a-f]{40,64})$/.exec(after(`Completed slice: slice/${scope}/`) || '');
  const close = open < 0 ? -1 : lines.indexOf(CLOSE, open + 1);
  return {
    unfinished: isWorkInProgress(above.join('\n')),
    merged: after(`Merged slice: slice/${scope}/`),
    completed: completed && { id: completed[1], start: completed[2] },
    integrates: above.join('\n').split(/[^\w/-]+/).includes(`integration/${scope}`),
    block: close < 0 ? [] : lines.slice(open + 1, close).filter((l) => l !== ''),
    unclosed: open >= 0 && close < 0,
  };
}

// The slice a commit lands, as `{ id, range }`, or null. A completed slice's start has to be a commit it was built on: base's
// squash of an earlier run quotes that run's lines, and the start they name is no ancestor of the squash.
function landed(cwd, { sha, parents, merged, completed, unfinished }) {
  if (unfinished) return null;
  if (parents.length > 1) {
    if (merged === undefined) return null;
    return { id: merged, range: `${read(['merge-base', parents[0], parents[1]], cwd).split('\n')[0]}..${parents[1]}` };
  }
  if (!completed || completed.start === sha || ancestor(cwd, completed.start, sha) !== true) return null;
  return { id: completed.id, range: `${completed.start}..${sha}` };
}

// The slices the run's own commits past `base` land, by id, as `{ slices, unclosed }`: each one's block, empty where it decided none, and
// the range of its last landing with `byMerge`, whether a merge brought it, in the order of its first, and the ids whose message has a
// block that never closes.
function landedSlices(cwd, root, base) {
  const scope = path.basename(root);
  const branch = getHeader(readLines(root), 'Branch');
  if (!branch) fail('interfaces: the ledger records no branch');
  // `for-each-ref` exits 0 on an absent ref, so a failed read stays apart from a branch that is not there.
  const integration = `refs/heads/integration/${scope}`;
  const tipRefs = [`refs/heads/${branch}`];
  if (read(['for-each-ref', '--format=%(refname)', integration], cwd).split('\n').includes(integration)) tipRefs.push(integration);
  const ownCommits = (tips) => {
    const log = read(['log', '-z', '--topo-order', '--reverse', '--first-parent', '--no-show-signature', '--encoding=UTF-8', '--format=%H%x00%P%x00%B', ...tips, `^${base}`, '--'], cwd);
    const fields = log.split('\0');
    const commits = [];
    for (let i = 0; i + 2 < fields.length; i += 3) commits.push({ sha: fields[i], parents: fields[i + 1].split(' ').filter(Boolean), ...parseMessage(fields[i + 2], scope) });
    return commits;
  };
  let commits = ownCommits(tipRefs);
  // The slices of an integration branch stand on the second parent of its merge once the branch itself is gone.
  const integrated = commits.filter((c) => c.parents.length > 1 && c.integrates).map((c) => c.parents[1]);
  if (integrated.length) commits = ownCommits([...tipRefs, ...integrated]);
  const slices = new Map();
  const unclosed = [];
  for (const commit of commits) {
    const slice = landed(cwd, commit);
    if (!slice) continue;
    const { id, range } = slice;
    if (commit.unclosed) unclosed.push(id);
    slices.set(id, { range, byMerge: commit.parents.length > 1, block: commit.block.length ? commit.block : slices.get(id)?.block || [] });
  }
  return { slices, unclosed };
}

function verbInterfaces(cwd, root, base) {
  const scope = path.basename(root);
  const { slices, unclosed } = landedSlices(cwd, root, base);
  for (const id of unclosed) console.error(`interfaces: slice ${visible(id)}'s commit message has no "${CLOSE}" line — its interfaces are not recorded`);
  const text = [`# Interfaces — ${scope}`, ...[...slices].filter(([, { block }]) => block.length).map(([id, { block }]) => `\n## ${id}\n${block.join('\n')}`)].join('\n') + '\n';
  writeFileAtomic(path.join(root, 'interfaces.md'), text);
  for (const [id, { range }] of slices) console.log(`merged ${readBack(id)} ${range}`);
}

module.exports = { verbInterfaces, landedSlices, WIP_LINE, isWorkInProgress };
