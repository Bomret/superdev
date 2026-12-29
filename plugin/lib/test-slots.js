'use strict';

// test-slots.js: the repository's pool of Test slots, which the `test` and `prepare` verbs hold while their command runs (ADR 0291, INV-0212).

const fs = require('fs');
const { spawnSync } = require('child_process');
const os = require('os');
const path = require('path');
const { gitSpawn } = require('./git-spawn.js');
const { drivePath } = require('./drive-path.js');
const { operatorCount } = require('./operator-config.js');
const { visible } = require('./printable.js');

const POLL_MS = 200;
const GRACE_MS = 10000; // a slot directory with no record, or a record that does not parse, is a claim still being written until then
const BOOT_MARGIN_MS = 600000; // two boot stamps closer than this name one boot: a wall-clock step moves a stamp by that much at most
const RECORD = 'record.json';

const bootStamp = () => Date.now() - os.uptime() * 1000;
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
// The start time of process `pid` in epoch milliseconds, whole seconds, read through `ps`, or null where `ps` cannot say (Windows, a gone pid).
function procStart(pid) {
  if (process.platform === 'win32') return null;
  const r = spawnSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C', TZ: 'UTC' }, timeout: 5000 });
  const t = r.status === 0 && r.stdout.trim() ? Date.parse(`${r.stdout.trim()} UTC`) : NaN;
  return Number.isFinite(t) ? t : null;
}
// Whether a process read to start at `now` (epoch ms, null where unread) is the one recorded to start at `recorded`: true where either start is unknown, since nothing then shows a reuse.
// The tolerance is `BOOT_MARGIN_MS`: on Linux `ps` derives a start from the boot time, so a wall-clock step moves it by that much at most.
const sameStart = (now, recorded) => !Number.isFinite(recorded) || now === null || Math.abs(now - recorded) <= BOOT_MARGIN_MS;
const sameProcess = (pid, recorded) => sameStart(procStart(pid), recorded);
const groupAlive =(pgid) => process.platform !== 'win32' && pgid > 0 && alive(-pgid);
const olderThanGrace = (p) => { try { return Date.now() - fs.statSync(p).mtimeMs > GRACE_MS; } catch { return false; } };
const parse = (text) => { try { const r = JSON.parse(text); return r && typeof r === 'object' && r.pid > 0 ? r : null; } catch { return null; } };

// The record's holder still holds the slot: a record of this boot whose verb lives, its pid still running the process that started
// at the record's `start`, or, on POSIX, whose command's group still has a member. Windows has no process group, so there the
// verb's pid alone decides.
const held = (r, verdicts) => Math.abs(r.boot - bootStamp()) <= BOOT_MARGIN_MS && (pidHolds(r, verdicts) || groupAlive(r.group));

// Whether the record's pid is alive and still runs the process that started at the record's `start`. `verdicts` keeps the start
// comparison per pid, beside the start it judged, so a waiter reads a live holder's start once; a dead pid drops it, and a start
// `ps` could not read is never kept. A record with no `start`, or a start `ps` cannot read, holds by its pid alone (ADR 0317).
function pidHolds(r, verdicts) {
  if (!alive(r.pid)) {
    verdicts.delete(r.pid);
    return false;
  }
  if (!Number.isFinite(r.start)) return true;
  const kept = verdicts.get(r.pid);
  if (kept && kept.start === r.start) return kept.same;
  const now = procStart(r.pid);
  if (now === null) return true;
  const same = sameStart(now, r.start);
  verdicts.set(r.pid, { start: r.start, same });
  return same;
}

// The pool directory of the repository `cwd` is in, in its git common dir, so every checkout and worktree shares it; null outside a repository.
function poolDir(cwd) {
  const common = gitSpawn(['rev-parse', '--git-common-dir'], cwd, { timeout: 60000, killSignal: 'SIGKILL' });
  if (common.status !== 0) return null;
  return path.join(path.resolve(cwd, drivePath(common.stdout.trim())), 'superdev-test-slots');
}

