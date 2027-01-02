'use strict';

// follow.js: the `follow` verb, which says whether another machine moved this run on, by the remote's branches and the
// published run state, and with `--apply` brings the run to that state (ADR 0354).
//
// The first line is the verdict. `current`: nothing newer is published. `behind`: the remote holds more, or the same branches
// at a later published stage or a tier this ledger lacks, and this machine has no work of its own. `diverged`: this machine has work the remote lacks
// beside the news. `over`: the published run is `shipped` or `closed`. `moved`: the state names another anchor than this ledger and
// `--anchor`, the record the body was read from, so the caller reads that one. `unknown`: the remote, git, or the published state gave
// no answer. The indented lines name the stages, the tiers, the local work, and the remote's branches. An anchor with no published state
// prints nothing on stdout. On a run published `shipped`, a local tip the remote base holds by content is no work of this machine, and a
// signal-ended read of that base is `unknown`. The newest base commit that holds the tip must also hold the change each
// commit of the branch makes up to it, and the change since a tip confirmed on record (`holdsEveryChange`). That takes git
// 2.40 where the branch has more than one commit past base or a confirmed tip: an older git holds nothing this way. With no
// confirmed tip, a rewrite that drops part of the branch's own change reads as held, because the local tip then equals an
// earlier state of the branch. Every call on a run whose own stage is `shipped` removes its pending fetch, which nothing
// else would end.
//
// The history of plan revisions decides before the stage (ADR 0356, `revision-history.js`): the side whose history goes on from the
// other's is the later one. A published state that lacks a revision this machine holds is therefore the older one, and a revision
// ends here only where the published history shows its end, or where the feature was submitted before it wrote to the store. Two
// machines that each revised the plan are `diverged`, unless this one's revision wrote nothing to the store, which then gives way. A
// standing revision the anchor lacks that wrote nothing makes no divergence: news is `behind`, and the switch leaves the revision
// standing at every stage that takes one. A run whose finished revision, or whose written one, the anchor lacks is `diverged` beside
// news, and a line says that the publish is what is missing. It is `diverged` too once the older plan was submitted or shipped elsewhere.
//
// Under the same history the recorded tier is news too (ADR 0375): a published `full` over a local `lite`, and any published tier over no
// local record or an `unjudged` one, which reads as none on both sides. It moves no stage, so a later stage here stays a record the remote lacks.
//
// `--apply` acts on `behind` and on `over shipped` and prints `followed <stage>` with the path the old ledger is kept at. It
// prints `held` and changes nothing while another live session holds the run lock. It takes each criterion's verdict from the anchor
// and leaves the criteria of `dod.md` as the caller brought them (`references/run-state.md`'s **The switch**). The adopted ledger
// is written after the kept copy, the consent withdrawal, and the verdicts, and before any branch moves: a call cut off before
// that write leaves the old run, and one cut off after it leaves branches the remote is ahead of, which the next call reads as `behind`.

