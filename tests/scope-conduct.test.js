'use strict';

// Suite for plugin/scripts/scope.js's `conduct` verb (ADR 0303): the conduct record's writes, reads, and refusals, and the
// verdict `classify` prints for one headless session's result. Each case copies one fixture repository whose `.gitignore`
// ignores `.superdev/`.

const { copyFixture, templateOnce } = require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { call, scopePath } = require('./scope-setup');
const { SPAWN_CEILING_MS, assertSpawnDecided, spawnDecided } = require('./spawn-verdict');
const { VERSION_RE } = require('../plugin/lib/conduct-record.js');

const git = (cwd, ...args) => cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, stdio: 'pipe' });
const fixture = templateOnce((dir) => {
  git(dir, 'init', '-q');
  fs.writeFileSync(path.join(dir, '.gitignore'), '.superdev/\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'init');
}, 'scope-conduct-template-');
const scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-conduct-')));
after(() => fs.rmSync(scratch, { recursive: true, force: true }));
const checkouts = [];
const repo = () => { const d = copyFixture(fixture(), 'scope-conduct-'); checkouts.push(d); return d; };
after(() => checkouts.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const UUID = '123e4567-e89b-42d3-a456-426614174000';
const conduct = (cwd, argv, stdin) => call(['conduct', ...argv], stdin, cwd);
const recordOf = (cwd, label = 'feat/x') => path.join(cwd, '.superdev', 'conduct', label.replace('/', '-') + '.md');
const started = (label = 'feat/x') => {
  const cwd = repo();
  assert.ok(conduct(cwd, ['init', label, '--mode', 'auto', '--deadline', '14400']).ok);
  return cwd;
};
const other = () => fs.realpathSync(fs.mkdtempSync(path.join(scratch, 'p-')));
const refused = (r, word) => {
  assert.strictEqual(r.ok, false);
  assert.match(r.err, word);
};

test('a fix/x and a feat/x record are distinct files', () => {
  const cwd = repo();
  assert.ok(conduct(cwd, ['init', 'fix/x', '--mode', 'auto', '--deadline', '14400']).ok);
  assert.ok(conduct(cwd, ['init', 'feat/x', '--mode', 'default', '--deadline', '28800']).ok);
  assert.ok(fs.existsSync(recordOf(cwd, 'fix/x')) && fs.existsSync(recordOf(cwd, 'feat/x')));
  assert.strictEqual(conduct(cwd, ['get', 'fix/x']).out, 'mode auto\ndeadline 14400');
  assert.strictEqual(conduct(cwd, ['get', 'feat/x']).out, 'mode default\ndeadline 28800');
});

test('init refuses where .superdev/ is not ignored and writes nothing', () => {
  const cwd = repo();
  fs.writeFileSync(path.join(cwd, '.gitignore'), '');
  refused(conduct(cwd, ['init', 'feat/x', '--mode', 'auto', '--deadline', '14400']), /\.superdev\/ is not git-ignored/);
  assert.ok(!fs.existsSync(path.join(cwd, '.superdev')));
});

test('init refuses an existing record and a mode outside its set', () => {
  const cwd = started();
  refused(conduct(cwd, ['init', 'feat/x', '--mode', 'auto', '--deadline', '14400']), /exists/);
  refused(conduct(repo(), ['init', 'feat/y', '--mode', 'yolo', '--deadline', '14400']), /--mode/);
});

test('init refuses a deadline of 0, a malformed one, or none, writes nothing, and never reads as a timeout', () => {
  for (const extra of [['--deadline', '0'], ['--deadline', '-5'], ['--deadline', 'abc'], ['--deadline', '2073601'], []]) {
    const cwd = repo();
    const r = conduct(cwd, ['init', 'feat/x', '--mode', 'auto', ...extra]);
    refused(r, /--deadline/);
    assert.doesNotMatch(r.err, /timed out/);
    assert.ok(!fs.existsSync(recordOf(cwd)));
  }
});

test('the recorded deadline survives every set, clear, add, and alive write', () => {
  const cwd = started();
  assert.ok(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', other()]).ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'live', UUID]).ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', '--gate', 'PROJ-1', 'version', '1.2.3']).ok);
  assert.ok(conduct(cwd, ['clear', 'feat/x', '--gate', 'PROJ-1', 'version']).ok);
  assert.ok(conduct(cwd, ['alive', 'feat/x', '--component', 'alpha', '--gone']).ok);
  assert.match(conduct(cwd, ['get', 'feat/x']).out, /alpha last-end failed/, 'the alive write landed');
  assert.match(conduct(cwd, ['get', 'feat/x']).out, /^mode auto\ndeadline 14400\n/);
});

