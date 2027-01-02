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
const { scopePath, writeOperatorConfig } = require('./scope-setup');
const { copyFixture, templateOnce, SILENT_REMOTE } = require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');
const { fakeGit } = require('./fake-git');
const { runRecord } = require('./trace-record');
const { appendTrace } = require(scopePath);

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
function follow(f, body, args = [], { env, remote = 'origin', anchor = '#1' } = {}) {
  const r = cli(f.a, ['follow', '--root', f.root, '--remote', remote, '--anchor', anchor, ...args], { input: body, env });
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

// B amends slice 02's commit and puts it on the remote in place of the one A pushed.
function rewrite(f) {
  git(['checkout', '-q', S2], f.b);
  git(['commit', '-q', '--amend', '-m', 'feat: reworded'], f.b);
  git(['checkout', '-q', 'main'], f.b);
  handover(f.b);
  return publish(f.b);
}

test('A scope branch rewritten here is no news of another machine while the remote holds the tip this machine pushed, unless a fetch is pending.', () => {
  const f = fixture();
  const body = publish(f.b);
  git(['commit', '-q', '--amend', '-m', 'feat: reworded here'], f.scopetree);
  const r = follow(f, body);
  assert.deepStrictEqual([r.status, r.lines], [0, ['current']], r.out + r.err);
  fs.writeFileSync(path.join(f.root, 'fetch-pending'), '');
  assert.strictEqual(follow(f, body).lines[0], 'diverged implementing');
});

test('A branch prints the bidirectional characters of its slice id as escapes.', () => {
  const f = fixture();
  const odd = `slice/${SCOPE}/0\u202e3`;
  const file = path.join(rootOf(f.b), 'ledger.md');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/^\| 02 \|.*$/m, (row) => `${row}\n${row.replace('| 02 |', '| 0\u202e3 |')}`));
  const sha = commitOn(f.b, odd, '03.md', BRANCH);
  git(['push', '-q', 'origin', odd], f.b);
  assert.deepStrictEqual(follow(f, publish(f.b)).lines, ['behind implementing', `  remote slice/${SCOPE}/0\\u{202e}3 ${sha}`]);
});

test('A slice branch rewritten elsewhere is behind when this machine\'s push of its tip was confirmed.', () => {
  const f = fixture();
  const r = follow(f, rewrite(f));
  assert.deepStrictEqual([r.status, r.lines], [3, ['behind implementing', `  remote ${S2} ${tip(f.b, S2)}`]], r.err);
});

test('A slice branch rewritten elsewhere is work of its own when this machine only tried to push its tip.', () => {
  const f = fixture();
  const file = path.join(f.root, 'pushed-tips.json');
  // What a push that was cut off leaves: the tip among the known ones, and no confirmation.
  fs.writeFileSync(file, JSON.stringify({ [S2]: JSON.parse(fs.readFileSync(file, 'utf8'))[S2] }));
  const r = follow(f, rewrite(f));
  assert.deepStrictEqual([r.status, r.lines[0], r.lines[1]], [3, 'diverged implementing', `  local ${S2} ${tip(f.a, S2)}`], r.err);
});

test('A stage finished elsewhere without a commit is behind.', () => {
  const f = fixture();
  run(f.b, ['stage', 'set', 'merged']);
  run(f.b, ['stage', 'set', 'reviewed']);
  const r = follow(f, publish(f.b));
  assert.deepStrictEqual([r.status, r.lines], [3, ['behind reviewed', '  stage implementing here, reviewed published']], r.err);
});

test('A run shipped or closed elsewhere is over, also where the host deleted its branch.', () => {
  const f = fixture();
  land(f, { stage: ['merged', 'shipped'] });
  git(['push', '-q', 'origin', '--delete', BRANCH], f.b);
  const shipped = follow(f, publish(f.b));
  assert.deepStrictEqual([shipped.status, shipped.lines], [3, ['over shipped', '  stage implementing here, shipped published']], shipped.err);
  fs.writeFileSync(path.join(rootOf(f.b), 'ledger.md'), fs.readFileSync(path.join(rootOf(f.b), 'ledger.md'), 'utf8').replace('shipped', 'closed'));
  const before = state(f);
  for (const args of [[], ['--apply']]) {
    const closed = follow(f, publish(f.b), args);
    assert.deepStrictEqual([closed.status, closed.lines], [3, ['over closed', '  stage implementing here, closed published']], closed.err);
  }
  assert.deepStrictEqual(state(f), before);
});

test('A leftover branch of a landed slice that was never pushed by itself is no work of its own once the run shipped and its remote branches are gone.', () => {
  const f = fixture();
  git(['branch', `slice/${SCOPE}/01`, BRANCH], f.a);
  land(f, { stage: ['merged', 'shipped'] });
  git(['push', '-q', 'origin', '--delete', BRANCH, S2], f.b);
  const r = follow(f, publish(f.b));
  assert.deepStrictEqual([r.status, r.lines], [3, ['over shipped', '  stage implementing here, shipped published']], r.err);
});

test('A run shipped elsewhere is diverged while this machine holds a commit it never pushed.', () => {
  const f = fixture();
  const sha = commit(f.scopetree, 'own.md');
  land(f, { stage: ['merged', 'shipped'] });
  const r = follow(f, publish(f.b));
  assert.deepStrictEqual([r.status, r.lines[0]], [3, 'diverged shipped'], r.err);
  assert.ok(r.lines.includes(`  local ${BRANCH} ${sha}`), r.out);
});

test('A local run at shipped is current, whatever earlier state is published.', () => {
  const f = fixture();
  const body = land(f, { stage: ['merged'] });
  run(f.a, ['stage', 'set', 'shipped']);
  const r = follow(f, body);
  assert.deepStrictEqual([r.status, r.lines], [0, ['current']], r.err);
});

test('A local run at shipped loses the pending fetch an earlier cut switch left.', () => {
  const f = fixture();
  const body = publish(f.b);
  run(f.a, ['stage', 'set', 'merged']);
  run(f.a, ['stage', 'set', 'shipped']);
  fs.writeFileSync(path.join(f.root, 'fetch-pending'), '');
  assert.deepStrictEqual(follow(f, body).lines, ['current']);
  assert.strictEqual(fs.existsSync(path.join(f.root, 'fetch-pending')), false);
});

test('An anchor with no published state prints nothing, and one shown only inside a fence is none.', () => {
  const f = fixture();
  for (const body of ['', `${DOD()}\n`, `\`\`\`\n${publish(f.b)}\n\`\`\`\n`]) {
    const r = follow(f, body, ['--apply'], { remote: 'nowhere' });
    assert.deepStrictEqual([r.status, r.out, r.err], [0, '', '']);
  }
});

test('A remote that does not answer and a published state that cannot be read are unknown, change nothing, and let the run go on.', () => {
  const f = fixture();
  const body = land(f, { stage: ['merged'] });
  const before = state(f);
  git(['remote', 'set-url', 'origin', path.join(f.copy, 'gone')], f.a);
  const away = follow(f, body, ['--apply']);
  assert.deepStrictEqual([away.status, away.lines], [0, ['unknown unreachable']], away.err);
  git(['remote', 'set-url', 'origin', f.origin], f.a);
  for (const bad of [body.replace(BRANCH, `feat/${SCOPE};x`), body.replace('| 02 |', '| ../02 |'), body.replace('**Stage:** merged', '**Stage:** done'), body.replace(BRANCH, 'feat/other')]) {
    const r = follow(f, bad, ['--apply']);
    assert.deepStrictEqual([r.status, r.lines.length], [0, 1], r.out + r.err);
    assert.match(r.lines[0], /^unknown the published state cannot be read: /);
  }
  assert.deepStrictEqual(state(f), before);
});

test('A remote that never answers is unknown once the configured bound ends the call, and no branch changes.', () => {
  const f = fixture();
  const body = land(f, { stage: ['merged'] });
  writeOperatorConfig(f.a, { 'code-host': { pushTimeoutMs: 500 } });
  git(['config', 'remote.origin.uploadpack', SILENT_REMOTE], f.a);
  const before = state(f);
  const r = follow(f, body, ['--apply']);
  assert.deepStrictEqual([r.status, r.lines.length], [0, 1], r.out + r.err);
  assert.match(r.lines[0], /^unknown timed-out .*bound of 500 ms/);
  assert.deepStrictEqual(state(f), before);
});

for (const [verb, match] of [['listing', '^ls-remote'], ['fetch', '^fetch'], ['comparison', '^rev-list'], ['reading of the changes', '^status'], ['listing of the slice branches', '^for-each-ref .*refs/heads/slice/']]) {
  test(`A ${verb} that a signal ends is unknown and never behind.`, () => {
    const f = fixture();
    const body = land(f, { stage: ['merged'] });
    const before = state(f);
    const r = follow(f, body, ['--apply'], { env: fakeGit({ match }).env });
    if (verb === 'reading of the changes') assert.deepStrictEqual([r.status, r.lines[0]], [3, 'diverged merged'], r.out + r.err);
    else {
      assert.strictEqual(r.status, 0, r.out + r.err);
      assert.match(r.out, /^unknown /);
    }
    assert.deepStrictEqual(state(f), before);
  });
}

const kept = (f) => fs.readdirSync(f.root).filter((n) => /^ledger-/.test(n));

test('Following brings the branches and worktrees to the other machine\'s, takes its slices and stage, keeps the old ledger, and is current afterwards.', () => {
  const f = fixture();
  const old = ledger(f);
  const body = land(f, { stage: ['merged'] });
  const r = follow(f, body, ['--apply']);
  assert.deepStrictEqual([r.status, r.lines[0]], [0, 'followed merged'], r.out + r.err);
  assert.strictEqual(tip(f.a, BRANCH), tip(f.b, BRANCH));
  assert.ok(fs.existsSync(path.join(f.scopetree, '02-rest.md')));
  assert.strictEqual(git(['status', '--porcelain'], f.scopetree), '');
  assert.strictEqual(ledger(f), fs.readFileSync(path.join(rootOf(f.b), 'ledger.md'), 'utf8'));
  assert.match(run(f.a, ['get', 'slices']), /02.*merged/);
  assert.deepStrictEqual(kept(f).map((n) => fs.readFileSync(path.join(f.root, n), 'utf8')), [old]);
  assert.ok(r.lines.includes(`  kept ${path.join(f.root, kept(f)[0])}`), r.out);
  assert.deepStrictEqual(follow(f, body).lines, ['current']);
});

test('Following takes the published tier, and a published tier no writer wrote is unknown and changes nothing.', () => {
  const f = fixture();
  run(f.a, ['tier', 'set', 'lite', '--reason', 'small slices']);
  run(f.b, ['tier', 'set', 'full', '--reason', 'one slice rewrites the login']);
  const body = land(f, { stage: ['merged'] });
  for (const bad of ['**Tier:** medium — r', '**Tier:** full']) {
    const r = follow(f, body.replace(/^\*\*Tier:\*\*.*$/m, bad), ['--apply']);
    assert.match(r.lines[0], /^unknown the published state cannot be read: .*tier record/);
    assert.strictEqual(run(f.a, ['get', 'tier']), 'lite — small slices\n');
  }
  assert.strictEqual(follow(f, body, ['--apply']).lines[0], 'followed merged');
  assert.strictEqual(run(f.a, ['get', 'tier']), 'full — one slice rewrites the login\n');
});

test('Following takes the published list of slices built at lite, and a list with an id outside the slice table is unknown and changes nothing.', () => {
  const f = fixture();
  run(f.b, ['tier', 'set', 'full', '--reason', 'one slice rewrites the login']);
  const body = land(f, { stage: ['merged'] });
  const r = follow(f, body.replace('**Built at lite:** 01, 02', '**Built at lite:** 01, 99'), ['--apply']);
  assert.match(r.lines[0], /^unknown the published state cannot be read: .*Built at lite/);
  assert.strictEqual(run(f.a, ['get', 'built-at-lite']), 'absent\n');
  assert.strictEqual(follow(f, body, ['--apply']).lines[0], 'followed merged');
  assert.strictEqual(run(f.a, ['get', 'built-at-lite']), '01, 02\n');
});

const SMALL = ['tier', 'set', 'lite', '--reason', 'small slices'];
const LARGE = ['tier', 'set', 'full', '--reason', 'one slice rewrites the login'];

