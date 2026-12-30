'use strict';

// Suite for `scope.js fetch-run` (ADR 0354, INV-0009): a run adopted on another machine gets its branches from the remote,
// and a first start names the slice branches the remote already holds.
// Real git repositories and a real bare remote throughout, copied from one template for each case. `f.a` is the first
// machine's clone, and `machineB` makes the second one.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { scopePath, writeOperatorConfig } = require('./scope-setup');
const { copyFixture, templateOnce, SILENT_REMOTE } = require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');
const { fakeGit, calls } = require('./fake-git');

const SCOPE = 'move-me';
const BRANCH = `feat/${SCOPE}`;
const INTEGRATION = `integration/${SCOPE}`;
const slice = (id, scope = SCOPE) => `slice/${scope}/${id}`;
const WIP = 'Work in progress: this commit finishes no slice.';
const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const tip = (cwd, branch) => {
  const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};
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
// Commits `file` on `branch`, cut from `from` where given, and leaves the clone on main.
function commitOn(repo, branch, file, { from, message } = {}) {
  git(['checkout', '-q', ...(from ? ['-B', branch, from] : [branch])], repo);
  const sha = commit(repo, file, message);
  git(['checkout', '-q', 'main'], repo);
  return sha;
}

// Machine A stopped in the middle of slice 02: 01 landed on the scope branch, 02 ends on a work-in-progress commit, and 03
// has not started. Every branch is on the remote, as a handover leaves it.
const template = templateOnce((dir) => {
  const a = path.join(dir, 'a');
  fs.mkdirSync(a);
  git(['init', '-q', '--bare', '-b', 'main', path.join(dir, 'origin')], dir);
  git(['init', '-q', '-b', 'main'], a);
  identify(a);
  git(['remote', 'add', 'origin', path.join(dir, 'origin')], a);
  commit(a, 'README.md');
  commitOn(a, BRANCH, 'design.md', { from: 'main' });
  commitOn(a, slice('01'), '01.md', { from: BRANCH });
  git(['checkout', '-q', BRANCH], a);
  git(['merge', '-q', '--no-ff', '-m', `feat: merge\n\nMerged slice: ${slice('01')}`, slice('01')], a);
  git(['branch', '-q', '-D', slice('01')], a);
  git(['checkout', '-q', 'main'], a);
  commitOn(a, slice('02'), '02-first.md', { from: BRANCH });
  commitOn(a, slice('02'), '02-wip.md', { message: `feat: half of it\n\n${WIP}` });
  git(['push', '-q', 'origin', '--all'], a);
}, 'scope-fetch-run-template-');

const ROWS = { '01': 'merged', '02': 'in-progress', '03': 'todo' };
function fixture() {
  const copy = copyFixture(template(), 'scope-fetch-run-');
  made.push(copy);
  const f = { copy, a: path.join(copy, 'a'), origin: path.join(copy, 'origin') };
  git(['remote', 'set-url', 'origin', f.origin], f.a);
  return f;
}
const cli = (cwd, args, { input = '', env = process.env } = {}) =>
  spawnDecided(process.execPath, [scopePath, ...args], { cwd, encoding: 'utf8', input, env }, `scope.js ${args[0]}`);

// The anchor body machine A published last, its slice table holding `rows`.
const published = (rows = ROWS, stage = 'implementing') => ['## Run state', '<!-- scope-run-state -->', '',
  `**Stage:** ${stage}`, `**Branch:** ${BRANCH}`, '**Anchor:** #1 — move', '',
  '| id | issue | title | type | depends-on | status | range |', '|---|---|---|---|---|---|---|',
  ...Object.entries(rows).map(([id, status]) => `| ${id} | #${Number(id) || 9} | t | behavior | — | ${status} | — |`), '',
  '<!-- /scope-run-state -->', ''].join('\n');

