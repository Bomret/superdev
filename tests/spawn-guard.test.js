'use strict';

// Suite for plugin/hooks/spawn-guard.js (ADR 0307, INV-0230). Requires the hook (silent, ADR 0059 / issue #442's require.main
// guard) and calls its exported decide() directly, then runs the hook as a process to check the refusal's exit and stderr on
// PreToolUse(Agent), that a pass exits 0 silently, and that a copy of the hook with no plugin module beside it still refuses.

const { test, after } = require('node:test');
const assert = require('node:assert');
const cp = require('node:child_process');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { assertSpawnDecided } = require('./spawn-verdict');

const made = [];
after(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});

const hookPath = require.resolve('../plugin/hooks/spawn-guard.js');
const { decide, OURS } = require(hookPath);
const agentsDir = path.join(path.dirname(hookPath), '..', 'agents');

// A spawn by the agent `agent_type`, as a subagent (a non-empty `agent_id`) unless `agent_id` is given.
const spawn = (agent_type, tool_input, extra) => decide({ tool_name: 'Agent', agent_id: 'a1', agent_type, tool_input, ...extra });
const SPELLINGS = (name) => [name, `superdev:${name}`, `superdev_${name}`, `superdev-${name}`];

test('A superdev agent, in every prefixed spelling, may spawn Explore, Plan, or its own type in every prefixed spelling', () => {
  for (const caller of SPELLINGS('implementer').slice(1)) {
    for (const child of ['Explore', 'Plan', ...SPELLINGS('implementer').slice(1)]) {
      assert.equal(spawn(caller, { subagent_type: child, prompt: 'p' }).block, false, `${caller} spawning ${child} passes`);
    }
  }
});

// Claude Code reports a plugin agent's type prefixed, so a bare name is an adopter's own agent, never the caller's own (ADR 0309).
test('A superdev agent, in every prefixed spelling, spawning its own name bare is refused', () => {
  for (const caller of SPELLINGS('implementer').slice(1)) {
    assert.equal(spawn(caller, { subagent_type: 'implementer', prompt: 'p' }).block, true, `${caller} spawning a bare implementer is refused`);
  }
});

test('A superdev agent spawning another type, a case or prefix variant of Explore or Plan, or no type is refused', () => {
  const refused = [
    ['superdev:slice-reviewer', 'implementer'],
    ['superdev:slice-reviewer', 'superdev:implementer'],
    ['superdev:implementer', 'general-purpose'],
    ['superdev:implementer', 'explore'],
    ['superdev:implementer', 'superdev:Explore'],
    ['superdev:implementer', 'plan'],
    ['superdev:doc-reader', 'otherplugin:doc-reader'],
  ];
  for (const [caller, child] of refused) {
    assert.equal(spawn(caller, { subagent_type: child, prompt: 'p' }).block, true, `${caller} spawning ${child} is refused`);
  }
  assert.equal(spawn('superdev:implementer', { prompt: 'p' }).block, true, 'no subagent_type is refused');
  assert.equal(spawn('superdev:implementer', { subagent_type: '', prompt: 'p' }).block, true, 'an empty subagent_type is refused');
  const { reason } = spawn('superdev:slice-reviewer', { subagent_type: 'implementer', prompt: 'p' });
  for (const name of ['Explore', 'Plan', 'superdev:slice-reviewer', 'isolation']) assert.ok(reason.includes(name), `the reason names ${name}: ${reason}`);
});

test('A superdev agent spawning with isolation set, whatever its value, is refused', () => {
  for (const isolation of ['worktree', '', null]) {
    assert.equal(spawn('superdev:implementer', { subagent_type: 'Explore', prompt: 'p', isolation }).block, true, `isolation ${JSON.stringify(isolation)} is refused`);
  }
});

test('The controller, a main thread started as a superdev agent, and an agent that is not superdev, a bare superdev agent name included, pass whatever they spawn', () => {
  const anyType = ['general-purpose', 'superdev:implementer', 'Explore', 'otherplugin:x', undefined];
  for (const child of anyType) {
    const ti = { prompt: 'p', isolation: 'worktree', ...(child ? { subagent_type: child } : {}) };
    assert.equal(decide({ tool_name: 'Agent', tool_input: ti }).block, false, `the controller spawning ${child} passes`);
    assert.equal(decide({ tool_name: 'Agent', agent_type: 'superdev:implementer', tool_input: ti }).block, false, `a --agent main thread spawning ${child} passes`);
    assert.equal(spawn('superdev:implementer', ti, { agent_id: '' }).block, false, `an empty agent_id spawning ${child} passes`);
    for (const caller of ['otherplugin:implementer', 'general-purpose', 'Explore', 'implementer', 'slice-reviewer']) {
      assert.equal(spawn(caller, ti).block, false, `${caller} spawning ${child} passes`);
    }
  }
});

