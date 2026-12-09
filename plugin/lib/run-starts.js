'use strict';

// run-starts.js: reads a run trace's `run-start` lines as running, ended, or ended unrecorded (ADR 0316, INV-0177).

const { bootStamp, alive, sameProcess, BOOT_MARGIN_MS } = require('./test-slots.js');

// `events` is `readTrace`'s result. Returns one entry per `run-start` line, oldest first: { id, kind, pid, at, slice, state }, `at`
// the line's timestamp. `ended` where a `run` line carries `start=<id>`. Otherwise `running` where the verb's recorded pid is alive
// and the recorded boot stamp names this boot (within `test-slots.js`'s boot margin) and the pid still runs the process that started at the
// recorded process start (a line with no such field skips that check, so a reused pid shows only on a line that has one), and `ended unrecorded` where the verb is gone
// or the stamp is another boot's or another machine's. The command's process group does not count: a command that outlives a killed
// verb leaves its start `ended unrecorded`.
function runStarts(events) {
  const matched = new Set();
  for (const e of events) {
    if (e.kind !== 'run') continue;
    const mark = e.fields.slice(9).find((f) => f.startsWith('start='));
    if (mark) matched.add(mark.slice(6));
  }
  const now = bootStamp();
  return events.filter((e) => e.kind === 'run-start').map((e) => {
    const [id, kind, pid, boot, started] = e.fields;
    const sameBoot = Math.abs(Number(boot) - now) <= BOOT_MARGIN_MS;
    const live = Number(pid) > 0 && sameBoot && alive(Number(pid)) && sameProcess(Number(pid), started === undefined ? NaN : Number(started));
    return { id, kind, pid: Number(pid), at: e.ts, slice: e.slice, state: matched.has(id) ? 'ended' : live ? 'running' : 'ended unrecorded' };
  });
}

module.exports = { runStarts };