for (const [name, here, there, line] of [
  ['full over a local lite', SMALL, LARGE, 'tier lite here, full published'],
  ['full over no local record', null, LARGE, 'tier none here, full published'],
  ['lite over no local record', null, SMALL, 'tier none here, lite published'],
]) {
  test(`A published ${name} is behind and names the tier, and following takes the record and the list of slices built at lite.`, () => {
    const f = fixture();
    if (here) run(f.a, here);
    run(f.b, there);
    const body = publish(f.b);
    const r = follow(f, body);
    assert.deepStrictEqual([r.status, r.lines], [3, ['behind implementing', `  ${line}`]], r.err);
    assert.strictEqual(follow(f, body, ['--apply']).lines[0], 'followed implementing');
    for (const field of ['tier', 'built-at-lite']) assert.strictEqual(run(f.a, ['get', field]), run(f.b, ['get', field]));
    assert.strictEqual(run(f.a, ['get', 'built-at-lite']), '01, 02\n');
    assert.deepStrictEqual(follow(f, body).lines, ['current']);
  });
}

test('A published lite is no news over a local full, and following other news keeps that full with its reason and the slices of both lists.', () => {
  const f = fixture();
  run(f.a, LARGE);
  run(f.b, SMALL);
  const before = state(f);
  for (const args of [[], ['--apply']]) assert.deepStrictEqual(follow(f, publish(f.b), args).lines, ['current']);
  assert.deepStrictEqual(state(f), before);
  // Each list names a slice the other lacks, and the local one a slice the published table lacks.
  const file = path.join(f.root, 'ledger.md');
  fs.writeFileSync(file, ledger(f).replace('**Built at lite:** 01, 02', '**Built at lite:** 01, 09'));
  const body = land(f, { stage: ['merged'] }).replace('**Built at lite:** 01, 02', '**Built at lite:** 02');
  assert.strictEqual(follow(f, body, ['--apply']).lines[0], 'followed merged');
  assert.strictEqual(run(f.a, ['get', 'tier']), 'full — one slice rewrites the login\n');
  assert.strictEqual(run(f.a, ['get', 'built-at-lite']), '02, 01\n');
  // The local full also stands over a published state with no tier record, and a damaged one that reads full stays as it is.
  for (const [there, damage, want] of [
    [null, false, 'full — one slice rewrites the login\n'],
    [SMALL, true, 'unknown — unreadable tier record: full\n'],
  ]) {
    const g = fixture();
    run(g.a, LARGE);
    if (there) run(g.b, there);
    const local = path.join(g.root, 'ledger.md');
    if (damage) fs.writeFileSync(local, ledger(g).replace(/^\*\*Tier:\*\*.*$/m, '**Tier:** full'));
    assert.strictEqual(follow(g, land(g, { stage: ['merged'] }), ['--apply']).lines[0], 'followed merged');
    assert.strictEqual(run(g.a, ['get', 'tier']), want);
  }
});

test('Following overwrites no ledger kept earlier.', () => {
  const f = fixture();
  const old = ledger(f);
  const body = land(f);
  // One earlier copy under every name the call can pick within the next two minutes.
  const taken = Array.from({ length: 120 }, (_, s) => `ledger-implementing-${new Date(Date.now() + s * 1000).toISOString().slice(0, 19).replace(/:/g, '')}.md`);
  for (const n of taken) fs.writeFileSync(path.join(f.root, n), 'earlier\n');
  assert.strictEqual(follow(f, body, ['--apply']).status, 0);
  for (const n of taken) assert.strictEqual(fs.readFileSync(path.join(f.root, n), 'utf8'), 'earlier\n');
  const fresh = kept(f).filter((n) => !taken.includes(n));
  assert.deepStrictEqual(fresh.map((n) => fs.readFileSync(path.join(f.root, n), 'utf8')), [old]);
});

test('Following takes the published verdict of each criterion over the local one, and keeps a local one the anchor has none for.', () => {
  const f = fixture();
  fs.writeFileSync(path.join(f.root, 'dod.md'), DOD('[x] The first criterion — #2 — met: seen here', '[ ] The second criterion — #3 — not met: open here'));
  const body = land(f, { dod: DOD('[ ] The first criterion — #2 — not met: broken there') });
  assert.strictEqual(follow(f, body, ['--apply']).status, 0);
  assert.strictEqual(fs.readFileSync(path.join(f.root, 'dod.md'), 'utf8'),
    DOD('[ ] The first criterion — #2 — not met: broken there', '[ ] The second criterion — #3 — not met: open here'));
});

test('Following replaces a slice branch rewritten elsewhere together with its worktree, and this machine may push it again.', () => {
  const f = fixture();
  const old = tip(f.a, S2);
  const r = follow(f, rewrite(f), ['--apply']);
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.ok(r.lines.includes(`replaced ${S2} ${tip(f.b, S2)}`) && r.lines.includes(`  was ${old}`), r.out);
  assert.strictEqual(git(['rev-parse', 'HEAD'], f.slicetree), tip(f.b, S2));
  assert.strictEqual(git(['status', '--porcelain'], f.slicetree), '');
  git(['commit', '-q', '--amend', '-m', 'feat: again'], f.slicetree);
  assert.match(cli(f.a, ['handover', '--root', f.root, '--remote', 'origin', '--base', 'main']).stdout, new RegExp(`^overwritten ${S2}$`, 'm'));
});

test('Following replaces a rewritten slice branch that no worktree has checked out.', () => {
  const f = fixture();
  git(['worktree', 'remove', f.slicetree], f.a);
  const r = follow(f, rewrite(f), ['--apply']);
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.strictEqual(tip(f.a, S2), tip(f.b, S2));
});

test('No merge consent, covered tip, waiver, or test pass counts after following, whichever side holds it.', () => {
  const f = fixture();
  const sha = tip(f.a, BRANCH);
  for (const repo of [f.a, f.b]) {
    for (const s of ['merged', 'reviewed', 'documented']) run(repo, ['stage', 'set', s]);
    appendTrace(rootOf(repo), runRecord(['full', 'pass', sha, 'clean']));
    run(repo, ['suite', 'set', 'green', sha]);
    run(repo, ['suite', 'waive', 'ship', sha, '--ending', 'red']);
    run(repo, ['covered', 'set', '--branch', BRANCH]);
  }
  run(f.a, ['step', 'set', 'submit']);
  run(f.a, ['stage', 'set', 'submitted']);
  run(f.b, ['stage', 'set', 'submitted']);
  fs.writeFileSync(path.join(f.root, 'docs-current'), 'README.md\n');
  for (const source of ['quoted', 'yes']) appendTrace(f.root, { kind: 'consent', op: 'record', source });
  const consent = (args = []) => run(f.a, ['consent', ...args]).trim();
  const reusable = () => cli(f.a, ['suite', 'reusable', '--branch', BRANCH, '--root', f.root]).status;
  const covered = () => run(f.a, ['covered', 'check', '--branch', BRANCH, '--base', 'main']).split('\n')[0];
  assert.deepStrictEqual([consent(), consent(['--conducted']), reusable(), covered()], ['yes', 'yes', 0, `covered ${sha}`], 'each counts before the switch');
  // B reopened a slice's work: the scope branch moves on, and the published record names the old evidence.
  commitOn(f.b, BRANCH, 'more.md');
  handover(f.b);
  const body = publish(f.b);
  for (const name of ['Covered', 'Waived', 'Suite']) assert.ok(body.includes(`**${name}:**`), `the published state claims ${name}`);
  assert.strictEqual(follow(f, body, ['--apply']).status, 0);
  assert.deepStrictEqual([consent(), consent(['--conducted']), covered()], ['none', 'none', 'uncovered no-record']);
  assert.strictEqual(run(f.a, ['get', 'waived']).trim(), '');
  assert.strictEqual(reusable(), 1);
  assert.strictEqual(fs.existsSync(path.join(f.root, 'docs-current')), false, 'no list of an earlier documentation pass stays');
  // The commit the old evidence names backs nothing either.
  git(['branch', 'old', sha], f.a);
  assert.strictEqual(cli(f.a, ['suite', 'reusable', '--branch', 'old', '--root', f.root]).status, 1);
});

test('A run with no trace of its own still ends an approval typed before the switch.', () => {
  const f = fixture();
  fs.rmSync(path.join(f.root, 'trace.jsonl'), { force: true });
  assert.strictEqual(follow(f, land(f), ['--apply']).status, 0);
  assert.match(run(f.a, ['trace', '--kind', 'consent']), /"op":"withdraw"/);
});

test('A run shipped elsewhere goes on from the shipped state, with its branches and worktrees left alone and no fetch left pending.', () => {
  const f = fixture();
  // What an earlier switch that was cut off left.
  fs.writeFileSync(path.join(f.root, 'fetch-pending'), '');
  const old = ledger(f);
  land(f, { stage: ['merged', 'shipped'] });
  git(['push', '-q', 'origin', '--delete', BRANCH], f.b);
  const { branches, trees } = state(f);
  const r = follow(f, publish(f.b), ['--apply']);
  assert.deepStrictEqual([r.status, r.lines], [0, ['followed shipped', `  kept ${path.join(f.root, kept(f)[0])}`]], r.err);
  assert.strictEqual(run(f.a, ['get', 'stage']).trim(), 'shipped');
  assert.strictEqual(fs.readFileSync(path.join(f.root, kept(f)[0]), 'utf8'), old);
  assert.deepStrictEqual([state(f).branches, state(f).trees], [branches, trees]);
  assert.strictEqual(fs.existsSync(path.join(f.root, 'fetch-pending')), false);
});

const OTHER = '11111111-2222-4333-8444-555555555555';
const OWN = '99999999-2222-4333-8444-555555555555';
test('A run whose lock another live session holds is not switched, and a stale lock, an own one, and a confirmed takeover are no stop.', () => {
  const f = fixture();
  const body = land(f, { stage: ['merged'] });
  const lock = path.join(f.root, 'run.lock');
  const hold = (text, age = 0) => {
    fs.writeFileSync(lock, text);
    const at = new Date(Date.now() - age);
    fs.utimesSync(lock, at, at);
  };
  hold(`conducted ${OTHER}\n`);
  const before = state(f);
  for (const args of [[], ['--session', OWN]]) {
    const r = follow(f, body, ['--apply', ...args]);
    assert.deepStrictEqual([r.status, r.lines[0]], [3, `held 0m conducted ${OTHER}`], r.out + r.err);
    assert.deepStrictEqual(state(f), before);
  }
  for (const [text, age, args] of [[`conducted ${OTHER}\n`, 2 * 3600 * 1000, []], [`conducted ${OWN}\n`, 0, ['--session', OWN]], [`conducted ${OTHER}\n`, 0, ['--takeover']]]) {
    fs.writeFileSync(path.join(f.root, 'ledger.md'), before.files['ledger.md']);
    hold(text, age);
    const r = follow(f, body, ['--apply', ...args]);
    assert.deepStrictEqual([r.status, r.lines[0]], [0, 'followed merged'], r.out + r.err);
  }
});

// The next start after a switch that was cut off: the run is behind still, and applying it ends at the other machine's state.
function finishes(f, body) {
  const again = follow(f, body);
  assert.deepStrictEqual([again.status, again.lines[0].split(' ')[0]], [3, 'behind'], again.out + again.err);
  const done = follow(f, body, ['--apply']);
  assert.strictEqual(done.status, 0, done.out + done.err);
  for (const name of [BRANCH, S2]) assert.strictEqual(tip(f.a, name), tip(f.origin, name) || tip(f.a, name), name);
  for (const tree of [f.scopetree, f.slicetree]) assert.strictEqual(git(['status', '--porcelain'], tree), '', tree);
  assert.strictEqual(ledger(f), fs.readFileSync(path.join(rootOf(f.b), 'ledger.md'), 'utf8'));
  assert.strictEqual(fs.existsSync(path.join(f.root, 'fetch-pending')), false);
}

test('A switch cut off before the new ledger leaves the old run, and the next start finishes it.', () => {
  const f = fixture();
  const old = ledger(f);
  const body = land(f, { stage: ['merged'] });
  // A directory in place of the digest sidecar ends the call right before the ledger write.
  const side = path.join(f.root, 'digest.json');
  fs.rmSync(side);
  fs.mkdirSync(side);
  const cut = follow(f, body, ['--apply']);
  assert.deepStrictEqual([cut.status, ledger(f), kept(f).length], [1, old, 1], cut.out + cut.err);
  fs.rmdirSync(side);
  finishes(f, body);
  assert.ok(kept(f).every((n) => fs.readFileSync(path.join(f.root, n), 'utf8') === old));
});

test('Two blocked retries of a switch leave one kept copy of the ledger.', () => {
  const f = fixture();
  const old = ledger(f);
  const body = land(f, { stage: ['merged'] });
  // A directory in place of the digest sidecar ends each call right before the ledger write.
  const side = path.join(f.root, 'digest.json');
  fs.rmSync(side);
  fs.mkdirSync(side);
  for (let n = 0; n < 2; n++) assert.strictEqual(follow(f, body, ['--apply']).status, 1);
  assert.deepStrictEqual([ledger(f), kept(f).length], [old, 1]);
  assert.strictEqual(fs.readFileSync(path.join(f.root, kept(f)[0]), 'utf8'), old);
});

