'use strict';

// Fixture repositories commit regardless of the maintainer's global git config: a global
// `commit.gpgsign` whose signer is unavailable would fail every fixture commit with status 128 (#780).
const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `test` verb, an interrupted run: SIGTERM, SIGKILL through the watcher, a TERM trap,
// and a process forked as the leader dies (ADR 0127, INV-0117, ADR 0139).

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { testVerbFixture, scopePath } = require('./scope-setup');
const { PROBE_LIFE_S, VERDICT_WINDOW_MS } = require('./spawn-verdict');

after(() => {
  end();
});

const { D, verif, bash, reset, end } = testVerbFixture();

test('An interrupted verb has the command\'s group sent SIGTERM only: a runner that traps it to tear down finishes its cleanup.', () => {
  reset();
  const k = path.join(D, 'kTrap');
  fs.mkdirSync(k);
  verif(`trap "sleep 0.2; touch ${k}/cleaned" TERM; touch ${k}/ready; sleep 30 & wait`, 'true');
  const r = bash(`node ${scopePath} test full & V=$!; while [ ! -f ${k}/ready ]; do sleep 0.02; done; kill -TERM $V; wait $V;` +
    ` for i in $(seq ${VERDICT_WINDOW_MS / 20}); do [ -f ${k}/cleaned ] && { echo cleaned; exit 0; }; sleep 0.02; done; echo missing`);
  assert.equal(r.stdout.trim().split('\n').pop(), 'cleaned', 'the TERM trap finishes its cleanup: ' + r.stdout + r.stderr);
});

test('A SIGKILLed verb cannot signal: only its watcher does, and it also sends SIGTERM, so the trap still finishes.', () => {
  reset();
  const k = path.join(D, 'kTrapKill');
  fs.mkdirSync(k);
  verif(`trap "sleep 0.2; touch ${k}/cleaned" TERM; touch ${k}/ready; sleep 30 & wait`, 'true');
  const r = bash(`node ${scopePath} test full & V=$!; while [ ! -f ${k}/ready ]; do sleep 0.02; done; kill -KILL $V; wait $V;` +
    ` for i in $(seq ${VERDICT_WINDOW_MS / 20}); do [ -f ${k}/cleaned ] && { echo cleaned; exit 0; }; sleep 0.02; done; echo missing`);
  assert.equal(r.stdout.trim().split('\n').pop(), 'cleaned', 'after SIGKILL of the verb the TERM trap finishes its cleanup: ' + r.stdout + r.stderr);
});

test('A SIGKILLed verb whose caller never reads its stdout, with the command writing past 64 KiB, still has its command\'s TERM trap finish.', () => {
  reset();
  const k = path.join(D, 'kStall');
  fs.mkdirSync(k);
  verif(`trap "touch ${k}/cleaned" TERM; touch ${k}/ready; head -c 400000 /dev/zero & wait`, 'true');
  const r = bash(`mkfifo ${k}/out; exec 3<>${k}/out; node ${scopePath} test full >${k}/out 3<&- & V=$!; while [ ! -f ${k}/ready ]; do sleep 0.02; done; sleep 0.5; kill -KILL $V; wait $V;` +
    ` for i in $(seq ${VERDICT_WINDOW_MS / 20}); do [ -f ${k}/cleaned ] && { echo cleaned; exit 0; }; sleep 0.02; done; echo missing`);
  assert.ok(!r.error, 'the driver ended before its bound: ' + (r.error && r.error.code));
  assert.equal(r.stdout.trim().split('\n').pop(), 'cleaned', 'the trap ran although the live copy was backed up: ' + r.stdout + r.stderr);
});

