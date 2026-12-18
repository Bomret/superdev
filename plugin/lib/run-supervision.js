'use strict';

// run-supervision.js: the detached watcher that ends a supervised command's process group when the verb that started it dies (ADR 0150, INV-0153).

const { spawnSync } = require('child_process');

// Ends a run: on POSIX its process group gets `signal`; on Windows `taskkill /pid <pid> /t /f` ends the process and every
// child it started. A run that already exited is no error. This function runs in the watcher process too (as its source text), so it names nothing outside itself
// but `process` and `spawnSync`.
// simplicity: a process whose parent already exited is outside the taskkill tree, and one that changes its own process group
// escapes the POSIX group kill; upgrade: a Windows job object or a POSIX cgroup/subreaper if one bites.
function endRun(pid, { signal = 'SIGKILL' } = {}) {
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(pid), '/t', '/f'], { stdio: 'ignore', windowsHide: true });
    else process.kill(-pid, signal);
  } catch { /* already gone */ }
}

// The watcher's body, run as `node -e` in a detached process with an IPC channel from the supervising verb. It starts each
// requested command as `sh -c` in a group of its own, so the command exists only once the watcher does and a verb killed
// first starts nothing. It reports `{code, signal}` or `{error}`, and sends nothing once the channel is closed. The closed
// channel is the one way a run ends when its verb goes: an interrupted verb closes it and exits, and any other death of the
// verb, SIGKILL included, closes it too. A command message the verb sent is read before the close, so the watcher knows
// every command it started. It reports `{started: <pid>}` as it starts each command. On the close it sends the running command's group the signal the argv names (`test` sends
// SIGTERM, so a runner that traps it finishes its cleanup; `prepare` sends SIGKILL) and repeats that signal on the group
// once the leader is gone until the group is empty (at most 5 s). A teed command's output pipes outlive that: the watcher exits
// only once its last pipe closed, after a dead verb and after the verb's `{release}` message alike, so a process that outlives the
// verb never meets a broken pipe the watcher chose. A command message that names a steering file (`steer`) has the watcher poll it
// about once a second while that command runs, and a stop entry there ends the command's group with the same signal, repeated on the group once the leader is gone until it is empty (at most 5 s) before the watcher reports `stopped`.
// A command message that carries `escalate` (the `child` verb's) has that command's tree ended by `stopTree` below, on a
// `{deadline}` message from the verb and on a dead verb alike; on a deadline the watcher reports `timedOut` once the tree is
// empty. `test` and `prepare` send no `escalate`, so their stop is the one above.
function watchMain() {
  const cp = require('child_process');
  // The Output tail of a teed command (INV-0240's file is written by the verb, never here): the last TAIL_LINES lines, at most
  // TAIL_BYTES bytes, of the command's two pipes in arrival order. New chunks wait in `pend` and join `kept` once 8 KiB have
  // gathered, so a command printing many tiny lines costs amortized linear time; the bound holds again at every `settle`.
  const TAIL_LINES = 200;
  const TAIL_BYTES = 65536;
  function teeTail(child) {
    const fs = require('fs');
    let kept = Buffer.alloc(0);
    let nl = 0; // newlines in `kept`
    let pend = [];
    let pendSize = 0;
    let closed = false;
    let onClose = null;
    let onIdle = null;
    const sinks = [];
    const idle = () => {
      if (!onIdle || sinks.some((s) => s.size)) return;
      const f = onIdle;
      onIdle = null;
      f();
    };
    // The live copy to a caller's descriptor is written asynchronously, so a caller whose reader stalls never blocks the event
    // loop (the `disconnect` of a dead verb still runs). Past 64 KiB waiting, the command's pipe is paused until the queue drains,
    // which backs the command up as a full pipe does. A write that fails other than by a full pipe is dropped: a caller that
    // closed its end loses the live copy and the tail keeps filling.
    const sink = (fd, stream) => {
      const s = { size: 0, push: null };
      const q = [];
      let busy = false;
      let off = 0;
      let gone = false;
      const pump = () => {
        if (busy) return;
        if (!q.length) { s.size = 0; stream.resume(); return idle(); }
        busy = true;
        const b = q[0];
        fs.write(fd, b, off, b.length - off, null, (e, n) => {
          busy = false;
          if (e && e.code === 'EAGAIN') return void setTimeout(pump, 5);
          if (e) { gone = true; q.length = 0; s.size = 0; stream.resume(); return idle(); }
          off += n;
          s.size -= n;
          if (off >= b.length) { q.shift(); off = 0; }
          if (s.size < 65536) stream.resume();
          pump();
        });
      };
      s.push = (c) => {
        if (gone) return;
        q.push(c);
        s.size += c.length;
        if (s.size >= 65536) stream.pause();
        pump();
      };
      sinks.push(s);
      return s;
    };
    const outSink = sink(1, child.stdout);
    const errSink = sink(2, child.stderr);
    const flush = () => {
      if (!pend.length) return;
      const c = Buffer.concat(pend);
      pend = [];
      pendSize = 0;
      kept = kept.length ? Buffer.concat([kept, c]) : c;
      for (let i = c.indexOf(10); i >= 0; i = c.indexOf(10, i + 1)) nl++;
      if (kept.length > TAIL_BYTES) {
        let s = kept.length - TAIL_BYTES;
        while (s < kept.length && (kept[s] & 0xc0) === 0x80) s++; // start on a character boundary
        for (let i = kept.indexOf(10); i >= 0 && i < s; i = kept.indexOf(10, i + 1)) nl--;
        kept = kept.subarray(s);
      }
      while (nl + (kept.length && kept[kept.length - 1] !== 10 ? 1 : 0) > TAIL_LINES) { kept = kept.subarray(kept.indexOf(10) + 1); nl--; }
    };
    const take = (s) => (c) => { s.push(c); pend.push(c); pendSize += c.length; if (pendSize >= 8192) flush(); };
    child.stdout.on('data', take(outSink));
    child.stderr.on('data', take(errSink));
    piped++;
    child.on('close', () => { piped--; closed = true; if (onClose) onClose(); });
    // Calls `done(tailAsBase64)` once the pipes ended, or 250 ms after the leader exited where a process the command left
    // behind holds them open, and once the live copy has drained. The watcher keeps reading the pipes afterwards while a
    // process the command left behind holds them (`piped`), so that process never meets a broken pipe the watcher chose.
    return {
      settle: (done) => {
        let sent = false;
        const fin = () => {
          if (sent) return;
          sent = true;
          clearTimeout(timer);
          flush();
          const go = () => done(kept.toString('base64'));
          if (sinks.some((s) => s.size)) onIdle = go; else go();
        };
        const timer = setTimeout(fin, 250);
        if (closed) fin(); else onClose = fin;
      },
    };
  }
  // A stop entry stands in the steering file `file`: every line is a hint or a stop entry and one is a stop, the line forms of
  // steering.js's `parseEntries` (kept equal to its HINT_RE and STOP_RE by a test), since the watcher names nothing outside itself.
  const HINT_RE = /^(\d+) (\d{4}-\d{2}-\d{2}T\S+Z) hint (\S+) ("(?:[^"\\]|\\.)*")$/;
  const STOP_RE = /^(\d+) (\d{4}-\d{2}-\d{2}T\S+Z) stop$/;
  const stopStands = (file) => {
    let lines;
    try { lines = require('fs').readFileSync(file, 'utf8').split('\n').filter((l) => l !== ''); } catch { return false; }
    let stop = false;
    for (const l of lines) {
      if (STOP_RE.test(l)) { stop = true; continue; }
      const m = HINT_RE.exec(l);
      if (!m) return false;
      try { if (typeof JSON.parse(m[4]) !== 'string') return false; } catch { return false; }
    }
    return stop;
  };
  // The grace a tree's members get to end on SIGTERM before each remaining one gets SIGKILL, and the time SIGKILL then gets.
  const GRACE_MS = 5000;
  const KILL_MS = 5000;
  // Ends the tree of the command whose pid (and group) is `pid`, then calls `done`. On Windows `taskkill /t /f` ends it. On POSIX
  // the tree is the command's group plus every descendant `ps` finds by parent pid now, before any signal, a process in a group or
  // session of its own included: such a descendant's group is ended where it leads one, else the process alone. Each gets
  // SIGTERM, again on each 50 ms poll once the command's leader is gone, and SIGKILL on every poll once GRACE_MS has passed. A pid
  // or group that no longer exists drops out of the set and is signalled no more, so a reused pid is never hit. The SIGKILL phase
  // lasts KILL_MS at most (a process in uninterruptible sleep survives SIGKILL): the survivors are named on stderr and `done` is
  // called, so the stop never waits without limit.
  // simplicity: a process already re-parented to init when the stop begins is no descendant `ps` can find; upgrade: a cgroup or
  // a subreaper if one bites.
  const stopTree = (pid, done) => {
    if (process.platform === 'win32') { endRun(pid); return done(); }
    const ps = cp.spawnSync('ps', ['-A', '-o', 'pid=', '-o', 'ppid=', '-o', 'pgid='], { encoding: 'utf8' });
    const rows = String(ps.stdout || '').trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number)).filter((r) => r.length === 3);
    const kin = new Set([pid]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const [p, pp] of rows) if (kin.has(pp) && !kin.has(p)) { kin.add(p); grew = true; }
    }
    const groups = new Set([pid]);
    const loose = new Set();
    for (const [p, , pg] of rows) {
      if (!kin.has(p) || pg === pid) continue;
      if (kin.has(pg)) groups.add(pg); else loose.add(p);
    }
    let left = [...[...groups].map((g) => ({ group: true, id: g })), ...[...loose].map((p) => ({ group: false, id: p }))];
    const lives = (t) => { try { process.kill(t.group ? -t.id : t.id, 0); return true; } catch { return false; } };
    const hit = (sig) => {
      for (const t of left) {
        if (t.group) endRun(t.id, { signal: sig });
        else { try { process.kill(t.id, sig); } catch { /* already gone */ } }
      }
    };
    const killAt = Date.now() + GRACE_MS;
    const giveUp = killAt + KILL_MS;
    hit('SIGTERM');
    const poll = setInterval(() => {
      left = left.filter(lives);
      if (!left.length) { clearInterval(poll); return done(); }
      if (Date.now() > giveUp) {
        clearInterval(poll);
        process.stderr.write(`child: the stop could not end ${left.map((t) => (t.group ? `process group ${t.id}` : `process ${t.id}`)).join(', ')}\n`);
        return done();
      }
      if (Date.now() > killAt) hit('SIGKILL');
      else if (!run || run.pid !== pid) hit('SIGTERM');
    }, 50);
  };
  const [signal] = process.argv.slice(1);
  let escalate = false; // the last command message asked for `stopTree`
  let run = null;
  let last = null; // the pid (and group) of the last command started, kept after it exits while its group has members
  let dead = false;
  let released = false; // the verb ended normally: nothing is left to end, and the watcher only relays what a survivor still writes
  let piped = 0; // teed commands whose output pipes are still open
  // The watcher ends with its last open pipe: a command's group that outlives the verb keeps its reader until its last writer is gone.
  const finish = () => { if (!piped) process.exit(0); };
  // The callback takes the error of a write to a channel the verb closed before the watcher read the close, which would
  // otherwise crash the watcher before it ends the run.
  const send = (m) => { if (!dead) process.send(m, () => {}); };
  process.on('disconnect', () => {
    dead = true;
    if (released || !last) return finish();
    if (escalate) return stopTree(last, finish);
    if (process.platform === 'win32') { if (run) endRun(last, { signal }); return finish(); }
    // A process the command forks while the signal goes out can join the group after the signal passed it, and a leader
    // that ends on the signal leaves it behind holding the caller's output. The leader may already be gone when the channel
    // closes (it exited on its own just before), so the last command's group decides, not `run`. Once the leader is gone
    // nothing is left to finish a cleanup, so the group gets the signal again until it is empty, for at most 5 s.
    const pid = last;
    endRun(pid, { signal });
    const until = Date.now() + 5000;
    const poll = setInterval(() => {
      let alive = true;
      try { process.kill(-pid, 0); } catch { alive = false; }
      if (alive && !run) endRun(pid, { signal });
      if (!alive || Date.now() > until) { clearInterval(poll); finish(); }
    }, 50);
  });
  process.on('message', (m) => {
    if (dead) return;
    if (m.release) { released = true; return; }
    if (m.end) { if (run) endRun(run.pid); return; }
    // The deadline passed: a command still running has its tree ended, and its exit reports `timedOut` once the tree is empty.
    // A command that already exited reports its own end.
    if (m.deadline) { if (run && !run.timedOut) { run.timedOut = { done: false, then: null }; const t = run.timedOut; stopTree(run.pid, () => { t.done = true; if (t.then) t.then(); }); } return; }
    escalate = Boolean(m.escalate);
    let child;
    try {
      child = cp.spawn('sh', ['-c', m.command], { cwd: m.cwd, stdio: m.tee ? ['inherit', 'pipe', 'pipe'] : 'inherit', detached: true, windowsHide: true });
    } catch (e) { return send({ error: e.code || e.message }); }
    run = child;
    last = child.pid;
    if (child.pid) send({ started: child.pid });
    // A teed run: the watcher reads the command's two output pipes, writes each chunk to the descriptor it came for (the
    // caller's own, which the watcher inherited) and keeps the Output tail. The watcher reads the pipes until the command's
    // group is gone, so a command whose verb died ends by the watcher's signal and never by a broken pipe.
    const tails = m.tee ? teeTail(child) : null;
    // A run told to follow a steering file ends its group with the verb's own signal once a stop entry stands, polled about
    // once a second, and reports `stopped` with its result.
    let stopped = false;
    const poll = m.steer ? setInterval(() => {
      if (stopped || !stopStands(m.steer)) return;
      stopped = true;
      endRun(child.pid, { signal: process.argv[1] });
    }, 1000) : null;
    child.on('error', (e) => { clearInterval(poll); run = null; send({ error: e.code || e.message }); });
    child.on('exit', (code, signal) => {
      clearInterval(poll);
      // A sweep ends what the command left behind in its group, so nothing outlives a run whose worktree goes next.
      if (m.sweep) endRun(child.pid);
      const timedOut = child.timedOut;
      run = null;
      // An empty group takes no late fork, and its id may name an unrelated group once the pid is reused, so nothing signals it later.
      try { process.kill(-child.pid, 0); } catch { if (last === child.pid) last = null; }
      if (timedOut) {
        const told = () => { if (last === child.pid) last = null; send({ code, signal, stopped, timedOut: true }); };
        if (timedOut.done) return told();
        timedOut.then = told;
        return;
      }
      const report = () => { if (tails) tails.settle((tail) => send({ code, signal, tail, stopped })); else send({ code, signal, stopped }); };
      if (!stopped || process.platform === 'win32' || last !== child.pid) return report();
      // A stop ends the group as an interrupt does: with the leader gone the group gets the signal again until it is empty
      // (at most 5 s), and the verb hears of the stop once it is.
      const pid = child.pid;
      const until = Date.now() + 5000;
      endRun(pid, { signal: process.argv[1] });
      const again = setInterval(() => {
        let alive = true;
        try { process.kill(-pid, 0); } catch { alive = false; }
        if (alive && Date.now() <= until) return endRun(pid, { signal: process.argv[1] });
        clearInterval(again);
        if (!alive && last === pid) last = null;
        report();
      }, 50);
    });
  });
}