const fs = require('fs');
const path = require('path');
const { fail, readPresent } = require('./refusal.js');
const { SLUG_RE, STAGES, ledgerPath, readLines, getHeader, tableRowIndexes, splitRow, stageMoveAllowed } = require('./ledger.js');
const { parseArgs } = require('./push.js');
const { takeOption } = require('./options.js');
const { SESSION_ID_RE } = require('./session-transcript.js');
const { printable, visible } = require('./printable.js');
const { listWorktrees, localRead } = require('./git-spawn.js');
const { normalize } = require('./scope-checkout.js');
const { runTrees, inspect, ignoresCase, nameFold, shown } = require('./wip.js');
const { ancestor } = require('./slice-merge.js');
const { answered, localTip, sharedBound, networkFailure, remoteTip } = require('./handover.js');
const { remotesFor, baseHome } = require('./remote-ref.js');
const { judgeContainment, holdsEveryChange } = require('./containment.js');
const { readConfigDoc } = require('./config-doc.js');
const { spelledBase } = require('./remote.js');
const { verbFetchRun, listed, listRun, runBranches, fetchTips, MOVE_BOUND } = require('./fetch-run.js');
const { clearPending, isPending } = require('./fetch-pending.js');
const { localSlices } = require('./slice-branches.js');
const { knownTips, confirmedTips } = require('./push-record.js');
const { readAnchorBody, readPublished, writeAdopted } = require('./run-state.js');
const { tierRecord, carryTier } = require('./tier.js');
const { historyOf, compareHistories, otherPlan, finishedCount, finishedSince, reopenedSince } = require('./revision-history.js');
const { readRecord } = require('./revision-record.js');
const { wroteNothing, takesRevision, carryStanding } = require('./revision.js');
const { readLock, lockJudge } = require('./run-lock.js');
const { checkRun } = require('./run-check.js');
const { withRunLock, writeSealed } = require('./run-digest.js');
const { appendTrace } = require('./trace-log.js');
const { mergeDod } = require('./dod-merge.js');
const { dodCriterionLines, adfDodLines, DOD_LINE_RE } = require('./dod-line.js');
const { readCriterionLine, foreignTo } = require('./dod-compare.js');
const { adfOrMarkdown } = require('./adf-paragraph.js');
const { STORE_REF_RE } = require('./dod-tags.js');
const { checkDodWritten } = require('./dod-gate.js');

const STOP_EXIT = 3;

const rowIds = (lines) => tableRowIndexes(lines).map((i) => splitRow(lines[i])[0]);

// Whether one of the commits `tips` holds `commit`. Git's failure to say is a refusal, never an answer.
function heldBy(cwd, commit, tips) {
  const own = answered('rev-list', ['rev-list', '--max-count=1', commit, ...tips.map((t) => `^${t}`)], cwd);
  if (own.status !== 0) fail(`git cannot compare ${commit} with the run's other branches (exit ${own.status})`);
  return own.stdout.trim() === '';
}

// Whether the changed path `p` of the worktree `dir` is what a move to `target` that was cut off left: the file is gone, or it
// holds the target's content or the start of it. Such a file holds nothing the target lacks. A path the target has as a directory
// is no file of it, and `cat-file --filters` would print that directory as git stores it.
function halfMoved(dir, target, p) {
  const type = localRead(['cat-file', '-t', `${target}:${p.path}`], dir);
  if (type.status !== 0 || type.stdout.trim() !== 'blob') return p.kind === 'deleted' && type.signal == null;
  const blob = localRead(['cat-file', '--filters', `${target}:${p.path}`], dir, { encoding: 'buffer', maxBuffer: 1 << 28 });
  if (blob.status !== 0) return false;
  const file = path.join(dir, p.path);
  try {
    const held = fs.lstatSync(file).isSymbolicLink() ? Buffer.from(fs.readlinkSync(file)) : fs.readFileSync(file);
    return blob.stdout.subarray(0, held.length).equals(held);
  } catch (e) {
    return e.code === 'ENOENT';
  }
}

// Whether every change of an inspected worktree is what a move to `target` left when it was cut off.
const onlyHalfMoved = (tree, target, { paths, reason }) => reason === null && paths.length > 0 && paths.every((p) => halfMoved(tree.dir, target, p));

// What the worktree `tree` holds that no commit does, one line each: why it takes no commit, and each changed path. `target` is
// the tip a switch that was cut off was moving it to, or null.
function treeWork(tree, target) {
  const state = inspect(tree);
  if (target && onlyHalfMoved(tree, target, state)) return [];
  const name = shown(tree.name);
  return [...(state.reason ? [`local ${name} ${state.reason}`] : []), ...state.paths.map((p) => `local ${name} ${p.kind} ${shown(p.path)}`)];
}

// The worktrees that hold the run: its own, and any other that has one of the branches `names` checked out.
function holdingTrees(cwd, root, names) {
  const own = runTrees(cwd, root);
  const listing = listWorktrees(cwd);
  if (listing.failure) fail(listing.failure);
  const others = listing.trees.filter((t) => names.includes(t.branch)).map((t) => ({ ...t, dir: normalize(t.path) })).filter((t) => !own.some((o) => o.dir === t.dir));
  return [...own, ...others.map(({ dir, branch }) => ({ name: dir, dir, branch, expected: branch }))];
}