// A second clone with the published run adopted in it. `clone` holds further `git clone` arguments.
function machineB(f, { rows, clone = [], stage } = {}) {
  const b = path.join(f.copy, 'b');
  git(['clone', '-q', ...clone, `file://${f.origin}`, b], f.copy);
  identify(b);
  const root = path.join(b, '.superdev', 'scopes', SCOPE);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), '- [ ] The fixture run is done\n');
  const adopted = cli(b, ['adopt', '--root', root], { input: published(rows, stage) });
  assert.strictEqual(adopted.status, 0, adopted.stderr);
  return { b, root };
}
function fetchRun({ b, root }, { env, args = [], remote = 'origin' } = {}) {
  const r = cli(b, ['fetch-run', '--root', root, '--remote', remote, ...args], { env });
  return { status: r.status, out: r.stdout, err: r.stderr, lines: r.stdout.split('\n').filter(Boolean) };
}
const branches = (cwd) => git(['for-each-ref', '--format=%(refname:short) %(objectname)', 'refs/heads'], cwd).split('\n').filter((l) => !l.startsWith('main '));
const record = (m) => {
  const file = path.join(m.root, 'pushed-tips.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
};
const ledger = (m) => fs.readFileSync(path.join(m.root, 'ledger.md'), 'utf8');

for (const [name, clone] of [['full-clone', []], ['single-branch', ['--single-branch', '--branch', 'main']]]) {
  test(`#resume-${name}: a second clone gets the scope branch and the open slice branch with its work-in-progress commit, and records the slice tip as built on.`, () => {
    const f = fixture();
    const m = machineB(f, { clone });
    const r = fetchRun(m);
    assert.strictEqual(r.status, 0, r.out + r.err);
    const [scope, open] = [BRANCH, slice('02')].map((b) => tip(f.a, b));
    assert.deepStrictEqual(r.lines, [`created ${BRANCH} ${scope}`, `created ${slice('02')} ${open}`]);
    assert.deepStrictEqual(branches(m.b), [`${BRANCH} ${scope}`, `${slice('02')} ${open}`]);
    assert.ok(git(['log', '-1', '--format=%B', slice('02')], m.b).includes(WIP));
    assert.deepStrictEqual(record(m), { [slice('02')]: [open], confirmed: { [BRANCH]: scope, [slice('02')]: open } });
    // The recorded tip lets this machine replace the slice branch it now builds on.
    git(['checkout', '-q', slice('02')], m.b);
    git(['commit', '-q', '--amend', '-m', 'feat: all of it'], m.b);
    const pushed = cli(m.b, ['handover', '--root', m.root, '--remote', 'origin', '--base', 'main']);
    assert.ok(pushed.stdout.includes(`overwritten ${slice('02')}\n`), pushed.stdout + pushed.stderr);
  });
}

// A run root is changed by a stop in nothing: the ledger, the branches, and the record of slice tips stand as they were.
function unchanged(m, before) {
  assert.deepStrictEqual({ ledger: ledger(m), branches: branches(m.b), record: record(m) }, before);
}
const state = (m) => ({ ledger: ledger(m), branches: branches(m.b), record: record(m) });

for (const [name, set, word] of [
  ['unreachable', (m) => git(['remote', 'set-url', 'origin', 'https://user:SECRET@127.0.0.1:1/r.git'], m.b), 'unreachable'],
  ['listing-timed-out', (m) => {
    writeOperatorConfig(m.b, { 'code-host': { pushTimeoutMs: 500 } });
    git(['config', 'remote.origin.uploadpack', SILENT_REMOTE], m.b);
  }, 'timed-out'],
  ['listing-killed', () => fakeGit({ match: '^ls-remote' }).env, 'timed-out'],
  ['fetch-killed', () => fakeGit({ match: '^fetch' }).env, 'timed-out'],
  ['fetch-refused', (m, f) => fs.rmSync(path.join(f.origin, 'objects'), { recursive: true }), 'unreachable'],
]) {
  test(`#stop-${name}: the call exits 3 and names no address, no branch and no row changed, and the next call still finds the fetch pending.`, () => {
    const f = fixture();
    const m = machineB(f);
    const before = state(m);
    const r = fetchRun(m, { env: set(m, f) });
    assert.strictEqual(r.status, 3, r.out + r.err);
    assert.strictEqual(r.lines[0], `${word} origin`, r.out);
    assert.doesNotMatch(r.out + r.err, /SECRET|127\.0\.0\.1/);
    unchanged(m, before);
    assert.ok(fs.existsSync(path.join(m.root, 'fetch-pending')));
  });
}

test('#stop-local-read: a local read a signal ended is no verdict, and no branch changed.', () => {
  const f = fixture();
  const m = machineB(f);
  const before = state(m);
  const r = fetchRun(m, { env: fakeGit({ match: '^for-each-ref' }).env });
  assert.strictEqual(r.status, 1, r.out + r.err);
  assert.match(r.err, /^git for-each-ref was ended by signal SIGKILL/);
  unchanged(m, before);
});

test('#pending: an adopt leaves the fetch pending, and a clean fetch-run ends that.', () => {
  const m = machineB(fixture());
  assert.ok(fs.existsSync(path.join(m.root, 'fetch-pending')));
  assert.strictEqual(fetchRun(m).status, 0);
  assert.ok(!fs.existsSync(path.join(m.root, 'fetch-pending')));
});

test('#pending-rotated: a fresh run over a closed ledger inherits no pending fetch.', () => {
  const m = machineB(fixture());
  fs.writeFileSync(path.join(m.root, 'ledger.md'), ledger(m).replace('**Stage:** implementing', '**Stage:** closed'));
  const init = cli(m.b, ['init', BRANCH, 'implementing'], { input: JSON.stringify({ anchor: '#1', slices: [{ id: '01', issue: '#2', title: 't', type: 'behavior' }] }) });
  assert.strictEqual(init.status, 0, init.stderr);
  assert.ok(!fs.existsSync(path.join(m.root, 'fetch-pending')));
});

test('#moved: a branch replaced on the remote between the listing and the fetch stops the call, and no branch and no row changed.', () => {
  const f = fixture();
  const replacement = commitOn(f.a, 'replacement', 'other.md', { from: BRANCH });
  git(['push', '-q', 'origin', 'replacement'], f.a);
  // This clone holds the scope's branches in no form, so the listed tip can reach it by the fetch alone.
  const m = machineB(f, { clone: ['--single-branch', '--branch', 'main'] });
  const before = state(m);
  // Each remote call starts this in place of git-upload-pack: the first serves the listing, and the second replaces the branch.
  const wrapper = path.join(f.copy, 'upload-pack.sh');
  const listing = path.join(f.copy, 'listing-served');
  fs.writeFileSync(wrapper, `#!/bin/sh
if [ -e '${listing}' ]; then git --git-dir='${f.origin}' update-ref 'refs/heads/${slice('02')}' ${replacement}; fi
: > '${listing}'
exec git upload-pack "$@"
`, { mode: 0o755 });
  git(['config', 'remote.origin.uploadpack', `'${wrapper}'`], m.b);
  const r = fetchRun(m);
  assert.strictEqual(r.status, 3, r.out + r.err);
  assert.strictEqual(r.lines[0], `moved ${slice('02')}`, r.out);
  unchanged(m, before);
  assert.ok(fs.existsSync(path.join(m.root, 'fetch-pending')));
});

test('#deleted-before-fetch: a branch deleted between the listing and the fetch reads moved, never unreachable.', () => {
  const m = machineB(fixture());
  const before = state(m);
  const real = require('node:child_process').execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = path.join(m.b, '..', 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh
if [ "$1" = fetch ]; then echo "fatal: couldn't find remote ref refs/heads/${slice('02')}" >&2; exit 128; fi
exec '${real}' "$@"
`, { mode: 0o755 });
  const r = fetchRun(m, { env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` } });
  assert.deepStrictEqual([r.status, r.lines[0]], [3, `moved ${slice('02')}`], r.out + r.err);
  unchanged(m, before);
});

