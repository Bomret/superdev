'use strict';

// Suite for the shipped tree's layout (ADR 0151): the CommonJS anchor covers plugin/lib/, every entry point under
// plugin/hooks/ and plugin/scripts/ exports exactly the names a requirer uses, and a name it
// re-exports from a module is that module's own.

const { test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const cp = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { assertSpawnDecided } = require('./spawn-verdict');

const made = [];
after(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});

const plugin = path.join(__dirname, '..', 'plugin');
const libFiles = fs.readdirSync(path.join(plugin, 'lib'), { recursive: true }).filter((n) => n.endsWith('.js'));
const hookFiles = fs.readdirSync(path.join(plugin, 'hooks')).filter((n) => n.endsWith('.js'));

// Checked first, before anything under plugin/ loads, so a broken anchor fails here.
test('The CommonJS anchor covers plugin/lib/: the nearest package.json above it is plugin/package.json, which carries `"type": "commonjs"`, and plugin/lib/ holds no `.mjs` file and no ESM syntax.', () => {
  const lib = path.join(plugin, 'lib');
  let dir = lib;
  while (!fs.existsSync(path.join(dir, 'package.json'))) dir = path.dirname(dir);
  assert.strictEqual(dir, plugin, 'plugin/package.json is the nearest package.json above plugin/lib/');
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(plugin, 'package.json'), 'utf8')).type, 'commonjs', 'plugin/package.json carries "type": "commonjs"');
  for (const name of fs.readdirSync(lib, { recursive: true })) {
    assert.ok(!name.endsWith('.mjs'), `plugin/lib/${name} is no .mjs file`);
    if (!name.endsWith('.js')) continue;
    const src = fs.readFileSync(path.join(lib, name), 'utf8');
    assert.doesNotMatch(src, /^\s*(?:import\s[\s\S]*?\sfrom\s|import\s*['"]|export\s)|\bimport\.meta\b/m, `plugin/lib/${name} carries no ESM syntax`);
  }
});

test('No module classifies a test command, and test-guard is the one raw-text hook that denies a runner in a run tree (ADR 0227, ADR 0312).', () => {
  assert.ok(!fs.existsSync(path.join(plugin, 'lib', 'test-runs.js')), 'no test-runs module');
  const hooks = JSON.parse(fs.readFileSync(path.join(plugin, 'hooks', 'hooks.json'), 'utf8'));
  const bash = hooks.hooks.PreToolUse.find((g) => g.matcher === 'Bash').hooks.map((h) => h.command);
  assert.ok(bash.some((c) => c.includes('hooks/test-guard.js')), 'hooks.json registers test-guard on PreToolUse(Bash)');
});

test('No hook refuses a scopetree\'s creation: a run recreates its own absent scopetree with a plain `git worktree add` (ADR 0227).', () => {
  assert.ok(!fs.existsSync(path.join(plugin, 'hooks', 'run-lock.js')), 'no run-lock hook');
  assert.ok(!/run-lock/.test(fs.readFileSync(path.join(plugin, 'hooks', 'hooks.json'), 'utf8')), 'hooks.json registers no run-lock');
});

test('superdev sends no operator alert: no hook denies an AskUserQuestion or blocks a Stop to prompt a PushNotification (ADR 0275).', () => {
  assert.ok(!fs.existsSync(path.join(plugin, 'hooks', 'operator-alert.js')), 'no operator-alert hook');
  assert.ok(!/operator-alert/.test(fs.readFileSync(path.join(plugin, 'hooks', 'hooks.json'), 'utf8')), 'hooks.json registers no operator-alert');
});

// A dropped or added export fails here.
test('The export names of each entry point, sorted.', () => {
  const EXPORTS = {
    'hooks/checkout-version-check.js': [],
    'hooks/merge-guard.js': ['decide'],
    'hooks/run-trace.js': ['OURS', 'decide', 'record'],
    'hooks/scope-prune.js': ['TTL_MS', 'branchNamesFrom', 'main', 'readBranch', 'readHeader', 'readStage', 'selectPrunable'],
    'hooks/slicetree-sweep.js': ['git', 'main', 'selectRemovable'],
    'hooks/steer.js': [],
    'hooks/test-guard.js': ['decide'],
    'hooks/tree-guard.js': ['decide'],
    'hooks/update-check.js': [],
    'scripts/kb-patch.js': ['merge'],
    'scripts/publish-kb.js': ['addParentLink', 'classifyBackend', 'hashBody',
      'parseCommandsTemplates', 'parseStagedPage', 'removeParentLink', 'resolveMainCheckout', 'run', 'runFind',
      'timeoutMs'],
    'scripts/scope.js': ['SLUG_RE', 'appendTrace', 'baseHistoryHasPatch', 'endRun', 'findCollisions', 'inProgressSlices',
      'isTestPath', 'publishText', 'readLedgerHeader', 'readTrace', 'run', 'testContainment',
      'verificationCommandsOf', 'watchMain'],
    'scripts/sketch-render.js': [],
  };
  for (const [rel, names] of Object.entries(EXPORTS)) {
    assert.deepStrictEqual(Object.keys(require(path.join(plugin, rel))).sort(), names, `${rel} exports exactly the names a requirer uses`);
  }
});

test('Each entry point re-exports names from the modules that hold them: each name is the module\'s own value, so a divergent local copy fails here.', () => {
  const RE_EXPORTS = {
    'scripts/kb-patch.js': { 'md-sections': ['merge'] },
    'scripts/publish-kb.js': { 'kb-staging': ['resolveMainCheckout'],
      'kb-backend-config': ['classifyBackend', 'parseCommandsTemplates'], 'kb-staged-page': ['parseStagedPage'],
      'kb-backend': ['runFind', 'timeoutMs', 'hashBody'],
      'kb-parent-link': ['addParentLink', 'removeParentLink'] },
    'scripts/scope.js': { 'run-supervision': ['endRun', 'watchMain'], verification: ['verificationCommandsOf', 'isTestPath'],
      'trace-log': ['appendTrace', 'readTrace'], ledger: ['readLedgerHeader', 'inProgressSlices', 'SLUG_RE'],
      'run-state': ['publishText'], containment: ['testContainment', 'baseHistoryHasPatch'], collisions: ['findCollisions'] },
  };
  for (const [rel, mods] of Object.entries(RE_EXPORTS)) {
    const entry = require(path.join(plugin, rel));
    for (const [mod, names] of Object.entries(mods)) {
      const own = require(path.join(plugin, 'lib', `${mod}.js`));
      for (const name of names) assert.strictEqual(entry[name], own[name], `${path.basename(rel)}'s ${name} is ${mod}.js's`);
    }
  }
});

// One process requires every file of both listings, so a module or hook added later is covered without an edit here.
// stdin is an empty pipe, so a hook missing its require.main guard would dispatch and write.
test('INV-0068: requiring a lib module or a hook prints nothing, spawns nothing, and exits nothing.', () => {
  const files = [...libFiles.map((n) => path.join('lib', n)), ...hookFiles.map((n) => path.join('hooks', n))];
  const child = `
    const cp = require('node:child_process');
    const out = process.stdout.write.bind(process.stdout);
    const bad = [];
    let cur;
    // A hook's main() runs after stdin ends, long after cur moved on, so the offender is the plugin file in the call stack.
    const who = () => (new Error().stack.match(/(?:lib|hooks)\\/[\\w.-]+\\.js/) || [cur])[0];
    for (const k of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) cp[k] = () => { bad.push(who() + ' spawns'); throw new Error('spawn'); };
    process.exit = () => { bad.push(who() + ' exits'); throw new Error('exit'); };
    process.stdout.write = process.stderr.write = () => { bad.push(who() + ' prints'); return true; };
    for (const f of ${JSON.stringify(files)}) {
      cur = f;
      try { require(require('node:path').join(${JSON.stringify(plugin)}, f)); } catch (e) { bad.push(f + ' throws ' + e.message); }
    }
    process.on('exit', () => out(JSON.stringify(bad)));`;
  // The child's environment names no real plugin root or data directory, so a hook that runs anyway
  // reaches nothing outside the test.
  const childData = fs.mkdtempSync(path.join(os.tmpdir(), 'plugin-layout-require-'));
  made.push(childData);
  const childEnv = { ...process.env, CLAUDE_PLUGIN_ROOT: '', CLAUDE_PLUGIN_DATA: childData };
  const r = cp.spawnSync(process.execPath, ['-e', child], { input: '', encoding: 'utf8', timeout: 60000, env: childEnv });
  assertSpawnDecided(r, 'requiring every lib module and hook');
  assert.deepStrictEqual([r.status, r.stderr, r.stdout], [0, '', '[]'], `requiring prints, spawns, and exits nothing: ${r.stdout} ${r.stderr}`);
  for (const n of libFiles) {
    assert.doesNotMatch(fs.readFileSync(path.join(plugin, 'lib', n), 'utf8'), /require\(['"]\.\.\/(?:scripts|hooks)\//, `lib/${n} requires no entry point`);
  }
});

// DIRECT holds one payload that the hook decides on, and a hook without an entry fails.
test('INV-0068: each hook run as a process acts.', () => {
  const git = (args, cwd) => cp.execFileSync('git', args, { cwd, stdio: 'ignore' });
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'plugin-layout-')));
  made.push(tmp);
  const dir = (name) => { const d = path.join(tmp, name); fs.mkdirSync(d, { recursive: true }); return d; };
  const repoIn = (name) => {
    const d = dir(name);
    git(['init', '-q', '-b', 'main'], d);
    git(['config', 'user.email', 'test@example.com'], d);
    git(['config', 'user.name', 'test'], d);
    fs.writeFileSync(path.join(d, 'a.txt'), 'a\n');
    git(['add', '.'], d);
    git(['commit', '-q', '-m', 'base'], d);
    return d;
  };
  const ledger = (rows) => '# Ledger — demo\n\n**Stage:** implementing\n\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n' +
    rows.map(([id, st]) => `| ${id} | #${id} | t | behavior | — | ${st} | — |`).join('\n') + '\n';
  const implementer = (extra) => ({ hook_event_name: 'PreToolUse', agent_id: 'a1', agent_type: 'superdev:implementer', session_id: 's', ...extra });

  // A repository holding a run root `s` with a slicetree `01` and a verification.md of two equal fences.
  const runRepo = repoIn('run-repo');
  const runRoot = path.join(runRepo, '.superdev', 'scopes', 's');
  const slicetree = path.join(runRoot, 'slicetrees', '01');
  fs.mkdirSync(path.join(slicetree, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(runRoot, 'ledger.md'), ledger([['01', 'in-progress']]));
  fs.writeFileSync(path.join(slicetree, 'docs', 'agents', 'verification.md'), '# Verification\n\n```sh\nnpm test\n```\n\n```sh\nnpm test\n```\n\n## Test runners\n\n- `node tests/`\n');
  git(['init', '-q', '-b', 'main'], slicetree);

  const pluginRoot = dir('plugin-root');
  fs.mkdirSync(path.join(pluginRoot, '.claude-plugin'));
  fs.writeFileSync(path.join(pluginRoot, '.claude-plugin', 'plugin.json'), JSON.stringify({ version: '0.0.1' }));
  const updateData = dir('update-data');
  const checkoutDir = dir('checkout');
  fs.mkdirSync(path.join(checkoutDir, 'plugin', '.claude-plugin'), { recursive: true });
  fs.writeFileSync(path.join(checkoutDir, 'plugin', '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'superdev', version: '0.0.2' }));
  const updateMarker = path.join(updateData, 'https-get-calls');
  const steerFile = path.join(dir('steer'), 'p.log');
  require('../plugin/lib/steering.js').appendHint(steerFile, '*', 'layout hint');

  const pruneRepo = repoIn('prune-repo');
  const pruneScope = path.join(pruneRepo, '.superdev', 'scopes', 'gone');
  fs.mkdirSync(pruneScope, { recursive: true });
  fs.writeFileSync(path.join(pruneScope, 'ledger.md'), '# ledger\n\n**Stage:** closed\n');
  const old = new Date(Date.now() - 365 * 24 * 3600 * 1000);
  fs.utimesSync(path.join(pruneScope, 'ledger.md'), old, old);

  const sweepRepo = repoIn('sweep-repo');
  fs.mkdirSync(path.join(sweepRepo, '.superdev', 'scopes', 'guard'), { recursive: true });
  fs.writeFileSync(path.join(sweepRepo, '.superdev', 'scopes', 'guard', 'ledger.md'), '# ledger\n\n**Branch:** scope/guard\n');
  git(['branch', 'scope/guard'], sweepRepo);
  const sweepTree = path.join(sweepRepo, '.superdev', 'scopes', 'guard', 'slicetrees', '1');
  git(['worktree', 'add', '-q', '-b', 'slice/guard/1', sweepTree], sweepRepo);
  fs.writeFileSync(path.join(sweepTree, 'w.txt'), 'y\n');
  git(['add', '.'], sweepTree);
  git(['commit', '-q', '-m', 'work'], sweepTree);
  const foldTree = path.join(tmp, 'fold');
  git(['worktree', 'add', '-q', foldTree, 'scope/guard'], sweepRepo);
  git(['merge', '--no-ff', '-q', '-m', 'merge slice', 'slice/guard/1'], foldTree);
  git(['worktree', 'remove', foldTree], sweepRepo);

  // Each entry: the payload, the env, and the check on the result and the world after the run.
  const DIRECT = {
    'checkout-version-check.js': { input: {}, env: { CLAUDE_PLUGIN_ROOT: pluginRoot, CLAUDE_PROJECT_DIR: checkoutDir },
      check: (r) => { assert.strictEqual(r.status, 0); assert.strictEqual(JSON.parse(r.stdout).hookSpecificOutput.hookEventName, 'SessionStart', 'reports the mismatching pair'); } },
    'merge-guard.js': { input: { agent_id: 'a1', tool_input: { command: 'git merge scope' } },
      check: (r) => { assert.strictEqual(r.status, 2, 'blocks a subagent merge'); assert.match(r.stderr, /subagents must not integrate/); } },
    'run-trace.js': { input: { hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: path.join(slicetree, 'x.js') }, cwd: runRepo },
      check: (r) => { assert.strictEqual(r.status, 0); assert.match(fs.readFileSync(path.join(runRoot, 'trace.log'), 'utf8'), / 01 main edit impl x\.js/, 'records the edit'); } },
    'scope-prune.js': { input: { cwd: pruneRepo },
      check: (r) => { assert.strictEqual(r.status, 0); assert.ok(!fs.existsSync(pruneScope), 'prunes the gone, closed, stale scope'); } },
    'shell-write-note.js': { input: { hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'true' }, cwd: slicetree },
      check: (r) => { assert.strictEqual(r.status, 0); assert.ok(fs.existsSync(path.join(runRoot, 'tree-snapshots', 'slicetrees-01.json')), 'stores the baseline snapshot'); } },
    'slicetree-sweep.js': { input: { cwd: sweepRepo },
      check: (r) => { assert.strictEqual(r.status, 0); assert.ok(!fs.existsSync(sweepTree), 'sweeps the merged-and-worked slice'); } },
    'steer.js': { input: { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: {} }, env: { SUPERDEV_STEER_FILE: steerFile },
      check: (r) => { assert.strictEqual(r.status, 0); assert.match(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, /layout hint/, 'delivers the pending hint'); } },
    'test-guard.js': { input: { tool_input: { command: 'node tests/x.test.js' }, cwd: slicetree },
      check: (r) => { assert.strictEqual(r.status, 2, 'denies a listed runner outside scope.js'); assert.match(r.stderr, /scope\.js test path/); } },
    'tree-guard.js': { input: implementer({ tool_name: 'Write', cwd: runRepo, tool_input: { file_path: path.join(runRepo, 'a.txt'), content: 'x' } }),
      check: (r) => { assert.strictEqual(r.status, 2, 'refuses a write into the main checkout'); } },
    'update-check.js': { input: {}, nodeArgs: ['--require', path.join(__dirname, 'fixtures', 'stub-https-get.js')], env: { CLAUDE_PLUGIN_ROOT: pluginRoot, CLAUDE_PLUGIN_DATA: updateData, STUB_HTTPS_MARKER: updateMarker },
      check: (r) => { assert.strictEqual(r.status, 0); assert.ok(fs.existsSync(path.join(updateData, '.update-check')), 'stamps the check'); assert.ok(fs.readFileSync(updateMarker, 'utf8').length > 0, 'the https.get stub ran'); } },
  };
  assert.deepStrictEqual(Object.keys(DIRECT).sort(), [...hookFiles].sort(), 'DIRECT names every hook under plugin/hooks/');
  for (const name of hookFiles) {
    const { input, env, check, nodeArgs = [] } = DIRECT[name];
    const r = cp.spawnSync(process.execPath, [...nodeArgs, path.join(plugin, 'hooks', name)], { input: JSON.stringify(input), encoding: 'utf8', timeout: 30000, env: { ...process.env, ...env } });
    assertSpawnDecided(r, `spawning ${name} directly`);
    try { check(r); } catch (e) { e.message = `${name} run directly: ${e.message}\nstderr: ${r.stderr}`; throw e; }
  }
});

test('Both SessionStart version hooks take the release pattern from lib/release-version.js and hold no copy of it.', () => {
  for (const name of ['update-check.js', 'checkout-version-check.js']) {
    const src = fs.readFileSync(path.join(plugin, 'hooks', name), 'utf8');
    assert.match(src, /require\('\.\.\/lib\/release-version\.js'\)/, `${name} requires lib/release-version.js`);
    assert.doesNotMatch(src, /\\d\{1,9\}/, `${name} holds no copy of the pattern`);
  }
});

// The scan takes a root, so the fixture is a temporary tree outside plugin/.
test('INV-0187: no shipped file but merge-guard\'s and test-guard\'s raw-text checks and the steering module\'s stop check read a Bash call\'s `tool_input.command` (ADR 0227, ADR 0316).', () => {
  const READS = /\b(?:ti|tool_input|toolInput)\s*(?:\??\.\s*command\b|\[\s*['"]command['"]\s*\])|\{[^}]*\bcommand\b[^}]*\}\s*=\s*(?:input\.)?(?:ti|tool_input)\b/;
  const readers = (root) => fs.readdirSync(root, { recursive: true })
    .filter((f) => f.endsWith('.js') && READS.test(fs.readFileSync(path.join(root, f), 'utf8')))
    .map((f) => f.split(path.sep).join('/')).sort();
  assert.deepStrictEqual(readers(plugin), ['hooks/merge-guard.js', 'hooks/test-guard.js', 'lib/steering.js'], 'only merge-guard, test-guard, and the steering module read a Bash call\'s command');
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-0187-'));
  try {
    fs.writeFileSync(path.join(T, 'reader.js'), "const cmd = input.tool_input.command;\n");
    fs.writeFileSync(path.join(T, 'plain.js'), "const p = input.tool_input.prompt;\n");
    assert.deepStrictEqual(readers(T), ['reader.js'], 'a file reading tool_input.command is found');
  } finally {
    fs.rmSync(T, { recursive: true, force: true });
  }
});