// Frees slot `dir` when it is stale, so the next claim can take it; reports the holder that keeps it otherwise. A stale record
// is taken by renaming it to a name of this waiter's own, so one waiter wins it; the slot goes only when the won file is still
// the record this waiter judged, and the file goes back otherwise. A slot with no record past the grace is taken by creating the
// record, which a holder also creates exclusively. `verdicts` is the waiter's kept start comparisons (`pidHolds`).
function judge(dir, verdicts) {
  const file = path.join(dir, RECORD);
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) {
    if (e.code !== 'ENOENT') return { holder: null };
    if (!olderThanGrace(dir)) return { holder: null };
    fs.rmSync(dir, { recursive: true, force: true });
    return { holder: null, freed: true };
  }
  const r = parse(text);
  if (r && held(r, verdicts)) return { holder: r };
  if (!r && !olderThanGrace(file)) return { holder: null };
  const won = `${file}.taken-${process.pid}`;
  try { fs.renameSync(file, won); } catch { return { holder: r }; }
  let same = false;
  try { same = fs.readFileSync(won, 'utf8') === text && (r || olderThanGrace(won)); } catch { return { holder: r }; }
  if (same) {
    fs.rmSync(dir, { recursive: true, force: true });
    return { holder: r, freed: true };
  }
  try { fs.renameSync(won, file); } catch { /* the slot's holder already left */ }
  return { holder: r };
}

// Writes `record` to `file` whole: through a file of this process's own, renamed over it, so no reader sees half a record.
function writeRecord(file, record) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(record));
  fs.renameSync(tmp, file);
}

// Waits for, then holds, one of the repository's test slots. Resolves `{ release, setGroup }`: `setGroup(pgid)` records the
// process group of each command the caller starts, `release()` frees the slot. A waiter prints one stderr line, once, naming the
// run that holds the slot it waits on; a SIGINT, SIGTERM, or SIGHUP ends it at once, holding nothing. Outside a repository, or
// where the pool cannot be written, the caller runs with no slot and one stderr line says so.
async function acquireSlot(cwd, { kind, tree }) {
  const none = { release: () => {}, setGroup: () => {} };
  // Each line names a path, and the waiter's line names another run's record, so it prints through `visible` (INV-0216).
  const say = (line) => process.stderr.write(`${visible(line)}\n`);
  const pool = poolDir(cwd);
  if (!pool) {
    say(`${kind}: not in a git repository; the run takes no test slot`);
    return none;
  }
  try { fs.mkdirSync(pool, { recursive: true }); fs.accessSync(pool, fs.constants.W_OK); } catch (e) {
    say(`${kind}: the test slot pool ${pool} cannot be written (${e.code || e.message}); the run takes no test slot`);
    return none;
  }
  const count = operatorCount(cwd, 'verification', 'testSlots', 1, 1, 64);
  const record = { pid: process.pid, group: null, boot: bootStamp(), start: procStart(process.pid), kind, tree };
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  const onSignal = (sig) => process.exit(128 + os.constants.signals[sig]);
  for (const sig of signals) process.on(sig, onSignal);
  let said = false;
  const verdicts = new Map();
  try {
    for (;;) {
      let shown = null;
      let freed = false;
      for (let n = 1; n <= count; n++) {
        const dir = path.join(pool, String(n));
        const file = path.join(dir, RECORD);
        try {
          fs.mkdirSync(dir);
        } catch (e) {
          if (e.code !== 'EEXIST') throw e;
          const j = judge(dir, verdicts);
          if (j.freed) freed = true;
          else if (!shown) shown = { holder: j.holder, file };
          continue;
        }
        // A waiter that claimed this record-less slot first holds it, and this run waits on.
        try { fs.writeFileSync(file, JSON.stringify(record), { flag: 'wx' }); } catch { continue; }
        const slot = {
          setGroup: (pgid) => { record.group = pgid; try { writeRecord(file, record); } catch { /* the slot is still held by its pid */ } },
          release: () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* already gone */ } },
        };
        return slot;
      }
      if (!said && shown) {
        said = true;
        const h = shown.holder;
        say(`${kind}: waiting for a test slot; held by ${h ? `${h.kind} in ${h.tree} (pid ${h.pid})` : 'a run whose record is not written yet'}, record ${shown.file}`);
      }
      // A slot that judging just freed is claimed at once, with no wait.
      if (!freed) await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
  } catch (e) {
    say(`${kind}: the test slot pool ${pool} cannot be written (${e.code || e.message}); the run takes no test slot`);
    return none;
  } finally {
    for (const sig of signals) process.off(sig, onSignal);
  }
}

module.exports = { acquireSlot, bootStamp, alive, procStart, sameProcess, BOOT_MARGIN_MS };
