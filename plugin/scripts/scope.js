#!/usr/bin/env node
'use strict';

// scope.js: the run-state CLI (ADR 0022). Owns every ledger.md write and read in the chain.
// Verbs: open, init, revise (`revise begin`, `revise replace`, `revise plan`, `revise published`, `revise writing`, `revise wrote`, `revise writes`, `revise abort`, `revise check`, `revise apply`), stage, step, slice, check (`check baseline` and `check after`), degraded, unresolved, deferred, related, minors, docs, pr, reviewed, findings, covered, deploy, suite, base, discard, abandon (`abandon inventory` and `abandon apply`), get, state, status,
// publish, adopt, trace, collisions, citations, source-set, push, handover, fetch-run, follow, slice-branches, wip (the read-only `wip` and the committing `wip commit`), prototype (`prototype push` and its deleting `prototype push --delete`), root, staging, adf (`adf from-md` and `adf to-md`), dod-merge, interfaces, body-section, dod-line, dod-tags, dod-sync, dod-check, dod-own, dod (`dod compare`), ci, section, moved-rules, tier (the read-only `tier` and the recording `tier set`), dod-open, contained, red-evidence, review-files, branch (the read-only `branch --root` and the deleting `branch delete`), checkout, lock, route, denial, consent (`consent` and `consent terms` are read-only; `consent pending`, `consent record`, `consent quote`, `consent withdraw`, and `consent review` write trace records), candidates, siblings, config, prerun, conduct, afk, gate, design, merge; `main()` also runs test, prepare, and child. Exit
// nonzero with a stderr reason of one or more lines on any refusal. Every verb that writes to a run first checks the run's
// digest sidecar and reports an outside edit of its ledger, trace, or dod.md once (lib/run-check.js, ADR 0328).
// `root` and `dod-line` write no ledger: `root` resolves a run root's absolute
// path, anchored to the repository's main working tree regardless of which checkout invoked it (ADR
// 0080); `dod-line` edits one Definition-of-Done checklist line of a body handed to it on stdin, markdown or with
// `--adf` an ADF document, on behalf of a store seed's own fetch/write pair, or with `--root` the run's own dod.md
// (references/dod-ticks.md, INV-0014, INV-0277).

const fs = require('fs');
const path = require('path');

// The modules in `../lib/` hold the verbs and their vocabulary: the ledger primitives, the refusal helper, the
// verification readers, the git spawn, the containment test, the main-working-tree resolver, the run
// trace reader and writer, the collision finder, the verbs themselves, and the usage text. This file keeps the
// CLI switch, the verbs `root`, `trace`, and `collisions`, and the exports.
// Only the refusal helper, the printable filter, the ledger primitives, and the trace writer load at startup, because every verb's path may
// reach them. Each other module loads when a verb that uses it runs, through its accessor below, so a verb pays the
// load cost of its own modules alone. Each accessor names its module in a literal `require`, which the suite
// selector of `scripts/run-tests.js` reads.
const { exitWith, fail } = require('../lib/refusal.js');
const { printableLines, readBack, visible } = require('../lib/printable.js');
const { SLUG_RE, readLines, getHeader, readLedgerHeader, inProgressSlices } = require('../lib/ledger.js');
const { TRACE_KINDS, appendTrace, readTrace, readRunTrace, jsonLine, traceFlags } = require('../lib/trace-log.js');
const libVerification = () => require('../lib/verification.js');
const libContainment = () => require('../lib/containment.js');
const libMainWorkTree = () => require('../lib/main-work-tree.js');
const libRunCheck = () => require('../lib/run-check.js');
const libCollisions = () => require('../lib/collisions.js');
const libLedgerLifecycle = () => require('../lib/ledger-lifecycle.js');
const libLedgerRecords = () => require('../lib/ledger-records.js');
const libRevision = () => require('../lib/revision.js');
const libReviseApply = () => require('../lib/revise-apply.js');
const libDodLine = () => require('../lib/dod-line.js');
const libBodySection = () => require('../lib/body-section.js');
const libDodTags = () => require('../lib/dod-tags.js');
const libDodSync = () => require('../lib/dod-sync.js');
const libAdfFromMd = () => require('../lib/adf-from-md.js');
const libAdfToMd = () => require('../lib/adf-to-md.js');
const libDodCheck = () => require('../lib/dod-check.js');
const libDodOwn = () => require('../lib/dod-own.js');
const libDodCompare = () => require('../lib/dod-compare.js');
const libConduct = () => require('../lib/conduct-record.js');
const libAfk = () => require('../lib/afk-record.js');
const libGate = () => require('../lib/gate.js');
const libDesignSketch = () => require('../lib/design-sketch.js');
const libSuiteBaseGet = () => require('../lib/suite-base-get.js');
const libRunState = () => require('../lib/run-state.js');
const libStatus = () => require('../lib/status.js');
const libRunSupervision = () => require('../lib/run-supervision.js');
const libTestVerb = () => require('../lib/test-verb.js');
const libPrepare = () => require('../lib/prepare.js');
const libChildRun = () => require('../lib/child-run.js');
const libCitations = () => require('../lib/citations.js');
const libSourceSet = () => require('../lib/source-set.js');
const libPush = () => require('../lib/push.js');
const libHandover = () => require('../lib/handover.js');
const libFetchRun = () => require('../lib/fetch-run.js');
const libFollow = () => require('../lib/follow.js');
const libWip = () => require('../lib/wip.js');
const libSliceBranches = () => require('../lib/slice-branches.js');
const libPrototypeBranch = () => require('../lib/prototype-branch.js');
const libDodMerge = () => require('../lib/dod-merge.js');
const libInterfaces = () => require('../lib/interfaces.js');
const libPlanOpen = () => require('../lib/plan-open.js');
const libDiscard = () => require('../lib/discard.js');
const libAbandon = () => require('../lib/abandon.js');
const libCi = () => require('../lib/ci.js');
const libSection = () => require('../lib/section.js');
const libMovedRules = () => require('../lib/moved-rules.js');
const libTier = () => require('../lib/tier.js');
const libDodOpen = () => require('../lib/dod-open.js');
const libContained = () => require('../lib/contained.js');
const libCandidates = () => require('../lib/candidates.js');
const libSiblings = () => require('../lib/siblings.js');
const libScopeBranch = () => require('../lib/scope-branch.js');
const libBranchDelete = () => require('../lib/branch-delete.js');
const libScopeCheckout = () => require('../lib/scope-checkout.js');
const libDenial = () => require('../lib/denial.js');
const libConsent = () => require('../lib/consent.js');
const libConsentRecord = () => require('../lib/consent-record.js');
const libConsentQuote = () => require('../lib/consent-quote.js');
const libConsentTerms = () => require('../lib/consent-terms.js');
const libConsentWithdraw = () => require('../lib/consent-withdraw.js');
const libConsentReview = () => require('../lib/consent-review.js');
const libMerge = () => require('../lib/merge.js');
const libOptions = () => require('../lib/options.js');
const libRunLock = () => require('../lib/run-lock.js');
const libPreRunLock = () => require('../lib/pre-run-lock.js');
const libRedEvidence = () => require('../lib/red-evidence.js');
const libReviewFiles = () => require('../lib/review-files.js');
const libRoute = () => require('../lib/route.js');
const libConfig = () => require('../lib/config.js');
const libReviewedTip = () => require('../lib/reviewed-tip.js');
const libReviewLog = () => require('../lib/review-log.js');
const libCoveredTip = () => require('../lib/covered-tip.js');
const libDocsFresh = () => require('../lib/docs-fresh.js');
const libDocsRestart = () => require('../lib/docs-restart.js');
const libUsage = () => require('../lib/usage.js');
const libAfterStepCheck = () => require('../lib/after-step-check.js');

