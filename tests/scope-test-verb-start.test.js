'use strict';

const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `test` verb, the `start` record a run writes once it holds the test slot and before its
// command starts, the matching `run` record sharing its `id`, and `lib/run-starts.js`'s reading of a start as running, ended, or
// ended unrecorded, whatever time zone the reader runs in (ADR 0316, ADR 0317, INV-0117, INV-0212).

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { testVerbFixture, scopePath } = require('./scope-setup');
const { SPAWN_CEILING_MS } = require('./spawn-verdict');
const { readTrace } = require('../plugin/lib/trace-log.js');
const { runStarts } = require('../plugin/lib/run-starts.js');
const { procStart } = require('../plugin/lib/test-slots.js');

after(() => {
  end();
});

const { D, S, env, verif, verb, cli, reset, traceFile, end } = testVerbFixture();
const events = () => (fs.existsSync(traceFile) ? readTrace(fs.readFileSync(traceFile, 'utf8')) : []);
const ofKind = (kind) => events().filter((e) => e.kind === kind);
const go = path.join(D, 'go');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (what, fn) => {
  for (let i = 0; i < SPAWN_CEILING_MS / 50; i++) {
    if (fn()) return;
    await sleep(50);
  }
  assert.fail('timed out waiting for ' + what);
};
// A verb running in the background: resolves its exit status once it ends.
const spawnVerb = () => {
  const child = spawn(process.execPath, [scopePath, 'test', 'full'], { cwd: S, env, stdio: ['ignore', 'ignore', 'pipe'] });
  const out = { err: '' };
  child.stderr.on('data', (c) => (out.err += c));
  return { child, out, done: new Promise((resolve) => child.on('exit', (code) => resolve(code))) };
};
const waitCommand = `until [ -e ${go} ]; do sleep 0.05; done`;
// A `start` record as `appendTrace` writes it.
const start = (id, run, pid, boot, procStartMs) => ({ ts: '2026-01-01T00:00:00.000Z', slice: '03', kind: 'start', id, run, pid, boot, ...(procStartMs === undefined ? {} : { procStart: procStartMs }) });
const bootNow = () => Math.round(Date.now() - require('node:os').uptime() * 1000);

test('A run writes a start record before its command starts and a run record of the same id after; the start records no caller data.', () => {
  reset();
  verif(`grep -c '"kind":"start"' ${traceFile} > ${D}/seen; true`, 'true');
  assert.equal(verb(['full']).status, 0);
  assert.equal(fs.readFileSync(path.join(D, 'seen'), 'utf8').trim(), '1', 'the start record was in the trace while the command ran');
  const starts = ofKind('start');
  assert.equal(starts.length, 1);
  const { id, run, pid, boot } = starts[0];
  assert.match(id, /^[0-9a-z]{9}-\d+-[0-9a-f]{4}$/, 'the run id its tail is named by');
  assert.equal(run, 'full');
  assert.ok(Number.isInteger(pid) && Number.isInteger(boot));
  assert.deepEqual(Object.keys(starts[0]).filter((k) => k !== 'procStart'), ['ts', 'slice', 'kind', 'id', 'run', 'pid', 'boot'], 'fixed fields, the process start absent only where it cannot be read');
  assert.equal(ofKind('run')[0].id, id, 'the run record carries the start\'s id');
  assert.ok(events().findIndex((e) => e.kind === 'start') < events().findIndex((e) => e.kind === 'run'), 'the start comes first');
});

test('While the command runs the start reads running with its start time; after the run ends it reads ended.', async () => {
  reset();
  fs.rmSync(go, { force: true });
  verif(waitCommand, 'true');
  const { done } = spawnVerb();
  try {
    await until('the start record', () => ofKind('start').length === 1);
    const [s] = runStarts(events());
    assert.equal(s.state, 'running');
    assert.equal(s.id, ofKind('start')[0].id);
    assert.equal(s.kind, 'full');
    assert.equal(s.at, ofKind('start')[0].ts, 'the start time is the record\'s timestamp');
    fs.writeFileSync(go, '');
    assert.equal(await done, 0);
    assert.equal(runStarts(events())[0].state, 'ended');
  } finally {
    // The command runs in its own process group, so only the marker ends it on a failed path.
    fs.writeFileSync(go, '');
    await done;
    fs.rmSync(go, { force: true });
  }
});

test('A verb killed mid-run leaves its start ended unrecorded even while the command\'s group lingers.', async () => {
  reset();
  const pidFile = path.join(D, 'lingerpid');
  fs.rmSync(pidFile, { force: true });
  verif(`trap "" TERM; echo $$ > ${pidFile}; exec sleep 120`, 'true');
  const { child, done } = spawnVerb();
  try {
    await until('the command', () => fs.existsSync(pidFile) && ofKind('start').length === 1);
    child.kill('SIGKILL');
    await done;
    const linger = Number(fs.readFileSync(pidFile, 'utf8'));
    await until('the verb to be gone', () => { try { process.kill(child.pid, 0); return false; } catch { return true; } });
    assert.doesNotThrow(() => process.kill(linger, 0), 'the command\'s process still lingers');
    const [s] = runStarts(events());
    assert.equal(s.state, 'ended unrecorded');
    assert.equal(ofKind('run').length, 0, 'no run record was written');
    assert.ok(linger > 0);
  } finally {
    try { process.kill(Number(fs.readFileSync(pidFile, 'utf8')), 'SIGKILL'); } catch { /* gone */ }
  }
});

