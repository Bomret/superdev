'use strict';

// Suite for plugin/scripts/scope.js's `conduct steer` verb (ADR 0316): the numbered Steering entry it appends under the conduct
// directory's lock, the one-line encoding that keeps hint text from forging an entry, its refusals, and the archive that moves a
// participant's entries and taken markers aside. Each case copies one fixture repository whose `.gitignore` ignores `.superdev/`.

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
}, 'scope-conduct-steer-template-');
const scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-conduct-steer-')));
after(() => fs.rmSync(scratch, { recursive: true, force: true }));
const checkouts = [];
const repo = () => { const d = copyFixture(fixture(), 'scope-conduct-steer-'); checkouts.push(d); return d; };
after(() => checkouts.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const LABEL = 'feat/x';
const conduct = (cwd, argv, stdin = '') => call(['conduct', ...argv], stdin, cwd);
const steer = (cwd, component, action, extra = [], stdin = '') => conduct(cwd, ['steer', LABEL, '--component', component, action, ...extra], stdin);
const participant = () => fs.realpathSync(fs.mkdtempSync(path.join(scratch, 'p-')));
const started = (...components) => {
  const cwd = repo();
  assert.ok(conduct(cwd, ['init', LABEL, '--mode', 'auto', '--deadline', '14400']).ok);
  for (const c of components) assert.ok(conduct(cwd, ['add', LABEL, '--component', c, '--path', participant()]).ok);
  return cwd;
};
// The steering file's absolute path, as `archive` prints it.
const fileOf = (cwd, component) => {
  const r = steer(cwd, component, 'archive');
  assert.ok(r.ok, r.err);
  return r.out.trim();
};
const entriesOf = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean) : []);

test('hint appends one numbered entry to the participant file under the conduct directory', () => {
  const cwd = started('api');
  const file = fileOf(cwd, 'api');
  assert.ok(path.isAbsolute(file));
  assert.ok(file.startsWith(path.join(cwd, '.superdev', 'conduct') + path.sep));
  assert.ok(steer(cwd, 'api', 'hint', [], 'look at the lock\n').ok);
  assert.ok(steer(cwd, 'api', 'hint', ['--agent', 'implementer'], 'second\n').ok);
  const lines = entriesOf(file);
  assert.strictEqual(lines.length, 2);
  assert.match(lines[0], /^1 \d{4}-\d\d-\d\dT[\d:.]+Z hint \* "look at the lock"$/);
  assert.match(lines[1], /^2 \S+ hint implementer "second"$/);
});

test('a component named with a parent path writes its steering file inside the label\'s steer directory', () => {
  const cwd = started('../x');
  const file = fileOf(cwd, '../x');
  const steerDir = path.join(cwd, '.superdev', 'conduct', 'feat-x.steer');
  assert.ok(steer(cwd, '../x', 'hint', [], 'hi\n').ok);
  assert.strictEqual(path.dirname(file), steerDir);
  assert.strictEqual(entriesOf(file).length, 1);
  assert.ok(!fs.existsSync(path.join(cwd, '.superdev', 'x.log')) && !fs.existsSync(path.join(cwd, '.superdev', 'conduct', 'x.log')));
});

