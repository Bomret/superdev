#!/usr/bin/env node
'use strict';

// scope.js: the run-state CLI (ADR 0022). Owns every ledger.md write and read in the chain.
// Verbs: open, init, stage, step, slice, degraded, unresolved, deferred, related, minors, docs, pr, reviewed, covered, deploy, suite, base, discard, abandon (`abandon inventory` and `abandon apply`), get, state, status,
// publish, adopt, run-state, trace, windows, untraced, collisions, citations, source-set, push, prototype (`prototype push` and its deleting `prototype push --delete`), root, staging, dod-merge, dod-line, dod-tags, dod-check, dod-own, ci, section, tier, dod-open, contained, red-evidence, branch (the read-only `branch --root` and the deleting `branch delete`), checkout, lock, route, denial, consent, candidates, siblings, config, conduct, afk, gate; `main()` also runs test and prepare. Exit
// nonzero with a one-line stderr reason on any refusal. Every verb that writes to a run first checks the run's
// digest sidecar and reports an outside edit of its ledger or trace once (lib/run-check.js, ADR 0227).
// `root` and `dod-line` touch no ledger: `root` resolves a run root's absolute
// path, anchored to the repository's main working tree regardless of which checkout invoked it (ADR
// 0080); `dod-line` edits one Definition-of-Done checklist line handed to it on stdin, on behalf of a
// store seed's own fetch/write pair (references/dod-ticks.md, INV-0014).

const fs = require('fs');
const path = require('path');

// The modules in `../lib/` hold the verbs and their vocabulary: the ledger primitives, the refusal helper, the
// verification readers, the git spawn, the containment test, the main-working-tree resolver, the run
// trace reader and writer, the collision finder, the verbs themselves, and the usage text. This file keeps the
// CLI switch, the verbs `root`, `trace`, `windows`, and `collisions`, and the exports.
// Only the refusal helper, the ledger primitives, and the trace writer load at startup, because every verb's path may
// reach them. Each other module loads when a verb that uses it runs, through its accessor below, so a verb pays the
// load cost of its own modules alone. Each accessor names its module in a literal `require`, which the suite
// selector of `scripts/run-tests.js` reads.
const { fail } = require('../lib/refusal.js');
const { SLUG_RE, readLines, getHeader, readLedgerHeader, inProgressSlices } = require('../lib/ledger.js');
const { appendTrace, readTrace } = require('../lib/trace-log.js');
const libVerification = () => require('../lib/verification.js');
const libContainment = () => require('../lib/containment.js');
const libMainWorkTree = () => require('../lib/main-work-tree.js');
const libRunCheck = () => require('../lib/run-check.js');
const libCollisions = () => require('../lib/collisions.js');
const libLedgerLifecycle = () => require('../lib/ledger-lifecycle.js');
const libLedgerRecords = () => require('../lib/ledger-records.js');
const libDodLine = () => require('../lib/dod-line.js');
const libDodTags = () => require('../lib/dod-tags.js');
const libDodCheck = () => require('../lib/dod-check.js');
const libDodOwn = () => require('../lib/dod-own.js');
const libConduct = () => require('../lib/conduct-record.js');
const libAfk = () => require('../lib/afk-record.js');
const libGate = () => require('../lib/gate.js');
const libDesignPage = () => require('../lib/design-page.js');
const libSuiteBaseGet = () => require('../lib/suite-base-get.js');
const libRunState = () => require('../lib/run-state.js');
const libStatus = () => require('../lib/status.js');
const libRunSupervision = () => require('../lib/run-supervision.js');
const libTestVerb = () => require('../lib/test-verb.js');
const libPrepare = () => require('../lib/prepare.js');
const libCitations = () => require('../lib/citations.js');
const libSourceSet = () => require('../lib/source-set.js');
const libUntraced = () => require('../lib/untraced.js');
const libTraceWindow = () => require('../lib/trace-window.js');
const libPush = () => require('../lib/push.js');
const libPrototypeBranch = () => require('../lib/prototype-branch.js');
const libRunStateRef = () => require('../lib/run-state-ref.js');
const libDodMerge = () => require('../lib/dod-merge.js');
const libPlanOpen = () => require('../lib/plan-open.js');
const libDiscard = () => require('../lib/discard.js');
const libAbandon = () => require('../lib/abandon.js');
const libCi = () => require('../lib/ci.js');
const libSection = () => require('../lib/section.js');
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
const libOptions = () => require('../lib/options.js');
const libRunLock = () => require('../lib/run-lock.js');
const libPreRunLock = () => require('../lib/pre-run-lock.js');
const libRedEvidence = () => require('../lib/red-evidence.js');
const libRoute = () => require('../lib/route.js');
const libConfig = () => require('../lib/config.js');
const libReviewedTip = () => require('../lib/reviewed-tip.js');
const libCoveredTip = () => require('../lib/covered-tip.js');
const libDocsFresh = () => require('../lib/docs-fresh.js');
const libDocsRestart = () => require('../lib/docs-restart.js');
const libUsage = () => require('../lib/usage.js');