for (const [name, match] of [['the move of the scopetree', 'merge --ff-only'], ['the last listing of the remote', null]]) {
  test(`A switch cut off at ${name} is finished by the next start.`, () => {
    const f = fixture();
    const body = land(f, { stage: ['merged'] });
    const fake = match ? fakeGit({ match }) : fakeGit({ match: '^ls-remote', nth: 2 });
    const cut = follow(f, body, ['--apply'], { env: fake.env });
    assert.deepStrictEqual([cut.status, cut.lines[0]], [3, 'followed merged'], cut.out + cut.err);
    finishes(f, body);
  });
}

for (const [name, match, remove] of [['its worktree', '^checkout ', false], ['no worktree', '^update-ref ', true]]) {
  test(`A switch cut off at a rewritten slice branch with ${name} is finished by the next start.`, () => {
    const f = fixture();
    if (remove) git(['worktree', 'remove', f.slicetree], f.a);
    const body = rewrite(f);
    const cut = follow(f, body, ['--apply'], { env: fakeGit({ match }).env });
    assert.strictEqual(cut.status, 3, cut.out + cut.err);
    assert.match(cut.out, new RegExp(`^blocked ${S2} `, 'm'));
    if (remove) git(['worktree', 'add', '-q', f.slicetree, S2], f.a);
    finishes(f, body);
  });
}

test('A worktree whose move was cut off among its files is finished by the next start, and one that also holds a change of its own is not.', () => {
  const f = fixture();
  commitOn(f.b, BRANCH, 'long.md');
  git(['checkout', '-q', BRANCH], f.b);
  fs.rmSync(path.join(f.b, '01.md'));
  fs.writeFileSync(path.join(f.b, 'design.md'), 'the design, reworked\n');
  git(['commit', '-q', '-am', 'feat: rework'], f.b);
  git(['checkout', '-q', 'main'], f.b);
  const body = land(f, { stage: ['merged'] });
  follow(f, body, ['--apply'], { env: fakeGit({ match: 'merge --ff-only' }).env });
  // One file whole, one cut short, one removed, and one not written again yet.
  fs.writeFileSync(path.join(f.scopetree, '02-rest.md'), '02-rest.md\n');
  fs.writeFileSync(path.join(f.scopetree, 'long.md'), 'lon');
  fs.rmSync(path.join(f.scopetree, '01.md'));
  fs.rmSync(path.join(f.scopetree, 'design.md'));
  fs.writeFileSync(path.join(f.scopetree, 'README.md'), 'mine\n');
  const own = follow(f, body, ['--apply']);
  assert.deepStrictEqual([own.status, own.lines[0]], [3, 'diverged merged'], own.out + own.err);
  assert.strictEqual(fs.readFileSync(path.join(f.scopetree, 'README.md'), 'utf8'), 'mine\n');
  git(['checkout', '--', 'README.md'], f.scopetree);
  finishes(f, body);
});

// B adds `files` to the scope branch and lands slice 02. A's move to that state is cut off with the first of `files`, where
// there is one, half written. Returns the anchor body.
function halfMovedTo(f, ...files) {
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(f.b, file)), { recursive: true });
    commitOn(f.b, BRANCH, file);
  }
  const body = land(f, { stage: ['merged'] });
  follow(f, body, ['--apply'], { env: fakeGit({ match: 'merge --ff-only' }).env });
  if (files.length) fs.writeFileSync(path.join(f.scopetree, files[0]), files[0].slice(0, 3));
  return body;
}

// An ignored file is no change git lists, so the switch itself has to spare it.
for (const [name, prepare, otherCase] of [
  ['the scope branch moves forward', (f) => ({ body: land(f, { stage: ['merged'] }), branch: BRANCH, tree: f.scopetree, file: '02-rest.md' })],
  ['a slice branch was rewritten elsewhere', (f) => {
    git(['checkout', '-q', S2], f.b);
    commit(f.b, '02-rest.md');
    return { body: rewrite(f), branch: S2, tree: f.slicetree, file: '02-rest.md' };
  }],
  ['the worktree was left half moved', (f) => ({ body: halfMovedTo(f, 'long.md'), branch: BRANCH, tree: f.scopetree, file: '02-rest.md' })],
  ['the worktree was left half moved and the path is a directory here', (f) => ({ body: halfMovedTo(f, 'long.md', 'out'), branch: BRANCH, tree: f.scopetree, file: 'out/own.txt' })],
  ['the worktree was left half moved and the path is a directory there', (f) => ({ body: halfMovedTo(f, 'long.md', 'out/theirs.md'), branch: BRANCH, tree: f.scopetree, file: 'out' })],
  ...[['the names differ in letter case', 'Notes.txt', 'notes.txt'], ['the directories differ in letter case', 'Out/theirs.md', 'out/theirs.md'], ['the path is a directory here in another letter case', 'Out', 'out/own.txt']]
    .map(([name, theirs, file]) => [`the worktree was left half moved and ${name}`, (f) => ({ body: halfMovedTo(f, 'long.md', theirs), branch: BRANCH, tree: f.scopetree, file }), true]),
]) {
  test(`An ignored file at a path the other machine tracks keeps its text where ${name}, and the switch ends once it is gone.`, (t) => {
    const f = fixture();
    // Where the file system keeps letter case, the two names are two files.
    if (otherCase && spawnSync('git', ['config', '--get', 'core.ignorecase'], { cwd: f.a, encoding: 'utf8' }).stdout.trim() !== 'true') return t.skip('the file system keeps letter case');
    const { body, branch, tree, file } = prepare(f);
    fs.appendFileSync(path.join(f.a, '.git', 'info', 'exclude'), `${file}\n`);
    fs.mkdirSync(path.dirname(path.join(tree, file)), { recursive: true });
    fs.writeFileSync(path.join(tree, file), 'mine\n');
    const r = follow(f, body, ['--apply']);
    assert.strictEqual(fs.readFileSync(path.join(tree, file), 'utf8'), 'mine\n');
    assert.strictEqual(r.status, 3, r.out + r.err);
    assert.match(r.out, new RegExp(`^blocked ${branch} `, 'm'));
    assert.match(r.out, /ignored file/);
    fs.rmSync(path.join(tree, file));
    finishes(f, body);
  });
}

// A move can be cut off after git wrote the index and before it moved the branch: the index is then at the new tip.
const indexMoved = (f) => git(['read-tree', '-m', '-u', 'HEAD', tip(f.b, BRANCH)], f.scopetree);

test('An ignored file at a path the other machine stopped tracking keeps its text where the worktree was left half moved, and the switch finishes.', () => {
  const f = fixture();
  git(['checkout', '-q', BRANCH], f.b);
  git(['rm', '-q', '01.md'], f.b);
  git(['commit', '-q', '-m', 'feat: generate 01.md'], f.b);
  git(['checkout', '-q', 'main'], f.b);
  const body = halfMovedTo(f);
  indexMoved(f);
  fs.appendFileSync(path.join(f.a, '.git', 'info', 'exclude'), '01.md\n');
  fs.writeFileSync(path.join(f.scopetree, '01.md'), 'precious\n');
  finishes(f, body);
  assert.strictEqual(fs.readFileSync(path.join(f.scopetree, '01.md'), 'utf8'), 'precious\n');
});

test('A half-written file whose name marks a credential is finished by the next start.', () => {
  const f = fixture();
  finishes(f, halfMovedTo(f, 'server.key'));
  assert.strictEqual(fs.readFileSync(path.join(f.scopetree, 'server.key'), 'utf8'), 'server.key\n');
});

test('A start that is cut off while it finishes a half-moved worktree is finished by the next one.', () => {
  const f = fixture();
  git(['checkout', '-q', BRANCH], f.b);
  fs.writeFileSync(path.join(f.b, 'design.md'), 'the design, reworked\n');
  git(['commit', '-q', '-am', 'feat: rework'], f.b);
  git(['checkout', '-q', 'main'], f.b);
  const body = halfMovedTo(f);
  indexMoved(f);
  // Ends the reset after it wrote one file of the commit it was given, its last argument, and lets no checkout go on from there.
  const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = path.join(f.copy, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh
if [ "$1" = reset ]; then
  for last; do :; done
  '${real}' show "$last:design.md" > design.md
  kill -KILL $$
fi
[ "$1" = checkout ] && kill -KILL $$
exec '${real}' "$@"
`, { mode: 0o755 });
  const cut = follow(f, body, ['--apply'], { env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` } });
  assert.match(cut.out, new RegExp(`^blocked ${BRANCH} `, 'm'), cut.err);
  finishes(f, body);
});

test('An untracked file at a path the other machine has as a directory is work of its own, also where its text is the start of the directory as git stores it.', () => {
  const f = fixture();
  const body = halfMovedTo(f, 'long.md', 'out/theirs.md');
  const file = path.join(f.scopetree, 'out');
  fs.writeFileSync(file, '1');
  const r = follow(f, body, ['--apply']);
  assert.deepStrictEqual([r.status, r.lines[0]], [3, 'diverged merged'], r.out + r.err);
  assert.ok(r.lines.includes('  local scopetree untracked out'), r.out);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), '1');
  fs.rmSync(file);
  finishes(f, body);
});

for (const [name, files] of [['alone', []], ['beside another half-written file', ['long.md']]]) {
  test(`A half-written file the worktree ignores and the other machine tracks, ${name}, is finished by the next start.`, () => {
    const f = fixture();
    const body = halfMovedTo(f, ...files);
    fs.appendFileSync(path.join(f.a, '.git', 'info', 'exclude'), '02-rest.md\n');
    fs.writeFileSync(path.join(f.scopetree, '02-rest.md'), '02-');
    finishes(f, body);
    assert.strictEqual(fs.readFileSync(path.join(f.scopetree, '02-rest.md'), 'utf8'), '02-rest.md\n');
  });
}

for (const [name, match] of [['the ignored files', '^ls-files'], ['the paths the other machine tracks', '^ls-tree'], ['the letter-case setting', '^config --type=bool --get core.ignorecase']]) {
  test(`A read of ${name} that a signal ends leaves a half-moved worktree as it is, and the next start finishes it.`, () => {
    const f = fixture();
    const body = halfMovedTo(f, 'long.md');
    const before = state(f);
    const r = follow(f, body, ['--apply'], { env: fakeGit({ match }).env });
    assert.match(r.out, new RegExp(`^blocked ${BRANCH} `, 'm'), r.err);
    const { branches, trees } = state(f);
    assert.deepStrictEqual([branches, trees], [before.branches, before.trees]);
    assert.strictEqual(fs.readFileSync(path.join(f.scopetree, 'long.md'), 'utf8'), 'lon');
    finishes(f, body);
  });
}

// The environment of a call during which another session commits on `branch`: right after the ledger of stage `stage` was kept,
// so between the verdict and the first branch move. Returns `{ env, sha }`, `sha` that commit.
function commitMeanwhile(f, branch, stage) {
  const sha = git(['commit-tree', '-p', branch, '-m', 'feat: meanwhile', `${branch}^{tree}`], f.a);
  const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = path.join(f.copy, 'bin');
  const done = path.join(bin, 'done');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh
if [ ! -e '${done}' ] && ls '${f.root}/ledger-${stage}-'* >/dev/null 2>&1; then
  : > '${done}'
  '${real}' -C '${f.a}' update-ref 'refs/heads/${branch}' ${sha}
fi
exec '${real}' "$@"
`, { mode: 0o755 });
  return { sha, env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` } };
}

for (const [name, prepare] of [
  ['a rewritten slice branch with its worktree', (f) => ({ branch: S2, stage: 'implementing', body: rewrite(f) })],
  ['a rewritten slice branch with no worktree', (f) => {
    git(['worktree', 'remove', f.slicetree], f.a);
    return { branch: S2, stage: 'implementing', body: rewrite(f) };
  }],
  ['a branch whose worktree was left half moved', (f) => {
    const body = land(f, { stage: ['merged'] });
    follow(f, body, ['--apply'], { env: fakeGit({ match: 'merge --ff-only' }).env });
    fs.writeFileSync(path.join(f.scopetree, '02-rest.md'), '02-');
    return { branch: BRANCH, stage: 'merged', body };
  }],
]) {
  test(`A commit made after the verdict stays on ${name}, and the next start names it as work of its own.`, () => {
    const f = fixture();
    const { branch, stage, body } = prepare(f);
    const { env, sha } = commitMeanwhile(f, branch, stage);
    const r = follow(f, body, ['--apply'], { env });
    assert.deepStrictEqual([r.status, tip(f.a, branch)], [3, sha], r.out + r.err);
    assert.match(r.out, new RegExp(`^blocked ${branch} `, 'm'));
    const next = follow(f, body, ['--apply']);
    assert.strictEqual(next.lines[0].split(' ')[0], 'diverged', next.out + next.err);
    assert.ok(next.lines.includes(`  local ${branch} ${sha}`), next.out);
  });
}

