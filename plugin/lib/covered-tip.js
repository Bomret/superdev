'use strict';

// covered-tip.js: the covered-tip record (ADR 0299, INV-0215): the ledger's `**Covered:** <sha>` header that `covered
// set` and `covered advance` write, and `covered check`, the read-only verdict on whether a commit carries only what the
// chain's gates covered. The record is independent of the reviewed tip (`reviewed-tip.js`, INV-0201): no verb here reads
// or writes `**Reviewed:**`.

const { fail } = require('./refusal.js');
const { withRunLock } = require('./run-digest.js');
const { readLines, writeLines, headerRe, insertHeader, getHeader } = require('./ledger.js');
const { gitSpawn, resolveCommit } = require('./git-spawn.js');
const { GIT_BOUND_MS } = require('./run-tree.js');
const { printable, visible } = require('./printable.js');
const { typedBase } = require('./remote-ref.js');

// The record: one full commit, 40 or 64 hex.
const RECORD_RE = /^([0-9a-f]{40}|[0-9a-f]{64})$/;
// The oldest git whose `show --remerge-diff` shows a merge's conflict resolution.
const REMERGE_MIN = [2, 36];

// The verdict on one commit: `{ covered: <recorded sha>, tip: <judged commit> }`, or `{ reason, commits }` where `commits` lists, oldest first,
// each first-parent commit past the record that broke coverage as `<sha> <subject>`. `target` is `{ branch }`, resolved
// through `refs/heads/<branch>`, or `{ sha }`. Only a base merge on that chain needs `show --remerge-diff`, so only such a
// merge reads `git-too-old` on a git older than 2.36. Every git call is bounded, a read that names base by the local-read bound
// (`typedBase`) and every other by `GIT_BOUND_MS`. One that fails, outlasts its
// bound, or is ended by a signal reads `git-failed`, never covered (INV-0009). Nothing is fetched.
// The record is read from the ledger of `root`. `covered check`, `covered advance`, and `scope.js merge` share this verdict.
function judge(cwd, root, target, base) {
  const raw = getHeader(readLines(root), 'Covered');
  if (raw === null) return { reason: 'no-record', commits: [] };
  const rec = raw.match(RECORD_RE);
  if (!rec) return { reason: 'unreadable-record', commits: [] };
  return judgeFrom(cwd, rec[1], target, base);
}

