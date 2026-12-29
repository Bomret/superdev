'use strict';

// Suite for `scope.js follow` (ADR 0354, INV-0009): a machine whose run is older than the remote follows it when it holds no
// work of its own, and stops otherwise.
// Real git repositories and a real bare remote throughout, copied from one template for each case. `f.a` is the machine
// whose record gets old and `f.b` the one that moves the run on. Slice 01 has landed, slice 02 is in progress with its
// branch pushed by A, and B has adopted the run and fetched its branches.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { scopePath } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');

const SCOPE = 'move-me';
const BRANCH = `feat/${SCOPE}`;
const S2 = `slice/${SCOPE}/02`;
const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const tip = (cwd, branch) => {
  const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};
const cli = (cwd, args, { input = '', env = process.env } = {}) =>
  spawnDecided(process.execPath, [scopePath, ...args], { cwd, encoding: 'utf8', input, env }, `scope.js ${args[0]}`);
function ok(cwd, args, opts) {
  const r = cli(cwd, args, opts);
  assert.strictEqual(r.status, 0, `${args.join(' ')}: ${r.stdout}${r.stderr}`);
  return r.stdout;
}
const rootOf = (repo) => path.join(repo, '.superdev', 'scopes', SCOPE);
const run = (repo, args, opts) => ok(repo, [...args, '--root', rootOf(repo)], opts);
function identify(repo) {
  for (const [key, value] of [['user.email', 'test@example.com'], ['user.name', 'test']]) git(['config', key, value], repo);
  fs.appendFileSync(path.join(repo, '.git', 'info', 'exclude'), '.superdev/\n.gitignore\n');
}
function commit(tree, file, message = `feat: ${file}`) {
  fs.writeFileSync(path.join(tree, file), `${file}\n`);
  git(['add', '.'], tree);
  git(['commit', '-q', '-m', message], tree);
  return git(['rev-parse', 'HEAD'], tree);
}
// Commits `file` on `branch` in the clone `repo`, cut from `from` where given, and leaves the clone on main.
function commitOn(repo, branch, file, from) {
  git(['checkout', '-q', ...(from ? ['-B', branch, from] : [branch])], repo);
  const sha = commit(repo, file);
  git(['checkout', '-q', 'main'], repo);
  return sha;
}
const handover = (repo) => run(repo, ['handover', '--remote', 'origin', '--base', 'main']);

const DOD = (first = '[ ] The first criterion — #2', second = '[ ] The second criterion — #3') => `## Definition of Done\n\n- ${first}\n- ${second}\n`;
// The anchor body holding `repo`'s published run state and `dod`.
const publish = (repo, dod = DOD()) => `The feature.\n\n${dod}\n${run(repo, ['publish'])}`;

const template = templateOnce((dir) => {
  const [a, b, origin] = ['a', 'b', 'origin'].map((n) => path.join(dir, n));
  fs.mkdirSync(a);
  git(['init', '-q', '--bare', '-b', 'main', origin], dir);
  git(['init', '-q', '-b', 'main'], a);
  identify(a);
  git(['remote', 'add', 'origin', origin], a);
  commit(a, 'README.md');
  git(['push', '-q', 'origin', 'main'], a);
  const base = commitOn(a, BRANCH, 'design.md', 'main');
  const landed = commitOn(a, BRANCH, '01.md');
  fs.mkdirSync(rootOf(a), { recursive: true });
  fs.writeFileSync(path.join(rootOf(a), 'dod.md'), DOD());
  const slices = ['01', '02'].map((id) => ({ id, issue: `#${Number(id) + 1}`, title: 't', type: 'behavior' }));
  ok(a, ['init', BRANCH, 'implementing'], { input: JSON.stringify({ anchor: '#1 — move', slices }) });
  run(a, ['slice', '01', 'merged', '--range', `${base}..${landed}`]);
  run(a, ['slice', '02', 'in-progress']);
  commitOn(a, S2, '02-first.md', BRANCH);
  handover(a);
  git(['clone', '-q', origin, b], dir);
  identify(b);
  fs.mkdirSync(rootOf(b), { recursive: true });
  fs.writeFileSync(path.join(rootOf(b), 'dod.md'), DOD());
  run(b, ['adopt'], { input: publish(a) });
  run(b, ['fetch-run', '--remote', 'origin']);
}, 'scope-follow-template-');

