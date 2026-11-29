'use strict';

// fail-to-pass.js: the `fail-to-pass` verb, which runs a commit range's tests twice in a throwaway worktree and records what the two runs showed (ADR 0134, INV-0138, INV-0139).

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { fail, readPresent } = require('./refusal.js');
const { ledgerPath, splitLines, tableRowIndexes, splitRow } = require('./ledger.js');
const { isTestPath, prepareCommandOf } = require('./verification.js');
const { runPrepare } = require('./prepare.js');
const { gitSpawn, resolveCommit, fileAt, literalEnv } = require('./git-spawn.js');
const { PROBE_MAX_BUFFER } = require('./containment.js');
const { mainWorkTree } = require('./main-work-tree.js');
const { appendTrace, readTrace, encodePaths, decodePaths, untraceField } = require('./trace-log.js');
const { checkRun } = require('./run-check.js');
const { treeState, gitOut, rootRelative, lazyToplevel } = require('./run-tree.js');
const { superviseRuns, withWorktreeLock } = require('./run-supervision.js');
const { shellWord } = require('./test-verb.js');
const { operatorBoundMs } = require('./operator-config.js');
const { acquireSlot } = require('./test-slots.js');

// The floor of the bound on the run with the files put back (ADR 0142): 10 000 ms, or the operator configuration's
// `verification.failToPassFloorMs` (ADR 0207), read from the main working tree of `cwd`, whichever checkout that is.
const FAIL_TO_PASS_FLOOR_MS = 10000;

const failToPassFloorMs = (cwd) => operatorBoundMs(cwd, 'verification', 'failToPassFloorMs', FAIL_TO_PASS_FLOOR_MS);

// The bound on the control run, the first run against the changed code: 300 000 ms, or the operator configuration's
// `verification.failToPassControlMs` (ADR 0207). A control reused from the run trace runs nothing and takes no bound.
const FAIL_TO_PASS_CONTROL_MS = 300000;

const failToPassControlMs = (cwd) => operatorBoundMs(cwd, 'verification', 'failToPassControlMs', FAIL_TO_PASS_CONTROL_MS);

// The bound on the run with the files put back: ten times the control's duration, rounded up, or the floor, whichever
// is larger (ADR 0142). Pure: it reads no clock, and the caller reads the floor.
const failToPassBoundMs = (controlMs, floorMs) => Math.max(Math.ceil(controlMs * 10), floorMs);

// The reason field of an outcome the run trace settled (ADR 0251): the line keeps the layout below, and no run's exit statuses exist to name.
const SETTLED_FROM_TRACE = 'settled-from-trace';

// The domain shapes, named as CONTEXT.md names them. A **fail-to-pass run** is a performed test comparison over a
// commit range; its **outcome** is what the two runs showed, and the run trace carries it as a line of its own kind.
//
// @typedef {'fail-to-pass' | 'pass-to-pass' | 'unknown'} FailToPassOutcome
//   fail-to-pass: the tests passed against the changed code and failed with the range's other files put back.
//   pass-to-pass: they passed both times, so they do not discriminate what the range changed.
//   unknown:      the run could not judge (INV-0139): the tests did not pass against the changed code, or the control
//                 outlasted its bound, or the run with the files put back outlasted its bound or ended by a signal
//                 (INV-0009), or a run's command could not start, or the prepare command failed before a run (ADR
//                 0218). No reviewer reads it as a verdict.
//
// @typedef {object} FailToPassRun
//   base, tip: the range's two full commits; `tip` is the commit the test paths are read from.
//   command:   the one command string both runs use, the caller's own. The verb reads none of its words (ADR 0188): which test
//              files it runs is the reviewer's judgment, so the outcome line records it.
//   outcome:   FailToPassOutcome. reason: `control=<exit>,put-back=<exit>`, the two exit statuses and nothing else; for
//              `unknown`, `control=<exit or signal>` where the control did not pass, `control=<exit or signal>,bound=<ms>ms` where
//              the control outlasted its bound (`failToPassControlMs`, whatever exit status it reports), else
//              `control=0,put-back=<exit or signal>,bound=<ms>ms`, the bound ten times the control's duration or the floor,
//              whichever is larger (`failToPassFloorMs`; `verification.failToPassFloorMs` of the operator configuration overrides the floor, ADR 0142, ADR 0207).
//              A run whose command could not start reads `start-failed:<error code>` in place of its exit, and the second carries no bound.
//              A preparation that did not succeed reads `prepare=<exit, signal, start-failed:<error code>, or dirty>` in place of
//              the run it preceded: `prepare=…` before the control, `control=0,prepare=…` before the put-back run.
//
//   A run root's trace that already proves the tests discriminate settles the outcome with no run (ADR 0251): `fail-to-pass` with the
//   reason `settled-from-trace`, never `pass-to-pass` or `unknown`.
//
// The trace line is `<ts> <slice|scope> main fail-to-pass <base>..<tip> <outcome> <reason> <command>`. The slice is the one whose
// ledger row records exactly this range, else the one the run's directory attributes to, else `scope`. The control run also
// writes a `path` run line naming the range's test files, attributed the same way (ADR 0175, ADR 0182).
//
// An overlay run (`--tests-from <fix-base>..<fix-tip>`, ADR 0293) lays the fix range's test-path changes over the tip as a committed 3-way
// patch and resets to that commit before the put-back. It reuses and settles from no trace line, writes no `path` run line, and ends
// every reason with `,tests-from=<fix-base>..<fix-tip>`; a patch git cannot combine reads `unknown` with `overlay=conflict`. Its line
// names the slice of the latest outcome line over the same range.