// The chain walk alone, from `recorded`, a full commit read off any record: `docs fresh` walks it from the inline doc
// pass's commit (`docs-fresh.js`, ADR 0301). Same verdict shape and reasons as `judge`, less the two record reasons.
function judgeFrom(cwd, recorded, target, base) {
  const uncovered = (reason, commits = []) => ({ reason, commits });
  // A git answer: `{ status, out }`, or null where the call could not start, was ended by a signal, or outlasted its bound.
  const g = (args) => {
    const r = gitSpawn(args, cwd, { timeout: GIT_BOUND_MS });
    return r.error || r.signal ? null : { status: r.status, out: r.stdout || '' };
  };
  const ref = target.branch !== undefined ? `refs/heads/${target.branch}` : target.sha;
  const tipRead = g(['rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`]);
  if (!tipRead) return uncovered('git-failed');
  if (tipRead.status === 1) return uncovered('missing-commit');
  if (tipRead.status !== 0) return uncovered('git-failed');
  const tip = tipRead.out.trim();
  if (tip === recorded) return { covered: recorded, tip };
  const anc = g(['merge-base', '--is-ancestor', recorded, tip]);
  if (!anc) return uncovered('git-failed');
  if (anc.status === 128) return uncovered('missing-commit');
  if (anc.status === 1) return uncovered('rewritten');
  if (anc.status !== 0) return uncovered('git-failed');
  // The first-parent chain from the tip down to the record, newest first: `<sha>\t<parents>\t<subject>` per commit. The
  // record lies on that chain exactly when the oldest commit's first parent is the record.
  const walk = g(['rev-list', '--first-parent', '--no-commit-header', '--format=%H%x09%P%x09%s', tip, '--not', recorded]);
  if (!walk || walk.status !== 0) return uncovered('git-failed');
  const chain = walk.out.split('\n').filter(Boolean).map((l) => {
    const [sha, parents, ...subject] = l.split('\t');
    return { sha, parents: parents.split(' ').filter(Boolean), subject: subject.join('\t') };
  }).reverse();
  if (!chain.length || chain[0].parents[0] !== recorded) return uncovered('rewritten');
  const broke = [];
  let probed = false;
  // Never the tag of the base branch's name, which git resolves first and whose commit may be no part of base.
  let baseCommitish;
  try {
    baseCommitish = typedBase(cwd, base, 'covered');
  } catch (e) {
    if (!e.noVerdict) throw e;
    return uncovered('git-failed');
  }
  for (const c of chain) {
    if (c.parents.length !== 2) {
      broke.push(c);
      continue;
    }
    const ofBase = g(['merge-base', '--is-ancestor', '--end-of-options', c.parents[1], baseCommitish]);
    if (!ofBase || (ofBase.status !== 0 && ofBase.status !== 1)) return uncovered('git-failed');
    if (ofBase.status === 1) {
      broke.push(c);
      continue;
    }
    if (!probed) {
      const version = g(['--version']);
      if (!version || version.status !== 0) return uncovered('git-failed');
      const v = version.out.match(/^git version (\d+)\.(\d+)/);
      if (!v || Number(v[1]) < REMERGE_MIN[0] || (Number(v[1]) === REMERGE_MIN[0] && Number(v[2]) < REMERGE_MIN[1])) return uncovered('git-too-old');
      probed = true;
    }
    const remerge = g(['show', '--remerge-diff', '--no-ext-diff', '--no-textconv', '--no-color', '--format=', c.sha]);
    if (!remerge || remerge.status !== 0) return uncovered('git-failed');
    if (remerge.out.trim()) broke.push(c);
  }
  if (!broke.length) return { covered: recorded, tip };
  return uncovered('commits', broke.map((c) => `${c.sha} ${printable(c.subject)}`));
}

// `covered check`: prints `covered <recorded sha>`, or `uncovered <reason>` and one line per commit that broke coverage.
// Writes nothing.
function verbCoveredCheck(cwd, root, target, base) {
  const v = judge(cwd, root, target, base);
  console.log(v.covered ? `covered ${v.covered}` : [`uncovered ${v.reason}`, ...v.commits].map(printable).join('\n'));
}

// Writes `commit` as the record under the run lock (INV-0202). Returns false when the ledger already held it.
function record(root, commit) {
  return withRunLock(root, () => {
    const lines = readLines(root);
    const at = lines.findIndex((l) => headerRe('Covered').test(l));
    const line = `**Covered:** ${commit}`;
    if (at >= 0 && lines[at] === line) return false;
    if (at >= 0) lines[at] = line;
    else insertHeader(lines, 'Covered', commit);
    writeLines(root, lines);
    return true;
  });
}

// `covered set`: records `--tip`, or the branch tip without it, as a full commit. A `--tip` must be the branch tip or an
// ancestor of it.
// The branch resolves through `refs/heads/<branch>`, as `covered check` reads it.
// Returns the recorded commit, or null when the ledger already held that exact record and nothing was written.
function verbCoveredSet(cwd, root, branch, tip) {
  const branchTip = resolveCommit(`refs/heads/${branch}`, cwd);
  if (!branchTip) fail(`covered set: branch "${branch}" does not resolve to a commit`);
  let commit = branchTip;
  if (tip !== undefined) {
    commit = resolveCommit(tip, cwd);
    if (!commit) fail(`covered set: --tip "${tip}" does not resolve to a commit`);
    const r = gitSpawn(['merge-base', '--is-ancestor', commit, branchTip], cwd, { timeout: GIT_BOUND_MS });
    if (r.error || r.signal) fail(`covered set: could not tell whether --tip "${tip}" is an ancestor of the tip of "${branch}"`);
    if (r.status === 1) fail(`covered set: --tip "${tip}" is no ancestor of the tip of "${branch}"`);
    if (r.status !== 0) fail(`covered set: could not tell whether --tip "${tip}" is an ancestor of the tip of "${branch}"`);
  }
  return record(root, commit) ? commit : null;
}

// `covered advance`: the doc pass's write. Records the branch tip only when `start` reads covered and is an ancestor of
// the branch tip, so a branch reset or rewritten during the pass is never recorded. Prints one line either way and
// returns the recorded commit when the ledger changed, else null.
function verbCoveredAdvance(cwd, root, start, branch, base) {
  // A line can name the branch, so it prints through `visible` (INV-0216).
  const say = (line) => console.log(`covered advance: ${visible(line)}`);
  const v = judge(cwd, root, { sha: start }, base);
  if (!v.covered) {
    say(`not recorded start-uncovered ${v.reason}`);
    return null;
  }
  const branchTip = resolveCommit(`refs/heads/${branch}`, cwd);
  if (!branchTip) {
    say(`not recorded branch-missing ${branch}`);
    return null;
  }
  const r = gitSpawn(['merge-base', '--is-ancestor', start, branchTip], cwd, { timeout: GIT_BOUND_MS });
  if (r.error || r.signal || (r.status !== 0 && r.status !== 1)) {
    say('not recorded git-failed');
    return null;
  }
  if (r.status === 1) {
    say('not recorded start-not-ancestor');
    return null;
  }
  const changed = record(root, branchTip);
  say(`recorded ${branchTip}`);
  return changed ? branchTip : null;
}

module.exports = { verbCoveredSet, verbCoveredAdvance, verbCoveredCheck, judge, judgeFrom, RECORD_RE };