// The tip of the base branch `code-management.md` names, read live from `remote`, or null where the remote has no such branch.
function remoteBase(cwd, network, remote) {
  const base = spelledBase(readConfigDoc(cwd, 'code-management.md', null, 'follow') || '') || 'main';
  const moved = ['unreachable', 'the remote base branch moved while it was read'];
  // A base with another remote's prefix is no branch of `remote`.
  const home = baseHome(base, remote, remotesFor(cwd, base, 'follow'));
  if (home.remote !== remote) return null;
  const { tip, failure } = remoteTip(cwd, network, remote, `refs/heads/${home.name}`, moved);
  if (failure) fail(failure.join(' '));
  return tip;
}

// Whether `base` holds the content of `commit` with every change the branch made on the way to it, the one since
// `confirmed`, the branch's confirmed remote tip, included where one is given (`holdsEveryChange`).
function baseHolds(cwd, base, commit, confirmed) {
  const judged = judgeContainment(cwd, base, commit, null);
  if (judged.unread) fail(`git ${judged.unread.verb} was ended by signal ${judged.unread.signal}`);
  return judged.verdict === 'contained' && holdsEveryChange(cwd, base, commit, confirmed === undefined ? [] : [confirmed]);
}

// The comparison of this machine's run with the remote and the published state `published`, after a fresh fetch, as
// `{ word, stage?, details, tips?, judged? }`: `tips` maps each of the run's remote branches to its tip, and `judged` each local
// one to the tip the comparison read.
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
  const tips = new Map(wanted.map((name) => [name, onRemote.get(name)]));

  const local = [branch, `integration/${scope}`].map((name) => ({ name, tip: localTip(cwd, name) })).filter((b) => b.tip).concat(localSlices(cwd, scope));
  const judged = new Map(local.map((b) => [b.name, b.tip]));
  const confirmed = confirmedTips(root);
  const pending = isPending(root);
  // A remote tip this machine pushed or built on is no news, also where the local branch was rewritten since. The confirmed tip
  // of a branch says so except while a fetch is pending. Any other tip is held here by the branch of its own name. Only for a
  // branch this machine lacks does another one that holds the tip count.
  const ownTip = (name) => knownTips(root, name).includes(tips.get(name)) || (!pending && confirmed.get(name) === tips.get(name));
  const heldHere = (name) => heldBy(cwd, tips.get(name), judged.has(name) ? [judged.get(name)] : [...judged.values()]);
  const news = wanted.filter((name) => !ownTip(name) && !heldHere(name));
  const stage = getHeader(ledger, 'Stage');
  const [mine, theirs] = [ledger, published.lines].map(historyOf);
  const relation = compareHistories(mine, theirs);
  // A revision, or a replacement of one, that wrote nothing to the store holds no news back: it gives way to the one another machine
  // published first, and where the anchor shows no other, it moves along (`adoptPublished`).
  const idle = ['apart', 'earlier'].includes(relation) && wroteNothing(root, ledger);
  const before = idle ? compareHistories(mine.slice(0, -1), theirs) : relation;
  // An abort that came after a replacement here ends nothing, so it is no news.
  const revised = relation === 'earlier' && before === 'aborted' ? 'same' : before;
  // The standing entry names what the stored plan opens again. Without a record, that plan is another machine's.
  const replanned = revised === 'same' && getHeader(ledger, 'Revision') !== null && otherPlan(mine, theirs) && readRecord(root, ledger) === null;
  const later = replanned || ['later', 'aborted'].includes(revised) || (revised === 'same' && stage !== published.stage && stageMoveAllowed(stage, published.stage));
  const overtaken = revised === 'earlier' && ['submitted', 'shipped'].includes(published.stage);
  const [tier, shownTier] = [ledger, published.lines].map(tierRecord);
  const moved = revised === 'same' && shownTier.tier !== undefined && (tier.absent || tier.unjudged || (tier.tier === 'lite' && shownTier.tier === 'full'));
  if (!later && !overtaken && revised !== 'apart' && !moved && !news.length) return { word: 'current', details: [] };

  const shipped = published.stage === 'shipped';
  let base;
  const landedOnBase = (b) => {
    if (base === undefined) base = remoteBase(cwd, network, remote);
    return base !== null && baseHolds(cwd, base, b.tip, confirmed.get(b.name));
  };
  // Whether following loses no commit of the local branch. The remote holds it, or held it by a push or fetch of this machine
  // where it may be gone since: a slice branch rewritten elsewhere, and any branch of a shipped run. Only a slice branch is
  // ever replaced, so any other must also go forward to its own remote tip. A shipped run's tip is also held where the remote
  // base has its content, as a push by hand or by ship records nothing.
  const safe = (b) => {
    const isSlice = b.name.startsWith(`slice/${scope}/`);
    const forward = isSlice || shipped || !tips.has(b.name) || ancestor(cwd, b.tip, tips.get(b.name)) === true;
    if (forward && heldBy(cwd, b.tip, [...tips.values()])) return true;
    // A shipped run's landed slice may have reached the remote only inside another branch of the run.
    const pushed = shipped ? [...confirmed.values()] : isSlice && confirmed.has(b.name) ? [confirmed.get(b.name)] : [];
    return pushed.some((tip) => ancestor(cwd, b.tip, tip) === true) || (shipped && landedOnBase(b));
  };
  const own = local.filter((b) => !safe(b)).map((b) => `local ${b.name} ${b.tip}`);
  const trees = holdingTrees(cwd, root, local.map((b) => b.name));
  const work = [...own, ...trees.flatMap((t) => treeWork(t, pending ? tips.get(t.branch) : null))];
  const details = [
    ...(stage === published.stage ? [] : [`stage ${stage} here, ${published.stage} published`]),
    ...(moved ? [`tier ${tier.tier || 'none'} here, ${shownTier.tier} published`] : []),
    ...(finishedCount(mine) === finishedCount(theirs) ? [] : [`revisions ${finishedCount(mine)} here, ${finishedCount(theirs)} published`]),
    ...(revised === 'later' && getHeader(published.lines, 'Revision') !== null ? [`a plan revision was ${theirs.at(-1).startsWith('taken ') ? 'replaced' : 'begun'} elsewhere`] : []),
    ...(replanned ? ['the plan of the standing revision changed elsewhere'] : []),
    ...(revised === 'aborted' ? ['the plan revision was aborted elsewhere'] : []),
    ...(revised === 'apart' ? ['this machine and another one each revised the plan'] : []),
    ...(idle && revised !== 'apart' ? [`this machine's plan revision wrote nothing to the store and ${relation === 'earlier' && takesRevision(published.stage) ? 'stays unfinished' : 'ends'}`] : []),
    ...(revised === 'earlier' && !overtaken ? ['the plan of this machine is the later one, and the anchor does not show it'] : []),
    ...work,
    ...news.map((name) => `remote ${name} ${tips.get(name)}`),
  ];
  // A later stage here is a record the remote lacks, as a commit of its own is.
  const ownStage = ['earlier', 'apart'].includes(revised) || (stage !== published.stage && !later);
  return { word: work.length || ownStage ? 'diverged' : shipped ? 'over' : 'behind', stage: published.stage, details, tips, judged };
}