test('#integration: the integration branch of the run comes with its scope branch.', () => {
  const f = fixture();
  const batch = commitOn(f.a, INTEGRATION, 'batch.md', { from: BRANCH });
  git(['push', '-q', 'origin', INTEGRATION], f.a);
  const m = machineB(f);
  assert.ok(fetchRun(m).lines.includes(`created ${INTEGRATION} ${batch}`));
  assert.strictEqual(tip(m.b, INTEGRATION), batch);
});

test('#not-in-ledger: a slice branch no row names, one that forms no slice id, and another scope\'s are not fetched, and only the scope\'s own are named.', () => {
  const f = fixture();
  const names = [slice('99'), slice('sub/nested'), slice('-x'), slice('02', `${SCOPE}-too`)];
  for (const name of names) git(['push', '-q', 'origin', `${BRANCH}:refs/heads/${name}`], f.a);
  // A row whose id is a path: the branch of that name is on the remote, and the id still reaches no git argument.
  const at = tip(f.a, BRANCH);
  const m = machineB(f);
  fs.writeFileSync(path.join(m.root, 'ledger.md'), ledger(m).replace('| 03 |', '| sub/nested |'));
  const fake = fakeGit({ match: '^no-such-call' });
  const r = fetchRun(m, { env: fake.env });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.deepStrictEqual(r.lines.filter((l) => l.startsWith('not-in-ledger ')).sort(), [slice('-x'), slice('99'), slice('sub/nested')].map((n) => `not-in-ledger ${n} ${at}`));
  assert.deepStrictEqual(branches(m.b).map((l) => l.split(' ')[0]), [BRANCH, slice('02')]);
  // Whole names are compared, because a path in a call holds the fixture directory's random name.
  const words = calls(fake.log).flatMap((c) => c.split(/[\s:]+/)).map((w) => w.replace(/^[+^]/, '').replace(/[\^~].*$/, ''));
  assert.ok(words.includes(`refs/heads/${slice('02')}`), 'a name that is fetched is found');
  assert.deepStrictEqual(words.filter((w) => names.some((n) => w === n || w.endsWith(`/${n}`))), []);
});

