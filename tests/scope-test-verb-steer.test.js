'use strict';

const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `test` verb under a steering file: a stop entry in the file `SUPERDEV_STEER_FILE` names ends the
// running command's group, the verb says it was ended by a stop and writes no `run` line, and a start left that way reads
// `ended unrecorded` (ADR 0316, INV-0212). The watcher reads the stop line itself (`watchMain` in lib/run-supervision.js), so a case pins its
// line form to `parseEntries`'s.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { testVerbFixture, scopePath } = require('./scope-setup');
const { readTrace } = require('../plugin/lib/trace-log.js');
const { runStarts } = require('../plugin/lib/run-starts.js');
const { watchMain } = require('../plugin/lib/run-supervision.js');

after(() => {
  end();
});

const { D, S, env, verif, reset, traceFile, end } = testVerbFixture();
const events = () => (fs.existsSync(traceFile) ? readTrace(fs.readFileSync(traceFile, 'utf8')) : []);
const ofKind = (kind) => events().filter((e) => e.kind === kind);
const steer = path.join(D, 'steer.log');
const ready = path.join(D, 'steer-ready');
const go = path.join(D, 'steer-go');
const stopLine = '1 2026-12-01T10:00:00.000Z stop\n';
const hintLine = '1 2026-12-01T10:00:00.000Z hint * "careful"\n';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (what, fn) => {
  for (let i = 0; i < 600; i++) {
    if (fn()) return;
    await sleep(50);
  }
  assert.fail('timed out waiting for ' + what);
};
const spawnVerb = (extra) => {
  const child = spawn(process.execPath, [scopePath, 'test', 'full'], { cwd: S, env: { ...env, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (c) => { out += c; });
  child.stderr.on('data', (c) => { out += c; });
  return { child, done: new Promise((resolve) => child.on('close', (code) => resolve({ code, out }))) };
};
// A runner that, until `go` exists, traps SIGTERM to exit 1 and waits; with `go` present it passes at once.
const runner = `if [ -e ${go} ]; then true; else trap 'exit 1' TERM; touch ${ready}; sleep 30 & wait; fi`;
const fresh = () => {
  reset();
  for (const f of [steer, ready, go]) fs.rmSync(f, { force: true });
  verif(runner, 'true');
};

test('A stop entry ends a running command within seconds, the verb says it was ended by a stop and exits nonzero, and its start reads ended unrecorded.', async () => {
  fresh();
  const { child, done } = spawnVerb({ SUPERDEV_STEER_FILE: steer });
  try {
    await until('the command', () => fs.existsSync(ready) && ofKind('run-start').length === 1);
    fs.writeFileSync(steer, stopLine);
    const { code, out } = await done;
    assert.notEqual(code, 0);
    assert.match(out, /ended by a stop/);
    assert.equal(ofKind('run').length, 0, 'a runner that trapped SIGTERM and exited 1 leaves no run line');
    assert.equal(runStarts(events())[0].state, 'ended unrecorded');
  } finally {
    child.kill('SIGKILL');
  }
});

test('A run stopped that way leaves the next run at the tree free to execute and pass: no failure is recorded.', async () => {
  fresh();
  const first = spawnVerb({ SUPERDEV_STEER_FILE: steer });
  await until('the command', () => fs.existsSync(ready) && ofKind('run-start').length === 1);
  fs.writeFileSync(steer, stopLine);
  assert.notEqual((await first.done).code, 0);
  fs.writeFileSync(go, '');
  fs.rmSync(steer, { force: true });
  const second = await spawnVerb({ SUPERDEV_STEER_FILE: steer }).done;
  assert.equal(second.code, 0, second.out);
  assert.deepEqual(ofKind('run').map((e) => e.fields[1]), ['pass']);
});

test('A steering file with a hint and no stop, or no variable at all, leaves a run as it was.', async () => {
  fresh();
  fs.writeFileSync(go, '');
  fs.writeFileSync(steer, hintLine);
  const hinted = await spawnVerb({ SUPERDEV_STEER_FILE: steer }).done;
  assert.equal(hinted.code, 0, hinted.out);
  assert.doesNotMatch(hinted.out, /stop/);
  fresh();
  fs.writeFileSync(go, '');
  fs.writeFileSync(steer, stopLine);
  const bare = spawnVerb({ SUPERDEV_STEER_FILE: '' });
  assert.equal((await bare.done).code, 0, 'a stop entry with the variable unset ends nothing');
  assert.deepEqual(ofKind('run').map((e) => e.fields[1]), ['pass']);
});

test('The watcher reads the stop line form `parseEntries` reads.', () => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'plugin', 'lib', 'steering.js'), 'utf8');
  for (const name of ['STOP_RE', 'HINT_RE']) {
    const m = new RegExp(`const ${name} = (/.*/);`).exec(text);
    assert.ok(m, `${name} is declared in steering.js`);
    assert.ok(watchMain.toString().includes(m[1]), `watchMain carries ${name}: ${m[1]}`);
  }
});
