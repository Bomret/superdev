'use strict';

// Suite for plugin/scripts/scope.js's `conduct alive` (ADR 0318): the verdict on each participant whose conduct record holds a
// live session, read from `claude agents --json` output on stdin or given by `--gone`, and the record update a gone verdict makes.
// Each case runs the CLI with CLAUDE_CONFIG_DIR pointing at a fixture configuration directory of its own, so the transcript finder
// reads no real configuration.

const { copyFixture, templateOnce } = require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { scopePath } = require('./scope-setup');
const { assertSpawnDecided, SPAWN_CEILING_MS } = require('./spawn-verdict');

const git = (cwd, ...args) => cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, stdio: 'pipe' });
const fixture = templateOnce((dir) => {
  git(dir, 'init', '-q');
  fs.writeFileSync(path.join(dir, '.gitignore'), '.superdev/\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'init');
}, 'scope-conduct-alive-template-');
const scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-conduct-alive-')));
after(() => fs.rmSync(scratch, { recursive: true, force: true }));
const checkouts = [];
const repo = () => { const d = copyFixture(fixture(), 'scope-conduct-alive-'); checkouts.push(d); return d; };
after(() => checkouts.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const A = '123e4567-e89b-42d3-a456-426614174000';
const B = '223e4567-e89b-42d3-a456-426614174000';
const OLD = '323e4567-e89b-42d3-a456-426614174000';
const dir = () => fs.realpathSync(fs.mkdtempSync(path.join(scratch, 'd-')));

// One checkout with a record, the participants given as { name: { live, session, ... } }, and an empty configuration directory.
function setup(participants) {
  const cwd = repo();
  const config = dir();
  const cli = (argv, input = '') => {
    const r = cp.spawnSync(process.execPath, [scopePath, 'conduct', ...argv], {
      cwd, input, encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL', env: { ...process.env, CLAUDE_CONFIG_DIR: config },
    });
    assertSpawnDecided(r, 'scope.js conduct ' + argv.join(' '));
    return r;
  };
  assert.strictEqual(cli(['init', 'feat/x', '--mode', 'auto']).status, 0);
  for (const [name, fields] of Object.entries(participants)) {
    assert.strictEqual(cli(['add', 'feat/x', '--component', name, '--path', dir()]).status, 0);
    for (const [f, v] of Object.entries(fields)) assert.strictEqual(cli(['set', 'feat/x', '--component', name, f, v]).status, 0);
  }
  const record = path.join(cwd, '.superdev', 'conduct', 'feat-x.md');
  const transcript = (id) => {
    const d = path.join(config, 'projects', '-some-project');
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, `${id}.jsonl`), '{}\n');
  };
  const get = (name) => cli(['get', 'feat/x', '--component', name]).stdout;
  return { cli, record, transcript, get, cwd, config };
}
const agents = (...ids) => JSON.stringify(ids.map((id, i) => ({ sessionId: id, pid: 100 + i, cwd: '/x', kind: 'interactive', status: 'busy' })));

test('a live session the agents input lists prints running and leaves the record unchanged', () => {
  const s = setup({ alpha: { live: A } });
  const before = fs.readFileSync(s.record, 'utf8');
  const r = s.cli(['alive', 'feat/x'], agents(B, A.toUpperCase()));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, 'running alpha\n');
  assert.strictEqual(fs.readFileSync(s.record, 'utf8'), before);
});

test('a live session gone with its transcript present records it as the session, last-end failed, and no live', () => {
  const s = setup({ alpha: { live: A, session: OLD } });
  s.transcript(A);
  const r = s.cli(['alive', 'feat/x'], agents(B));
  assert.strictEqual(r.stdout, 'gone alpha\n');
  const out = s.get('alpha');
  assert.match(out, new RegExp(`alpha session ${A}\nalpha last-end failed\n$`));
  assert.doesNotMatch(out, /alpha live/);
});

test('a live session gone with no transcript keeps the session it had and still clears live', () => {
  const s = setup({ alpha: { live: A, session: OLD } });
  const r = s.cli(['alive', 'feat/x'], agents(B));
  assert.strictEqual(r.stdout, 'gone alpha\n');
  const out = s.get('alpha');
  assert.match(out, new RegExp(`alpha session ${OLD}\nalpha last-end failed\n$`));
  assert.doesNotMatch(out, /alpha live/);
});