// --- root: the verbs over `lib/main-work-tree.js`'s run-root resolver (ADR 0080) -----------------

function verbRoot(cwd, slug) {
  console.log(libMainWorkTree().mainTreePath(cwd, 'root', 'scopes', slug));
}

// --- trace and windows: the read-only verbs over `lib/trace-window.js` (ADR 0117, ADR 0261, INV-0117, INV-0196) ---------

// The kinds a trace line carries, and the kinds only an older release wrote (`lib/trace-log.js`).
const TRACE_KINDS = ['edit', 'run', 'run-start', 'dispatch', 'dispatch-bind', 'dispatch-end', 'dispatch-resume', 'ledger', 'tamper'];
const LEGACY_TRACE_KINDS = ['verdict', 'final-verdict', 'revert', 'restore', 'fail-to-pass'];

// Prints the recorded lines that pass every filter given, byte-identical and in file order: `--slice`, `--kind` (a comma
// list), and `--window` combine as AND, and `--last` keeps the last n of what they pass. `--root` is already taken.
function verbTrace(root, args) {
  const tw = libTraceWindow();
  const f = tw.traceFlags('trace', args, ['--slice', '--kind', '--window', '--last'], false).flags;
  let kinds = null;
  if (f['--kind'] !== undefined) {
    kinds = new Set(f['--kind'].split(','));
    const bad = [...kinds].find((k) => !TRACE_KINDS.includes(k) && !LEGACY_TRACE_KINDS.includes(k));
    if (bad !== undefined) fail(`trace: --kind "${bad}" is no trace kind; the kinds are ${TRACE_KINDS.join(', ')}, and ${LEGACY_TRACE_KINDS.join(', ')} from older releases`);
  }
  let last = null;
  if (f['--last'] !== undefined) {
    if (!/^[1-9]\d*$/.test(f['--last'])) fail(`trace: --last needs a whole number of lines above 0, not "${f['--last']}"`);
    last = Number(f['--last']);
  }
  const { lines, events } = tw.readRunTrace(root);
  const slice = f['--slice'];
  const inWindow = f['--window'] === undefined ? null : tw.windowIndexes(events, f['--window'], slice, (m) => fail(`trace: ${m}`));
  let kept = lines.filter((_, i) => (slice === undefined || tw.sliceOf(events[i]) === slice)
    && (kinds === null || kinds.has(events[i].kind))
    && (inWindow === null || inWindow.has(i)));
  if (last !== null) kept = kept.slice(-last);
  if (!lines.length) console.log('no trace: this run has recorded no events');
  else if (!kept.length) console.log('no match: the filter matched no line of this run\'s trace');
  else console.log(kept.join('\n'));
}

// Prints one line per implementer window of `--slice`: `<dispatch id> <slice> <from> <until|open>`, the times those of the run's
// first line and of the boundary line that ends it. A root holding no ledger.md is refused, so a wrong root never reads as a lite slice.
function verbWindows(root, args) {
  const tw = libTraceWindow();
  const f = tw.traceFlags('windows', args, ['--slice'], false).flags;
  if (f['--slice'] === undefined) fail('windows needs --slice <id|scope>');
  if (!fs.existsSync(path.join(root, 'ledger.md'))) fail(`windows: "${root}" holds no ledger.md, so it is no run root`);
  const { events } = tw.readRunTrace(root);
  const slice = f['--slice'];
  const found = tw.windowsOf(events, slice);
  if (!found.length) {
    console.log(`no window: slice ${slice} has no implementer dispatch`);
    return;
  }
  console.log(found.map((w) => [w.id, slice, events[w.start].ts, w.until === null ? 'open' : events[w.until].ts].join(' ')).join('\n'));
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
  for (const c of found) console.log([c.kind, c.home, c.number, c.scopePath, c.basePath, 'next', c.next].join(' '));
  if (found.length) process.exitCode = 1;
}