// The verdict on the run as `{ word, stage?, details, tips?, judged?, published? }`. A published state that cannot be read, and every
// answer the remote or git did not give, reads `unknown` (INV-0009). `anchor` is the record `body` was read from.
function judge(cwd, root, remote, anchor, ledger, body) {
  const unknown = (reason) => ({ word: 'unknown', stage: reason, details: [] });
  let published;
  try {
    published = readPublished(root, body);
    if (published.branch !== getHeader(ledger, 'Branch')) fail(`it names the branch ${published.branch}, and this run is on ${getHeader(ledger, 'Branch')}`);
  } catch (e) {
    if (!e.isRefusal) throw e;
    return unknown(`the published state cannot be read: ${e.message}`);
  }
  const stage = getHeader(ledger, 'Stage');
  if (stage === 'closed') return { word: 'current', details: [] };
  if (published.stage === 'closed') return { word: 'over', stage: 'closed', details: [`stage ${stage} here, closed published`] };
  // A shipped run's branches are deleted or about to be, so they say nothing about it.
  if (stage === 'shipped') return { word: 'current', details: [] };
  // The lone slice of a feature that gained an epic keeps the state that names it. The text is another person's to edit, so only a
  // store reference is read back.
  const [now, own] = [published.lines, ledger].map((l) => (getHeader(l, 'Anchor') || '').split(/\s+/)[0]);
  if (STORE_REF_RE.test(now) && now !== own && now !== anchor) return { word: 'moved', stage: now, details: [] };
  try {
    return { ...compare(cwd, root, remote, ledger, published), published };
  } catch (e) {
    if (!e.isRefusal) throw e;
    return unknown(e.message);
  }
}

