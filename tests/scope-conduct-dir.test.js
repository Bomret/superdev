'use strict';

// Suite for plugin/scripts/scope.js's `conduct dir` verb: the participant's session directory beside the conduct record (INV-0220),
// named by the component in base64url, cleared of out, exit, err, and question on each call, refused while the record holds a live
// session for the component, and removed with the record by `conduct remove`. Each case copies one fixture repository whose
// `.gitignore` ignores `.superdev/`.

const { copyFixture, templateOnce } = require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { call } = require('./scope-setup');

const git = (cwd, ...args) => cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, stdio: 'pipe' });
const fixture = templateOnce((dir) => {
  git(dir, 'init', '-q');
  fs.writeFileSync(path.join(dir, '.gitignore'), '.superdev/\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'init');
}, 'scope-conduct-dir-template-');
const scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-conduct-dir-')));
after(() => fs.rmSync(scratch, { recursive: true, force: true }));
const checkouts = [];
const repo = () => { const d = copyFixture(fixture(), 'scope-conduct-dir-'); checkouts.push(d); return d; };
after(() => checkouts.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const LABEL = 'feat/x';
const conduct = (cwd, argv) => call(['conduct', ...argv], '', cwd);
const started = (...components) => {
  const cwd = repo();
  assert.ok(conduct(cwd, ['init', LABEL, '--mode', 'auto', '--deadline', '14400']).ok);
  for (const c of components) {
    const p = fs.realpathSync(fs.mkdtempSync(path.join(scratch, 'p-')));
    assert.ok(conduct(cwd, ['add', LABEL, '--component', c, '--path', p]).ok);
  }
  return cwd;
};
const dir = (cwd, component) => conduct(cwd, ['dir', LABEL, '--component', component]);

test('dir twice for one component prints the same path and the second call finds no earlier out or exit', () => {
  const cwd = started('api');
  const first = dir(cwd, 'api');
  assert.ok(first.ok, first.err);
  for (const f of ['out', 'exit', 'err', 'question']) fs.writeFileSync(path.join(first.out.trim(), f), 'x');
  const second = dir(cwd, 'api');
  assert.strictEqual(second.out, first.out);
  assert.deepStrictEqual(fs.readdirSync(second.out.trim()), []);
});

test('components with a slash, dots, a quote, or only a case difference each get their own directory inside the record directory', () => {
  const names = ['a/b', '..', "O'Brien", 'Web', 'web'];
  const cwd = started(...names);
  const root = path.join(cwd, '.superdev', 'conduct', 'feat-x');
  const seen = new Set();
  for (const n of names) {
    const r = dir(cwd, n);
    assert.ok(r.ok, `${n}: ${r.err}`);
    const p = r.out.trim();
    assert.strictEqual(path.dirname(p), root);
    assert.ok(fs.statSync(p).isDirectory());
    assert.strictEqual(path.basename(p), Buffer.from(n).toString('base64url'));
    seen.add(p);
  }
  assert.strictEqual(seen.size, names.length);
});

test('dir refuses while the record holds a live session for the component and leaves the files', () => {
  const cwd = started('api');
  const p = dir(cwd, 'api').out.trim();
  fs.writeFileSync(path.join(p, 'out'), 'x');
  assert.ok(conduct(cwd, ['set', LABEL, '--component', 'api', 'live', '123e4567-e89b-42d3-a456-426614174000']).ok);
  const r = dir(cwd, 'api');
  assert.ok(!r.ok);
  assert.match(r.err, /live session/);
  assert.ok(fs.existsSync(path.join(p, 'out')));
});

test('dir refuses without a record, for an unrecorded component, and without --component', () => {
  const cwd = repo();
  assert.ok(!dir(cwd, 'api').ok);
  const started1 = started('api');
  assert.ok(!dir(started1, 'other').ok);
  assert.ok(!conduct(started1, ['dir', LABEL]).ok);
});

test('dir refuses a path holding a single quote or a newline', () => {
  const quoted = fs.realpathSync(fs.mkdtempSync(path.join(scratch, "q'-")));
  const cwd = path.join(quoted, 'repo');
  fs.cpSync(fixture(), cwd, { recursive: true });
  assert.ok(conduct(cwd, ['init', LABEL, '--mode', 'auto', '--deadline', '14400']).ok);
  const p = fs.realpathSync(fs.mkdtempSync(path.join(scratch, 'p-')));
  assert.ok(conduct(cwd, ['add', LABEL, '--component', 'api', '--path', p]).ok);
  const r = dir(cwd, 'api');
  assert.ok(!r.ok);
  assert.match(r.err, /single quote or a newline/);
});

test('add refuses a component whose encoded steering or session name exceeds the file-name limit, and 175 bytes still work (room for the taken marker of a ten-digit entry)', () => {
  const cwd = started('c'.repeat(175));
  assert.ok(dir(cwd, 'c'.repeat(175)).ok);
  assert.ok(conduct(cwd, ['steer', LABEL, '--component', 'c'.repeat(175), 'archive']).ok);
  const long = 'c'.repeat(176);
  const r = conduct(cwd, ['add', LABEL, '--component', long, '--path', fs.realpathSync(fs.mkdtempSync(path.join(scratch, 'p-')))]);
  assert.ok(!r.ok);
  assert.match(r.err, /too long/);
  assert.doesNotMatch(r.err, /ENAMETOOLONG/);
});

test('dir refuses a checkout path holding a newline and creates no directory', (t) => {
  const holder = fs.realpathSync(fs.mkdtempSync(path.join(scratch, 'n-')));
  const cwd = path.join(holder, 're\npo');
  try { fs.mkdirSync(cwd); } catch { t.skip('the platform refuses a newline in a path'); return; }
  fs.cpSync(fixture(), cwd, { recursive: true });
  assert.ok(conduct(cwd, ['init', LABEL, '--mode', 'auto', '--deadline', '14400']).ok);
  const p = fs.realpathSync(fs.mkdtempSync(path.join(scratch, 'p-')));
  assert.ok(conduct(cwd, ['add', LABEL, '--component', 'api', '--path', p]).ok);
  const r = dir(cwd, 'api');
  assert.ok(!r.ok);
  assert.match(r.err, /single quote or a newline/);
  assert.ok(!fs.existsSync(path.join(cwd, '.superdev', 'conduct', 'feat-x')));
});

test('remove deletes the session directories and succeeds when run again', () => {
  const cwd = started('api');
  const p = dir(cwd, 'api').out.trim();
  assert.ok(conduct(cwd, ['remove', LABEL]).ok);
  assert.ok(!fs.existsSync(p));
  assert.ok(!fs.existsSync(path.dirname(p)));
  assert.ok(conduct(cwd, ['remove', LABEL]).ok);
});
