'use strict';

// test-verb.js: the `test` verb, which runs a test command under supervision and appends the run record the command's own exit status makes (ADR 0127, INV-0117).

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { gitSpawn } = require('./git-spawn.js');
const { verificationCommands, completeSelector } = require('./verification.js');
const { appendTrace, readEvidenceRuns } = require('./trace-log.js');
const { checkRun } = require('./run-check.js');
const { superviseRuns } = require('./run-supervision.js');
const { drivePath } = require('./drive-path.js');
const { printable, readBack } = require('./printable.js');
const { acquireSlot, bootStamp, procStart } = require('./test-slots.js');
const { treeHash } = require('./tree-hash.js');
const { usage } = require('./usage.js');

// The newest tails a run root keeps (`<run-root>/tails/`).
const TAILS_KEPT = 20;

// A run id unique per run and per machine, fixed-width in its time so ids sort oldest first: nine base-36 digits of the start
// in milliseconds, the verb's pid, and four random hex digits. Safe in a file name.
const newRunId = () => `${Date.now().toString(36).padStart(9, '0')}-${process.pid}-${require('crypto').randomBytes(2).toString('hex')}`;

// Writes a failing run's Output tail to `<runRoot>/tails/<id>.log` and deletes all but the newest TAILS_KEPT. Returns the
// run-root-relative path, or null where the write failed: the run record is then written without `tail` and nothing else changes.
function writeTail(runRoot, id, tail) {
  const rel = `tails/${id}.log`;
  try {
    fs.mkdirSync(path.join(runRoot, 'tails'), { recursive: true });
    fs.writeFileSync(path.join(runRoot, rel), tail);
  } catch { return null; }
  try {
    const old = fs.readdirSync(path.join(runRoot, 'tails')).filter((n) => n.endsWith('.log')).sort().slice(0, -TAILS_KEPT);
    for (const n of old) fs.rmSync(path.join(runRoot, 'tails', n), { force: true });
  } catch { /* an unpruned tail is deleted by the next run */ }
  return rel;
}

// A word as the shell reads it back: left bare where it needs no quoting.
const shellWord = (w) => (/^[\w@%+=:,./-]+$/.test(w) ? w : `'${w.replace(/'/g, "'\\''")}'`);

// A selector command template with every `{paths}` token replaced by the shell-quoted paths. A replacer function inserts
// its value literally, so a path holding a `$&`-style pattern stays a path.
const withPaths = (template, paths) => template.replace(/\{paths\}/g, () => paths.map(shellWord).join(' '));

// The `--since <ref>` operand of `rest`, or undefined where `rest` holds none. Paths beside it, at any position, a missing operand,
// a ref starting with a dash, and a ref git cannot resolve to a commit are refused (ADR 0259). `verb` names the refusing verb.
function sinceRef(rest, top, verb) {
  const at = rest.indexOf('--since');
  if (at < 0) return undefined;
  if (at > 0) fail(`test ${verb}: --since takes no paths beside its ref`);
  const ref = rest[1];
  refShape(ref, verb, '--since');
  if (rest.length > 2) fail(`test ${verb}: --since takes no paths beside its ref`);
  return refCommit(ref, top, verb);
}

// Refuses the operand of `flag` where it is missing, empty, or starts with a dash.
function refShape(ref, verb, flag) {
  if (ref === undefined || ref === '--' || ref === '') fail(`test ${verb}: ${flag} needs a ref`);
  if (ref.startsWith('-')) fail(`test ${verb}: the ref ${JSON.stringify(ref)} starts with a dash`);
}

// `ref`, refused where git cannot resolve it to a commit.
function refCommit(ref, top, verb) {
  if (gitSpawn(['rev-parse', '--verify', '--quiet', '--end-of-options', ref + '^{commit}'], top).status !== 0) fail(`test ${verb}: git cannot resolve ${JSON.stringify(ref)} to a commit`);
  return ref;
}