// The lines name stages, branches, and paths, and an `unknown` reason can quote one, so each prints through `visible` (INV-0216).
function show({ word, stage, details }) {
  console.log([[word, stage].filter(Boolean).join(' '), ...details.map((l) => `  ${l}`)].map(visible).join('\n'));
  if (word !== 'current' && word !== 'unknown') process.exitCode = STOP_EXIT;
}

// The run lock another live session holds, or null. `session` names the calling session, whose own, conducted, or revision lock is none.
function otherHolder(root, session) {
  const held = readLock(path.join(root, 'run.lock'), 'follow');
  if (held === null || !lockJudge()(held).live) return null;
  const own = session !== undefined && (held.session === session.toLowerCase() || [`conducted ${session.toLowerCase()}`, `revise ${session.toLowerCase()}`].includes(held.first.toLowerCase()));
  return own ? null : held;
}

// Copies the ledger beside itself under a name no file has, and returns the path. A copy an earlier, blocked call kept of the
// same content serves again.
function keepLedger(root, stage) {
  const current = fs.readFileSync(ledgerPath(root));
  const earlier = fs.readdirSync(root).find((n) => n.startsWith(`ledger-${stage}-`) && n.endsWith('.md') && fs.readFileSync(path.join(root, n)).equals(current));
  if (earlier) return path.join(root, earlier);
  const stem = `ledger-${stage}-${new Date().toISOString().slice(0, 19).replace(/:/g, '')}`;
  for (let n = 1; ; n++) {
    const dest = path.join(root, `${stem}${n === 1 ? '' : `-${n}`}.md`);
    try {
      fs.copyFileSync(ledgerPath(root), dest, fs.constants.COPYFILE_EXCL);
      return dest;
    } catch (e) {
      if (e.code !== 'EEXIST') fail(`follow: cannot keep the ledger as ${dest} (${e.code}); the run stays as it was`);
    }
  }
}

// The criterion lines of the anchor body `raw`, Markdown or an ADF document. With `component`, the repository's own ones alone: the
// slice table of one of `ledgers` names the slice of its tag.
function anchorCriteria(raw, component, ledgers) {
  const doc = adfOrMarkdown(raw, 'follow');
  const lines = doc ? adfDodLines(doc).map((l) => l.text).filter((l) => DOD_LINE_RE.test(l)) : dodCriterionLines(raw, 'anchor body', 'read');
  if (component === undefined) return lines;
  const foreign = foreignTo(new Set(ledgers.flatMap((ledger) => tableRowIndexes(ledger).flatMap((i) => splitRow(ledger[i]).slice(0, 2)))));
  return lines.filter((l) => !foreign(readCriterionLine(l, component)));
}

