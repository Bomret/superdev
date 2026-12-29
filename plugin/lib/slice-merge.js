'use strict';

// slice-merge.js: whether a commit holds the merge of a run's slice branch, the one judgment before a slice branch is deleted (ADR 0354, INV-0204).

const { localRead, refuseKilled } = require('./git-spawn.js');
const { tableRowIndexes, splitRow } = require('./ledger.js');
const { knownTips } = require('./push-record.js');

const RANGE_RE = /^([0-9a-f]{40,64})\.\.([0-9a-f]{40,64})$/;

// Each ledger row at `merged`, its id to its recorded `{ base, end }`, or to null where the row records no range.
function mergedSlices(ledger) {
  const rows = tableRowIndexes(ledger).map((i) => splitRow(ledger[i])).filter((cells) => cells[5] === 'merged');
  return new Map(rows.map((cells) => {
    const range = RANGE_RE.exec(cells[6] || '');
    return [cells[0], range && { base: range[1], end: range[2] }];
  }));
}

// A local read whose answer the judgment stands on: one a signal ended refuses as no verdict (INV-0009).
function read(args, cwd) {
  const result = localRead(args, cwd, { maxBuffer: 1 << 28 });
  refuseKilled(args[0], result);
  return result;
}

// Whether `commit` is an ancestor of `of`, or null where git cannot say, as for a commit this machine lacks.
function ancestor(cwd, commit, of) {
  const { status } = read(['merge-base', '--is-ancestor', '--end-of-options', commit, of], cwd);
  return status === 0 ? true : status === 1 ? false : null;
}

// The ranges `holder`'s history took `name` in by: one per merge commit whose message names the slice on its slice line
// (`references/commit-messages.md`, `## A slice merge's body`).
function mergeRanges(cwd, holder, name) {
  const line = `Merged slice: ${name}`;
  const log = read(['log', '-z', '--merges', '--no-show-signature', '--encoding=UTF-8', '--fixed-strings', `--grep=${line}`, '--format=%P%x00%B', '--end-of-options', holder], cwd);
  if (log.status !== 0) return [];
  const fields = log.stdout.split('\0');
  const ranges = [];
  for (let i = 0; i + 1 < fields.length; i += 2) {
    if (!fields[i + 1].split('\n').some((l) => l.trimEnd() === line)) continue;
    const [into, end] = fields[i].split(' ');
    const base = read(['merge-base', '--end-of-options', into, end], cwd);
    if (base.status === 0) ranges.push({ base: base.stdout.trim(), end });
  }
  return ranges;
}

// Whether `holder` holds the merge of the slice branch `name` and `tip` is a tip of that slice. `range` is the merge's
// recorded range, null where none is. The range has to hold a commit, and `tip` lies in it or, for a slice rebased after
// its push, is a tip the record of `root` knows. A tip the slice was cut at is no commit of its own. Every answer git
// cannot give reads as not merged.
function sliceMerged(cwd, root, holder, name, tip, range) {
  return (range ? [range] : mergeRanges(cwd, holder, name)).some(({ base, end }) => {
    if (ancestor(cwd, end, holder) !== true || ancestor(cwd, end, base) !== false) return false;
    if (ancestor(cwd, tip, base) === true) return false;
    return ancestor(cwd, tip, end) === true || knownTips(root, name).includes(tip);
  });
}

// The `ls-remote` call that lists the remote's slice branches of `scope`, and the `{ name, tip }` list its output holds. The
// prefix ends in `/`, so no branch of a scope whose name begins like this one is listed.
const slicePrefix = (scope) => `refs/heads/slice/${scope}/`;
const listRemoteSlices = (remote, scope) => ['ls-remote', '--end-of-options', remote, `${slicePrefix(scope)}*`];
function slicesListed(stdout, scope) {
  return stdout.split('\n').map((l) => l.split('\t')).filter(([, ref]) => ref && ref.startsWith(slicePrefix(scope)))
    .map(([tip, ref]) => ({ name: ref.slice('refs/heads/'.length), tip }));
}

module.exports = { ancestor, mergedSlices, sliceMerged, slicePrefix, listRemoteSlices, slicesListed };
