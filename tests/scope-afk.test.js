'use strict';

// Suite for plugin/scripts/scope.js's `afk` verb (ADR 0306): the afk record's writes, reads, and refusals, and the consent
// verdict INV-0225 rests on. Each case copies one fixture repository whose `.gitignore` ignores `.superdev/`.

const { copyFixture, templateOnce } = require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const { call, scopePath } = require('./scope-setup');

const git = (cwd, ...args) => cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, stdio: 'pipe' });
const fixture = templateOnce((dir) => {
  git(dir, 'init', '-q');
  fs.writeFileSync(path.join(dir, '.gitignore'), '.superdev/\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'init');
}, 'scope-afk-template-');
const checkouts = [];
const repo = () => { const d = copyFixture(fixture(), 'scope-afk-'); checkouts.push(d); return d; };
after(() => checkouts.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const S1 = '123e4567-e89b-42d3-a456-426614174000';
const S2 = '223e4567-e89b-42d3-a456-426614174000';
const afk = (cwd, argv) => call(['afk', ...argv], '', cwd);
const recordFile = (cwd) => path.join(cwd, '.superdev', 'afk', 'record.json');
const INIT = ['init', '--mode', 'auto', '--deadline', '14400', '--version', '0.132.0', '--anchor', '#1:feat/alpha', '--anchor', '#2:fix/beta'];
const started = () => {
  const cwd = repo();
  assert.ok(afk(cwd, INIT).ok);
  return cwd;
};
// The run id `afk get` prints; every anchor and end write passes it.
const runOf = (cwd) => /^run (\S+)$/m.exec(afk(cwd, ['get']).out)[1];
const write = (cwd, argv) => afk(cwd, [...argv, '--run', runOf(cwd)]);
const running = (cwd, key = '#1', session = S1) => assert.ok(write(cwd, ['anchor', key, '--state', 'running', '--session', session]).ok);
const refused = (r, word) => {
  assert.strictEqual(r.ok, false);
  assert.match(r.err, word);
};
const consent = (cwd, scope, session = S1) => afk(cwd, ['consent', scope, '--session', session]);

test('init writes a running record that get prints, each anchor pending', () => {
  const cwd = started();
  const out = afk(cwd, ['get']).out;
  assert.match(out, /status running/);
  assert.match(out, /mode auto/);
  assert.match(out, /anchor #1 feat\/alpha pending - -/);
  assert.match(out, /anchor #2 fix\/beta pending - -/);
});

test('init records the deadline, and get prints it', () => {
  assert.match(afk(started(), ['get']).out, /^deadline 14400$/m);
});

test('init refuses a deadline of 0, a malformed one, or none, and writes no record', () => {
  const without = INIT.filter((_, i) => i !== INIT.indexOf('--deadline') && i !== INIT.indexOf('--deadline') + 1);
  for (const argv of [[...without, '--deadline', '0'], [...without, '--deadline', '1.5'], [...without, '--deadline', '2073601'], without]) {
    const cwd = repo();
    const r = afk(cwd, argv);
    refused(r, /--deadline/);
    assert.doesNotMatch(r.err, /timed out/);
    assert.ok(!fs.existsSync(recordFile(cwd)));
  }
});

test('a record written before the deadline existed reads, resumes, and ends, and get prints deadline -; a running anchor write refuses naming discard', () => {
  const cwd = started();
  const rec = JSON.parse(fs.readFileSync(recordFile(cwd), 'utf8'));
  delete rec.deadline;
  fs.writeFileSync(recordFile(cwd), JSON.stringify(rec));
  assert.match(afk(cwd, ['get']).out, /^deadline -$/m);
  const r = write(cwd, ['anchor', '#1', '--state', 'running', '--session', S1]);
  refused(r, /deadline/);
  assert.match(r.err, /[Dd]iscard/);
  assert.match(afk(cwd, ['get']).out, /anchor #1 feat\/alpha pending - -/);
  assert.ok(write(cwd, ['anchor', '#1', '--state', 'failed', '--reason', 'r']).ok, 'a write that starts no child still lands');
  assert.ok(write(cwd, ['resume']).ok);
  assert.ok(write(cwd, ['end']).ok);
  assert.match(afk(cwd, ['get']).out, /status ended/);
});

test('every anchor and end write keeps the recorded deadline', () => {
  const cwd = started();
  running(cwd);
  assert.ok(write(cwd, ['anchor', '#1', '--state', 'closed', '--session', S1]).ok);
  assert.match(afk(cwd, ['get']).out, /^deadline 14400$/m);
  assert.ok(write(cwd, ['end']).ok);
  assert.match(afk(cwd, ['get']).out, /^deadline 14400$/m);
});

test('a damaged deadline makes get refuse naming the file', () => {
  const cwd = started();
  const rec = JSON.parse(fs.readFileSync(recordFile(cwd), 'utf8'));
  rec.deadline = '14400';
  fs.writeFileSync(recordFile(cwd), JSON.stringify(rec));
  refused(afk(cwd, ['get']), /damaged \(deadline\)/);
});

test('get prints absent with no record', () => {
  assert.strictEqual(afk(repo(), ['get']).out, 'absent');
});

test('consent prints consent for the running anchor under its own session, by bare slug and by label', () => {
  const cwd = started();
  running(cwd);
  assert.strictEqual(consent(cwd, 'alpha').out, 'consent');
  assert.strictEqual(consent(cwd, 'feat/alpha').out, 'consent');
});

test('consent from a linked worktree reads the main working tree\'s record', () => {
  const cwd = started();
  running(cwd);
  const linked = path.join(cwd, '.superdev', 'scopes', 'alpha', 'scopetree');
  git(cwd, 'worktree', 'add', '-q', '--detach', linked);
  assert.strictEqual(consent(linked, 'alpha').out, 'consent');
  assert.ok(!fs.existsSync(recordFile(linked)));
});

test('consent prints none for another session, a different slug, a pending anchor, and an anchor outside the set', () => {
  const cwd = started();
  assert.strictEqual(consent(cwd, 'alpha').out, 'none');
  running(cwd);
  assert.strictEqual(consent(cwd, 'alpha', S2).out, 'none');
  assert.strictEqual(consent(cwd, 'alph').out, 'none');
  assert.strictEqual(consent(cwd, 'beta').out, 'none');
  assert.strictEqual(consent(cwd, 'gamma').out, 'none');
});

test('consent prints none for a terminal anchor, an ended record, and no record', () => {
  const cwd = started();
  running(cwd);
  assert.ok(write(cwd, ['anchor', '#1', '--state', 'closed']).ok);
  assert.strictEqual(consent(cwd, 'alpha').out, 'none');
  const other = started();
  running(other);
  assert.ok(write(other, ['end']).ok);
  assert.strictEqual(consent(other, 'alpha').out, 'none');
  assert.match(afk(other, ['get']).out, /status ended/);
  assert.match(afk(other, ['get']).out, /anchor #1 feat\/alpha running/);
  assert.strictEqual(consent(repo(), 'alpha').out, 'none');
});

test('init refuses a second record while one is running, and writes nothing', () => {
  const cwd = started();
  const before = fs.readFileSync(recordFile(cwd), 'utf8');
  refused(afk(cwd, INIT), /running/);
  assert.strictEqual(fs.readFileSync(recordFile(cwd), 'utf8'), before);
  assert.ok(write(cwd, ['end']).ok);
  assert.ok(afk(cwd, INIT).ok);
});

test('init refuses an unignored .superdev/, and writes nothing', () => {
  const cwd = repo();
  fs.writeFileSync(path.join(cwd, '.gitignore'), '');
  refused(afk(cwd, INIT), /not git-ignored/);
  assert.ok(!fs.existsSync(path.join(cwd, '.superdev')));
});

test('init refuses a mode outside the three, and writes nothing', () => {
  for (const mode of ['bypassPermissions', 'dontAsk', 'plan']) {
    const cwd = repo();
    refused(afk(cwd, ['init', '--mode', mode, '--version', '1', '--anchor', '#1:feat/a']), /--mode/);
    assert.ok(!fs.existsSync(recordFile(cwd)));
  }
});

test('init accepts a change-type filter and a label filter, and refuses malformed ones', () => {
  for (const f of ['feat', 'feat/afk']) {
    const cwd = repo();
    assert.ok(afk(cwd, [...INIT, '--filter', f]).ok);
    assert.match(afk(cwd, ['get']).out, new RegExp(`filter ${f}`));
  }
  for (const f of ['feat/', 'nope', 'feat/Bad Slug']) {
    const cwd = repo();
    refused(afk(cwd, [...INIT, '--filter', f]), /--filter/);
    assert.ok(!fs.existsSync(recordFile(cwd)));
  }
});

test('init refuses an empty list, a repeated key, and a malformed anchor or label', () => {
  const base = ['init', '--mode', 'auto', '--deadline', '14400', '--version', '1'];
  const cases =[[], ['--anchor', '#1:feat/a', '--anchor', '#1:feat/b'], ['--anchor', 'feat/a'], ['--anchor', 'a:b:feat/a'], ['--anchor', '#1:nope/a'], ['--anchor', ':feat/a']];
  for (const extra of cases) {
    const cwd = repo();
    assert.strictEqual(afk(cwd, [...base, ...extra]).ok, false);
    assert.ok(!fs.existsSync(recordFile(cwd)));
  }
});

test('init refuses one slug under two change types or twice under one label, naming both keys, and writes nothing', () => {
  const base = ['init', '--mode', 'auto', '--deadline', '14400', '--version', '1'];
  for (const [a, b] of [['#1:feat/x', '#2:fix/x'], ['#1:feat/x', '#2:feat/x']]) {
    const cwd = repo();
    const r = afk(cwd, [...base, '--anchor', a, '--anchor', b]);
    refused(r, /slug "x"/);
    assert.match(r.err, /#1/);
    assert.match(r.err, /#2/);
    assert.ok(!fs.existsSync(recordFile(cwd)));
  }
  const one = repo();
  assert.ok(afk(one, [...base, '--anchor', '#1:feat/x']).ok);
  assert.match(afk(one, ['get']).out, /anchor #1 feat\/x pending - -/);
});

test('anchor refuses a second running anchor and an anchor outside the set, writing nothing', () => {
  const cwd = started();
  running(cwd);
  const before = fs.readFileSync(recordFile(cwd), 'utf8');
  refused(write(cwd, ['anchor', '#2', '--state', 'running', '--session', S2]), /already running/);
  refused(write(cwd, ['anchor', '#9', '--state', 'closed']), /outside the afk set/);
  assert.strictEqual(fs.readFileSync(recordFile(cwd), 'utf8'), before);
});

test('anchor refuses on an ended record, writing nothing', () => {
  const cwd = started();
  assert.ok(write(cwd, ['end']).ok);
  const before = fs.readFileSync(recordFile(cwd), 'utf8');
  refused(write(cwd, ['anchor', '#1', '--state', 'running', '--session', S1]), /not running/);
  assert.strictEqual(fs.readFileSync(recordFile(cwd), 'utf8'), before);
});

test('init prints the run id that get prints, beside the start time', () => {
  const cwd = repo();
  const r = afk(cwd, INIT);
  const out = afk(cwd, ['get']).out;
  assert.match(r.out, /^run [0-9a-f-]{36}$/);
  assert.match(out, new RegExp(`^${r.out}$`, 'm'));
  assert.match(out, /^started \d{4}-\d\d-\d\dT/m);
});

test('anchor and end refuse a mismatched run id, a stale run after a fresh init included, writing nothing', () => {
  const cwd = started();
  const stale = runOf(cwd);
  for (const argv of [['anchor', '#1', '--state', 'closed', '--run', S2], ['end', '--run', S2]]) {
    const before = fs.readFileSync(recordFile(cwd), 'utf8');
    refused(afk(cwd, argv), /run id/);
    assert.strictEqual(fs.readFileSync(recordFile(cwd), 'utf8'), before);
  }
  assert.ok(write(cwd, ['end']).ok);
  assert.ok(afk(cwd, INIT).ok);
  refused(afk(cwd, ['anchor', '#1', '--state', 'running', '--session', S1, '--run', stale]), /run id/);
  refused(afk(cwd, ['end', '--run', stale]), /run id/);
  assert.match(afk(cwd, ['get']).out, /status running/);
});

test('anchor and end refuse a write with no run id', () => {
  const cwd = started();
  refused(afk(cwd, ['anchor', '#1', '--state', 'closed']), /--run/);
  refused(afk(cwd, ['end']), /--run/);
});

test('resume prints a fresh run id that get prints, and the old id\'s anchor and end writes refuse', () => {
  const cwd = started();
  const old = runOf(cwd);
  const r = afk(cwd, ['resume', '--run', old]);
  assert.match(r.out, /^run [0-9a-f-]{36}$/);
  assert.notStrictEqual(r.out, `run ${old}`);
  assert.strictEqual(runOf(cwd), r.out.slice(4));
  refused(afk(cwd, ['anchor', '#1', '--state', 'closed', '--run', old]), /run id/);
  refused(afk(cwd, ['end', '--run', old]), /run id/);
  assert.ok(write(cwd, ['anchor', '#1', '--state', 'closed']).ok);
});

test('resume refuses a mismatched id, an ended record, no record, and a damaged record, writing nothing', () => {
  const cwd = started();
  const before = fs.readFileSync(recordFile(cwd), 'utf8');
  refused(afk(cwd, ['resume', '--run', S2]), /run id/);
  assert.strictEqual(fs.readFileSync(recordFile(cwd), 'utf8'), before);
  const run = runOf(cwd);
  assert.ok(write(cwd, ['end']).ok);
  const ended = fs.readFileSync(recordFile(cwd), 'utf8');
  refused(afk(cwd, ['resume', '--run', run]), /not running/);
  assert.strictEqual(fs.readFileSync(recordFile(cwd), 'utf8'), ended);
  refused(afk(repo(), ['resume', '--run', S1]), /no afk record/);
  fs.writeFileSync(recordFile(cwd), '{}');
  refused(afk(cwd, ['resume', '--run', run]), /damaged/);
});

test('a --run value that reads like a help flag is a run id, refused as a mismatch, not a help request', () => {
  const cwd = started();
  // The help check runs in scope.js's main(), so the case spawns the CLI.
  const r = cp.spawnSync(process.execPath, [scopePath, 'afk', 'end', '--run', '-h'], { cwd, encoding: 'utf8' });
  assert.notStrictEqual(r.status, 0);
  assert.match(r.stderr, /run id/);
});

test('anchor refuses a bad state, a bad UUID, a multi-line reason, and running without a session', () => {
  const cwd = started();
  refused(write(cwd, ['anchor', '#1', '--state', 'done']), /--state/);
  refused(write(cwd, ['anchor', '#1', '--state', 'running', '--session', 'nope']), /UUID/);
  refused(write(cwd, ['anchor', '#1', '--state', 'blocked', '--reason', 'a\nb']), /one line/);
  refused(write(cwd, ['anchor', '#1', '--state', 'running']), /--session/);
});

test('anchor records its reason, keeps the label, and the running anchor can move on', () => {
  const cwd = started();
  running(cwd);
  assert.ok(write(cwd, ['anchor', '#1', '--state', 'blocked', '--reason', 'merge refused']).ok);
  running(cwd, '#2', S2);
  const out = afk(cwd, ['get']).out;
  assert.match(out, /anchor #1 feat\/alpha blocked - merge refused/);
  assert.match(out, new RegExp(`anchor #2 fix/beta running ${S2} -`));
});

test('a damaged record makes every subverb refuse naming the file', () => {
  const damages = ['{"status":"running"', '{}', JSON.stringify({ status: 'running', mode: 'bypassPermissions', version: '1', anchors: [{ key: 'a', label: 'feat/a', state: 'pending' }] }), 'null'];
  for (const text of damages) {
    const cwd = started();
    fs.writeFileSync(recordFile(cwd), text);
    for (const argv of [['get'], ['end', '--run', S2], ['anchor', '#1', '--state', 'closed', '--run', S2], ['consent', 'alpha', '--session', S1], INIT]) {
      refused(afk(cwd, argv), /record\.json is damaged/);
    }
  }
});

test('a hand-edited record with two running anchors refuses', () => {
  const cwd = started();
  const rec = JSON.parse(fs.readFileSync(recordFile(cwd), 'utf8'));
  rec.anchors.forEach((a) => { a.state = 'running'; a.session = S1; });
  fs.writeFileSync(recordFile(cwd), JSON.stringify(rec));
  refused(afk(cwd, ['get']), /damaged/);
});

test('anchor writes wait for the record lock, then both land', async () => {
  const cwd = started();
  // A lock held by this live process: a write that takes no lock exits at once and leaves the record changed.
  // The wait is ten times this run's own healthy spawn, so a slow spawn under load cannot outlast it, and stays
  // under the lock's 30 s staleness, past which a waiter breaks the held lock.
  const lock = path.join(cwd, '.superdev', 'afk', 'digest.lock');
  const spawnStart = Date.now();
  const run = runOf(cwd);
  const wait = Math.min(15000, Math.max(500, 10 * (Date.now() - spawnStart)));
  const before = fs.readFileSync(recordFile(cwd), 'utf8');
  fs.writeFileSync(lock, `${process.pid}-held`);
  let exited = 0;
  const writes = [['#1', 'blocked'], ['#2', 'waiting']].map(([key, state]) => new Promise((resolve) => {
    cp.spawn(process.execPath, [scopePath, 'afk', 'anchor', key, '--state', state, '--reason', 'r', '--run', run], { cwd, stdio: 'ignore' })
      .on('exit', (code) => { exited++; resolve(code); });
  }));
  await new Promise((resolve) => setTimeout(resolve, wait));
  assert.deepStrictEqual([exited, fs.readFileSync(recordFile(cwd), 'utf8')], [0, before]);
  fs.rmSync(lock);
  assert.ok((await Promise.all(writes)).every((code) => code === 0));
  const out = afk(cwd, ['get']).out;
  assert.match(out, /anchor #1 feat\/alpha blocked/);
  assert.match(out, /anchor #2 fix\/beta waiting/);
});
