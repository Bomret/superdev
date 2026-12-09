'use strict';

// test-verb.js: the `test` verb, which runs a test command under supervision and appends the run line the command's own exit status makes (ADR 0127, INV-0117).

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { gitSpawn } = require('./git-spawn.js');
const { verificationCommands, completeSelector } = require('./verification.js');
const { appendTrace, readTrace, encodePaths, traceField } = require('./trace-log.js');
const { checkRun } = require('./run-check.js');
const { superviseRuns } = require('./run-supervision.js');
const { drivePath } = require('./drive-path.js');
const { acquireSlot, bootStamp, procStart } = require('./test-slots.js');
const { treeHash } = require('./tree-hash.js');
const { usage } = require('./usage.js');

// The newest tails a run root keeps (`<run-root>/tails/`).
const TAILS_KEPT = 20;

// A run id unique per run and per machine, fixed-width in its time so ids sort oldest first: nine base-36 digits of the start
// in milliseconds, the verb's pid, and four random hex digits. Safe in a file name and in a trace field.
const newRunId = () => `${Date.now().toString(36).padStart(9, '0')}-${process.pid}-${require('crypto').randomBytes(2).toString('hex')}`;

// Writes a failing run's Output tail to `<runRoot>/tails/<id>.log` and deletes all but the newest TAILS_KEPT. Returns the
// run-root-relative path, or null where the write failed: the run line is then written without the mark and nothing else changes.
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
function sinceRef(rest, top, verb = 'path') {
  const at = rest.indexOf('--since');
  if (at < 0) return undefined;
  if (at > 0) fail(`test ${verb}: --since takes no paths beside its ref`);
  const ref = rest[1];
  if (ref === undefined || ref === '--' || ref === '') fail(`test ${verb}: --since needs a ref`);
  if (ref.startsWith('-')) fail(`test ${verb}: the ref ${JSON.stringify(ref)} starts with a dash`);
  if (rest.length > 2) fail(`test ${verb}: --since takes no paths beside its ref`);
  if (gitSpawn(['rev-parse', '--verify', '--quiet', '--end-of-options', ref + '^{commit}'], top).status !== 0) fail(`test ${verb}: git cannot resolve ${JSON.stringify(ref)} to a commit`);
  return ref;
}

// Every path changed since `ref`, relative to the tree root `top`: committed and uncommitted changes against the working tree,
// plus untracked files git does not ignore, each read NUL-separated so any file name survives.
function changedSince(ref, top, verb = 'path') {
  const diff = gitSpawn(['-c', 'diff.relative=false', '-c', 'core.quotePath=false', 'diff', '--name-only', '--no-renames', '-z', ref, '--'], top);
  const others = gitSpawn(['ls-files', '--others', '--exclude-standard', '-z'], top);
  if (diff.status !== 0 || others.status !== 0) fail(`test ${verb}: git could not list the paths changed since ${JSON.stringify(ref)}`);
  return [...new Set((diff.stdout + others.stdout).split('\0').filter(Boolean))];
}

// The timestamp of the run `scope.js test` may reuse, or null: the latest `run` line of the trace at `traceFile` with the key's kind,
// test files, command, directory, and tree hash, where it passed (a reuse line names its own timestamp) and no later `run` line, at any hash,
// is a failing run of those files or a failing full run. A line without the hash field, or with `-` or `unknown` for it, matches no pass.
function reusablePass(traceFile, key) {
  let all;
  try { all = readTrace(fs.readFileSync(traceFile, 'utf8')).filter((e) => e.kind === 'run'); } catch { return null; }
  const files = traceField(key.files);
  const same = (e) => e.fields[0] === key.kind && e.fields[4] === files && e.fields[6] === traceField(key.command) && e.fields[7] === traceField(key.dir);
  const events = all.filter((e) => e.fields[8] === key.hash);
  const at = events.findLastIndex(same);
  if (at < 0 || events[at].fields[1] !== 'pass') return null;
  const passLine = events[at];
  const failed = all.slice(all.indexOf(passLine) + 1).some((e) => e.fields[1] === 'fail' && (e.fields[0] === 'full' || e.fields[4] === files));
  // A reuse line names the run it matched, so a chain of reuses points at the run that ran.
  return failed ? null : (passLine.fields.slice(9).find((f) => f.startsWith('reused=')) || '').replace(/^reused=/, '') || passLine.ts;
}