// --- root: the verbs over `lib/main-work-tree.js`'s run-root resolver (ADR 0080) -----------------

function verbRoot(cwd, slug) {
  console.log(libMainWorkTree().mainTreePath(cwd, 'root', 'scopes', slug));
}

// --- trace: the read-only verb over `lib/trace-log.js` (ADR 0117, INV-0117) ---------

// Prints the records that pass every filter given, each as its `jsonLine`, in file order: `--slice` and `--kind` (a comma list of
// `TRACE_KINDS`) combine as AND, and `--last` keeps the last n of what they pass. `--root` is already taken.
function verbTrace(root, args) {
  const f = traceFlags('trace', args, ['--slice', '--kind', '--last']).flags;
  let kinds = null;
  if (f['--kind'] !== undefined) {
    kinds = new Set(f['--kind'].split(','));
    const bad = [...kinds].find((k) => !TRACE_KINDS.includes(k));
    if (bad !== undefined) fail(`trace: --kind "${bad}" is no trace kind; the kinds are ${TRACE_KINDS.join(', ')}`);
  }
  let last = null;
  if (f['--last'] !== undefined) {
    if (!/^[1-9]\d*$/.test(f['--last'])) fail(`trace: --last needs a whole number of records above 0, not "${f['--last']}"`);
    last = Number(f['--last']);
  }
  const records = readRunTrace(root);
  const slice = f['--slice'];
  let kept = records.filter((r) => (slice === undefined || r.slice === slice) && (kinds === null || kinds.has(r.kind)));
  if (last !== null) kept = kept.slice(-last);
  if (!records.length) console.log('no trace: this run has recorded no events');
  else if (!kept.length) console.log('no match: the filter matched no record of this run\'s trace');
  else console.log(kept.map(jsonLine).join('\n'));
}

// --- collisions: the verbs over `lib/collisions.js`'s finder (ADR 0126, INV-0134) ---------------

function verbCollisions(cwd, args) {
  const collisions = libCollisions();
  const flags = { '--base': 'base', '--branch': 'branch', '--range-base': 'rangeBase' };
  const opts = { also: [] };
  for (let i = 0; i < args.length; ) {
    const flag = args[i];
    if (flag !== '--also' && !flags[flag]) { i++; continue; }
    if (!args[i + 1] || args[i + 1].startsWith('--')) throw collisions.collisionRefusal(`collisions: ${flag} needs a value`);
    const value = args.splice(i, 2)[1];
    if (flag !== '--also' && opts[flags[flag]]) throw collisions.collisionRefusal(`collisions: ${flag} given twice`);
    if (flag === '--also') opts.also.push(value);
    else opts[flags[flag]] = value;
  }
  const missing = Object.keys(flags).find((f) => !opts[flags[f]]);
  if (missing) throw collisions.collisionRefusal(`collisions needs ${missing} <ref>`);
  if (args.length) throw collisions.collisionRefusal(`collisions: unrecognized argument "${args[0]}"`);
  const found = collisions.findCollisions(cwd, opts);
  // The renumber reads each path back, so each field prints through `readBack` (INV-0216).
  for (const c of found) console.log([c.kind, c.home, c.number, c.scopePath, c.basePath, 'next', c.next].map(readBack).join(' '));
  if (found.length) process.exitCode = 1;
}

// --- CLI ---------------------------------------------------------------------

function takeRoot(args) {
  const root = libOptions().takeRootOption(args);
  if (root === undefined) fail('missing --root <run-root> (the absolute run-root path)');
  return root;
}

// The run root a verb writes to, or null for a verb that only reads (`get`, `state`, `publish`, `trace`, `status`,
// `base resolve`, `deploy get`, `tier`, `reviewed check`, `findings list`, `covered check`, `docs fresh`, `docs owed`, `revise writes`, `revise check`) or writes no file the digest seals (`discard`, `push`, `handover`, `fetch-run`, `slice-branches`, `wip`). `follow` checks its root itself, right before `--apply` writes. `init` and `open` find their
// root themselves: `init` checks it in `lib/ledger-lifecycle.js`'s `verbInit`, and `open` in `lib/plan-open.js`'s `verbOpen`, once for every path it takes; `test` checks it in its own verb.
// Every other verb of this CLI that writes to a run names its root with `--root`, and is checked here, once.
function writtenRoot(verb, args) {
  const at = args.indexOf('--root');
  if (at < 0) return null;
  const rest = args.filter((_, i) => i !== at && i !== at + 1);
  const writes = ['stage', 'step', 'slice', 'degraded', 'unresolved', 'deferred', 'related', 'minors', 'pr', 'adopt', 'dod-merge', 'dod-line', 'interfaces'].includes(verb)
    || (verb === 'docs' && !['fresh', 'owed'].includes(rest[0]))
    || (['deploy', 'base', 'tier'].includes(verb) && rest[0] === 'set')
    || (verb === 'consent' && ['pending', 'quote', 'withdraw', 'review'].includes(rest[0]))
    || (verb === 'check' && rest[0] === 'after')
    || (verb === 'reviewed' && rest[0] === 'set')
    || (verb === 'findings' && rest[0] !== 'list')
    || (verb === 'covered' && (rest[0] === 'set' || rest[0] === 'advance'))
    || verb === 'suite'
    || (verb === 'revise' && !['writes', 'check'].includes(rest[0]))
    || (verb === 'prototype' && rest[0] === 'push' && !rest.includes('--delete'));
  return writes ? libOptions().takeRootOption(args.slice()) : null;
}

