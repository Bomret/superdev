'use strict';

const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `test` verb, the tree hash a run line records and the reuse of a pass at a tree it already
// passed (ADR 0315, INV-0235, INV-0009).

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { testVerbFixture, scopePath } = require('./scope-setup');

after(() => {
  end();
});

const { D, S, verif, sh, verb, lines, reset, end } = testVerbFixture();

const FILE = 'services/x/tests/a.bats';
const counter = path.join(D, 'count');
// A command that counts its own executions outside the tree, so a count never dirties it.
const COUNT = `echo x >> ${counter}`;
const ran = () => (fs.existsSync(counter) ? fs.readFileSync(counter, 'utf8').split('\n').filter(Boolean).length : 0);
const runPath = (cmd = COUNT, file = FILE, o) => verb(['path', file, '--', cmd], o);
const fresh = () => {
  reset();
  fs.rmSync(counter, { force: true });
  verif('true', 'true');
};
const last = () => lines().at(-1).split(' ');

test('A second identical file run at an unchanged dirty tree runs nothing, prints the matched run, writes one reused pass line, and exits 0', () => {
  fresh();
  fs.writeFileSync(path.join(S, 'dirty.txt'), 'a');
  assert.equal(runPath().status, 0);
  const first = lines();
  assert.equal(first.length, 1);
  assert.match(first[0], / run path pass [0-9a-f]{40} dirty \S+ \S+ \. [0-9a-f]{40}$/, 'the run line ends in the tree hash');
  const r = runPath();
  assert.equal(r.status, 0);
  assert.equal(ran(), 1, 'the command ran once');
  assert.match(r.stdout, /^test: passed at [0-9a-f]{40} by \d{4}-\d\d-\d\dT[\d:.]+Z$/m);
  const all = lines();
  assert.equal(all.length, 2, 'one reused line');
  assert.match(all[1], / run path pass [0-9a-f]{40} dirty \S+ \S+ \. [0-9a-f]{40} reused=\d{4}-/);
});

test('A dirty-tree pass committed unchanged is reused, and the reuse line records the new commit and clean', () => {
  fresh();
  fs.writeFileSync(path.join(S, 'dirty.txt'), 'a');
  runPath();
  sh(S, ['add', '-A']);
  sh(S, ['commit', '-q', '-m', 'take the dirty file']);
  const head = sh(S, ['rev-parse', 'HEAD']);
  assert.equal(runPath().status, 0);
  assert.equal(ran(), 1);
  assert.match(lines().at(-1), new RegExp(` run path pass ${head} clean .* reused=`));
});

test('Editing a tracked file, adding an untracked file, or editing a Markdown file makes the next run execute', () => {
  fresh();
  runPath();
  assert.equal(ran(), 1);
  fs.writeFileSync(path.join(S, FILE), 'edited');
  runPath();
  assert.equal(ran(), 2, 'a tracked edit');
  fs.writeFileSync(path.join(S, 'new.txt'), 'x');
  runPath();
  assert.equal(ran(), 3, 'an untracked file');
  runPath();
  assert.equal(ran(), 3, 'control: nothing changed');
  fs.writeFileSync(path.join(S, 'notes.md'), 'x');
  runPath();
  assert.equal(ran(), 4, 'a Markdown file');
  fs.writeFileSync(path.join(S, 'notes.md'), 'y');
  runPath();
  assert.equal(ran(), 5, 'a Markdown edit');
});

test('A failing run of those files, or a failing test full, at the same hash after the pass makes the next run execute', () => {
  fresh();
  runPath();
  runPath();
  assert.equal(ran(), 1, 'control: the pass is reused');
  assert.equal(verb(['path', FILE, '--', 'exit 1']).status, 1);
  assert.equal(runPath().status, 0);
  assert.equal(ran(), 2, 'a failing run of the same files at the hash after the pass');
  runPath();
  assert.equal(ran(), 2, 'control: the new pass is the latest and is reused');
  fresh();
  verif('exit 1', 'true');
  runPath();
  assert.equal(verb(['full']).status, 1);
  runPath();
  assert.equal(ran(), 2, 'a failing full run at the hash after the pass');
});

