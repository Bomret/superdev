'use strict';

const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `test` verb, the tree hash a run record holds and the reuse of a pass at a tree it already
// passed (ADR 0315, INV-0235, INV-0009).

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { testVerbFixture, scopePath } = require('./scope-setup');
const { readTrace } = require('../plugin/lib/trace-log.js');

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
// The run root's `run` records as the verb wrote them.
const runs = (root) => readTrace(fs.readFileSync(path.join(root, 'trace.jsonl'), 'utf8')).filter((r) => r.kind === 'run');

test('A second identical file run at an unchanged dirty tree runs nothing, prints the matched run, writes one plain pass record, and exits 0', () => {
  fresh();
  fs.writeFileSync(path.join(S, 'dirty.txt'), 'a');
  assert.equal(runPath().status, 0);
  const first = lines();
  assert.equal(first.length, 1);
  assert.match(first[0], / run path pass [0-9a-f]{40} dirty \S+ \S+ \. [0-9a-f]{40}$/, 'the run record holds the tree hash');
  const r = runPath();
  assert.equal(r.status, 0);
  assert.equal(ran(), 1, 'the command ran once');
  assert.match(r.stdout, /^test: passed at [0-9a-f]{40} by \d{4}-\d\d-\d\dT[\d:.]+Z$/m);
  const all = lines();
  assert.equal(all.length, 2, 'one more record');
  assert.equal(all[1], all[0], 'the reused pass is a plain run record with the executed run\'s values');
  const [ran1, reused] = runs(path.dirname(path.dirname(S)));
  assert.deepEqual(Object.keys(reused), Object.keys(ran1).filter((k) => k !== 'tail'), 'the fields of an executed run, no more');
  assert.equal(reused.ms, 0, 'a reused pass records no duration');
  assert.notEqual(reused.id, ran1.id, 'a reused pass has an id of its own');
});

test('A reused full pass alone backs suite reusable, as the executed pass it matched does', () => {
  fresh();
  const root = path.dirname(path.dirname(S));
  const head = sh(S, ['rev-parse', 'HEAD']);
  assert.equal(verb(['full']).status, 0);
  assert.match(verb(['full']).stdout, /test: passed at /, 'the second full run is reused');
  const [, reused] = fs.readFileSync(path.join(root, 'trace.jsonl'), 'utf8').split('\n').filter((l) => l && JSON.parse(l).kind === 'run');
  setTrace([reused]);
  assert.equal(scope(['suite', 'set', 'green', head, '--root', root]).status, 0);
  assert.equal(scope(['suite', 'reusable', '--branch', 'HEAD', '--root', root]).stdout.trim(), 'reusable', 'the reused pass record backs reuse at the tip');
});

test('A dirty-tree pass committed unchanged is reused, and the reused record holds the new commit and clean', () => {
  fresh();
  fs.writeFileSync(path.join(S, 'dirty.txt'), 'a');
  runPath();
  sh(S, ['add', '-A']);
  sh(S, ['commit', '-q', '-m', 'take the dirty file']);
  const head = sh(S, ['rev-parse', 'HEAD']);
  assert.equal(runPath().status, 0);
  assert.equal(ran(), 1);
  assert.match(lines().at(-1), new RegExp(` run path pass ${head} clean `));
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
  for (const hash of ['unknown', '-']) {
    fresh();
    runPath();
    const root = path.dirname(path.dirname(S));
    const [pass] = runs(root);
    setTrace([pass, { ...pass, outcome: 'fail', hash }].map((r) => JSON.stringify(r)));
    assert.equal(runPath().status, 0);
    assert.equal(ran(), 2, `a failing run at hash ${hash} blocks reuse`);
  }
});

test('A run during which the tree changed, an unknown hash, a record without the hash, and a record without its outcome match nothing', () => {
  fresh();
  const root = path.dirname(path.dirname(S));
  const moved = `echo x >> ${counter}; echo y > ${S}/moved.txt`;
  assert.equal(runPath(moved).status, 0);
  assert.match(lines()[0], / \. -$/, 'a tree that changed during the run records -');
  assert.equal(runPath(moved).status, 0);
  assert.equal(ran(), 2, 'the changed-tree record matched nothing');
  // Unknown: HEAD names no commit, so git cannot read it into the index.
  fresh();
  sh(S, ['update-ref', '-d', 'HEAD']);
  runPath();
  assert.match(lines()[0], / \. unknown$/);
  runPath();
  assert.equal(ran(), 2, 'an unknown hash matches nothing');
  for (const key of ['hash', 'outcome']) {
    fresh();
    runPath();
    const [pass] = runs(root);
    delete pass[key];
    setTrace([JSON.stringify(pass)]);
    runPath();
    assert.equal(ran(), 2, `a record without its ${key} matches nothing`);
  }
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
});

test('A reuse names the latest matching pass, so a chain of reuses points at the previous reused record', () => {
  fresh();
  runPath();
  runPath();
  const third = runPath();
  assert.equal(ran(), 1);
  const all = runs(path.dirname(path.dirname(S)));
  assert.equal(all.length, 3);
  assert.match(third.stdout, new RegExp(`by ${all[1].ts.replace(/\./g, '\\.')}$`, 'm'), 'the third run names the record it matched');
});

const { spawnSync } = require('node:child_process');
const { spawnDecided } = require('./spawn-verdict');
const scope = (argv) => {
  const r = spawnDecided(process.execPath, [scopePath, ...argv], { cwd: S, encoding: 'utf8' }, 'scope.js ' + argv.join(' '));
  return r;
};
// The trace holds exactly the lines `raw`, with no digest beside it (a trace beside a missing digest is read, a digest beside a
// missing trace is an outside edit).
const setTrace = (raw) => {
  const root = path.dirname(path.dirname(S));
  fs.writeFileSync(path.join(root, 'trace.jsonl'), raw.join('\n') + '\n');
  fs.rmSync(path.join(root, 'digest.json'), { force: true });
  return root;
};

test('a reused pass prints the matched record\'s timestamp without control or invisible characters', () => {
  fresh();
  runPath();
  const [record] = runs(path.dirname(path.dirname(S)));
  setTrace([JSON.stringify({ ...record, ts: '2000-01-01\u001b[31m\u009b\u200bT' })]);
  assert.match(runPath().stdout, /^test: passed at [0-9a-f]{40} by 2000-01-01T$/m);
  assert.equal(ran(), 1, 'the pass was reused');
});

test('red-evidence over a non-empty range reads a passing file run record, and a failing one beside it stands', () => {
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
  const pass = runs(root).at(-1);
  assert.equal(pass.run, 'path');
  const verdict = (records) => {
    setTrace(records.map((r) => JSON.stringify(r)));
    const r = scope(['red-evidence', '--root', root, '--branch', 'HEAD']);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  assert.equal(verdict([pass]), `covered ${red} by ${closer}\nnone`, 'a passing record closes the red record');
  assert.equal(verdict([pass, { ...pass, outcome: 'fail' }]), `red ${red} files=${file}`, 'a failing record stands beside a passing one');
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
  const hashes = runs(root).filter((r) => r.run === 'path' && r.outcome === 'pass' && r.command === 'true' && /^[0-9a-f]{40}$/.test(r.hash)).map((r) => r.hash);
  assert.equal(hashes.length, 2);
  assert.notEqual(hashes[0], hashes[1], 'each worktree recorded the hash of its own content');
});
