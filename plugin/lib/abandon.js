'use strict';

// abandon.js: the `abandon` verb (ADR 0288, INV-0211). `abandon inventory` prints everything local a run owns and its remote
// branches. It marks what would lose work, and ends in a `token <hex>` line that hashes every item line. It writes nothing.
// `computeInventory` is the in-process function `abandon apply` (`abandon-apply.js`) recomputes the inventory with.
//
// An item line is tab-separated: `<kind>\t<subject>\t<tip>\t<mark>...`. The tip is a commit id, a content hash, or `-`. A mark
// is `dirty`, `status=<hash>`, `uncontained <n>`, `loss`, `possible-loss`, `held-by <branch>`, `pages=<n>`, `files=<n>`,
// `kept-checked-out`, `stale`, `stage=<stage>`, or `unknown <reason>`. A read that failed or timed out never reads as safe
// (INV-0009). A containment test with a local read a signal ended marks its branch `unknown <verb> signal <signal>`. A
// `git remote` read with no verdict lists each tracking ref at tip `-`, marked `unknown remote not read: <reason>` (ADR 0290).
// Where base may carry a remote's prefix, each branch tip then takes that mark too (`readRemotes`).
// Items print in removal order.
//
// A run's branches are its slice branches, its `integration/<scope>` branch, and its scope branch (ADR 0354). Each is a
// `<group>-branch`, `<group>-tracking`, and `<group>-remote` item where that place holds it. A slice or integration tip is
// `held-by` a holder that has it: the run's scope branch, or for a slice its integration branch. A tip whose commits exist
// nowhere else is `loss`. The confirm deletes the holder too. Its own line carries the loss, or the `held-by` line itself
// carries `loss` where the holder's does not. Where neither line carries a loss mark, base holds the work by content. One
// remote listing covers every group. A listing that failed is therefore one item per group at tip `-`, and it offers no
// remote branch for deletion.
//
// A run root is one target. The other two have no run root: an intent file (`--intent-file`, one `intent-file` item) and named
// prototype branches (`--prototype prototype/<slug>`, a `prototype-worktree` item where git registers
// `<main>/.superdev/prototypes/<slug>`, and a `prototype-branch` item). `--prototype` joins `--root` or an intent file, or
// stands alone as the form for an intent record target. The verb lists and deletes only the names it was given.
//
// A design sketch is two items: a `design-sketch` item for `<main>/.superdev/design/<name>.html` and a `design-source` item for the
// directory `<main>/.superdev/design/src/<name>/`. A run root lists its scope's pair. `--design-sketch draft-<slug>` (repeatable)
// lists a draft's pair with no run root, alone, with an intent file, or with prototypes. Neither item carries a content hash or a
// `loss` mark: a page re-rendered between listing and removal is still removed under the same token.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { localRead, refuseKilled, listWorktrees } = require('./git-spawn.js');
const { fail, readPresent } = require('./refusal.js');
const { takeOption, takeRootOption } = require('./options.js');
const { CHANGE_TYPES, STAGES, SLUG_RE, DRAFT_PREFIX, readLedgerHeader, readLines } = require('./ledger.js');
const { mainWorkTree } = require('./main-work-tree.js');
const { STAMP_NAME } = require('./kb-merge-stamp.js');
const { drivePath } = require('./drive-path.js');
const { realish } = require('./discard.js');
const { resolveRemote, shownRemote } = require('./remote.js');
const { readLock, lockJudge, STALENESS_MS } = require('./run-lock.js');
const { judgeContainment } = require('./containment.js');
const { ancestor, mergedSlices, sliceMerged, listRemoteSlices, slicesListed } = require('./slice-merge.js');
const { visible } = require('./printable.js');
const { gitCall, lastLine, boundEnded } = require('./push.js');
const { configuredRemotes, sameBranch, baseRef } = require('./remote-ref.js');

// Every read made through `localCall` carries the local-read bound and a kill signal (INV-0009, ADR 0290): a read that is
// ended carries no verdict.
const sha = (data) => crypto.createHash('sha256').update(data).digest('hex');
// A subject or mark on an item line holds no tab or line break.
const clean = (s) => visible(String(s).replace(/[\u0000-\u001f\u007f]/g, '?'));

