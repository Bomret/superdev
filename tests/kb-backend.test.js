'use strict';

// Suite for plugin/lib/kb-backend.js: the guards that decide whether a staged page may reach or replace a
// remote page (INV-0046, INV-0073, INV-0091). The functions run in-process over real `sh -c` templates; a
// template that would write to the backend touches a marker file, so "nothing is written" is observable as
// the marker's absence. The body-file cases replace `fs` functions in-process to make a write or a removal
// fail, and restore them before the case ends.

const { test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { shq } = require('./publish-kb-setup');
const { hashBody, runVerb, runFind, publishUpsert, publishDelete, writeTempBody } = require('../plugin/lib/kb-backend.js');

after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-backend-'));
const marker = path.join(dir, 'written');
const touch = `: > ${shq(marker)}`;
const written = () => fs.existsSync(marker);
const FIND_FOUND = `echo '{"id":"p1"}'`;
const LIVE = 'live body.\n';
const READ_LIVE = `printf %s ${shq(LIVE)}`;
// The entry points carry the bound on `templates`; a healthy template here finishes far inside it.
const timeoutMs = 600000;

test('a recorded live hash on a backend with no read command never replaces the live page', () => {
  const res = publishUpsert('P', '/dev/null', { find: FIND_FOUND, update: touch, timeoutMs }, hashBody(LIVE), false, null, null);
  assert.equal(res.ok, false);
  assert.match(res.reason, /no read command configured — an existing page cannot be checked against its recorded live-hash/);
  assert.equal(written(), false, 'update never ran');
});

test('an empty read body on the upsert path never replaces the live page', () => {
  const res = publishUpsert('P', '/dev/null', { find: FIND_FOUND, read: ':', update: touch, timeoutMs }, hashBody(LIVE), false, null, null);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'read returned an empty body');
  assert.equal(written(), false, 'update never ran');
});

test('a parent found without an id leaves the child uncreated', () => {
  const find = `if grep -q '"title":"Parent"' "$1"; then echo '{"name":"no id"}'; else exit 3; fi`;
  const create = `: parentId; ${touch}`;
  const res = publishUpsert('Child', '/dev/null', { find, create, timeoutMs }, null, false, null, 'Parent');
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'parent page "Parent": find returned no id');
  assert.equal(written(), false, 'create never ran');
});

const seen = path.join(dir, 'seen.json');
const SAVE = `cp "$1" ${shq(seen)}`;
const seenValues = () => JSON.parse(fs.readFileSync(seen, 'utf8'));
test('a command takes its values from the JSON file named by $1, and from nothing else', () => {
  const title = `$(touch ${marker}) 'single' "double"\nnext line`;
  const res = runVerb({ read: `${SAVE}; env -0 > ${shq(seen + '.env')}`, operator: { teaLogin: 'x' }, timeoutMs }, 'read', { title, found: { id: 7, version: 4 } });
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(seenValues(), { title, found: { id: 7, version: 4 }, operator: { teaLogin: 'x' } }, 'values keep their text and JSON type');
  assert.equal(written(), false, 'a title holding $(...) runs nothing');
  const kbLines = (lines) => lines.filter((l) => l.startsWith('SUPERDEV_KB_')).sort();
  const childKb = kbLines(fs.readFileSync(seen + '.env', 'utf8').split('\0'));
  const parentKb = kbLines(Object.entries(process.env).map(([k, v]) => `${k}=${v}`));
  assert.deepEqual(childKb, parentKb, 'the child holds the operator\'s own SUPERDEV_KB_ variables and none of superdev\'s');
});