test('A switch cut off at the scopetree is finished by the next start where the replaced slice branch already holds the new scope tip.', () => {
  const f = fixture();
  commitOn(f.b, BRANCH, 'more.md');
  git(['checkout', '-q', S2], f.b);
  git(['rebase', '-q', BRANCH], f.b);
  git(['checkout', '-q', 'main'], f.b);
  handover(f.b);
  const body = publish(f.b);
  const cut = follow(f, body, ['--apply'], { env: fakeGit({ match: 'merge --ff-only' }).env });
  assert.deepStrictEqual([cut.status, tip(f.a, S2)], [3, tip(f.b, S2)], cut.out + cut.err);
  fs.writeFileSync(path.join(f.scopetree, 'more.md'), 'mor');
  finishes(f, body);
});

test('A run the other machine moved on is behind, with the stage and the branches that hold more, and nothing changes.', () => {
  const f = fixture();
  const body = land(f, { stage: ['merged'] });
  const before = state(f);
  const r = follow(f, body);
  assert.deepStrictEqual([r.status, r.lines], [3, ['behind merged', '  stage implementing here, merged published', `  remote ${BRANCH} ${tip(f.b, BRANCH)}`]], r.err);
  assert.deepStrictEqual(state(f), before);
});

// A merges the remote base into the scope branch and pushes it by hand, which nothing records, and B goes on from that tip.
function handPushed(f) {
  git(['checkout', '-q', 'main'], f.b);
  commit(f.b, 'elsewhere.md');
  git(['push', '-q', 'origin', 'main'], f.b);
  git(['fetch', '-q', 'origin'], f.a);
  git(['merge', '-q', '--no-edit', 'origin/main'], f.scopetree);
  git(['push', '-q', '-u', 'origin', BRANCH], f.a);
  git(['fetch', '-q', 'origin'], f.b);
  git(['branch', '-q', '-f', BRANCH, `origin/${BRANCH}`], f.b);
}
// B lands slice 02, squash-merges the scope branch into the base, and the host deletes the run's branches.
function ship(f) {
  land(f, { stage: ['merged', 'shipped'] });
  git(['merge', '-q', '--squash', BRANCH], f.b);
  git(['commit', '-q', '-m', 'feat: shipped'], f.b);
  git(['push', '-q', 'origin', 'main'], f.b);
  git(['push', '-q', 'origin', '--delete', BRANCH, S2], f.b);
  return publish(f.b);
}

test('A tip pushed by hand is no work of its own once the run shipped and the remote base holds it.', () => {
  const f = fixture();
  handPushed(f);
  const r = follow(f, ship(f));
  assert.deepStrictEqual([r.status, r.lines], [3, ['over shipped', '  stage implementing here, shipped published']], r.err);
});

for (const [name, work] of [
  ['a commit the remote base lacks', (f) => commit(f.scopetree, 'own.md')],
  ['commits that cancel out and take back what the remote base holds', (f) => {
    git(['reset', '-q', '--hard', 'origin/main'], f.scopetree);
    commit(f.scopetree, 'own.md');
    git(['revert', '--no-edit', 'HEAD'], f.scopetree);
    return git(['rev-parse', 'HEAD'], f.scopetree);
  }],
]) {
  test(`A run shipped elsewhere stays diverged while the scope branch holds ${name}.`, () => {
    const f = fixture();
    const body = ship(f);
    git(['fetch', '-q', 'origin'], f.a);
    const sha = work(f);
    const r = follow(f, body);
    assert.deepStrictEqual([r.status, r.lines[0]], [3, 'diverged shipped'], r.out + r.err);
    assert.ok(r.lines.includes(`  local ${BRANCH} ${sha}`), r.out);
  });
}

test('A tip pushed by hand after a handover is no work of its own once the run shipped, also where the base edited the same lines since.', () => {
  const f = fixture();
  commit(f.scopetree, 'keep.md');
  handover(f.a);
  fs.writeFileSync(path.join(f.scopetree, 'keep.md'), 'second\n');
  git(['commit', '-q', '-am', 'feat: second'], f.scopetree);
  git(['push', '-q', 'origin', BRANCH], f.a);
  git(['fetch', '-q', 'origin'], f.b);
  git(['branch', '-q', '-f', BRANCH, `origin/${BRANCH}`], f.b);
  const body = ship(f);
  fs.writeFileSync(path.join(f.b, 'keep.md'), 'edited on base\n');
  git(['commit', '-q', '-am', 'fix: edit on base'], f.b);
  git(['push', '-q', 'origin', 'main'], f.b);
  const r = follow(f, body);
  assert.deepStrictEqual([r.status, r.lines], [3, ['over shipped', '  stage implementing here, shipped published']], r.out + r.err);
});

// The content test from the fork point reads such a tip as an earlier state of the branch.
test('A run shipped elsewhere stays diverged while an unpushed commit takes back part of what this machine handed over.', () => {
  const f = fixture();
  fs.writeFileSync(path.join(f.scopetree, 'faulty.md'), 'faulty\n');
  commit(f.scopetree, 'keep.md');
  handover(f.a);
  git(['fetch', '-q', 'origin'], f.b);
  git(['branch', '-q', '-f', BRANCH, `origin/${BRANCH}`], f.b);
  git(['rm', '-q', 'faulty.md'], f.scopetree);
  git(['commit', '-q', '-m', 'fix: drop faulty'], f.scopetree);
  const sha = tip(f.a, BRANCH);
  const r = follow(f, ship(f));
  assert.deepStrictEqual([r.status, r.lines[0]], [3, 'diverged shipped'], r.out + r.err);
  assert.ok(r.lines.includes(`  local ${BRANCH} ${sha}`), r.out);
});

test('A remote base that does not answer is no proof, so a shipped run is unknown.', () => {
  const f = fixture();
  handPushed(f);
  const r = follow(f, ship(f), ['--apply'], { env: fakeGit({ match: '^ls-remote .* refs/heads/main$' }).env });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.match(r.out, /^unknown /);
});

// One name in its two Unicode forms: one code point for the accented letter, or the letter and a combining accent.
const COMPOSED = 'caf\u00e9.txt';
const DECOMPOSED = 'cafe\u0301.txt';
const oneForm = (dir) => {
  fs.writeFileSync(path.join(dir, COMPOSED), '');
  const same = fs.existsSync(path.join(dir, DECOMPOSED));
  fs.rmSync(path.join(dir, COMPOSED));
  return same;
};
for (const [theirs, file] of [[COMPOSED, DECOMPOSED], [DECOMPOSED, COMPOSED]]) {
  for (const [name, move] of [
    ['the scope branch moves forward', (f) => {
      commitOn(f.b, BRANCH, theirs);
      return land(f, { stage: ['merged'] });
    }],
    ['the worktree was left half moved', (f) => halfMovedTo(f, 'long.md', theirs)],
  ]) {
    test(`An ignored file whose name differs only in Unicode form (${theirs === COMPOSED ? 'composed' : 'decomposed'} there) keeps its text where ${name}.`, (t) => {
      const f = fixture();
      // Where the file system keeps the forms apart, the two names are two files.
      if (!oneForm(f.copy)) return t.skip('the file system keeps Unicode forms apart');
      // The other machine commits the name in the form written, as one whose file system keeps the forms apart does.
      git(['config', 'core.precomposeunicode', 'false'], f.b);
      const body = move(f);
      fs.appendFileSync(path.join(f.a, '.git', 'info', 'exclude'), 'caf*\n');
      fs.writeFileSync(path.join(f.scopetree, file), 'mine\n');
      const r = follow(f, body, ['--apply']);
      assert.strictEqual(fs.readFileSync(path.join(f.scopetree, file), 'utf8'), 'mine\n');
      assert.strictEqual(r.status, 3, r.out + r.err);
      assert.match(r.out, new RegExp(`^blocked ${BRANCH} `, 'm'));
    });
  }
}

