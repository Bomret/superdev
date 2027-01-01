'use strict';

// Suite for the shipped tree's layout (ADR 0151): the CommonJS anchor covers plugin/lib/, every entry point under
// plugin/hooks/ and plugin/scripts/ exports exactly the names a requirer uses, and a name it
// re-exports from a module is that module's own. It also pins contracts that shipped prose and seeds state, such as
// tool-neutral text and what setup and a sweep offer.

const { test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const cp = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnDecided } = require('./spawn-verdict');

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

test('No module classifies a test command, and hooks.json registers no PreToolUse hook on Bash, Edit, Write, NotebookEdit, or Agent (ADR 0334).', () => {
  assert.ok(!fs.existsSync(path.join(plugin, 'lib', 'test-runs.js')), 'no test-runs module');
  const hooks = JSON.parse(fs.readFileSync(path.join(plugin, 'hooks', 'hooks.json'), 'utf8'));
  assert.deepStrictEqual(hooks.hooks.PreToolUse.filter((g) => g.matcher !== undefined), [], 'every PreToolUse entry runs for every tool');
  assert.ok(!/(?:merge|test|spawn|tree)-guard/.test(JSON.stringify(hooks)), 'hooks.json names none of the four removed guards');
  for (const guard of ['merge', 'test', 'spawn', 'tree']) assert.ok(!fs.existsSync(path.join(plugin, 'hooks', `${guard}-guard.js`)), `no ${guard}-guard hook`);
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
    'hooks/scope-prune.js': ['TTL_MS', 'branchNamesFrom', 'main', 'readBranch', 'readHeader', 'readStage', 'selectPrunable'],
    'hooks/slicetree-sweep.js': ['git', 'main', 'selectRemovable'],
    'hooks/steer.js': [],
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
  const r = spawnDecided(process.execPath, ['-e', child], { input: '', encoding: 'utf8', env: childEnv }, 'requiring every lib module and hook');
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
    'consent.js': { input: { hook_event_name: 'UserPromptSubmit', cwd: os.tmpdir(), prompt: 'a prompt' },
      check: (r) => { assert.strictEqual(r.status, 0); assert.strictEqual(r.stdout, '', 'prints nothing and lets the prompt through'); } },
    'scope-prune.js': { input: { cwd: pruneRepo },
      check: (r) => { assert.strictEqual(r.status, 0); assert.ok(!fs.existsSync(pruneScope), 'prunes the gone, closed, stale scope'); } },
    'slicetree-sweep.js': { input: { cwd: sweepRepo },
      check: (r) => { assert.strictEqual(r.status, 0); assert.ok(!fs.existsSync(sweepTree), 'sweeps the merged-and-worked slice'); } },
    'steer.js': { input: { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: {} }, env: { SUPERDEV_STEER_FILE: steerFile },
      check: (r) => { assert.strictEqual(r.status, 0); assert.match(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, /layout hint/, 'delivers the pending hint'); } },
    'update-check.js': { input: {}, nodeArgs: ['--require', path.join(__dirname, 'fixtures', 'stub-https-get.js')], env: { CLAUDE_PLUGIN_ROOT: pluginRoot, CLAUDE_PLUGIN_DATA: updateData, STUB_HTTPS_MARKER: updateMarker },
      check: (r) => { assert.strictEqual(r.status, 0); assert.ok(fs.existsSync(path.join(updateData, '.update-check')), 'stamps the check'); assert.ok(fs.readFileSync(updateMarker, 'utf8').length > 0, 'the https.get stub ran'); } },
  };
  assert.deepStrictEqual(Object.keys(DIRECT).sort(), [...hookFiles].sort(), 'DIRECT names every hook under plugin/hooks/');
  for (const name of hookFiles) {
    const { input, env, check, nodeArgs = [] } = DIRECT[name];
    const r = spawnDecided(process.execPath, [...nodeArgs, path.join(plugin, 'hooks', name)], { input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, ...env } }, `spawning ${name} directly`);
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
test('INV-0255: no `.js` file under plugin/ reads a Bash call\'s `tool_input.command` (ADR 0334).', () => {
  const READS = /\b(?:ti|tool_input|toolInput)\s*(?:\??\.\s*command\b|\[\s*['"]command['"]\s*\])|\{[^}]*\bcommand\b[^}]*\}\s*=\s*(?:input\.)?(?:ti|tool_input)\b/;
  const readers = (root) => fs.readdirSync(root, { recursive: true })
    .filter((f) => f.endsWith('.js') && READS.test(fs.readFileSync(path.join(root, f), 'utf8')))
    .map((f) => f.split(path.sep).join('/')).sort();
  assert.deepStrictEqual(readers(plugin), [], 'no hook, module, or script reads a Bash call\'s command');
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-0255-'));
  try {
    fs.writeFileSync(path.join(T, 'reader.js'), "const cmd = input.tool_input.command;\n");
    fs.writeFileSync(path.join(T, 'bracket.js'), "const cmd = input.tool_input['command'];\n");
    fs.writeFileSync(path.join(T, 'destructure.js'), "const { command } = input.tool_input;\n");
    fs.writeFileSync(path.join(T, 'plain.js'), "const p = input.tool_input.prompt;\n");
    assert.deepStrictEqual(readers(T), ['bracket.js', 'destructure.js', 'reader.js'], 'a file reading tool_input.command is found');
  } finally {
    fs.rmSync(T, { recursive: true, force: true });
  }
});

// The scan takes a directory, so the fixture is a temporary one outside plugin/.
test('Every shipped agent definition carries `effort: medium` beside its `model` (ADR 0357).', () => {
  const offDefault = (dir) => fs.readdirSync(dir).filter((n) => n.endsWith('.md'))
    .filter((n) => !/^model: .+\neffort: medium$/m.test(fs.readFileSync(path.join(dir, n), 'utf8').split(/^---$/m)[1]))
    .sort();
  assert.deepStrictEqual(offDefault(path.join(plugin, 'agents')), [], 'every agent runs at the default effort');
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-effort-'));
  made.push(T);
  const agent = (name, effort) => fs.writeFileSync(path.join(T, name), `---\nname: x\nmodel: opus\n${effort}---\n\neffort: medium\n`);
  agent('default.md', 'effort: medium\n');
  agent('high.md', 'effort: high\n');
  agent('inherit.md', 'effort: inherit\n');
  agent('none.md', '');
  assert.deepStrictEqual(offDefault(T), ['high.md', 'inherit.md', 'none.md'], 'a missing, other, or inherited effort is found');
});

// ADR 0333: a chain command is a thin entry that dispatches its step agent, and the agent's body ends on a step marker.
test('verify-ship and wrap-up each run as a step agent: the skill dispatches superdev:<step>-step through step-dispatch.md, and the agent body carries the marker contract.', () => {
  for (const step of ['verify-ship', 'wrap-up']) {
    const skill = fs.readFileSync(path.join(plugin, 'skills', step, 'SKILL.md'), 'utf8');
    assert.ok(skill.includes('references/step-dispatch.md'), `${step} skill reads step-dispatch.md`);
    assert.ok(skill.includes(`superdev:${step}-step`), `${step} skill names its agent`);
    assert.ok(skill.split('\n').length < 80, `${step} skill is a thin entry`);
    const agent = fs.readFileSync(path.join(plugin, 'agents', `${step}-step.md`), 'utf8');
    assert.match(agent, new RegExp(`^---\\nname: ${step}-step\\ndescription: .+\\ntools: Read, Edit, Write, Bash, Grep, Glob\\nmodel: inherit\\neffort: medium\\n---`), `${step}-step frontmatter`);
    assert.ok(!agent.includes('### No `Agent` tool'), `${step}-step dispatches no worker, so it carries no depth check`);
    assert.ok(agent.includes('Refresh `<run-root>/run.lock` per'), `${step}-step refreshes the run lock as an act`);
    assert.ok(agent.includes('A conducted run first runs `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" step block'), `${step}-step blocks its step before a conducted question`);
    assert.ok(skill.includes('`start:` `typed`') && !skill.includes('chain-start'), `${step} skill dispatches with start: typed and reads no chain-start token`);
    for (const heading of ['### A question for the operator', '### The marker']) assert.ok(agent.includes(heading), `${step}-step has ${heading}`);
    assert.ok(agent.includes('step: question'), `${step}-step relays a question`);
  }
  const verify = fs.readFileSync(path.join(plugin, 'agents', 'verify-ship-step.md'), 'utf8');
  assert.ok(verify.includes('`step: next wrap-up <scope>`'), 'verify-ship\'s settled exit ends on step: next wrap-up');
  assert.ok(verify.includes('**The wrap-up start** of §6, and no other exit'), 'only the true settled exit starts wrap-up');
  const wrap = fs.readFileSync(path.join(plugin, 'agents', 'wrap-up-step.md'), 'utf8');
  assert.ok(wrap.includes('`step: done closed`'), 'wrap-up ends on step: done closed');
});

test('Each step agent has an entry skill that dispatches it: skills/<step>/SKILL.md names `superdev:<step>-step` (ADR 0333).', () => {
  const steps = fs.readdirSync(path.join(plugin, 'agents')).filter((n) => /-step\.md$/.test(n)).map((n) => n.replace(/-step\.md$/, ''));
  assert.ok(steps.length > 0, 'a step agent exists');
  for (const step of steps) {
    const skill = fs.readFileSync(path.join(plugin, 'skills', step, 'SKILL.md'), 'utf8');
    assert.ok(skill.includes(`superdev:${step}-step`), `skills/${step}/SKILL.md dispatches superdev:${step}-step`);
    assert.ok(skill.includes('references/step-dispatch.md'), `skills/${step}/SKILL.md dispatches through step-dispatch.md`);
    const agent = fs.readFileSync(path.join(plugin, 'agents', `${step}-step.md`), 'utf8');
    for (const [, rel] of agent.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/((?:references|skills|agents)\/[\w./-]+\.md)/g)) {
      assert.ok(fs.existsSync(path.join(plugin, rel)), `${step}-step names ${rel}, which exists`);
    }
  }
});

// ADR 0348, INV-0269: the tool-neutral rule covers the repository documents too, and every writer reaches it.
const shipped = (rel) => fs.readFileSync(path.join(plugin, rel), 'utf8');
// The text of the concept or bullet in `rel` that opens with `lead`. A bullet ends at the next bullet or blank line,
// and a concept, its list included, at the next concept or heading.
const block = (rel, lead) => {
  const text = shipped(rel);
  const at = text.indexOf(lead);
  assert.ok(at >= 0, `${rel} holds ${lead}`);
  const rest = text.slice(at);
  const end = rest.search(lead.startsWith('- ') ? /\n(- |\n)/ : /\n\n(\*\*|#)/);
  return (end < 0 ? rest : rest.slice(0, end)).replace(/\s+/g, ' ');
};

test('neutral-text.md governs every repository document superdev writes, and its leave-alone clause exempts none of them (ADR 0348).', () => {
  const governs = block('references/neutral-text.md', '**What it governs.**');
  const listed = block('references/neutral-text.md', '**The repository documents.**');
  for (const doc of ['`docs/agents/`', '`AGENTS.md` hierarchy', '`CONTEXT.md`', 'ADR', 'invariant register', 'target architecture', 'verify skill', '`.out-of-scope/`']) {
    assert.ok(listed.includes(doc), `The repository documents lists ${doc}`);
  }
  assert.ok(governs.includes('repository document'), 'What it governs names the repository documents');
  assert.ok(block('references/neutral-text.md', '**What it leaves alone.**').includes('no pull request, and no repository document'), 'a repository document is not left alone');
});

test('Each writer of a repository document reaches neutral-text.md where it composes: plan captures, the doc pass on every route, setup, and a builder (ADR 0348).', () => {
  const writers = [
    ['skills/plan/SKILL.md', '**The wording of a capture.**'],
    ['references/doc-pass.md', '**The wording of a document.**'],
    ['agents/doc-writer.md', '- **Word what you seed**'],
    ['references/document-procedure.md', '- **A denied `doc-writer`**'],
    ['skills/setup/SKILL.md', '**The wording of a repository document.**'],
    ['agents/implementer.md', '- **Word a repository document you edit**'],
    ['references/implement-lite.md', '- **A repository document the slice edits.**'],
    ['references/review-scope-denials.md', '- **Attended** → apply the fix inline yourself'],
    ['references/inline-offramp.md', '**A repository document you edit.**'],
  ];
  for (const [rel, lead] of writers) assert.ok(block(rel, lead).includes('neutral-text.md'), `${rel} ${lead} names neutral-text.md`);
});

test('The successful exit of inline work asks the handover question before the disposal, and a stopped exit does not (ADR 0369).', () => {
  const text = shipped('references/inline-offramp.md');
  const order = ['\n## 6. The second look', '\n## 7. The successful exit', '\n**The handover question.**', '\n**The disposal.**', '\n## 8. The stopped exit'];
  const at = order.map((lead) => text.indexOf(lead));
  assert.ok(at.every((n, i) => n > (i ? at[i - 1] : -1)), `in order: ${at}`);
  assert.ok(!text.slice(at[4]).includes('inline-run.md'), 'stopped work reaches no setup');
  const question = block('references/inline-offramp.md', '**The handover question.**');
  assert.ok(question.includes('inline-run.md'), 'a yes reads the setup');
  assert.ok(question.includes('unambiguous yes'), 'only an unambiguous yes acts');
  const shows = block('references/inline-offramp.md', '**What the question shows.**');
  for (const part of ['criterion', 'wrap-up closes', 'files a ticket', 'commits', 'releases', 'abandoning the run deletes its branch', 'left out', 'ignored']) {
    assert.ok(shows.includes(part), `the question shows: ${part}`);
  }
  const opens = block('references/inline-offramp.md', '- When the pull request opens');
  for (const part of ['names a check', 'names none', '`push-only`', 'names no remote']) assert.ok(opens.includes(part), `the pull request case: ${part}`);
});

test('The check after the yes stops on another tree id or an unnamed left-out file, so a new file the work takes opens the run (ADR 0369).', () => {
  const check = block('references/inline-run.md', '**The work still reads as shown.**');
  assert.ok(check.includes('- **Another tree id, or a `<left-out>` file the question did not name**'), check);
});

test('Brainstorm and plan start implement on an inline run through the Skill tool, and no rule from implement on names one (ADR 0369).', () => {
  assert.ok(block('references/inline-run.md', '**Start implement.**').includes('call the Skill tool with `superdev:implement`'), 'the setup starts implement');
  assert.ok(block('references/response-shapes.md', '**The start of an inline run.**').includes('**Start implement**'), 'the chain start points to it');
  for (const step of ['implement', 'review', 'document', 'submit-pr', 'ship', 'verify-ship', 'wrap-up']) {
    assert.ok(!shipped(`skills/${step}/SKILL.md`).includes('inline-run.md'), `skills/${step}/SKILL.md holds no rule for an inline run`);
  }
});

test('A writer rewrites a tool name in text it touches and leaves untouched text and an accepted ADR as they stand (ADR 0348).', () => {
  const standing = block('references/neutral-text.md', '**Standing text.**');
  assert.ok(/paragraph you edit/.test(standing) && standing.includes('with plain words'), 'a touched paragraph is rewritten in plain words');
  assert.ok(/untouched paragraph/.test(standing), 'an untouched paragraph stands');
  assert.ok(standing.includes('accepted ADR') && standing.includes('byte-identical'), 'an accepted ADR stays byte-identical');
});

test('The exception is decidable for superdev\'s own repository, a product that integrates with it, and a literal value that holds the name (ADR 0348).', () => {
  const text = block('references/neutral-text.md', '**The test.**');
  assert.ok(text.includes('superdev\'s own'), 'superdev\'s own repository');
  assert.ok(text.includes('integrates with superdev'), 'a product that integrates with superdev');
  assert.ok(text.includes('meets none of these on its own'), 'building such a product with superdev still meets the test');
  const literal = block('references/neutral-text.md', '**A literal value.**');
  for (const value of ['`Bomret/superdev`', '`.superdev`']) assert.ok(literal.includes(value), `a literal value such as ${value} keeps the name`);
});

test('A writer that reads `## The rule` alone is sent to the departures from its ban (ADR 0348).', () => {
  const wording = block('references/neutral-text.md', '**The wording.**');
  assert.ok(wording.includes('except where `## Work about superdev itself` keeps the name'), 'the ban states its departures');
  assert.ok(wording.includes('Read that section'), 'the reader is sent to the section');
});

test('No shipped file, README.md, or docs/architecture.md names the old target architecture marker (ADR 0348).', () => {
  const repo = path.join(__dirname, '..');
  const files = fs.readdirSync(plugin, { recursive: true }).map((n) => path.join(plugin, n)).filter((f) => fs.statSync(f).isFile());
  for (const file of [...files, path.join(repo, 'README.md'), path.join(repo, 'docs', 'architecture.md')]) {
    assert.ok(!/superdev:\s*architecture/.test(fs.readFileSync(file, 'utf8')), `${path.relative(repo, file)} names the old marker`);
  }
});

test('A target is marked by document: target-architecture alone, so a file with any other frontmatter or none is unmarked (ADR 0348).', () => {
  const marker = block('references/target-architecture.md', '**The marker.**');
  assert.ok(marker.includes('`document: target-architecture` with that exact value'), 'the reference states the marker');
  assert.match(shipped('references/target-architecture.md'), /```markdown\n---\ndocument: target-architecture\n---\n```/, 'the form shows the marker');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'docs', 'architecture.md'), 'utf8'), /^---\ndocument: target-architecture\n---\n/, 'this repository\'s target carries it');
  assert.ok(block('skills/plan/SKILL.md', '- **A marked target**').includes('A file there without it is an **unmarked file**'), 'plan treats every other file as unmarked');
});

const BLOCK_REF = 'references/agent-skills-block.md';
// The fenced form of the block the reference shows.
const blockForm = () => shipped(BLOCK_REF).match(/```markdown\n(## Agent skills\n[\s\S]*?)\n```/)[1];

test('The Agent skills block has one owner that states each topic, its owning document, and the precedence line (ADR 0348).', () => {
  const owners = block(BLOCK_REF, '**The topics.**');
  for (const [topic, doc] of [['Branches and pull requests', 'code-management.md'], ['Commit messages', 'code-management.md'], ['Tickets', 'issue-tracker.md'], ['Tests', 'verification.md'], ['Documentation', 'documentation.md'], ['Knowledge base', 'knowledge-base.md'], ['Toolchain', 'toolchain.md'], ['Deployment', 'deployment.md']]) {
    assert.ok(owners.includes(`| ${topic} | \`docs/agents/${doc}\``), `${topic} is owned by ${doc}`);
    assert.ok(blockForm().includes(`### ${topic}\n`), `the form holds ${topic}`);
  }
  assert.ok(blockForm().includes('An automated workflow with its own steps follows the linked documents where the two differ.'), 'the precedence line');
  assert.ok(block(BLOCK_REF, '**The extent.**').includes('next level-1 or level-2 heading outside a fence'), 'the extent');
  assert.ok(block(BLOCK_REF, '**The wording.**').includes('variable name'), 'a credential is named by its variable');
  const tickets = blockForm().split('### Tickets\n')[1].split('### ')[0];
  assert.match(tickets, /<[^<>]*credential's variable[^<>]*>/, 'the form holds a place for the variable name');
  assert.ok(block(BLOCK_REF, '**Tickets.**').includes('untriaged'), 'a plain issue lands untriaged');
});

test('The block stands once, in AGENTS.md unless a Claude file is the only root file, and stays within Claude\'s reach.', () => {
  const place = block(BLOCK_REF, '**Where it stands.**');
  assert.ok(place.includes('`AGENTS.md` alone, or both files → `AGENTS.md`'), 'AGENTS.md wins');
  assert.ok(place.includes('a Claude file alone → that file'), 'a sole Claude file takes it');
  assert.ok(place.includes('neither → ask which to create, `AGENTS.md` `(Recommended)`'), 'neither asks');
  assert.ok(place.includes('Create no Claude file beside an `AGENTS.md`'), 'no Claude file beside AGENTS.md');
  assert.ok(block(BLOCK_REF, '**One block.**').includes('operator\'s choice'), 'a block moves or merges by choice alone');
  const reach = block(BLOCK_REF, '**Claude\'s reach.**');
  assert.ok(reach.includes('`@AGENTS.md`') && reach.includes('offer'), 'the import line is offered');
  assert.ok(reach.includes('not one file with it'), 'no import is offered between two names of one file');
  const files = block(BLOCK_REF, '**The root files.**');
  assert.ok(files.includes('either is a symlink to the other'), 'the link counts in both directions');
  assert.ok(files.includes('write the link\'s target'), 'the target is written, never the link');
  assert.ok(block('skills/setup/SKILL.md', '- `CLAUDE.md`, `.claude/CLAUDE.md`, and `AGENTS.md`').includes('either is a symlink to the other'), 'the scan notes the link in both directions');
});

test('A topic with no owning document, suite, or knowledge base reads as none or is left out, with no dead link.', () => {
  const none = block(BLOCK_REF, '**A topic with nothing to state.**');
  for (const what of ['no knowledge base', 'no toolchain document', 'no test command', '"Other"']) assert.ok(none.includes(what), `${what} is covered`);
  assert.ok(none.includes('Name a document only where the file exists'), 'no dead link');
});

test('A remote URL that carries a login is written without it, in the block and in every document setup writes.', () => {
  assert.ok(block(BLOCK_REF, '**A remote URL.**').includes('`https://<host>/<owner>/<repo>`'), 'the block strips the login');
  const secrets = block('skills/setup/SKILL.md', '**Secrets.**');
  assert.ok(secrets.includes('Applies to every write. '), 'the rule covers every file setup writes, the verify skill included');
  assert.ok(secrets.includes('A remote URL that carries a login is written without it'), 'setup strips it too');
});

test('Setup writes the block from its owner, updates a topic in the run that changes its document, and keeps an unchanged one byte for byte.', () => {
  const setup = block('skills/setup/SKILL.md', '**The Agent skills block.**');
  assert.ok(setup.includes('${CLAUDE_PLUGIN_ROOT}/references/agent-skills-block.md'), 'setup reads the owner');
  assert.ok(setup.includes('every run that changes a document under `docs/agents/`'), 'a changed document updates the block');
  assert.doesNotMatch(shipped('skills/setup/SKILL.md'), /```markdown\n## Agent skills/, 'setup restates no form of the block');
  const stable = block(BLOCK_REF, '**Stable text.**');
  assert.ok(stable.includes('byte for byte'), 'an unchanged topic stays');
  assert.ok(block(BLOCK_REF, '**Operator text.**').includes('keep every other sentence and line'), 'operator text stays');
  const offer = block('skills/setup/SKILL.md', '**The push offer.**');
  assert.ok(offer.includes('the root file holding the `## Agent skills` block') && offer.includes('the Claude file given the import line'), 'the offer covers every changed file');
  assert.ok(block('skills/setup/SKILL.md', '- **A file setup wrote only part of**').includes('the Claude file given the import line'), 'a partly written Claude file is checked');
});

test('The documentation pass and its reader treat the block as a derived copy of docs/agents/.', () => {
  const pass = block('references/doc-pass.md', '**The Agent skills block is a copy.**');
  assert.ok(pass.includes('${CLAUDE_PLUGIN_ROOT}/references/agent-skills-block.md'), 'the pass reads the owner');
  assert.ok(pass.includes('**A derived copy**'), 'the direction');
  assert.ok(block(BLOCK_REF, '**A derived copy.**').includes('never the document to match the block'), 'the block is corrected from its owner');
  assert.ok(pass.includes('Shorten none of the block'), 'no shortening as a duplicate');
  assert.ok(pass.includes('**Stable text**'), 'an unchanged fact leaves it alone');
  const reader = block('agents/doc-reader.md', '**The Agent skills block.**');
  assert.ok(reader.includes('derived copy') && reader.includes('no duplication finding'), 'the reader flags no duplicate');
  assert.ok(reader.includes('`stale:`'), 'a wrong value is stale');
});

test('Setup carries fenced toolchain, verification, and verify-skill templates, and its Other wiki staging text names no tool.', () => {
  const fences = (rel) => [...shipped(rel).matchAll(/^(`{3,})markdown\n([\s\S]*?)\n\1$/gm)].map((m) => m[2]);
  const templates = [...fences('skills/setup/SKILL.md'), ...fences('references/verify-skill.md')];
  for (const title of ['# Toolchain', '# Verification', '# Verify']) assert.ok(templates.some((t) => t.includes(title)), `${title} is fenced`);
  const staging = block('skills/setup/SKILL.md', '**Other wiki.**').split('`## Staging`')[1];
  assert.doesNotMatch(staging.split(' - ')[0], /superdev|scope\.js|CLAUDE_PLUGIN_ROOT|INV-\d|ADR \d/i, 'the Other wiki staging text');
});

test('Setup\'s closing report names every file the run changed, the block\'s root file and an imported-into Claude file included.', () => {
  const report = block('skills/setup/SKILL.md', '- Every file this run changed');
  assert.ok(report.includes('the root file holding the `## Agent skills` block') && report.includes('the Claude file given the import line'), 'the report covers both');
});

// ADR 0348: the code-host, deployment, and documentation seeds name no tool. The `no-tool-named-template` drift check
// holds most tool names, so these scans match only names it passes.
const NEUTRAL_SEEDS = ['code-management-github.md', 'code-management-forgejo.md', 'deployment.md', 'documentation.md'];
const UNSCANNED_NAME = /CLAUDE_|\bClaude\b|references\/|scripts\/|\bplugin\b/i;

test('The code-host, deployment, and documentation seeds hold no tool name (ADR 0348).', () => {
  for (const seed of NEUTRAL_SEEDS) {
    const named = shipped(`references/${seed}`).split('\n').filter((line) => UNSCANNED_NAME.test(line));
    assert.deepStrictEqual(named, [], `references/${seed}`);
  }
});

const STORE_SEEDS = ['github', 'forgejo', 'jira'].flatMap((b) => [`issue-tracker-${b}.md`, `issue-tracker-${b}-plan.md`]);
// What names a tool in a store seed beyond UNSCANNED_NAME: a bare command, a run file, and superdev's glossary.
const STORE_TOOL_NAME = /(?<![\w.-])\/(?:plan|implement)\b|\b(?:CONTEXT|dod)\.md\b/;

test('The slice-store seeds hold no tool name, in prose, a call, a heredoc, or a comment (ADR 0348).', () => {
  for (const seed of STORE_SEEDS) {
    const named = shipped(`references/${seed}`).split('\n').filter((line) => UNSCANNED_NAME.test(line) || STORE_TOOL_NAME.test(line));
    assert.deepStrictEqual(named, [], `references/${seed}`);
  }
});

test('Each slice-store section only the automated workflow uses says so without permitting the reader to run it, and so does each plan document (ADR 0348).', () => {
  const NOTE = /\nOnly the automated workflow uses this (section|document),\s+and\s+it\s+gives\s+no\s+permission\s+to\s+[^.]+\s+unasked\./;
  for (const backend of ['github', 'forgejo', 'jira']) {
    const sections = shipped(`references/issue-tracker-${backend}.md`).split(/^(?=## )/m);
    for (const name of ['Claim', 'Release', 'Triage record', 'Intent record', 'Untriaged item', 'Run state', 'Definition of Done ticks', 'Status workflow', 'When a skill says']) {
      const section = sections.find((s) => s.startsWith(`## ${name}`));
      assert.match(section, NOTE, `issue-tracker-${backend}.md ## ${name}`);
    }
    assert.match(shipped(`references/issue-tracker-${backend}-plan.md`).split(/^## /m)[0], NOTE, `issue-tracker-${backend}-plan.md`);
  }
});

test('Each heredoc a slice-store seed shows is quoted and closed by its own word, so a title reaches the store as data (ADR 0348).', () => {
  for (const seed of STORE_SEEDS) {
    const text = shipped(`references/${seed}`);
    assert.doesNotMatch(text, /<<-?\s*[A-Za-z_]/, `${seed}: an unquoted heredoc`);
    for (const [, word, rest] of text.matchAll(/<<'([A-Za-z_]+)'([^`]*? … [^`]*)/g)) assert.ok(rest.includes(` … ${word}`), `${seed}: ${word} closes its heredoc`);
  }
});

test('A command that resolves a store rule is led to the rules a slice-store seed leaves to the plugin (ADR 0348).', () => {
  const rules = shipped('references/plan-contract.md').split(/^(?=## )/m).find((s) => s.startsWith('## Cited store rules\n'));
  const targets = [
    '`## Store calls`', '`## Plan writes`', '**The tick call.**', "`assignee.md`'s `## Assignee`",
    '`## Scope anchor`', '`## Slice lifecycle & status`', "`store-records.md`'s `## Triage record` and `## Intent record`",
  ];
  for (const target of targets) assert.ok(rules.replace(/\s+/g, ' ').includes(target), target);
});

test('A refused merge, an unanswered merge, and a pending check are handled by the ship step, and no seed describes that handling (INV-0092, INV-0192).', () => {
  const step = (lead) => block('agents/ship-step.md', lead);
  assert.match(step('**The merge.**'), /as `refs\/remotes\/<remote>\/HEAD` holds it/);
  assert.match(step('**The refused-merge read.**'), /every check reported on the tip once/);
  assert.match(step('**The retry.**'), /exactly once/);
  assert.match(step('- **Exit 4, no answer**'), /`merged` is true/);
  assert.match(step('- **The CI read**'), /with `sh` into a second file.*exit status/);
  for (const host of ['github', 'forgejo']) {
    const seed = shipped(`references/code-management-${host}.md`);
    assert.doesNotMatch(seed, /waits through|exactly once|refused-merge|--wait|--every/, host);
    assert.match(seed, /the merge may have\s+happened/, `${host} keeps what exit 4 means for a person`);
  }
});

test('A reader of the deployment seed learns that a target\'s command runs only on the operator\'s word, and no sentence permits another agent to deploy (INV-0098).', () => {
  const seed = shipped('references/deployment.md').replace(/\s+/g, ' ');
  assert.match(seed, /A target's command is not yours to run unless the operator tells you to\./);
  assert.match(seed, /Only its merge step deploys/);
  assert.match(seed, /gives no one else that permission/);
});

test('Ticking a criterion, rewriting tags, checking a gate, and listing siblings each state their full call in the plan contract (ADR 0348).', () => {
  const contract = shipped('references/plan-contract.md').replace(/\s+/g, ' ');
  const run = 'node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" ';
  const tick = '--match-file <path> --verdict met|not-met|ceiling|accepted --note-file <path>';
  for (const call of [
    `dod-line ${tick}`,
    `dod-line --adf --checkout <checkout> ${tick}`,
    'dod-tags --map-file <path>',
    'dod-tags --adf --map-file <path>',
    'gate check --blocker <key>=<component>',
    'siblings',
  ]) assert.ok(contract.includes(`\`${run}${call}\``), `plan-contract.md states ${call}`);
  assert.ok(contract.includes('`--tag-file <path> --component <component>`'), 'the tick of a shared anchor\'s line');
});

test('Each place a run weighs a gated slice names the plan contract for the gate read and the store document for the text it reads (ADR 0348).', () => {
  const read = "`plan-contract.md`'s **Read a slice's gates**, over the text the store document's";
  for (const rel of ['references/implement-full.md', 'references/implement-lite.md']) {
    assert.ok(shipped(rel).replace(/\s+/g, ' ').includes(read), rel);
  }
  for (const [rel, lead] of [
    ['skills/conduct/SKILL.md', '**A cycle.**'],
    ['skills/conduct/SKILL.md', '**A runnable repository.**'],
    ['skills/conduct/SKILL.md', '**Writing the line.**'],
    ['skills/plan/SKILL.md', '- **The line.**'],
    ['skills/plan/SKILL.md', '- **The edges.**'],
  ]) assert.ok(block(rel, lead).includes(read), `${rel} ${lead}`);
});

test('Each file that holds store-generic rules limits a store document\'s override by the `(binding)` mark, in the same words (INV-0263).', () => {
  const [first, ...rest] = ['plan-contract.md', 'plan-authoring.md', 'store-records.md', 'assignee.md']
    .map((f) => block(`references/${f}`, '**A store document\'s own statement.**'));
  assert.ok(first.includes('The override never reaches a rule marked `(binding)`'), first);
  for (const statement of rest) assert.equal(statement, first);
});

test('Every command that reads store rules resolves a cited rule through the contract, and no listed lacking-document phrasing stands on a claimed name or on a cited reference section that holds one (ADR 0348, INV-0262).', () => {
  const names = ['assignee.md', 'plan-authoring.md', 'plan-contract.md']
    .flatMap((f) => [...shipped(`references/${f}`).matchAll(/^\*\*Moved rule name:\*\* (.+)$/gm)].map((m) => m[1]));
  const bodies = [
    ...fs.readdirSync(path.join(plugin, 'skills')).map((d) => `skills/${d}/SKILL.md`),
    ...fs.readdirSync(path.join(plugin, 'agents')).map((f) => `agents/${f}`),
  ];
  // Setup compares a document with its seed and applies no store rule.
  const citing = bodies.filter((rel) => rel !== 'skills/setup/SKILL.md' && names.some((n) => shipped(rel).includes(`**${n}**`)));
  const scopeRun = ['implement', 'review', 'document', 'submit-pr', 'ship', 'verify-ship', 'wrap-up']
    .map((s) => `skills/${s}/SKILL.md`)
    .concat(['review', 'document', 'submit-pr', 'ship', 'verify-ship', 'wrap-up'].map((s) => `agents/${s}-step.md`));
  for (const rel of new Set([...citing, ...scopeRun])) assert.ok(shipped(rel).includes('## Cited store rules'), `${rel} resolves a cited store rule`);

  const rule = block('references/plan-contract.md', '**A cited store rule.**');
  assert.ok(rule.includes('together with what the store document states under that name'), 'the document adds to the contract');
  assert.ok(rule.includes('A store document\'s own statement'), 'a conflict is the document\'s');
  assert.ok(rule.includes('neither stops nor names `/superdev:setup`'), 'a lacking document is no gap');

  const files = [...bodies, ...fs.readdirSync(path.join(plugin, 'references')).filter((f) => !/^(issue-tracker|AGENTS)/.test(f)).map((f) => `references/${f}`)];
  // A sentence about a lacking document is about the names it holds. One that holds no bold name is about the last bold
  // name before it in its block, and about every reference section that block has cited up to it.
  // The document is named by the word or by its path.
  const lacking = /(document|issue-tracker(-plan)?\.md`) (that )?(lacks|with no|with neither|without|describing no|describes (none|no)|states no|defines no|has no)\b|lacks (the|those) calls|where it has one/;
  // A claimed name that reads or writes one anchor line is also named by that line's marker.
  const markers = names.flatMap((n) => [...n.matchAll(/^(?:Read an anchor's|The) (\w+) line$/g)].map(([, w]) => `**${w[0].toUpperCase()}${w.slice(1)}:**`));
  const fallbacks = [];
  for (const rel of files) {
    for (const part of shipped(rel).split(/\n(?=\s*(?:- |\d+\. |\||#)|\s*\n)/)) {
      let last = '';
      let cited = '';
      for (const sentence of part.replace(/\s+/g, ' ').split(/(?<=[.!?]) (?=[A-Z*`])/)) {
        const bold = [...sentence.matchAll(/\*\*(.+?)\*\*/g)].map((m) => m[1]);
        for (const [, file, heading] of sentence.matchAll(/([\w-]+\.md)`'s `## ([^`]+)`/g)) {
          if (!fs.existsSync(path.join(plugin, 'references', file))) continue;
          cited += shipped(`references/${file}`).split(/^(?=## )/m).find((s) => s.startsWith(`## ${heading}\n`)) ?? '';
        }
        if (lacking.test(sentence)) {
          const about = bold.length ? sentence : `${last}\n${cited}`;
          // Setup applies no store rule: it offers a document the anchor lines it lacks.
          const ruled = rel === 'skills/setup/SKILL.md' ? names : [...names, ...markers];
          if (ruled.some((n) => about.includes(n))) fallbacks.push(`${rel}: ${sentence.slice(0, 120)}`);
        }
        if (bold.length) last = bold.at(-1);
      }
    }
  }
  assert.deepEqual(fallbacks, [], 'no fallback for a lacking moved rule');
  assert.ok(rule.includes('cites by a bold name that a `**Moved rule name:**` line claims'), 'only a claimed name');
  assert.ok(rule.includes('the body\'s fallback for a missing call holds'), 'an unclaimed call keeps its fallback');
});

const SETUP = 'skills/setup/SKILL.md';

test('A rule that differs from its seed by tool names alone is offered once, in the file\'s one diff, to apply, record, or leave as a whole (ADR 0348, INV-0107).', () => {
  const difference = block(SETUP, '**A tool-name difference.**');
  assert.ok(difference.includes('with the document\'s own values filled in'), 'equality with the filled-in seed rule');
  assert.ok(difference.includes('It is no seed gap'), 'it is no gap beside the diff');
  const diff = block(SETUP, '**The tool-name diff.**');
  assert.ok(diff.includes('one diff per file') && diff.includes('as a whole'), 'one diff, one choice');
  assert.ok(diff.includes('gets no offer of its own'), 'no second offer');
  assert.ok(block(SETUP, '**The reconcile.**').includes('**The tool-name diff**'), 'the reconcile reaches it');
});

test('A differing rule that is more than a tool name, an undecidable one included, is offered on its own and never joins the diff (ADR 0348).', () => {
  const difference = block(SETUP, '**A tool-name difference.**');
  assert.match(difference, /an undecidable one included, is a seed gap of its own/, 'own gap');
  assert.ok(difference.includes('never joins the diff'), 'absent from the diff');
  assert.ok(difference.includes('an operator\'s edit') && difference.includes('changed content'), 'both kinds are named');
  assert.ok(difference.includes('**A moved rule**') && difference.includes('through the verb alone'), 'a moved rule is the verb\'s');
});

test('toolchain.md, verification.md, and an "Other" backend\'s document take the tool-name diff with no seed, and superdev as subject takes none (ADR 0348).', () => {
  const difference = block(SETUP, '**A tool-name difference.**');
  const bare = difference.slice(difference.indexOf('**A document with no seed**'));
  for (const doc of ['`toolchain.md`', '`verification.md`', '"Other" backend']) assert.ok(bare.includes(doc), `${doc} is covered`);
  assert.ok(bare.includes('every sentence whose only change is plain words in place of a tool name'), 'what the diff holds');
  assert.ok(difference.includes('## Work about superdev itself') && difference.includes('superdev\'s own repository'), 'the exception');
  assert.ok(difference.includes('literal value'), 'a literal value stays');
});

test('A declined diff, marker, or block part is recorded under its own name, listed as recorded and never stale, and "leave" writes nothing (ADR 0348, INV-0107).', () => {
  const names = block(SETUP, '**An offer\'s name.**');
  for (const name of ['`Tool-name removal`', '`Target-architecture marker`', '`Agent skills block: <topic>`', '`Agent skills block: opening`']) assert.ok(names.includes(name), name);
  assert.ok(names.includes('`documentation.md`') && names.includes('no document'), 'where a part with no document is recorded');
  assert.ok(names.includes('no stale deviation'), 'never stale');
  const choice = block(SETUP, '**The operator\'s choice.**');
  assert.ok(choice.includes('as recorded') && choice.includes('never offer it again'), 'a recorded decline is listed');
  assert.ok(choice.includes('leaves every file byte-identical'), 'leave writes nothing');
  assert.ok(block(SETUP, '- **Leave for later.**').includes('offered again'), 'leave is offered again');
  assert.ok(block(SETUP, '- **Record as a seed deviation.**').includes('Change no other line.'), 'record adds its bullet alone');
});

test('A re-run offers the block per part, after the documents, and only a part that disagrees, so applying everything leaves nothing to offer (ADR 0348, INV-0273).', () => {
  const differs = block(BLOCK_REF, '**What differs.**');
  assert.ok(differs.includes('lacks a statement') && differs.includes('owner disagrees with') && differs.includes('tool name'), 'the three differences');
  assert.ok(differs.includes('Other wording is no difference'), 'wording alone is no offer');
  assert.ok(block(BLOCK_REF, '**Matching a topic.**').includes('does the same job, whatever its heading'), 'matched by job');
  const rerun = block(SETUP, '**The block on re-run.**');
  assert.ok(rerun.includes('after every document offer'), 'the block follows the documents as they then stand');
  assert.ok(rerun.includes('one offer per part') && rerun.includes('current text beside the proposed'), 'per topic, side by side');
  assert.ok(rerun.includes('**The reconcile**\'s three choices'), 'the three choices');
  assert.ok(block(SETUP, '**The Agent skills block.**').includes('**The block on re-run**'), 'a re-run writes the block through the offers alone');
});

test('A changed topic takes what it keeps and changes from **Operator text** alone, so an operator sentence with a tool name gets one instruction.', () => {
  const changed = block(BLOCK_REF, '**A changed topic.**');
  assert.ok(changed.includes('the proposed text **Operator text** gives'), 'one owner of the proposed text');
  assert.ok(!changed.includes('keep every other'), 'no second rule on what stays');
  assert.ok(block(BLOCK_REF, '**Stable text.**').includes('**What differs** names departs from this'), 'a topic with a tool name is still offered');
});

test('A plan document a re-run writes is compared in the same run, before the block, so applying everything leaves nothing to offer.', () => {
  const absent = block(SETUP, '**An absent plan document.**');
  assert.ok(absent.includes('in the same run') && !absent.includes('next comparison'), 'no offer is left for the next run');
  assert.ok(absent.includes('**The tool-name diff**') && absent.includes('**A moved rule**'), 'both offers follow the write');
  assert.ok(absent.includes('before **The block on re-run**'), 'the block comes last');
});

test('A re-run asks before any step adds the `.gitignore` line, so leaving every offer leaves every file byte-identical.', () => {
  const line = block(SETUP, '**The `.gitignore` line on re-run.**');
  assert.ok(line.includes('before any step that would add it'), 'every such step, the probe worktree included');
  assert.ok(line.includes('Ask before the line goes in'), 'no unasked `.gitignore` line');
  assert.ok(line.includes('A no writes neither the line nor what needs it: the operator-file write, or the probe worktree'), 'nothing lands in an unignored path');
  assert.ok(line.includes('The report names what was skipped'), 'the operator learns of it');
});

test('An applied block upgrade keeps the operator\'s text, extra sections, and renamed headings (ADR 0348).', () => {
  const kept = block(BLOCK_REF, '**Operator text.**');
  assert.ok(kept.includes('Replace only the sentences that state a fact'), 'only superdev\'s statements are replaced');
  assert.ok(kept.includes('plain words in place of a tool name'), 'another sentence is reworded, never dropped');
  assert.ok(kept.includes('keep every other sentence and line') && kept.includes('a renamed one included'), 'text and heading stay');
  assert.ok(kept.includes('what a replaced one says beside that fact'), 'operator text sharing a sentence with a fact stays');
  assert.ok(block(BLOCK_REF, '**What differs.**').includes('A section that does no topic\'s job is no part, and it stays as it is.'), 'an extra section stays');
});

test('A block moves or merges only on the operator\'s yes, into a file Claude reaches, and a no leaves both (ADR 0348, INV-0107).', () => {
  const move = block(BLOCK_REF, '**A move.**');
  assert.ok(move.includes('beside an `AGENTS.md`') && move.includes('Offer to move'), 'a move is an offer');
  assert.ok(block(BLOCK_REF, '**One block.**').includes('on the operator\'s choice alone'), 'a move is a choice');
  assert.ok(move.includes('import line') && move.includes('kept') && move.includes('offered in the same question'), 'the import line is kept or offered');
  assert.ok(move.includes('A refused import line leaves the block where it is'), 'never out of Claude\'s reach');
  const merge = block(BLOCK_REF, '**A merge.**');
  assert.ok(merge.includes('into `AGENTS.md`\'s') && merge.includes('remove the other'), 'both blocks become one');
  assert.ok(merge.includes('A no leaves both'), 'a no changes nothing');
  assert.ok(merge.includes('every sentence of the other that it lacks'), 'no sentence is lost');
  assert.ok(merge.includes('such as a list item or a fence, whole'), 'a line that is no prose stays whole');
  assert.ok(merge.includes('only where that block lacks the fact, whatever the wording or the value'), 'no fact stands twice');
  assert.ok(merge.includes('says beside the fact') && merge.includes('**Operator text**'), 'operator text sharing a sentence with a fact survives');
  assert.ok(merge.includes('The two opening paragraphs match each other'), 'the opening has its place');
  const rerun = block(SETUP, '**The block on re-run.**');
  assert.ok(rerun.includes('**A move**') && rerun.includes('**A merge**'), 'the re-run offers both');
});

test('A re-run\'s report and push offer cover every file it changed, both root files after a move and one left out of the commit included (ADR 0348).', () => {
  assert.ok(block(SETUP, '**The report.** Applies at the end of the full interview').includes('and of a re-run'), 'a re-run reports too');
  const report = block(SETUP, '- Every file this run changed');
  assert.ok(report.includes('each root file the block left or entered') && report.includes('`docs/architecture.md`'), 'every changed file');
  assert.ok(report.includes('left out of the commit'), 'a file left out is named');
  const offer = block(SETUP, '**The push offer.**');
  assert.ok(offer.includes('each root file the block left or entered') && offer.includes('`docs/architecture.md`'), 'the offer paths');
  assert.ok(block(SETUP, '- **A file setup wrote only part of**').includes('each root file the block left or entered'), 'partly written files are checked');
});

test('The two root files of a move or merge join the commit together or stay out together, so the pushed commit holds a block.', () => {
  const partly = block(SETUP, '- **A file setup wrote only part of**');
  assert.ok(partly.includes('two root files of **A move** or **A merge** take one answer'), 'one question');
  assert.ok(partly.includes('both join the commit, or both stay out'), 'never one alone');
});

test('A diff or gap that touches `## Commands` passes the probes first, and a changed merge script carries its notice (ADR 0348, INV-0072).', () => {
  const commands = block(SETUP, '**A `## Commands` change.**');
  assert.ok(commands.includes('diff or a gap') && commands.includes('**The probes**'), 'the probes come first');
  assert.ok(commands.includes('writes none of that offer'), 'a failed probe writes nothing');
  const merge = block(SETUP, '**A merge script change.**');
  assert.ok(merge.includes('diff or a gap') && merge.includes('takes effect from the remote base'), 'the notice');
});

test('A re-run offers the old target-architecture marker\'s replacement the same way, changing that line alone (ADR 0348, INV-0247).', () => {
  const marker = block(SETUP, '**The old target-architecture marker.**');
  assert.ok(marker.includes('`docs/architecture.md`') && marker.includes('the key `superdev` with the value `architecture`'), 'the old marker');
  assert.ok(marker.includes('`document: target-architecture`') && marker.includes('every other byte'), 'that line alone');
  assert.ok(marker.includes('seed gap'), 'check lists it');
  assert.ok(block(SETUP, '**The reconcile.**').includes('**The old target-architecture marker**'), 'the same three choices');
});

test('`check` reports a block part that disagrees with its owner with both values, a missing block where `docs/agents/` exists, and a second block (ADR 0348, INV-0273).', () => {
  const check = block(SETUP, '**The block check.**');
  assert.ok(check.includes('**What differs**'), 'the re-run\'s measure');
  assert.ok(check.includes('give both values') && check.includes('what the block states') && check.includes('what the owner states'), 'both values');
  assert.ok(check.includes('reported as lacking') && check.includes('the text **The form** gives'), 'a lacked statement no document owns');
  assert.ok(check.includes('in a repository with a `docs/agents/` directory'), 'only where the documents exist');
  assert.ok(check.includes('**A missing block**') && check.includes('**A second block**'), 'both block findings');
  assert.ok(block(BLOCK_REF, '**What differs.**').includes('in `check`'), 'the measure reaches check');
});

test('`check` adds no finding for a clean repository, superdev\'s own, or a literal value that holds the name, and lists a recorded decline as recorded (ADR 0348, INV-0107).', () => {
  const names = block(SETUP, '**Tool names left.**');
  assert.ok(names.includes('**A tool-name difference**'), 'the term and its exemptions have one owner here');
  assert.ok(names.includes('what makes no finding, in the block too'), 'the exemptions hold for the block');
  assert.ok(block(SETUP, '- **superdev as the subject**').includes('superdev\'s own repository'), 'no finding there');
  assert.ok(block(SETUP, '- **What stays.**').includes('every literal value stays'), 'a literal value stays');
  assert.ok(block('references/neutral-text.md', '**A literal value.**').includes('Keep the value as it is'), 'a value that holds the name stays');
  assert.ok(names.includes('gets no line of its own'), 'a gap\'s name stands once');
  const recorded = block(SETUP, '**A recorded decline.**');
  for (const name of ['`Agent skills block: <topic>`', '`Agent skills block: opening`', '`Tool-name removal`']) assert.ok(recorded.includes(name), name);
  assert.ok(recorded.includes('`recorded`'), 'listed as recorded');
  assert.ok(block(SETUP, '**The report.** Applies at the end of `check`.').includes('**The block and tool names**'), 'the report carries the findings');
});

test('`check` scans a document with no seed for tool names, and states that it scans no other file, naming the documentation audit (ADR 0348).', () => {
  const names = block(SETUP, '**Tool names left.**');
  assert.ok(names.includes('a document with no seed included'), 'every document under docs/agents/');
  const other = block(SETUP, '**Other files.**');
  assert.ok(other.includes('every `check` report'), 'always stated');
  assert.ok(other.includes('`docs/agents/` and the block alone'), 'the scan\'s limit');
  assert.ok(other.includes('`/superdev:document audit`'), 'names the audit');
});

test('A check changes no file, a root file and the target architecture included (ADR 0348).', () => {
  const posture = block(SETUP, '**The posture.** Applies to `check`.');
  assert.ok(posture.includes('Write no file'), 'no write');
  assert.ok(posture.includes('a root file and `docs/architecture.md` included'), 'the files the new findings read');
});

test('A sweep shows a disagreeing block as a fact, once, and sorts the config leg\'s block and tool-name findings (ADR 0348).', () => {
  const SWEEP = 'skills/sweep/SKILL.md';
  assert.match(shipped(SWEEP), /^\| Config \|[^|]*every finding on the Agent skills block or a tool name[^|]*\| every seed gap[^|]*\|$/m, 'the block and tool names are facts');
  const once = block(SWEEP, '**One block finding.**');
  assert.ok(once.includes('Docs and the Config leg both report'), 'the shared finding');
  assert.ok(once.includes('list it once, under Config') && once.includes('leave it out of the Docs section'), 'once');
  assert.match(shipped(SWEEP), /^A finding the config leg lists as `recorded` is a recorded seed deviation and is neither\.$/m, 'a recorded decline is no fact (INV-0107)');
});

test('A sweep takes an extra section, the retired file, and a named directory as judgments, names each one\'s route in the report, and says in the intent in plain words that the configuration step runs again (ADR 0350).', () => {
  const SWEEP = 'skills/sweep/SKILL.md';
  assert.match(shipped(SWEEP), /^\| Config \|[^|]*\| every seed gap, extra section, retired file, and named directory \|$/m, 'judgments, never facts');
  const route = block(SWEEP, '**The route of a config judgment.**');
  assert.ok(route.includes('a `/superdev:setup` re-run') && route.includes('extra section') && route.includes('retired file'), 'the re-run');
  assert.ok(route.includes('named directory') && route.includes('the move by hand'), 'the directory');
  assert.ok(route.includes('unreadable extra section') && route.includes('a directory or symbolic link at `.superdev/afk-blocks`') && route.includes('a fix by hand'), 'no offer, no re-run');
  const carried = block(SWEEP, '- Carry each surviving config judgment');
  assert.ok(carried.includes('in plain words') && carried.includes('the configuration step has to run again'), 'the intent names no command');
  assert.ok(carried.includes('the command itself staying in the report'), 'the command stays out');
  assert.ok(carried.includes('has to be fixed by hand'), 'a finding with no offer');
});

test('An extra section is a `##` section that matches no seed section by concept, a match in doubt counts as matched, and a document with no seed has none (ADR 0350).', () => {
  const extra = block(SETUP, '**An extra section.**');
  assert.ok(extra.includes('Applies to each present document with a seed'), 'no seed, no extra section');
  assert.ok(extra.includes('matches no section of that seed') && extra.includes('**Matching**'), 'matched as a seed gap is');
  assert.ok(extra.includes('a renamed heading or a match in doubt is a match'), 'doubt counts as matched');
  assert.ok(extra.includes('A `##` line inside a fence starts no section'), 'a fenced heading starts none');
});

test('Setup withholds a section it writes, one an installed file cites, one holding a recorded rule, and one the absent plan document takes (ADR 0350).', () => {
  const withheld = block(SETUP, '**A withheld section.**');
  assert.ok(withheld.includes('is no finding'), 'neither check nor a re-run lists it');
  assert.ok(withheld.includes('`## Seed deviations` included'), 'the record itself');
  assert.ok(withheld.includes('the bold name of each call') && withheld.includes('for that document'), 'heading and call names, per document');
  assert.ok(withheld.includes('outside the seeds'), 'a seed cites its own sections');
  for (const kind of ['command', 'agent', 'reference', 'script']) assert.ok(withheld.includes(kind), kind);
  assert.ok(withheld.includes('`Seed deviation:` bullet'), 'a recorded rule');
  assert.ok(withheld.includes('While `issue-tracker-plan.md` is absent') && withheld.includes('**An absent plan document**'), 'the move wins');
});

test('A section `scope.js section` refuses is reported in one line and offered nowhere (ADR 0350).', () => {
  const unread = block(SETUP, '**An unreadable extra section.**');
  assert.ok(unread.includes('`check`') && unread.includes('re-run'), 'both modes');
  assert.ok(unread.includes('end is unknown') && unread.includes('stands twice'), 'both causes');
  assert.ok(unread.includes('one line') && unread.includes('no offer'), 'reported, never offered');
});

test('Each extra section gets its own offer on a re-run, with its whole text and three choices, after the tool-name diff and before the other offers (ADR 0350, INV-0275).', () => {
  const offer = block(SETUP, '**An extra section on re-run.**');
  assert.ok(offer.includes('after its tool-name diff (**The tool-name diff**) and before its other offers'), 'a deleted section gets no further offer');
  assert.ok(offer.includes('as it then stands'), 'read after the diff');
  assert.ok(offer.includes('its own offer') && offer.includes('whole text') && offer.includes('`scope.js section`'), 'one section, its text');
  assert.ok(offer.includes('the current seed does not hold it'), 'what the comparison shows');
  const wording = block(SETUP, '**The wording of an extra-section offer.**');
  assert.ok(wording.includes('State no origin') && wording.includes('never call the section outdated'), 'what it does not show');
  for (const choice of ['**Delete.**', '**Keep.**', '**Leave for later.**']) assert.ok(offer.includes(choice), choice);
  assert.ok(offer.includes('dismissed question') && offer.includes('unclear reply'), 'neither one deletes');
});

test('The extra-section offer says where git cannot restore the current text, judged when the offer is made (ADR 0350, INV-0275).', () => {
  const git = block(SETUP, '**What git can restore.**');
  assert.ok(git.includes('when the offer is made'), 'after the edits this run already made');
  assert.ok(git.includes('untracked') && git.includes('ignored') && git.includes('differs from its text in `HEAD`'), 'the three causes');
  assert.ok(git.includes('Say so in the offer'), 'the operator reads it before the choice');
});

test('The extra-section offer names each place in the repository\'s own documents that cites the section, and says when none does (ADR 0350, INV-0275).', () => {
  const cites = block(SETUP, '**What still cites it.**');
  assert.ok(cites.includes('Applies to each offer of **An extra section on re-run**') && cites.includes('when the offer is made'), 'after the edits this run already made');
  assert.ok(cites.includes('`docs/agents/`') && cites.includes('root instruction file') && cites.includes('Another section of the same document counts'), 'where it searches');
  assert.ok(cites.includes('a citation of the section in this document') && cites.includes('the section\'s heading') && cites.includes('the bold name of each call'), 'what it searches for');
  assert.ok(cites.includes('is no citation'), 'a like-named section elsewhere and plain prose stay out');
  assert.ok(cites.includes('its file and line') && cites.includes('no longer resolves'), 'what the operator reads before the choice');
  assert.ok(cites.includes('No citation found') && cites.includes('Change no citation'), 'the empty case, and no edit of its own');
});

test('Delete removes the section with its trailing blank lines and changes no other line, its line end included (ADR 0350).', () => {
  const del = block(SETUP, '- **Delete.**');
  assert.ok(del.includes('from its heading through the last line before the next heading of its level or above'), 'the extent');
  assert.ok(del.includes('blank lines included'), 'the verb leaves them out');
  assert.ok(del.includes('Every other line stays as it was, its line end included'), 'the rest');
});

test('A keep writes one bullet with the full heading and no reason asked, hides no other offer, and goes stale only with its section (ADR 0350, INV-0107).', () => {
  const keep = block(SETUP, '- **Keep.**');
  assert.ok(keep.includes('Ask for no reason') && keep.includes('Change no other line'), 'the bullet alone');
  assert.ok(keep.includes('top level') && keep.includes('one line'), 'an indented bullet would join a `Seed deviation:` name above it');
  const kept = block(SETUP, '**A kept section.**');
  assert.ok(kept.includes('`- Kept section: <heading text> — kept by the operator (<YYYY-MM-DD>)`'), 'the form');
  assert.ok(kept.includes('the last ` — kept by the operator (`'), 'a dash in the heading cuts nothing');
  assert.ok(kept.includes('as `recorded`') && kept.includes('while it stands'), 'listed, not offered');
  for (const other of ['seed gap', 'moved rule', 'tool-name difference']) assert.ok(kept.includes(other), `${other} is still offered`);
  assert.ok(block(SETUP, '**A stale deviation.**').includes('A `Kept section:` bullet is stale only once the document lacks the section'), 'the stale rule');
});

test('A top-level `Kept section:` bullet declines no moved rule, under a `Seed deviation:` bullet too (ADR 0350, INV-0263).', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plugin-layout-kept-'));
  made.push(dir);
  const [seed, doc] = ['seed.md', 'doc.md'].map((n) => path.join(dir, n));
  fs.writeFileSync(seed, '# S\n\n## Scope anchor\n\ntext\n');
  const body = '# S\n\n## Scope anchor\n\n- **Read an anchor\'s deploy line** — the text.\n\n## Seed deviations\n\n';
  const listed = (bullets) => {
    fs.writeFileSync(doc, body + bullets);
    return cp.execFileSync(process.execPath, [path.join(plugin, 'scripts', 'scope.js'), 'moved-rules', seed, doc], { encoding: 'utf8' });
  };
  const name = 'Read an anchor\'s deploy line';
  assert.match(listed(`- Seed deviation: ${name} — kept (2026-12-25)\n`), /^recorded /m, 'the control: a deviation bullet records the rule');
  assert.match(listed(`- Seed deviation: other — why (2026-12-25)\n- Kept section: ${name} — kept by the operator (2026-12-25)\n`), /^moved /m, 'a kept section does not');
});

test('A backend switch judges the old document against its old seed, before the new seed is written, and drops every other seed deviation (ADR 0350, INV-0275).', () => {
  const sw = block(SETUP, '**A backend switch.**');
  assert.ok(sw.includes('against the seed of the old backend') && sw.includes('before you write the new seed'), 'the old seed, first');
  assert.ok(sw.includes('the store document and the plan document each against its own'), 'two documents, two seeds');
  assert.ok(sw.includes('**An extra section on re-run**'), 'the same offer');
  assert.ok(sw.includes('Carry no `Seed deviation:` bullet over'), 'the other deviations go');
  assert.ok(sw.includes('A document with no old seed has nothing to judge'), 'a switch away from prose stays as it is');
});

test('A backend switch carries a kept, left, withheld, or unreadable section into the new document, and names the last two in the report (ADR 0350).', () => {
  const carried = block(SETUP, '**A carried section.**');
  assert.ok(carried.includes('at the end of the new document, before `## Seed deviations`'), 'its place');
  assert.ok(carried.includes('**An already kept section** moves with its bullet'), 'a keep holds');
  assert.ok(carried.includes('kept or left for later'), 'both are carried');
  assert.ok(carried.includes('withheld') && carried.includes('unreadable') && carried.includes('Name it in the report'), 'no text vanishes unnamed');
  assert.ok(carried.includes('A switch to no document writes the file'), 'the text has a home');
});

test('A carried section the new document already covers is shown beside the new text, and the operator picks the one that stays (ADR 0350, INV-0275).', () => {
  const pick = block(SETUP, '**A covered carried section.**');
  assert.ok(pick.includes('whose heading or job') && pick.includes('one already kept included'), 'which sections');
  assert.ok(pick.includes('store-document section') && pick.includes('a section of the new plan document covers'), 'the plan document covers one too');
  assert.ok(pick.includes('beside the new text') && pick.includes('which one stays'), 'one question');
  assert.ok(pick.includes('takes that section\'s place') && pick.includes('no `Kept section:` bullet'), 'it matches a seed section');
  assert.ok(pick.includes('**Every option acts**'), 'an unclear reply drops neither text');
});

test('A re-run deletes `.superdev/afk-blocks` of the main working tree only on an explicit yes, and leaves a directory, a link, and `.superdev/afk/` alone (ADR 0350, INV-0275).', () => {
  const file = block(SETUP, '**The retired file.**');
  assert.ok(file.includes('`check`') && file.includes('re-run'), 'both find it');
  assert.ok(file.includes('`<main>/.superdev/afk-blocks`') && file.includes('main working tree') && file.includes('linked worktree'), 'the one path');
  assert.ok(file.includes('plain file') && file.includes('A directory or a symbolic link') && file.includes('left alone'), 'the kind');
  const offer = block(SETUP, '**The retired file on re-run.**');
  assert.ok(offer.includes('that exact path') && offer.includes('git cannot restore it'), 'what the operator reads');
  assert.ok(offer.includes('**An acting question**') && offer.includes('unambiguous yes'), 'an explicit yes');
  assert.ok(offer.includes('Record a no nowhere') && offer.includes('offers it again'), 'a no writes nothing');
  assert.ok(offer.includes('`.superdev/afk/`') && offer.includes('Touch no other entry'), 'nothing beside it');
});

test('`check` and a re-run name `.claude/rules/` and a removed store\'s `docs/plans/`, and offer no deletion of either (ADR 0350, INV-0275).', () => {
  const named = block(SETUP, '**A named directory.**');
  assert.ok(named.includes('`check`') && named.includes('re-run'), 'both modes');
  assert.match(named, /`\.claude\/rules\/` \| at least one `\.md` file \| `docs\/invariants\.md`/, 'the rules directory');
  assert.match(named, /`docs\/plans\/` \|[^|]*`<type>\/<slug>\/`[^|]*`triage\/`[^|]*\| the slice store/, 'the plans directory, by its layout');
  assert.ok(named.includes('the move is by hand') && named.includes('Offer no deletion'), 'the operator\'s work');
});

test('`check` lists extra sections, the retired file, and the named directories, writes nothing, and names the re-run that offers them (ADR 0350).', () => {
  const report = block(SETUP, '**The report.** Applies at the end of `check`.');
  for (const part of ['extra sections', 'kept', 'retired file', 'named directories']) assert.ok(report.includes(part), part);
  assert.ok(report.includes('offers each gap, each readable extra section, and the retired file'), 'the way on');
});

test('The re-run\'s report names what became of each extra section and of the retired file, and when a deletion reaches implement (ADR 0350).', () => {
  const outcome = block(SETUP, '- Each extra section deleted, kept, or left');
  assert.ok(outcome.includes('the retired file\'s outcome'), 'the file too');
  assert.ok(outcome.includes('reaches `/superdev:implement` once it lands on the remote base'), 'when it takes effect');
});
