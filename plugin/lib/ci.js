'use strict';

// ci.js: the `ci` verb, a commit's check status judged against the **Named check**s the `## CI` section of that commit's
// `docs/agents/verification.md` lists (ADR 0255, INV-0191), and its `--wait` form, the one bounded wait on those checks
// through a code-host read script (ADR 0280, INV-0192). Under `--every` both forms judge every check a read reports
// instead, reading no `## CI` section (ADR 0296). It reads and writes nothing of a run.

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { fail } = require('./refusal.js');
const { drivePath } = require('./drive-path.js');
const { endRun } = require('./run-supervision.js');
const { resolveCommit, fileAt } = require('./git-spawn.js');
const { takeOption, takeRootOption } = require('./options.js');
const { namedChecksOf } = require('./verification.js');
const { printable, printableLines, visible } = require('./printable.js');

// The exit status of each **CI verdict**. A usage refusal exits 1.
const EXIT = { green: 0, 'cannot-judge': 2, 'not-green': 3, failed: 4 };
const FAILED = new Set(['failure', 'error', 'timed_out', 'cancelled', 'action_required', 'startup_failure']);
const FINISHED = new Set(['skipped', 'neutral', 'stale', 'warning']);

// One named check's standing from the states its input lines carry: green only when every line reads success; failed when
// any line fails; pending when a line reads any other state, or none exists; finished-not-green otherwise.
function judge(reports) {
  if (!reports.length) return { kind: 'pending', state: 'missing' };
  const failed = reports.find((r) => FAILED.has(r.state));
  if (failed) return { kind: 'failed', ...failed };
  const pending = reports.find((r) => r.state !== 'success' && !FINISHED.has(r.state));
  if (pending) return { kind: 'pending', ...pending };
  const finished = reports.find((r) => FINISHED.has(r.state));
  return finished ? { kind: 'finished', ...finished } : { kind: 'green' };
}

// Takes the valueless `--every` flag out of `args`; true where it was there.
function takeEvery(args) {
  const i = args.indexOf('--every');
  if (i < 0) return false;
  args.splice(i, 1);
  return true;
}

// `ci --sha <sha> [--every] [--root <path>]`: stdin holds `name<TAB>state[<TAB>link]` lines. Prints `ci: <verdict> <sha>`, with `(no check report read)` after it where no
// input line holds a name and a state, then one
// `<pending|finished|failed><TAB><name><TAB><state>[<TAB><link>]` line per named check that is not green, or under
// `--every` per reported check that is not green, and sets the verdict's exit status.
function verbCi(cwd, args, input) {
  const sha = takeOption(args, '--sha', 'ci: ', (v) => v === '--root');
  const root = takeRootOption(args, 'ci: ');
  const every = takeEvery(args);
  if (!sha) fail('ci needs --sha <sha>');
  if (args.includes('--grace')) fail('ci: --grace needs --wait');
  if (args.includes('--read')) fail('ci: --read needs --wait');
  if (args.length) fail(`ci: unrecognized argument "${args[0]}"`);
  const repo = root ? path.resolve(cwd, root) : cwd;
  printJudgment(ciJudgment(repo, sha, input, every));
}

// Prints a judgment as the plain verb does, its verdict line then one line per named check that is not green, and sets its exit status.
// A check's name, state, and link are the host's or the commit's text, so each field prints through `visible`
// (INV-0216), field by field, which keeps the tabs between them. The reason is free text and prints through `printable`.
function printJudgment(judged) {
  console.log(printable(`ci: ${judged.kind} ${visible(judged.at)}${judged.reason ? ' ' + judged.reason : ''}`));
  process.exitCode = EXIT[judged.kind];
  for (const s of judged.standing) console.log([s.kind, s.name, s.state, ...(s.link ? [s.link] : [])].map(visible).join('\t'));
}

// The exit status of a wait that ended on failed reads, and of a wait a signal stopped.
const READ_FAILED_EXIT = 5;
const STOPPED_EXIT = 6;
const INTERVAL_MS = 30000;
const READ_MAX_MS = 120000;
const READ_MIN_MS = 10000;
const FAILED_READS_CAP = 3;