test('the values file is gone after every kind of spawn, under the temp directory and outside the repository', () => {
  const modeOut = path.join(dir, 'mode');
  const dirs = [];
  const mkdtemp = fs.mkdtempSync;
  fs.mkdtempSync = (...a) => (dirs.push(mkdtemp(...a)), dirs[dirs.length - 1]);
  try {
    const run = (read, bound) => runVerb({ read, operator: {}, timeoutMs: bound }, 'read', { title: 't' });
    const ok = run(`${SAVE}; printf '%s' "$1" > ${shq(modeOut)}`, timeoutMs);
    assert.equal(ok.status, 0, ok.stderr);
    const failing = run('exit 7', timeoutMs);
    assert.equal(failing.status, 7);
    const hung = run('exec sleep 900', 300);
    assert.equal(hung.error && hung.error.code, 'ETIMEDOUT');
    assert.throws(() => run('printf \0', timeoutMs), 'a spawn that throws');
  } finally {
    fs.mkdtempSync = mkdtemp;
  }
  assert.equal(dirs.length, 4, 'every spawn made one values file');
  for (const d of dirs) assert.equal(fs.existsSync(d), false, `${d} is removed`);
  const valuesPath = fs.readFileSync(modeOut, 'utf8');
  assert.ok(valuesPath.startsWith(os.tmpdir()), 'the file lives under the temp directory');
  assert.ok(path.relative(path.join(__dirname, '..'), valuesPath).startsWith('..'), 'the file lies outside the repository');
});

test('the values file is readable only by the operator', () => {
  const modeOut = path.join(dir, 'mode2');
  runVerb({ read: `stat -f %Lp "$1" > ${shq(modeOut)} 2>/dev/null || stat -c %a "$1" > ${shq(modeOut)}`, operator: {}, timeoutMs }, 'read', {});
  assert.equal(fs.readFileSync(modeOut, 'utf8').trim(), '600', 'only the operator reads it');
});

test('a find field named like one of superdev\'s values shadows none of them, and not the bound', () => {
  const hostile = { title: 'evil', bodyFile: '/evil', parentId: 'evil', operator: { evil: 1 }, timeoutMs: 1 };
  const find = `echo ${shq(JSON.stringify(hostile))}`;
  const read = `sleep 0.3; ${SAVE}; printf %s ${shq(LIVE)}`;
  const res = publishUpsert('P', '/dev/null', { find, read, update: touch, operator: { a: 1 }, timeoutMs }, hashBody(LIVE), false, null, null);
  assert.equal(res.ok, true, res.reason);
  assert.deepEqual(seenValues(), { title: 'P', found: hostile, operator: { a: 1 } }, 'found fields stay under found');
});

test('a numeric find field reaches later commands as a number', () => {
  const res = publishDelete('P', { find: `echo '{"id":42,"version":3}'`, delete: SAVE, operator: {}, timeoutMs });
  assert.equal(res.ok, true, res.reason);
  assert.deepEqual(seenValues().found, { id: 42, version: 3 });
});

test('a parent\'s id reaches create as parentId, in its JSON type', () => {
  const find = `if grep -q '"title":"Parent"' "$1"; then echo '{"id":9}'; else exit 3; fi`;
  const res = publishUpsert('Child', '/body.md', { find, create: `: parentId; ${SAVE}`, operator: {}, timeoutMs }, 'h', false, null, 'Parent');
  assert.equal(res.ok, true, res.reason);
  assert.deepEqual(seenValues(), { title: 'Child', bodyFile: '/body.md', parentId: 9, operator: {} });
});

test('a create command that never reads the parent id is refused', () => {
  fs.rmSync(marker, { force: true });
  const find = `if grep -q '"title":"Parent"' "$1"; then echo '{"id":9}'; else exit 3; fi`;
  const res = publishUpsert('Child', '/body.md', { find, create: touch, operator: {}, timeoutMs }, 'h', false, null, 'Parent');
  assert.equal(res.ok, false);
  assert.match(res.reason, /the create command never reads parentId, so parent "Parent" would be ignored/);
  assert.equal(written(), false, 'create never ran');
});

test('no find command: the backend cannot answer, so nothing is sent', () => {
  assert.deepEqual(runFind('P', {}), { verdict: 'unknown', reason: 'no find command configured' });
  const up = publishUpsert('P', '/dev/null', { create: touch, update: touch }, null, false, null, null);
  assert.deepEqual(up, { ok: false, reason: 'no find command configured', timedOut: undefined });
  const del = publishDelete('P', { delete: touch });
  assert.deepEqual(del, { ok: false, reason: 'no find command configured', timedOut: undefined });
  assert.equal(written(), false, 'no verb ran');
});