test('a record without a deadline reads as deadline -, and set <L> deadline adds it with neither --component nor --gate', () => {
  const cwd = started();
  fs.writeFileSync(recordOf(cwd), '# Conduct record: feat/x\n\nmode: auto\n');
  assert.strictEqual(conduct(cwd, ['get', 'feat/x']).out, 'mode auto\ndeadline -');
  assert.ok(conduct(cwd, ['set', 'feat/x', 'deadline', '14400']).ok);
  assert.strictEqual(conduct(cwd, ['get', 'feat/x']).out, 'mode auto\ndeadline 14400');
  for (const bad of ['0', '1.5', 'x']) refused(conduct(cwd, ['set', 'feat/x', 'deadline', bad]), /--deadline|deadline/);
  refused(conduct(cwd, ['clear', 'feat/x', 'deadline']), /exactly one of --component <c> or --gate <key>/);
  assert.strictEqual(conduct(cwd, ['get', 'feat/x']).out, 'mode auto\ndeadline 14400');
});

test('set <L> mode changes the record-wide mode with neither --component nor --gate, every other field unchanged', () => {
  const cwd = started();
  assert.ok(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', other()]).ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'live', UUID]).ok);
  const before = conduct(cwd, ['get', 'feat/x']).out;
  assert.ok(conduct(cwd, ['set', 'feat/x', 'mode', 'acceptEdits']).ok);
  assert.strictEqual(conduct(cwd, ['get', 'feat/x']).out, before.replace('mode auto', 'mode acceptEdits'));
});

test('set <L> mode refuses bypassPermissions, dontAsk, an empty value, any other text, and no value, writing nothing', () => {
  const cwd = started();
  const before = fs.readFileSync(recordOf(cwd), 'utf8');
  for (const bad of [['bypassPermissions'], ['dontAsk'], [''], ['yolo'], []]) {
    refused(conduct(cwd, ['set', 'feat/x', 'mode', ...bad]), /mode/);
  }
  assert.strictEqual(fs.readFileSync(recordOf(cwd), 'utf8'), before);
});

test('set <L> --component <c> mode refuses as no component field and writes nothing', () => {
  const cwd = started();
  assert.ok(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', other()]).ok);
  const before = fs.readFileSync(recordOf(cwd), 'utf8');
  refused(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'mode', 'auto']), /"mode" is no component field/);
  assert.strictEqual(fs.readFileSync(recordOf(cwd), 'utf8'), before);
});

test('get refuses a recorded mode outside auto, acceptEdits, and default, naming set <L> mode', () => {
  const cwd = started();
  fs.writeFileSync(recordOf(cwd), fs.readFileSync(recordOf(cwd), 'utf8').replace('mode: auto', 'mode: bypassPermissions'));
  const r = conduct(cwd, ['get', 'feat/x']);
  refused(r, /conduct set feat\/x mode/);
  assert.match(r.err, /bypassPermissions/);
  assert.ok(conduct(cwd, ['set', 'feat/x', 'mode', 'default']).ok);
  assert.match(conduct(cwd, ['get', 'feat/x']).out, /^mode default\n/);
});