// A `fail-to-pass` trace line as its outcome: { base, tip, outcome, reason, command } with the range's sides as recorded and the
// command decoded, or null for any other line. The one reader of the outcome line's layout.
function outcomeOf(e) {
  if (e.kind !== 'fail-to-pass') return null;
  const [range, outcome, reason, command] = e.fields;
  const [base, tip, ...more] = (range || '').split('..');
  if (!base || !tip || more.length) return null;
  return { base, tip, outcome, reason: untraceField(reason || '-'), command: untraceField(command || '-') };
}

// The id of the ledger row whose range cell names exactly `base..tip`, each side read as a commit (a row may carry
// abbreviated ones), or null when the ledger is absent or no row matches. A ledger present but unreadable refuses (`readPresent`).
function sliceOfRange(root, base, tip, cwd) {
  const text = readPresent(ledgerPath(root), 'utf8');
  if (text === null) return null;
  const lines = splitLines(text);
  for (const i of tableRowIndexes(lines)) {
    const cells = splitRow(lines[i]);
    const [lo, hi, ...more] = (cells[6] || '').split('..');
    if (lo && hi && !more.length && resolveCommit(lo, cwd) === base && resolveCommit(hi, cwd) === tip) return cells[0];
  }
  return null;
}

// The slice of the latest outcome line in the run trace over exactly `base..tip` (each side read as a commit), or null: the slice
// an overlay run's line belongs to, so it lands where `fail-to-pass-check --slice` reads the finding's own line.
function sliceOfOutcome(runRoot, base, tip, cwd) {
  let events;
  try { events = readTrace(fs.readFileSync(path.join(runRoot, 'trace.log'), 'utf8')); } catch { return null; }
  const e = events.findLast((x) => { const o = outcomeOf(x); return o && resolveCommit(o.base, cwd) === base && resolveCommit(o.tip, cwd) === tip; });
  return e ? untraceField(e.slice) : null;
}

// The control a run root's trace already holds for `tip` (ADR 0215): { code: 0, ms, ts } from the last `path` run line at `tip`
// on a clean tree, run at the tree root (its directory field reads `.`), that names every one of `testFiles`, a duration, and
// exactly `command`, or null. Recorded names compare as root-relative POSIX paths, `top` reading the tree root. A failing `path`
// run at `tip` after it, over any files, directory, or command, voids it (INV-0139). An absolute recorded name compares
// against the calling checkout's root, so a run made in another tree costs one extra control run.
function reusableControl(runRoot, tip, testFiles, command, top) {
  let events;
  try { events = readTrace(fs.readFileSync(path.join(runRoot, 'trace.log'), 'utf8')); } catch { return null; }
  let found = null;
  for (const e of events) {
    const [kind, outcome, sha, tree, files, ms, recorded, dir] = e.fields;
    if (e.kind !== 'run' || kind !== 'path' || sha !== tip || tree !== 'clean') continue;
    if (outcome !== 'pass') { found = null; continue; }
    if (dir === undefined || untraceField(dir) !== '.') continue;
    const named = new Set(decodePaths(files).map((p) => rootRelative(p, top)).filter((p) => p !== null));
    if (/^\d+$/.test(ms || '') && recorded !== undefined && untraceField(recorded) === command && testFiles.every((f) => named.has(f))) found = { code: 0, ms: Number(ms), ts: e.ts };
  }
  return found;
}