// One read: the script text, its `<sha>` placeholders already filled, run by `sh` as the leader of its own process
// group, so `stop` ends the read and every child it started, and does nothing once the read closed. A read past
// `boundMs` is ended the same way. Returns `{ promise, stop }`, `promise` resolving `{ ok, out, err }`: `ok` only for a
// read that exited 0 on its own. Its output is buffered whole: a check report runs to a few lines per check.
function runRead(script, cwd, boundMs) {
  let child;
  try {
    child = spawn('sh', ['-c', script], { cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  } catch (e) {
    return { promise: Promise.resolve({ ok: false, out: '', err: `the read could not start: ${e.message}` }), stop: () => {} };
  }
  let out = '';
  let err = '';
  let killed = false;
  let closed = false;
  const stop = () => { if (!closed) { killed = true; endRun(child.pid); } };
  const promise = new Promise((resolve) => {
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    const timer = setTimeout(stop, boundMs);
    child.on('error', (e) => { err += `the read could not start: ${e.message}\n`; });
    child.on('close', (code, signal) => {
      closed = true;
      clearTimeout(timer);
      if (killed) err += `the read was ended at its ${Math.round(boundMs / 1000)} s bound\n`;
      else if (code !== 0) err += err ? '' : `the read exited ${signal || code}\n`;
      resolve({ ok: !killed && code === 0, out, err });
    });
  });
  return { promise, stop };
}

// `ci --sha <sha> [--every] --wait --read <script> [--timeout <s>] [--grace <s>] [--root <path>]`: re-runs the read script every 30 s
// and judges each read like the plain verb, ending at the first green, failed, or cannot-judge verdict, as soon as no
// named check is pending or missing, or with one final read at the deadline (default 3600 s). Under `--every` it ends
// only once no reported check is pending, a failed check beside a pending one included. Three failed reads in a row exit 5 on a
// `ci: read-failed <sha>` line with that read's stderr; SIGTERM, SIGINT, or SIGHUP ends the running read's process
// group, prints `ci: stopped <sha>`, and exits 6. Reads no stdin.
// `--grace <s>`, under `--every` alone, runs from the start of the wait inside the deadline: a successful read started
// before it is over does not end the wait for having nothing pending, except the final read (ADR 0366). With it, a failed
// final read exits 5 on the `ci: read-failed <sha>` line, unless the last successful read held a pending check.
async function verbCiWait(cwd, args) {
  const sha = takeOption(args, '--sha', 'ci: ', (v) => v === '--root');
  const root = takeRootOption(args, 'ci: ');
  const readPath = takeOption(args, '--read', 'ci: ');
  const timeoutText = takeOption(args, '--timeout', 'ci: ');
  const graceText = takeOption(args, '--grace', 'ci: ');
  const every = takeEvery(args);
  const wi = args.indexOf('--wait');
  if (wi >= 0) args.splice(wi, 1);
  if (!sha) fail('ci needs --sha <sha>');
  if (!readPath) fail('ci: --wait needs --read <script>');
  if (args.length) fail(`ci: unrecognized argument "${args[0]}"`);
  if (timeoutText !== undefined && !/^[1-9][0-9]*$/.test(timeoutText)) fail(`ci: --timeout needs a positive whole number of seconds, not "${timeoutText}"`);
  if (graceText !== undefined && !every) fail('ci: --grace needs --every');
  if (graceText !== undefined && !/^[1-9][0-9]*$/.test(graceText)) fail(`ci: --grace needs a positive whole number of seconds, not "${graceText}"`);
  let scriptText;
  try { scriptText = fs.readFileSync(path.resolve(cwd, drivePath(readPath)), 'utf8'); } catch (e) { fail(`ci: --read "${readPath}" cannot be read (${e.code || e.message})`); }
  const repo = root ? path.resolve(cwd, root) : cwd;

  // A head or a configuration that no read can change is judged before the first read.
  const before = ciJudgment(repo, sha, '', every);
  if (before.kind === 'cannot-judge') return printJudgment(before);
  const commit = before.at;
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(commit)) return printJudgment({ ...before, kind: 'cannot-judge', standing: [], reason: `(${visible(sha)} resolves to no full commit)` });
  const script = scriptText.split('<sha>').join(commit);

  let stopRead = null;
  let wake = null;
  let stopped = false;
  const onSignal = () => {
    stopped = true;
    if (stopRead) stopRead();
    if (wake) wake();
  };
  const SIGNALS = ['SIGTERM', 'SIGINT', 'SIGHUP'];
  for (const s of SIGNALS) process.on(s, onSignal);
  try {
    const start = Date.now();
    const deadline = start + Number(timeoutText || 3600) * 1000;
    const graceEnd = start + Number(graceText || 0) * 1000;
    let failedInRow = 0;
    let lastJudged = null;
    let final = false;
    for (;;) {
      const left = deadline - Date.now();
      if (left <= 0) final = true;
      const inGrace = Date.now() < graceEnd;
      const bound = Math.min(READ_MAX_MS, Math.max(READ_MIN_MS, left));
      const running = runRead(script, repo, bound);
      stopRead = running.stop;
      const read = await running.promise;
      stopRead = null;
      if (stopped) break;
      if (read.ok) {
        failedInRow = 0;
        const judged = ciJudgment(repo, commit, read.out, every);
        lastJudged = judged;
        const pending = judged.standing.some((s) => s.kind === 'pending');
        const settled = every ? !pending && !inGrace : judged.kind !== 'not-green' || !pending;
        if (settled || final) return printJudgment(judged);
      } else {
        failedInRow += 1;
        const sawPending = lastJudged && lastJudged.standing.some((s) => s.kind === 'pending');
        if (failedInRow >= FAILED_READS_CAP || (final && graceText && !sawPending)) {
          console.log(`ci: read-failed ${commit}`);
          if (read.err.trim()) console.log(printableLines(read.err).trimEnd());
          process.exitCode = READ_FAILED_EXIT;
          return;
        }
        if (final && lastJudged) return printJudgment(lastJudged);
        if (final) {
          // No check report was read at all: the verdict names that, and the read's stderr says why.
          printJudgment(ciJudgment(repo, commit, '', every));
          if (read.err.trim()) console.log(printableLines(read.err).trimEnd());
          return;
        }
      }
      const remaining = deadline - Date.now();
      const pause = Math.min(INTERVAL_MS, remaining);
      if (pause >= remaining) final = true;
      await new Promise((resolve) => {
        const t = setTimeout(resolve, pause);
        wake = () => { clearTimeout(t); resolve(); };
      });
      wake = null;
      if (stopped) break;
    }
    console.log(`ci: stopped ${commit}`);
    process.exitCode = STOPPED_EXIT;
  } finally {
    for (const s of SIGNALS) process.removeListener(s, onSignal);
  }
}

// The check reports `input` holds: one `{ name, state, link }` per `name<TAB>state[<TAB>link]` line with a name and a
// state, the state lower-cased.
function reportsOf(input) {
  const reports = [];
  for (const line of String(input || '').split('\n')) {
    const fields = line.replace(/\r$/, '').split('\t');
    if (fields.length < 2) continue;
    const name = fields[0].trim();
    const state = fields[1].trim().toLowerCase();
    if (name && state) reports.push({ name, state, link: (fields[2] || '').trim() });
  }
  return reports;
}

// The judgment of the check-status `input` lines (`name<TAB>state[<TAB>link]`) for commit `sha` in `repo`, against the named
// checks of that commit's `## CI` section: `{ kind, at, reason, standing, malformed }`, `kind` one of the **CI verdict**s, `at` the
// resolved commit (`sha` as given where it resolves to none), `standing` the named checks that are not green, `checks` every
// judged check with its reports as `{ name, reports }`, and `malformed` true where the section holds both `none` and a name. Under `every` no section is read: each distinct check name the
// input reports is judged, in the order it first appears, so none is missing, and an input with no such line is green.
function ciJudgment(repo, sha, input, every) {
  const verdict = (kind, at, reason, malformed) => ({ kind, at, reason, standing: [], checks: [], malformed: Boolean(malformed) });
  const commit = resolveCommit(sha, repo);
  if (!commit) return verdict('cannot-judge', sha, `(${visible(sha)} resolves to no commit)`);
  const reported = reportsOf(input);
  let names;
  if (every) {
    names = [...new Set(reported.map((r) => r.name))];
  } else {
    const text = fileAt(commit, 'docs/agents/verification.md', repo);
    if (text === null) return verdict('cannot-judge', commit, '(git cannot read docs/agents/verification.md at that commit)');
    const checks = namedChecksOf(text);
    if (checks.state === 'malformed') return verdict('cannot-judge', commit, '(## CI holds both none and a check name)', true);
    if (checks.state === 'none') return verdict('cannot-judge', commit, '(no named checks at that commit)');
    names = checks.names;
  }
  const byName = new Map(names.map((n) => [n, []]));
  for (const r of reported) {
    const reports = byName.get(r.name);
    if (reports) reports.push({ state: r.state, link: r.link });
  }
  const standing = names.map((name) => ({ name, ...judge(byName.get(name)) })).filter((s) => s.kind !== 'green');
  const name = standing.some((s) => s.kind === 'failed') ? 'failed' : standing.length ? 'not-green' : 'green';
  // No `name<TAB>state` line at all is a read that delivered nothing: named as such, not green against named checks and
  // green under `every`, which then has no check to judge.
  return { ...verdict(name, commit, reported.length ? '' : '(no check report read)'), standing, checks: names.map((n) => ({ name: n, reports: byName.get(n) })) };
}

module.exports = { verbCi, verbCiWait, ciJudgment };
