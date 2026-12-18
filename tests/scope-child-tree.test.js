'use strict';

// Suite for the tree stop of plugin/scripts/scope.js's `child` verb on every platform CI runs (ADR 0336, INV-0259): the stop ends
// a native grandchild process, which a Windows `taskkill /t /f` must reach, and `endRun` (the supervised test run's own stop,
// ADR 0150) runs `taskkill /pid <pid> /t /f` on win32. The grandchild is a `node` process whose native pid a
// `process.kill(pid, 0)` reads on any platform. Acts are ordered by a pid file and the pid's own `ESRCH`; the deadline is ten times
// the slowest of three healthy starts of the same command, so no fixed window judges how fast it starts. A second case passes one
// word holding a space, double quotes, and a single quote through the verb's `sh -c` word list, which a Windows command line and MSYS's
// parser also read.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { endRun } = require('../plugin/lib/run-supervision.js');
const { spawnDecided, boundFromSamples, PROBE_LIFE_S, VERDICT_WINDOW_MS } = require('./spawn-verdict');

const scopePath = require.resolve('../plugin/scripts/scope.js');
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-child-tree-'));
after(() => fs.rmSync(D, { recursive: true, force: true }));

const lives = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

// The command: starts a native `node` grandchild of the given life, writes the grandchild's pid to the file `kid` names, and lives
// as long as the grandchild. It is a script file, so the verb's `sh -c` word list carries only paths, never script text.
const cmd = path.join(D, 'cmd.js');
fs.writeFileSync(cmd, [
  'const [kid, life] = process.argv.slice(2);',
  'const g = require("child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, " + life + ")"], { stdio: "ignore" });',
  'require("fs").writeFileSync(kid, String(g.pid));',
  'setTimeout(() => {}, Number(life));',
].join('\n'));
const run = (deadline, kid, life) => spawnDecided(process.execPath, [scopePath, 'child', '--deadline', String(deadline), '--', process.execPath, cmd, kid, String(life)], { encoding: 'utf8' });

// The deadline is a bound taken from this run (AGENTS.md, ADR 0086): ten times the slowest of three healthy runs of the same start
// path (the command starts its grandchild, writes the pid, and ends within 1 ms), whole seconds, so a slow runner gets a longer
// deadline and no fixed window decides whether the command reached its grandchild. A healthy run also shows the start path works.
const deadlineS = () => Math.ceil(boundFromSamples((i) => {
  const kid = path.join(D, `healthy${i}`);
  const r = run(MAX_SAMPLE_DEADLINE_S, kid, 1);
  assert.equal(r.status, 0, 'a healthy command under the verb exits 0: ' + r.stdout + r.stderr);
  assert.ok(fs.existsSync(kid), 'the healthy command wrote its grandchild pid: ' + r.stdout + r.stderr);
}) / 1000);
const MAX_SAMPLE_DEADLINE_S = 120;

test('The deadline stop ends a native grandchild of the command, on every platform.', async () => {
  const kid = path.join(D, 'kid');
  const r = run(deadlineS(), kid, PROBE_LIFE_S * 1000);
  const pid = Number(fs.existsSync(kid) ? fs.readFileSync(kid, 'utf8') : 0);
  try {
    assert.ok(pid > 0, 'the command started its grandchild before the deadline: ' + r.stdout + r.stderr);
    assert.equal(r.status, 124, 'the verb exits 124: ' + r.stdout + r.stderr);
    for (let until = Date.now() + VERDICT_WINDOW_MS; lives(pid) && Date.now() < until;) await new Promise((res) => setTimeout(res, 20));
    assert.ok(!lives(pid), 'the grandchild is ended with the command');
  } finally {
    if (pid > 0 && lives(pid)) process.kill(pid, 'SIGKILL');
  }
});

test('A word holding a space and a double quote reaches the command byte for byte, on every platform.', () => {
  const echo = path.join(D, 'echo.js');
  const out = path.join(D, 'echoed');
  fs.writeFileSync(echo, 'require("fs").writeFileSync(process.argv[2], process.argv[3]);');
  const word = 'a "b c" d\'e';
  const r = spawnDecided(process.execPath, [scopePath, 'child', '--deadline', String(MAX_SAMPLE_DEADLINE_S), '--', process.execPath, echo, out, word], { encoding: 'utf8' });
  assert.equal(r.status, 0, 'the command ends 0: ' + r.stdout + r.stderr);
  assert.equal(fs.readFileSync(out, 'utf8'), word);
});

test('On win32 `endRun` ends the process and every child it started through `taskkill /pid <pid> /t /f`.', () => {
  const calls = [];
  const fake = new Function('process', 'spawnSync', `return (${endRun})`)({ platform: 'win32', kill: () => assert.fail('no POSIX signal on win32') }, (...a) => calls.push(a));
  fake(4242);
  assert.deepEqual(calls.map(([cmd, args]) => [cmd, args]), [['taskkill', ['/pid', '4242', '/t', '/f']]]);
});