function localCall(args, cwd) {
  return localRead(args, cwd, { env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' }, stdio: ['ignore', 'pipe', 'pipe'] });
}

// Why a git call read nothing, for an `unknown` mark.
function whyNot(result, remote) {
  if (result.signal != null) return `timed-out (signal ${result.signal})`;
  if (result.error) return `could not start (${result.error.code || result.error.message})`;
  return lastLine(result, remote);
}

function makeItem(kind, subject, tip, marks = [], extra = {}) {
  const t = tip || '-';
  const line = [kind, clean(subject), t, ...marks.map(clean)].join('\t');
  return { kind, subject, tip: t, marks, line, ...extra };
}

const unknown = (reason) => `unknown ${reason}`;

// A `--prototype` value: `prototype/<slug>` with a slug `SLUG_RE` accepts, checked before any git process runs, as is a name
// equal to `--base`. A remote-qualified spelling of base needs the remotes, so `prototypeItems` checks it again.
const PROTOTYPE_PREFIX = 'prototype/';
const isDraftSketchName = (v) => v.startsWith(DRAFT_PREFIX) && SLUG_RE.test(v.slice(DRAFT_PREFIX.length));
const isPrototypeName = (v) => v.startsWith(PROTOTYPE_PREFIX) && SLUG_RE.test(v.slice(PROTOTYPE_PREFIX.length));

function parseArgs(sub, args) {
  const opts = {};
  const flags = { '--root': 'root', '--base': 'base', '--remote': 'remote', '--intent-file': 'intentFile', '--session': 'session', ...(sub === 'apply' ? { '--token': 'token' } : {}) };
  const ownFlag = (v) => Object.hasOwn(flags, v) || v === '--prototype' || v === '--design-sketch';
  const prefix = `abandon ${sub}: `;
  const rest = [...args];
  const prototypes = [];
  const designSketches = [];
  while (rest.length) {
    const flag = rest[0];
    if (!ownFlag(flag)) fail(`abandon ${sub}: unrecognized argument "${flag}"`);
    if (flag === '--prototype') {
      const value = rest[1];
      if (value === undefined || value === '' || value.startsWith('--')) fail(`${prefix}--prototype needs a value`);
      if (!isPrototypeName(value)) fail(`${prefix}--prototype ${value} is no prototype branch: it must be ${PROTOTYPE_PREFIX}<slug>`);
      if (prototypes.includes(value)) fail(`${prefix}--prototype ${value} given twice`);
      prototypes.push(value);
      rest.splice(0, 2);
      continue;
    }
    if (flag === '--design-sketch') {
      const value = rest[1];
      if (value === undefined || value === '' || value.startsWith('--')) fail(`${prefix}--design-sketch needs a value`);
      if (!isDraftSketchName(value)) fail(`${prefix}--design-sketch ${value} is no draft sketch name: it must be draft-<slug>`);
      if (designSketches.includes(value)) fail(`${prefix}--design-sketch ${value} given twice`);
      designSketches.push(value);
      rest.splice(0, 2);
      continue;
    }
    opts[flags[flag]] = flag === '--root' ? takeRootOption(rest, prefix) : takeOption(rest, flag, prefix, ownFlag);
  }
  if (opts.root !== undefined && opts.intentFile !== undefined) fail(`abandon ${sub}: --root and --intent-file are mutually exclusive`);
  if (opts.root !== undefined && designSketches.length) fail(`abandon ${sub}: --design-sketch cannot join --root: a run's own sketch is listed by --root`);
  if (opts.root === undefined && opts.intentFile === undefined && !prototypes.length && !designSketches.length) fail(`abandon ${sub} needs --root <run-root>, --intent-file <path>, --prototype <branch>, or --design-sketch <name>`);
  if (opts.base === undefined) fail(`abandon ${sub} needs --base <base-ref>`);
  for (const name of prototypes) if (sameBranch(name, opts.base, [])) fail(`${prefix}--prototype ${name} names the base branch ${opts.base}; abandon never removes base`);
  opts.prototypes = prototypes;
  opts.designSketches = designSketches;
  return opts;
}

const signalled = ({ verb, signal }) => unknown(`${verb} signal ${signal}`);

// Whether the commits of `tip` past base cancel out and base lacks the content of one, such as work that was reverted. Base
// holds such a tip by content, and the work is in its history alone. `{ lost }`, or `{ mark }` where a read gave no answer.
// Two limits. A branch squash-merged into base that then merged base back also has no net change. A commit a later one
// superseded therefore reads as lost, although base holds the result. A reverted commit in a branch that also carries
// changes base holds reads as not lost, because a superseded commit of a squash-merged branch looks the same. Where no slice
// branch holds that commit any more, no line of the inventory tells of it.
function cancelledWork(cwd, base, tip) {
  const notRead = (result) => ({ mark: unknown(`commits past base not read: ${whyNot(result)}`) });
  const fork = localCall(['merge-base', '--end-of-options', base, tip], cwd);
  if (fork.status !== 0) return notRead(fork);
  const net = localCall(['diff-tree', '--quiet', fork.stdout.trim(), tip], cwd);
  if (net.status === 1) return { lost: false };
  if (net.status !== 0) return notRead(net);
  const own = localCall(['rev-list', '--no-merges', '--reverse', '--end-of-options', `${base}..${tip}`], cwd);
  if (own.status !== 0) return notRead(own);
  for (const commit of own.stdout.split('\n').filter(Boolean)) {
    const judged = judgeContainment(cwd, base, commit, null);
    if (judged.unread) return { mark: signalled(judged.unread) };
    if (judged.verdict !== 'contained') return { lost: true };
  }
  return { lost: false };
}

// The marks of one branch tip: `uncontained <n>` where base lacks commits of it, commits that cancel out included. It is
// `unknown <reason>` where the test could not judge, a local read a signal ended included (its `unread` field, ADR 0290). A
// tip this machine does not hold is also marked `possible-loss`. The test runs against the local base alone, so it fetches
// and writes nothing. A squash-merged branch whose base was not pulled reads uncontained, which keeps its commits.
function containmentMarks(cwd, base, tip) {
  const judged = judgeContainment(cwd, base, tip, null);
  if (judged.unread) return [signalled(judged.unread)];
  if (judged.verdict === 'contained') {
    const { lost, mark } = cancelledWork(cwd, base, tip);
    if (mark) return [mark];
    if (!lost) return [];
  }
  if (judged.verdict === 'could-not-resolve') return [unknown('the tip does not resolve to a commit here'), 'possible-loss'];
  const count = localCall(['rev-list', '--count', '--end-of-options', `${base}..${tip}`], cwd);
  if (count.status !== 0 || !/^\d+$/.test(count.stdout.trim())) return [unknown(`commits past base not counted: ${whyNot(count)}`)];
  return [`uncontained ${count.stdout.trim()}`];
}

// The marks of a slice or integration tip are `held-by <branch>` and its containment marks, with `loss` where base lacks
// commits of it. A holder of `holders` holds the tip where it has it in its history. Where `landed` says so, it also holds
// the tip where it has the patch of each of its commits, none of them a merge, or its content. That covers a pushed tip with
// a commit its slice dropped before it landed. The confirm deletes the holder too. So `held-by` stands alone only where the
// holder's own containment marks tell of the loss, or where base holds the tip's content. A holder base holds by content can
// have reverted the tip's work. A read of a holder a signal ended says neither held nor lost.
// `marksOf` gives the containment marks of a tip, the same ones the holder's own line prints.
function heldMarks(cwd, tip, holders, landed, marksOf) {
  const hasWork = (holder) => {
    // A rebased slice keeps its patches, also where a later commit removed what one added. `+` marks a patch the holder lacks.
    // `git cherry` names no merge commit, which can hold work of its own, so a tip with one takes the content test.
    const cherry = localRead(['cherry', '--end-of-options', holder, tip], cwd);
    refuseKilled('cherry', cherry);
    if (cherry.status === 0 && !/^\+/m.test(cherry.stdout)) {
      const merges = localRead(['rev-list', '--merges', '--max-count=1', '--end-of-options', `${holder}..${tip}`], cwd);
      refuseKilled('rev-list', merges);
      if (merges.status === 0 && merges.stdout.trim() === '') return true;
    }
    const judged = judgeContainment(cwd, holder, tip, null);
    if (judged.unread) refuseKilled(judged.unread.verb, { status: null, signal: judged.unread.signal });
    return judged.verdict === 'contained';
  };
  const held = [];
  try {
    const holder = holders.find((h) => ancestor(cwd, tip, h.tip) === true || (landed(h.tip) && hasWork(h.tip)));
    if (holder) {
      held.push(`held-by ${holder.branch}`);
      if (marksOf(holder.tip).length) return held;
    }
  } catch (e) {
    if (!e.noVerdict) throw e;
    return [signalled(e.noVerdict)];
  }
  const marks = [...held, ...marksOf(tip)];
  return marks.some((m) => m.startsWith('uncontained')) ? [...marks, 'loss'] : marks;
}

// A directory's files, recursively, as one hash over relative paths and contents, and their count.
function walkFiles(dir) {
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk(dir);
  files.sort();
  const h = crypto.createHash('sha256');
  for (const f of files) h.update(`${path.relative(dir, f)}\0`).update(fs.readFileSync(f)).update('\0');
  // The Merge stamp is no page (INV-0219): the hash covers it, the count does not.
  const stamp = path.join(dir, STAMP_NAME);
  return { count: files.filter((f) => f !== stamp).length, hash: h.digest('hex').slice(0, 16) };
}

// One hash over a worktree's `status --porcelain -z` text and the content of every changed path that is not a deletion, in
// porcelain order, so a further edit to a file already listed as changed moves it. A symlink hashes its target text. A
// directory entry (a nested repository or a submodule) hashes its own HEAD and its own status hash, recursively, and throws
// where either read fails, so the caller marks the tree unknown.
function statusHash(porcelain, dir) {
  const h = crypto.createHash('sha256').update(porcelain).update('\0');
  const entries = porcelain.split('\0');
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.length < 4) continue;
    const xy = e.slice(0, 2);
    const file = path.join(dir, e.slice(3));
    if (/[RC]/.test(xy)) i++;
    if (xy.includes('D')) continue;
    const stat = fs.lstatSync(file);
    h.update(`${e.slice(3)}\0`);
    if (stat.isSymbolicLink()) h.update(fs.readlinkSync(file));
    else if (stat.isFile()) h.update(fs.readFileSync(file));
    else if (stat.isDirectory()) h.update(nestedHash(file));
    h.update('\0');
  }
  return h.digest('hex').slice(0, 16);
}