// Every path changed since `ref`, relative to the tree root `top`: committed and uncommitted changes against the working tree,
// plus untracked files git does not ignore, each read NUL-separated so any file name survives.
function changedSince(ref, top, verb) {
  const diff = gitSpawn(['-c', 'diff.relative=false', '-c', 'core.quotePath=false', 'diff', '--name-only', '--no-renames', '-z', ref, '--'], top);
  const others = gitSpawn(['ls-files', '--others', '--exclude-standard', '-z'], top);
  if (diff.status !== 0 || others.status !== 0) fail(`test ${verb}: git could not list the paths changed since ${JSON.stringify(ref)}`);
  return [...new Set((diff.stdout + others.stdout).split('\0').filter(Boolean))];
}

// The timestamp of the run `scope.js test` may reuse, or null: the latest `run` record of the trace of `runRoot` with the key's kind,
// test files, command, directory, and tree hash, where its outcome is `pass` and no later `run` record, at any hash, is a failing run
// of those files or a failing full run. A record without `hash`, or with `-` or `unknown` for it, matches no pass.
function reusablePass(runRoot, key) {
  let all;
  try { all = readEvidenceRuns(runRoot); } catch { return null; }
  const sameFiles = (e) => Array.isArray(e.files) && e.files.length === key.files.length && e.files.every((f, i) => f === key.files[i]);
  const same = (e) => e.run === key.kind && sameFiles(e) && e.command === key.command && e.dir === key.dir;
  const events = all.filter((e) => e.hash === key.hash);
  const at = events.findLastIndex(same);
  if (at < 0 || events[at].outcome !== 'pass' || typeof events[at].ts !== 'string') return null;
  const pass = events[at];
  const failed = all.slice(all.indexOf(pass) + 1).some((e) => e.outcome === 'fail' && (e.run === 'full' || sameFiles(e)));
  return failed ? null : pass.ts;
}

