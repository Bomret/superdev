'use strict';

// abandon-apply.js: the `abandon apply` verb (ADR 0288, INV-0211). It recomputes the inventory, deletes nothing where the
// inventory's hash differs from `--token`, and otherwise removes each item the inventory listed, in removal order: worktrees,
// the slice branches, the integration branch, and the scope branch, each on the remote, then its tracking ref, then locally,
// drafts, staged pages, the design sketch and its source directory, and the run root last, a tree directory git no longer
// registers with it, its ledger the very last file. A target with no run root removes an intent file and the named
// prototype worktrees and branches alone, in that order; with a run root the prototypes go after the run's own items and
// before the run root. Every step tolerates an item already gone, every branch goes under a
// lease on the tip the inventory read, and the run root stays while any item reads kept or failed, so a rerun finds the run. A
// branch or tracking ref the inventory listed at tip `-` is never deleted: it reads `failed`. The remote deletes share one time
// bound, so a remote that stops answering is waited for once.
//
// An outcome line is `<kind> <word> <subject> ...`, the word one of `deleted`, `gone`, `kept-moved`, `kept-checked-out`,
// `failed`, `timed-out`, `not-attempted`, `credential-rejected`, or `not-reached` (`branch-delete.js`'s words). A line carries no remote URL.

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { listWorktrees } = require('./git-spawn.js');
const { realish } = require('./discard.js');
const { deleteLeased, shownDelete, DONE_WORDS, GATE_EXIT, KEPT_EXIT } = require('./branch-delete.js');
const { sameBranch } = require('./remote-ref.js');
const { sharedBound } = require('./handover.js');
const { printable } = require('./printable.js');
const { gitCall, lastLine, shownRemote, shellWord } = require('./push.js');
const { computeInventory, readTip } = require('./abandon.js');