// The state of a nested repository: its HEAD (`unborn` where git reports none, exit 1) and the hash of its own status. A HEAD
// or status read that ended by signal, error, or any other exit throws.
function nestedHash(dir) {
  const head = localCall(['rev-parse', '--verify', '--quiet', 'HEAD'], dir);
  if (head.status !== 0 && (head.signal != null || head.error || head.status !== 1)) throw new Error(`nested repository HEAD not read: ${whyNot(head)}`);
  const status = localCall(['status', '--porcelain', '-z', '--untracked-files=all'], dir);
  if (status.status !== 0) throw new Error(`nested repository status not read: ${whyNot(status)}`);
  return `${head.status === 0 ? head.stdout.trim() : 'unborn'}\0${statusHash(status.stdout, dir)}`;
}

// The item of one registered worktree that exists: its HEAD, and `dirty` with a `status=` hash where it holds changes.
function worktreeItem(kind, dir) {
  const head = localCall(['rev-parse', 'HEAD'], dir);
  const status = localCall(['status', '--porcelain', '-z', '--untracked-files=all'], dir);
  const marks = [];
  if (status.status !== 0) marks.push(unknown(`status not read: ${whyNot(status)}`));
  else if (status.stdout) {
    try {
      marks.push('dirty', `status=${statusHash(status.stdout, dir)}`);
    } catch (e) {
      marks.push('dirty', unknown(`changed files not read (${e.code || e.message})`));
    }
  }
  return makeItem(kind, dir, head.status === 0 ? head.stdout.trim() : null, head.status === 0 ? marks : [unknown(`HEAD not read: ${whyNot(head)}`), ...marks]);
}