test('A branch the remote holds under a base documented with another remote\'s prefix holds no work of this machine.', () => {
  const f = fixture();
  const sha = commit(f.scopetree, 'own.md');
  land(f, { stage: ['merged', 'shipped'] });
  git(['remote', 'add', 'upstream', path.join(f.copy, 'nowhere')], f.a);
  git(['push', '-q', 'origin', `${sha}:refs/heads/upstream/main`], f.a);
  fs.mkdirSync(path.join(f.a, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(f.a, 'docs', 'agents', 'code-management.md'), '- **Base branch:** `upstream/main`\n');
  const r = follow(f, publish(f.b));
  assert.deepStrictEqual([r.status, r.lines[0]], [3, 'diverged shipped'], r.out + r.err);
});

// The machine `repo` revises the run: slice 02 is edited, and the criteria `reopened` of the new Definition of Done `dod` are open again.
function reviseOn(repo, { finish = true, dod = DOD('[x] The first criterion — #2 — met: seen'), reopened = ['The second criterion'], edited = ['02'], anchor = '#1 — move' } = {}) {
  run(repo, ['revise', 'begin', '--session', '11111111-2222-4333-8444-555555555555']);
  if (!finish) return;
  const file = path.join(rootOf(repo), 'new-dod.md');
  fs.writeFileSync(file, dod);
  const slices = ['01', '02'].map((id) => ({ id, issue: `#${Number(id) + 1}`, title: 't', type: 'behavior' }));
  run(repo, ['revise', 'apply', '--dod-file', file], { input: JSON.stringify({ anchor, slices, edited, dropped: [], reopened }) });
}

test('A machine at documented follows a revision finished elsewhere back to implementing, with the criteria the anchor holds.', () => {
  const f = fixture();
  for (const s of ['merged', 'documented']) for (const repo of [f.a, f.b]) run(repo, ['stage', 'set', s]);
  fs.writeFileSync(path.join(f.root, 'dod.md'), DOD('[x] The first criterion — #2 — met: seen', '[x] The second criterion — #3 — met: old'));
  reviseOn(f.b);
  const body = publish(f.b, DOD('[x] The first criterion — #2 — met: seen'));
  assert.deepStrictEqual(follow(f, body).lines, ['behind implementing', '  stage documented here, implementing published', '  revisions 0 here, 1 published']);
  // An unattended batch that started before the switch loses its consent for this run.
  const batch = /^run (\S+)$/m.exec(ok(f.a, ['afk', 'init', '--mode', 'auto', '--deadline', '100', '--version', '0.1.0', '--anchor', `#1:${BRANCH}`]))[1];
  ok(f.a, ['afk', 'anchor', '#1', '--state', 'running', '--session', MAIN, '--run', batch]);
  const consent = () => ok(f.a, ['afk', 'consent', SCOPE, '--session', MAIN]).trim();
  assert.strictEqual(consent(), 'consent');
  assert.match(follow(f, body, ['--apply']).out, /^followed implementing$/m);
  assert.strictEqual(consent(), 'none');
  assert.match(ledger(f), /\*\*Stage:\*\* implementing\n[^]*\*\*Revised:\*\* 02\n/);
  assert.match(fs.readFileSync(path.join(f.root, 'dod.md'), 'utf8'), /^- \[ \] The second criterion — #3$/m);
  assert.deepStrictEqual(follow(f, body).lines, ['current']);
});

for (const [name, sibling, map] of [
  ['one repository', '', '#2 API\n#3 API\n'],
  ['several repositories', '- [x] Web shows it — #9 — met: there\n', '#2 API\n#3 API\n#9 Web\n'],
]) {
  test(`Following a finished revision on an anchor of ${name} takes the changed criteria of this repository, each with the published verdict, and no other line.`, () => {
    const f = fixture();
    const common = '- [ ] Reachable: it answers — scope (API)\n- [ ] Release risk: none — scope (API)\n';
    const file = path.join(f.root, 'dod.md');
    fs.writeFileSync(file, `## Definition of Done\n\n- [x] Kept — #2 — met: old\n- [x] Open again — #3 — met: old\n- [x] Moved — #2 — met: old\n- [x] Old words — #3 — met: old\n- [x] Gone — #3 — met: old\n${common}`);
    fs.copyFileSync(file, path.join(rootOf(f.b), 'dod.md'));
    const own = `- [x] Kept — #2 — met: seen\n- [ ] Open again — #3\n- [ ] Moved — #3\n- [ ] New words — #3\n- [ ] Added — #3\n${common}`;
    reviseOn(f.b, { dod: own, reopened: ['Open again', 'Moved', 'New words', 'Added'] });
    const body = publish(f.b, `## Definition of Done\n\n${sibling}${own}`);
    // The switch brings the criteria first, as run init does.
    const slices = path.join(f.copy, 'map.txt');
    fs.writeFileSync(slices, map);
    run(f.a, ['dod-merge'], { input: ok(f.a, ['dod-own', '--component', 'API', '--slices-file', slices], { input: body }) });
    assert.match(follow(f, body, ['--apply']).out, /^followed implementing$/m);
    assert.strictEqual(fs.readFileSync(file, 'utf8').trimEnd(), `## Definition of Done\n\n${own}`.trimEnd());
  });
}

test('A machine that revised without a publish keeps its own state, and once the older plan was submitted elsewhere a finished revision is diverged and a begun one ends.', () => {
  for (const finish of [false, true]) {
    const f = fixture();
    for (const s of ['merged', 'documented']) for (const repo of [f.a, f.b]) run(repo, ['stage', 'set', s]);
    const old = publish(f.b);
    run(f.b, ['stage', 'set', 'submitted']);
    const submitted = publish(f.b);
    reviseOn(f.a, { finish });
    const before = ledger(f);
    assert.deepStrictEqual(follow(f, old, ['--apply']).lines, ['current']);
    assert.strictEqual(ledger(f), before);
    if (finish) {
      const r = follow(f, submitted, ['--apply']);
      assert.strictEqual(r.lines[0], 'diverged submitted');
      assert.doesNotMatch(r.out, /later one/, 'its publish would put implementing over submitted');
      assert.strictEqual(ledger(f), before);
      continue;
    }
    assert.match(follow(f, submitted).out, /^behind submitted$[^]*wrote nothing to the store and ends$/m);
    assert.match(follow(f, submitted, ['--apply', '--session', '11111111-2222-4333-8444-555555555555']).out, /^followed submitted$/m);
    assert.doesNotMatch(ledger(f), /\*\*Revision/);
  }
});

// The machine that lacks the revision of `f.a` pushes a commit on slice 02. Returns the tip and the state it publishes.
function pushNews(f) {
  const sha = commitOn(f.b, S2, '02-more.md');
  handover(f.b);
  return { sha, body: publish(f.b) };
}
const NOTHING = '  this machine\'s plan revision wrote nothing to the store and';

test('A published lite takes the place of a local full after a plan revision finished elsewhere, and not while one only began here.', () => {
  const [revised, begun] = [fixture(), fixture()];
  for (const f of [revised, begun]) run(f.a, LARGE);
  reviseOn(revised.b);
  run(revised.b, SMALL);
  assert.match(followOn(revised.a, publish(revised.b)), /^followed implementing$/m);
  assert.strictEqual(run(revised.a, ['get', 'tier']), 'lite — small slices\n');
  run(begun.b, SMALL);
  reviseOn(begun.a, { finish: false });
  assert.match(followOn(begun.a, pushNews(begun).body), /^followed implementing$/m);
  assert.strictEqual(run(begun.a, ['get', 'tier']), 'full — one slice rewrites the login\n');
});

test('Following a revision finished elsewhere takes its unjudged tier over a local full, and a tier judged after it is news while unjudged is none.', () => {
  const f = fixture();
  for (const repo of [f.a, f.b]) run(repo, LARGE);
  reviseOn(f.b);
  const unjudged = publish(f.b);
  assert.match(followOn(f.a, unjudged), /^followed implementing$/m);
  assert.match(run(f.a, ['get', 'tier']), /^unknown — unjudged: /);
  run(f.b, SMALL);
  const r = follow(f, publish(f.b), ['--apply']);
  assert.match(r.out, /^followed implementing$/m);
  assert.strictEqual(run(f.a, ['get', 'tier']), 'lite — small slices\n');
  assert.deepStrictEqual(follow(f, unjudged).lines, ['current']);
});

test('A local full stands over a published lite after a revision elsewhere that changed criteria alone.', () => {
  const f = fixture();
  run(f.a, LARGE);
  run(f.b, SMALL);
  reviseOn(f.b, { edited: [] });
  assert.match(followOn(f.a, publish(f.b)), /^followed implementing$/m);
  assert.strictEqual(run(f.a, ['get', 'tier']), 'full — one slice rewrites the login\n');
});

for (const [name, begins] of [['the other machine', (f) => [f.b]], ['each of the two machines', (f) => [f.a, f.b]]]) {
  test(`A local full with its reason stands over a published lite while ${name} only began a plan revision.`, () => {
    const f = fixture();
    run(f.a, LARGE);
    run(f.b, SMALL);
    for (const repo of begins(f)) reviseOn(repo, { finish: false });
    assert.match(followOn(f.a, publish(f.b)), /^followed implementing$/m);
    assert.strictEqual(run(f.a, ['get', 'tier']), 'full — one slice rewrites the login\n');
  });
}

test('A published full is no way back for a machine whose own stage is later: the run is diverged.', () => {
  const f = fixture();
  run(f.a, SMALL);
  run(f.a, ['stage', 'set', 'merged']);
  run(f.b, LARGE);
  assert.deepStrictEqual(follow(f, publish(f.b)).lines, ['diverged implementing', '  stage merged here, implementing published', '  tier lite here, full published']);
});

test('A revision begun and never published takes the news of another machine and still stands, a plan stored for it included.', () => {
  for (const stored of [false, true]) {
    const f = fixture();
    reviseOn(f.a, { finish: false });
    if (stored) run(f.a, ['revise', 'plan'], { input: PLAN });
    const { sha, body } = pushNews(f);
    assert.deepStrictEqual(follow(f, body).lines, ['behind implementing', `${NOTHING} stays unfinished`, `  remote ${S2} ${sha}`]);
    assert.match(followOn(f.a, body), /^followed implementing$/m);
    assert.strictEqual(tip(f.a, S2), sha);
    assert.ok(held(f.a));
    assert.strictEqual(followOn(f.a, body), 'current\n');
    assert.match(run(f.a, ['revise', 'begin', '--session', MAIN]), /^resumed \S+$/m, 'its record is still its own');
    if (stored) assert.match(run(f.a, ['revise', 'writes']), /^open\tcreate 03/);
  }
  const later = fixture();
  reviseOn(later.a, { finish: false });
  assert.match(followOn(later.a, land(later, { stage: ['merged'] })), /^followed merged$/m);
  assert.ok(held(later.a));
});

test('Work of this machine beside the news stops a start, whose lines say that the begun revision is no reason for it.', () => {
  const f = fixture();
  reviseOn(f.a, { finish: false });
  commit(f.slicetree, 'mine.md');
  const { sha, body } = pushNews(f);
  const work = [`  local ${S2} ${tip(f.a, S2)}`, `  remote ${S2} ${sha}`];
  assert.deepStrictEqual(follow(f, body, ['--apply']).lines, ['diverged implementing', `${NOTHING} stays unfinished`, ...work]);
  run(f.a, ['revise', 'abort']);
  assert.deepStrictEqual(follow(f, body).lines, ['diverged implementing', ...work]);
});

test('A finished revision whose publish failed stops beside the news of another machine, names the publish as missing, and follows once it landed.', () => {
  const f = fixture();
  reviseOn(f.a);
  const { sha, body } = pushNews(f);
  assert.deepStrictEqual(follow(f, body).lines, ['diverged implementing', '  revisions 1 here, 0 published', '  the plan of this machine is the later one, and the anchor does not show it', `  remote ${S2} ${sha}`]);
  const shown = publishInto(f.a, body);
  assert.match(followOn(f.a, shown), /^followed implementing$/m);
  assert.strictEqual(tip(f.a, S2), sha);
  assert.match(ledger(f), /\*\*Revised:\*\* 02\n/);
});

test('A revision begun elsewhere is behind, and following it holds this machine\'s run too.', () => {
  const f = fixture();
  reviseOn(f.b, { finish: false });
  const body = publish(f.b);
  assert.match(follow(f, body).out, /^behind implementing\n {2}a plan revision was begun elsewhere\n$/);
  assert.match(follow(f, body, ['--apply']).out, /^followed implementing$/m);
  assert.notStrictEqual(cli(f.a, ['step', 'set', 'review', '--root', f.root]).status, 0);
});

test('A published abort ends the revision on the machine that began it and on one that followed it.', () => {
  const f = fixture();
  reviseOn(f.b, { finish: false });
  assert.match(follow(f, publish(f.b), ['--apply']).out, /^followed implementing$/m);
  run(f.b, ['revise', 'abort']);
  const body = publish(f.b);
  assert.strictEqual(followOn(f.b, body), 'current\n');
  assert.match(followOn(f.a, body), /^followed implementing$/m);
  for (const repo of [f.a, f.b]) assert.ok(!held(repo));
});

const MAIN = '11111111-2222-4333-8444-555555555555';
const PLAN = JSON.stringify({ envelope: { reopened: [] }, dod: 'x', writes: [{ item: 'create 03' }, { item: 'edit 02' }] });
// What `follow --apply` prints in the session `MAIN` on the machine `repo`, whatever its verdict.
const followOn = (repo, body, anchor = '#1') => cli(repo, ['follow', '--root', rootOf(repo), '--remote', 'origin', '--anchor', anchor, '--apply', '--session', MAIN], { input: body }).stdout;
const revise = (repo, args, input = '') => cli(repo, ['revise', ...args, '--root', rootOf(repo)], { input });
const replacing = (repo, body) => revise(repo, ['replace', '--session', MAIN], body);
// The anchor body after the machine `repo` replaced the revision `body` shows, confirmed by the read-back.
function replaceOn(repo, body) {
  const r = replacing(repo, body);
  assert.strictEqual(r.status, 0, r.stderr);
  const confirmed = revise(repo, ['published'], r.stdout);
  assert.strictEqual(confirmed.status, 0, confirmed.stderr);
  return r.stdout;
}
const held = (repo) => cli(repo, ['step', 'set', 'review', '--root', rootOf(repo)]).status !== 0;

test('A state published from before a revision began ends that revision on no machine, its record lost or not.', () => {
  const f = fixture();
  const older = publish(f.b);
  reviseOn(f.b, { finish: false });
  assert.match(followOn(f.a, publish(f.b)), /^followed implementing$/m);
  assert.strictEqual(followOn(f.a, older), 'current\n', 'the machine that followed the revision');
  assert.ok(held(f.a));
  fs.rmSync(path.join(rootOf(f.b), 'revision.json'));
  assert.strictEqual(followOn(f.b, older), 'current\n', 'the machine that began it and lost its record');
  assert.ok(held(f.b));
});

test('A machine that did not begin a standing revision neither finishes nor aborts it, and changes nothing.', () => {
  const f = fixture();
  reviseOn(f.b, { finish: false });
  const body = publish(f.b);
  assert.match(followOn(f.a, body), /^followed implementing$/m);
  const file = path.join(f.copy, 'dod.md');
  fs.writeFileSync(file, DOD());
  const before = state(f);
  for (const [args, input] of [[['begin', '--session', MAIN]], [['plan'], PLAN], [['published'], body], [['writes']], [['check', '--dod-file', file], '{}'], [['apply', '--dod-file', file], '{}'], [['abort']]]) {
    const r = revise(f.a, args, input);
    assert.strictEqual(r.status, 1, args[0]);
    assert.match(r.stderr, /holds no record of the plan revision begun \S+; only the machine that holds it finishes or aborts it/, args[0]);
  }
  for (const mark of ['writing', 'wrote']) assert.notStrictEqual(revise(f.a, [mark, 'create 03']).status, 0);
  assert.deepStrictEqual(state(f), before);
  assert.strictEqual(revise(f.b, ['begin', '--session', MAIN]).status, 0);
  assert.strictEqual(revise(f.b, ['abort']).status, 0);
});

test('A replaced revision is finished and aborted by no machine that began it, from its next start on.', () => {
  const f = fixture();
  reviseOn(f.b, { finish: false });
  assert.strictEqual(revise(f.b, ['plan'], PLAN).status, 0);
  assert.match(followOn(f.a, publish(f.b)), /^followed implementing$/m);
  const body = replaceOn(f.a, publish(f.b));
  assert.match(revise(f.a, ['begin', '--session', MAIN]).stdout, /^resumed \S+ replaced$/m);
  assert.match(revise(f.a, ['abort']).stderr, /replaced one whose record is lost/);
  assert.strictEqual(revise(f.a, ['plan'], PLAN).status, 0);
  assert.strictEqual(revise(f.a, ['published'], body).status, 0);
  for (const mark of ['writing', 'wrote']) assert.strictEqual(revise(f.a, [mark, 'create 03']).status, 0);
  assert.match(follow({ ...f, a: f.b, root: rootOf(f.b) }, body).out, /a plan revision was replaced elsewhere/);
  assert.match(followOn(f.b, body), /^followed implementing$/m, 'the replacement is news to the first machine');
  for (const args of [['abort'], ['begin', '--session', MAIN], ['writes']]) assert.match(revise(f.b, args).stderr, /holds no record/);
  assert.ok(held(f.b));
  assert.strictEqual(followOn(f.a, body), 'current\n', 'the machine that replaced it goes on');
  assert.match(revise(f.a, ['writes']).stdout, /^landed\tcreate 03\t-$/m);
});

test('A replaced machine that cannot reach its remote starts no store write, whatever its record said before.', () => {
  const f = fixture();
  reviseOn(f.b, { finish: false });
  assert.strictEqual(revise(f.b, ['plan'], PLAN).status, 0);
  const begun = publish(f.b);
  assert.strictEqual(revise(f.b, ['published'], begun).status, 0);
  assert.match(followOn(f.a, begun), /^followed implementing$/m);
  const replaced = replaceOn(f.a, begun);
  git(['remote', 'set-url', 'origin', path.join(f.copy, 'gone')], f.b);
  assert.match(followOn(f.b, replaced), /^unknown /m);
  assert.match(revise(f.b, ['begin', '--session', MAIN]).stdout, /^resumed \S+$/m);
  assert.match(revise(f.b, ['writing', 'create 03']).stderr, /no store write starts/);
  assert.strictEqual(publishInto(f.b, replaced), null);
  assert.strictEqual(revise(f.b, ['published'], replaced).status, 1);
  assert.match(revise(f.b, ['writing', 'create 03']).stderr, /no store write starts/);
});

test('A replacement is refused where the anchor shows another revision than the one that stands here, another plan of it included.', () => {
  const f = fixture();
  reviseOn(f.b, { finish: false });
  const begun = publish(f.b);
  assert.match(followOn(f.a, begun), /^followed implementing$/m);
  assert.strictEqual(revise(f.b, ['plan'], PLAN.replace('"reopened":[]', '"reopened":["The second criterion"]')).status, 0);
  const replanned = publish(f.b);
  run(f.b, ['revise', 'abort']);
  const before = state(f);
  for (const body of [replanned, publish(f.b), begun.replace(/begun [0-9a-f]{8}/, 'begun 0a1b2c3d')]) {
    const r = replacing(f.a, body);
    assert.deepStrictEqual([r.status, r.stdout], [1, ''], r.stderr);
    assert.match(r.stderr, /nothing is replaced/);
  }
  assert.strictEqual(publishInto(f.a, replanned), null, 'the older plan is published over no newer one');
  assert.deepStrictEqual(state(f), before);
  // Once it follows the changed plan, the replacement goes on from it.
  assert.match(followOn(f.a, replanned), /^followed implementing$/m);
  assert.match(replaceOn(f.a, replanned), /begun [0-9a-f]{8} [0-9a-f]{12}, taken [0-9a-f]{8}$/m);
});

test('A switch drops the reopened criteria a plan named and no anchor shows, and the same plan stored again names them and keeps each write.', () => {
  const f = fixture();
  reviseOn(f.b, { finish: false });
  const begun = publish(f.b);
  assert.match(followOn(f.a, begun), /^followed implementing$/m);
  const taken = replaceOn(f.a, begun);
  const planned = PLAN.replace('"reopened":[]', '"reopened":["The second criterion"]');
  const done = (args, input) => assert.strictEqual(revise(f.a, args, input).status, 0, args.join(' '));
  done(['plan'], PLAN);
  done(['published'], taken);
  done(['writing', 'create 03']);
  done(['wrote', 'create 03', '--ref', '#4']);
  done(['plan'], planned);
  const named = /taken [0-9a-f]{8} [0-9a-f]{12}$/m;
  assert.match(ledger(f), named);
  // Another machine follows the replacement and hands a slice branch over, and the anchor shows the entry without the criterion.
  assert.match(cli(f.b, ['follow', '--root', rootOf(f.b), '--remote', 'origin', '--anchor', '#1', '--apply', '--session', MAIN], { input: taken }).stdout, /^followed implementing$/m);
  const { body } = pushNews(f);
  assert.match(followOn(f.a, body), /^followed implementing$/m);
  assert.doesNotMatch(ledger(f), named);
  done(['plan'], JSON.stringify(JSON.parse(fs.readFileSync(path.join(f.root, 'revision.json'), 'utf8')).plan));
  assert.match(ledger(f), named);
  assert.match(revise(f.a, ['writes']).stdout, /^landed\tcreate 03\t#4\nopen\tedit 02\t-$/m);
  assert.match(revise(f.a, ['writing', 'edit 02']).stderr, /revise published/);
  assert.strictEqual(revise(f.a, ['published'], body).status, 1, 'an anchor without the criterion confirms nothing');
  done(['published'], publishInto(f.a, body));
});

// The anchor body after the machine `repo` publishes into `body`, or null where the publish is refused.
function publishInto(repo, body) {
  const r = cli(repo, ['publish', '--root', rootOf(repo)], { input: body });
  if (r.status === 0) return r.stdout;
  assert.strictEqual(r.stdout, '', 'a refused publish hands the chain no body');
  assert.match(r.stderr, /plan revision/);
  return null;
}

test('A step that ends on another machine publishes nothing over a revision it does not know, and that machine stops at its next start.', () => {
  const f = fixture();
  const after = '\n## Notes\n\nkept\n';
  let body = publish(f.b) + after;
  reviseOn(f.b, { finish: false });
  body = publishInto(f.b, body);
  assert.match(body, /\*\*Revision:\*\*/, 'the machine that revises publishes');
  assert.ok(body.startsWith('The feature.\n') && body.endsWith(after), body);
  run(f.a, ['stage', 'set', 'merged']);
  assert.strictEqual(publishInto(f.a, body), null, 'over a standing revision');
  assert.match(followOn(f.a, body), /^followed implementing$/m);
  assert.ok(held(f.a));
  // The replacement is on the anchor, and the machine that began the revision then publishes nothing.
  body = replaceOn(f.a, body);
  assert.match(body, /, taken [0-9a-f]{8}$/m);
  assert.strictEqual(publishInto(f.b, body), null, 'over a replacement');
  run(f.b, ['revise', 'abort']);
  assert.strictEqual(publishInto(f.b, body), null, 'an abort over a replacement');
});

test('A replacement whose publish failed is gone, and one whose confirmation was cut off is this machine\'s own once it follows.', () => {
  const f = fixture();
  reviseOn(f.b, { finish: false });
  const begun = publish(f.b);
  assert.match(followOn(f.a, begun), /^followed implementing$/m);
  const ledgerBefore = ledger(f);
  const lost = replacing(f.a, begun);
  assert.strictEqual(lost.status, 0, lost.stderr);
  assert.match(revise(f.a, ['published'], begun).stderr, /nothing is replaced/);
  assert.strictEqual(ledger(f), ledgerBefore);
  assert.match(revise(f.a, ['begin', '--session', MAIN]).stderr, /holds no record/);
  assert.match(revise(f.a, ['plan'], PLAN).stderr, /holds no record/);
  assert.strictEqual(followOn(f.a, begun), 'current\n');
  // The next one lands, and the call that confirms it never runs.
  const landed = replacing(f.a, begun).stdout;
  assert.strictEqual(revise(f.a, ['published'], lost.stdout).status, 1, 'an earlier attempt confirms nothing');
  assert.match(followOn(f.a, landed), /^followed implementing$/m);
  assert.match(revise(f.a, ['begin', '--session', MAIN]).stdout, /^resumed \S+ replaced$/m);
  assert.strictEqual(revise(f.a, ['plan'], PLAN).status, 0);
  assert.match(revise(f.a, ['writing', 'create 03']).stderr, /revise published/);
  assert.strictEqual(revise(f.a, ['published'], landed).status, 0);
  assert.strictEqual(revise(f.a, ['writing', 'create 03']).status, 0);
});

test('A step that ends on another machine publishes nothing over a finished revision, and publishes over another run\'s state.', () => {
  const f = fixture();
  reviseOn(f.b);
  const body = publish(f.b);
  assert.strictEqual(publishInto(f.a, body), null);
  for (const other of [body.replace('**Stage:** implementing', '**Stage:** closed'), body.replaceAll(BRANCH, 'feat/other'), body.replace('<!-- /scope-run-state -->\n', '')]) {
    assert.doesNotMatch(publishInto(f.a, other), /finished/);
  }
});

test('A publish of a machine that never saw a revision keeps the mark of its abort for the machine that followed it.', () => {
  const f = fixture();
  reviseOn(f.b, { finish: false });
  assert.match(followOn(f.a, publish(f.b)), /^followed implementing$/m);
  const c = path.join(f.copy, 'c');
  git(['clone', '-q', f.origin, c], f.copy);
  identify(c);
  fs.mkdirSync(rootOf(c), { recursive: true });
  fs.writeFileSync(path.join(rootOf(c), 'dod.md'), DOD());
  run(f.b, ['revise', 'abort']);
  const aborted = publish(f.b);
  run(c, ['adopt'], { input: aborted.replace(/\*\*Revisions:.*\n/, '') });
  assert.match(followOn(f.a, publishInto(c, aborted)), /^followed implementing$/m);
  assert.ok(!held(f.a));
});

test('Of two revisions begun or replaced at once, the one published first stands, and the other machine follows it unless it wrote to the store.', () => {
  const f = fixture();
  for (const repo of [f.a, f.b]) reviseOn(repo, { finish: false });
  let body = publish(f.b);
  assert.strictEqual(publishInto(f.a, body), null);
  assert.match(followOn(f.a, body), /^followed implementing$/m);
  for (const repo of [f.a, f.b]) {
    fs.rmSync(path.join(rootOf(repo), 'revision.json'), { force: true });
    // Each reads its own publish back before the other's lands.
    const own = replaceOn(repo, body);
    run(repo, ['revise', 'plan'], { input: PLAN });
    run(repo, ['revise', 'published'], { input: own });
  }
  body = publish(f.b);
  run(f.a, ['revise', 'writing', 'create 03']);
  assert.match(followOn(f.a, body), /^diverged implementing\n {2}this machine and another one each revised the plan$/m);
  run(f.b, ['revise', 'writing', 'create 03']);
  assert.match(followOn(f.b, publish(f.a)), /^diverged implementing$/m);
});

test('Following finished revisions opens the criteria each of them opened again, and keeps every other verdict only this machine holds.', () => {
  const f = fixture();
  const dod = (one, two, three) => `## Definition of Done\n\n- ${one}\n- ${two}\n- ${three}\n`;
  const open = dod('[ ] One — #2', '[ ] Two  words — #3', '[ ] Three — #3');
  const file = path.join(f.root, 'dod.md');
  fs.writeFileSync(file, dod('[x] One — #2 — met: only here', '[x] Two  words — #3 — met: old', '[ ] Three — #3 — not met: old'));
  fs.writeFileSync(path.join(rootOf(f.b), 'dod.md'), open);
  // This machine saw neither of the two.
  for (const reopened of [['Two words'], ['Three']]) reviseOn(f.b, { dod: open, reopened });
  assert.match(followOn(f.a, publish(f.b, open)), /^followed implementing$/m);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), dod('[x] One — #2 — met: only here', '[ ] Two  words — #3', '[ ] Three — #3'));
  // A revision it followed already opens nothing again.
  fs.writeFileSync(file, dod('[x] One — #2 — met: only here', '[x] Two  words — #3 — met: seen again', '[x] Three — #3 — met: seen again'));
  reviseOn(f.b, { dod: open, reopened: ['Three'] });
  assert.match(followOn(f.a, publish(f.b, open)), /^followed implementing$/m);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), dod('[x] One — #2 — met: only here', '[x] Two  words — #3 — met: seen again', '[ ] Three — #3'));
});

