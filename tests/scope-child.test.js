'use strict';

// Suite for plugin/scripts/scope.js's `child` verb (plugin/lib/child-run.js): a command run under a wall-clock deadline, its
// own end passed through unchanged, the deadline stop of its whole process tree, the stop of a SIGKILLed verb, and the
// refusals (ADR 0336, INV-0259). Every case orders its acts by a handshake file or a pid's `ESRCH`, never by elapsed time.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnDecided, shq, PROBE_LIFE_S, VERDICT_WINDOW_MS } = require('./spawn-verdict');

const scopePath = require.resolve('../plugin/scripts/scope.js');
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-child-'));
after(() => fs.rmSync(D, { recursive: true, force: true }));

// A fresh directory per case, for its handshake files.
let n = 0;
const caseDir = () => {
  const k = path.join(D, `c${n++}`);
  fs.mkdirSync(k);
  return k;
};

// Runs `sh -c script` in a bounded driver and returns its result.
const sh = (script, opts = {}) => spawnDecided('sh', ['-c', script], { cwd: D, encoding: 'utf8', ...opts });

// The verb as a shell command: `scope.js child --deadline <s> -- sh -c <script>`.
const child = (deadline, script) => `${shq(process.execPath)} ${shq(scopePath)} child --deadline ${deadline} -- sh -c ${shq(script)}`;

// A shell snippet that prints `nokid` where file `f` holds no pid (the child never reached its handshake, so the case judges
// nothing), else waits, one verdict window at most, until that pid answers ESRCH, then prints `gone` or, killing the leak
// first, `alive`.
const goneOrAlive = (f) =>
  `[ -s ${shq(f)} ] || { echo nokid; exit 0; }; for i in $(seq ${VERDICT_WINDOW_MS / 20}); do kill -0 $(cat ${shq(f)}) 2>/dev/null || { echo gone; exit 0; }; sleep 0.02; done; kill -9 $(cat ${shq(f)}); echo alive`;

test('A child that outlives its deadline is ended with its whole group, and the verb exits 124 naming the deadline on stderr.', () => {
  const k = caseDir();
  const r = sh(`${child(1, `sleep ${PROBE_LIFE_S} & echo $! > ${shq(k + '/kid')}; wait`)}; echo "exit $?"; ${goneOrAlive(k + '/kid')}`);
  const out = r.stdout.trim().split('\n');
  assert.equal(out[0], 'exit 124', 'the verb exits 124: ' + r.stdout + r.stderr);
  assert.match(r.stderr, /deadline of 1 s/, 'stderr names the deadline: ' + r.stderr);
  assert.equal(out.pop(), 'gone', 'the group member is ended: ' + r.stdout + r.stderr);
});

test('A child that traps SIGTERM and keeps running is still ended, by the SIGKILL escalation.', () => {
  const k = caseDir();
  const r = sh(`${child(1, `trap "" TERM; echo $$ > ${shq(k + '/kid')}; while :; do sleep 0.05; done`)}; echo "exit $?"; ${goneOrAlive(k + '/kid')}`);
  const out = r.stdout.trim().split('\n');
  assert.equal(out[0], 'exit 124', 'the verb exits 124: ' + r.stdout + r.stderr);
  assert.equal(out.pop(), 'gone', 'the trapping child is ended: ' + r.stdout + r.stderr);
});

test('A child that ends before its deadline gives its own exit status (0, 3, or 130 for SIGINT), its own stdout exactly, and no timeout.', () => {
  for (const [script, status] of [['echo out-0', 0], ['echo out-3; exit 3', 3], ['echo out-130; kill -INT $$', 130]]) {
    const r = spawnDecided(process.execPath, [scopePath, 'child', '--deadline', '60', '--', 'sh', '-c', script], { cwd: D, encoding: 'utf8' });
    assert.equal(r.status, status, `${script} exits ${status}: ` + r.stdout + r.stderr);
    assert.equal(r.stdout, `out-${status}\n`, 'stdout holds exactly the child\'s output: ' + JSON.stringify(r.stdout));
    assert.doesNotMatch(r.stderr, /timed out|deadline/, 'nothing reports a timeout: ' + r.stderr);
  }
});

