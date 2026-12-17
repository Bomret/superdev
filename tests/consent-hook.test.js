'use strict';

// Suite for plugin/hooks/consent.js (ADR 0334, INV-0254): the hook that passes the operator's answer or typed command to `scope.js consent record`.
// Each case runs the hook as a process, as Claude Code does. A case that needs a different `scope.js` copies the hook and its lib module into a
// temporary plugin directory beside a `scope.js` of its own, so the shipped code carries no seam (ADR 0154).

require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { SPAWN_CEILING_MS, spawnDecided } = require('./spawn-verdict');

const plugin = path.join(__dirname, '..', 'plugin');
const scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'consent-hook-')));
after(() => fs.rmSync(scratch, { recursive: true, force: true }));
let seq = 0;

const SESSION = '11111111-2222-4333-8444-555555555555';

// A plugin directory whose `scope.js` is `body`: the hook, its module, and the module's own requires are copies of the shipped ones.
function pluginWith(body) {
  const root = path.join(scratch, `plugin${seq++}`);
  fs.cpSync(path.join(plugin, 'hooks', 'consent.js'), path.join(root, 'hooks', 'consent.js'));
  fs.cpSync(path.join(plugin, 'lib', 'consent-hook.js'), path.join(root, 'lib', 'consent-hook.js'));
  fs.cpSync(path.join(plugin, 'lib', 'drive-path.js'), path.join(root, 'lib', 'drive-path.js'));
  if (body !== null) {
    fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(root, 'scripts', 'scope.js'), body);
  }
  return root;
}
// A repository holding one run root, and the directory a hook input names as its cwd.
function runDir() {
  const top = path.join(scratch, `repo${seq++}`);
  fs.mkdirSync(path.join(top, '.superdev', 'scopes', 'alpha'), { recursive: true });
  fs.writeFileSync(path.join(top, '.superdev', 'scopes', 'alpha', 'ledger.md'), '# Ledger\n\n**Stage:** submitted\n');
  return top;
}
const hook = (root, input) => {
  const r = spawnDecided(process.execPath, [path.join(root, 'hooks', 'consent.js')], {
    input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8'
  }, 'consent hook');
  return r;
};
// A `scope.js` that appends one line, its argv and stdin, to `marker`.
const spy = (marker) => `require('fs').appendFileSync(${JSON.stringify(marker)}, JSON.stringify({ argv: process.argv.slice(2), stdin: require('fs').readFileSync(0, 'utf8') }) + '\\n');\n`;
const prompt = (cwd) => ({ hook_event_name: 'UserPromptSubmit', session_id: SESSION, cwd, prompt: '/superdev:ship alpha', transcript_path: '/x.jsonl' });
// The hook starts `scope.js` detached and exits, so a case waits for the line the spy writes: up to a bound that only ends a wait for a spy that never runs.
async function lines(marker, count) {
  for (const until = Date.now() + SPAWN_CEILING_MS; Date.now() < until;) {
    const got = fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
    if (got.length >= count) return got;
    await new Promise((r) => setTimeout(r, 50));
  }
  return [];
}

function assertQuiet(r) {
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, '', 'the hook prints nothing on stdout');
}

test('A prompt in a directory holding a run reaches `scope.js consent record --wait` with the input exactly as given.', async () => {
  const marker = path.join(scratch, `m${seq++}.log`);
  const root = pluginWith(spy(marker));
  const input = prompt(runDir());
  assertQuiet(hook(root, input));
  assert.deepStrictEqual(await lines(marker, 1), [{ argv: ['consent', 'record', '--wait', '30'], stdin: JSON.stringify(input) }]);
});