function run(argv, cwd, stdinJson) {
  const args = argv.slice();
  const verb = args.shift();
  // The run's digest is checked before the verb reads or writes a file of the run (ADR 0328).
  const writtenTo = writtenRoot(verb, args);
  if (writtenTo !== null) libRunCheck().checkRun(writtenTo);
  switch (verb) {
    // Writes the ledger and the trace itself, and records the `step set plan` it makes (lib/plan-open.js).
    case 'open':
      libPlanOpen().verbOpen(cwd, args);
      break;
    case 'init':
      if (!args[0]) fail('init needs a <type>/<slug> label');
      libLedgerLifecycle().verbInit(cwd, args[0], args[1], stdinJson);
      break;
    // Starts, records, and ends a plan revision, and writes the ledger, the trace, and the revision's local record (ADR 0356).
    case 'revise': {
      const root = path.resolve(cwd, takeRoot(args));
      if (args[0] === 'check' || args[0] === 'apply') libReviseApply().verbReviseApply(cwd, root, args.shift(), args, stdinJson);
      else libRevision().verbRevise(cwd, root, args, stdinJson);
      break;
    }
    case 'stage': {
      const root = takeRoot(args);
      libLedgerLifecycle().verbStage(root, args[0], args[1]);
      break;
    }
    case 'step': {
      // `--session` may stand with no value, or with one that is no session id: either only leaves the run lock without a holder.
      const si = args.indexOf('--session');
      let session;
      if (si >= 0) {
        const v = args[si + 1];
        const has = v !== undefined && !v.startsWith('--');
        session = has ? v : undefined;
        args.splice(si, has ? 2 : 1);
      }
      const root = takeRoot(args);
      const changed = libLedgerLifecycle().verbStep(root, args[0], args[1]);
      // `block` names the standing step, which the ledger holds. A refused verb threw above, so the record follows the ledger write.
      const name = args[0] === 'block' ? getHeader(readLines(root), 'Step') : args[0] === 'set' ? args[1] : null;
      if (changed) appendTrace(root, { kind: 'step', op: args[0], ...(name ? { name } : {}) });
      // A `set` names its session as the run lock's holder, or strips the holder an earlier step left (INV-0244), outside the run's digest lock.
      if (args[0] === 'set') libLedgerLifecycle().setHolder(root, args[1], session);
      break;
    }
    case 'slice': {
      const root = takeRoot(args);
      const range = libOptions().takeOption(args, '--range');
      if (!args[0] || !args[1]) fail('slice needs <id> <status>');
      libLedgerLifecycle().verbSlice(root, args[0], args[1], range);
      break;
    }
    case 'check': {
      const root = takeRoot(args);
      const dispatch = libOptions().takeOption(args, '--dispatch');
      const session = libOptions().takeOption(args, '--session');
      const sub = args[0];
      if (sub !== 'baseline' && sub !== 'after') fail(`unknown check subcommand "${sub}" — use baseline|after`);
      if (dispatch === undefined) fail(`check ${sub} needs --dispatch <id>`);
      if (session === undefined) fail(`check ${sub} needs --session <main session id>`);
      if (args.length > 1) fail(`check ${sub}: unrecognized argument "${args[1]}"`);
      const check = libAfterStepCheck();
      if (sub === 'baseline') check.verbBaseline(root, dispatch, session);
      else check.verbAfter(root, dispatch, session);
      break;
    }
    case 'degraded': {
      const root = takeRoot(args);
      const sub = args[0];
      const records = libLedgerRecords();
      records.verbDegraded(root, sub, records.resolveBulletText(sub, args.slice(1), stdinJson));
      break;
    }
    case 'unresolved': {
      const root = takeRoot(args);
      const sub = args[0];
      const records = libLedgerRecords();
      records.verbUnresolved(root, sub, records.resolveBulletText(sub, args.slice(1), stdinJson));
      break;
    }
    case 'deferred': {
      const root = takeRoot(args);
      const sub = args[0];
      const records = libLedgerRecords();
      records.verbDeferred(root, sub, records.resolveBulletText(sub, args.slice(1), stdinJson));
      break;
    }
    case 'related': {
      const root = takeRoot(args);
      const sub = args[0];
      const records = libLedgerRecords();
      records.verbRelated(root, sub, records.resolveBulletText(sub, args.slice(1), stdinJson));
      break;
    }
    case 'minors': {
      const root = takeRoot(args);
      libLedgerRecords().verbMinors(root, args[0], args[1], args.length);
      break;
    }
    case 'docs': {
      const root = takeRoot(args);
      // Reads the record, git, and the judged-current list and writes nothing: no digest seal (INV-0050).
      if (args[0] === 'fresh') {
        const take = (flag) => libOptions().takeOption(args, flag);
        const branch = take('--branch');
        const base = take('--base');
        if (!branch) fail('docs fresh needs --branch <branch>');
        if (!base) fail('docs fresh needs --base <base-ref>');
        if (args.length > 1) fail(`docs fresh: unrecognized argument "${args[1]}"`);
        libDocsFresh().verbDocsFresh(cwd, root, branch, base);
        break;
      }
      // Claims the run's one doc-pass review restart; the verb appends its own `docs-restart` record (INV-0229).
      if (args[0] === 'restart') {
        if (args.length > 1) fail(`docs restart: unrecognized argument "${args[1]}"`);
        libDocsRestart().verbDocsRestart(root);
        break;
      }
      // The owed doc pass (ADR 0370, INV-0050): `owe` takes its reason from stdin, and `owed` writes nothing.
      if (['owe', 'owed', 'settle'].includes(args[0])) {
        if (args.length > 1) fail(`docs ${args[0]}: unrecognized argument "${args[1]}"`);
        const records = libLedgerRecords();
        if (args[0] === 'owe') records.verbDocsOwe(root, stdinJson);
        else if (args[0] === 'owed') records.verbDocsOwed(root);
        else records.verbDocsSettle(root);
        break;
      }
      libLedgerRecords().verbDocs(root, args[0], args[1]);
      break;
    }
    case 'pr': {
      const root = takeRoot(args);
      libLedgerRecords().verbPr(root, args[0], args[1]);
      break;
    }
    case 'reviewed': {
      const root = takeRoot(args);
      const sub = args[0];
      if (sub !== 'set' && sub !== 'check') fail(`unknown reviewed subcommand "${sub}" — use set|check`);
      const take = (flag) => libOptions().takeOption(args, flag);
      const branch = take('--branch');
      // Reads the ledger, dod.md, and git and writes nothing: no digest seal (INV-0201).
      if (sub === 'check') {
        const base = take('--base');
        if (!branch) fail('reviewed check needs --branch <branch>');
        if (!base) fail('reviewed check needs --base <base-ref>');
        if (args.length > 1) fail(`reviewed check: unrecognized argument "${args[1]}"`);
        libReviewedTip().verbReviewedCheck(cwd, root, branch, base);
        break;
      }
      const tip = take('--tip');
      if (!branch) fail('reviewed set needs --branch <branch>');
      if (args.length > 1) fail(`reviewed set: unrecognized argument "${args[1]}"`);
      libReviewedTip().verbReviewedSet(cwd, root, branch, tip);
      break;
    }
    // The review log: `findings list` reads it, and every other subcommand writes it (ADR 0359, INV-0201).
    case 'findings':
      libReviewLog().verbFindings(takeRoot(args), args, cwd, stdinJson);
      break;
    case 'covered': {
      const root = takeRoot(args);
      const sub = args[0];
      if (sub !== 'set' && sub !== 'advance' && sub !== 'check') fail(`unknown covered subcommand "${sub}" — use set|advance|check`);
      const take = (flag) => libOptions().takeOption(args, flag);
      const branch = take('--branch');
      // Reads the ledger and git and writes nothing: no digest seal (INV-0215).
      if (sub === 'check') {
        const sha = take('--sha');
        const base = take('--base');
        if ((branch === undefined) === (sha === undefined)) fail('covered check needs one of --branch <branch> or --sha <commit>');
        if (!base) fail('covered check needs --base <base-ref>');
        if (args.length > 1) fail(`covered check: unrecognized argument "${args[1]}"`);
        libCoveredTip().verbCoveredCheck(cwd, root, branch !== undefined ? { branch } : { sha }, base);
        break;
      }
      if (sub === 'advance') {
        const start = take('--start');
        const base = take('--base');
        if (!start) fail('covered advance needs --start <sha>');
        if (!branch) fail('covered advance needs --branch <branch>');
        if (!base) fail('covered advance needs --base <base-ref>');
        if (args.length > 1) fail(`covered advance: unrecognized argument "${args[1]}"`);
        libCoveredTip().verbCoveredAdvance(cwd, root, start, branch, base);
        break;
      }
      const tip = take('--tip');
      if (!branch) fail('covered set needs --branch <branch>');
      if (args.length > 1) fail(`covered set: unrecognized argument "${args[1]}"`);
      libCoveredTip().verbCoveredSet(cwd, root, branch, tip);
      break;
    }
    case 'deploy': {
      const root = takeRoot(args);
      const sub = args[0];
      if (sub === 'get') {
        libLedgerRecords().verbDeployGet(root);
        break;
      }
      if (sub !== 'set') fail(`unknown deploy subcommand "${sub}" — use set|get`);
      const exitCode = libOptions().takeOption(args, '--exit');
      libLedgerRecords().verbDeploySet(root, args[1], args[2], exitCode);
      break;
    }
    case 'suite': {
      const root = takeRoot(args);
      // `--whole` belongs to no suite subcommand (ADR 0313): it is refused as an unknown option before any read.
      if (args.includes('--whole')) fail('suite: unknown option "--whole"');
      if (args[0] === 'reusable') {
        const branch = libOptions().takeOption(args, '--branch');
        if (!branch) fail('suite reusable needs --branch <branch>');
        const base = libOptions().takeOption(args, '--base');
        // Everything but the leading `reusable` must already be stripped: an unrecognized flag left over here is refused.
        if (args.length > 1) fail(`suite reusable: unrecognized argument "${args[1]}"`);
        libSuiteBaseGet().verbSuiteReusable(cwd, root, branch, base);
        break;
      }
      if (args[0] === 'failed') {
        libSuiteBaseGet().verbSuiteFailed(cwd, root, args.slice(1));
        break;
      }
      if (args[0] === 'rerun') {
        if (args.length > 3) fail(`suite rerun: unrecognized argument "${args[3]}"`);
        libSuiteBaseGet().verbSuiteRerun(cwd, root, args[1], args[2]);
        break;
      }
      if (args[0] === 'waive') {
        const ending = libOptions().takeOption(args, '--ending');
        const failed = libOptions().takeOptions(args, '--failed', 'suite waive: ');
        if (args.length > 3) fail(`suite waive: unrecognized argument "${args[3]}"`);
        libSuiteBaseGet().verbSuiteWaive(root, cwd, args[1], args[2], { ending, failed, words: stdinJson });
        break;
      }
      // `set <result> <sha>` is the whole shape: an unrecognized fourth token is refused.
      if (args.length > 3) fail(`suite ${args[0]}: unrecognized argument "${args[3]}"`);
      libSuiteBaseGet().verbSuite(cwd, root, args[0], args[1], args[2]);
      break;
    }
    case 'base': {
      const root = takeRoot(args);
      const take = (flag) => libOptions().takeOption(args, flag);
      if (args[0] === 'resolve') {
        const branch = take('--branch');
        const base = take('--base');
        if (!branch) fail('base resolve needs --branch <branch>');
        if (!base) fail('base resolve needs --base <base-ref>');
        if (args.length > 1) fail(`base resolve: unrecognized argument "${args[1]}"`);
        libSuiteBaseGet().verbBaseResolve(cwd, root, branch, base);
        break;
      }
      if (args[0] !== 'set') fail(`unknown base subcommand "${args[0]}" — use set|resolve`);
      if (args.length > 2) fail(`base set: unrecognized argument "${args[2]}"`);
      libSuiteBaseGet().verbBaseSet(cwd, root, args[1]);
      break;
    }
    // `abandon inventory` reads git and the run root and prints a run's local items, its remote branches, and a token; `abandon apply` removes them under that
    // token and the run root with them (ADR 0288, INV-0211). Neither is a run-writing verb, so the digest check does not run.
    case 'abandon':
      libAbandon().verbAbandon(cwd, args);
      break;
    case 'discard': {
      const root = takeRoot(args);
      if (args.length) fail(`discard: unrecognized argument "${args[0]}"`);
      libDiscard().verbDiscard(cwd, root);
      break;
    }
    case 'get': {
      const root = takeRoot(args);
      libSuiteBaseGet().verbGet(root, args[0]);
      break;
    }
    // Reads the ledger alone and writes nothing: no git, no trace record, no digest seal.
    case 'state': {
      const root = takeRoot(args);
      const json = args.includes('--json');
      const extra = args.filter((a) => a !== '--json');
      if (extra.length) fail(`state: unrecognized argument "${extra[0]}"`);
      libSuiteBaseGet().verbState(root, json);
      break;
    }
    case 'status':
      libStatus().verbStatus(cwd);
      break;
    case 'publish': {
      const root = takeRoot(args);
      libRunState().verbPublish(root, args, stdinJson);
      break;
    }
    case 'adopt': {
      const root = takeRoot(args);
      libRunState().verbAdopt(root, args, stdinJson);
      break;
    }
    // No --root: published reads three facts of the run state an anchor body on stdin carries, no ledger, no store call (ADR 0368).
    case 'published':
      libRunState().verbPublished(args, stdinJson);
      break;
    case 'trace':
      verbTrace(takeRoot(args), args);
      break;
    // No --root: collisions reads git only and touches no ledger (ADR 0126).
    case 'collisions':
      verbCollisions(cwd, args);
      break;
    // No --root: root resolves the run-root path itself, from cwd (ADR 0080).
    case 'root':
      verbRoot(cwd, args[0]);
      break;
    // No --root: staging resolves a staging directory, not a run root, and touches no ledger (ADR 0119).
    case 'staging':
      libStatus().verbStaging(cwd, args);
      break;
    // No --root: citations reads git only and touches no ledger (ADR 0156).
    case 'citations':
      libCitations().verbCitations(cwd, args);
      break;
    // No --root: source-set reads git only and touches no ledger (ADR 0162).
    case 'source-set':
      libSourceSet().verbSourceSet(cwd, args);
      break;
    // Reads the ledger's branch and writes nothing to it (ADR 0167); `verbPush` takes `--root` itself.
    case 'push':
      libPush().verbPush(cwd, args);
      break;
    // Reads the ledger's stage, branch, and slice rows and writes only the run's records of pushed tips and of a skipped handover (ADR 0354); `verbHandover` takes `--root` itself.
    case 'handover':
      libHandover().verbHandover(cwd, args);
      break;
    // Reads the ledger's branch and slice rows and writes local branches and the run's records of pushed tips and of a pending fetch (ADR 0354); `verbFetchRun` takes `--root` itself.
    case 'fetch-run':
      libFetchRun().verbFetchRun(cwd, args);
      break;
    // Compares the run with the remote and the anchor body on stdin (ADR 0354); `verbFollow` takes `--root` itself.
    case 'follow':
      libFollow().verbFollow(cwd, args, stdinJson);
      break;
    // Reads the run's worktrees, and `wip commit` commits in one of them. Neither writes a file of the run (ADR 0354).
    case 'wip': {
      const root = path.resolve(cwd, takeRoot(args));
      if (args[0] === 'commit') libWip().verbWipCommit(cwd, root, args.slice(1), stdinJson);
      else if (args.length) fail(`wip: unrecognized argument "${args[0]}"`);
      else libWip().verbWip(cwd, root);
      break;
    }
    // Reads the ledger's branch and slice rows. `--delete-merged` deletes merged slice branches, local and remote, and notes each remote delete in the run's record of pushed tips, the one file of the run it writes (ADR 0354, INV-0204).
    case 'slice-branches':
      libSliceBranches().verbSliceBranches(cwd, args);
      break;
    // `prototype push` pushes a run's prototype branches and records each pushed one in the ledger (ADR 0287, INV-0210).
    case 'prototype': {
      if (args[0] !== 'push') fail('prototype: expected "push"\n' + libUsage().usage());
      libPrototypeBranch().verbPrototypePush(cwd, args.slice(1));
      break;
    }
    // Reads the ledger's branch and git, and writes interfaces.md alone (ADR 0353).
    case 'interfaces': {
      const root = path.resolve(cwd, takeRoot(args));
      const base = libOptions().takeOption(args, '--base');
      if (!base) fail('interfaces needs --base <range base>');
      if (args.length) fail(`interfaces: unrecognized argument "${args[0]}"`);
      libInterfaces().verbInterfaces(cwd, root, base);
      break;
    }
    // dod-merge reads the ledger's slice table, where one stands, and writes dod.md alone: no store call (references/dod-ticks.md, ADR 0206).
    case 'dod-merge':
      libDodMerge().verbDodMerge(takeRoot(args), args, stdinJson);
      break;
    // dod-line writes no ledger and makes no store call: it edits one line of the body on stdin, or with --root of the run's dod.md (references/dod-ticks.md).
    case 'dod-line':
      libDodLine().prepareDodLine(args, cwd)(stdinJson);
      break;
    // No --root: body-section edits or compares one section of the issue body on stdin, no ledger, no store call (ADR 0356).
    case 'body-section':
      libBodySection().prepareBodySection(args)(stdinJson);
      break;
    // No --root: dod-tags rewrites and checks criterion tags on stdin, no ledger, no store call (ADR 0209).
    case 'dod-tags':
      libDodTags().verbDodTags(args, stdinJson);
      break;
    // Reads git and stdin and writes nothing: `--root` names the repository to read, never a run to write (ADR 0255).
    case 'ci':
      libCi().verbCi(cwd, args, stdinJson);
      break;
    // Reads one file and writes nothing: the heading line of the section to print arrives on stdin (INV-0196).
    case 'section':
      libSection().verbSection(cwd, args, stdinJson);
      break;
    // Reads a seed and a store document and writes nothing: the moved rules listed, or the document with stubs on stdout (ADR 0339).
    case 'moved-rules':
      libMovedRules().verbMovedRules(cwd, args);
      break;
    // `tier set` records the run's tier in the ledger, and `tier` reads the record and the slice rows and writes nothing (INV-0056).
    case 'tier': {
      const root = takeRoot(args);
      if (args[0] === 'set') libTier().verbTierSet(root, args.slice(1));
      else libTier().verbTier(root, args);
      break;
    }
    // Reads `<run-root>/dod.md` and writes nothing: `--root` names the run to read (INV-0190, INV-0196).
    case 'dod-open':
      libDodOpen().verbDodOpen(args);
      break;
    // No --root: contained reads git and writes no ledger, trace, or digest; the test writes tree objects, and the refetch of a base commit this repository lacks writes the fetched objects and `FETCH_HEAD` (ADR 0065, INV-0195).
    case 'contained':
      libContained().verbContained(cwd, args);
      break;
    // Reads the ledger and git and writes nothing: one scope-branch verdict, `--root` names the run to read (INV-0196).
    // Prints `ledger <b>`, `guess <b>`, `guess-remote <b>`, `ambiguous <b> <b>…`, `none`, or `git-failed <reason>`; every verdict exits 0 and the caller judges it.
    // `branch delete` deletes the local ref, its remote-tracking ref, and the remote branch of a contained scope branch (ADR 0274), and of the run's integration branch with it (ADR 0354).
    // It reads `delete` only as the first argument, so `branch --root delete` reads `delete` as the root path.
    case 'branch': {
      if (args[0] === 'delete') {
        libBranchDelete().verbBranchDelete(cwd, args.slice(1));
        break;
      }
      const root = path.resolve(cwd, takeRoot(args));
      if (args.length) fail(`branch: unrecognized argument "${args[0]}"`);
      if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail(`branch: --root "${root}" is not a directory`);
      const r = libScopeBranch().resolveScopeBranch(cwd, root);
      // A caller reads a branch name back, so it prints through `readBack`; a reason is shown, so it prints through `visible` (INV-0216).
      console.log(r.verdict === 'ambiguous' ? `ambiguous ${r.branches.map(readBack).join(' ')}` : r.verdict === 'git-failed' ? `git-failed ${visible(r.reason)}` : r.branch ? `${r.verdict} ${readBack(r.branch)}` : r.verdict);
      break;
    }
    // Reads the ledger and git and writes nothing: one scope-checkout verdict, `--root` names the run to read (INV-0196).
    // Prints `present <path>`, `absent`, `absent-terminal <stage>`, `held-elsewhere <path>`, `unregistered <reason>`, or a branch verdict; every verdict exits 0.
    // A path holding a line break is never printed: a scopetree there is `unregistered`, a holder there is `held-elsewhere` with no path.
    case 'checkout': {
      const root = path.resolve(cwd, takeRoot(args));
      if (args.length) fail(`checkout: unrecognized argument "${args[0]}"`);
      if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail(`checkout: --root "${root}" is not a directory`);
      const r = libScopeCheckout().scopeCheckout(cwd, root);
      // A caller reads a path or branch list back, so it prints through `readBack`; a reason is shown, so it prints through `visible` (INV-0216).
      const detail = ['unregistered', 'git-failed'].includes(r.verdict) ? visible(r.detail) : readBack(r.detail);
      console.log(r.detail ? `${r.verdict} ${detail}` : r.verdict);
      break;
    }
    // Reads the ledger's stage and the run lock's mtime and content and writes nothing, no trace record included, so the verb never refreshes the lock it measures (INV-0186, INV-0196).
    case 'lock': {
      const root = path.resolve(cwd, takeRoot(args));
      if (args.length) fail(`lock: unrecognized argument "${args[0]}"`);
      if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail(`lock: --root "${root}" is not a directory`);
      libRunLock().verbLock(root);
      break;
    }
    // Reads `dod.md`, the ledger, git, and the anchor's Definition of Done on stdin: a shipped run's route (ADR 0263, INV-0196). It writes no
    // run state. The verb first fetches a merge commit the repository does not hold.
    case 'route': {
      const root = path.resolve(cwd, takeRoot(args));
      if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail(`route: --root "${root}" is not a directory`);
      libRoute().verbRoute(cwd, root, args, stdinJson);
      break;
    }
    // Reads the ledger and writes nothing: one verdict for a denied dispatch the caller already recorded (INV-0196). Prints `inline` or `block <reason>`.
    case 'denial': {
      const root = path.resolve(cwd, takeRoot(args));
      if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail(`denial: --root "${root}" is not a directory`);
      libDenial().verbDenial(root, args);
      break;
    }
    // `consent --root` reads the run trace, its digest, and the afk record and writes nothing: the merge consent kind, `typed`, `yes`, `quoted`, `carried`, `afk`, or `none` (ADR 0268, ADR 0334, INV-0196).
    // `consent pending` writes one `consent` trace record registering a ship question as pending. `consent record` reads the `consent` hook's input on stdin and, only for an answer
    // or typed command the session's transcript shows (looking again for `--wait` seconds, as Claude Code writes the transcript after the hook), writes one `consent` trace record under the run lock; it fails silent and exits 0 (ADR 0334).
    // `consent quote` writes one `consent` trace record for a message the session's transcript shows the operator typed, and refuses otherwise (ADR 0345, INV-0271).
    // `consent terms` compares the deploy and CI terms at the scope branch's tip with those of the standing quoted consent and writes nothing (INV-0196).
    // `consent withdraw` writes one `consent` trace record that ends every consent standing on the run (ADR 0345, INV-0117, INV-0271).
    // `consent review` writes one `consent` trace record that claims the one scope review ship starts per recorded consent (ADR 0370, INV-0289).
    case 'consent': {
      if (args[0] === 'record') {
        args.shift();
        const wait = Number(libOptions().takeOption(args, '--wait', 'consent record: ') || 0);
        if (args.length) fail(`consent record: unrecognized argument "${args[0]}"`);
        libConsentRecord().verbConsentRecord(stdinJson, Number.isFinite(wait) ? wait : 0);
        break;
      }
      const sub = ['pending', 'quote', 'withdraw', 'terms', 'review'].includes(args[0]) ? args.shift() : null;
      const root = path.resolve(cwd, takeRoot(args));
      if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail(`consent: --root "${root}" is not a directory`);
      if (sub === 'pending') libConsentRecord().verbConsentPending(root, args);
      else if (sub === 'quote') libConsentQuote().verbConsentQuote(root, args);
      else if (sub === 'withdraw') libConsentWithdraw().verbConsentWithdraw(cwd, root, args);
      else if (sub === 'review') libConsentReview().verbConsentReview(root, args);
      else if (sub === 'terms') libConsentTerms().verbConsentTerms(cwd, root, args);
      else libConsent().verbConsent(cwd, root, args);
      break;
    }
    // `merge` is the one way a scope's pull request reaches the base branch (ADR 0334, INV-0254): it reads the scope's consent and runs the base branch's pinned-merge script under `sh`, and marks the script's start in the run trace.
    case 'merge': {
      const root = path.resolve(cwd, takeRoot(args));
      if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail(`merge: --root "${root}" is not a directory`, { exitCode: 2 });
      libMerge().verbMerge(cwd, root, args);
      break;
    }
    // Reads the ledger, the run trace, git, and a check-status file and writes nothing (INV-0196); `verbRedEvidence` takes `--root` itself.
    case 'red-evidence':
      libRedEvidence().verbRedEvidence(cwd, args);
      break;
    // Reads git alone and writes nothing (INV-0196); `verbReviewFiles` takes `--root` itself.
    case 'review-files':
      libReviewFiles().verbReviewFiles(cwd, args);
      break;
    // No --root: candidates scans `.superdev/scopes/*/` through the main working tree and reads ledgers only (INV-0024, INV-0196).
    case 'candidates':
      libCandidates().verbCandidates(cwd, args);
      break;
    // No --root: siblings reads the store document's sibling bullet and the operator configuration, and writes nothing (ADR 0310, INV-0234).
    case 'siblings':
      libSiblings().verbSiblings(cwd, args);
      break;
    // No --root: dod-check checks an anchor body on stdin, with an optional slices map and edges file, no ledger, no trace, no store call (ADR 0233, ADR 0311).
    case 'dod-check':
      libDodCheck().verbDodCheck(args, stdinJson);
      break;
    // No --root: config reads a docs/agents/ document, at the working tree's top level or at --at <commit>, and writes no run state
    // (INV-0213, INV-0196). `posture` at a commit the repository does not hold fetches it first.
    case 'config':
      libConfig().verbConfig(cwd, args);
      break;
    // No --root: dod-own trims an anchor's Definition of Done on stdin to one component's lines, no ledger, no store call (ADR 0285).
    case 'dod-own':
      libDodOwn().verbDodOwn(args, stdinJson);
      break;
    // Reads the anchor's Definition of Done on stdin and `<run-root>/dod.md`, and writes nothing: `dod compare` prints one verdict per owned line.
    case 'dod':
      if (args[0] !== 'compare') fail(`dod takes the subcommand compare, not "${args[0] || ''}"`);
      libDodCompare().verbDodCompare(args.slice(1), stdinJson);
      break;
    // adf touches no ledger and makes no store call: it converts the text on stdin and prints the result.
    case 'adf': {
      const sub = args.shift();
      if ((sub !== 'from-md' && sub !== 'to-md') || args.length) fail('adf needs from-md or to-md, and takes no other argument');
      if (sub === 'from-md' && !stdinJson.trim()) fail('adf from-md refused: the input is empty');
      process.stdout.write(sub === 'from-md' ? JSON.stringify(libAdfFromMd().markdownToAdf(stdinJson)) : libAdfToMd().adfToMarkdown(stdinJson));
      break;
    }
    // No --root: prerun writes the pre-run lock under the main working tree's `.superdev/locks/` and lists every lock that names a holder (ADR 0322, INV-0244).
    case 'prerun':
      libPreRunLock().verbPrerun(cwd, args);
      break;
    // No --root: conduct reads and writes the conductor's local record under the main working tree's `.superdev/conduct/` (ADR 0303); `classify`, `auth`, `set … question -`, and `steer … hint` read stdin.
    case 'conduct':
      libConduct().verbConduct(cwd, args, stdinJson);
      break;
    // No --root: afk reads and writes the afk record under the main working tree's `.superdev/afk/` and prints the consent verdict (ADR 0306, INV-0225).
    case 'afk':
      libAfk().verbAfk(cwd, args);
      break;
    // No --root: gate decides on stdin whether a slice body's marked gates are cleared, and finds a cycle among blocker edges (ADR 0305, INV-0222).
    case 'gate':
      libGate().verbGate(args, stdinJson);
      break;
    // No --root: design names a draft design sketch and moves a page and its source to the feature's name, in the main working tree's `.superdev/design/`.
    case 'design':
      libDesignSketch().verbDesign(cwd, args);
      break;
    default:
      fail('unknown verb "' + (verb || '') + '"\n' + libUsage().usage());
  }
}