// B hands the first criterion from the merged slice 01 to the unmerged slice 02, and A holds the verdict slice 01 got.
const OLD_VERDICT = '[x] The first criterion — #2 — met: seen';
const HANDED = DOD('[ ] The first criterion — #3');
const handOver = (f, opts = {}) => reviseOn(f.b, { dod: HANDED, reopened: ['The first criterion'], ...opts });
const dodFile = (repo) => path.join(rootOf(repo), 'dod.md');
// Every way a machine writes a verdict onto the anchor `body`: the sync of all of them, and the tick of the first criterion.
const syncOn = (repo, body) => cli(repo, ['dod-sync', '--root', rootOf(repo)], { input: body });
function tickOn(repo, body) {
  const [match, note] = [['match.txt', 'The first criterion'], ['note.txt', 'seen']].map(([name, text]) => {
    fs.writeFileSync(path.join(rootOf(repo), name), text);
    return path.join(rootOf(repo), name);
  });
  return cli(repo, ['dod-line', '--match-file', match, '--verdict', 'met', '--note-file', note], { input: body });
}

for (const [name, write] of [['The sync', syncOn], ['A tick', tickOn]]) {
  test(`${name} of a machine that lacks a revision, or holds an unfinished one, writes no verdict onto the anchor, and every other one does.`, () => {
    const f = fixture();
    const refused = (repo, body, what) => {
      const r = write(repo, body);
      assert.deepStrictEqual([r.status, r.stdout], [1, ''], `${what}: ${r.stderr}`);
      assert.match(r.stderr, /plan revision/, what);
    };
    const written = (repo, body, what) => {
      const r = write(repo, body);
      assert.strictEqual(r.status, 0, `${what}: ${r.stderr}`);
      assert.match(r.stdout, /^- \[x\] The first criterion — #\d — met: seen$/m, what);
    };
    for (const repo of [f.a, f.b]) fs.writeFileSync(dodFile(repo), DOD(OLD_VERDICT));
    const before = publish(f.b);
    written(f.a, before, 'no revision anywhere');
    written(f.a, DOD(), 'an anchor with no run state');
    handOver(f, { finish: false });
    refused(f.a, publish(f.b), 'a revision begun elsewhere');
    refused(f.b, before, 'a revision that stands here');
    run(f.b, ['revise', 'abort']);
    handOver(f);
    refused(f.a, publish(f.b, HANDED), 'a revision finished elsewhere');
    fs.writeFileSync(dodFile(f.b), DOD('[x] The first criterion — #3 — met: seen'));
    written(f.b, before, 'a finished revision the anchor does not show yet');
  });
}

// A feature whose anchor #1 is its lone slice gains the epic #20. The machine `repo`, which holds the standing revision, stores the plan,
// publishes it onto `lone`, and creates the epic with the run state in its body. Returns both bodies.
const PROMOTION = JSON.stringify({ envelope: { reopened: ['The first criterion'] }, dod: HANDED, writes: [{ item: 'create the epic' }, { item: 'create 03' }] });
function promote(repo, lone) {
  const revise = (args, input) => cli(repo, ['revise', ...args, '--root', rootOf(repo)], { input });
  const done = (args, input) => assert.strictEqual(revise(args, input).status, 0, args.join(' '));
  done(['plan'], PROMOTION);
  const shown = publishInto(repo, lone);
  done(['published'], shown);
  done(['writing', 'create the epic']);
  const epic = publishInto(repo, `The epic.\n\n${HANDED}`);
  done(['published'], epic);
  assert.match(revise(['writing', 'create 03']).stderr, /"create the epic" has not landed/, 'no other write before the epic is confirmed');
  done(['wrote', 'create the epic', '--ref', '#20']);
  done(['writing', 'create 03']);
  return [[shown, '#1'], [epic, '#20']];
}

test('From the moment a single-slice feature has its epic, another machine stops on either record and writes no verdict onto either.', () => {
  for (const at of [0, 1]) {
    const f = fixture();
    fs.writeFileSync(dodFile(f.a), DOD(OLD_VERDICT));
    const lone = publish(f.b);
    reviseOn(f.b, { finish: false });
    const [body, anchor] = promote(f.b, lone)[at];
    for (const write of [syncOn, tickOn]) assert.match(write(f.a, body).stderr, /plan revision/);
    assert.match(followOn(f.a, body, anchor), /^followed implementing$/m, anchor);
    assert.ok(held(f.a), anchor);
  }
});

test('An abort on the machine that began a revision ends nothing once another machine replaced it and created the epic.', () => {
  const f = fixture();
  const lone = publish(f.b);
  reviseOn(f.b, { finish: false });
  run(f.b, ['revise', 'plan'], { input: PROMOTION });
  const begun = publishInto(f.b, lone);
  assert.match(followOn(f.a, begun), /^followed implementing$/m);
  const records = promote(f.a, replaceOn(f.a, begun));
  run(f.b, ['revise', 'abort']);
  for (const [body] of records) assert.strictEqual(publishInto(f.b, body), null);
  for (const [body, anchor] of records) {
    assert.match(followOn(f.b, body, anchor), anchor === '#1' ? /^followed implementing$/m : /^current$/m);
    assert.ok(held(f.b));
  }
});

test('An epic whose drafted body carries the lone slice\'s run state shows every aborted revision, so a machine that followed one goes on there.', () => {
  const f = fixture();
  reviseOn(f.b, { finish: false });
  assert.match(followOn(f.a, publish(f.b)), /^followed implementing$/m);
  const c = path.join(f.copy, 'c');
  git(['clone', '-q', f.origin, c], f.copy);
  identify(c);
  fs.mkdirSync(rootOf(c), { recursive: true });
  fs.writeFileSync(path.join(rootOf(c), 'dod.md'), DOD());
  run(f.b, ['revise', 'abort']);
  const aborted = publish(f.b);
  // The third machine revises and creates the epic without ever having seen the aborted revision.
  run(c, ['adopt'], { input: aborted.replace(/\*\*Revisions:.*\n/, '') });
  reviseOn(c, { finish: false });
  const lone = publishInto(c, aborted);
  const epic = publishInto(c, `The epic.\n\n${HANDED}\n${lone.slice(lone.indexOf('## Run state'))}`);
  assert.match(epic, /aborted [0-9a-f]{8}, begun [0-9a-f]{8}$/m);
  assert.match(followOn(f.a, epic, '#20'), /^followed implementing$/m);
});

test('A machine that still names the lone slice is sent on to the epic once the revision has finished, and follows it there.', () => {
  const f = fixture();
  const lone = publish(f.b);
  reviseOn(f.b, { finish: false });
  const records = promote(f.b, lone);
  reviseOn(f.b, { anchor: '#20 — The epic', dod: HANDED, reopened: ['The first criterion'] });
  const [shown, epic] = records.map(([body]) => publishInto(f.b, body));
  const before = state(f);
  const r = follow(f, shown, ['--apply']);
  assert.deepStrictEqual([r.status, r.lines], [3, ['moved #20']], r.err);
  assert.deepStrictEqual(state(f), before);
  assert.match(followOn(f.a, epic, '#20'), /^followed implementing$/m);
  assert.strictEqual(run(f.a, ['get', 'anchor']).trim(), '#20 — The epic');
  assert.strictEqual(followOn(f.a, epic, '#20'), 'current\n');
  // The published text is another person's to edit, and only a store reference is read back.
  const forged = follow({ ...f, a: f.b, root: rootOf(f.b) }, epic.replace('**Anchor:** #20 — The epic', '**Anchor:** $(x) — y'), [], { anchor: '#20' });
  assert.doesNotMatch(forged.out, /moved/);
  assert.match(cli(f.a, ['follow', '--root', f.root, '--remote', 'origin'], { input: epic }).stderr, /--anchor/);
});

test('Following a revision keeps a verdict only this machine holds where the criterion went to a slice merged elsewhere.', () => {
  const f = fixture();
  fs.writeFileSync(dodFile(f.a), DOD(OLD_VERDICT));
  land(f);
  reviseOn(f.b, { dod: HANDED, reopened: [], edited: [] });
  const file = path.join(f.copy, 'anchor.md');
  fs.writeFileSync(file, publish(f.b, HANDED));
  run(f.a, ['dod-merge', '--anchor-body', file], { input: HANDED });
  assert.match(followOn(f.a, fs.readFileSync(file, 'utf8')), /^followed implementing$/m);
  assert.strictEqual(fs.readFileSync(dodFile(f.a), 'utf8'), DOD('[x] The first criterion — #3 — met: seen'));
  // A body with no readable state leaves this machine's own ledger to decide.
  fs.writeFileSync(file, HANDED);
  run(f.a, ['dod-merge', '--anchor-body', file], { input: HANDED });
});

test('A replacement opens each criterion the revision\'s plan opens again, and keeps every other verdict only its own machine holds.', () => {
  const f = fixture();
  const two = 'The second criterion';
  const open = DOD('[ ] The first criterion — #3');
  fs.writeFileSync(dodFile(f.a), DOD('[x] The first criterion — #3 — met: only here', '[x] The second criterion — #3 — met: old'));
  const plan = (repo, ...reopened) => assert.strictEqual(revise(repo, ['plan'], JSON.stringify({ envelope: { reopened }, dod: 'x', writes: [{ item: 'anchor' }] })).status, 0);
  reviseOn(f.b, { finish: false });
  plan(f.b);
  assert.match(followOn(f.a, publish(f.b)), /^followed implementing$/m);
  // The operator changes the plan after the first publish.
  plan(f.b, two);
  const body = publish(f.b, open);
  assert.strictEqual(followOn(f.b, publish(f.a)), 'current\n', 'the plan stored here stands');
  assert.strictEqual(revise(f.b, ['published'], body).status, 0);
  run(f.b, ['revise', 'writing', 'anchor']);
  run(f.a, ['dod-merge'], { input: open });
  assert.match(followOn(f.a, body), /^followed implementing$/m);
  const file = path.join(f.root, 'new-dod.md');
  fs.writeFileSync(file, open);
  replaceOn(f.a, body);
  const slices = ['01', '02'].map((id) => ({ id, issue: `#${Number(id) + 1}`, title: 't', type: 'behavior' }));
  const check = revise(f.a, ['check', '--dod-file', file], JSON.stringify({ anchor: '#1 — move', slices, edited: ['02'], dropped: [], reopened: [] }));
  assert.match(check.stderr, /The second criterion.*"reopened" lacks it/);
  plan(f.a, two);
  reviseOn(f.a, { dod: open, reopened: [two] });
  assert.strictEqual(fs.readFileSync(dodFile(f.a), 'utf8'), DOD('[x] The first criterion — #3 — met: only here'));
});

test('A machine that replaces a revision broken off after its anchor write leaves the handed-over criterion open, and its own unsynced verdicts reach the anchor.', () => {
  const f = fixture();
  fs.writeFileSync(dodFile(f.a), DOD(OLD_VERDICT));
  handOver(f, { finish: false });
  const body = publish(f.b, HANDED);
  run(f.a, ['dod-merge'], { input: HANDED });
  assert.match(followOn(f.a, body), /^followed implementing$/m);
  assert.strictEqual(fs.readFileSync(dodFile(f.a), 'utf8'), HANDED);
  // The replacement finds nothing noted to reopen, and only the merged slice's note stays.
  const dod = DOD('[ ] The first criterion — #3', '[ ] The second criterion — #2');
  fs.writeFileSync(dodFile(f.a), DOD('[ ] The first criterion — #3', '[x] The second criterion — #2 — met: here'));
  replaceOn(f.a, body);
  reviseOn(f.a, { dod, reopened: [] });
  const synced = syncOn(f.a, publish(f.a, dod));
  assert.strictEqual(synced.status, 0, synced.stderr);
  assert.ok(synced.stdout.includes(DOD('[ ] The first criterion — #3', '[x] The second criterion — #2 — met: here')), synced.stdout);
});

test('A base documented as origin/upstream/main is the branch upstream/main of origin, which holds the work landed on it.', () => {
  const f = fixture();
  const sha = commit(f.scopetree, 'own.md');
  land(f, { stage: ['merged', 'shipped'] });
  git(['remote', 'add', 'upstream', path.join(f.copy, 'nowhere')], f.a);
  git(['push', '-q', 'origin', `${sha}:refs/heads/upstream/main`], f.a);
  fs.mkdirSync(path.join(f.a, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(f.a, 'docs', 'agents', 'code-management.md'), '- **Remote:** `origin`\n- **Base branch:** `origin/upstream/main`\n');
  const r = follow(f, publish(f.b));
  assert.deepStrictEqual([r.status, r.lines[0]], [3, 'over shipped'], r.out + r.err);
});

// --- an ADF anchor body (ADR 0368, INV-0287) ---

const { markdownToAdf } = require('../plugin/lib/adf-from-md.js');
const { doc, heading, p, text } = require('./adf-nodes');
const runStateNodes = (payload, name) => [heading(2, name ? `Run state (${name})` : 'Run state'), { type: 'codeBlock', content: [text(payload)] }];
// The Markdown anchor body `body` as the ADF document a Jira anchor holds, its run state in the section `name`, with the nodes
// `more` at its end.
function adf(body, name, ...more) {
  const at = body.indexOf('## Run state\n');
  const [rest, payload] = at < 0 ? [body, null] : [body.slice(0, at), body.slice(at + '## Run state\n'.length).trimEnd()];
  const document = markdownToAdf(rest);
  return JSON.stringify({ ...document, content: [...document.content, ...(payload === null ? [] : runStateNodes(payload, name)), ...more] });
}
const WEB = ['--component', 'Web'];
// The sections of two other repositories, one with a newer plan and one damaged.
const foreign = (body) => {
  const payload = body.slice(body.indexOf('<!-- scope-run-state -->')).trimEnd();
  return [...runStateNodes(payload.replace(/(\*\*Branch:\*\*)/, '**Revisions:** begun 0a1b2c3d, finished 0a1b2c3d\n$1'), 'API'), heading(2, 'Run state (Web API)'), p('lost')];
};

test('ADF: each verdict of follow on a Markdown anchor is the verdict on the ADF anchor with the same content, and sections of other repositories change none.', () => {
  const f = fixture();
  const same = (body, first) => {
    const markdown = follow(f, body);
    assert.match(markdown.out, first);
    assert.deepStrictEqual(follow(f, adf(body)), markdown, `${first}`);
    assert.deepStrictEqual(follow(f, adf(body, 'Web', ...foreign(body)), WEB), markdown, `${first}, beside other repositories`);
  };
  const body = publish(f.b);
  same(body, /^current\n$/);
  same(body.replace('**Stage:** implementing', '**Stage:** closed'), /^over closed\n/);
  same(body.replace('**Anchor:** #1 ', '**Anchor:** #20 '), /^moved #20\n$/);
  same(body.replace('| 02 |', '| ../02 |'), /^unknown the published state cannot be read: /);
  const landed = land(f, { stage: ['merged'] });
  same(landed, /^behind merged\n/);
  commit(f.scopetree, 'own.md');
  same(landed, /^diverged merged\n/);
  git(['reset', '-q', '--hard', 'HEAD~1'], f.scopetree);
  for (const s of ['reviewed', 'documented', 'submitted', 'shipped']) run(f.b, ['stage', 'set', s]);
  same(publish(f.b), /^over shipped\n/);
  // A section whose block is gone is damaged, and no section at all prints nothing.
  const bare = follow(f, JSON.stringify(doc(heading(2, 'Run state'))));
  assert.match(bare.out, /^unknown the published state cannot be read: .*holds no code block/);
  assert.deepStrictEqual(follow(f, adf(DOD())), { status: 0, out: '', err: '', lines: [] });
  for (const args of [[], ['--component', 'App']]) {
    const other = follow(f, adf(landed, 'Web'), args);
    assert.deepStrictEqual([other.status, other.out], [0, '']);
    assert.match(other.err, /"Run state \(Web\)"/);
  }
});

test('ADF: following takes the published ledger and the verdicts of this repository\'s criteria alone, a reopened one included.', () => {
  const f = fixture();
  const file = dodFile(f.a);
  const own = '- [ ] Kept here — scope (Web)\n';
  for (const repo of [f.a, f.b]) fs.writeFileSync(dodFile(repo), `${DOD('[ ] The first criterion — #2', '[x] The second criterion — #3 — met: old')}${own}`);
  reviseOn(f.b, { dod: `${DOD()}${own}` });
  const theirs = '- [x] Kept here — scope (API) — met: theirs\n- [x] The second criterion — #9 — met: theirs\n';
  const body = publish(f.b, `${DOD('[x] The first criterion — #2 — met: seen')}${theirs}`);
  assert.match(follow(f, adf(body, 'Web', ...foreign(body)), ['--apply', ...WEB]).out, /^followed implementing$/m);
  assert.strictEqual(ledger(f), fs.readFileSync(path.join(rootOf(f.b), 'ledger.md'), 'utf8'));
  assert.strictEqual(fs.readFileSync(file, 'utf8'), `${DOD('[x] The first criterion — #2 — met: seen')}${own}`);
});

test('ADF: dod-merge reads the merged slices of this repository\'s own section alone.', () => {
  const f = fixture();
  fs.writeFileSync(dodFile(f.a), DOD(OLD_VERDICT));
  const body = land(f);
  const file = path.join(f.copy, 'body.json');
  const moved = DOD('[ ] The first criterion — #3');
  const merge = (args) => {
    // No digest yet, so the file this case writes anew is no outside edit.
    fs.rmSync(path.join(f.root, 'digest.json'), { force: true });
    fs.writeFileSync(dodFile(f.a), DOD(OLD_VERDICT));
    run(f.a, ['dod-merge', '--anchor-body', file, ...args], { input: moved });
    return fs.readFileSync(dodFile(f.a), 'utf8');
  };
  // Slice 02 merged elsewhere, so the verdict its criterion got before stays.
  fs.writeFileSync(file, adf(body, 'Web'));
  assert.match(merge(WEB), /\[x\] The first criterion — #3 — met: seen/);
  assert.match(merge(['--component', 'API']), /\[ \] The first criterion — #3$/m);
  assert.match(merge([]), /\[ \] The first criterion — #3$/m);
});

// A tick of the first criterion on the ADF body, called from `cwd`, and the sync of all of them.
function tickAdf(f, repo, body, args = []) {
  const [match, note] = [['match.txt', 'The first criterion'], ['note.txt', 'seen']].map(([name, value]) => {
    fs.writeFileSync(path.join(f.copy, name), value);
    return path.join(f.copy, name);
  });
  return cli(f.copy, ['dod-line', '--adf', '--checkout', repo, '--match-file', match, '--verdict', 'met', '--note-file', note, ...args], { input: body });
}
const syncAdf = (f, repo, body, args = []) => cli(f.copy, ['dod-sync', '--adf', '--root', rootOf(repo), ...args], { input: body });

for (const [name, write] of [['the sync', syncAdf], ['a tick', tickAdf]]) {
  test(`ADF: ${name} writes no verdict where this repository's section shows a newer plan, and goes on past every other section.`, () => {
    const f = fixture();
    fs.writeFileSync(dodFile(f.a), DOD(OLD_VERDICT));
    const before = publish(f.b);
    const written = (r, note) => {
      assert.strictEqual(r.status, 0, r.stderr);
      assert.match(r.stdout, /\[x\] The first criterion/);
      assert.match(r.stderr, note);
    };
    written(write(f, f.a, adf(before, 'Web', ...foreign(before)), WEB), /^(?![^]*Run state)/);
    written(write(f, f.a, adf(before, 'Web')), /holds only "Run state \(Web\)"/);
    written(write(f, f.a, adf(before, 'Web'), ['--component', 'App']), /holds only "Run state \(Web\)"/);
    written(write(f, f.a, adf(before, 'Web').replace('<!-- /scope-run-state -->', ''), WEB), /no "<!-- \/scope-run-state -->" marker/);
    written(write(f, f.a, adf(before.replace('| 02 |', '| ../02 |'), 'Web'), WEB), /slice id "\.\.\/02" is refused/);
    const refused = (repo, body, args, what) => {
      const r = write(f, repo, body, args);
      assert.deepStrictEqual([r.status, r.stdout], [1, ''], `${what}: ${r.stderr}`);
      assert.match(r.stderr, /plan revision/, what);
    };
    handOver(f, { finish: false });
    refused(f.a, adf(publish(f.b), 'Web'), WEB, 'a revision begun elsewhere');
    refused(f.b, adf(before, 'Web'), WEB, 'a revision that stands here');
    run(f.b, ['revise', 'abort']);
    handOver(f);
    const after = publish(f.b);
    refused(f.a, adf(after), [], 'a revision finished elsewhere');
    refused(f.a, adf(after, 'Web', ...foreign(before)), WEB, 'beside other sections');
  });
}

test('ADF: a replaced revision starts a store write only once the read-back of its own section shows the replacement.', () => {
  const f = fixture();
  reviseOn(f.b, { finish: false });
  const body = adf(publish(f.b), 'Web', ...foreign(publish(f.b)));
  assert.match(cli(f.a, ['follow', '--root', f.root, '--remote', 'origin', '--anchor', '#1', '--apply', '--session', MAIN, ...WEB], { input: body }).stdout, /^followed implementing$/m);
  const done = (args, input) => { const r = revise(f.a, args, input); assert.strictEqual(r.status, 0, `${args}: ${r.stderr}`); return r.stdout; };
  const replaced = done(['replace', '--session', MAIN, ...WEB], body);
  const [from, to] = [body, replaced].map(JSON.parse);
  const at = from.content.findIndex((n) => n.type === 'codeBlock');
  assert.match(to.content[at].content[0].text, /begun [0-9a-f]{8}, taken [0-9a-f]{8}\n/);
  assert.deepStrictEqual(to.content.toSpliced(at, 1), from.content.toSpliced(at, 1), 'every other node stays');
  for (const [shown, args] of [[body, WEB], [replaced, []], [replaced, ['--component', 'API']]]) assert.notStrictEqual(revise(f.a, ['published', ...args], shown).status, 0);
  done(['published', ...WEB], replaced);
  done(['plan'], PLAN);
  assert.match(revise(f.a, ['writing', 'create 03']).stderr, /not known to show this revision/);
  done(['published', ...WEB], ok(f.a, ['publish', '--root', f.root, ...WEB], { input: replaced }));
  done(['writing', 'create 03']);
});

test('ADF: an epic converted from its draft and published with the lone slice\'s body as the history file shows the aborted revision, and published and adopt read it.', () => {
  const f = fixture();
  reviseOn(f.b, { finish: false });
  const c = path.join(f.copy, 'c');
  git(['clone', '-q', f.origin, c], f.copy);
  identify(c);
  fs.mkdirSync(rootOf(c), { recursive: true });
  fs.writeFileSync(path.join(rootOf(c), 'dod.md'), DOD());
  run(f.b, ['revise', 'abort']);
  const aborted = publish(f.b);
  run(c, ['adopt'], { input: aborted.replace(/\*\*Revisions:.*\n/, '') });
  reviseOn(c, { finish: false });
  const lone = path.join(f.copy, 'lone.json');
  const draft = adf(`The epic.\n\n${HANDED}`);
  const epicWith = (args) => cli(c, ['publish', '--root', rootOf(c), ...args], { input: draft });
  for (const [body, args] of [[adf(aborted, 'Web', ...foreign(aborted)), WEB], [adf(aborted), []], [aborted, []]]) {
    fs.writeFileSync(lone, body);
    const r = epicWith(['--history-file', lone, ...args]);
    assert.strictEqual(r.status, 0, r.stderr);
    assert.match(r.stdout, /aborted [0-9a-f]{8}, begun [0-9a-f]{8}\\n/);
    run(c, ['revise', 'plan'], { input: PLAN });
    run(c, ['revise', 'published', ...args], { input: r.stdout });
    const elsewhere = path.join(f.copy, `adopted-${args.length}-${body.length}`, SCOPE);
    fs.mkdirSync(elsewhere, { recursive: true });
    fs.writeFileSync(path.join(elsewhere, 'dod.md'), DOD());
    ok(c, ['adopt', '--root', elsewhere, ...args], { input: r.stdout });
    assert.match(fs.readFileSync(path.join(elsewhere, 'ledger.md'), 'utf8'), /aborted [0-9a-f]{8}, begun/);
  }
  assert.doesNotMatch(epicWith([]).stdout, /aborted/);
  // A lone slice that shows a newer plan refuses, as the body on stdin does.
  handOver(f);
  fs.writeFileSync(lone, adf(publish(f.b)));
  const newer = epicWith(['--history-file', lone]);
  assert.deepStrictEqual([newer.status, newer.stdout], [1, '']);
  assert.match(newer.stderr, /shows a plan revision/);
});

test('Each verb that reads the published state refuses JSON that is no ADF document.', () => {
  const f = fixture();
  run(f.a, ['revise', 'begin', '--session', MAIN]);
  const file = path.join(f.copy, 'body');
  const calls = {
    follow: (body, args) => follow(f, body, args),
    'revise published': (body, args) => revise(f.a, ['published', ...args], body),
    'revise replace': (body, args) => { fs.rmSync(path.join(f.root, 'revision.json'), { force: true }); return replacingWith(f.a, body, args); },
    'dod-merge': (body, args) => { fs.writeFileSync(file, body); return cli(f.a, ['dod-merge', '--root', f.root, '--anchor-body', file, ...args], { input: DOD() }); },
    'publish --history-file': (body, args) => { fs.writeFileSync(file, body); return cli(f.a, ['publish', '--root', f.root, '--history-file', file, ...args], { input: JSON.stringify(doc()) }); },
  };
  const replacingWith = (repo, body, args) => revise(repo, ['replace', '--session', MAIN, ...args], body);
  const read = (r) => [r.status, r.out ?? r.stdout, r.err ?? r.stderr];
  for (const [name, call] of Object.entries(calls)) {
    for (const body of ['null', '[1]', '{"errorMessages":["gone"]}', '{"type":"doc","con']) {
      const [status, out, err] = read(call(body, []));
      assert.ok(status !== 0 && out === '' && /no ADF document/.test(err), `${name} ${body}: ${status} ${out}${err}`);
    }
    const [status, out, err] = read(call(publish(f.b), WEB));
    assert.ok(status !== 0 && out === '' && /--component names a section of an ADF document, and the body is Markdown/.test(err), `${name}: ${status} ${out}${err}`);
  }
  for (const write of [syncOn, tickOn]) {
    const r = write(f.a, '{"errorMessages":["gone"]}');
    assert.deepStrictEqual([r.status, r.stdout], [1, ''], r.stderr);
    assert.match(r.stderr, /no ADF document/);
  }
});
