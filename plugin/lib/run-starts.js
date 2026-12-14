'use strict';

// run-starts.js: reads a run trace's `start` records as running, ended, or ended unrecorded (ADR 0316, INV-0177).

const { bootStamp, alive, sameProcess, BOOT_MARGIN_MS } = require('./test-slots.js');

// `records` is `readTrace`'s result. Returns one entry per `start` record, oldest first: { id, kind, pid, at, slice, state }, `at`
// the record's timestamp. `ended` where a `run` record carries the same `id`. Otherwise `running` where the verb's recorded pid is
// alive and the recorded boot stamp names this boot (within `test-slots.js`'s boot margin) and the pid still runs the process that
// started at the recorded `procStart` (a record with no such field skips that check, so a reused pid shows only on a record that has
// one), and `ended unrecorded` where the verb is gone or the stamp is another boot's or another machine's. The command's process
// group does not count: a command that outlives a killed verb leaves its start `ended unrecorded`.
function runStarts(records) {
  const matched = new Set(records.filter((r) => r.kind === 'run' && typeof r.id === 'string').map((r) => r.id));
  const now = bootStamp();
  return records.filter((r) => r.kind === 'start').map((r) => {
    const pid = Number(r.pid);
    const sameBoot = Math.abs(Number(r.boot) - now) <= BOOT_MARGIN_MS;
    const live = pid > 0 && sameBoot && alive(pid) && sameProcess(pid, r.procStart === undefined ? NaN : Number(r.procStart));
    return { id: r.id, kind: r.run, pid, at: r.ts, slice: r.slice, state: matched.has(r.id) ? 'ended' : live ? 'running' : 'ended unrecorded' };
  });
}

module.exports = { runStarts };