// Starts the watcher. `stdio` is the command's own three descriptors; `signal` is what the watcher sends the command's group when the verb dies; `onStart(pid)`, where given, is called as the watcher
// starts each command, with the command's pid, which is its process group on POSIX.
// `run(command, cwd, sweep, tee, steer, escalate)` resolves `{code, signal, stopped}` or `{error}`, plus `timedOut` after a `deadline()`;
// `escalate` has the watcher end the command's whole tree (`stopTree`) on a `deadline()` and on a dead verb; `deadline()` asks for that
// stop of the running command, which then resolves with `timedOut` once its tree is empty. `steer`, where given, is the path of a steering
// file the watcher polls while the command runs: a stop entry in it ends the command's group with the watcher's signal and sets `stopped`. A `tee` run pipes the command's output through the watcher, which
// writes it to the stdio descriptors live (asynchronously, with backpressure) and adds `tail`, the Output tail (the last 200 lines, at most 64 KiB, as base64), to `{code, signal}`. `detach()` closes the channel, which hands the running
// command to the watcher as a dead verb does; no run settles after it, and the promise it returns resolves once the watcher
// has exited. `stop()` releases the watcher after a normal end: it signals nothing and exits once the output pipes are closed.
function superviseRuns(stdio, signal, { onStart } = {}) {
  const cp = require('child_process');
  const src = `const {spawnSync}=require('child_process');const endRun=${endRun};(${watchMain})()`;
  const watcher = cp.spawn(process.execPath, ['-e', src, signal], { stdio: [...stdio, 'ipc'], detached: true, windowsHide: true });
  watcher.on('error', () => {});
  watcher.on('message', (m) => { if ('started' in m && onStart) onStart(m.started); });
  let detached = false;
  const sup = {
    end: () => { try { watcher.send({ end: true }); } catch { /* the channel is closed */ } },
    deadline: () => { try { watcher.send({ deadline: true }); } catch { /* the channel is closed */ } },
    // The verb ends with its command done: the watcher ends the run's bookkeeping and exits once the pipes a surviving process
    // holds are closed. It signals nothing, so a survivor keeps running as it did before the watcher relayed its output.
    stop: () => {
      try { watcher.send({ release: true }, () => { try { watcher.disconnect(); } catch { /* already closed */ } }); } catch { watcher.kill('SIGKILL'); }
    },
    detach: () => new Promise((resolve) => {
      detached = true;
      if (watcher.exitCode !== null || watcher.signalCode !== null) return resolve();
      watcher.once('exit', () => resolve());
      if (watcher.connected) watcher.disconnect();
    }),
    run: (command, cwd, sweep, tee, steer, escalate) => new Promise((resolve) => {
      const settle = (m) => { if ('started' in m) return; watcher.off('message', settle); watcher.off('exit', onExit); if (!detached) resolve(m); };
      const onExit = () => settle({ error: 'watcher-exited' });
      watcher.on('message', settle);
      watcher.on('exit', onExit);
      try { watcher.send({ command, cwd, sweep, tee, steer, escalate }); } catch { settle({ error: 'watcher-exited' }); }
    }),
  };
  return sup;
}

module.exports = { endRun, watchMain, superviseRuns };