// `test full|timing`, `test selector --since <ref>`, `test path <file>… -- <command>`: runs a test command under `sh`, streaming its output,
// and appends one `run` line carrying the command's own exit status (an Observed run), its duration in milliseconds, and its command as run. The run root, slice, commit, and
// tree state are read when the run starts; the line is written when the command finishes, `dirty` when HEAD moved, the tree
// was dirty at either end, or the trace recorded a change to the slice's files during the run. No option sets a field.
// The line also records the tree hash (`treeHash`); where the latest run of the same kind, files, command, and directory at that hash passed
// and no failing run followed it, a kind other than `timing` runs nothing and writes a `reused=` pass line instead (ADR 0315, INV-0235).
// The command's stdout and stderr are teed through the watcher (`superviseRuns`): each still reaches the caller's own descriptors live,
// and a failing run inside a run tree writes the last 200 lines, at most 64 KiB, of the combined output to `<run-root>/tails/<run id>.log`
// (the Output tail, INV-0240: outside `reports/` and every tree, so it is never pushed and never moves the tree hash), keeps the newest 20
// tails, and ends its `run` line with `tail=tails/<run id>.log`. A reused pass, a pass, and a run outside every run tree write none.
// Where the located slice's `<run-root>/reports/<slice>/progress.md` exists, a failing run's last stdout line names that log and the
// tail and asks for one line, what failed and what the agent tries next; slice `scope` and a slice with no log get none (ADR 0316).
// Inside a run tree, a run that executes its command first appends a `run-start <run id> <kind> <pid> <boot stamp> [<process start>]` line (once the slot is
// held and the reuse lookup found no pass, so a waiting run and a reused pass write none), and its `run` line carries `start=<run id>`
// (`run-starts.js` reads the pair as running, ended, or ended unrecorded, ADR 0316).
// Where `SUPERDEV_STEER_FILE` is set, the watcher polls that file about once a second while the command runs; a stop entry in it
// ends the command's group like an interrupt (the signal repeats on the group until it is empty, and a group that outlives that keeps the
// slot on POSIX), and the verb prints that the run was ended by a stop, writes no line whatever the
// runner returned, and exits 1 (the start reads `ended unrecorded`, so reuse and red evidence are untouched, ADR 0316).
// A command ended by a signal, or a verb killed first, writes no line, and a verb that is killed or interrupted
// has its command's process group sent SIGTERM by the watcher, whatever ended the verb (`taskkill /t /f` on Windows), so a
// runner that ignores SIGTERM can outlive the verb. The watcher keeps relaying the command's output to the caller until the last
// process holding the pipes closes them, after a normal end of the verb as after a dead one, so a process that outlives the verb
// never meets a broken pipe the watcher chose.
// `test path <file>… -- <command>` runs the command as given, from the current directory, against the test files its caller names,
// and classifies nothing (ADR 0227). The line records the files (`encodePaths`) and the command as typed, which the run state
// carries to the remote, so a secret belongs in the environment. Outside every run tree the command runs and nothing is written.
// simplicity: a command that changes its own process group escapes the group kill; upgrade: a cgroup or subreaper if one bites.
async function verbTest(cwd, args) {
  const { locateStrict, treeState, relDir, isTestPath } = require('./run-tree.js');
  let kind = args[0];
  // The file run and the full run are the two test commands (ADR 0313): a focused or whole-repo run is refused before any slot,
  // read, or line.
  if (kind === 'focused' || kind === 'whole') fail(`test ${kind}: refused; \`test path <file>… -- <command>\` runs the test files a change names and \`test full\` runs the full command`);
  let command;
  let files = [];
  // `since=<ref>` ends the run line of `test path --since`, whose files are every changed test-path file, helpers included: no file run named them.
  const marks = [];
  const at = locateStrict(path.join(cwd, 'x'));
  let runCwd = cwd;
  // The tree a configured kind runs in outside every run tree: the repository's, else the cwd.
  const topOf = () => {
    const top = gitSpawn(['rev-parse', '--show-toplevel'], cwd);
    return top.status === 0 ? top.stdout.trim() : cwd;
  };
  const form = 'test path <file>… -- <command>';
  if (kind === '--') fail(`test --: names no test file; use \`${form}\``);
  if (kind === 'path') {
    const sep = args.indexOf('--');
    if (sep < 0) fail(`test path: needs \`--\` before the command (${form})`);
    files = args.slice(1, sep);
    const words = args.slice(sep + 1);
    const top = topOf();
    const ref = sinceRef(files, top);
    if (!files.length) fail(`test path: needs at least one test file (${form})`);
    if (files.includes('')) fail('test path: an empty file argument names no file');
    if (!words.length || (words.length === 1 && !words[0].trim())) fail(`test path: needs a command after \`--\` (${form})`);
    command = words.length === 1 ? words[0] : words.map(shellWord).join(' ');
    if (ref !== undefined) {
      marks.push(`since=${ref}`);
      // The changed test-path files that exist at the tip, as the cwd reaches them, appended to the command.
      files = changedSince(ref, top)
        .filter((p) => isTestPath(top, p) && fs.existsSync(path.join(top, p)))
        .map((p) => path.relative(cwd, path.join(top, p)).split(path.sep).join('/'));
      if (!files.length) fail(`test path: no test file changed since ${JSON.stringify(ref)}`);
      command += ' ' + files.map(shellWord).join(' ');
    }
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
  // the run line (ADR 0291, INV-0212).
  const slot = await acquireSlot(cwd, { kind: 'test', tree: at ? at.tree : topOf() });
  // A refusal after the slot is held, such as checkRun's, frees it before it propagates.
  try {
    // The run's digest is checked before the run line is written (ADR 0227); the check may append a `tamper` line, so it comes first.
    if (at) checkRun(at.runRoot);
    const [sha, tree0] = at ? treeState(at.tree) : [];
    const hash0 = at ? treeHash(at.tree) : 'unknown';
    // Where the trace ends now: a file change it records for this slice past this point happened during the run.
    const traceFile = at && path.join(at.runRoot, 'trace.log');
    const reused = at && hash0 !== 'unknown' && kind !== 'timing' ? reusablePass(traceFile, { kind, files: encodePaths(files), command, dir: relDir(at.tree, runCwd), hash: hash0 }) : null;
    if (reused) {
      process.stdout.write(`test: passed at ${hash0} by ${reused}\n`);
      if (!appendTrace(at.runRoot, { slice: at.slice, kind: 'run', fields: [kind, 'pass', sha, tree0, encodePaths(files), '0', command, relDir(at.tree, runCwd), hash0, `reused=${reused}`, ...marks] })) {
        process.stderr.write('test: the run line could not be written to the run trace\n');
      }
      slot.release();
      process.exit(0);
    }
    let traceMark = 0;
    try { if (at) traceMark = fs.statSync(traceFile).size; } catch { /* no trace yet: from its start */ }
    // The watcher exists before the command does and starts it: when this process is interrupted or dies by any signal, even
    // SIGKILL, the watcher's channel closes and it ends the command's group (the process tree on Windows). A verb killed before
    // the watcher starts the command leaves nothing to end.
    // The slot's record names each command's group, so on POSIX a command that outlives this verb keeps the slot until its group
    // is empty; on Windows the verb's pid alone holds it, so an interrupt frees it.
    // The run's start line: written once the slot is held and the reuse lookup has found no pass, before the command exists, so a
    // reader sees a run that is under way (ADR 0316, INV-0212).
    const runId = newRunId();
    if (at) {
      const started = procStart(process.pid);
      appendTrace(at.runRoot, { slice: at.slice, kind: 'run-start', fields: [runId, kind, String(process.pid), String(Math.round(bootStamp())), ...(started === null ? [] : [String(started)])] });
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
      const ms = String(Math.round(performance.now() - started));
      sup.stop();
      if (stopped) {
        // Whatever the runner returned after trapping the signal, no run line is written: the start reads `ended unrecorded`.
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
      // The timing kind's own run time, from the command's start, so the slot wait reaches it no more than the run line.
      if (kind === 'timing') process.stderr.write(`test: timing ran ${ms} ms\n`);
      if (at) {
        const [sha1, tree1] = treeState(at.tree);
        // An edit the trace recorded for this slice during the run changed the tree, even one undone
        // before the end. simplicity: a change no hook records (another process writing the tree) shows only at the two ends.
        let changed = false;
        try {
          changed = readTrace(fs.readFileSync(traceFile).subarray(traceMark).toString('utf8'))
            .some((e) => e.slice === at.slice && e.kind === 'edit');
        } catch { /* no trace: nothing recorded */ }
        // The commit and tree state the command ran against: a moved HEAD, a dirty tree at either end, or a recorded change
        // during the run is `dirty`.
        const tree = sha1 !== sha || tree0 === 'dirty' || tree1 === 'dirty' || changed ? 'dirty' : tree0 === 'unknown' || tree1 === 'unknown' ? 'unknown' : 'clean';
        const outcome = code === 0 ? 'pass' : 'fail';
        // The tree hash the run line records matches a later run only where the tree held still from start to end.
        const hash1 = treeHash(at.tree);
        const hash = hash0 === 'unknown' || hash1 === 'unknown' ? 'unknown' : hash0 !== hash1 || sha1 !== sha || changed ? '-' : hash0;
        // A failing run's Output tail is written before its line, so the line's `tail=` mark names a file that exists.
        const tailMark = outcome === 'fail' && tail !== undefined ? writeTail(at.runRoot, runId, Buffer.from(tail, 'base64')) : null;
        if (!appendTrace(at.runRoot, { slice: at.slice, kind: 'run', fields: [kind, outcome, sha, tree, encodePaths(files), ms, command, relDir(at.tree, runCwd), hash, ...marks, `start=${runId}`, ...(tailMark ? [`tail=${tailMark}`] : [])] })) {
          process.stderr.write('test: the run line could not be written to the run trace\n');
        }
        // A failing run whose slice keeps a progress log asks for one line there; slice `scope` and a slice with no log get none.
        const log = path.join(at.runRoot, 'reports', at.slice, 'progress.md');
        if (tailMark && at.slice !== 'scope' && fs.existsSync(log)) {
          process.stdout.write(`test: failed; append one line to ${log} saying what failed and what you try next (output tail: ${path.join(at.runRoot, tailMark)})\n`);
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
