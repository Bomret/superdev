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
const { SPAWN_CEILING_MS } = require('./spawn-verdict');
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
  for (let i = 0; i < SPAWN_CEILING_MS / 50; i++) {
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
// A run with `go` outlives at least two polls of the watcher (`sleep 3`), so a watcher that stops on a hint, or on a variable that is
// unset, ends it and the run no longer passes.
const termed = path.join(D, 'steer-termed');
const runner = `if [ -e ${go} ]; then sleep 3; else trap 'touch ${termed}; exit 1' TERM; touch ${ready}; sleep 30 & wait; fi`;
// A leader that exits on the first SIGTERM and leaves a worker that survives the first and ends on the second.
const worker = path.join(D, 'steer-worker.js');
const workerPid = path.join(D, 'steer-worker-pid');
const stubborn = `node ${worker} >/dev/null 2>&1 & trap 'exit 1' TERM; wait`;
const stray = path.join(S, 'steer.log');
const fresh = (command = runner) => {
  reset();
  for (const f of [steer, ready, go, termed, workerPid, stray]) fs.rmSync(f, { force: true });
  verif(command, 'true');
};

test('A stop entry ends a running command within seconds, the verb says it was ended by a stop and exits nonzero, and its start reads ended unrecorded.', async () => {
  fresh();
  const { child, done } = spawnVerb({ SUPERDEV_STEER_FILE: steer });
  try {
    await until('the command', () => fs.existsSync(ready) && ofKind('start').length === 1);
    fs.writeFileSync(steer, stopLine);
    const { code, out } = await done;
    assert.notEqual(code, 0);
    assert.match(out, /ended by a stop/);
    assert.ok(fs.existsSync(termed), 'the runner was ended by the stop signal, not by its own sleep returning');
    assert.equal(ofKind('run').length, 0, 'a runner that trapped SIGTERM and exited 1 leaves no run record');
    assert.equal(runStarts(events())[0].state, 'ended unrecorded');
  } finally {
    child.kill('SIGKILL');
  }
});

test('A run stopped that way leaves the next run at the tree free to execute and pass: no failure is recorded.', async () => {
  fresh();
  const first = spawnVerb({ SUPERDEV_STEER_FILE: steer });
  await until('the command', () => fs.existsSync(ready) && ofKind('start').length === 1);
  fs.writeFileSync(steer, stopLine);
  assert.notEqual((await first.done).code, 0);
  fs.writeFileSync(go, '');
  fs.rmSync(steer, { force: true });
  const second = await spawnVerb({ SUPERDEV_STEER_FILE: steer }).done;
  assert.equal(second.code, 0, second.out);
  assert.deepEqual(ofKind('run').map((e) => e.outcome), ['pass']);
});

test('A steering file with a hint and no stop leaves a run as it was.', async () => {
  fresh();
  fs.writeFileSync(go, '');
  fs.writeFileSync(steer, hintLine);
  const hinted = await spawnVerb({ SUPERDEV_STEER_FILE: steer }).done;
  assert.equal(hinted.code, 0, hinted.out);
  assert.doesNotMatch(hinted.out, /stop/);
});

test('A stop entry with no variable set leaves a run as it was.', async () => {
  fresh();
  fs.writeFileSync(go, '');
  fs.writeFileSync(steer, stopLine);
  fs.writeFileSync(stray, stopLine); // a stop entry at the verb's working directory too, which only a default path would find
  const bare = spawnVerb({ SUPERDEV_STEER_FILE: '' });
  assert.equal((await bare.done).code, 0, 'a stop entry with the variable unset ends nothing');
  assert.deepEqual(ofKind('run').map((e) => e.outcome), ['pass']);
  fs.rmSync(stray, { force: true });
});

test('A stop ends the whole group the way an interrupt does: a worker that survives the first SIGTERM is signalled again before the verb exits.', async () => {
  fresh(stubborn);
  fs.writeFileSync(worker, `let n=0;process.on('SIGTERM',()=>{if(++n>=2)process.exit(0)});require('fs').writeFileSync(${JSON.stringify(workerPid)},String(process.pid));setInterval(()=>{},1000)`);
  const { child, done } = spawnVerb({ SUPERDEV_STEER_FILE: steer });
  try {
    await until('the worker', () => fs.existsSync(workerPid) && ofKind('start').length === 1);
    const pid = Number(fs.readFileSync(workerPid, 'utf8'));
    fs.writeFileSync(steer, stopLine);
    const { code } = await done;
    assert.notEqual(code, 0);
    let alive = true;
    try { process.kill(pid, 0); } catch { alive = false; }
    if (alive) process.kill(pid, 'SIGKILL');
    assert.equal(alive, false, 'the worker is gone once the verb has exited');
  } finally {
    child.kill('SIGKILL');
  }
});

test('A hint line whose body is not a JSON string leaves the run alone, as `parseEntries` voids the whole file.', async () => {
  fresh();
  fs.writeFileSync(go, '');
  fs.writeFileSync(steer, '1 2026-12-01T10:00:00.000Z hint * "\\q"\n' + stopLine);
  const run = await spawnVerb({ SUPERDEV_STEER_FILE: steer }).done;
  assert.equal(run.code, 0, run.out);
});

test('The watcher reads the stop line form `parseEntries` reads.', () => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'plugin', 'lib', 'steering.js'), 'utf8');
  for (const name of ['STOP_RE', 'HINT_RE']) {
    const m = new RegExp(`const ${name} = (/.*/);`).exec(text);
    assert.ok(m, `${name} is declared in steering.js`);
    assert.ok(watchMain.toString().includes(m[1]), `watchMain carries ${name}: ${m[1]}`);
  }
});