// Whether the run trace proves the range's tests discriminate (ADR 0251). `slice` is the range's slice, and its window opens at
// its latest start in the trace: a `dispatch` or `dispatch-resume` line, or the ledger line setting the slice `in-progress`.
// A window with no such line opens at the trace's start. Every test file in `testFiles` needs, after its last `edit` line in
// the window, a failing `path` or `focused` run naming that file alone, then an `edit` outside the test paths, then a passing
// run naming it after the window's last `edit` outside the test paths, made at `tip` on a clean tree. Only runs made at the tree root (directory field `.`)
// count, and recorded names compare as root-relative POSIX paths, `top` reading the tree root. Any trace that cannot be read,
// or holds no such sequence, answers false.
function settledFromTrace(runRoot, slice, tip, testFiles, config, top) {
  let events;
  try { events = readTrace(fs.readFileSync(path.join(runRoot, 'trace.log'), 'utf8')); } catch { return false; }
  events = events.filter((e) => untraceField(e.slice) === slice);
  const opens = (e) => e.kind === 'dispatch' || e.kind === 'dispatch-resume' || (e.kind === 'ledger' && e.fields[0] === 'slice' && e.fields[1] === slice && e.fields[2] === 'in-progress');
  const window = events.slice(events.findLastIndex(opens) + 1);
  const named = (e) => (e.kind === 'run' && (e.fields[0] === 'path' || e.fields[0] === 'focused') && e.fields[4] !== undefined
    && e.fields[7] !== undefined && untraceField(e.fields[7]) === '.'
    ? new Set(decodePaths(e.fields[4]).map((p) => rootRelative(p, top)).filter((p) => p !== null)) : null);
  const edited = (e) => (e.kind === 'edit' && e.fields[1] !== undefined ? rootRelative(untraceField(e.fields[1]), top) : null);
  return testFiles.every((file) => {
    const lastEdit = window.findLastIndex((e) => edited(e) === file);
    const red = window.findIndex((e, i) => i > lastEdit && e.fields[1] === 'fail' && named(e)?.size === 1 && named(e).has(file));
    if (red < 0) return false;
    const impl = window.findLastIndex((e) => edited(e) !== null && !isTestPath(config, edited(e)));
    return impl > red && window.some((e, i) => i > impl && e.fields[1] === 'pass' && e.fields[2] === tip && e.fields[3] === 'clean' && named(e)?.has(file));
  });
}

// The paths a `git clean -ndx` listing (`core.quotePath=false`) says it would remove, each as git printed it, a directory with
// its trailing `/`. A name git still quotes, one holding a control character, is left out, so the clean takes it.
const preparedPaths = (r) => (r.status !== 0 ? [] : r.stdout.split('\n')
  .filter((l) => l.startsWith('Would remove ')).map((l) => l.slice('Would remove '.length)).filter((p) => p && !p.startsWith('"')));

// An exclude pattern for `git clean -e` that matches the one path `p` from the tree root: anchored by a leading `/`, every
// glob character and trailing space escaped. `-x` drops the standard ignore rules and keeps the `-e` ones.
const excludePattern = (p) => '/' + p.replace(/[\\*?[]/g, '\\$&').replace(/ +$/, (sp) => sp.replace(/ /g, '\\ '));

// Makes `.superdev/` ignored for the repository whose main working tree is `main`, through the `info/exclude` of its common git
// dir, so no file of the checkout changes (`ensureSuperdevIgnored` writes the checkout's own `.gitignore`, which this verb never
// does). A repository that ignores it already, by any rule, is left alone.
function ignoreSuperdevLocally(main) {
  if (gitSpawn(['check-ignore', '-q', '--', '.superdev/x'], main).status !== 1) return;
  const common = gitSpawn(['rev-parse', '--git-common-dir'], main);
  if (common.status !== 0) return;
  const file = path.join(path.resolve(main, common.stdout.trim()), 'info', 'exclude');
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { /* no exclude file yet */ }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, (text && !text.endsWith('\n') ? '\n' : '') + '.superdev/\n');
}