function fixture() {
  const copy = copyFixture(template(), 'scope-follow-');
  made.push(copy);
  const f = { copy, a: path.join(copy, 'a'), b: path.join(copy, 'b'), origin: path.join(copy, 'origin') };
  for (const repo of [f.a, f.b]) git(['remote', 'set-url', 'origin', f.origin], repo);
  f.root = rootOf(f.a);
  f.scopetree = path.join(f.root, 'scopetree');
  f.slicetree = path.join(f.root, 'slicetrees', '02');
  git(['worktree', 'add', '-q', f.scopetree, BRANCH], f.a);
  git(['worktree', 'add', '-q', f.slicetree, S2], f.a);
  return f;
}
function follow(f, body, args = [], { env, remote = 'origin' } = {}) {
  const r = cli(f.a, ['follow', '--root', f.root, '--remote', remote, ...args], { input: body, env });
  return { status: r.status, out: r.stdout, err: r.stderr, lines: r.stdout.split('\n').filter(Boolean) };
}
const ledger = (f) => fs.readFileSync(path.join(f.root, 'ledger.md'), 'utf8');
// Everything a call that changes nothing leaves alone: the branches, the run root's own files, and the worktrees' files.
const state = (f) => ({
  branches: git(['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads'], f.a),
  files: Object.fromEntries(fs.readdirSync(f.root).filter((n) => fs.statSync(path.join(f.root, n)).isFile() && n !== 'digest.json')
    .map((n) => [n, fs.readFileSync(path.join(f.root, n), 'utf8')])),
  trees: [f.scopetree, f.slicetree].map((t) => git(['status', '--porcelain'], t) + fs.readdirSync(t).join()),
});
// B lands slice 02 on the scope branch, hands the run over, and publishes it at `stage`.
function land(f, { stage, dod } = {}) {
  const base = tip(f.b, BRANCH);
  git(['checkout', '-q', S2], f.b);
  commit(f.b, '02-rest.md');
  git(['checkout', '-q', BRANCH], f.b);
  git(['merge', '-q', '--no-ff', '-m', `feat: merge\n\nMerged slice: ${S2}`, S2], f.b);
  git(['checkout', '-q', 'main'], f.b);
  run(f.b, ['slice', '02', 'merged', '--range', `${base}..${tip(f.b, BRANCH)}`]);
  for (const s of stage || []) run(f.b, ['stage', 'set', s]);
  handover(f.b);
  return publish(f.b, dod);
}

test('A run whose branches and stage equal the published ones is current, and nothing changes.', () => {
  const f = fixture();
  const before = state(f);
  const r = follow(f, publish(f.b));
  assert.deepStrictEqual([r.status, r.lines], [0, ['current']], r.err);
  assert.deepStrictEqual(state(f), before);
});

for (const [name, change, line] of [
  ['a commit the remote lacks on the scope branch', (f) => commit(f.scopetree, 'own.md'), (f, sha) => `local ${BRANCH} ${sha}`],
  ['a commit the remote lacks on a slice branch', (f) => commit(f.slicetree, 'own.md'), (f, sha) => `local ${S2} ${sha}`],
  ['a commit on a branch no published row names', (f) => commitOn(f.a, `slice/${SCOPE}/09`, 'own.md', 'main'), (f, sha) => `local slice/${SCOPE}/09 ${sha}`],
  ['an uncommitted change in the scopetree', (f) => fs.writeFileSync(path.join(f.scopetree, 'design.md'), 'mine\n'), () => 'local scopetree modified design.md'],
  ['an untracked file in a slicetree', (f) => fs.writeFileSync(path.join(f.slicetree, 'new.md'), 'mine\n'), () => 'local slicetrees/02 untracked new.md'],
  ['an unfinished merge', (f) => git(['merge', '-q', '--no-commit', '--no-ff', S2], f.scopetree), () => 'local scopetree an unfinished merge'],
]) {
  test(`Work of its own, ${name}, stops the run, names both sides, and changes nothing.`, () => {
    const f = fixture();
    const made = change(f);
    const body = land(f, { stage: ['merged'] });
    const before = state(f);
    for (const args of [[], ['--apply']]) {
      const r = follow(f, body, args);
      assert.deepStrictEqual([r.status, r.lines[0]], [3, 'diverged merged'], r.out + r.err);
      assert.ok(r.lines.includes(`  ${line(f, made)}`), r.out);
      assert.ok(r.lines.includes(`  remote ${BRANCH} ${tip(f.b, BRANCH)}`), r.out);
      assert.deepStrictEqual(state(f), before);
    }
  });
}

test('Work of its own is no stop while the other machine has nothing newer.', () => {
  const f = fixture();
  const body = publish(f.b);
  commit(f.scopetree, 'own.md');
  fs.writeFileSync(path.join(f.slicetree, 'new.md'), 'mine\n');
  const r = follow(f, body);
  assert.deepStrictEqual([r.status, r.lines], [0, ['current']], r.err);
});

test('A local stage later than the published one is not behind: current on equal branches, diverged where the remote also holds more.', () => {
  const f = fixture();
  const old = publish(f.b);
  run(f.a, ['stage', 'set', 'merged']);
  const equal = follow(f, old);
  assert.deepStrictEqual([equal.status, equal.lines], [0, ['current']], equal.err);
  const more = follow(f, land(f));
  assert.deepStrictEqual([more.status, more.lines], [3, ['diverged implementing', '  stage merged here, implementing published', `  remote ${BRANCH} ${tip(f.b, BRANCH)}`]], more.err);
});

test('A run the other machine moved on is behind, with the stage and the branches that hold more, and nothing changes.', () => {
  const f = fixture();
  const body = land(f, { stage: ['merged'] });
  const before = state(f);
  const r = follow(f, body);
  assert.deepStrictEqual([r.status, r.lines], [3, ['behind merged', '  stage implementing here, merged published', `  remote ${BRANCH} ${tip(f.b, BRANCH)}`]], r.err);
  assert.deepStrictEqual(state(f), before);
});