// True for `unresolved add -`, `deferred add -`, `deferred resolve -`, `related add -`, `related resolve -`, `degraded add -`,
// `degraded add-denial -`, and `degraded reset-denials -` (any `--root <path>` position tolerated), which is what tells
// `main()` to wait on stdin before dispatching — the same sentinel `resolveBulletText` reads once the ledger root is known.
const BULLET_STDIN_VERBS = ['degraded', 'unresolved', 'deferred', 'related'];
function isBulletStdinInvocation(argv) {
  if (!BULLET_STDIN_VERBS.includes(argv[0])) return false;
  const rest = argv.slice(1);
  const ri = rest.indexOf('--root');
  if (ri >= 0) rest.splice(ri, 2);
  return rest.length === 2 && libLedgerRecords().BULLET_STDIN_SUBS.includes(rest[0]) && rest[1] === '-';
}

// `--help` / `-h` asks for usage unless it is the value of a flag that takes one or the text of a bullet
// verb (`unresolved add -h`): those are data, and usage text standing in for them would be written on.
const VALUE_FLAGS = ['--sha', '--root', '--range', '--exit', '--branch', '--tip', '--slice', '--match', '--match-file', '--prefix-file', '--tag-file', '--checkout', '--qualify', '--slices-file', '--edges-file', '--note', '--note-file', '--verdict', '--map-file', '--base', '--ci-head', '--ci-file', '--remote', '--lock', '--kind', '--last', '--stage', '--range-base', '--also', '--merge', '--target', '--repair', '--tag', '--since', '--listed', '--read', '--timeout', '--grace', '--at', '--start', '--component', '--gate', '--path', '--mode', '--version', '--filter', '--anchor', '--state', '--session', '--reason', '--run', '--agent', '--question-file', '--message-file', '--tree', '--yes', '--wait', '--title-file', '--deadline', '--deploy-file', '--ending', '--failed', '--source', '--check', '--file', '--returns', '--commit', '--after-answer', '--heading', '--text-file', '--history-file', '--add-after', '--ref', '--dod-file'];
// How many values a flag of VALUE_FLAGS takes: `--repair` reads two (`open|closed <key>`), every other flag one.
const flagArity = (flag) => (flag === '--repair' ? 2 : 1);
// Whether `flag` takes values in `argv`: `--wait` takes one only for `consent record`, and is a boolean of `ci`.
const takesValues = (argv, flag) => VALUE_FLAGS.includes(flag) && (flag !== '--wait' || argv[0] === 'consent');
function asksForHelp(argv) {
  // After `test --` and `child --` every word belongs to the command.
  if ((argv[0] === 'test' || argv[0] === 'child') && argv.includes('--')) argv = argv.slice(0, argv.indexOf('--'));
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    if (takesValues(argv, argv[i])) i += flagArity(argv[i]);
    else rest.push(argv[i]);
  }
  if (BULLET_STDIN_VERBS.includes(rest[0]) && libLedgerRecords().BULLET_STDIN_SUBS.includes(rest[1]) && rest[2] !== '-') rest.length = 2; // `-` reads stdin: no text on the command line
  return rest.includes('--help') || rest.includes('-h');
}