test('A failing run of those files whose hash reads unknown or - after the pass makes the next run execute', () => {
  for (const hashField of ['unknown', '-']) {
    fresh();
    runPath();
    const root = path.dirname(path.dirname(S));
    const traceFile = path.join(root, 'trace.log');
    const pass = fs.readFileSync(traceFile, 'utf8').split('\n').filter(Boolean)[0].split(' ');
    const failed = [...pass];
    // A line is `<ts> <slice> <agent> run <kind> <result> …`.
    assert.equal(failed[5], 'pass');
    failed[5] = 'fail';
    failed[failed.length - 1] = hashField;
    fs.writeFileSync(traceFile, `${pass.join(' ')}\n${failed.join(' ')}\n`);
    fs.rmSync(path.join(root, 'digest.json'), { force: true });
    assert.equal(runPath().status, 0);
    assert.equal(ran(), 2, `a failing run at hash ${hashField} blocks reuse`);
  }
});

test('A run during which the tree changed, an unknown hash, and a line without the field match nothing', () => {
  fresh();
  const root = path.dirname(path.dirname(S));
  const moved = `echo x >> ${counter}; echo y > ${S}/moved.txt`;
  assert.equal(runPath(moved).status, 0);
  assert.match(lines()[0], / \. -$/, 'a tree that changed during the run records -');
  assert.equal(runPath(moved).status, 0);
  assert.equal(ran(), 2, 'the changed-tree line matched nothing');
  // Unknown: HEAD names no commit, so git cannot read it into the index.
  fresh();
  sh(S, ['update-ref', '-d', 'HEAD']);
  runPath();
  assert.match(lines()[0], / \. unknown$/);
  runPath();
  assert.equal(ran(), 2, 'an unknown hash matches nothing');
  // A line an earlier release wrote ends at the directory field.
  fresh();
  runPath();
  const traceFile = path.join(root, 'trace.log');
  fs.writeFileSync(traceFile, fs.readFileSync(traceFile, 'utf8').split('\n').filter(Boolean).map((l) => l.split(' ').slice(0, -1).join(' ')).join('\n') + '\n');
  fs.rmSync(path.join(root, 'digest.json'), { force: true });
  runPath();
  assert.equal(ran(), 2, 'a line without the field matches nothing');
});

test('A timing run is never reused: a second one at an unchanged tree runs the command, prints its timing line, and records its duration', () => {
  fresh();
  fs.writeFileSync(path.join(S, 'docs', 'agents', 'verification.md'), `# V\n\n\`\`\`sh\ntrue\n\`\`\`\n\n\`\`\`sh\ntrue\n\`\`\`\n\n## Timing command\n\n\`${COUNT}\`\n`);
  sh(S, ['add', '-A']);
  sh(S, ['commit', '-q', '-m', 'timing']);
  assert.equal(verb(['timing']).status, 0);
  const r = verb(['timing']);
  assert.equal(r.status, 0);
  assert.equal(ran(), 2, 'the timing command ran twice');
  assert.match(r.stderr, /^test: timing ran \d+ ms$/m);
  assert.doesNotMatch(r.stdout, /test: passed at/);
  assert.doesNotMatch(lines().at(-1), /reused=/);
});

test('A reuse line names the run that actually ran, so a chain of reuses points at the first pass', () => {
  fresh();
  runPath();
  runPath();
  runPath();
  assert.equal(ran(), 1);
  const raw = fs.readFileSync(path.join(path.dirname(path.dirname(S)), 'trace.log'), 'utf8').split('\n').filter(Boolean);
  assert.equal(raw.length, 3);
  const first = raw[0].split(' ')[0];
  assert.equal(raw[1].split(' ').at(-1), `reused=${first}`);
  assert.equal(raw[2].split(' ').at(-1), `reused=${first}`, 'the third line chains to the run that ran, not to the second line');
});

const { spawnSync } = require('node:child_process');
const scope = (argv) => spawnSync(process.execPath, [scopePath, ...argv], { cwd: S, encoding: 'utf8', timeout: 20000 });
// The trace holds exactly `raw`, with no digest beside it (a trace beside a missing digest is read, a digest beside a missing trace is a tamper).
const setTrace = (raw) => {
  const root = path.dirname(path.dirname(S));
  fs.writeFileSync(path.join(root, 'trace.log'), raw.join('\n') + '\n');
  fs.rmSync(path.join(root, 'digest.json'), { force: true });
  return root;
};
// A run line as an earlier release wrote it: without the trailing tree hash.
const oldShape = (line) => line.split(' ').slice(0, -1).join(' ');

