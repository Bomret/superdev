'use strict';

const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `test` verb, the `run-start` line a run writes once it holds the test slot and before its
// command starts, the `start=<run id>` mark of the matching `run` line, and `lib/run-starts.js`'s reading of a start as running,
// ended, or ended unrecorded, whatever time zone the reader runs in (ADR 0316, ADR 0317, INV-0117, INV-0212).

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { testVerbFixture, scopePath } = require('./scope-setup');
const { readTrace, traceLine } = require('../plugin/lib/trace-log.js');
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
  for (let i = 0; i < 600; i++) {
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

test('A run writes a run-start line before its command starts and a run line carrying start=<id> after; the line records no caller data.', () => {
  reset();
  verif(`grep -c " run-start " ${traceFile} > ${D}/seen; true`, 'true');
  assert.equal(verb(['full']).status, 0);
  assert.equal(fs.readFileSync(path.join(D, 'seen'), 'utf8').trim(), '1', 'the start line was in the trace while the command ran');
  const starts = ofKind('run-start');
  assert.equal(starts.length, 1);
  const [id, kind, pid, boot] = starts[0].fields;
  assert.match(id, /^[0-9a-z]{9}-\d+-[0-9a-f]{4}$/, 'the run id slice 01 names its tail by');
  assert.equal(kind, 'full');
  assert.match(pid, /^\d+$/);
  assert.match(boot, /^\d+$/);
  assert.ok([4, 5].includes(starts[0].fields.length), 'a fixed arity, the process start field absent only where it cannot be read');
  const run = ofKind('run')[0];
  assert.ok(run.fields.includes(`start=${id}`), 'the run line names the start: ' + run.fields);
  assert.ok(events().findIndex((e) => e.kind === 'run-start') < events().findIndex((e) => e.kind === 'run'), 'the start comes first');
});

test('While the command runs the start reads running with its start time; after the run ends it reads ended.', async () => {
  reset();
  fs.rmSync(go, { force: true });
  verif(waitCommand, 'true');
  const { done } = spawnVerb();
  await until('the start line', () => ofKind('run-start').length === 1);
  const [s] = runStarts(events());
  assert.equal(s.state, 'running');
  assert.equal(s.id, ofKind('run-start')[0].fields[0]);
  assert.equal(s.kind, 'full');
  assert.equal(s.at, ofKind('run-start')[0].ts, 'the start time is the line\'s timestamp');
  fs.writeFileSync(go, '');
  assert.equal(await done, 0);
  assert.equal(runStarts(events())[0].state, 'ended');
  fs.rmSync(go, { force: true });
});

test('A verb killed mid-run leaves its start ended unrecorded even while the command\'s group lingers.', async () => {
  reset();
  const pidFile = path.join(D, 'lingerpid');
  fs.rmSync(pidFile, { force: true });
  verif(`trap "" TERM; echo $$ > ${pidFile}; while :; do sleep 0.1; done`, 'true');
  const { child, done } = spawnVerb();
  try {
    await until('the command', () => fs.existsSync(pidFile) && ofKind('run-start').length === 1);
    child.kill('SIGKILL');
    await done;
    const linger = Number(fs.readFileSync(pidFile, 'utf8'));
    await until('the verb to be gone', () => { try { process.kill(child.pid, 0); return false; } catch { return true; } });
    assert.doesNotThrow(() => process.kill(linger, 0), 'the command\'s process still lingers');
    const [s] = runStarts(events());
    assert.equal(s.state, 'ended unrecorded');
    assert.equal(ofKind('run').length, 0, 'no run line was written');
    assert.ok(linger > 0);
  } finally {
    try { process.kill(Number(fs.readFileSync(pidFile, 'utf8')), 'SIGKILL'); } catch { /* gone */ }
  }
});

test('A start of another boot reads ended unrecorded even when its pid is alive; a start matched by a run line reads ended.', () => {
  const line = (fields) => readTrace(traceLine({ slice: '03', kind: 'run-start', fields }))[0];
  const live = line(['a-1-0000', 'full', String(process.pid), String(Date.now() - require('node:os').uptime() * 1000)]);
  const other = line(['b-2-0000', 'full', String(process.pid), String(Date.now() - require('node:os').uptime() * 1000 - 3600000 * 24)]);
  const dead = line(['c-3-0000', 'path', '2147483646', String(Date.now() - require('node:os').uptime() * 1000)]);
  const matched = { ts: 'x', slice: '03', agent: 'main', kind: 'run', fields: ['full', 'pass', 's', 'clean', '-', '1', 'c', '.', 'h', 'start=a-1-0000'] };
  assert.deepEqual(runStarts([live, other, dead]).map((s) => s.state), ['running', 'ended unrecorded', 'ended unrecorded']);
  assert.deepEqual(runStarts([live, matched]).map((s) => s.state), ['ended']);
  const lookalike = { ...matched, fields: ['full', 'pass', 's', 'clean', '-', '1', 'start=a-1-0000', 'start=a-1-0000', 'h'] };
  assert.deepEqual(runStarts([live, lookalike]).map((s) => s.state), ['running'], 'a command or directory beginning start= is no mark');
});

test('A start whose pid is alive but belongs to another process reads ended unrecorded; a start with no process start field reads as before.', () => {
  const line = (fields) => readTrace(traceLine({ slice: '03', kind: 'run-start', fields }))[0];
  const boot = String(Math.round(Date.now() - require('node:os').uptime() * 1000));
  if (procStart(process.pid) === null) return; // no `ps` (Windows): the start field is never written
  const mine = String(procStart(process.pid));
  const reused = line(['a-1-0000', 'full', String(process.pid), boot, String(procStart(process.pid) - 3600000)]);
  const same = line(['b-2-0000', 'full', String(process.pid), boot, mine]);
  const old = line(['c-3-0000', 'full', String(process.pid), boot]);
  assert.deepEqual(runStarts([reused, same, old]).map((s) => s.state), ['ended unrecorded', 'running', 'running']);
});

test('A start whose process start moved by a wall-clock step of a minute still reads running.', () => {
  if (procStart(process.pid) === null) return; // no `ps` (Windows): the start field is never written
  const boot = String(Math.round(Date.now() - require('node:os').uptime() * 1000));
  const stepped = readTrace(traceLine({ slice: '03', kind: 'run-start', fields: ['a-1-0000', 'full', String(process.pid), boot, String(procStart(process.pid) - 60000)] }))[0];
  assert.deepEqual(runStarts([stepped]).map((s) => s.state), ['running']);
});

test('A process start reads the same to readers in different time zones, so a start one zone recorded reads running to another.', () => {
  if (procStart(process.pid) === null) return; // no `ps` (Windows): the start field is never written
  const lib = path.join(__dirname, '..', 'plugin', 'lib', 'test-slots.js');
  const readIn = (tz) => Number(spawnSync(process.execPath, ['-e', `process.stdout.write(String(require(${JSON.stringify(lib)}).procStart(${process.pid})))`], { encoding: 'utf8', env: { ...process.env, TZ: tz } }).stdout);
  // `ps` honours a POSIX `TZ` such as `<+05>-5` that Node's own date parsing reads otherwise, so a reading taken in the reader's
  // zone lands hours off; the named zones span UTC+14 to UTC-10.
  const east = readIn('Pacific/Kiritimati');
  assert.deepEqual([readIn('Pacific/Honolulu'), readIn('<+05>-5')], [east, east], 'every reader reads one start');
  assert.ok(Math.abs(east - Date.now()) < 24 * 3600000 && east <= Date.now(), 'the reading is the start in epoch ms: ' + east);
  const boot = String(Math.round(Date.now() - require('node:os').uptime() * 1000));
  const recorded = readTrace(traceLine({ slice: '03', kind: 'run-start', fields: ['a-1-0000', 'full', String(process.pid), boot, String(east)] }))[0];
  assert.deepEqual(runStarts([recorded]).map((s) => s.state), ['running']);
});

test('A run records its own process start beside its pid.', () => {
  reset();
  verif('true', 'true');
  assert.equal(verb(['full']).status, 0);
  const f = ofKind('run-start')[0].fields;
  if (process.platform === 'win32') assert.equal(f.length, 4);
  else assert.ok(Math.abs(Number(f[4]) - Date.now()) < 600000, 'the fifth field is the verb\'s start time: ' + f);
});

test('A run waiting for a slot writes no start line, and a reused pass writes none.', async () => {
  reset();
  fs.rmSync(go, { force: true });
  verif(waitCommand, 'true');
  const first = spawnVerb();
  await until('the first start', () => ofKind('run-start').length === 1);
  const second = spawnVerb();
  await until('the second verb to wait for the slot', () => /waiting for a test slot/.test(second.out.err));
  assert.equal(ofKind('run-start').length, 1, 'the waiting run wrote no start');
  fs.writeFileSync(go, '');
  assert.equal(await first.done, 0);
  assert.equal(await second.done, 0);
  assert.equal(ofKind('run-start').length, 1, 'the second run found the first one\'s pass and was reused, so it wrote no start');
  reset();
  verif('true', 'true');
  assert.equal(verb(['full']).status, 0);
  assert.equal(verb(['full']).status, 0);
  assert.equal(ofKind('run-start').length, 1, 'the reused pass wrote no start');
  const reused = ofKind('run')[1];
  assert.ok(reused.fields.some((f) => f.startsWith('reused=')) && !reused.fields.some((f) => f.startsWith('start=')), 'and its line has no start mark');
});

test('`scope.js trace --kind run-start` is accepted and shows the start lines.', () => {
  reset();
  verif('true', 'true');
  assert.equal(verb(['full']).status, 0);
  const r = cli(['trace', '--kind', 'run-start', '--root', path.dirname(traceFile)]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, / run-start /);
});