// The verb and subcommand a help request names: the verb is argv[0], the token `run()` dispatches on, and none when a
// flag stands first; the subcommand is the first later token that is no flag, each flag's values skipped.
function helpTarget(argv) {
  if (!argv[0] || argv[0].startsWith('-')) return [];
  for (let i = 1; i < argv.length; i++) {
    if (takesValues(argv, argv[i])) i += flagArity(argv[i]);
    else if (!argv[i].startsWith('-')) return [argv[0], argv[i]];
  }
  return [argv[0]];
}

// True for `conduct classify`, `conduct auth`, `conduct set <label> question -`, and `conduct steer <label> … hint` (flags may stand
// anywhere, each with its values), the `conduct` calls that read stdin.
const isConductStdinInvocation = (argv) => {
  if (argv[0] !== 'conduct') return false;
  if (argv[1] === 'classify' || argv[1] === 'auth') return true;
  if (argv[1] === 'alive') return !argv.includes('--gone');
  if (argv[1] !== 'set' && argv[1] !== 'steer') return false;
  const positional = [];
  for (let i = 2; i < argv.length; i++) {
    if (takesValues(argv, argv[i])) i += flagArity(argv[i]);
    else positional.push(argv[i]);
  }
  if (argv[1] === 'steer') return positional[1] === 'hint';
  return positional[1] === 'question' && positional[2] === '-';
};