test('a malformed stored deadline makes get refuse naming set <L> deadline, and a steering stop still lands', () => {
  const cwd = started();
  assert.ok(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', other()]).ok);
  fs.writeFileSync(recordOf(cwd), fs.readFileSync(recordOf(cwd), 'utf8').replace('deadline: 14400', 'deadline: soon'));
  refused(conduct(cwd, ['get', 'feat/x']), /conduct set feat\/x deadline/);
  assert.ok(conduct(cwd, ['steer', 'feat/x', '--component', 'alpha', 'stop']).ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'live', UUID]).ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', 'deadline', '600']).ok);
  assert.match(conduct(cwd, ['get', 'feat/x']).out, /^mode auto\ndeadline 600\n/);
});

test('two set calls started together on one record both persist', async () => {
  const cwd = started();
  const a = other();
  const b = other();
  for (const [c, p] of [['alpha', a], ['beta', b]]) assert.ok(conduct(cwd, ['add', 'feat/x', '--component', c, '--path', p]).ok);
  const sets = [];
  for (let i = 0; i < 6; i++) {
    for (const [c, field, value] of [['alpha', 'command', 'review'], ['beta', 'last-end', 'waiting'], ['alpha', 'session', UUID]]) {
      sets.push(new Promise((resolve) => cp.spawn(process.execPath, [scopePath, 'conduct', 'set', 'feat/x', '--component', c, field, value], { cwd, stdio: 'ignore' }).on('exit', resolve)));
    }
  }
  assert.ok((await Promise.all(sets)).every((code) => code === 0));
  const out = conduct(cwd, ['get', 'feat/x']).out;
  assert.match(out, /alpha command review/);
  assert.match(out, new RegExp(`alpha session ${UUID}`));
  assert.match(out, /beta last-end waiting/);
});

test('set accepts last-end stopped and get reads it back', () => {
  const cwd = started();
  assert.ok(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', other()]).ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'last-end', 'stopped']).ok);
  assert.match(conduct(cwd, ['get', 'feat/x']).out, /alpha last-end stopped/);
});

test('set accepts last-end limited and get reads it back', () => {
  const cwd = started();
  assert.ok(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', other()]).ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'last-end', 'limited']).ok);
  assert.match(conduct(cwd, ['get', 'feat/x']).out, /alpha last-end limited/);
});

test('scope.js --help conduct lists every last-end value and the classify order', () => {
  const r = require('node:child_process').spawnSync(process.execPath, [path.join(__dirname, '..', 'plugin', 'scripts', 'scope.js'), '--help', 'conduct'], { encoding: 'utf8' });
  const help = r.stdout + r.stderr;
  assert.match(help, /last-end \(completed\|relayed\|ship-question\|waiting\|stopped\|limited\|failed\)/);
  assert.match(help, /in this order: a valid conducted: marker[^]*then a usage limit[^]*then failed <reason>/);
});

test('live takes the session id form lowercased, prints in get, and refuses any other value naming the field', () => {
  const cwd = started();
  const p = other();
  assert.ok(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', p]).ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'live', UUID.toUpperCase()]).ok);
  assert.strictEqual(conduct(cwd, ['get', 'feat/x']).out, `mode auto\ndeadline 14400\nalpha path ${p}\nalpha live ${UUID}`);
  const before = fs.readFileSync(recordOf(cwd), 'utf8');
  refused(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'live', '../../x']), /"live"/);
  assert.strictEqual(fs.readFileSync(recordOf(cwd), 'utf8'), before);
  refused(conduct(cwd, ['set', 'feat/x', '--component', 'beta', 'live', UUID]), /no component "beta"/);
});

test('clearing live leaves session, question, and last-end as they were', () => {
  const cwd = started();
  assert.ok(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', other()]).ok);
  const other2 = '223e4567-e89b-42d3-a456-426614174000';
  assert.ok(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'session', UUID]).ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'question', '-'], 'which db?\n').ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'last-end', 'failed']).ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'live', other2]).ok);
  assert.ok(conduct(cwd, ['clear', 'feat/x', '--component', 'alpha', 'live']).ok);
  const out = conduct(cwd, ['get', 'feat/x', '--component', 'alpha']).out;
  assert.doesNotMatch(out, /live/);
  assert.match(out, new RegExp(`alpha session ${UUID}\nalpha question which db\\?\nalpha last-end failed`));
});

