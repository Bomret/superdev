'use strict';

// Suite for the run-trace hook's tree-snapshot refresh (ADR 0297): an Edit, Write, or NotebookEdit in a run tree updates the stored
// snapshot entry of the edited file, so the shell-write note (`plugin/hooks/shell-write-note.js`) never names a file-tool edit.
// Run roots `c` and `d` sit beside the setup's `a` and `b`; each of their trees is a standalone git repository.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const { tmp, ledger, trace, record, hookPath, spawnOut } = require('./run-trace-setup');

const notePath = path.resolve(__dirname, '..', 'plugin', 'hooks', 'shell-write-note.js');

function gitRepo(dir) {
  const git = (...a) => cp.execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'a.txt'), 'a\n');
  fs.writeFileSync(path.join(dir, 'b.txt'), 'b\n');
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
}

// A run root under the setup's repository, with a scopetree and slicetree 01 as git repositories.
let n = 0;
function run() {
  const root = path.join(tmp, '.superdev', 'scopes', `snap${n++}`);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'ledger.md'), ledger([['01', 'in-progress']]));
  gitRepo(path.join(root, 'scopetree'));
  gitRepo(path.join(root, 'slicetrees', '01'));
  return { root, scope: path.join(root, 'scopetree'), slice: path.join(root, 'slicetrees', '01') };
}

// The shell-write note of a Bash call in `cwd`, or '' for none.
function bash(cwd) {
  const r = cp.spawnSync(process.execPath, [notePath], {
    input: JSON.stringify({ hook_event_name: 'PostToolUse', cwd, tool_name: 'Bash', tool_input: { command: 'x' } }), encoding: 'utf8',
  });
  assert.equal(r.status, 0);
  return r.stdout;
}
const edit = (file, cwd, tool = 'Edit') => record({ hook_event_name: 'PostToolUse', tool_name: tool, tool_input: tool === 'NotebookEdit' ? { notebook_path: file } : { file_path: file }, cwd });

test('an Edit between two Bash calls is not named: a clean file made dirty, a dirty file edited again, a new file through Write, and an edit back to the committed content', () => {
  const r = run();
  const t = r.slice;
  assert.equal(bash(t), '', 'baseline');
  fs.writeFileSync(path.join(t, 'a.txt'), 'edited\n');
  edit(path.join(t, 'a.txt'), t);
  assert.equal(bash(t), '', 'a clean file made dirty');
  fs.writeFileSync(path.join(t, 'a.txt'), 'edited again, longer\n');
  edit(path.join(t, 'a.txt'), t);
  assert.equal(bash(t), '', 'a dirty file edited again');
  fs.writeFileSync(path.join(t, 'new.txt'), 'new\n');
  edit(path.join(t, 'new.txt'), t, 'Write');
  assert.equal(bash(t), '', 'a new file written through Write');
  fs.writeFileSync(path.join(t, 'a.txt'), 'a\n');
  edit(path.join(t, 'a.txt'), t);
  assert.equal(bash(t), '', 'an edit back to the committed content');
  fs.writeFileSync(path.join(t, 'a.txt'), 'by hand\n');
  assert.match(JSON.parse(bash(t)).hookSpecificOutput.additionalContext, /"a\.txt"/, 'control: a write no file tool made is named');
});

test('a NotebookEdit through notebook_path is refreshed the same way', () => {
  const r = run();
  bash(r.scope);
  fs.writeFileSync(path.join(r.scope, 'nb.ipynb'), '{"cells": []}\n');
  edit(path.join(r.scope, 'nb.ipynb'), r.scope, 'NotebookEdit');
  assert.equal(bash(r.scope), '');
});

test('an Edit whose target lies in a different run tree than cwd refreshes the target\'s tree', () => {
  const here = run();
  const there = run();
  bash(there.scope);
  fs.writeFileSync(path.join(there.scope, 'b.txt'), 'from another tree\n');
  edit(path.join(there.scope, 'b.txt'), here.slice);
  assert.equal(bash(there.scope), '');
  assert.ok(!fs.existsSync(path.join(here.root, 'tree-snapshots')), 'the cwd tree gains no snapshot');
});