// `test full|timing`, `test selector --since <ref>`, `test path <file>… -- <command>`: runs a test command under `sh`, streaming its output,
// and appends one `run` record carrying the command's own exit status (an Observed run), its duration in milliseconds, and its command as run. The run root, slice, commit, and
// tree state are read when the run starts; the record is written when the command finishes, `dirty` when HEAD moved or the tree
// was dirty at either end. No option sets a field.
// The record also holds the tree hash (`treeHash`); where the latest run of the same kind, files, command, and directory at that hash passed
// and no failing run followed it, a kind other than `timing` runs nothing and writes a plain `run` pass record at the current commit
// instead, with `ms` 0 and no mark of the reuse (ADR 0315, INV-0235).
// The command's stdout and stderr are teed through the watcher (`superviseRuns`): each still reaches the caller's own descriptors live,
// and a failing run inside a run tree writes the last 200 lines, at most 64 KiB, of the combined output to `<run-root>/tails/<run id>.log`
// (the Output tail, INV-0276: it stays in the local run root, and outside every tree it never moves the tree hash), keeps the newest 20
// tails, and names it in its `run` record's `tail`. A reused pass, a pass, and a run outside every run tree write none.
// Where the located slice's `<run-root>/reports/<slice>/progress.md` exists, a failing run's last stdout line names that log and the
// tail and asks for one line, what failed and what the agent tries next; slice `scope` and a slice with no log get none (ADR 0316).
// Inside a run tree, a run that executes its command first appends a `start` record (once the slot is held and the reuse lookup found
// no pass, so a waiting run and a reused pass write none), and its `run` record carries the same `id` (`run-starts.js` reads the pair
// as running, ended, or ended unrecorded, ADR 0316).
// Where `SUPERDEV_STEER_FILE` is set, the watcher polls that file about once a second while the command runs; a stop entry in it
// ends the command's group like an interrupt (the signal repeats on the group until it is empty, and a group that outlives that keeps the
// slot on POSIX), and the verb prints that the run was ended by a stop, writes no record whatever the
// runner returned, and exits 1 (the start reads `ended unrecorded`, so reuse and red evidence are untouched, ADR 0316).
// A command ended by a signal, or a verb killed first, writes no record, and a verb that is killed or interrupted
// has its command's process group sent SIGTERM by the watcher, whatever ended the verb (`taskkill /t /f` on Windows), so a
// runner that ignores SIGTERM can outlive the verb. The watcher keeps relaying the command's output to the caller until the last
// process holding the pipes closes them, after a normal end of the verb as after a dead one, so a process that outlives the verb
// never meets a broken pipe the watcher chose.
// `test path <file>… -- <command>` runs the command as given, from the current directory, against the test files its caller names,
// and classifies nothing (ADR 0334). The record in the run trace holds the files
// and the command as typed, so a secret belongs in the environment. Outside every run tree the command runs and nothing is written.
// simplicity: a command that changes its own process group escapes the group kill; upgrade: a cgroup or subreaper if one bites.
async function verbTest(cwd, args) {
  const { locateStrict, treeState, relDir, isTestPath } = require('./run-tree.js');
  let kind = args[0];
  // The file run and the full run are the two test commands (ADR 0313): a focused or whole-repo run is refused before any slot,
  // read, or record.
  if (kind === 'focused' || kind === 'whole') fail(`test ${kind}: refused; \`test path <file>… -- <command>\` runs the test files a change names and \`test full\` runs the full command`);
  // The tree a configured kind runs in outside every run tree: the repository's, else the cwd.
  const topOf = () => {
    const top = gitSpawn(['rev-parse', '--show-toplevel'], cwd);
    return top.status === 0 ? top.stdout.trim() : cwd;
  };
  // `test files --since <ref>` lists the changed test files before any run-tree read, so it takes no slot, reads no ledger, and
  // writes no record (ADR 0335).
  if (kind === 'files') {
    const top = topOf();
    const ref = sinceRef(args.slice(1), top, 'files');
    if (ref === undefined) fail('test files: needs --since <ref>');
    // The changed test-path files that exist, each as the cwd reaches it.
    const listing = changedSince(ref, top, 'files')
      .filter((p) => isTestPath(top, p) && fs.existsSync(path.join(top, p)))
      .map((p) => path.relative(cwd, path.join(top, p)).split(path.sep).join('/'));
    // A one-name-per-line listing cannot carry a newline inside a name.
    if (listing.some((f) => f.includes('\n'))) fail('test files: a changed test file name holds a newline, which the one-name-per-line listing cannot carry; rename it');
    process.stdout.write(listing.map((f) => f + '\n').join(''));
    return;
  }
  let command;
  let files = [];
  // `since` names the ref of `test path --listed`, whose files are a listing of every changed test-path file, helpers included: no
  // file run named them.
  const marks = {};
  const at = locateStrict(path.join(cwd, 'x'));
  let runCwd = cwd;
  const form = 'test path <file>… -- <command>';
  if (kind === '--') fail(`test --: names no test file; use \`${form}\``);
  if (kind === 'path') {
    const sep = args.indexOf('--');
    if (sep < 0) fail(`test path: needs \`--\` before the command (${form})`);
    files = args.slice(1, sep);
    const words = args.slice(sep + 1);
    const top = topOf();
    let listed;
    if (files[0] === '--listed') {
      listed = files[1];
      refShape(listed, 'path', '--listed');
      files = files.slice(2);
      if (files.includes('--since')) fail('test path: --listed takes no --since');
    }
    if (files.includes('--listed')) fail('test path: --listed stands first, once, before the files');
    // The caller lists the files and names them in its runner's form, so the verb appends none (ADR 0335).
    if (files.includes('--since')) fail('test path: --since is refused; list the files with `test files --since <ref>` and run `test path --listed <ref> <file>… -- <command>`');
    if (listed !== undefined) marks.since = refCommit(listed, top, 'path');
    if (!files.length) fail(`test path: needs at least one test file (${form})`);
    if (files.includes('')) fail('test path: an empty file argument names no file');
    if (!words.length || (words.length === 1 && !words[0].trim())) fail(`test path: needs a command after \`--\` (${form})`);
    command = words.length === 1 ? words[0] : words.map(shellWord).join(' ');
  } else if (kind === 'selector') {
    // The declared complete selector's own command over every path changed since the ref (ADR 0313): the one run kind a code delta
    // carries a green record by. The command is read from the tree root and runs there.
    const tree = at ? at.tree : topOf();
    const ref = sinceRef(args.slice(1), tree, 'selector');
    if (ref === undefined) fail('test selector: needs --since <ref>');
    let text = null;
    try { text = fs.readFileSync(path.join(tree, 'docs', 'agents', 'verification.md'), 'utf8'); } catch { /* no file: no declaration */ }
    const declared = text && completeSelector(text);
    if (!declared) fail('test selector: docs/agents/verification.md declares no complete selector');
    if (!declared.command || !declared.command.includes('{paths}')) fail('test selector: the complete selector holds no command with {paths}');
    files = changedSince(ref, tree, 'selector');
    if (!files.length) fail(`test selector: no path changed since ${JSON.stringify(ref)}`);
    runCwd = tree;
    command = withPaths(declared.command, files);
  } else {
    if (!['full', 'timing'].includes(kind) || args.length > 1) fail(`test: unrecognized arguments (${usage().split('\n').find((l) => /^ {2}test /.test(l)).trim()})`);
    const tree = at ? at.tree : topOf();
    runCwd = tree; // the template is read from the tree root, so it runs there
    const template = verificationCommands(tree, true)[kind];
    if (!template) fail(kind === 'timing' ? 'test timing: no timing command is configured: docs/agents/verification.md holds no backtick span under `## Timing command`' : `test ${kind}: no ${kind} command is configured in docs/agents/verification.md`);
    command = template;
  }
  // The test slot is taken after every refusal and before any read of the tree or the trace, so the wait lands in no field of
  // the run record (ADR 0291, INV-0212).
  const slot = await acquireSlot(cwd, { kind: 'test', tree: at ? at.tree : topOf() });
  // A refusal after the slot is held, such as checkRun's, frees it before it propagates.
  try {
    // The run's digest is checked before the run record is written (ADR 0328), so an outside edit is reported before the append.
    if (at) checkRun(at.runRoot);
    const [sha, tree0] = at ? treeState(at.tree) : [];
    const hash0 = at ? treeHash(at.tree) : 'unknown';
    const dir = at ? relDir(at.tree, runCwd) : undefined;
    const reused = at && hash0 !== 'unknown' && kind !== 'timing' ? reusablePass(at.runRoot, { kind, files, command, dir, hash: hash0 }) : null;
    if (reused) {
      // The pass record's timestamp is read back from the run trace, so it prints through `printable` (INV-0216).
      process.stdout.write(`test: passed at ${hash0} by ${printable(reused)}\n`);
      if (!appendTrace(at.runRoot, { slice: at.slice, kind: 'run', id: newRunId(), run: kind, outcome: 'pass', sha, state: tree0, files, ms: 0, command, dir, hash: hash0, ...marks })) {
        process.stderr.write('test: the run record could not be written to the run trace\n');
      }
      slot.release();
      process.exit(0);
    }
    // The watcher exists before the command does and starts it: when this process is interrupted or dies by any signal, even
    // SIGKILL, the watcher's channel closes and it ends the command's group (the process tree on Windows). A verb killed before
    // the watcher starts the command leaves nothing to end.
    // The slot's record names each command's group, so on POSIX a command that outlives this verb keeps the slot until its group
    // is empty; on Windows the verb's pid alone holds it, so an interrupt frees it.
    // The run's start record: written once the slot is held and the reuse lookup has found no pass, before the command exists, so a
    // reader sees a run that is under way (ADR 0316, INV-0212).
    const runId = newRunId();
    if (at) {
      const started = procStart(process.pid);
      appendTrace(at.runRoot, { slice: at.slice, kind: 'start', id: runId, run: kind, pid: process.pid, boot: Math.round(bootStamp()), ...(started === null ? {} : { procStart: started }) });
    }
    const sup = superviseRuns(['inherit', 'inherit', 'inherit'], 'SIGTERM', { onStart: slot.setGroup });
    // An interrupt ends the run the way a SIGKILL of the verb does: the closed channel makes the watcher end the command.
    const stop = (sig) => () => {
      sup.detach();
      if (process.platform === 'win32') slot.release();
      process.exit(128 + require('os').constants.signals[sig]);
    };
    for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, stop(sig));
    const started = performance.now();
    // The command's output is teed through the watcher: the caller sees it live and a failing run keeps its Output tail.
    // Where SUPERDEV_STEER_FILE is set, the watcher also ends the command's group once a stop entry stands in that file.
    const steerFile = process.env.SUPERDEV_STEER_FILE ? path.resolve(drivePath(process.env.SUPERDEV_STEER_FILE)) : undefined;
    sup.run(command, runCwd, false, true, steerFile).then(({ code, signal, error, tail, stopped }) => {
      const ms = Math.round(performance.now() - started);
      sup.stop();
      if (stopped) {
        // Whatever the runner returned after trapping the signal, no run record is written: the start reads `ended unrecorded`.
        // As after an interrupt, a group that outlives the watcher's repeated signal keeps the slot on POSIX; Windows frees it.
        if (process.platform === 'win32') slot.release();
        process.stderr.write('test: the run was ended by a stop; no run is recorded\n');
        process.exit(1);
      }
      if (error) {
        slot.release();
        process.stderr.write(`test: cannot run sh: ${error}\n`);
        process.exit(127);
      }
      if (signal) {
        process.stderr.write(`test: the command ended by ${signal}; no run is recorded\n`);
        process.exit(128 + require('os').constants.signals[signal]);
      }
      // The timing kind's own run time, from the command's start, so the slot wait reaches it no more than the run record.
      if (kind === 'timing') process.stderr.write(`test: timing ran ${ms} ms\n`);
      if (at) {
        const [sha1, tree1] = treeState(at.tree);
        // The commit and tree state the command ran against, judged at the run's two ends alone: a moved HEAD or a dirty tree at
        // either end is `dirty`. A change made and undone between the ends shows in neither (INV-0235).
        const tree = sha1 !== sha || tree0 === 'dirty' || tree1 === 'dirty' ? 'dirty' : tree0 === 'unknown' || tree1 === 'unknown' ? 'unknown' : 'clean';
        const outcome = code === 0 ? 'pass' : 'fail';
        // The tree hash the run record holds matches a later run only where the tree held still from start to end.
        const hash1 = treeHash(at.tree);
        const hash = hash0 === 'unknown' || hash1 === 'unknown' ? 'unknown' : hash0 !== hash1 || sha1 !== sha ? '-' : hash0;
        // A failing run's Output tail is written before its record, so the record's `tail` names a file that exists.
        const tailMark = outcome === 'fail' && tail !== undefined ? writeTail(at.runRoot, runId, Buffer.from(tail, 'base64')) : null;
        if (!appendTrace(at.runRoot, { slice: at.slice, kind: 'run', id: runId, run: kind, outcome, sha, state: tree, files, ms, command, dir, hash, ...marks, ...(tailMark ? { tail: tailMark } : {}) })) {
          process.stderr.write('test: the run record could not be written to the run trace\n');
        }
        // A failing run whose slice keeps a progress log asks for one line there; slice `scope` and a slice with no log get none.
        const log = path.join(at.runRoot, 'reports', at.slice, 'progress.md');
        if (tailMark && at.slice !== 'scope' && fs.existsSync(log)) {
          // The agent reads both paths back, so each prints through `readBack` (INV-0216).
          process.stdout.write(`test: failed; append one line to ${readBack(log)} saying what failed and what you try next (output tail: ${readBack(path.join(at.runRoot, tailMark))})\n`);
        }
      }
      slot.release();
      process.exit(code);
    });
  } catch (e) {
    slot.release();
    throw e;
  }
}

module.exports = { verbTest };