test('a record written with no live line loads, prints, and takes every verb', () => {
  const cwd = started();
  const p = other();
  fs.writeFileSync(recordOf(cwd), `# Conduct record: feat/x\n\nmode: auto\n\n## component: alpha\npath: ${p}\ncommand: implement\nsession: ${UUID}\nlast-end: failed\n`);
  assert.strictEqual(conduct(cwd, ['get', 'feat/x']).out, `mode auto\ndeadline -\nalpha path ${p}\nalpha command implement\nalpha session ${UUID}\nalpha last-end failed`);
  assert.ok(conduct(cwd, ['clear', 'feat/x', '--component', 'alpha', 'session']).ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'live', UUID]).ok);
  assert.match(conduct(cwd, ['get', 'feat/x']).out, new RegExp(`alpha last-end failed\nalpha live ${UUID}$`));
});

test('a question argument, a command outside its set, a non-UUID session, a bad version, and a relative path are refused naming the field', () => {
  const cwd = started();
  const p = other();
  assert.ok(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', p]).ok);
  refused(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'question', 'why?']), /question/);
  refused(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'command', 'plan']), /command/);
  refused(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'session', 'abc']), /session/);
  refused(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'question', '-'], 'a\nb\n'), /question/);
  refused(conduct(cwd, ['set', 'feat/x', '--gate', 'PROJ-1', 'version', '1.2 3']), /version/);
  refused(conduct(cwd, ['set', 'feat/x', '--gate', 'PROJ-1', 'version-before', '1.2\n3']), /version-before/);
  refused(conduct(cwd, ['set', 'feat/x', '--gate', 'PROJ-1', 'wait-start', 'yesterday']), /wait-start/);
  refused(conduct(cwd, ['add', 'feat/x', '--component', 'beta', '--path', 'relative/dir']), /--path/);
  assert.strictEqual(conduct(cwd, ['get', 'feat/x']).out, `mode auto\ndeadline 14400\nalpha path ${p}`);
});