// Machine B with the run fetched once, then machine A going one commit further on the scope branch and on slice 02.
function movedOn(f) {
  const m = machineB(f);
  assert.strictEqual(fetchRun(m).status, 0);
  const ahead = { scope: commitOn(f.a, BRANCH, 'more.md'), open: commitOn(f.a, slice('02'), '02-more.md') };
  git(['push', '-q', 'origin', '--all'], f.a);
  return { m, ahead };
}

test('#forwarded: a branch that is only behind moves forward, a checked-out one together with its files, and one ahead of the remote stays.', () => {
  const f = fixture();
  const { m, ahead } = movedOn(f);
  const tree = path.join(m.root, 'scopetree');
  git(['worktree', 'add', '-q', tree, BRANCH], m.b);
  const own = commitOn(m.b, INTEGRATION, 'own.md', { from: BRANCH });
  git(['push', '-q', 'origin', `${tip(m.b, BRANCH)}:refs/heads/${INTEGRATION}`], m.b);
  const r = fetchRun(m);
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.deepStrictEqual(r.lines.map((l) => l.split(' ').slice(0, 2).join(' ')), [`forwarded ${BRANCH}`, `ahead ${INTEGRATION}`, `forwarded ${slice('02')}`]);
  assert.deepStrictEqual([BRANCH, INTEGRATION, slice('02')].map((b) => tip(m.b, b)), [ahead.scope, own, ahead.open]);
  assert.ok(fs.existsSync(path.join(tree, 'more.md')), 'the worktree holds the new file');
  assert.strictEqual(git(['status', '--porcelain'], tree), '');
  assert.ok(record(m)[slice('02')].includes(ahead.open));
});

test('#diverged: one diverged branch stops the call, and no branch moves, the ones that are only behind included.', () => {
  const f = fixture();
  const { m, ahead } = movedOn(f);
  const own = commitOn(m.b, slice('02'), 'own.md');
  const before = state(m);
  const r = fetchRun(m);
  assert.strictEqual(r.status, 3, r.out + r.err);
  assert.strictEqual(r.lines[0], `diverged ${slice('02')} ${ahead.open}`);
  assert.ok(r.out.includes(own));
  unchanged(m, before);
});