test('A start of another boot reads ended unrecorded even when its pid is alive; a start matched by a run record of its id reads ended.', () => {
  const live = start('a-1-0000', 'full', process.pid, bootNow());
  const other = start('b-2-0000', 'full', process.pid, bootNow() - 3600000 * 24);
  const dead = start('c-3-0000', 'path', 2147483646, bootNow());
  const matched = { ts: 'x', slice: '03', kind: 'run', id: 'a-1-0000', run: 'full', outcome: 'pass' };
  assert.deepEqual(runStarts([live, other, dead]).map((s) => s.state), ['running', 'ended unrecorded', 'ended unrecorded']);
  assert.deepEqual(runStarts([live, matched]).map((s) => s.state), ['ended']);
  const lookalike = { ...matched, id: undefined, command: 'a-1-0000', dir: 'a-1-0000' };
  assert.deepEqual(runStarts([live, lookalike]).map((s) => s.state), ['running'], 'a command or directory equal to the id is no match');
});

test('A start whose pid is alive but belongs to another process reads ended unrecorded; a start with no process start reads as before.', () => {
  if (procStart(process.pid) === null) return; // no `ps` (Windows): the process start is never written
  const mine = procStart(process.pid);
  const reused = start('a-1-0000', 'full', process.pid, bootNow(), mine - 3600000);
  const same = start('b-2-0000', 'full', process.pid, bootNow(), mine);
  const old = start('c-3-0000', 'full', process.pid, bootNow());
  assert.deepEqual(runStarts([reused, same, old]).map((s) => s.state), ['ended unrecorded', 'running', 'running']);
});

test('A start whose process start moved by a wall-clock step of a minute still reads running.', () => {
  if (procStart(process.pid) === null) return; // no `ps` (Windows): the process start is never written
  assert.deepEqual(runStarts([start('a-1-0000', 'full', process.pid, bootNow(), procStart(process.pid) - 60000)]).map((s) => s.state), ['running']);
});

test('A process start reads the same to readers in different time zones, so a start one zone recorded reads running to another.', () => {
  if (procStart(process.pid) === null) return; // no `ps` (Windows): the process start is never written
  const lib = path.join(__dirname, '..', 'plugin', 'lib', 'test-slots.js');
  const readIn = (tz) => Number(spawnSync(process.execPath, ['-e', `process.stdout.write(String(require(${JSON.stringify(lib)}).procStart(${process.pid})))`], { encoding: 'utf8', env: { ...process.env, TZ: tz } }).stdout);
  // `ps` honours a POSIX `TZ` such as `<+05>-5` that Node's own date parsing reads otherwise, so a reading taken in the reader's
  // zone lands hours off.
  const east = readIn('Pacific/Kiritimati');
  assert.equal(readIn('<+05>-5'), east, 'every reader reads one start');
  assert.ok(Math.abs(east - Date.now()) < 24 * 3600000 && east <= Date.now(), 'the reading is the start in epoch ms: ' + east);
  assert.deepEqual(runStarts([start('a-1-0000', 'full', process.pid, bootNow(), east)]).map((s) => s.state), ['running']);
});

test('A run records its own process start beside its pid.', () => {
  reset();
  verif('true', 'true');
  assert.equal(verb(['full']).status, 0);
  const s = ofKind('start')[0];
  if (process.platform === 'win32') assert.equal(s.procStart, undefined);
  else assert.ok(Math.abs(s.procStart - Date.now()) < 600000, 'procStart is the verb\'s start time: ' + JSON.stringify(s));
});

test('A run waiting for a slot writes no start record, and a reused pass writes none.', async () => {
  reset();
  fs.rmSync(go, { force: true });
  verif(waitCommand, 'true');
  const first = spawnVerb();
  let second;
  try {
    await until('the first start', () => ofKind('start').length === 1);
    second = spawnVerb();
    await until('the second verb to wait for the slot', () => /waiting for a test slot/.test(second.out.err));
    assert.equal(ofKind('start').length, 1, 'the waiting run wrote no start');
    fs.writeFileSync(go, '');
    assert.equal(await first.done, 0);
    assert.equal(await second.done, 0);
  } finally {
    // The command runs in its own process group, so only the marker ends it on a failed path.
    fs.writeFileSync(go, '');
    await first.done;
    if (second) await second.done;
    fs.rmSync(go, { force: true });
  }
  assert.equal(ofKind('start').length, 1, 'the second run found the first one\'s pass and was reused, so it wrote no start');
  reset();
  verif('true', 'true');
  assert.equal(verb(['full']).status, 0);
  assert.equal(verb(['full']).status, 0);
  assert.equal(ofKind('start').length, 1, 'the reused pass wrote no start');
  const [ran, reused] = ofKind('run');
  assert.notEqual(reused.id, ran.id, 'and its record shares no start\'s id');
});

test('`scope.js trace --kind start` is accepted and shows the start records.', () => {
  reset();
  verif('true', 'true');
  assert.equal(verb(['full']).status, 0);
  const r = cli(['trace', '--kind', 'start', '--root', path.dirname(traceFile)]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout.trim()).kind, 'start');
});
