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
const { AGENT_RE, appendHint, appendStop } = require('../plugin/lib/steering.js');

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

const STEPS = ['review-step', 'document-step', 'submit-pr-step', 'ship-step', 'verify-ship-step', 'wrap-up-step'];

test('--agent controller reaches the main loop or a step agent and never a worker agent', () => {
  const file = steeringFile(['controller', 'for the controller']);
  assert.strictEqual(context(run(implementer(), file)), null);
  assert.strictEqual(context(run(reviewer, file)), null);
  assert.strictEqual(context(run(call({ agent_id: 'g', agent_type: 'general-purpose' }), file)), null);
  assert.match(context(run(call(), file)), /for the controller/);
});

test('a controller hint goes to the first claimer among the main loop and a step agent, in every prefix spelling', () => {
  for (const step of STEPS) {
    for (const prefix of ['', 'superdev:', 'superdev_', 'superdev-']) {
      const file = steeringFile(['controller', 'for the step']);
      assert.match(context(run(call({ agent_id: 's', agent_type: `${prefix}${step}` }), file)), /for the step/, `${prefix}${step}`);
      assert.strictEqual(context(run(call(), file)), null, 'the main loop finds it taken');
    }
  }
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

const stopFile = (...hints) => {
  const file = steeringFile(...hints);
  appendStop(file);
  return file;
};
const bash = (command, extra = {}) => call({ tool_name: 'Bash', tool_input: { command }, ...extra });
const denied = (r, pattern) => { assert.strictEqual(r.status, 2, `${r.stdout}${r.stderr}`); assert.match(r.stderr, new RegExp(pattern.source, 'i')); };

test('with a stop in force every call carrying agent_id is denied with the stop reason', () => {
  const file = stopFile();
  for (const tool_name of ['Read', 'Bash', 'Edit']) denied(run(call({ agent_id: 'a1', agent_type: 'superdev:implementer', tool_name }), file), /stop and return at once/);
  denied(run(call({ agent_id: 'g', agent_type: 'general-purpose' }), file), /stop and return at once/);
});

test('with a stop in force the controller is denied Agent, SendMessage, Edit, Write, and NotebookEdit and keeps Read', () => {
  const file = stopFile();
  for (const tool_name of ['Agent', 'SendMessage', 'Edit', 'Write', 'NotebookEdit']) denied(run(call({ tool_name }), file), /conducted: stopped/);
  assert.strictEqual(run(call({ tool_name: 'Read' }), file).status, 0);
});

test('with a stop in force the controller\'s Bash call passes whatever its text', () => {
  const file = stopFile();
  for (const c of ['ls', '', 'node "/p/plugin/scripts/scope.js" step block > src/x.js', 'rm -rf x\nls']) {
    assert.strictEqual(run(bash(c), file).status, 0, c);
  }
});

test('with a stop in force a step agent\'s and a worker\'s Bash call are denied whatever its text', () => {
  const file = stopFile();
  for (const type of ['superdev:review-step', 'superdev:implementer']) {
    denied(run(bash('node "/p/plugin/scripts/scope.js" step block', { agent_id: 'a', agent_type: type }), file), /stop and return at once/);
  }
});

test('a stop and a pending hint together deny the call and leave the hint pending', () => {
  const file = stopFile(['*', 'later']);
  denied(run(implementer(), file), /stop and return/);
  denied(run(call({ tool_name: 'Agent' }), file), /stop/);
  assert.ok(!fs.existsSync(`${file}.taken.1`));
});

test('a controller call a stop lets through claims no entry and delivers no pending hint', () => {
  const file = stopFile(['*', 'later'], ['controller', 'also later']);
  const r = run(call({ tool_name: 'Read' }), file);
  assert.strictEqual(context(r), null);
  const s = run(bash('node "/p/plugin/scripts/scope.js" step block --root /r'), file);
  assert.strictEqual(context(s), null);
  for (const n of [1, 2, 3]) assert.ok(!fs.existsSync(`${file}.taken.${n}`), `taken.${n}`);
});

test('a file with no stop denies nothing, and a malformed file with a stop line denies nothing', () => {
  assert.strictEqual(run(bash('git push'), steeringFile(['*', 'x'])).status, 0);
  const bad = stopFile();
  fs.appendFileSync(bad, 'junk\n');
  assert.strictEqual(run(implementer(), bad).status, 0);
});

test('every agent body under plugin/agents has a name the lib\'s agent-name pattern accepts', () => {
  const dir = path.join(__dirname, '..', 'plugin', 'agents');
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.md'))) {
    const m = /^name:\s*(\S+)\s*$/m.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
    assert.ok(m && AGENT_RE.test(m[1]), f);
  }
});

test('the lib\'s agent-name pattern accepts each superdev agent and each step agent in every prefix spelling, and nothing else', () => {
  for (const name of [...STEPS, 'implementer', 'slice-reviewer', 'doc-writer']) {
    for (const prefix of ['', 'superdev:', 'superdev_', 'superdev-']) assert.ok(AGENT_RE.test(`${prefix}${name}`), `${prefix}${name}`);
  }
  for (const name of ['general-purpose', 'Explore', 'other:review-step', 'review-step-x']) assert.ok(!AGENT_RE.test(name), name);
});