// A case that expects no spawn runs the hook on the input that must not spawn, then on one that must, and shows the marker holds the second's line alone.
test('Only a PostToolUse of AskUserQuestion reaches the verb, and any other tool call does not.', async () => {
  const marker = path.join(scratch, `m${seq++}.log`);
  const root = pluginWith(spy(marker));
  const cwd = runDir();
  assertQuiet(hook(root, { hook_event_name: 'PostToolUse', tool_name: 'Bash', cwd }));
  assertQuiet(hook(root, { hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion', cwd }));
  const control = { hook_event_name: 'PostToolUse', tool_name: 'AskUserQuestion', cwd };
  assertQuiet(hook(root, control));
  assert.deepStrictEqual((await lines(marker, 1)).map((l) => l.stdin), [JSON.stringify(control)]);
});

test('A directory holding no superdev run spawns no `scope.js`.', async () => {
  const marker = path.join(scratch, `m${seq++}.log`);
  const root = pluginWith(spy(marker));
  const bare = path.join(scratch, `bare${seq++}`);
  fs.mkdirSync(path.join(bare, '.superdev', 'scopes', 'empty'), { recursive: true });
  assertQuiet(hook(root, prompt(bare)));
  const control = prompt(runDir());
  assertQuiet(hook(root, control));
  assert.deepStrictEqual((await lines(marker, 1)).map((l) => l.stdin), [JSON.stringify(control)]);
});

test('The hook exits 0 and prints nothing for malformed input.', () => {
  const root = pluginWith(spy(path.join(scratch, 'unused.json')));
  for (const input of ['', 'not json', '[]', 'null', '{}', JSON.stringify(prompt(42))]) assertQuiet(hook(root, input));
});

test('The hook exits 0 and prints nothing when scope.js is missing, fails, exits 2, or prints.', () => {
  const cwd = runDir();
  for (const body of [null, 'process.exit(2);', 'throw new Error("boom");', 'console.log("noise"); console.error("noise");']) assertQuiet(hook(pluginWith(body), prompt(cwd)));
});

test('The hook exits 0 and prints nothing when its lib module fails to load, and starts no scope.js.', async () => {
  const marker = path.join(scratch, `m${seq++}.log`);
  const root = pluginWith(spy(marker));
  fs.rmSync(path.join(root, 'lib', 'consent-hook.js'));
  assertQuiet(hook(root, prompt(runDir())));
  const control = pluginWith(spy(marker));
  assertQuiet(hook(control, prompt(runDir())));
  assert.strictEqual((await lines(marker, 1)).length, 1, 'only the intact plugin started scope.js');
});

// The hook starts the verb detached and never waits for it. The spy records its own pid, then waits for a release file the
// case writes only after the hook returned. A hook that waits for the spy ends only at its own 5 s bound, so against the same-run baseline (a spy that
// ends at once) its run reads at least that bound. The hook has exited when `spawnSync` returns, so the case asserts the spy's pid still answers, and releases the spy.
const HOOK_BOUND_MS = 5000;
const alive = (pid) => {
  try { process.kill(pid, 0); return true; } catch (e) { if (e.code === 'ESRCH') return false; throw e; }
};
test('A scope.js that outlives the hook is left running, and the hook exits 0 with nothing printed.', async () => {
  const took = (root) => {
    const t = process.hrtime.bigint();
    assertQuiet(hook(root, prompt(runDir())));
    return Number((process.hrtime.bigint() - t) / 1000000n);
  };
  const baseline = took(pluginWith(''));
  const pids = path.join(scratch, `pids${seq++}`);
  const release = path.join(scratch, `release${seq++}`);
  const root = pluginWith(`const fs = require('fs'); fs.writeFileSync(${JSON.stringify(pids)}, String(process.pid));
const t = setInterval(() => { if (fs.existsSync(${JSON.stringify(release)})) process.exit(0); }, 50);
setTimeout(() => process.exit(0), ${SPAWN_CEILING_MS}).unref(); void t;\n`);
  const elapsed = took(root);
  for (const until = Date.now() + SPAWN_CEILING_MS; Date.now() < until && !fs.existsSync(pids);) await new Promise((r) => setTimeout(r, 50));
  assert.ok(fs.existsSync(pids), 'the verb started');
  const spy = Number(fs.readFileSync(pids, 'utf8'));
  try {
    assert.ok(elapsed < HOOK_BOUND_MS || baseline >= HOOK_BOUND_MS, `the hook ended at its own ${HOOK_BOUND_MS} ms bound: it waited for its child (${elapsed} ms against a ${baseline} ms baseline)`);
    assert.strictEqual(alive(spy), true, 'the verb still runs after the hook exited');
  } finally {
    fs.writeFileSync(release, '');
  }
  for (const until = Date.now() + SPAWN_CEILING_MS; Date.now() < until && alive(spy);) await new Promise((r) => setTimeout(r, 50));
  assert.strictEqual(alive(spy), false, 'the verb ended once released');
});

test('hooks.json registers the hook on PostToolUse for AskUserQuestion and on UserPromptSubmit.', () => {
  const hooks = JSON.parse(fs.readFileSync(path.join(plugin, 'hooks', 'hooks.json'), 'utf8')).hooks;
  const commands = (groups) => groups.flatMap((g) => g.hooks.map((h) => [g.matcher, h.command]));
  assert.deepStrictEqual(commands(hooks.PostToolUse), [['AskUserQuestion', 'node "${CLAUDE_PLUGIN_ROOT}/hooks/consent.js"']]);
  assert.deepStrictEqual(commands(hooks.UserPromptSubmit), [[undefined, 'node "${CLAUDE_PLUGIN_ROOT}/hooks/consent.js"']]);
});
