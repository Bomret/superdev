'use strict';

// Fixture repositories commit regardless of the maintainer's global git config.
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `child` verb against the two claims a stopped child leaves behind (ADR 0336, INV-0259):
// after a timeout, no run lock and no Test slot the child held refuses a resume or a restart. The child runs `scope.js test`
// (which holds a Test slot) and names a session in the run's `run.lock`. `claude agents --json` is a stub on PATH that lists
// the driver's own session always and the child's session while the child's process lives, as the platform lists sessions, so
// the shipped lock judge and slot pool run unchanged (ADR 0154). A POSIX shell and `ps` carry the case, so it skips on Windows.

const { test, after } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { testVerbFixture, scopePath } = require('./scope-setup');
const { spawnDecided, boundFromSamples, shq } = require('./spawn-verdict');

const f = testVerbFixture();
after(() => f.end());

test('A child stopped at its deadline leaves neither its run lock nor its Test slot holding a later start back.', { skip: process.platform === 'win32' }, () => {
  f.verif('true', 'true');
  fs.appendFileSync(path.join(f.S, '.git', 'info', 'exclude'), '.superdev/\n');
  f.reset();
  const FILE = 'services/x/tests/a.bats';
  const K = path.join(f.D, 'k');
  fs.mkdirSync(K);
  const driver = crypto.randomUUID();
  const session = crypto.randomUUID();
  const pool = path.join(f.S, '.git', 'superdev-test-slots');

  const stub = path.join(f.bin, 'claude');
  fs.writeFileSync(stub,
    `#!/bin/sh\nprintf '[{"sessionId":"${driver}"}'\n` +
    `if kill -0 "$(cat ${shq(K + '/session.pid')} 2>/dev/null)" 2>/dev/null; then printf ',{"sessionId":"${session}"}'; fi\nprintf ']\\n'\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(f.root, 'run.lock'), `plan abc123\nsession=${session}\n`);

  // The command under the slot records the lock verdict and the pool while the child lives, then holds until it is stopped. A
  // healthy run of the same chain, whose command fails at once, times the start; the deadline is ten times the slowest of three
  // such runs, whole seconds (AGENTS.md, ADR 0086), so no fixed window decides whether the child reached its slot.
  const hold = (tail) => {
    const file = path.join(K, 'hold.sh');
    fs.writeFileSync(file,
      `node ${shq(scopePath)} lock --root ${shq(f.root)} > ${shq(K + '/lock.while')}; ls ${shq(pool)} > ${shq(K + '/pool.while')}; ` +
      `echo $$ > ${shq(K + '/held')}; ${tail}\n`);
    return file;
  };
  const chain = (deadline) => spawnDecided(process.execPath, [scopePath, 'child', '--deadline', String(deadline), '--', 'sh', '-c',
    `echo $$ > ${shq(K + '/session.pid')}; exec node ${shq(scopePath)} test path ${FILE} -- sh ${shq(path.join(K, 'hold.sh'))}`],
  { cwd: f.S, encoding: 'utf8', env: f.env });
  const deadline = Math.ceil(boundFromSamples(() => {
    hold('exit 1');
    const r = chain(120);
    assert.equal(r.status, 1, 'a healthy chain ends with its command (a failing run records no pass, so the next run starts): ' + r.stdout + r.stderr);
  }) / 1000);
  for (const name of ['held', 'lock.while', 'pool.while', 'session.pid']) fs.rmSync(path.join(K, name), { force: true });
  hold('sleep 300');
  const verbOut = chain(deadline);
  assert.equal(verbOut.status, 124, 'the verb reports the timeout: ' + verbOut.stdout + verbOut.stderr);

  assert.ok(fs.existsSync(path.join(K, 'held')), 'the child reached its slot-holding command before the deadline: ' + verbOut.stderr);
  assert.match(fs.readFileSync(path.join(K, 'lock.while'), 'utf8'), /^live /, 'the lock reads live while the child runs');
  assert.notEqual(fs.readFileSync(path.join(K, 'pool.while'), 'utf8').trim(), '', 'the child holds a Test slot while it runs');

  // Under `f.env` the stub `claude` alone decides which sessions are alive, never a `claude` on the host's PATH.
  const lock = spawnDecided(process.execPath, [scopePath, 'lock', '--root', f.root], { cwd: f.S, encoding: 'utf8', env: f.env });
  assert.match(lock.stdout, /^proceed stale /, 'a restart is not refused by the run lock: ' + lock.stdout + lock.stderr);

  const next = f.verb(['path', FILE, '--', 'sh', '-c', 'true']);
  assert.equal(next.status, 0, 'a following test run starts: ' + next.stdout + next.stderr);
  assert.doesNotMatch(next.stderr, /waiting for a test slot/, 'no stopped holder keeps the slot: ' + next.stderr);
});