test('A process the command forks as its leader is dying (here from the TERM trap, after the watcher\'s signal went out) is still in the group and still gets ended: it neither outlives the verb nor holds the caller\'s output open.', () => {
  reset();
  const k = path.join(D, 'kLate');
  fs.mkdirSync(k);
  // The `gone` poll is a verdict window (VERDICT_WINDOW_MS) shorter than the late child's life (PROBE_LIFE_S), so a leaked child fails the case.
  verif(`trap "sleep ${PROBE_LIFE_S} & echo \\$! > ${k}/late; exit 0" TERM; touch ${k}/ready; sleep 30 & wait`, 'true');
  const r = bash(`node ${scopePath} test full & V=$!; while [ ! -f ${k}/ready ]; do sleep 0.02; done; kill -KILL $V;` +
    ` for i in $(seq ${VERDICT_WINDOW_MS / 20}); do kill -0 $V 2>/dev/null || break; sleep 0.02; done;` +
    ` kill -0 $V 2>/dev/null && { kill -9 $V $(cat ${k}/late 2>/dev/null) 2>/dev/null; echo alive; exit 0; }; wait $V;` +
    ` for i in $(seq ${VERDICT_WINDOW_MS / 20}); do [ -s ${k}/late ] && break; sleep 0.02; done;` +
    ` [ -s ${k}/late ] || { echo nolate; exit 0; };` +
    ` for i in $(seq ${VERDICT_WINDOW_MS / 20}); do kill -0 $(cat ${k}/late) 2>/dev/null || { echo gone; exit 0; }; sleep 0.02; done; kill -9 $(cat ${k}/late); echo alive`);
  assert.equal(r.stdout.trim().split('\n').pop(), 'gone', 'a process forked while the command ends is ended too: ' + r.stdout + r.stderr);
});

test('A process the command leaves behind past a normal end keeps its output: the line it writes later reaches the caller and it is not ended by a broken pipe.', () => {
  reset();
  const k = path.join(D, 'kLeft');
  fs.mkdirSync(k);
  verif(`(sleep 0.5; echo left-behind; touch ${k}/wrote) & echo main`, 'true');
  const r = bash(`node ${scopePath} test full; for i in $(seq ${VERDICT_WINDOW_MS / 20}); do [ -f ${k}/wrote ] && { echo wrote; exit 0; }; sleep 0.02; done; echo missing`);
  assert.match(r.stdout, /left-behind/, 'the survivor\'s line reaches the caller: ' + r.stdout + r.stderr);
  // The driver and the verb's output relay write to the same pipe in no fixed order, so match the driver's whole line anywhere.
  assert.match(r.stdout, /^wrote$/m, 'the survivor ran on past its write: ' + r.stdout + r.stderr);
});

test('A TERM trap that writes while the verb is dead has its line reach the caller, and a runner that ignores SIGTERM and writes past the watcher\'s 5 s window is not ended by a broken pipe.', () => {
  reset();
  const k = path.join(D, 'kWrite');
  fs.mkdirSync(k);
  verif(`trap "echo trapped; sleep 0.2; touch ${k}/cleaned" TERM; (trap "" TERM; sleep 6.5; echo late-line; touch ${k}/late) & touch ${k}/ready; wait`, 'true');
  const r = bash(`node ${scopePath} test full & V=$!; while [ ! -f ${k}/ready ]; do sleep 0.02; done; kill -KILL $V; wait $V;` +
    ` for i in $(seq ${VERDICT_WINDOW_MS / 20}); do [ -f ${k}/late ] && break; sleep 0.02; done; [ -f ${k}/cleaned ] && echo cleaned; [ -f ${k}/late ] && echo late`);
  assert.match(r.stdout, /trapped/, 'the trap\'s line reaches the caller: ' + r.stdout + r.stderr);
  assert.match(r.stdout, /late-line/, 'the late writer\'s line reaches the caller: ' + r.stdout + r.stderr);
  assert.match(r.stdout, /cleaned/, 'the trap finished: ' + r.stdout + r.stderr);
  // As above, the driver's line can arrive before `late-line`.
  assert.match(r.stdout, /^late$/m, 'the late writer survived its write: ' + r.stdout + r.stderr);
});