test('an end another conductor recorded, live cleared, is left unchanged whatever the input lists', () => {
  const s = setup({ alpha: { session: A, 'last-end': 'completed' } });
  s.transcript(A);
  const before = fs.readFileSync(s.record, 'utf8');
  for (const input of [agents(B), agents(A), '', 'nope']) {
    const r = s.cli(['alive', 'feat/x'], input);
    assert.strictEqual(r.status, 0, r.stderr);
    assert.strictEqual(r.stdout, '');
  }
  assert.strictEqual(fs.readFileSync(s.record, 'utf8'), before);
});

test('empty, non-JSON, object, and sessionId-less input each print one unreadable line and write nothing', () => {
  const s = setup({ alpha: { live: A } });
  const before = fs.readFileSync(s.record, 'utf8');
  for (const input of ['', '{not json', '{"sessionId":"x"}', JSON.stringify([{ sessionId: A }, { pid: 1 }])]) {
    const r = s.cli(['alive', 'feat/x'], input);
    assert.strictEqual(r.status, 0, r.stderr);
    assert.match(r.stdout, /^unreadable \S.*\n$/);
  }
  assert.strictEqual(fs.readFileSync(s.record, 'utf8'), before);
});

test('several participants are judged independently: one running, one gone, one with no live', () => {
  const s = setup({ alpha: { live: A }, beta: { live: B }, gamma: { session: OLD } });
  const r = s.cli(['alive', 'feat/x'], agents(A));
  assert.strictEqual(r.stdout, 'running alpha\ngone beta\n');
  assert.match(s.get('alpha'), new RegExp(`alpha live ${A}`));
  assert.match(s.get('beta'), /beta last-end failed\n$/);
  assert.match(s.get('gamma'), new RegExp(`gamma session ${OLD}\n$`));
});

test('--component limits the judgment, and an unnamed participant with live set is unchanged though the input lacks it', () => {
  const s = setup({ alpha: { live: A }, beta: { live: B } });
  const r = s.cli(['alive', 'feat/x', '--component', 'alpha'], agents(A));
  assert.strictEqual(r.stdout, 'running alpha\n');
  assert.match(s.get('beta'), new RegExp(`beta live ${B}\n$`));
  assert.notStrictEqual(s.cli(['alive', 'feat/x', '--component', 'delta'], agents(A)).status, 0);
});

test('--gone with --component applies the gone verdict reading no stdin, and --gone alone is refused', async () => {
  const s = setup({ alpha: { live: A }, beta: { live: B } });
  s.transcript(A);
  // stdin stays an open pipe: a run that waits on it never ends within the suite's own spawn bound.
  const child = cp.spawn(process.execPath, [scopePath, 'conduct', 'alive', 'feat/x', '--component', 'alpha', '--gone'], {
    cwd: s.cwd, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, CLAUDE_CONFIG_DIR: s.config },
  });
  let out = '';
  child.stdout.on('data', (c) => (out += c));
  const ended = await Promise.race([
    new Promise((resolve) => child.on('close', (code) => resolve({ code }))),
    new Promise((resolve) => setTimeout(() => resolve('blocked'), 20000).unref()),
  ]);
  child.kill();
  assert.notStrictEqual(ended, 'blocked');
  assert.strictEqual(ended.code, 0);
  assert.strictEqual(out, 'gone alpha\n');
  assert.match(s.get('alpha'), new RegExp(`alpha session ${A}\nalpha last-end failed\n$`));
  assert.match(s.get('beta'), new RegExp(`beta live ${B}\n$`));
  const refusal = s.cli(['alive', 'feat/x', '--gone']);
  assert.notStrictEqual(refusal.status, 0);
  assert.match(refusal.stderr, /--gone needs at least one --component/);
});

test('a record where no participant has live set prints nothing for any input', () => {
  const s = setup({ alpha: { session: A }, beta: {} });
  for (const input of [agents(A), '', '{', '{}']) {
    const r = s.cli(['alive', 'feat/x'], input);
    assert.strictEqual(r.status, 0, r.stderr);
    assert.strictEqual(r.stdout, '');
  }
});
