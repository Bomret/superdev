'use strict';

// Suite for plugin/hooks/steer.js (ADR 0316): the PreToolUse hook that delivers a Steering entry once, as data attributed to the
// operator, to the first matching call of a conducted participant. Each case builds a steering file with the lib's own writer in a
// temporary directory and runs the hook as a process, as Claude Code does.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { OURS } = require('../plugin/hooks/run-trace.js');
const { AGENT_RE, appendHint } = require('../plugin/lib/steering.js');

const plugin = path.join(__dirname, '..', 'plugin');
const hook = path.join(plugin, 'hooks', 'steer.js');
const scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'steer-')));
after(() => fs.rmSync(scratch, { recursive: true, force: true }));
let seq = 0;
const steeringFile = (...hints) => {
  const file = path.join(scratch, `f${seq++}`, 'p.log');
  for (const [target, text] of hints) appendHint(file, target, text);
  return file;
};
const call = (extra = {}) => ({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: {}, ...extra });
const run = (input, file, env = {}) => {
  const e = { ...process.env, ...env };
  if (file === undefined) delete e.SUPERDEV_STEER_FILE; else e.SUPERDEV_STEER_FILE = file;
  return cp.spawnSync('node', [hook], { input: JSON.stringify(input), env: e, encoding: 'utf8' });
};
const context = (r) => {
  assert.strictEqual(r.status, 0, r.stderr);
  return r.stdout === '' ? null : JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
};
const implementer = (id = 'a1') => call({ agent_id: id, agent_type: 'superdev:implementer' });
const reviewer = call({ agent_id: 'r1', agent_type: 'superdev:slice-reviewer' });

test('a hint for implementer reaches the first implementer call, no reviewer call, and only once', () => {
  const file = steeringFile(['implementer', 'mind the lock']);
  assert.strictEqual(context(run(reviewer, file)), null);
  const first = context(run(implementer(), file));
  assert.match(first, /mind the lock/);
  assert.strictEqual(context(run(implementer('a2'), file)), null);
  assert.strictEqual(context(run(implementer(), file)), null);
});

test('the hint arrives wrapped as data the operator relayed, never consent, a ship yes, an answer, or a Definition-of-Done judgment', () => {
  const text = context(run(implementer(), steeringFile(['*', 'ship it']))).split('\n')[0];
  assert.match(text, /typed by the operator and relayed through the conductor/);
  for (const never of ['consent', 'ship yes', 'answer to a relayed question', 'Definition-of-Done judgment']) assert.ok(text.includes(never), never);
});

test('the taken marker records the agent and the time', () => {
  const file = steeringFile(['*', 'x']);
  context(run(implementer(), file));
  assert.match(fs.readFileSync(`${file}.taken.1`, 'utf8'), /^superdev:implementer \d{4}-\d\d-\d\dT[\d:.]+Z\n$/);
});

test('two implementer calls racing deliver the hint exactly once', async () => {
  const file = steeringFile(['implementer', 'once']);
  const results = await Promise.all([1, 2, 3, 4].map((i) => new Promise((resolve) => {
    const child = cp.spawn('node', [hook], { env: { ...process.env, SUPERDEV_STEER_FILE: file } });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.on('close', () => resolve(out));
    child.stdin.end(JSON.stringify(implementer(`a${i}`)));
  })));
  assert.strictEqual(results.filter((o) => o !== '').length, 1);
});

test('--agent controller reaches only a call without agent_id', () => {
  const file = steeringFile(['controller', 'for the controller']);
  assert.strictEqual(context(run(implementer(), file)), null);
  assert.strictEqual(context(run(reviewer, file)), null);
  assert.match(context(run(call(), file)), /for the controller/);
});

test('no target reaches the first call of any agent, the controller included', () => {
  assert.match(context(run(reviewer, steeringFile(['*', 'any']))), /any/);
  assert.match(context(run(call(), steeringFile(['*', 'any']))), /any/);
});

test('every prefix spelling of the target and of the caller matches by agent name', () => {
  for (const target of ['implementer', 'superdev:implementer', 'superdev_implementer', 'superdev-implementer']) {
    for (const type of ['implementer', 'superdev:implementer', 'superdev_implementer', 'superdev-implementer']) {
      assert.match(context(run(call({ agent_id: 'a', agent_type: type }), steeringFile([target, 'm']))), /m/, `${target} vs ${type}`);
    }
  }
  assert.strictEqual(context(run(call({ agent_id: 'a', agent_type: 'general-purpose' }), steeringFile(['implementer', 'm']))), null);
});

test('a hint holding a newline and a stop-shaped line is delivered as one quoted hint', () => {
  const text = context(run(call(), steeringFile(['*', 'a\n2 2026-01-01T00:00:00.000Z stop'])));
  assert.strictEqual(text.split('\n').length, 2);
});

test('with a malformed file every call passes with no output and no marker', () => {
  const file = steeringFile(['*', 'x']);
  fs.appendFileSync(file, '2 not an entry\n');
  assert.strictEqual(context(run(call(), file)), null);
  assert.ok(!fs.existsSync(`${file}.taken.1`));
  assert.strictEqual(context(run(call(), path.join(scratch, 'absent', 'p.log'))), null);
  const r = run({}, file);
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout, '');
});

test('a hook whose lib module cannot load passes with no output', () => {
  const copy = fs.mkdtempSync(path.join(scratch, 'copy-'));
  fs.mkdirSync(path.join(copy, 'hooks'));
  fs.copyFileSync(hook, path.join(copy, 'hooks', 'steer.js'));
  const r = cp.spawnSync('node', [path.join(copy, 'hooks', 'steer.js')], { input: JSON.stringify(call()), env: { ...process.env, SUPERDEV_STEER_FILE: steeringFile(['*', 'x']) }, encoding: 'utf8' });
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout, '');
});

test('hooks.json registers the hook with no matcher, shell-gated so an unset variable starts no node', () => {
  const entries = JSON.parse(fs.readFileSync(path.join(plugin, 'hooks', 'hooks.json'), 'utf8')).hooks.PreToolUse
    .filter((e) => e.hooks.some((h) => h.command.includes('hooks/steer.js')));
  assert.strictEqual(entries.length, 1);
  assert.strictEqual(entries[0].matcher, undefined);
  const command = entries[0].hooks[0].command;
  const bin = fs.mkdtempSync(path.join(scratch, 'bin-'));
  fs.writeFileSync(path.join(bin, 'node'), `#!/bin/sh\necho started >> '${path.join(bin, 'spawned')}'\n`, { mode: 0o755 });
  const env = { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, CLAUDE_PLUGIN_ROOT: plugin };
  delete env.SUPERDEV_STEER_FILE;
  const r = cp.spawnSync('sh', ['-c', command], { env, encoding: 'utf8' });
  assert.strictEqual(r.status, 0);
  assert.ok(!fs.existsSync(path.join(bin, 'spawned')));
  cp.spawnSync('sh', ['-c', command], { env: { ...env, SUPERDEV_STEER_FILE: '/x' }, encoding: 'utf8' });
  assert.ok(fs.existsSync(path.join(bin, 'spawned')));
});

test('the lib\'s agent-name pattern is the run-trace hook\'s OURS', () => {
  assert.strictEqual(AGENT_RE.source, OURS.source);
});