test('suite reusable reads a full run line with the hash field and one without, each alone and mixed', () => {
  fresh();
  assert.equal(verb(['full']).status, 0);
  const head = sh(S, ['rev-parse', 'HEAD']);
  const root = path.dirname(path.dirname(S));
  const hashed = fs.readFileSync(path.join(root, 'trace.log'), 'utf8').split('\n').filter(Boolean)[0];
  assert.match(hashed, / true \. [0-9a-f]{40}$/, 'the verb wrote the hash field');
  const old = oldShape(hashed);
  assert.equal(scope(['suite', 'set', 'green', head, '--root', root]).status, 0);
  const reusable = () => scope(['suite', 'reusable', '--branch', 'HEAD', '--root', root]);
  setTrace([hashed]);
  assert.equal(reusable().stdout.trim(), 'reusable', 'the line with the hash field backs reuse alone');
  setTrace([old]);
  assert.equal(reusable().stdout.trim(), 'reusable', 'the line without the field backs reuse alone');
  setTrace([old, hashed.replace(' full pass ', ' full fail ')]);
  assert.notEqual(reusable().status, 0, 'a later failing line with the field stands against an earlier passing line without it');
  setTrace([hashed.replace(' full pass ', ' full fail '), old]);
  assert.equal(reusable().stdout.trim(), 'reusable', 'a later passing line without the field backs reuse beside an earlier failing one');
  setTrace([hashed, old]);
  assert.equal(scope(['windows', '--slice', '03', '--root', root]).status, 0);
  assert.equal(scope(['trace', '--slice', '03', '--kind', 'run', '--root', root]).stdout.split('\n').filter(Boolean).length, 2);
});