// `fail-to-pass <base>..<tip> -- <command>`: the command runs in a throwaway worktree at the tip, then again with the files
// the range changed outside its test files put back as they stood at the base (ADR 0182). The command is meant to run every
// test file the range adds or modifies, and runs at the tree root; the verb reads none of its words (ADR 0188). Exit 0: an outcome was read and printed (`unknown` included);
// inside a run root its line is appended (a failed append is reported on stderr, the status stays 0), outside one no line
// exists. Exit 1: a refusal or an error (git could not create the worktree, clear what the first run left, or put the
// files back), message on stderr. An interrupt exits 128 plus the signal number.
async function verbFailToPass(cwd, argv) {
  // `--tests-from <fix-base>..<fix-tip>` (the overlay run): the fix range's test-path changes are laid over the worktree at the tip.
  const overlayRange = argv[1] === '--tests-from' ? argv[2] : null;
  if (argv[1] === '--tests-from' && !overlayRange) fail('fail-to-pass: --tests-from needs a <fix-base>..<fix-tip> range');
  const args = overlayRange === null ? argv : [argv[0], ...argv.slice(3)];
  if (args[1] !== '--') fail('fail-to-pass needs <base>..<tip> -- <command>, the command running the test files the range adds or modifies');
  const words = args.slice(2);
  if (!words.length || (words.length === 1 && !words[0].trim())) fail('fail-to-pass: `--` needs a command');
  const command = words.length === 1 ? words[0] : words.map(shellWord).join(' ');
  const [baseRef, tipRef, ...extra] = args[0].split('..');
  if (!baseRef || !tipRef || extra.length) fail(`fail-to-pass: "${args[0]}" is not a <base>..<tip> range`);
  const base = resolveCommit(baseRef, cwd);
  if (!base) fail(`fail-to-pass: "${baseRef}" does not resolve to a commit`);
  const tip = resolveCommit(tipRef, cwd);
  if (!tip) fail(`fail-to-pass: "${tipRef}" does not resolve to a commit`);
  if (gitSpawn(['merge-base', '--is-ancestor', base, tip], cwd).status !== 0) fail(`fail-to-pass: "${baseRef}" is not an ancestor of "${tipRef}"`);
  // `diff.relative=false`: the listing is the whole range from the tree root, whatever the operator's config and cwd say.
  const diff = gitSpawn(['-c', 'diff.relative=false', 'diff', '--name-status', '--no-renames', '-z', base, tip], cwd, { maxBuffer: PROBE_MAX_BUFFER });
  if (diff.status !== 0) fail('fail-to-pass: git could not list the paths the range changes');
  const tokens = diff.stdout.split('\0').filter(Boolean);
  const changed = [];
  for (let i = 0; i + 1 < tokens.length; i += 2) changed.push({ status: tokens[i], path: tokens[i + 1] });
  if (!changed.length) fail(`fail-to-pass: the range is empty: ${baseRef}..${tipRef} changes no file`);
  const config = fileAt(tip, 'docs/agents/verification.md', cwd);
  if (config === null) fail("fail-to-pass: git could not read the tip's verification configuration");
  // The tip's prepare command prepares both runs: the put-back can restore a base `verification.md`, which is never read.
  const prep = prepareCommandOf(config);
  const putBackChanges = changed.filter((c) => !isTestPath(config, c.path));
  if (!putBackChanges.length) fail('fail-to-pass: the range changes only test files, so nothing is put back');
  // The range's own tests: every test-path file it adds or modifies. A deleted one runs nowhere.
  const testFiles = changed.filter((c) => c.status !== 'D' && isTestPath(config, c.path)).map((c) => c.path);
  // The overlay's fix range: both sides full commits, the base an ancestor of the tip, and at least one test-path file changed
  // there, classified by the fix tip's configuration. The fix's test changes take the place of the range's own test files.
  let overlay = null;
  if (overlayRange !== null) {
    if (overlayRange.includes('...')) fail(`fail-to-pass: "${overlayRange}" is a ... range; give <fix-base>..<fix-tip>`);
    const [fbRef, ftRef, ...fextra] = overlayRange.split('..');
    if (!fbRef || !ftRef || fextra.length) fail(`fail-to-pass: "${overlayRange}" is not a <fix-base>..<fix-tip> range`);
    const fixBase = resolveCommit(fbRef, cwd);
    if (!fixBase) fail(`fail-to-pass: "${fbRef}" does not resolve to a commit`);
    const fixTip = resolveCommit(ftRef, cwd);
    if (!fixTip) fail(`fail-to-pass: "${ftRef}" does not resolve to a commit`);
    if (gitSpawn(['merge-base', '--is-ancestor', fixBase, fixTip], cwd).status !== 0) fail(`fail-to-pass: "${fbRef}" is not an ancestor of "${ftRef}"`);
    const fixDiff = gitSpawn(['-c', 'diff.relative=false', 'diff', '--name-status', '--no-renames', '-z', fixBase, fixTip], cwd, { maxBuffer: PROBE_MAX_BUFFER });
    if (fixDiff.status !== 0) fail('fail-to-pass: git could not list the paths the fix range changes');
    const fixConfig = fileAt(fixTip, 'docs/agents/verification.md', cwd);
    if (fixConfig === null) fail("fail-to-pass: git could not read the fix tip's verification configuration");
    const fixTokens = fixDiff.stdout.split('\0').filter(Boolean);
    const fixPaths = [];
    for (let i = 0; i + 1 < fixTokens.length; i += 2) if (isTestPath(fixConfig, fixTokens[i + 1])) fixPaths.push(fixTokens[i + 1]);
    if (!fixPaths.length) fail('fail-to-pass: the fix range changes no test file, so there is no test change to lay over the range');
    overlay = { fixBase, fixTip, fixPaths, suffix: `,tests-from=${fixBase}..${fixTip}` };
  } else if (!testFiles.length) fail('fail-to-pass: the range changes no test file, so no test of its own can fail without its change');
  // The worktree sits beside `slicetrees/` in the run root, outside every tree the run trace attributes a run to, so no hook
  // records its test runs; the verb writes the control's `run` line itself. The tip's prepare command installs what the runs
  // need in the worktree itself (ADR 0218). Outside a run root it sits under `.superdev/`, and no line
  // is written, `.superdev/` is git-ignored first through the repository's `info/exclude` (no file of the checkout changes), and
  // a `.superdev/` this call created is removed at exit. `mkdtemp` makes the directory unique to this invocation, so parallel runs never share one.
  const at = require('./run-tree.js').locateStrict(path.join(cwd, 'x'));
  // The run's digest is checked before this verb reads the trace or writes a line to it (ADR 0227).
  if (at) checkRun(at.runRoot);
  // One ledger read names the slice the outcome line and the control run's `run` line carry (ADR 0175).
  // An overlay line belongs to the slice of the latest outcome line over the same range, else as any outcome line does.
  const slice = at && ((overlay && sliceOfOutcome(at.runRoot, base, tip, cwd)) || sliceOfRange(at.runRoot, base, tip, cwd) || at.slice);
  // A trace that already shows the range's tests fail before its change and pass after it settles the outcome with no run (ADR 0251).
  if (!overlay && at && settledFromTrace(at.runRoot, slice, tip, testFiles, config, lazyToplevel(cwd))) {
    if (!appendTrace(at.runRoot, { slice, kind: 'fail-to-pass', fields: [`${base}..${tip}`, 'fail-to-pass', SETTLED_FROM_TRACE, command] })) {
      process.stderr.write('fail-to-pass: the outcome line could not be written to the run trace\n');
    }
    return console.log(`outcome: fail-to-pass (${SETTLED_FROM_TRACE})`);
  }
  // One test slot holds the whole call, its preparations included, taken after every refusal and settlement and before the
  // worktree, the first preparation, and every run bound, so the wait counts toward no bound and no duration (ADR 0291,
  // INV-0212). It frees with the worktree's removal.
  const slot = await acquireSlot(cwd, { kind: 'fail-to-pass', tree: at ? at.tree : lazyToplevel(cwd)() || cwd });
  const main = at ? null : mainWorkTree(cwd) || cwd;
  const home = at ? at.runRoot : path.join(main, '.superdev');
  const madeHome = !at && !fs.existsSync(home);
  if (main) ignoreSuperdevLocally(main);
  fs.mkdirSync(home, { recursive: true });
  const dir = fs.mkdtempSync(path.join(home, 'fail-to-pass-'));
  // No git hook runs, whoever configured one: `core.hooksPath` names no directory for every git call below, and each
  // config-based hook (`hook.<name>.command`, as hk installs them), which `core.hooksPath` does not reach, is disabled.
  const configHooks = spawnSync('git', ['config', '--name-only', '--get-regexp', '^hook\\..+\\.(command|event)$'], { cwd, encoding: 'utf8' }).stdout || '';
  const hookNames = [...new Set(configHooks.split('\n').filter(Boolean).map((key) => key.slice('hook.'.length, key.lastIndexOf('.'))))];
  const noHooks = ['-c', 'core.hooksPath=/dev/null', ...hookNames.flatMap((name) => ['-c', `hook.${name}.enabled=false`])];
  // The worktree outlives no exit. The watcher holds a channel from this process and takes over when it closes, on an
  // interrupt or a kill past the signal handlers: it ends the running command's group (the process tree on Windows), then
  // removes the worktree.
  const sup = superviseRuns(['ignore', 2, 2], { cwd, dir, noHooks }, 'SIGKILL', { onStart: slot.setGroup });
  let removed = false;
  const cleanup = () => {
    if (removed) return;
    removed = true;
    sup.stop();
    withWorktreeLock(cwd, () => {
      const gone = spawnSync('git', [...noHooks, 'worktree', 'remove', '--force', dir], { cwd, stdio: 'ignore' });
      if (gone.status !== 0) {
        fs.rmSync(dir, { recursive: true, force: true });
        spawnSync('git', ['worktree', 'prune'], { cwd, stdio: 'ignore' });
      }
    });
    // `rmdir` takes an empty directory only, so a `.superdev/` that holds anything else stays.
    if (madeHome) try { fs.rmdirSync(home); } catch { /* not empty, or already gone */ }
    slot.release();
  };
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    // The watcher ends the run as it does for a SIGKILLed verb, with SIGKILL, not SIGTERM: a runner that traps SIGTERM keeps
    // running and may write into the worktree. The verb exits once the watcher has ended the group and removed the worktree.
    process.on(sig, () => sup.detach().then(() => process.exit(128 + require('os').constants.signals[sig])));
  }
  process.on('exit', cleanup);
  // `--literal-pathspecs`: a changed path named `*.cfg` is that file, and never a glob over the test files it would also match.
  // `literalEnv` drops the global pathspec modes git refuses beside it.
  const git = (gitArgs, input) => spawnSync('git', [...noHooks, '--literal-pathspecs', ...gitArgs], { cwd: dir, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], env: literalEnv() });
  const step = (what, gitArgs, input) => { const r = git(gitArgs, input); if (r.status !== 0) fail(`fail-to-pass: git could not ${what}: ${r.stderr.trim()}`); };
  // The command runs in its own process group, which an interrupt ends with it. `limitMs`, where given, bounds the run: its
  // group is killed when the bound expires, and `expired` says so. The result carries the run's own duration in `ms`. A
  // command that cannot start (E2BIG on a long `{paths}` list, which spawn throws, or an error it emits) resolves with
  // `startError`, its error code, and no exit.
  const exec = async (limitMs) => {
    const started = performance.now();
    let expired = false;
    const timer = limitMs === undefined ? null : setTimeout(() => { expired = true; sup.end(); }, limitMs);
    // The sweep ends the group with its shell on every exit: one a signal ended, and one that exited and left a background
    // process. Nothing the run started outlives it, so nothing writes into the worktree the next step resets or the exit
    // handler removes. The timer is cleared however the run ends, a rejection included.
    try {
      const { code, signal, error } = await sup.run(command, dir, true);
      if (error) return { startError: error };
      return { code, signal, expired, ms: performance.now() - started };
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    const added = withWorktreeLock(cwd, () => spawnSync('git', [...noHooks, 'worktree', 'add', '-q', '--detach', dir, tip], { cwd, encoding: 'utf8' }));
    if (added.status !== 0) fail(`fail-to-pass: git could not create the worktree: ${added.stderr.trim()}`);
    const record = (outcome, reason, raise = '') => {
      // The scope run's first `unknown` is an observation (references/scope-findings.md's `## Observations`), and the run root's
      // own trace says whether an earlier one exists, so the caller counts nothing. simplicity: two `unknown` outcomes
      // written in the same instant both read no earlier one and both say so; capture reads before it writes, so a
      // duplicate record is the worst case.
      const seenUnknown = () => {
        try { return readTrace(fs.readFileSync(path.join(at.runRoot, 'trace.log'), 'utf8')).some((e) => outcomeOf(e)?.outcome === 'unknown'); } catch { return false; }
      };
      if (at && outcome === 'unknown' && !seenUnknown()) process.stderr.write("fail-to-pass: the scope run's first unknown outcome: capture an observation naming the environment gap (references/scope-findings.md, `## Observations`)\n");
      if (at && !appendTrace(at.runRoot, { slice, kind: 'fail-to-pass', fields: [`${base}..${tip}`, outcome, reason + (overlay ? overlay.suffix : ''), command] })) {
        process.stderr.write('fail-to-pass: the outcome line could not be written to the run trace\n');
      }
      console.log(`outcome: ${outcome} (${reason + (overlay ? overlay.suffix : '')})${raise}`);
    };
    // Runs the tip's prepare command in the worktree, outside every run's duration (ADR 0218). Null when it succeeded, or when
    // there is no command; else the reason it gives no verdict, a changed tracked file (`dirty`) included. An untracked file the
    // command wrote is no change to a tracked file.
    const prepare = async () => {
      if (prep.state !== 'command') return null;
      const p = await runPrepare(sup, prep.command, dir);
      if (!p.ok) return p.reason;
      return (gitOut(dir, ['--no-optional-locks', 'status', '--porcelain', '--untracked-files=no']) || '').trim() ? 'dirty' : null;
    };
    // A passing run the trace already holds is the control (ADR 0215): the last `path` run line at the tip on a clean tree that
    // names every test file of the range and its duration, which the bound needs, when no later run there failed. Only a tip
    // that states its prepare command, or `none`, gives this worktree the dependencies that run had (ADR 0218).
    // The overlay run never reuses a control: the trace's runs were made without the fix's test changes.
    const reused = !overlay && at && prep.state !== 'absent' && reusableControl(at.runRoot, tip, testFiles, command, lazyToplevel(cwd));
    if (reused) process.stderr.write(`fail-to-pass: control reused from the run trace line of ${reused.ts}\n`);
    // The fix range's test-path changes go over the tip as a 3-way patch (binary files, deletions, and mode changes included) and
    // are committed, so the clear below resets to that commit and drops no test change. A patch git cannot combine gives no verdict.
    let resetTo = tip;
    if (overlay) {
      const diffOut = spawnSync('git', [...noHooks, '--literal-pathspecs', 'diff', '--binary', '--full-index', '--no-renames', overlay.fixBase, overlay.fixTip, '--', ...overlay.fixPaths], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'], env: literalEnv(), maxBuffer: PROBE_MAX_BUFFER });
      if (diffOut.status !== 0) fail("fail-to-pass: git could not read the fix range's test changes");
      const applied = spawnSync('git', [...noHooks, 'apply', '--3way', '--index'], { cwd: dir, input: diffOut.stdout, stdio: ['pipe', 'pipe', 'pipe'], env: literalEnv(), maxBuffer: PROBE_MAX_BUFFER });
      if (applied.status !== 0) return record('unknown', 'overlay=conflict');
      step('commit the test changes', ['-c', 'user.name=superdev', '-c', 'user.email=superdev@localhost', '-c', 'commit.gpgsign=false', '-c', 'maintenance.auto=false', '-c', 'gc.auto=0', 'commit', '-q', '--allow-empty', '-m', 'fail-to-pass test overlay']);
      resetTo = git(['rev-parse', 'HEAD']).stdout.trim();
    }
    const unprepared = reused ? null : await prepare();
    if (unprepared) return record('unknown', `prepare=${unprepared}`);
    // What the preparation wrote outside the tracked files, such as installed dependencies, read before the control runs: the
    // clean below keeps it, so the second preparation finds it in place, and a command that skips work already done runs fast.
    const kept = reused || prep.state !== 'command' ? [] : preparedPaths(git(['-c', 'core.quotePath=false', 'clean', '-ndx']));
    // Only a control that passed gives the second run a meaning (INV-0139); a control that did not pass records `unknown`,
    // and the second run never starts.
    const [sha0, tree0] = treeState(dir);
    const controlBound = reused ? null : failToPassControlMs(cwd);
    const control = reused || await exec(controlBound);
    const status = (run) => (run.startError ? `start-failed:${run.startError}` : run.signal || run.code);
    // The control run is a test run too (ADR 0175): a run that finished with an exit status writes a `path` run line naming the
    // range's test files, the files the command was handed to cover (ADR 0188), attributed like the outcome line (ADR 0182). One a signal ended or that could not start writes none.
    // Like `scope.js test`, it names the tip and reads both ends: a HEAD that left the tip or a dirty tree at either end is `dirty`.
    if (at && !overlay && !reused && !control.expired && control.code !== null && control.code !== undefined && !control.signal && !control.startError) {
      const [sha1, tree1] = treeState(dir);
      const states = [tree0, tree1];
      const tree = sha0 !== tip || sha1 !== tip || states.includes('dirty') ? 'dirty' : states.includes('unknown') ? 'unknown' : 'clean';
      if (!appendTrace(at.runRoot, { slice, kind: 'run', fields: ['path', control.code === 0 ? 'pass' : 'fail', tip, tree, encodePaths(testFiles), String(Math.round(control.ms)), command, '.'] })) {
        process.stderr.write('fail-to-pass: the control run line could not be written to the run trace\n');
      }
    }
    // A control the bound ended carries no verdict whatever exit status it reports (INV-0009), and the second run never starts.
    if (control.expired) return record('unknown', `control=${status(control)},bound=${controlBound}ms`, ' — raise verification.failToPassControlMs');
    if (control.code !== 0) return record('unknown', `control=${status(control)}`);
    // The second run sees the base's files outside the test paths, the tip's test files, and nothing the control run left
    // outside the paths the first preparation wrote: a tracked file it changed (`reset --hard` to the tip), an untracked or
    // ignored one it wrote (`dist/`, `target/classes`, a copy under an ignored `build/`; `clean -ffdx` takes every such path, a
    // nested repository included). The clean keeps each path the first preparation wrote, and the prepare command runs again
    // after the put-back, with the files the second run sees.
    step('clear what the first run left', ['reset', '-q', '--hard', resetTo]);
    step('clear what the first run left', ['clean', '-ffdxq', ...kept.flatMap((p) => ['-e', excludePattern(p)])]);
    // The range's added paths are removed first, and the rest come back from the base. Restoring a path the base held as a file
    // where the tip has a directory (or the reverse) already drops the paths beneath it from the index, so a pathspec for an
    // added one, named afterwards, matches nothing and git refuses.
    const addedPaths = putBackChanges.filter((c) => c.status === 'A').map((c) => c.path);
    if (addedPaths.length) step('put the files back', ['rm', '-q', '-r', '--pathspec-from-file=-', '--pathspec-file-nul'], addedPaths.join('\0'));
    const restPaths = putBackChanges.filter((c) => c.status !== 'A').map((c) => c.path);
    if (restPaths.length) step('put the files back', ['restore', '--source=' + base, '--staged', '--worktree', '--pathspec-from-file=-', '--pathspec-file-nul'], restPaths.join('\0'));
    // The put-back is committed on the worktree's detached HEAD, so the second run, like the control, sees a tree that
    // matches its HEAD: a command that checks for a clean tree first reads the tests' own verdict. Identity and signing come
    // from `-c`, so an environment with no identity, or one that signs every commit, still commits; `noHooks` runs no hook.
    // `maintenance.auto` and `gc.auto` start no automatic maintenance, which would detach in the shared object store and
    // outlive the verb, its cwd in the worktree the exit handler removes.
    step('put the files back', ['-c', 'user.name=superdev', '-c', 'user.email=superdev@localhost', '-c', 'commit.gpgsign=false', '-c', 'maintenance.auto=false', '-c', 'gc.auto=0', 'commit', '-q', '-m', 'fail-to-pass put-back']);
    // Code missing the feature can hang, so the second run is bounded at ten times the duration the control took in this
    // invocation, or the floor, whichever is larger: a millisecond control would otherwise give a bound shorter than the
    // delays a loaded machine adds (ADR 0142).
    const unpreparedPutBack = await prepare();
    if (unpreparedPutBack) return record('unknown', `control=0,prepare=${unpreparedPutBack}`);
    const bound = failToPassBoundMs(control.ms, failToPassFloorMs(cwd));
    const putBack = await exec(bound);
    // A run whose bound expired, or that a signal ended, carries no verdict whether or not the kill landed (INV-0009).
    if (putBack.startError) return record('unknown', `control=0,put-back=${status(putBack)}`);
    if (putBack.expired || putBack.signal) {
      return record('unknown', `control=0,put-back=${status(putBack)},bound=${bound}ms`, putBack.expired ? ' — raise verification.failToPassFloorMs, the floor of a bound of ten times the control\'s duration' : '');
    }
    record(putBack.code === 0 ? 'pass-to-pass' : 'fail-to-pass', `control=${control.code},put-back=${putBack.code}`);
  } finally {
    cleanup();
  }
}

module.exports = { verbFailToPass, outcomeOf, failToPassBoundMs, failToPassFloorMs, failToPassControlMs };