test('#blocked: a worktree whose local change the move would overwrite keeps branch and file, and the fetch stays pending.', () => {
  const f = fixture();
  const m = machineB(f);
  git(['branch', '-q', '--no-track', BRANCH, `origin/${BRANCH}~1`], m.b);
  const tree = path.join(m.root, 'scopetree');
  git(['worktree', 'add', '-q', tree, BRANCH], m.b);
  fs.writeFileSync(path.join(tree, '01.md'), 'mine\n');
  const at = tip(m.b, BRANCH);
  const r = fetchRun(m);
  assert.strictEqual(r.status, 3, r.out + r.err);
  assert.ok(r.lines.includes(`blocked ${BRANCH} ${tip(f.a, BRANCH)}`), r.out);
  assert.strictEqual(tip(m.b, BRANCH), at);
  assert.strictEqual(fs.readFileSync(path.join(tree, '01.md'), 'utf8'), 'mine\n');
  assert.ok(fs.existsSync(path.join(m.root, 'fetch-pending')));
});

test('#blocked-ignored: an ignored file at a path the remote tracks is not overwritten, and the branch reads blocked.', () => {
  const f = fixture();
  const m = machineB(f);
  git(['branch', '-q', '--no-track', BRANCH, `origin/${BRANCH}~1`], m.b);
  const tree = path.join(m.root, 'scopetree');
  git(['worktree', 'add', '-q', tree, BRANCH], m.b);
  fs.appendFileSync(path.join(m.b, '.git', 'info', 'exclude'), '01.md\n');
  fs.writeFileSync(path.join(tree, '01.md'), 'mine\n');
  const r = fetchRun(m);
  assert.strictEqual(fs.readFileSync(path.join(tree, '01.md'), 'utf8'), 'mine\n');
  assert.strictEqual(r.status, 3, r.out + r.err);
  assert.ok(r.lines.includes(`blocked ${BRANCH} ${tip(f.a, BRANCH)}`), r.out);
  assert.match(r.out, /ignored file/);
});

test('#printable: a slice branch prints the bidirectional characters of its id as escapes, whether it is created or stops the call.', () => {
  const f = fixture();
  const odd = slice('0\u202e4');
  commitOn(f.a, odd, '04.md', { from: BRANCH });
  git(['push', '-q', 'origin', odd], f.a);
  const m = machineB(f, { rows: { ...ROWS, '0\u202e4': 'in-progress' } });
  const created = fetchRun(m);
  assert.ok(created.lines.includes(`created ${slice('0\\u{202e}4')} ${tip(f.a, odd)}`), JSON.stringify(created.out));
  commitOn(m.b, odd, 'own.md');
  commitOn(f.a, odd, 'theirs.md');
  git(['push', '-q', 'origin', odd], f.a);
  const diverged = fetchRun(m);
  assert.strictEqual(diverged.lines[0], `diverged ${slice('0\\u{202e}4')} ${tip(f.a, odd)}`, JSON.stringify(diverged.out));
});

test('#missing: a scope branch neither the remote nor this machine has stops the call.', () => {
  const f = fixture();
  git(['push', '-q', 'origin', '--delete', BRANCH], f.a);
  const m = machineB(f);
  const r = fetchRun(m);
  assert.strictEqual(r.status, 3, r.out + r.err);
  assert.strictEqual(r.lines[0], `missing ${BRANCH}`);
  assert.deepStrictEqual(branches(m.b), []);
});

// A first start finds the slice branches an earlier run of the scope name left.
test('#first-start: each slice branch of the scope and its integration branch on the remote is named with its delete command, and nothing is fetched.', () => {
  const f = fixture();
  git(['push', '-q', 'origin', `${BRANCH}:refs/heads/${INTEGRATION}`, `${BRANCH}:refs/heads/${slice("a;b'c")}`, `${BRANCH}:refs/heads/${slice('02', `${SCOPE}-too`)}`], f.a);
  const m = machineB(f, { stage: 'planned', rows: { '02': 'todo' } });
  const before = state(m);
  const r = fetchRun(m, { args: ['--first-start'] });
  assert.strictEqual(r.status, 3, r.out + r.err);
  const at = tip(f.a, BRANCH);
  assert.deepStrictEqual(r.lines, [
    `taken ${INTEGRATION} ${at}`, `  delete by hand: git push origin --delete ${INTEGRATION}`,
    `taken ${slice('02')} ${tip(f.a, slice('02'))}`, `  delete by hand: git push origin --delete ${slice('02')}`,
    `taken ${slice("a;b'c")} ${at}`, `  delete by hand: git push origin --delete '${slice("a;b'\\''c")}'`,
  ]);
  unchanged(m, before);
});