// --- CLI ---------------------------------------------------------------------

function takeRoot(args) {
  const root = libOptions().takeRootOption(args);
  if (root === undefined) fail('missing --root <run-root> (the absolute run-root path)');
  return root;
}

// The run root a verb writes to, or null for a verb that only reads (`get`, `state`, `publish`, `trace`, `windows`, `status`,
// `base resolve`, `deploy get`, `reviewed check`, `covered check`, `docs fresh`) or writes no run file (`discard`, `push`, `run-state delete`). `init` and `open` find their
// root themselves: `init` checks it in `lib/ledger-lifecycle.js`'s `verbInit`, and `open` in `lib/plan-open.js`'s `verbOpen`, once for every path it takes; `test` checks it in its own verb.
// Every other verb of this CLI that writes to a run names its root with `--root`, and is checked here, once.
function writtenRoot(verb, args) {
  const at = args.indexOf('--root');
  if (at < 0) return null;
  const rest = args.filter((_, i) => i !== at && i !== at + 1);
  const writes = ['stage', 'step', 'slice', 'degraded', 'unresolved', 'deferred', 'related', 'minors', 'pr', 'adopt', 'dod-merge'].includes(verb)
    || (verb === 'docs' && rest[0] !== 'fresh')
    || ((verb === 'deploy' || verb === 'base') && rest[0] === 'set')
    || (verb === 'reviewed' && (rest[0] === 'set' || rest[0] === 'clear'))
    || (verb === 'covered' && (rest[0] === 'set' || rest[0] === 'advance'))
    || verb === 'suite'
    || (verb === 'prototype' && rest[0] === 'push' && !rest.includes('--delete'));
  return writes ? libOptions().takeRootOption(args.slice()) : null;
}