function stagedItem(kind, dir, unit = 'pages') {
  if (!fs.existsSync(dir)) return null;
  try {
    const { count, hash } = walkFiles(dir);
    return makeItem(kind, dir, hash, [`${unit}=${count}`, ...(count > 0 ? ['loss'] : [])]);
  } catch (e) {
    return makeItem(kind, dir, null, [unknown(`cannot read the ${unit} (${e.code || e.message})`)]);
  }
}

function fileItem(file, kind = 'file') {
  let stat;
  try {
    stat = fs.lstatSync(file);
  } catch (e) {
    return e.code === 'ENOENT' ? null : makeItem(kind, file, null, [unknown(`cannot read (${e.code})`)]);
  }
  try {
    return makeItem(kind, file, stat.isFile() ? sha(fs.readFileSync(file)).slice(0, 16) : null, stat.isFile() ? [] : [unknown('not a regular file')]);
  } catch (e) {
    return makeItem(kind, file, null, [unknown(`cannot read (${e.code || e.message})`)]);
  }
}

// The local read of one ref's commit: `{ tip }`, `{}` where the ref is absent (exit 1), or `{ why }` where the call ended by
// signal, error, or any other exit.
function readTip(cwd, ref) {
  const r = localCall(['rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`], cwd);
  if (r.status === 0) return { tip: r.stdout.trim() };
  if (r.signal != null || r.error || r.status !== 1) return { why: `tip not read: ${whyNot(r)}` };
  return {};
}

// The local refs a run's branch or tracking ref names, as `{ refs }`, a list of `{ ref, tip }`, or `{ why }` where the read
// gave no answer. A `ref` ending in `/` is a prefix, and every ref below it is listed.
function readRefs(cwd, ref) {
  if (!ref.endsWith('/')) {
    const { tip, why } = readTip(cwd, ref);
    return why ? { why } : { refs: tip ? [{ ref, tip }] : [] };
  }
  const r = localCall(['for-each-ref', '--format=%(refname)%09%(objectname)', ref], cwd);
  if (r.status !== 0) return { why: `branches not listed: ${whyNot(r)}` };
  return { refs: r.stdout.split('\n').filter(Boolean).sort().map((l) => l.split('\t')).map(([name, tip]) => ({ ref: name, tip })) };
}

// The remote's branches of the run, from one `ls-remote`, so one answer covers them all: `{ refs }` or `{ why }`.
function readRemoteRefs(cwd, remote, scope, names) {
  const wanted = names.map((n) => `refs/heads/${n}`);
  const r = gitCall([...listRemoteSlices(remote, scope), ...wanted], cwd, true);
  if (r.signal != null) return { why: `ls-remote was ${boundEnded(cwd, r.signal)}` };
  if (r.status !== 0) return { why: `ls-remote failed: ${lastLine(r, remote)}` };
  const others = r.stdout.split('\n').map((l) => l.split('\t')).filter(([, ref]) => wanted.includes(ref)).map(([tip, ref]) => ({ ref, tip }));
  return { refs: [...slicesListed(r.stdout, scope).map(({ name, tip }) => ({ ref: `refs/heads/${name}`, tip })), ...others] };
}

// The items of the run's slice branches, its integration branch, and its scope branch, each as a local branch, a tracking
// ref, and a remote branch. A place that was not read is one item at tip `-`, marked `unknown`. `outside` holds the branches
// checked out outside the run root. `named` says whether the remote keeps tracking refs. `remoteUnread` is why that was not
// read, which leaves each tracking ref at tip `-`. An item carries the name of its `branch`, which ends in `/` where the
// item stands for every slice branch. `merged` maps each landed slice to its recorded range (`slice-merge.js`).
function branchItems({ mwt, root, scope, branch, remote, baseMarks, named, remoteUnread, outside, merged }) {
  const integration = `integration/${scope}`;
  const onRemote = remote ? readRemoteRefs(mwt, remote, scope, [integration, branch]) : { refs: [] };
  const heads = 'refs/heads/';
  const tracked = `refs/remotes/${remote}/`;
  const readTracking = (ref) => {
    if (!named && !remoteUnread) return { refs: [] };
    const read = readRefs(mwt, ref);
    if (!remoteUnread || read.why) return read;
    return { why: `remote not read: ${remoteUnread}`, refs: read.refs.map((r) => ({ ref: r.ref })) };
  };
  // Every place of a branch, or of the branches below a name that ends in `/`: one row per ref, or one row without a tip.
  const readPlaces = (name) => {
    const ofName = (r) => (name.endsWith('/') ? r.ref.startsWith(heads + name) : r.ref === heads + name);
    return [
      ['branch', heads, readRefs(mwt, heads + name)],
      ['tracking', tracked, readTracking(tracked + name)],
      ['remote', heads, onRemote.why ? onRemote : { refs: onRemote.refs.filter(ofName) }],
    ].flatMap(([place, prefix, read]) => (read.refs || [{ ref: prefix + name }])
      .map(({ ref, tip }) => ({ place, ref, tip, why: read.why, branch: ref.slice(prefix.length) })));
  };
  const slices = readPlaces(`slice/${scope}/`);
  const integrations = readPlaces(integration);
  const scopes = readPlaces(branch);
  const held = (r) => r.tip;
  const toItems = (group, rows, marksOf) => rows.map(({ place, ref, tip, why, branch: short }) => {
    const kept = place === 'branch' && outside.has(short) ? ['kept-checked-out'] : [];
    const marks = tip ? [...kept, ...marksOf(tip, short)] : [unknown(why)];
    // An unread remote may be a URL: its tracking item is never deleted, so its ref names it through `shownRemote`.
    const subject = place === 'remote' ? `${shownRemote(remote)} ${ref}` : place === 'tracking' && !named ? `refs/remotes/${shownRemote(remote)}/${short}` : ref;
    return makeItem(`${group}-${place}`, subject, tip, marks, { branch: short });
  });
  const landed = (holder, tip, name) => sliceMerged(mwt, root, holder, name, tip, merged.get(name.slice(`slice/${scope}/`.length)));
  // Each tip is judged against base once, so a `held-by` line and its holder's own line rest on the same reads.
  const judged = new Map();
  const contained = (tip) => {
    if (!judged.has(tip)) judged.set(tip, baseMarks(tip));
    return judged.get(tip);
  };
  return [
    ...toItems('slice', slices, (tip, name) => heldMarks(mwt, tip, [...scopes, ...integrations].filter(held), (holder) => landed(holder, tip, name), contained)),
    ...toItems('integration', integrations, (tip) => heldMarks(mwt, tip, scopes.filter(held), () => false, contained)),
    ...toItems('scope', scopes, contained),
  ];
}

// The one `intent-file` item of `--intent-file`: the path must resolve, after symlinks, to `<main>/.superdev/brainstorm/<slug>.md`.
// A file already gone lists nothing.
function intentItem(cwd, mwt, arg) {
  const dir = realish(path.join(mwt, '.superdev', 'brainstorm'));
  const p = realish(path.resolve(cwd, drivePath(arg)));
  const name = path.basename(p);
  if (path.dirname(p) !== dir || !name.endsWith('.md') || !SLUG_RE.test(name.slice(0, -3))) fail(`abandon: ${arg} is no intent file: it must resolve to ${dir}${path.sep}<slug>.md`);
  return fileItem(p, 'intent-file');
}

// The items of the named prototype branches, each a `prototype-worktree` item (where git registers its detour worktree) then a
// `prototype-branch` item (where the branch exists).
function prototypeItems(mwt, base, namesBase, baseMarks, names) {
  const items = [];
  const listed = names.length ? listWorktrees(mwt) : null;
  const protos = realish(path.join(mwt, '.superdev', 'prototypes'));
  for (const name of names) {
    if (namesBase(name)) fail(`abandon: --prototype ${name} names the base branch ${base}; abandon never removes base`);
    const treePath = path.join(protos, name.slice(PROTOTYPE_PREFIX.length));
    if (listed.failure) items.push(makeItem('prototype-worktree', treePath, null, [unknown(listed.failure)]));
    else {
      const t = listed.trees.find((x) => realish(drivePath(x.path)) === treePath);
      if (t && !fs.existsSync(treePath)) items.push(makeItem('prototype-worktree', treePath, null, ['stale']));
      else if (t) items.push(worktreeItem('prototype-worktree', treePath));
    }
    const ref = `refs/heads/${name}`;
    const read = readTip(mwt, ref);
    if (read.tip) items.push(makeItem('prototype-branch', ref, read.tip, baseMarks(read.tip)));
    else if (read.why) items.push(makeItem('prototype-branch', ref, null, [unknown(read.why)]));
  }
  return items;
}

// The `design-sketch` item (file) and `design-source` item (directory) of one sketch name, each listed where it exists and each
// subject and kind only: no hash, no mark.
function designItems(sd, name) {
  const items = [];
  for (const [kind, p] of [['design-sketch', path.join(sd, 'design', `${name}.html`)], ['design-source', path.join(sd, 'design', 'src', name)]]) {
    try {
      fs.lstatSync(p);
    } catch (e) {
      if (e.code === 'ENOENT' || e.code === 'ENOTDIR') continue; // absent, or a regular file stands where a directory should
      throw e;
    }
    items.push(makeItem(kind, p, null));
  }
  return items;
}

// What the configured remotes decide, as `{ namesBase, baseMarks, named }`. `namesBase` says whether a branch name is base,
// which may be spelled with the prefix of any remote, `remote` included where it is not configured. `baseMarks` gives the
// containment marks of a tip against base. `named` is true where `remote` is configured. A `git remote` read with no verdict
// (ADR 0290) adds `remoteUnread`, why it was not read. `namesBase` then also takes a base that ends in `/<name>`, because the
// part before it may be a remote. For the same reason `baseMarks` then judges nothing for some bases. Such a base has a slash
// and opens with neither `refs/`, `heads/`, `remotes/`, nor the prefix of `remote`. `baseMarks` then marks each tip
// `unknown`, and also `possible-loss` where this machine does not hold the tip.
function readRemotes(cwd, base, remote) {
  const own = remote ? [remote] : [];
  const against = (remotes) => {
    const full = baseRef(base, remotes);
    return (tip) => containmentMarks(cwd, full, tip);
  };
  try {
    const configured = configuredRemotes(cwd, 'abandon');
    const remotes = [...own, ...configured];
    return { namesBase: (name) => sameBranch(name, base, remotes), baseMarks: against(remotes), named: configured.includes(remote), remoteUnread: null };
  } catch (e) {
    if (!e.noVerdict) throw e;
    const namesBase = (name) => sameBranch(name, base, own) || base.toLowerCase().endsWith(`/${name.toLowerCase()}`);
    const ambiguous = base.includes('/') && !/^(refs|heads|remotes)\//.test(base) && !own.some((r) => base.startsWith(`${r}/`));
    const unjudged = (tip) => [unknown(`remote not read: ${e.message}`), ...(readTip(cwd, tip).tip ? [] : ['possible-loss'])];
    const baseMarks = ambiguous ? unjudged : against(own);
    return { namesBase, baseMarks, named: false, remoteUnread: e.message };
  }
}

// The inventory of a target with no run root: an intent file, prototype branches, design sketches, or a mix.
function detourInventory(cwd, { base, remote: given, intentFile, prototypes, designSketches }) {
  const mwt = mainWorkTree(cwd);
  if (mwt === null) fail(`abandon: not inside a git repository (cwd: ${cwd})`);
  const remote = resolveRemote(cwd, given, 'abandon');
  const { namesBase, baseMarks } = readRemotes(mwt, base, remote);
  const items = [];
  if (intentFile !== undefined) {
    const it = intentItem(cwd, mwt, intentFile);
    if (it) items.push(it);
  }
  for (const name of designSketches) items.push(...designItems(path.join(mwt, '.superdev'), name));
  items.push(...prototypeItems(mwt, base, namesBase, baseMarks, prototypes));
  const lines = items.map((i) => i.line);
  return { items, lines, token: sha(`${lines.join('\n')}\n`), root: null, remote, namesBase, mainTree: mwt };
}

// Refuses a run that cannot be abandoned and returns what the inventory reads from: the run root, its scope, ledger values,
// and the repository's main working tree.
function checkRun(cwd, rootArg, base, given, session) {
  const mwt = mainWorkTree(cwd);
  if (mwt === null) fail(`abandon: not inside a git repository (cwd: ${cwd})`);
  const scopes = realish(path.join(mwt, '.superdev', 'scopes'));
  const root = realish(path.resolve(cwd, drivePath(rootArg)));
  if (path.dirname(root) !== scopes) fail(`abandon: ${rootArg} is no run root: it must be ${scopes}${path.sep}<scope>`);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail(`abandon: ${root} is not a directory`);
  const ledgerFile = path.join(root, 'ledger.md');
  const text = readPresent(ledgerFile, 'utf8');
  if (text === null) fail(`abandon: no ledger at ${ledgerFile}`);
  const stage = readLedgerHeader(text, 'Stage');
  if (!stage || !STAGES.includes(stage)) fail(`abandon: the ledger at ${ledgerFile} names ${stage ? `stage ${stage}` : 'no stage'}, which is no stage of a run`);
  if (stage === 'shipped' || stage === 'closed') fail(`abandon: the run at ${root} is at stage ${stage}; run /superdev:wrap-up for a ${stage} run`);
  const scope = path.basename(root);
  const branch = readLedgerHeader(text, 'Branch');
  if (!branch) fail(`abandon: the ledger at ${ledgerFile} carries no **Branch:** line`);
  const remote = resolveRemote(cwd, given, 'abandon');
  const read = readRemotes(mwt, base, remote);
  if (read.namesBase(branch)) fail(`abandon: the **Branch:** line names the base branch ${base}; abandon never removes base`);
  const type = branch.split('/')[0];
  if (branch !== `${type}/${scope}` || !CHANGE_TYPES.includes(type)) fail(`abandon: the **Branch:** line ${branch} is not <type>/${scope}`);
  const lock = readLock(path.join(root, 'run.lock'), 'abandon');
  const verdict = lock && lockJudge()(lock);
  // A lock held by the caller's own session is no other session's run (ADR 0322): the session that runs `abandon` may remove it.
  const own = Boolean(lock && lock.session && session !== undefined && lock.session === String(session).toLowerCase());
  if (lock && verdict.live && !own) {
    const lockFile = path.join(root, 'run.lock');
    const text = lock.text.replace(/\s+/g, ' ');
    if (verdict.bySession) fail(`abandon: the run lock ${lockFile} is held by the live session ${lock.session} (${text}). Abandon offers no override while that session lives`);
    const staleAt = new Date(Date.now() - lock.age + STALENESS_MS).toISOString();
    fail(`abandon: the run lock ${lockFile} is under an hour old (${text}); it goes stale at ${staleAt}. Abandon cannot tell a stopped session from a live one and offers no override`);
  }
  return { mwt, root, scope, stage, branch, remote, lock, ...read };
}

// The inventory of a run: `{ items, lines, token, root, scope, branch, remote, namesBase, mainTree, stage }`. A refusal throws
// as `fail` does. `base` is the run's base ref and `given` the `--remote` value, or undefined.
function computeInventory(cwd, { root: rootArg, base, remote: given, intentFile, prototypes = [], designSketches = [], session }) {
  if (rootArg === undefined) return detourInventory(cwd, { base, remote: given, intentFile, prototypes, designSketches });
  const run = checkRun(cwd, rootArg, base, given, session);
  // `remoteUnread` leaves the tracking ref unread: it is listed at tip `-`, marked unknown.
  const { mwt, root, scope, stage, branch, remote, lock, namesBase, baseMarks, named } = run;
  const remoteUnread = remote ? run.remoteUnread : null;
  const items = [];

  // Worktrees: every one git registers under the run root, the scopetree last; the others elsewhere only hold branches.
  const listed = listWorktrees(mwt);
  const inside = [];
  const outside = new Map();
  if (listed.failure) {
    items.push(makeItem('worktree', root, null, [unknown(listed.failure)]));
  } else {
    for (const t of listed.trees) {
      const p = realish(drivePath(t.path));
      if (p.startsWith(root + path.sep)) inside.push({ ...t, path: p });
      else if (t.branch) outside.set(t.branch, p);
    }
  }
  const scopetree = path.join(root, 'scopetree');
  inside.sort((a, b) => (a.path === scopetree) - (b.path === scopetree) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  for (const t of inside) {
    if (!fs.existsSync(t.path)) {
      items.push(makeItem('worktree', t.path, null, ['stale']));
      continue;
    }
    items.push(worktreeItem('worktree', t.path));
    const staged = stagedItem('kb-staged', path.join(t.path, '.superdev', 'kb-pending'));
    if (staged) items.push(staged);
  }
  // A tree directory of the run that git no longer registers, such as one whose registration was pruned with its files
  // left: the run root's removal takes it, so its files are listed as loss.
  const unregistered = [];
  if (!listed.failure) {
    const registered = new Set(inside.map((t) => t.path));
    const isDir = (p) => fs.existsSync(p) && fs.lstatSync(p).isDirectory();
    const slicetrees = path.join(root, 'slicetrees');
    const ids = isDir(slicetrees) ? fs.readdirSync(slicetrees).sort() : [];
    for (const dir of [...ids.map((id) => path.join(slicetrees, id)), scopetree]) {
      if (!registered.has(dir) && isDir(dir)) unregistered.push(stagedItem('unregistered-tree', dir, 'files'));
    }
  }

  // Branches. A branch of this run checked out outside the run root's worktrees stays where it is checked out.
  items.push(...branchItems({ mwt, root, scope, branch, remote, baseMarks, named, remoteUnread, outside, merged: mergedSlices(readLines(root)) }));

  // Drafts, captures, staged pages, the design sketch and its source directory, the lock, the unregistered trees, and the run root last.
  const sd = path.join(mwt, '.superdev');
  for (const f of [`dod-draft-${scope}.md`, `slice-draft-${scope}.md`, `captures-${scope}.patch`]) {
    const it = fileItem(path.join(sd, f));
    if (it) items.push(it);
  }
  const pending = stagedItem('kb-pending', path.join(sd, 'kb-pending', scope));
  if (pending) items.push(pending);
  items.push(...designItems(sd, scope));
  if (lock) items.push(makeItem('lock', path.join(root, 'run.lock'), sha(lock.text).slice(0, 16), ['stale']));
  items.push(...prototypeItems(mwt, base, namesBase, baseMarks, prototypes));
  items.push(...unregistered);
  items.push(makeItem('run-root', root, null, [`stage=${stage}`]));

  const lines = items.map((i) => i.line);
  const token = sha(`${lines.join('\n')}\n`);
  return { items, lines, token, root, scope, branch, remote, namesBase, mainTree: mwt, stage };
}

function verbAbandon(cwd, args) {
  const [sub, ...rest] = args;
  if (sub === 'inventory') {
    const inv = computeInventory(cwd, parseArgs(sub, rest));
    console.log([...inv.lines, `token ${inv.token}`].join('\n'));
    return;
  }
  if (sub === 'apply') {
    require('./abandon-apply.js').verbApply(cwd, parseArgs(sub, rest));
    return;
  }
  fail(`abandon: ${sub ? `unknown subverb "${sub}"` : 'needs a subverb'}; use abandon inventory or abandon apply`);
}

module.exports = { verbAbandon, computeInventory, readTip };