test('#first-start-free: with no such branch on the remote the call exits 0, also with no ledger, and a remote it cannot read exits 3 with its outcome.', () => {
  const f = fixture();
  git(['push', '-q', 'origin', '--delete', slice('02')], f.a);
  const m = machineB(f);
  fs.rmSync(path.join(m.root, 'ledger.md'));
  const free = fetchRun(m, { args: ['--first-start'] });
  assert.deepStrictEqual([free.status, free.lines], [0, [`free ${SCOPE}`]], free.err);
  const away = fetchRun(m, { args: ['--first-start'], env: fakeGit({ match: '^ls-remote' }).env });
  assert.deepStrictEqual([away.status, away.lines[0]], [3, 'timed-out origin'], away.err);
});

test('#usage: a missing --root or --remote, an unknown flag, a --base, and a run root that is no scope name refuse with exit 1.', () => {
  const m = machineB(fixture());
  for (const args of [['--remote', 'origin'], ['--root', m.root], ['--root', m.root, '--remote', 'origin', '--force'], ['--root', m.root, '--remote', 'origin', '--base', 'main'], ['--root', path.join(m.root, 'a*'), '--remote', 'origin']]) {
    const r = cli(m.b, ['fetch-run', ...args]);
    assert.strictEqual(r.status, 1, `${args.join(' ')}: ${r.stdout}`);
    assert.match(r.stderr, /^fetch-run(:| needs)/, r.stderr);
  }
});

// The state after the fetch, as run init and the playbooks act on it: `scope.js interfaces` names the landed slices, and the
// ledger's rows follow it.
const landed = (m) => {
  const base = cli(m.b, ['base', 'resolve', '--branch', BRANCH, '--base', 'main', '--root', m.root]).stdout.trim();
  const r = cli(m.b, ['interfaces', '--root', m.root, '--base', base]);
  assert.strictEqual(r.status, 0, r.stderr);
  return r.stdout.split('\n').filter(Boolean);
};

for (const into of [BRANCH, INTEGRATION]) {
  test(`#landed-${into}: a slice that landed after the last publish reads as merged with its range on the second machine, with its leftover slice branch still on the remote.`, () => {
    const f = fixture();
    if (into === INTEGRATION) git(['branch', '-q', INTEGRATION, BRANCH], f.a);
    const range = `${git(['merge-base', BRANCH, slice('02')], f.a)}..${commitOn(f.a, slice('02'), '02-last.md')}`;
    git(['checkout', '-q', into], f.a);
    git(['merge', '-q', '--no-ff', '-m', `feat: merge\n\nMerged slice: ${slice('02')}`, slice('02')], f.a);
    git(['push', '-q', 'origin', '--all'], f.a);
    const m = machineB(f);
    assert.strictEqual(fetchRun(m).status, 0);
    const lines = landed(m);
    assert.deepStrictEqual(lines.map((l) => l.split(' ')[1]), ['01', '02']);
    assert.strictEqual(lines[1], `merged 02 ${range}`);
    const row = cli(m.b, ['slice', '02', 'merged', '--range', range, '--root', m.root]);
    assert.strictEqual(row.status, 0, row.stderr);
    // The recorded range is what lets the next handover delete the leftover branch.
    const pushed = cli(m.b, ['handover', '--root', m.root, '--remote', 'origin', '--base', 'main']);
    assert.ok(pushed.stdout.includes(`deleted ${slice('02')}\n`), pushed.stdout + pushed.stderr);
  });
}

test('#todo-with-branch: a slice still todo in the published state has its branch here after the fetch, and reads as not landed.', () => {
  const f = fixture();
  const m = machineB(f, { rows: { ...ROWS, '02': 'todo' } });
  assert.ok(fetchRun(m).lines.includes(`created ${slice('02')} ${tip(f.a, slice('02'))}`));
  assert.deepStrictEqual(landed(m).map((l) => l.split(' ')[1]), ['01']);
  const tree = path.join(m.root, 'slicetrees', '02');
  git(['worktree', 'add', '-q', tree, slice('02')], m.b);
  assert.ok(fs.existsSync(path.join(tree, '02-wip.md')));
});
