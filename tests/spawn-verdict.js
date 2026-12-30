'use strict';

// spawn-verdict.js: `assertSpawnDecided`, `boundFromSamples`, `SPAWN_CEILING_MS`, `VERDICT_WINDOW_MS`, `PROBE_LIFE_S`,
// `spawnDecided`, `shq`, and `withOpenStdin`, each stated below.

const { spawn, spawnSync } = require('node:child_process');

// No verdict (INV-0009, ADR 0086): a spawnSync result ended by its own bound decided nothing.
// Call this right after a bounded spawnSync/execFileSync-style result, before asserting on it —
// a hit bound then fails naming the kill, instead of the assertion that follows misreading
// `status: null` as a behaviour verdict ("the gate did not block", say). Node sets `result.signal`
// whenever the bound killed the child — including a timeout, where `result.error` (ETIMEDOUT) is
// also set — so `signal` is checked first. A launch failure (e.g. ENOENT) carries `result.error`
// with no `signal` AND no `status`: the OS never got as far as running a process to report one, so
// it never started, was never killed, and is reported as its own case. `result.error` alone is not
// enough — a child that exits before draining a payload larger than the pipe buffer reports
// `error: EPIPE` on a run that otherwise completed and set `status` (verified with Node's own
// child_process on this machine: `{status:0, signal:null, error:'EPIPE'}`). A process that
// reported a status started, whatever `error` also carries.
function assertSpawnDecided(result, label) {
  if (result.signal) {
    throw new Error(`${label}: killed by its own bound (${result.signal}) before it could decide`);
  }
  if (result.error && result.status == null) {
    throw new Error(`${label}: spawn never started — ${result.error.message}`);
  }
}

// The bound a bounded spawn runs under, taken from this run rather than fixed (AGENTS.md, ADR 0086): `sample()`
// runs one healthy call of the kind the bound will cut, three times, and the bound is ten times the slowest, never
// below 1000 ms. A healthy call then clears the bound however busy the machine is.
function boundFromSamples(sample) {
  let slowest = 0;
  for (let i = 0; i < 3; i++) {
    const started = Date.now();
    sample(i);
    slowest = Math.max(slowest, Date.now() - started);
  }
  return Math.max(1000, 10 * slowest);
}

// A spawnSync under a qualitative ceiling, passed through `assertSpawnDecided` before the caller reads its output, so a
// hung or killed child fails with a decided verdict instead of hanging the suite (AGENTS.md, ADR 0086). A hung child is
// effectively unbounded, so a loose ceiling still falsifies a hang; a healthy child clears it under any load. Every hang
// guard in tests/ takes `SPAWN_CEILING_MS` with `killSignal: 'SIGKILL'`, set after the caller's options so no caller
// shortens it. The failure message names the call (its command and first two arguments), or the optional `label` where a
// site needs its own.
const SPAWN_CEILING_MS = 120000;
// A verdict window is a wait a case configures to see whether something ends (a leaked child, a hung process), and it is no
// hang guard. It stays a quarter of the ceiling, so a driver that runs three such waits in turn (the verb's end, the
// child's appearance, the child's end) ends inside its `spawnDecided` bound. Every probe child lives `PROBE_LIFE_S`, three
// ceilings: the probe outlives every wait before the verdict, the window, and the driver's own bound, so a child that
// leaks is still alive when the window closes and the case fails, whichever timer fires first. A driver waits for the
// verb through a polled `kill -0` loop of one window, never a bare `wait`, so a leak reaches its own `alive` branch, and
// that branch kills each leaked probe before it prints.
const VERDICT_WINDOW_MS = SPAWN_CEILING_MS / 4;
const PROBE_LIFE_S = (3 * SPAWN_CEILING_MS) / 1000;
function spawnDecided(command, args, opts = {}, label = `${command} ${args.slice(0, 2).join(' ')}`.slice(0, 80)) {
  const result = spawnSync(command, args, { ...opts, timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL' });
  assertSpawnDecided(result, label);
  return result;
}

// One literal `sh` word: single-quoted, so a `$`, a backtick, a quote, or a space in a path (a TMPDIR, a checkout)
// reaches the shell as written. Every helper that puts a path into a `sh -c` command or a shell script goes through it
// (triage #1380).
function shq(s) {
  return `'${String(s).replace(/'/g, `'\\''`)}'`;
}

// One real Node process whose stdin is a pipe nobody writes to or closes, so a verb that reads it first never exits.
// Resolves `{ status, out, err }` on the exit; the ceiling only turns that hang into a failure.
const withOpenStdin = (argv, cwd) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, argv, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (err += d));
  const ceiling = setTimeout(() => child.kill('SIGKILL'), SPAWN_CEILING_MS);
  child.on('error', reject);
  child.on('close', (status, signal) => {
    clearTimeout(ceiling);
    child.stdin.destroy();
    if (signal) reject(new Error(`${argv.slice(1).join(' ')}: still running at the ceiling, stdin open (${signal})`));
    else resolve({ status, out, err });
  });
});

module.exports = { assertSpawnDecided, boundFromSamples, PROBE_LIFE_S, SPAWN_CEILING_MS, VERDICT_WINDOW_MS, spawnDecided, shq, withOpenStdin };