function run(argv, cwd, stdinJson) {
  const args = argv.slice();
  const verb = args.shift();
  // The run's digest is checked before the verb reads or writes a file of the run (ADR 0227).
  const writtenTo = writtenRoot(verb, args);
  if (writtenTo !== null) libRunCheck().checkRun(writtenTo);
  // Set by a ledger-writing verb once its write succeeded; a refused verb throws before it is set.
  let ledgerEvent = null;
  // Set by a step end (`step clear`, `step block`) once its ledger write succeeded: the run root to send (ADR 0202).
  let handoffRoot = null;
  switch (verb) {
    // Writes the ledger and the trace itself, and traces the `init` and `step set plan` it makes (lib/plan-open.js).
    case 'open':
      libPlanOpen().verbOpen(cwd, args);
      break;
    case 'init':
      if (!args[0]) fail('init needs a <type>/<slug> label');
      ledgerEvent = { root: libLedgerLifecycle().verbInit(cwd, args[0], args[1], stdinJson), fields: ['init', args[0], args[1]] };
      break;
    case 'stage': {
      const root = takeRoot(args);
      // A stage write that closes the standing step is a step end, so it sends the run-state ref (ADR 0206).
      // `closed` sends nothing: wrap-up deleted the ref before it, and a closed run hands nothing off.
      if (libLedgerLifecycle().verbStage(root, args[0], args[1]) && args[1] !== 'closed') handoffRoot = root;
      ledgerEvent = { root, fields: ['stage', args[0], args[1]] };
      break;
    }
    case 'step': {
      const root = takeRoot(args);
      const changed = libLedgerLifecycle().verbStep(root, args[0], args[1]);
      // `block` names the standing step, which the ledger holds.
      if (changed) ledgerEvent = { root, fields: ['step', args[0], ...(args[0] === 'block' ? [getHeader(readLines(root), 'Step')] : args[1] ? [args[1]] : [])] };
      if (changed && (args[0] === 'clear' || args[0] === 'block')) handoffRoot = root;
      break;
    }
    case 'slice': {
      const root = takeRoot(args);
      const range = libOptions().takeOption(args, '--range');
      if (!args[0] || !args[1]) fail('slice needs <id> <status>');
      libLedgerLifecycle().verbSlice(root, args[0], args[1], range);
      ledgerEvent = { root, slice: args[0], fields: ['slice', args[0], args[1], ...(range ? [range] : [])] };
      break;
    }
    case 'degraded': {
      const root = takeRoot(args);
      const sub = args[0];
      const records = libLedgerRecords();
      records.verbDegraded(root, sub, records.resolveBulletText(sub, args.slice(1), stdinJson));
      ledgerEvent = { root, fields: ['degraded', sub] }; // bullet text is free text and stays out of the trace
      break;
    }
    case 'unresolved': {
      const root = takeRoot(args);
      const sub = args[0];
      const records = libLedgerRecords();
      const changed = records.verbUnresolved(root, sub, records.resolveBulletText(sub, args.slice(1), stdinJson));
      if (changed) ledgerEvent = { root, fields: ['unresolved', sub] }; // bullet text is free text and stays out of the trace
      break;
    }
    case 'deferred': {
      const root = takeRoot(args);
      const sub = args[0];
      const records = libLedgerRecords();
      records.verbDeferred(root, sub, records.resolveBulletText(sub, args.slice(1), stdinJson));
      ledgerEvent = { root, fields: ['deferred', sub] }; // bullet text is free text and stays out of the trace
      break;
    }
    case 'related': {
      const root = takeRoot(args);
      const sub = args[0];
      const records = libLedgerRecords();
      records.verbRelated(root, sub, records.resolveBulletText(sub, args.slice(1), stdinJson));
      ledgerEvent = { root, fields: ['related', sub] }; // bullet text is free text and stays out of the trace
      break;
    }
    case 'minors': {
      const root = takeRoot(args);
      const changed = libLedgerRecords().verbMinors(root, args[0], args[1], args.length);
      if (changed) ledgerEvent = { root, fields: ['minors', args[0]] }; // the slice id stays out of the trace
      break;
    }
    case 'docs': {
      const root = takeRoot(args);
      // Reads the record, git, and the judged-current list and writes nothing: no trace event, no digest seal (INV-0050).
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
      // Claims the run's one doc-pass review restart; the verb appends its own claim line, so no ledgerEvent (INV-0229).
      if (args[0] === 'restart') {
        if (args.length > 1) fail(`docs restart: unrecognized argument "${args[1]}"`);
        libDocsRestart().verbDocsRestart(root);
        break;
      }
      const changed = libLedgerRecords().verbDocs(root, args[0], args[1]);
      if (changed) ledgerEvent = { root, fields: ['docs', args[0], ...(args[1] ? [args[1]] : [])] };
      break;
    }
    case 'pr': {
      const root = takeRoot(args);
      const changed = libLedgerRecords().verbPr(root, args[0], args[1]);
      if (changed) ledgerEvent = { root, fields: ['pr', args[0], ...(args[1] ? [args[1]] : [])] };
      break;
    }
    case 'reviewed': {
      const root = takeRoot(args);
      const sub = args[0];
      if (sub === 'clear') {
        if (args.length > 1) fail(`reviewed clear: unrecognized argument "${args[1]}"`);
        if (libReviewedTip().verbReviewedClear(root)) ledgerEvent = { root, fields: ['reviewed', 'clear'] };
        break;
      }
      if (sub !== 'set' && sub !== 'check') fail(`unknown reviewed subcommand "${sub}" — use set|clear|check`);
      const take = (flag) => libOptions().takeOption(args, flag);
      const branch = take('--branch');
      // Reads the ledger, dod.md, and git and writes nothing: no trace event, no digest seal (INV-0201).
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
      const rec = libReviewedTip().verbReviewedSet(cwd, root, branch, tip);
      if (rec) ledgerEvent = { root, fields: ['reviewed', 'set', rec.commit, rec.digest] };
      break;
    }
    case 'covered': {
      const root = takeRoot(args);
      const sub = args[0];
      if (sub !== 'set' && sub !== 'advance' && sub !== 'check') fail(`unknown covered subcommand "${sub}" — use set|advance|check`);
      const take = (flag) => libOptions().takeOption(args, flag);
      const branch = take('--branch');
      // Reads the ledger and git and writes nothing: no trace event, no digest seal (INV-0215).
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
        const commit = libCoveredTip().verbCoveredAdvance(cwd, root, start, branch, base);
        if (commit) ledgerEvent = { root, fields: ['covered', 'set', commit] };
        break;
      }
      const tip = take('--tip');
      if (!branch) fail('covered set needs --branch <branch>');
      if (args.length > 1) fail(`covered set: unrecognized argument "${args[1]}"`);
      const commit = libCoveredTip().verbCoveredSet(cwd, root, branch, tip);
      if (commit) ledgerEvent = { root, fields: ['covered', 'set', commit] };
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
      ledgerEvent = { root, fields: ['deploy', 'set', args[1], args[2], ...(exitCode !== undefined ? ['--exit', exitCode] : [])] };
      break;
    }
    case 'suite': {
      const root = takeRoot(args);
      // `--whole` belongs to no suite subcommand (ADR 0313): it is refused as an unknown option before any read.
      if (args.includes('--whole')) fail('suite: unknown option "--whole"');
      if (args[0] === 'reusable') {
        const branch = libOptions().takeOption(args, '--branch');
        if (!branch) fail('suite reusable needs --branch <branch>');
        // Everything but the leading `reusable` must already be stripped: an unrecognized flag left over here is refused.
        if (args.length > 1) fail(`suite reusable: unrecognized argument "${args[1]}"`);
        // A reused run it records in the `Suite` header is a ledger write, traced like every other.
        if (libSuiteBaseGet().verbSuiteReusable(cwd, root, branch)) ledgerEvent = { root, fields: ['suite', 'reusable', branch] };
        break;
      }
      if (args[0] === 'failed') {
        // The trace names the root-relative paths the ledger records, not the arguments as typed.
        const recorded = libSuiteBaseGet().verbSuiteFailed(cwd, root, args.slice(1));
        ledgerEvent = { root, fields: ['suite', 'failed', ...recorded] };
        break;
      }
      if (args[0] === 'rerun') {
        if (args.length > 3) fail(`suite rerun: unrecognized argument "${args[3]}"`);
        libSuiteBaseGet().verbSuiteRerun(cwd, root, args[1], args[2]);
        ledgerEvent = { root, fields: ['suite', 'rerun', args[1], args[2]] };
        break;
      }
      // `set <result> <sha>` is the whole shape: an unrecognized fourth token is refused.
      if (args.length > 3) fail(`suite ${args[0]}: unrecognized argument "${args[3]}"`);
      libSuiteBaseGet().verbSuite(cwd, root, args[0], args[1], args[2]);
      ledgerEvent = { root, fields: ['suite', args[0], args[1], args[2]] };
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
      ledgerEvent = { root, fields: ['base', 'set', args[1]] };
      break;
    }
    // `abandon inventory` reads git and the run root and prints a run's local items and a token; `abandon apply` removes them under that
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
    // Reads the ledger alone and writes nothing: no git, no trace line, no digest seal.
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
      libRunState().verbPublish(root);
      break;
    }
    case 'adopt': {
      const root = takeRoot(args);
      libRunState().verbAdopt(root, stdinJson, args.includes('--shipped'));
      console.log(libRunStateRef().fetchRunState(root, cwd));
      ledgerEvent = { root, fields: ['adopt'] };
      break;
    }
    case 'trace':
      verbTrace(takeRoot(args), args);
      break;
    case 'windows':
      verbWindows(takeRoot(args), args);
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
    // Reads git and the run's trace and writes nothing (ADR 0227); `verbUntraced` takes `--root` itself.
    case 'untraced':
      libUntraced().verbUntraced(cwd, args);
      break;
    // No --root: source-set reads git only and touches no ledger (ADR 0162).
    case 'source-set':
      libSourceSet().verbSourceSet(cwd, args);
      break;
    // Reads the ledger's branch and writes nothing to it (ADR 0167); `verbPush` takes `--root` itself.
    case 'push':
      libPush().verbPush(cwd, args);
      break;
    // `prototype push` pushes a run's prototype branches and records each pushed one in the ledger (ADR 0287, INV-0210).
    case 'prototype': {
      if (args[0] !== 'push') fail('prototype: expected "push"\n' + libUsage().usage());
      const pushed = libPrototypeBranch().verbPrototypePush(cwd, args.slice(1));
      if (pushed.length) ledgerEvent = { root: libOptions().takeRootOption(args.slice()), fields: ['prototype', 'push', ...pushed.map((p) => p.branch)] };
      break;
    }
    // Deletes the run-state ref of a run root from the remote (ADR 0202); best-effort, always exits 0.
    case 'run-state':
      if (args[0] !== 'delete') fail('run-state: expected "delete"\n' + libUsage().usage());
      console.log(libRunStateRef().deleteRunState(takeRoot(args), cwd));
      break;
    // dod-merge writes dod.md alone: no ledger, no store call (references/dod-ticks.md, ADR 0206).
    case 'dod-merge':
      libDodMerge().verbDodMerge(takeRoot(args), stdinJson);
      break;
    // No --root: dod-line touches no ledger, and makes no store call (references/dod-ticks.md).
    case 'dod-line':
      libDodLine().verbDodLine(args, stdinJson);
      break;
    // No --root: dod-tags rewrites and checks criterion tags on stdin, no ledger, no store call (ADR 0209).
    case 'dod-tags':
      libDodTags().verbDodTags(args, stdinJson);
      break;
    // Reads git and stdin and writes nothing: `--root` names the repository to read, never a run to write (ADR 0255).
    case 'ci':
      libCi().verbCi(cwd, args, stdinJson);
      break;
    // Reads one file and writes nothing: the heading line of the section to print arrives on stdin (INV-0141, INV-0196).
    case 'section':
      libSection().verbSection(cwd, args, stdinJson);
      break;
    // Reads the ledger's slice rows and writes nothing: the tier is never stored (INV-0056).
    case 'tier':
      libTier().verbTier(takeRoot(args), args);
      break;
    // Reads `<run-root>/dod.md` and writes nothing: `--root` names the run to read (INV-0190, INV-0196).
    case 'dod-open':
      libDodOpen().verbDodOpen(args);
      break;
    // No --root: contained reads git and writes no ledger, trace, or digest; the test writes tree objects and the refetch writes fetched commit objects and `FETCH_HEAD` (ADR 0065, INV-0195).
    case 'contained':
      libContained().verbContained(cwd, args);
      break;
    // Reads the ledger and git and writes nothing: one scope-branch verdict, `--root` names the run to read (INV-0196).
    // Prints `ledger <b>`, `guess <b>`, `guess-remote <b>`, `ambiguous <b> <b>…`, `none`, or `git-failed <reason>`; every verdict exits 0 and the caller judges it.
    // `branch delete` deletes the local ref, its remote-tracking ref, and the remote branch of a contained scope branch (ADR 0274).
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
      console.log(r.verdict === 'ambiguous' ? `ambiguous ${r.branches.join(' ')}` : r.verdict === 'git-failed' ? `git-failed ${r.reason}` : r.branch ? `${r.verdict} ${r.branch}` : r.verdict);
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
      console.log(r.detail ? `${r.verdict} ${r.detail}` : r.verdict);
      break;
    }
    // Reads the ledger's stage and the run lock's mtime and content and writes nothing, no trace line included, so the verb never refreshes the lock it measures (INV-0186, INV-0196).
    case 'lock': {
      const root = path.resolve(cwd, takeRoot(args));
      if (args.length) fail(`lock: unrecognized argument "${args[0]}"`);
      if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail(`lock: --root "${root}" is not a directory`);
      libRunLock().verbLock(root);
      break;
    }
    // Reads `dod.md`, the ledger, git, and the anchor's Definition of Done on stdin, and writes nothing: a shipped run's route (ADR 0263, INV-0196).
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
    // Reads the run trace and its digest and writes nothing: the operator's carried merge consent, `carried` or `none` (ADR 0268, INV-0196).
    case 'consent': {
      const root = path.resolve(cwd, takeRoot(args));
      if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail(`consent: --root "${root}" is not a directory`);
      libConsent().verbConsent(root, args);
      break;
    }
    // Reads the ledger, the run trace, git, and a check-status file and writes nothing (INV-0196); `verbRedEvidence` takes `--root` itself.
    case 'red-evidence':
      libRedEvidence().verbRedEvidence(cwd, args);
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
    // No --root: config reads one docs/agents/ document, at the working tree's top level or at --at <commit>, and writes nothing (INV-0213, INV-0196).
    case 'config':
      libConfig().verbConfig(cwd, args);
      break;
    // No --root: dod-own trims an anchor's Definition of Done on stdin to one component's lines, no ledger, no store call (ADR 0285).
    case 'dod-own':
      libDodOwn().verbDodOwn(args, stdinJson);
      break;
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
    // No --root: design names a draft design page and moves a page and its source to the feature's name, in the main working tree's `.superdev/design/`.
    case 'design':
      libDesignPage().verbDesign(cwd, args);
      break;
    default:
      fail('unknown verb "' + (verb || '') + '"\n' + libUsage().usage());
  }
  if (ledgerEvent) appendTrace(ledgerEvent.root, { slice: ledgerEvent.slice, kind: 'ledger', fields: ledgerEvent.fields });
  if (handoffRoot) console.log(libRunStateRef().pushRunState(handoffRoot, cwd));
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
const VALUE_FLAGS = ['--sha', '--root', '--range', '--exit', '--branch', '--tip', '--slice', '--match', '--match-file', '--note', '--note-file', '--verdict', '--map-file', '--base', '--ci-head', '--ci-file', '--remote', '--lock', '--kind', '--window', '--last', '--stage', '--range-base', '--also', '--merge', '--target', '--repair', '--tag', '--since', '--read', '--timeout', '--at', '--start', '--component', '--gate', '--path', '--mode', '--version', '--filter', '--anchor', '--state', '--session', '--reason', '--run', '--agent'];
// How many values a flag of VALUE_FLAGS takes: `--repair` reads two (`open|closed <key>`), every other flag one.
const flagArity = (flag) => (flag === '--repair' ? 2 : 1);
function asksForHelp(argv) {
  // After `test --` every word belongs to the command.
  if (argv[0] === 'test' && argv.includes('--')) argv = argv.slice(0, argv.indexOf('--'));
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    if (VALUE_FLAGS.includes(argv[i])) i += flagArity(argv[i]);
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
    if (VALUE_FLAGS.includes(argv[i])) i += flagArity(argv[i]);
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
    if (VALUE_FLAGS.includes(argv[i])) i += flagArity(argv[i]);
    else positional.push(argv[i]);
  }
  if (argv[1] === 'steer') return positional[1] === 'hint';
  return positional[1] === 'question' && positional[2] === '-';
};

