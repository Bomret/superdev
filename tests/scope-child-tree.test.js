'use strict';

// Suite for the tree stop of plugin/scripts/scope.js's `child` verb on every platform CI runs (ADR 0336, INV-0259): the stop ends
// a native grandchild process, which a Windows `taskkill /t /f` must reach, and the Windows branch of the stop is the supervised
// test run's own `endRun` (`taskkill /pid <pid> /t /f`, ADR 0150). The grandchild is a `node` process whose native pid a
// `process.kill(pid, 0)` reads on any platform. Acts are ordered by a pid file and the pid's own `ESRCH`.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { endRun, watchMain } = require('../plugin/lib/run-supervision.js');
const { spawnDecided, PROBE_LIFE_S, VERDICT_WINDOW_MS } = require('./spawn-verdict');

const scopePath = require.resolve('../plugin/scripts/scope.js');
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-child-tree-'));
after(() => fs.rmSync(D, { recursive: true, force: true }));

const lives = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

test('The deadline stop ends a native grandchild of the command, on every platform.', async () => {
  const kid = path.join(D, 'kid');
  const life = PROBE_LIFE_S * 1000;
  const script = `const g = require("child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, ${life})"], { stdio: "ignore" });` +
    ` require("fs").writeFileSync(${JSON.stringify(kid)}, String(g.pid)); setTimeout(() => {}, ${life});`;
  const r = spawnDecided(process.execPath, [scopePath, 'child', '--deadline', '4', '--', process.execPath, '-e', script], { encoding: 'utf8' });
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

test('On win32 `endRun` ends the process and every child it started through `taskkill /pid <pid> /t /f`.', () => {
  const calls = [];
  const fake = new Function('process', 'spawnSync', `return (${endRun})`)({ platform: 'win32', kill: () => assert.fail('no POSIX signal on win32') }, (...a) => calls.push(a));
  fake(4242);
  assert.deepEqual(calls.map(([cmd, args]) => [cmd, args]), [['taskkill', ['/pid', '4242', '/t', '/f']]]);
});

test('The verb\'s stop of the command\'s tree takes `endRun` on win32, as the supervised test run\'s stop does.', () => {
  const src = String(watchMain);
  assert.match(src, /const stopTree = \(pid, done\) => \{\s*if \(process\.platform === 'win32'\) \{ endRun\(pid\); return done\(\); \}/, 'stopTree ends the tree through endRun on win32');
  assert.match(src, /stopTree\(run\.pid, /, 'a deadline reaches stopTree');
  assert.match(src, /if \(escalate\) return stopTree\(last, finish\)/, 'a dead verb reaches stopTree');
});