// Replaces the run's records with the published ones, what `carryTier` keeps of the local ones, and the verdicts of the anchor's lines `criteria`, and returns the path of the kept ledger. `judged` is the ledger the
// verdict was made on: another writer's change since then refuses.
function adoptPublished(root, judged, { stage, lines }, criteria) {
  const shipped = stage === 'shipped';
  if (!shipped && STAGES.indexOf(stage) > STAGES.indexOf('planned')) checkDodWritten(root);
  return withRunLock(root, () => {
    if (readLines(root).join('\n') !== judged.join('\n')) fail('follow: the ledger changed during the call; nothing changed, run the call again');
    const kept = keepLedger(root, getHeader(judged, 'Stage'));
    // No approval given before the switch may merge what the other machine made (INV-0117).
    if (!appendTrace(root, { kind: 'consent', op: 'withdraw' })) fail('follow: the run trace cannot be written, so an earlier merge consent would stand; the run stays as it was');
    // Nor may an unattended batch's consent, where the other machine revised the plan (INV-0281).
    const [mine, theirs] = [judged, lines].map(historyOf);
    const relation = compareHistories(mine, theirs);
    if (!['same', 'aborted'].includes(relation) && !appendTrace(root, { kind: 'revision', op: 'begin' })) fail('follow: the run trace cannot be written; the run stays as it was');
    // The documentation pass lists the documents it judged current here, for the state before the switch.
    fs.rmSync(path.join(root, 'docs-current'), { force: true });
    const dod = readPresent(path.join(root, 'dod.md'), 'utf8');
    // Where a revision this machine did not know opened a criterion again, a verdict the anchor lacks ends here too. Every other
    // one stays, because it may not have reached the anchor yet. The criteria stay the file's, because the anchor can hold the
    // lines of other repositories.
    if (dod !== null) writeSealed(root, 'dod.md', 'dod', mergeDod(dod, criteria.join('\n'), { reopened: reopenedSince(mine, theirs) }).text);
    // An older history that is followed at all lacks only a revision that stands here and wrote nothing. It stays unfinished.
    const next = carryTier(lines, judged, finishedSince(mine, theirs).length > 0);
    writeAdopted(root, relation === 'earlier' && takesRevision(stage) ? carryStanding(next, judged) : next, shipped);
    return kept;
  });
}

// What the ignored files of the worktree `dir` hold that stand at a path `target` tracks, a file against a directory included. No
// status names them, and `git reset --hard` replaces them. `nothing`: none stands there. `remainder`: each is what a move to
// `target` that was cut off left. `own`: one is not, or git gave no answer (INV-0009). Where the file system ignores letter case,
// a name that differs only in case stands at the path too, and is `own`. So is one that differs only in Unicode form, where
// the file system takes both forms for one file.
function ignoredAt(dir, target) {
  const anyCase = ignoresCase(dir);
  if (anyCase === null) return 'own';
  const lists = [['ls-files', '--others', '--ignored', '--exclude-standard', '-z'], ['ls-tree', '-r', '--name-only', '-z', target]]
    .map((args) => localRead(args, dir, { maxBuffer: 1 << 28 }));
  if (lists.some((l) => l.status !== 0)) return 'own';
  // Git lists a repository inside the worktree as one path with a slash at its end.
  const [ignored, tracked] = lists.map((l) => l.stdout.split('\0').filter(Boolean).map((p) => p.replace(/\/$/, '')));
  const above = (p) => p.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'));
  const fold = nameFold(dir, ignored, anyCase);
  const files = new Set(tracked.map(fold));
  const dirs = new Set(tracked.flatMap(above).map(fold));
  const met = ignored.filter((p) => files.has(fold(p)) || dirs.has(fold(p)) || above(p).some((d) => files.has(fold(d))));
  if (!met.length) return 'nothing';
  const exact = new Set(tracked);
  return met.every((p) => exact.has(p) && halfMoved(dir, target, { path: p })) ? 'remainder' : 'own';
}