test('an Edit in a tree with no stored snapshot writes none; the next Bash call there stores a baseline and draws no note', () => {
  const r = run();
  fs.writeFileSync(path.join(r.slice, 'a.txt'), 'first\n');
  edit(path.join(r.slice, 'a.txt'), r.slice);
  assert.ok(!fs.existsSync(path.join(r.root, 'tree-snapshots')), 'no snapshot written');
  assert.equal(bash(r.slice), '');
  assert.ok(fs.existsSync(path.join(r.root, 'tree-snapshots', 'slicetrees-01.json')), 'the baseline is stored');
});

test('an Edit to a file over the per-file cap, or to one the agent cannot read, leaves the next Bash call silent about it', () => {
  const r = run();
  const t = r.slice;
  bash(t);
  const fd = fs.openSync(path.join(t, 'a.txt'), 'r+');
  fs.ftruncateSync(fd, 40 * 1024 * 1024);
  fs.closeSync(fd);
  edit(path.join(t, 'a.txt'), t);
  const stored = () => JSON.parse(fs.readFileSync(path.join(r.root, 'tree-snapshots', 'slicetrees-01.json'), 'utf8')).entries;
  assert.deepEqual(stored()['a.txt'], { unhashed: true }, 'the refresh stores the file as unhashed');
  assert.equal(bash(t), '', 'a file over the cap');
  if (process.platform === 'win32' || process.getuid?.() === 0) return;
  fs.writeFileSync(path.join(t, 'b.txt'), 'locked after the edit\n');
  fs.chmodSync(path.join(t, 'b.txt'), 0o000);
  try {
    edit(path.join(t, 'b.txt'), t);
    assert.deepEqual(stored()['b.txt'], { unhashed: true }, 'the refresh stores the unreadable file as unhashed');
    assert.equal(bash(t), '', 'an unreadable file');
  } finally {
    fs.chmodSync(path.join(t, 'b.txt'), 0o644);
  }
});

test('with the refresh failing at run time, the edit line is still written, and the hook\'s output and exit are unchanged', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
  const r = run();
  bash(r.slice);
  const dir = path.join(r.root, 'tree-snapshots');
  fs.chmodSync(dir, 0o555);
  try {
    fs.writeFileSync(path.join(r.slice, 'a.txt'), 'unwritable store\n');
    const out = spawnOut({ hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: path.join(r.slice, 'a.txt') }, cwd: r.slice });
    assert.equal(out, '');
  } finally {
    fs.chmodSync(dir, 0o755);
  }
  assert.deepEqual(trace(r.root).map((l) => l.slice(2)), [['edit', 'impl', 'a.txt']]);
});

test('with tree-snapshot.js unloadable, run-trace still records the edit and skips the refresh', () => {
  const r = run();
  bash(r.slice);
  fs.writeFileSync(path.join(r.slice, 'a.txt'), 'edited\n');
  const preload = path.join(r.root, 'preload.js');
  const marker = path.join(r.root, 'stub-loaded');
  fs.writeFileSync(preload, `const M = require('module'); const load = M._load; M._load = function (req, ...a) { if (/^(?:\\.\\.\\/lib|\\.)\\/tree-snapshot\\.js$/.test(req)) { require('fs').writeFileSync(${JSON.stringify(marker)}, 'x'); throw new Error('gone'); } return load.call(this, req, ...a); };`);
  const input = JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: path.join(r.slice, 'a.txt') }, cwd: r.slice });
  const p = cp.spawnSync(process.execPath, ['-r', preload, hookPath], { input, encoding: 'utf8' });
  assert.equal(p.status, 0);
  assert.ok(fs.existsSync(marker), 'the stub loaded');
  assert.deepEqual(trace(r.root).map((l) => l.slice(2)), [['edit', 'impl', 'a.txt']], 'the edit records');
  assert.match(JSON.parse(bash(r.slice)).hookSpecificOutput.additionalContext, /"a\.txt"/, 'no refresh ran, so the next Bash call names the file');
});