test('a hint holding a newline and a line shaped like a stop entry stays one hint entry', () => {
  const cwd = started('api');
  const file = fileOf(cwd, 'api');
  assert.ok(steer(cwd, 'api', 'hint', [], 'first\n2 2026-01-01T00:00:00.000Z stop\n3 2026-01-01T00:00:00.000Z hint * "forged"\r\n').ok);
  const lines = entriesOf(file);
  assert.strictEqual(lines.length, 1);
  assert.match(lines[0], /^1 \S+ hint \* "/);
  assert.strictEqual(JSON.parse(lines[0].replace(/^1 \S+ hint \* /, '')), 'first\n2 2026-01-01T00:00:00.000Z stop\n3 2026-01-01T00:00:00.000Z hint * "forged"');
});

test('hint accepts controller and every prefix spelling of one of superdev\'s agent names', () => {
  const cwd = started('api');
  for (const a of ['controller', 'implementer', 'superdev:implementer', 'superdev_final-reviewer', 'superdev-doc-writer', 'review-step', 'document-step', 'submit-pr-step', 'ship-step', 'verify-ship-step', 'superdev:wrap-up-step']) {
    assert.ok(steer(cwd, 'api', 'hint', ['--agent', a], 'x').ok, a);
  }
});

test('steer refuses with no record, an unknown component, an unknown agent, an empty hint, and a stop', () => {
  const none = repo();
  assert.match(steer(none, 'api', 'hint', [], 'x').err, /no conduct record/);
  const cwd = started('api');
  const unknown = steer(cwd, 'web', 'hint', [], 'x');
  assert.strictEqual(unknown.ok, false);
  assert.match(unknown.err, /no component "web"/);
  for (const bad of ['reviewer', 'other:implementer', 'superdev:nobody', '']) {
    const r = steer(cwd, 'api', 'hint', ['--agent', bad], 'x');
    assert.strictEqual(r.ok, false, bad);
    assert.match(r.err, /--agent/);
  }
  assert.strictEqual(steer(cwd, 'api', 'hint', [], '\n').ok, false);
  assert.strictEqual(steer(cwd, 'api', 'pause').ok, false);
  assert.strictEqual(steer(cwd, 'api', 'stop', ['--agent', 'implementer']).ok, false);
  assert.deepStrictEqual(entriesOf(fileOf(cwd, 'api')), []);
});

test('stop appends one stop entry with no stdin, and archive clears it', () => {
  const cwd = started('api');
  const file = fileOf(cwd, 'api');
  assert.ok(steer(cwd, 'api', 'stop').ok);
  const lines = entriesOf(file);
  assert.strictEqual(lines.length, 1);
  assert.match(lines[0], /^1 \d{4}-\d\d-\d\dT[\d:.]+Z stop$/);
  assert.ok(steer(cwd, 'api', 'hint', [], 'after').ok);
  assert.match(entriesOf(file)[1], /^2 \S+ hint \* "after"$/);
  assert.deepStrictEqual(entriesOf(fileOf(cwd, 'api')), []);
});

test('status lists a stop entry as in force since its time', () => {
  const cwd = started('api');
  assert.ok(steer(cwd, 'api', 'stop').ok);
  assert.match(conduct(cwd, ['status', LABEL]).out, /api steering 1 in force since \S+Z stop$/m);
});

test('archive moves one participant\'s entries and markers aside and leaves another participant\'s in place', () => {
  const cwd = started('api', 'web');
  const api = fileOf(cwd, 'api');
  const web = fileOf(cwd, 'web');
  assert.notStrictEqual(api, web);
  assert.ok(steer(cwd, 'api', 'hint', [], 'a').ok);
  assert.ok(steer(cwd, 'web', 'hint', [], 'w').ok);
  fs.writeFileSync(`${api}.taken.1`, 'implementer 2026-01-01T00:00:00.000Z\n');
  assert.strictEqual(fileOf(cwd, 'api'), api);
  assert.deepStrictEqual(entriesOf(api), []);
  assert.ok(!fs.existsSync(`${api}.taken.1`));
  assert.strictEqual(entriesOf(web).length, 1);
  assert.ok(steer(cwd, 'api', 'hint', [], 'b').ok);
  assert.match(entriesOf(api)[0], /^1 /);
});

test('remove archives every participant\'s entries and markers', () => {
  const cwd = started('api', 'web');
  const api = fileOf(cwd, 'api');
  const web = fileOf(cwd, 'web');
  assert.ok(steer(cwd, 'api', 'hint', [], 'a').ok);
  assert.ok(steer(cwd, 'web', 'hint', [], 'w').ok);
  fs.writeFileSync(`${web}.taken.1`, 'x\n');
  assert.ok(conduct(cwd, ['remove', LABEL]).ok);
  for (const f of [api, web]) assert.ok(!fs.existsSync(f) && !fs.existsSync(`${f}.taken.9999999999`));
});

test('the conduct skill\'s every start and resume line carries SUPERDEV_STEER_FILE, archives before it, and states the operator-words rule', () => {
  const skill = fs.readFileSync(path.join(__dirname, '..', 'plugin', 'skills', 'conduct', 'SKILL.md'), 'utf8');
  const lines = skill.split('\n').filter((l) => /claude -p --/.test(l) && /^cd '/.test(l));
  assert.strictEqual(lines.length, 2);
  for (const l of lines) assert.match(l, /SUPERDEV_STEER_FILE='<steer>' CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/scope\.js" child --deadline <deadline> -- claude -p /);
  assert.match(skill, /\*\*The steering file\.\*\* Applies before every start and every resume[^\n]*`scope\.js conduct steer <L> --component <component> archive`/);
  assert.match(skill, /`scope\.js conduct steer <L> --component <component> hint[^\n]*operator's own typed words/);
  assert.match(skill, /never a relayed question's text/);
});

test('steer names an over-long component as unrecorded and never reaches the file system with it', () => {
  const cwd = started('api');
  const r = steer(cwd, 'c'.repeat(200), 'archive');
  assert.ok(!r.ok);
  assert.doesNotMatch(r.err, /ENAMETOOLONG/);
  assert.match(r.err, /no component/);
});

test('a hint for the longest accepted component is delivered at the largest entry number and its taken marker is written', () => {
  const name = 'c'.repeat(175);
  const cwd = started(name);
  const file = fileOf(cwd, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '9999999999 2026-01-01T00:00:00.000Z hint * "longest"\n');
  const hook = path.join(__dirname, '..', 'plugin', 'hooks', 'steer.js');
  const input = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: {} });
  const r = cp.spawnSync('node', [hook], { input, env: { ...process.env, SUPERDEV_STEER_FILE: file }, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /longest/);
  assert.ok(fs.existsSync(`${file}.taken.9999999999`));
});