test('No dispatch is refused for naming no model', () => {
  for (const child of SPELLINGS('final-reviewer')) {
    assert.equal(decide({ tool_name: 'Agent', tool_input: { subagent_type: child, prompt: 'p' } }).block, false, `the controller dispatching ${child} with no model passes`);
  }
  assert.equal(spawn('superdev:implementer', { subagent_type: 'superdev:implementer', prompt: 'p' }).block, false, 'an own-type child with no model passes');
  assert.equal(decide({ tool_name: 'Bash', agent_id: 'a1', agent_type: 'superdev:implementer', tool_input: {} }).block, false, 'another tool passes');
});

test('Drift assertion: every agent basename under sibling agents/ must be covered by OURS, so a future agent added without guard coverage fails this suite.', () => {
  const basenames = fs
    .readdirSync(agentsDir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => f.slice(0, -3));
  const uncovered = basenames.filter((name) => !OURS.test(name));
  assert.deepEqual(uncovered, [], `agents/ uncovered by OURS: ${uncovered.join(', ')}`);
});

test('Every agent body under sibling agents/ lists Agent in its tools: frontmatter', () => {
  const lacking = fs
    .readdirSync(agentsDir)
    .filter((f) => f.endsWith('.md'))
    .filter((f) => {
      const tools = /^tools:(.*)$/m.exec(fs.readFileSync(path.join(agentsDir, f), 'utf8'));
      return !tools || !tools[1].split(',').map((t) => t.trim()).includes('Agent');
    });
  assert.deepEqual(lacking, [], `agent bodies without Agent in tools: ${lacking.join(', ')}`);
});

test('Run as a process: a refused spawn exits 2 with the reason on stderr; a pass, or PostToolUse, exits 0 silently. cwd is an empty directory.', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'spawn-guard-'));
  made.push(cwd);
  const run = (input) => {
    const r = cp.spawnSync(process.execPath, [hookPath], { input: JSON.stringify({ session_id: 's', cwd, ...input }), encoding: 'utf8', timeout: 30000 });
    assertSpawnDecided(r, 'running spawn-guard.js');
    return r;
  };
  const pre = (tool_input, who) => run({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_use_id: 't', tool_input, ...who });
  const sub = { agent_id: 'a1', agent_type: 'superdev:implementer' };
  const denied = pre({ subagent_type: 'general-purpose', prompt: 'p' }, sub);
  assert.strictEqual(denied.status, 2, 'a spawn of another type is refused');
  assert.strictEqual(denied.stderr, `${spawn('superdev:implementer', { subagent_type: 'general-purpose', prompt: 'p' }).reason}\n`, 'stderr carries the reason, one line');
  assert.ok(!denied.stderr.trimEnd().includes('\n'), 'the reason is one line');
  const bare = pre({ subagent_type: 'implementer', prompt: 'p' }, sub);
  assert.deepStrictEqual([bare.status, bare.stderr], [2, `${spawn('superdev:implementer', { subagent_type: 'implementer', prompt: 'p' }).reason}\n`], 'a bare self-spawn is refused with the reason, one line');
  assert.deepStrictEqual([pre({ subagent_type: 'Explore', prompt: 'p' }, sub), pre({ subagent_type: 'superdev:implementer', prompt: 'p' }, {})].map((r) => [r.status, r.stderr]), [[0, ''], [0, '']], 'an allowed spawn, and a modelless controller dispatch, pass');
  const post = run({ hook_event_name: 'PostToolUse', tool_name: 'Agent', tool_use_id: 't', ...sub, tool_input: { subagent_type: 'general-purpose' }, tool_response: {} });
  assert.deepStrictEqual([post.status, post.stderr], [0, ''], 'PostToolUse never refuses');
  assert.deepStrictEqual([run({}).status, cp.spawnSync(process.execPath, [hookPath], { input: '{', encoding: 'utf8', timeout: 30000 }).status], [0, 0], 'no event, or malformed JSON, passes');
});

test('A copy of the hook in a directory holding no plugin module still refuses a superdev agent spawning another type: exit 2 (INV-0230).', () => {
  const away = fs.mkdtempSync(path.join(os.tmpdir(), 'spawn-guard-away-'));
  made.push(away);
  const copy = path.join(away, 'hooks', 'spawn-guard.js');
  fs.mkdirSync(path.dirname(copy));
  fs.copyFileSync(hookPath, copy);
  const input = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_use_id: 't', agent_id: 'a1', agent_type: 'superdev:implementer', tool_input: { subagent_type: 'general-purpose', prompt: 'p' }, cwd: away });
  const r = cp.spawnSync(process.execPath, [copy], { input, encoding: 'utf8', timeout: 30000, cwd: away });
  assertSpawnDecided(r, 'running a copied spawn-guard.js');
  assert.strictEqual(r.status, 2, `the copy refuses: ${r.stderr}`);
  assert.match(r.stderr, /may spawn only Explore, Plan/);
});