test('no update command: a page whose guard passes is still not replaced', () => {
  const res = publishUpsert('P', '/dev/null', { find: FIND_FOUND, read: READ_LIVE, timeoutMs }, hashBody(LIVE), false, null, null);
  assert.deepEqual(res, { ok: false, reason: 'no update command configured' });
});

test('no delete command: a found page is not deleted', () => {
  assert.deepEqual(publishDelete('P', { find: FIND_FOUND, timeoutMs }), { ok: false, reason: 'no delete command configured' });
});

// Runs writeTempBody with fs.writeFileSync (and, where given, fs.rmSync) replaced, and records the directory
// fs.mkdtempSync made, so the check reads that one directory and never the shared temp directory.
function failingBodyWrite(writeFileSync, rmSync) {
  const made = [];
  const saved = { mkdtempSync: fs.mkdtempSync, writeFileSync: fs.writeFileSync, rmSync: fs.rmSync };
  fs.mkdtempSync = (...a) => (made.push(saved.mkdtempSync(...a)), made[made.length - 1]);
  fs.writeFileSync = writeFileSync;
  if (rmSync) fs.rmSync = rmSync;
  let thrown;
  try {
    writeTempBody('body.\n');
  } catch (e) {
    thrown = e;
  } finally {
    Object.assign(fs, saved);
  }
  assert.equal(made.length, 1, 'writeTempBody made one directory');
  return { dir: made[0], thrown };
}

test('a body write that throws leaves no body directory behind and rethrows its own error', () => {
  const failure = Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' });
  const { dir: bodyDir, thrown } = failingBodyWrite(() => {
    throw failure;
  });
  assert.equal(thrown, failure, 'the error thrown is the write error itself');
  assert.equal(fs.existsSync(bodyDir), false, `${bodyDir} is removed`);
});

test('a body write that leaves part of body.md and then throws leaves no body directory behind', () => {
  const write = fs.writeFileSync;
  const failure = Object.assign(new Error('EIO: i/o error, write'), { code: 'EIO' });
  const { dir: bodyDir, thrown } = failingBodyWrite((file, data) => {
    write(file, String(data).slice(0, 2));
    throw failure;
  });
  assert.equal(thrown, failure);
  assert.equal(fs.existsSync(bodyDir), false, `${bodyDir} is removed with the partial body.md in it`);
});

test('a body write that throws reports its own error when removing the body directory throws too', () => {
  const failure = Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' });
  const removals = [];
  const { dir: bodyDir, thrown } = failingBodyWrite(
    () => {
      throw failure;
    },
    (target) => {
      removals.push(target);
      throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' });
    },
  );
  fs.rmSync(bodyDir, { recursive: true, force: true });
  assert.deepEqual(removals, [bodyDir], 'the removal ran once, on the body directory');
  assert.equal(thrown, failure, 'the write error, not the removal error, is thrown');
});

test('a body write that succeeds returns body.md in a directory left for the caller', () => {
  const body = 'säge\n## heading\n';
  const file = writeTempBody(body);
  try {
    assert.equal(path.basename(file), 'body.md');
    assert.ok(path.basename(path.dirname(file)).startsWith('kb-body-'));
    assert.equal(fs.readFileSync(file, 'utf8'), body, 'the body is byte-identical');
  } finally {
    fs.rmSync(path.dirname(file), { recursive: true, force: true });
  }
});

test('a temp directory that cannot be made throws its own error and removes nothing', () => {
  const failure = Object.assign(new Error('ENOSPC: no space left on device, mkdtemp'), { code: 'ENOSPC' });
  const saved = { mkdtempSync: fs.mkdtempSync, rmSync: fs.rmSync };
  const removed = [];
  fs.mkdtempSync = () => {
    throw failure;
  };
  fs.rmSync = (...a) => removed.push(a[0]);
  try {
    assert.throws(() => writeTempBody('body.\n'), (e) => e === failure);
  } finally {
    Object.assign(fs, saved);
  }
  assert.deepEqual(removed, [], 'no removal ran');
});

