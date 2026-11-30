'use strict';

// Suite for plugin/hooks/checkout-version-check.js, run as spawned hooks over fixture directories this suite makes.
// Every case sets or deletes both CLAUDE_PLUGIN_ROOT and CLAUDE_PROJECT_DIR in the child env, so a maintainer's live
// session never reaches a case.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');

const hookPath = require.resolve('../plugin/hooks/checkout-version-check.js');

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});
const mk = (prefix) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  made.push(dir);
  return dir;
};

// A running plugin root whose manifest holds `manifest`, written verbatim when it is a string.
const pluginRoot = (manifest) => {
  const root = mk('checkout-version-root-');
  fs.mkdirSync(path.join(root, '.claude-plugin'));
  fs.writeFileSync(path.join(root, '.claude-plugin', 'plugin.json'),
    typeof manifest === 'string' ? manifest : JSON.stringify(manifest));
  return root;
};
// A project directory holding `plugin/.claude-plugin/plugin.json` with `manifest`, written verbatim when it is a string.
const project = (manifest) => {
  const dir = mk('checkout-version-project-');
  fs.mkdirSync(path.join(dir, 'plugin', '.claude-plugin'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'plugin', '.claude-plugin', 'plugin.json'),
    typeof manifest === 'string' ? manifest : JSON.stringify(manifest));
  return dir;
};

// One hook run. `root` and `dir` each set their variable when a string (an empty string included) and delete it when
// undefined. Resolves with { status, signal, stdout, stderr } once the child exits.
function run({ root, dir }) {
  const env = { ...process.env };
  delete env.CLAUDE_PLUGIN_ROOT;
  delete env.CLAUDE_PROJECT_DIR;
  if (typeof root === 'string') env.CLAUDE_PLUGIN_ROOT = root;
  if (typeof dir === 'string') env.CLAUDE_PROJECT_DIR = dir;
  return new Promise((resolve) => {
    const child = cp.spawn(process.execPath, [hookPath], { env, timeout: 15000 });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => (stdout += c));
    child.stderr.on('data', (c) => (stderr += c));
    child.stdin.end();
    child.on('close', (status, signal) => resolve({ status, signal, stdout, stderr }));
  });
}

const exitsClean = (r, label) => {
  assert.equal(r.signal, null, `${label}: decided before its bound`);
  assert.equal(r.status, 0, `${label}: exits 0`);
  assert.equal(r.stderr, '', `${label}: writes nothing to stderr`);
};

const reports = (r, running, checkout, label) => {
  exitsClean(r, label);
  const out = JSON.parse(r.stdout);
  assert.deepStrictEqual(Object.keys(out).sort(), ['hookSpecificOutput', 'systemMessage'], `${label}: two top-level keys`);
  assert.deepStrictEqual(Object.keys(out.hookSpecificOutput).sort(), ['additionalContext', 'hookEventName'], `${label}: hookSpecificOutput keys`);
  assert.strictEqual(out.hookSpecificOutput.hookEventName, 'SessionStart', `${label}: SessionStart event`);
  for (const [which, text] of [['systemMessage', out.systemMessage], ['additionalContext', out.hookSpecificOutput.additionalContext]]) {
    assert.strictEqual(typeof text, 'string', `${label}: ${which} is a string`);
    assert.ok(text.includes(running), `${label}: ${which} names the running version ${running}`);
    assert.ok(text.includes(checkout), `${label}: ${which} names the checkout's version ${checkout}`);
    assert.ok(text.includes('claude --plugin-dir ./plugin'), `${label}: ${which} names the working-tree command`);
    assert.ok(text.includes('/superdev:upgrade') && text.includes('/reload-plugins'), `${label}: ${which} names the update commands`);
    assert.match(text, /update the checkout|updating the checkout|checkout can be updated/i, `${label}: ${which} names updating the checkout`);
  }
  return out;
};

test('A checkout behind the running superdev reports both versions and the remedies, as one JSON object.', async () => {
  const r = await run({ root: pluginRoot({ name: 'superdev', version: '0.129.0' }), dir: project({ name: 'superdev', version: '0.128.1' }) });
  reports(r, '0.129.0', '0.128.1', 'checkout behind');
});

test('A checkout ahead of the running superdev reports too.', async () => {
  const r = await run({ root: pluginRoot({ name: 'superdev', version: '0.50.0' }), dir: project({ name: 'superdev', version: '0.128.1' }) });
  reports(r, '0.50.0', '0.128.1', 'checkout ahead');
});