test('red-evidence over a non-empty range reads a file run line with the hash field and one without', () => {
  fresh();
  const file = FILE;
  const root = path.dirname(path.dirname(S));
  const red = sh(S, ['rev-parse', 'HEAD']);
  assert.equal(scope(['suite', 'failed', file, '--root', root]).status, 0);
  assert.equal(scope(['suite', 'set', 'red', red, '--root', root]).status, 0);
  sh(S, ['commit', '-q', '--allow-empty', '-m', 'closer']);
  const closer = sh(S, ['rev-parse', 'HEAD']);
  assert.notEqual(closer, red);
  assert.equal(runPath().status, 0);
  const hashed = fs.readFileSync(path.join(root, 'trace.log'), 'utf8').split('\n').filter(Boolean).at(-1);
  assert.match(hashed, / run path pass /);
  const old = oldShape(hashed);
  const failed = (line) => line.replace(' run path pass ', ' run path fail ');
  const verdict = (raw) => {
    setTrace(raw);
    const r = scope(['red-evidence', '--root', root, '--branch', 'HEAD']);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  assert.equal(verdict([hashed]), `covered ${red} by ${closer}\nnone`, 'a passing line with the field closes the red record');
  assert.equal(verdict([old]), `covered ${red} by ${closer}\nnone`, 'a passing line without the field closes it');
  assert.equal(verdict([old, failed(hashed)]), `red ${red} files=${file}`, 'a failing line with the field stands beside a passing one without it');
  assert.equal(verdict([hashed, failed(old)]), `red ${red} files=${file}`, 'a failing line without the field stands beside a passing one with it');
});

test('The recorded hash is the working tree built from HEAD, whatever the real index holds: staged, unstaged, deleted, and untracked files alike', () => {
  fresh();
  fs.writeFileSync(path.join(S, 'staged.txt'), 'staged');
  sh(S, ['add', 'staged.txt']);
  fs.writeFileSync(path.join(S, FILE), 'unstaged edit');
  fs.writeFileSync(path.join(S, 'untracked.txt'), 'u');
  const idx = path.join(D, 'reference-index');
  const env = { ...process.env, GIT_INDEX_FILE: idx };
  const ref = (args) => spawnSync('git', args, { cwd: S, env, encoding: 'utf8' }).stdout.trim();
  fs.rmSync(idx, { force: true });
  ref(['read-tree', 'HEAD']);
  ref(['add', '-A']);
  const expected = ref(['write-tree']);
  runPath();
  assert.equal(last().at(-1), expected);
  fs.rmSync(path.join(S, 'untracked.txt'));
  sh(S, ['rm', '-q', '--cached', 'staged.txt']);
  fs.rmSync(path.join(S, 'staged.txt'));
  fs.writeFileSync(path.join(S, FILE), 'unstaged edit');
  fs.rmSync(idx, { force: true });
  ref(['read-tree', 'HEAD']);
  ref(['add', '-A']);
  runPath();
  assert.equal(last().at(-1), ref(['write-tree']), 'a deleted staged file leaves no trace in the hash');
});

test('The hash is taken from a copy of the real index: git runs `add -A` and no `read-tree` while a real index exists', () => {
  fresh();
  const events = path.join(D, 'trace2-events');
  const starts = () => (fs.existsSync(events) ? fs.readFileSync(events, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.event === 'start').map((e) => e.argv.join(' ')) : []);
  fs.rmSync(events, { force: true });
  assert.equal(runPath(COUNT, FILE, { env: { ...process.env, GIT_TRACE2_EVENT: events } }).status, 0);
  const seen = starts();
  assert.ok(seen.some((a) => / add -A$/.test(a)), 'control: git events reach the file through the verb');
  assert.deepEqual(seen.filter((a) => / read-tree /.test(a)), [], 'a seeded index needs no read-tree');
});

test('A file marked assume-unchanged or skip-worktree and edited after a pass changes the hash, so the next run executes', () => {
  for (const flag of ['--assume-unchanged', '--skip-worktree']) {
    fresh();
    sh(S, ['update-index', flag, FILE]);
    runPath();
    runPath();
    assert.equal(ran(), 1, `control: the pass is reused with ${flag}`);
    const before = last().at(-1);
    fs.writeFileSync(path.join(S, FILE), `edited under ${flag}`);
    runPath();
    assert.equal(ran(), 2, `an edit under ${flag} runs the command`);
    assert.notEqual(lines().at(-1).split(' ').at(-1), before, `the hash changed under ${flag}`);
  }
});

test('A run leaves the real index and its lock untouched, and two worktrees hashing at once interfere with neither', async () => {
  fresh();
  // Two test slots, so both verbs hash at once instead of one waiting for the other's slot.
  fs.appendFileSync(path.join(S, '.git', 'info', 'exclude'), '.superdev/\n');
  fs.mkdirSync(path.join(S, '.superdev'), { recursive: true });
  fs.writeFileSync(path.join(S, '.superdev', 'info.json'), JSON.stringify({ verification: { testSlots: 2 } }));
  fs.writeFileSync(path.join(S, 'dirty.txt'), 'a');
  const gitDir = path.join(S, '.git');
  const index = fs.readFileSync(path.join(gitDir, 'index'));
  runPath();
  assert.ok(index.equals(fs.readFileSync(path.join(gitDir, 'index'))), 'the real index is byte for byte the same');
  assert.ok(!fs.existsSync(path.join(gitDir, 'index.lock')));
  const root = path.dirname(path.dirname(S));
  const W = path.join(root, 'slicetrees', '04');
  sh(S, ['worktree', 'add', '-q', '--detach', W]);
  fs.writeFileSync(path.join(W, 'other.txt'), 'b');
  const indexOf = (cwd) => path.resolve(cwd, sh(cwd, ['rev-parse', '--git-path', 'index']));
  const before = [S, W].map((cwd) => fs.readFileSync(indexOf(cwd)));
  const { spawn } = require('node:child_process');
  const go = (cwd) => new Promise((resolve) => spawn(process.execPath, [scopePath, 'test', 'path', FILE, '--', 'true'], { cwd, stdio: 'ignore' }).on('exit', resolve));
  assert.deepEqual(await Promise.all([go(S), go(W)]), [0, 0]);
  [S, W].forEach((cwd, i) => {
    assert.ok(before[i].equals(fs.readFileSync(indexOf(cwd))), `the real index of ${path.basename(cwd)} is byte for byte the same`);
    assert.ok(!fs.existsSync(indexOf(cwd) + '.lock'));
  });
  const hashes = fs.readFileSync(path.join(root, 'trace.log'), 'utf8').split('\n').filter((l) => / run path pass .* true \. [0-9a-f]{40}$/.test(l)).map((l) => l.split(' ').at(-1));
  assert.equal(hashes.length, 2);
  assert.notEqual(hashes[0], hashes[1], 'each worktree recorded the hash of its own content');
});
