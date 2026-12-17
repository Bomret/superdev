'use strict';

// Fixture repositories commit regardless of the maintainer's global git config: a global
// `commit.gpgsign` whose signer is unavailable would fail every fixture commit with status 128 (#780).
const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `test` verb, the late fork on the interrupted path (ADR 0127, INV-0117, ADR 0139).
// Its own file: the 10 rounds are the slow race loop. Fewer rounds sample the race window fewer times, so a leak that
// shows in a small share of rounds goes unseen more often. A round with no late child fails (`nolate`).

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { testVerbFixture, scopePath } = require('./scope-setup');
const { PROBE_LIFE_S, VERDICT_WINDOW_MS } = require('./spawn-verdict');

after(() => {
  end();
});

const { D, verif, bash, reset, end } = testVerbFixture();

// The late child is still ended. Several rounds, because the order of the verb's exit, the leader's exit, and the
// channel's close is a race; each round is its own bash driver. The command's shell runs a foreground loop of short
// sleeps, so the group's SIGTERM runs its trap within one loop step: a shell blocked in `wait` may defer the trap past
// the group signal (macOS /bin/sh, bash 3.2), and the round would then miss its late child. The trap forks the late
// child after the group SIGTERM, and the watcher must end it.
test('The same late fork on the interrupted path: the verb itself gets SIGTERM, closes the watcher\'s channel and exits, and the watcher ends the group as it does for a SIGKILLed verb.', () => {
  reset();
  const k = path.join(D, 'kLateTerm');
  fs.mkdirSync(k);
  verif(`trap "sleep ${PROBE_LIFE_S} & echo \\$! > ${k}/late; exit 0" TERM; touch ${k}/ready; i=0; while [ $i -lt 300 ]; do sleep 0.1; i=$((i+1)); done`, 'true');
  for (let n = 1; n <= 10; n++) {
    // The verb's end and both polls are verdict windows (VERDICT_WINDOW_MS, steps of 0.02 s) shorter than the late child's life
    // (PROBE_LIFE_S), so a late child the watcher leaks is still alive when a window closes. A leaked child is ended before the verdict.
    const out = bash(`rm -f ${k}/ready ${k}/late; node ${scopePath} test full & V=$!; while [ ! -f ${k}/ready ]; do sleep 0.01; done;` +
      ` kill -TERM $V; for i in $(seq ${VERDICT_WINDOW_MS / 20}); do kill -0 $V 2>/dev/null || break; sleep 0.02; done;` +
      ` kill -0 $V 2>/dev/null && { kill -9 $V $(cat ${k}/late 2>/dev/null) 2>/dev/null; echo alive; exit 0; }; wait $V; for i in $(seq ${VERDICT_WINDOW_MS / 20}); do [ -s ${k}/late ] && break; sleep 0.02; done;` +
      ` [ -s ${k}/late ] || { echo nolate; exit 0; };` +
      ` for i in $(seq ${VERDICT_WINDOW_MS / 20}); do kill -0 $(cat ${k}/late) 2>/dev/null || { echo gone; exit 0; }; sleep 0.02; done; kill -9 $(cat ${k}/late); echo alive`);
    assert.equal(out.stdout.trim().split('\n').pop(), 'gone', 'interrupted verb, round ' + n + ': a process forked while the command ends is ended too: ' + out.stdout + out.stderr);
  }
});