test('a question read from stdin is stored when flags follow the dash', () => {
  const cwd = started();
  const p = other();
  assert.ok(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', p]).ok);
  const cli = (argv, input) => {
    const r = spawnDecided(process.execPath, [scopePath, 'conduct', ...argv], { cwd, input, encoding: 'utf8' }, 'scope.js conduct ' + argv.join(' '));
    return r;
  };
  assert.strictEqual(cli(['set', 'feat/x', 'question', '-', '--component', 'alpha'], 'which db?\n').status, 0);
  assert.match(conduct(cwd, ['get', 'feat/x']).out, /alpha question which db\?/);
});

test('a component named question with a command set to a dash reads no stdin', async () => {
  const cwd = started();
  const child = cp.spawn(process.execPath, [scopePath, 'conduct', 'set', 'feat/x', '--component', 'question', 'command', '-'], { cwd, stdio: ['pipe', 'ignore', 'pipe'], timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL' });
  let err = '';
  child.stderr.on('data', (c) => (err += c));
  // The bound is the shared spawn ceiling: a run that waits on stdin never ends within it and is killed.
  const ended = await new Promise((resolve) => child.on('close', (code, signal) => resolve({ code, signal })));
  assertSpawnDecided(ended, 'scope.js conduct set (stdin left open)');
  assert.strictEqual(ended.code, 1);
  assert.match(err, /command/);
});

test('set <L> mode reads no stdin', async () => {
  const cwd = started();
  const child = cp.spawn(process.execPath, [scopePath, 'conduct', 'set', 'feat/x', 'mode', 'default'], { cwd, stdio: ['pipe', 'ignore', 'pipe'], timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL' });
  // The bound is the shared spawn ceiling: a run that waits on stdin never ends within it and is killed.
  const ended = await new Promise((resolve) => child.on('close', (code, signal) => resolve({ code, signal })));
  assertSpawnDecided(ended, 'scope.js conduct set mode (stdin left open)');
  assert.strictEqual(ended.code, 0);
  assert.match(conduct(cwd, ['get', 'feat/x']).out, /^mode default\n/);
});

test('a question read from stdin, a gate field, and clear round-trip through get', () => {
  const cwd = started();
  assert.ok(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', other()]).ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', '--component', 'alpha', 'question', '-'], 'which db?\n').ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', '--gate', 'PROJ-1', 'version', '1.2.3']).ok);
  assert.ok(conduct(cwd, ['set', 'feat/x', '--gate', 'PROJ-1', 'wait-start', '2026-12-05T10:00:00Z']).ok);
  let out = conduct(cwd, ['get', 'feat/x']).out;
  assert.match(out, /alpha question which db\?/);
  assert.match(out, /gate PROJ-1 version 1\.2\.3/);
  assert.match(out, /gate PROJ-1 wait-start 2026-12-05T10:00:00Z/);
  assert.ok(conduct(cwd, ['clear', 'feat/x', '--component', 'alpha', 'question']).ok);
  assert.ok(conduct(cwd, ['clear', 'feat/x', '--gate', 'PROJ-1', 'version']).ok);
  out = conduct(cwd, ['get', 'feat/x']).out;
  assert.doesNotMatch(out, /question|version/);
  assert.doesNotMatch(conduct(cwd, ['get', 'feat/x', '--component', 'alpha']).out, /mode|gate/);
});

test('the exported version form accepts a release version and refuses a space or newline', () => {
  assert.ok(VERSION_RE.test('1.2.3-rc.1+b5'));
  assert.ok(!VERSION_RE.test('1.2 3') && !VERSION_RE.test('1.2\n') && !VERSION_RE.test(''));
});

test('add refuses a component breaking the name rule, a duplicate, and the same path again', () => {
  const cwd = started();
  const p = other();
  for (const bad of ['a,b', 'a (b)', 'a — b', 'a\nb']) refused(conduct(cwd, ['add', 'feat/x', '--component', bad, '--path', p]), /component/);
  assert.ok(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', p]).ok);
  refused(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', other()]), /already recorded/);
  refused(conduct(cwd, ['add', 'feat/x', '--component', 'beta', '--path', p]), /same repository/);
});

test('a linked worktree of a recorded participant is refused as the same repository', () => {
  const cwd = started();
  const main = repo();
  assert.ok(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', main]).ok);
  const linked = path.join(scratch, 'linked-' + path.basename(main));
  git(main, 'worktree', 'add', '-q', linked, '-b', 'side');
  refused(conduct(cwd, ['add', 'feat/x', '--component', 'beta', '--path', linked]), /same repository as component "alpha"/);
});

test('one path spelled in another letter case is refused as the same repository on a case-insensitive filesystem', (t) => {
  const cwd = started();
  const p = other();
  const upper = path.join(path.dirname(p), path.basename(p).toUpperCase());
  if (!fs.existsSync(upper)) return t.skip('the filesystem is case-sensitive');
  assert.ok(conduct(cwd, ['add', 'feat/x', '--component', 'alpha', '--path', p]).ok);
  refused(conduct(cwd, ['add', 'feat/x', '--component', 'beta', '--path', upper]), /same repository as component "alpha"/);
});

test('remove deletes the record and get then refuses', () => {
  const cwd = started();
  assert.ok(conduct(cwd, ['remove', 'feat/x']).ok);
  assert.ok(!fs.existsSync(recordOf(cwd)));
  refused(conduct(cwd, ['get', 'feat/x']), /no conduct record/);
});

const result = (text, extra) => JSON.stringify({ type: 'result', subtype: 'success', is_error: false, session_id: UUID, result: text, ...extra });
const classify = (stdin, exit = '0') => {
  const r = conduct(scratch, ['classify', '--exit', exit], stdin);
  assert.ok(r.ok, r.err);
  return r.out.split('\n');
};

test('classify prints each verdict then the session id for a well-formed result', () => {
  const cases = [
    ['all done\nconducted: completed submitted\n', 'completed submitted'],
    ['conducted: question which database?', 'relayed which database?'],
    ['conducted: ship-question merge now?', 'ship-question merge now?'],
    ['text\n\nconducted: waiting\n\n', 'waiting'],
    ['stopped as told\nconducted: stopped\n', 'stopped'],
  ];
  for (const [text, verdict] of cases) assert.deepStrictEqual(classify(result(text)), [verdict, `session ${UUID}`]);
});

test('classify prints failed with a reason for every malformed end', () => {
  const noSession = JSON.stringify({ subtype: 'success', is_error: false, result: 'all done' });
  const cases = [
    [classify(''), ['failed empty']],
    [classify('{not json'), ['failed malformed']],
    [classify(result('all done'), '1'), ['failed exit', `session ${UUID}`]],
    [classify(result('all done', { is_error: true })), ['failed error', `session ${UUID}`]],
    [classify(result('', { subtype: 'error_max_turns' })), ['failed turn-limit', `session ${UUID}`]],
    [classify(noSession), ['failed no-session']],
    [classify(result('Which database should I use?')), ['failed no-marker', `session ${UUID}`]],
    [classify(result('conducted: completed nowhere')), ['failed bad-stage', `session ${UUID}`]],
  ];
  for (const [got, want] of cases) assert.deepStrictEqual(got, want);
});

test('classify --exit 124 prints failed timed out, ahead of an empty, a malformed, or a partial result', () => {
  assert.deepStrictEqual(classify('', '124'), ['failed timed out']);
  assert.deepStrictEqual(classify('{"type":"result","sess', '124'), ['failed timed out']);
  assert.deepStrictEqual(classify(result('no marker here'), '124'), ['failed timed out', `session ${UUID}`]);
  assert.deepStrictEqual(classify(result('conducted: waiting'), '0'), ['waiting', `session ${UUID}`]);
});

test('classify reads a valid marker first, whatever the error flag or exit status', () => {
  assert.deepStrictEqual(classify(result('conducted: question which one?', { is_error: true })), ['relayed which one?', `session ${UUID}`]);
  assert.deepStrictEqual(classify(result('conducted: waiting', { subtype: 'error_during_execution' }), '1'), ['waiting', `session ${UUID}`]);
  assert.deepStrictEqual(classify(result('x\nconducted: completed submitted'), '124'), ['completed submitted', `session ${UUID}`]);
});

test('classify needs a session id for a relayed, ship-question, or waiting marker, and a completed or stopped one stands without it', () => {
  const bare = (text) => JSON.stringify({ subtype: 'success', is_error: false, result: text });
  for (const text of ['conducted: question which one?', 'conducted: ship-question merge?', 'conducted: waiting']) {
    assert.deepStrictEqual(classify(bare(text)), ['failed no-session'], text);
  }
  assert.deepStrictEqual(classify(bare('conducted: completed submitted')), ['completed submitted']);
  assert.deepStrictEqual(classify(bare('conducted: stopped')), ['stopped']);
});

test('classify prints limited for each observed limit wording, with the reset clause where present', () => {
  const cases = [
    ["You've hit your 5-hour limit · resets 3pm (Europe/Berlin)", ['limited', `session ${UUID}`, 'reset resets 3pm (Europe/Berlin)']],
    ["You've hit your session limit · resets 11:40pm (Europe/Berlin)", ['limited', `session ${UUID}`, 'reset resets 11:40pm (Europe/Berlin)']],
    ["You've hit your weekly limit · resets Dec 22, 9am", ['limited', `session ${UUID}`, 'reset resets Dec 22, 9am']],
    ["You've hit your org's monthly spend limit", ['limited', `session ${UUID}`]],
  ];
  for (const [text, want] of cases) assert.deepStrictEqual(classify(result(text, { is_error: true }), '1'), want);
});

test('classify reads a limit message written with a typographic apostrophe', () => {
  assert.deepStrictEqual(classify(result('You’ve hit your weekly limit · resets Mon 9am', { is_error: true }), '1'), ['limited', `session ${UUID}`, 'reset resets Mon 9am']);
});

test('classify reads the org limit message written with a typographic apostrophe in org’s', () => {
  assert.deepStrictEqual(classify(result('You’ve hit your org’s monthly spend limit', { is_error: true }), '1'), ['limited', `session ${UUID}`]);
});

test('classify prints failed malformed for valid JSON that is no result object', () => {
  for (const stdin of ['null', '[]', '42', '"text"']) assert.deepStrictEqual(classify(stdin), ['failed malformed'], stdin);
});

test('classify never reads a quoted limit phrase as limited', () => {
  const q = "You've hit your 5-hour limit";
  assert.deepStrictEqual(classify(result(`conducted: question did the child say ${q}?`)), [`relayed did the child say ${q}?`, `session ${UUID}`]);
  assert.deepStrictEqual(classify(result(`${q} is quoted here\nconducted: completed submitted`)), ['completed submitted', `session ${UUID}`]);
  assert.deepStrictEqual(classify(result(`The child printed: ${q}`)), ['failed no-marker', `session ${UUID}`]);
  assert.deepStrictEqual(classify(result(`conducted: question ${q}`), '1'), [`relayed ${q}`, `session ${UUID}`]);
});

test('classify reads a limit from non-JSON stdout or the stderr file, and an empty stdout stays failed empty', () => {
  const err = path.join(scratch, 'child.err');
  fs.writeFileSync(err, "noise\nYou've hit your weekly limit · resets Mon 9am\n");
  const run = (stdin, file, exit = '1') => {
    const r = conduct(scratch, ['classify', '--exit', exit, '--stderr', file], stdin);
    assert.ok(r.ok, r.err);
    return r.out.split('\n');
  };
  assert.deepStrictEqual(run('', err), ['limited', 'reset resets Mon 9am']);
  assert.deepStrictEqual(run("You've hit your session limit\n", path.join(scratch, 'none.err')), ['limited']);
  assert.deepStrictEqual(run('', path.join(scratch, 'none.err')), ['failed empty']);
  fs.writeFileSync(err, 'plain noise\n');
  assert.deepStrictEqual(run('', err), ['failed empty']);
});

test('classify refuses a missing or non-numeric --exit', () => {
  refused(conduct(repo(), ['classify'], result('x')), /--exit/);
  refused(conduct(repo(), ['classify', '--exit', 'x'], result('x')), /--exit/);
});

test('elsewhere refuses when another checkout holds the record, naming it and the remedy', () => {
  const cwd = repo();
  const held = started();
  const r = conduct(cwd, ['elsewhere', 'feat/x', held]);
  refused(r, new RegExp(`${held.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}.*continue there.*conduct remove feat/x`));
});

test('elsewhere passes where no other checkout holds the record, and ignores this checkout\'s own', () => {
  const cwd = started();
  const free = repo();
  assert.ok(conduct(cwd, ['elsewhere', 'feat/x', free, cwd]).ok);
});

test('elsewhere matches the label, not another record in the other checkout', () => {
  const cwd = repo();
  const held = started('fix/x');
  assert.ok(conduct(cwd, ['elsewhere', 'feat/x', held]).ok);
});

test('elsewhere reports an unreadable path on stderr and carries on', (t) => {
  if (process.platform === 'win32' || process.getuid?.() === 0) return t.skip('permissions are not enforced here');
  const cwd = repo();
  const locked = repo();
  const held = started();
  fs.mkdirSync(path.join(locked, '.superdev'));
  fs.chmodSync(path.join(locked, '.superdev'), 0);
  t.after(() => fs.chmodSync(path.join(locked, '.superdev'), 0o755));
  const orig = process.stderr.write;
  let noted = '';
  process.stderr.write = (c) => { noted += c; return true; };
  let r;
  try { r = conduct(cwd, ['elsewhere', 'feat/x', locked, held]); } finally { process.stderr.write = orig; }
  assert.match(noted, new RegExp(`${path.basename(locked)} cannot be read`));
  refused(r, /continue there/);
});

test('elsewhere compares by main working tree: a linked worktree of this checkout counts as it', () => {
  const cwd = started();
  const linked = path.join(other(), 'wt');
  cp.execFileSync('git', ['worktree', 'add', '-q', '--detach', linked], { cwd });
  assert.ok(conduct(cwd, ['elsewhere', 'feat/x', linked]).ok);
});

test('elsewhere names the main working tree of a held checkout given as a linked worktree', () => {
  const cwd = repo();
  const held = started();
  const linked = path.join(other(), 'wt');
  cp.execFileSync('git', ['worktree', 'add', '-q', '--detach', linked], { cwd: held });
  const r = conduct(cwd, ['elsewhere', 'feat/x', linked]);
  refused(r, new RegExp(`${fs.realpathSync(held).replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}.*continue there`));
});

test('elsewhere reports a given path that is no existing directory on stderr and carries on', () => {
  const cwd = repo();
  const missing = path.join(other(), 'nope');
  const orig = process.stderr.write;
  let noted = '';
  process.stderr.write = (c) => { noted += c; return true; };
  let r;
  try { r = conduct(cwd, ['elsewhere', 'feat/x', missing]); } finally { process.stderr.write = orig; }
  assert.match(noted, /nope cannot be read/);
  assert.ok(r.ok);
});

const auth = (status) => conduct(repo(), ['auth'], typeof status === 'string' ? status : JSON.stringify(status)).out.trim();
const claudeAi = (extra) => ({ loggedIn: true, authMethod: 'claude.ai', ...extra });

test('auth refuses a claude.ai login past its expiry with no API key', () => {
  assert.match(auth(claudeAi({ loginExpiresAt: '2020-01-01T00:00:00.000Z' })), /^refused .*expired/);
  assert.match(auth(claudeAi({ apiKeySource: null, loginExpiresAt: '2020-01-01T00:00:00.000Z' })), /^refused /);
});

test('auth refuses a logged-out status, non-JSON input, and an unparseable expiry, each with a reason', () => {
  assert.match(auth({ loggedIn: false }), /^refused not logged in/);
  assert.match(auth('not json'), /^refused .*JSON/);
  assert.match(auth(claudeAi({ loginExpiresAt: 'soon' })), /^refused .*expiry/);
});

test('auth reads an API key, a null or absent expiry, and a future expiry as usable', () => {
  assert.strictEqual(auth(claudeAi({ apiKeySource: 'ANTHROPIC_API_KEY', loginExpiresAt: '2020-01-01T00:00:00.000Z' })), 'usable');
  assert.strictEqual(auth(claudeAi({ loginExpiresAt: null })), 'usable');
  assert.strictEqual(auth(claudeAi({})), 'usable');
  assert.strictEqual(auth(claudeAi({ loginExpiresAt: '2999-01-01T00:00:00.000Z' })), 'usable');
});

test('auth reads the expiry only for a claude.ai login without an API key', () => {
  assert.strictEqual(auth({ loggedIn: true, authMethod: 'oauth_token', loginExpiresAt: 'garbage' }), 'usable');
  assert.strictEqual(auth({ loggedIn: true, authMethod: 'bedrock', loginExpiresAt: '2020-01-01T00:00:00.000Z' }), 'usable');
});

test('auth reads stdin through the shipped entry point', () => {
  const r = spawnDecided(process.execPath, [scopePath, 'conduct', 'auth'], { cwd: repo(), input: '{"loggedIn":false}', encoding: 'utf8' }, 'scope.js conduct auth');
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /^refused /);
});