// The verbs `run()` hands the whole stdin text to. `needsStdin` in `main()` names their forms that read no stdin, and every further call that reads it.
const STDIN_VERBS = ['init', 'publish', 'adopt', 'published', 'follow', 'dod-line', 'dod-tags', 'dod-check', 'dod-own', 'dod', 'dod-merge', 'ci', 'section', 'route', 'dod-sync', 'body-section', 'adf'];

function main() {
  const argv = process.argv.slice(2);
  // Checked before any verb reads stdin, so `dod-line --help` and its stdin siblings never wait on input.
  if (asksForHelp(argv)) {
    console.log(libUsage().helpText(...helpTarget(argv)));
    return;
  }
  // `ci --wait` reads its check status through its read script, never stdin, so it runs with stdin left open.
  const ciWait = argv[0] === 'ci' && argv.includes('--wait');
  // `dod-line --root` reads the run's dod.md, never stdin.
  const dodLineRoot = argv[0] === 'dod-line' && argv.includes('--root');
  const needsStdin = (STDIN_VERBS.includes(argv[0]) && !ciWait && !dodLineRoot) || isBulletStdinInvocation(argv) || isConductStdinInvocation(argv) || argv[0] === 'gate' || (argv[0] === 'revise' && !(helpTarget(argv)[1] === 'replace' && argv.includes('--snapshot-less')) && ['replace', 'plan', 'published', 'check', 'apply'].includes(helpTarget(argv)[1])) || (argv[0] === 'wip' && helpTarget(argv)[1] === 'commit') || (argv[0] === 'suite' && helpTarget(argv)[1] === 'waive') || (argv[0] === 'findings' && helpTarget(argv)[1] === 'add') || (argv[0] === 'docs' && helpTarget(argv)[1] === 'owe') || (argv[0] === 'consent' && argv[1] === 'record');
  // A refusal prints its message and exits nonzero; any other error is a bug and propagates. The message may quote store,
  // ledger, host, or caller text, so it prints through `printableLines` (INV-0216).
  const settle = (e) => {
    if (e.isRefusal) {
      exitWith(printableLines(e.message) + '\n', e.exitCode || 1);
    }
    throw e;
  };
  // `dod-line` on stdin, `dod-sync`, and `body-section` check their arguments and read their option files first, so a bad call never waits
  // on input.
  let prepared = null;
  try {
    if (argv[0] === 'dod-line' && !dodLineRoot) prepared = libDodLine().prepareDodLine(argv.slice(1), process.cwd());
    else if (argv[0] === 'dod-sync') prepared = libDodSync().prepareDodSync(argv.slice(1));
    else if (argv[0] === 'body-section') prepared = libBodySection().prepareBodySection(argv.slice(1));
  } catch (e) {
    settle(e);
  }
  const go = (stdinJson) => {
    try {
      if (argv[0] === 'test') libTestVerb().verbTest(process.cwd(), argv.slice(1)).catch(settle);
      else if (argv[0] === 'prepare') libPrepare().verbPrepare(process.cwd(), argv.slice(1)).catch(settle);
      else if (argv[0] === 'child') libChildRun().verbChild(process.cwd(), argv.slice(1));
      else if (ciWait) libCi().verbCiWait(process.cwd(), argv.slice(1)).catch(settle);
      else if (prepared) prepared(stdinJson);
      else run(argv, process.cwd(), stdinJson);
      // Let the process exit naturally on success, so stdout is guaranteed to flush first;
      // a refusal still exits nonzero below.
    } catch (e) {
      settle(e);
    }
  };
  if (needsStdin) {
    let raw = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => (raw += c));
    process.stdin.on('end', () => go(raw));
  } else {
    go('');
  }
}

// The CLI runs only when this file is executed directly. The hooks and sibling scripts require the modules in
// `../lib/` instead (ADR 0151). An unguarded `main()` parses the *caller's* argv: measured, a requiring
// process dies with `unknown verb ""` and exit 1 before its own first statement, because a refusal calls
// process.exit. Had the caller's argv happened to start with `init`, the same path waits on stdin
// instead and hangs. Either way the require, not the CLI, is what fails.
// A name re-exported from a lazily loaded module is a getter, so requiring this file loads that module only when
// the name is read.
module.exports = {
  get endRun() { return libRunSupervision().endRun; },
  get watchMain() { return libRunSupervision().watchMain; },
  get verificationCommandsOf() { return libVerification().verificationCommandsOf; },
  appendTrace,
  readTrace,
  readLedgerHeader,
  inProgressSlices,
  get isTestPath() { return libVerification().isTestPath; },
  run,
  get publishText() { return libRunState().publishText; },
  SLUG_RE,
  get testContainment() { return libContainment().testContainment; },
  get baseHistoryHasPatch() { return libContainment().baseHistoryHasPatch; },
  get findCollisions() { return libCollisions().findCollisions; },
};

if (require.main === module) main();