test('The verb\'s stdin reaches the child byte for byte.', () => {
  const input = Buffer.from([0, 1, 2, 255, 10, 13, 10, 0x41]);
  const r = spawnDecided(process.execPath, [scopePath, 'child', '--deadline', '60', '--', 'od', '-An', '-tx1'], { cwd: D, input });
  assert.equal(r.status, 0, String(r.stderr));
  assert.equal(String(r.stdout).replace(/\s+/g, ' ').trim(), '00 01 02 ff 0a 0d 0a 41');
});

test('A SIGKILL of the verb ends its running child\'s group.', () => {
  const k = caseDir();
  const r = sh(`${child(600, `sleep ${PROBE_LIFE_S} & echo $! > ${shq(k + '/kid')}; wait`)} & V=$!;` +
    ` while [ ! -s ${shq(k + '/kid')} ]; do sleep 0.02; done; kill -KILL $V; wait $V; ${goneOrAlive(k + '/kid')}`);
  assert.equal(r.stdout.trim().split('\n').pop(), 'gone', 'the child is ended after the verb died: ' + r.stdout + r.stderr);
});

test('A descendant the child started in a process group of its own is ended by the deadline stop too.', { skip: process.platform === 'win32' }, () => {
  const k = caseDir();
  const spawnDetached = `require('child_process').spawn('sleep', ['${PROBE_LIFE_S}'], { detached: true, stdio: 'ignore' }).pid`;
  const r = sh(`${child(3, `${shq(process.execPath)} -e ${shq(`require('fs').writeFileSync(${JSON.stringify(k + '/kid')}, String(${spawnDetached})); setTimeout(() => {}, ${PROBE_LIFE_S * 1000})`)}`)}; echo "exit $?"; ${goneOrAlive(k + '/kid')}`);
  const out = r.stdout.trim().split('\n');
  assert.equal(out[0], 'exit 124', 'the verb exits 124: ' + r.stdout + r.stderr);
  assert.equal(out.pop(), 'gone', 'the detached descendant is ended: ' + r.stdout + r.stderr);
});

test('A malformed or missing deadline, or no command, is refused with exit 1, never 124, and starts nothing.', () => {
  const k = caseDir();
  const marker = path.join(k, 'ran');
  const cmd = ['--', 'sh', '-c', `touch ${shq(marker)}`];
  for (const argv of [['--deadline', '0', ...cmd], ['--deadline', '-5', ...cmd], ['--deadline', '1.5', ...cmd], ['--deadline', 'abc', ...cmd], ['--deadline', '2073601', ...cmd], cmd, ['--deadline', '60'], ['--deadline', '60', '--']]) {
    const r = spawnDecided(process.execPath, [scopePath, 'child', ...argv], { cwd: D, encoding: 'utf8' });
    assert.equal(r.status, 1, `${argv.join(' ')} refuses with 1: ` + r.stdout + r.stderr);
    assert.match(r.stderr, /^child: /, 'one refusal line: ' + r.stderr);
    assert.doesNotMatch(r.stderr, /timed out/, 'a refusal never reads as a timeout: ' + r.stderr);
  }
  assert.ok(!fs.existsSync(marker), 'no refused call started its command');
});

test('After `--`, `-h` and `--root x` reach the child as its own arguments, and an environment variable the caller set reaches it.', () => {
  const r = spawnDecided(process.execPath, [scopePath, 'child', '--deadline', '60', '--', 'sh', '-c', 'printf "%s|" "$@" "$CHILD_PROBE"', 'sh', '-h', '--root', 'x'], { cwd: D, encoding: 'utf8', env: { ...process.env, CHILD_PROBE: 'set by caller' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stdout, '-h|--root|x|set by caller|');
});