// Brings each local branch that cannot simply go forward to its remote tip: a slice branch rewritten elsewhere, and a branch
// whose worktree an earlier call left half moved. The verdict proved that no commit is lost from the tips it judged, `judged`, so
// a branch that left its judged tip since stays where it is, and one made since is left to `fetch-run`, which judges it itself.
// A half-moved worktree is judged again here and goes on to the tip alone, so a cut leaves no content but the tip's.
// `git reset` has no option that spares an ignored file, so `ignoredAt` judges those first. The checkout of a clean worktree
// refuses by itself where a file changed since and where an ignored file stands at a path the tip tracks. Returns false after a
// branch that did not move.
function replaceBranches(cwd, root, scope, tips, judged) {
  const trees = holdingTrees(cwd, root, [...tips.keys()]);
  for (const [name, tip] of tips) {
    const old = judged.get(name);
    if (old === undefined) continue;
    const tree = trees.find((t) => t.branch === name);
    const state = tree && inspect(tree);
    const changed = tree !== undefined && onlyHalfMoved(tree, tip, state);
    const clean = tree !== undefined && state.reason === null && !state.paths.length;
    const ignored = changed || (clean && old !== tip) ? ignoredAt(tree.dir, tip) : 'nothing';
    // An ignored file can be all that the cut-off move left.
    const half = changed || ignored === 'remainder';
    const rewritten = name.startsWith(`slice/${scope}/`) && old !== tip && ancestor(cwd, old, tip) !== true;
    if (!half && !rewritten) continue;
    const move = half ? ['reset', '--quiet', '--hard', tip] : ['checkout', '--quiet', '--no-overwrite-ignore', '-B', name, tip];
    if (!tree) localRead(['update-ref', '--end-of-options', `refs/heads/${name}`, tip, old], cwd);
    else if (!(half && ignored === 'own') && (localRead(['rev-parse', '--verify', 'HEAD'], tree.dir).stdout || '').trim() === old) localRead(move, tree.dir, MOVE_BOUND);
    // The branch itself says whether it moved (INV-0009).
    const now = localTip(cwd, name);
    if (now !== tip) {
      const why = now === old ? `git did not move it from ${old}; look for local changes, an ignored file at a path the remote tracks, or a leftover index.lock in its worktree` : `it left ${old} for ${now} during the call and stays there`;
      console.log(`blocked ${visible(name)} ${tip}\n  ${why}, then run the call again`);
      process.exitCode = STOP_EXIT;
      return false;
    }
    if (rewritten) console.log(`replaced ${visible(name)} ${tip}\n  was ${old}`);
  }
  return true;
}

function verbFollow(cwd, args, raw) {
  const flag = (name) => args.includes(name) && args.splice(args.indexOf(name), 1).length > 0;
  const apply = flag('--apply');
  const takeover = flag('--takeover');
  const session = takeOption(args, '--session', 'follow: ');
  if (session !== undefined && !SESSION_ID_RE.test(session)) fail(`follow: --session "${session}" is not a session id`);
  const anchor = takeOption(args, '--anchor', 'follow: ');
  if (anchor === undefined) fail('follow needs --anchor <reference>, the record the body was read from');
  const component = takeOption(args, '--component', 'follow: ');
  const { root: given, remote, base } = parseArgs(args, 'follow', ['--root', '--remote']);
  if (base !== undefined) fail('follow: unrecognized argument "--base"');
  const root = path.resolve(cwd, given);
  const body = readAnchorBody(raw, 'follow', component);
  const scope = path.basename(root);
  if (!SLUG_RE.test(scope)) fail(`follow: the run root's name "${visible(scope)}" is no scope name`);
  const ledger = readLines(root);
  if (getHeader(ledger, 'Stage') === 'shipped') clearPending(root);
  if (!body.present) return;
  const verdict = judge(cwd, root, remote, anchor, ledger, body);
  const { word, stage, tips, judged, published } = verdict;
  if (!apply || !(word === 'behind' || (word === 'over' && stage === 'shipped'))) return show(verdict);

  const holder = takeover ? null : otherHolder(root, session);
  if (holder) return show({ word: 'held', stage: `${Math.round(holder.age / 60000)}m ${printable(holder.text)}`, details: verdict.details });
  checkRun(root);
  const kept = adoptPublished(root, ledger, published, anchorCriteria(raw, component, [ledger, published.lines]));
  console.log(`followed ${stage}\n  kept ${visible(kept)}`);
  if (word === 'behind' && replaceBranches(cwd, root, scope, tips, judged)) verbFetchRun(cwd, ['--root', root, '--remote', remote]);
}

module.exports = { verbFollow };