const word = (line) => line.split(' ')[1];
const branchOf = (ref) => ref.replace(/^refs\/heads\//, '');
// A path in a hand command, single-quoted so a copy-paste survives spaces.
const q = (p) => `'${String(p).replace(/'/g, `'\\''`)}'`;

// The worktree at `item.subject`, removed with its changes, a locked one included (`--force` twice: the token bound the
// operator's confirmation). A run's tree removes only inside the run root, a prototype's detour tree only inside
// `<main>/.superdev/prototypes/`. A stale registration, whose directory is gone, reads gone and leaves the prune to clear it.
function removeWorktree(ctx, item) {
  const p = item.subject;
  const k = item.kind;
  const within = k === 'prototype-worktree' ? path.join(ctx.realSd, 'prototypes') : ctx.root;
  const byHand = `git worktree remove --force --force ${q(p)}`;
  if (item.marks.some((m) => m.startsWith('unknown worktree list'))) return `${k} failed ${p}: the inventory could not list worktrees; run by hand: git worktree list, then ${byHand}${k === 'worktree' ? ' for each tree of the run' : ''}`;
  if (item.tip === '-' && item.marks.some((m) => m.startsWith('unknown HEAD not read'))) return `${k} failed ${p}: the inventory could not read its HEAD; run by hand: ${byHand}`;
  if (!fs.existsSync(p)) return `${k} gone ${p}`;
  if (realish(p) !== p || !p.startsWith(within + path.sep)) return `${k} failed ${p}: it does not resolve inside ${within}; run by hand: ${byHand}`;
  const r = gitCall(['worktree', 'remove', '--force', '--force', p], ctx.mainTree);
  if (r.status === 0 || !fs.existsSync(p)) return `${k} deleted ${p} was ${item.tip}`;
  return `${k} failed ${p}: ${lastLine(r)}; run by hand: ${byHand}`;
}

// Removes the file or directory `p` of an item of `kind` once `inParent` holds for it, never following a link: `rmSync`
// removes a link, not its target. A path already gone reads gone. `refused` is the failed line's reason where `inParent`
// does not hold, `byHand` the command a failed line names, `rm` the removal, and `tip`, where given, ends the deleted line.
function guardedRm(kind, p, { tip, inParent, refused, byHand, rm = () => fs.rmSync(p, { force: true }) }) {
  const failed = (why) => `${kind} failed ${p}: ${why}; run by hand: ${byHand}`;
  try {
    fs.lstatSync(p);
  } catch (e) {
    return e.code === 'ENOENT' ? `${kind} gone ${p}` : failed(e.code);
  }
  if (!inParent()) return failed(refused);
  try {
    rm();
    return `${kind} deleted ${p}${tip === undefined ? '' : ` was ${tip}`}`;
  } catch (e) {
    return failed(e.code || e.message);
  }
}

// One ref deleted under a lease on the inventoried tip, by `update-ref -d` or the `deleteArgs` given: a ref already gone
// reads gone, one that moved reads kept-moved.
function leasedDelete(ctx, label, ref, tip, shown, byHand, deleteArgs = ['update-ref', '-d', '--end-of-options', ref, tip]) {
  if (tip === '-') return `${label} failed ${shown}: the inventory could not read its tip; run by hand: ${byHand}`;
  const moved = (at) => `${label} kept-moved ${shown} is at ${at}, past the inventoried tip ${tip}; run by hand: ${byHand}`;
  const now = readTip(ctx.mainTree, ref);
  if (now.why) return `${label} failed ${shown}: ${now.why}; run by hand: ${byHand}`;
  if (!now.tip) return `${label} gone ${shown}`;
  if (now.tip !== tip) return moved(now.tip);
  const r = gitCall(deleteArgs, ctx.mainTree);
  if (r.status === 0) return `${label} deleted ${shown} was ${tip}`;
  const again = readTip(ctx.mainTree, ref);
  if (again.tip === undefined && !again.why) return `${label} gone ${shown}`;
  if (again.tip && again.tip !== tip) return moved(again.tip);
  return `${label} failed ${shown}: ${lastLine(r)}; run by hand: ${byHand}`;
}

// A local branch of the run: kept where a worktree outside the run still has it checked out, and never base.
function removeBranch(ctx, item) {
  const name = branchOf(item.subject);
  const byHand = `git branch -D ${shellWord(name)}`;
  const label = item.kind === 'slice-branch' ? 'slice-branch' : 'local';
  if (sameBranch(name, ctx.base, ctx.remotes)) return `${label} failed ${name} names the base branch ${ctx.base}; abandon never removes base`;
  if (ctx.listFailure) return `${label} failed ${name}: worktrees not listed (${ctx.listFailure}), so a checked-out branch cannot be ruled out; run by hand: ${byHand}`;
  const at = ctx.checkedOut.get(name);
  if (at) return `${label} kept-checked-out ${name} is checked out at ${at} and stays there; run by hand: switch that tree to another branch, then ${byHand}`;
  return leasedDelete(ctx, label, item.subject, item.tip, name, byHand);
}

// One remote branch of the run, deleted under a lease on the inventoried tip and never base. A listing the inventory could not
// read stands for every branch it would have named, and deletes none.
function removeRemote(ctx, item) {
  const shown = `${shownRemote(ctx.remote)} ${item.branch}`;
  if (item.tip === '-') {
    const every = item.branch.endsWith('/');
    const byHand = `git push --delete ${shownRemote(ctx.remote)} ${every ? '<each branch it lists>' : shellWord(`refs/heads/${item.branch}`)}`;
    return `remote failed ${shown}: the inventory could not read the remote tip; run by hand: ${every ? `git ls-remote ${shownRemote(ctx.remote)} ${q(`refs/heads/${item.branch}*`)}, then ` : ''}${byHand}`;
  }
  if (sameBranch(item.branch, ctx.base, ctx.remotes)) return `remote failed ${shown} names the base branch ${ctx.base}; abandon never removes base`;
  return shownDelete(ctx.remote, item.branch, deleteLeased(ctx.mainTree, ctx.network, ctx.remote, item.branch, item.tip));
}

// The remote branches of one group, then their tracking refs. A tracking ref goes only once its remote branch reads deleted or
// gone, and a remote branch the inventory did not list is gone where its listing was read.
function removeOnRemote(ctx, remotes, trackings) {
  const words = new Map();
  const lines = remotes.map((item) => {
    const line = removeRemote(ctx, item);
    words.set(item.branch, word(line));
    return line;
  });
  const unread = remotes.some((item) => item.tip === '-');
  for (const t of trackings) {
    const byHand = `git update-ref -d ${shellWord(t.subject)}`;
    const onRemote = unread ? 'failed' : words.get(t.branch) || 'gone';
    // A tracking ref the inventory could not read is never deleted: it fails with the inventory's reason, so the run root stays.
    if (t.tip === '-') lines.push(`tracking failed ${t.subject}: ${t.marks.join(' ')}; run by hand: ${byHand}`);
    else if (['deleted', 'gone'].includes(onRemote)) lines.push(leasedDelete(ctx, 'tracking', t.subject, t.tip, t.subject, byHand));
    else lines.push(`tracking not-reached ${t.subject} is kept beside the remote branch, which reads ${onRemote}`);
  }
  return lines;
}

// A draft or capture in `.superdev/`, or an intent file in `.superdev/brainstorm/`, removed as a file or a link and never followed.
function removeFile(ctx, item) {
  const p = item.subject;
  const k = item.kind;
  const dir = path.join(ctx.realSd, k === 'intent-file' ? 'brainstorm' : '');
  return guardedRm(k, p, {
    tip: item.tip,
    inParent: () => realish(path.dirname(p)) === dir,
    refused: `it is not directly inside ${dir}`,
    byHand: `rm ${q(p)}`,
  });
}

// A named prototype branch, deleted with `git branch -D` through `leasedDelete`: a branch that moved reads kept-moved, and one
// a worktree still has checked out is left to git's own refusal. Base is never deleted.
function removePrototypeBranch(ctx, item) {
  const name = branchOf(item.subject);
  const label = 'prototype-branch';
  if (!name.startsWith('prototype/')) return `${label} failed ${name} is no prototype branch; abandon deletes none else`;
  if (sameBranch(name, ctx.base, ctx.remotes)) return `${label} failed ${name} names the base branch ${ctx.base}; abandon never removes base`;
  return leasedDelete(ctx, label, item.subject, item.tip, name, `git branch -D ${shellWord(name)}`, ['branch', '-D', name]);
}

// The staged pages of the scope. The directory removes only where it resolves, links included, to its own name under
// `<main>/.superdev/kb-pending/`: a link that leads elsewhere is refused and its target stays untouched.
function removePending(ctx, item) {
  const p = item.subject;
  const own = path.join(ctx.realSd, 'kb-pending', ctx.scope);
  return guardedRm('kb-pending', p, {
    tip: item.tip,
    inParent: () => realish(p) === own,
    refused: `it does not resolve to ${own}, so nothing was removed`,
    byHand: `rm -r ${q(p)}`,
    rm: () => fs.rmSync(p, { recursive: true, force: true }),
  });
}

// A design sketch: its file directly inside `<main>/.superdev/design/`, and its source directory only where it resolves, links
// included, to its own name under `<main>/.superdev/design/src/`. A link that leads elsewhere is refused and its target stays.
function removeDesign(ctx, item) {
  const p = item.subject;
  if (item.kind === 'design-sketch') {
    return guardedRm('design-sketch', p, {
      inParent: () => realish(path.dirname(p)) === path.join(ctx.realSd, 'design'),
      refused: `it is not directly inside ${path.join(ctx.realSd, 'design')}`,
      byHand: `rm ${q(p)}`,
    });
  }
  const own = path.join(ctx.realSd, 'design', 'src', path.basename(p));
  return guardedRm('design-source', p, {
    inParent: () => realish(p) === own,
    refused: `it does not resolve to ${own}, so nothing was removed`,
    byHand: `rm -r ${q(p)}`,
    rm: () => fs.rmSync(p, { recursive: true, force: true }),
  });
}

// The run root, ledger last. Everything inside it resolves under it: `rmSync` removes a link, never its target.
function removeRoot(ctx, item) {
  const p = item.subject;
  return guardedRm('run-root', p, {
    inParent: () => realish(p) === path.join(realish(path.join(ctx.mainTree, '.superdev', 'scopes')), ctx.scope),
    refused: `it does not resolve to its own name under ${path.join(ctx.realSd, 'scopes')}`,
    byHand: `rm -r ${q(p)}`,
    rm: () => {
      for (const name of fs.readdirSync(p)) if (name !== 'ledger.md') fs.rmSync(path.join(p, name), { recursive: true, force: true });
      fs.rmSync(path.join(p, 'ledger.md'), { force: true });
      fs.rmdirSync(p);
    },
  });
}

// Removes the items of `inv` and returns the outcome lines. A later item kind joins by adding a phase here, before the run
// root, which only runs once every earlier line reads done.
function removeItems(inv, base) {
  const realSd = realish(path.join(inv.mainTree, '.superdev'));
  const ctx = { ...inv, base, realSd, checkedOut: new Map() };
  const of = (kind) => inv.items.filter((i) => i.kind === kind);
  const lines = [];
  const run = (fn, items) => items.forEach((i) => lines.push(fn(ctx, i)));

  if (inv.root) {
    run(removeWorktree, of('worktree'));
    const pruned = gitCall(['worktree', 'prune'], inv.mainTree);
    if (pruned.status !== 0) lines.push(`worktree failed prune: ${lastLine(pruned)}; run by hand: git worktree prune`);
    const listed = listWorktrees(inv.mainTree);
    ctx.listFailure = listed.failure;
    for (const t of listed.trees || []) if (t.branch) ctx.checkedOut.set(t.branch, realish(t.path));
    ctx.network = sharedBound(inv.mainTree);
    for (const group of ['slice', 'integration']) {
      lines.push(...removeOnRemote(ctx, of(`${group}-remote`), of(`${group}-tracking`)));
      run(removeBranch, of(`${group}-branch`));
    }
    if (!inv.remote) lines.push('remote not-reached no remote is configured or given');
    else if (!of('scope-remote').length) lines.push(`remote gone ${shownRemote(inv.remote)} ${inv.branch} is already absent`);
    lines.push(...removeOnRemote(ctx, of('scope-remote'), of('scope-tracking')));
    run(removeBranch, of('scope-branch'));
    run(removeFile, of('file'));
    run(removePending, of('kb-pending'));
  }
  run(removeFile, of('intent-file'));
  run(removeDesign, of('design-sketch'));
  run(removeDesign, of('design-source'));
  const trees = of('prototype-worktree');
  run(removeWorktree, trees);
  if (trees.length) {
    const pruned = gitCall(['worktree', 'prune'], inv.mainTree);
    if (pruned.status !== 0) lines.push(`prototype-worktree failed prune: ${lastLine(pruned)}; run by hand: git worktree prune`);
  }
  run(removePrototypeBranch, of('prototype-branch'));

  const root = of('run-root')[0];
  if (!root) return lines;
  const done = lines.every((l) => DONE_WORDS.includes(word(l)));
  if (done) lines.push(removeRoot(ctx, root));
  else lines.push(`run-root not-reached ${root.subject} stays, ledger included, until every item above reads deleted, gone, or not-reached; run the same command again after the kept or failed items are settled`);
  return lines;
}

function verbApply(cwd, opts) {
  if (opts.token === undefined) fail('abandon apply needs --token <hex>');
  const inv = computeInventory(cwd, opts);
  if (inv.token !== opts.token) {
    console.log(['token-mismatch', ...inv.lines, `token ${inv.token}`].join('\n'));
    process.exitCode = GATE_EXIT;
    return;
  }
  const lines = removeItems(inv, opts.base);
  console.log(lines.map(printable).join('\n'));
  if (!lines.every((l) => DONE_WORDS.includes(word(l)))) process.exitCode = KEPT_EXIT;
}

module.exports = { verbApply };