// The verbs `run()` hands the whole stdin text to; `main()` reads stdin for these alone, plus a bullet verb given `-`.
const STDIN_VERBS = ['init', 'adopt', 'dod-line', 'dod-tags', 'dod-check', 'dod-own', 'dod-merge', 'ci', 'section', 'route'];

function main() {
  const argv = process.argv.slice(2);
  // Checked before any verb reads stdin, so `dod-line --help` and its stdin siblings never wait on input.
  if (asksForHelp(argv)) {
    console.log(libUsage().helpText(...helpTarget(argv)));
    return;
  }
  // `ci --wait` reads its check status through its read script, never stdin, so it runs with stdin left open.
  const ciWait = argv[0] === 'ci' && argv.includes('--wait');
  const needsStdin = (STDIN_VERBS.includes(argv[0]) && !ciWait) || isBulletStdinInvocation(argv) || isConductStdinInvocation(argv) || argv[0] === 'gate';
  const go = (stdinJson) => {
    // A refusal prints its message and exits nonzero; any other error is a bug and propagates.
    const settle = (e) => {
      if (e.isRefusal) {
        process.stderr.write(e.message + '\n');
        process.exit(e.exitCode || 1);
      }
      throw e;
    };
    try {
      if (argv[0] === 'test') libTestVerb().verbTest(process.cwd(), argv.slice(1)).catch(settle);
      else if (argv[0] === 'prepare') libPrepare().verbPrepare(process.cwd(), argv.slice(1)).catch(settle);
      else if (ciWait) libCi().verbCiWait(process.cwd(), argv.slice(1)).catch(settle);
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
