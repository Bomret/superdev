'use strict';

// Suite for `scope.js slice-branches` (ADR 0354, INV-0204, INV-0194, INV-0009): the listing of a run's local and remote
// slice branches, each merged or unmerged, and the deletion of the merged ones.
// Real git repositories and a real bare remote throughout, copied from one template for each case.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { scopePath, writeOperatorConfig } = require('./scope-setup');
const { copyFixture, templateOnce, SILENT_REMOTE } = require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');
const { fakeGit } = require('./fake-git');

const SCOPE = 'land-me';
const BRANCH = `feat/${SCOPE}`;
const slice = (id, scope = SCOPE) => `slice/${scope}/${id}`;
const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

function commitOn(repo, branch, file, from) {
  git(['checkout', '-q', ...(from ? ['-B', branch, from] : [branch])], repo);
  fs.writeFileSync(path.join(repo, file), `${file}\n`);
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', `feat: ${file}`], repo);
  git(['checkout', '-q', 'main'], repo);
  return git(['rev-parse', branch], repo);
}

// A shipped run with every slice branch still in both places. 01 and 02 landed, each with its range recorded. 03 holds
// work that never landed, and 04 holds no commit of its own. The scope branch is on the remote and base holds none of it.
const RANGES = {};
const template = templateOnce((dir) => {
  const repo = path.join(dir, 'repo');
  const origin = path.join(dir, 'origin');
  fs.mkdirSync(repo);
  git(['init', '-q', '--bare', '-b', 'main', origin], dir);
  git(['init', '-q', '-b', 'main'], repo);
  for (const [key, value] of [['user.email', 'test@example.com'], ['user.name', 'test']]) git(['config', key, value], repo);
  git(['remote', 'add', 'origin', origin], repo);
  git(['commit', '-q', '--allow-empty', '-m', 'init'], repo);
  commitOn(repo, BRANCH, 'design.md', 'main');
  for (const id of ['01', '02']) {
    const base = git(['rev-parse', BRANCH], repo);
    RANGES[id] = `${base}..${commitOn(repo, slice(id), `${id}.md`, BRANCH)}`;
    git(['checkout', '-q', BRANCH], repo);
    git(['merge', '-q', '--no-ff', '-m', `feat: merge\n\nMerged slice: ${slice(id)}`, slice(id)], repo);
    git(['checkout', '-q', 'main'], repo);
  }
  commitOn(repo, slice('03'), '03.md', BRANCH);
  git(['branch', '-q', slice('04'), BRANCH], repo);
  // Another scope whose name begins like this one, with the same landed work.
  git(['branch', '-q', slice('01', `${SCOPE}-too`), slice('01')], repo);
  git(['push', '-q', 'origin', '--all'], repo);
}, 'scope-slice-branches-template-');

function fixture() {
  const copy = copyFixture(template(), 'scope-slice-branches-');
  made.push(copy);
  const repo = path.join(copy, 'repo');
  const origin = path.join(copy, 'origin');
  git(['remote', 'set-url', 'origin', origin], repo);
  const root = path.join(copy, 'runs', SCOPE);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'ledger.md'), [
    `# Ledger — ${SCOPE}`, '', '**Stage:** shipped', `**Branch:** ${BRANCH}`, '',
    '| id | issue | title | type | depends-on | status | range |', '|---|---|---|---|---|---|---|',
    `| 01 | #1 | t | behavior | — | merged | ${RANGES['01']} |`, `| 02 | #2 | t | docs | — | merged | ${RANGES['02']} |`,
    '| 03 | #3 | t | behavior | — | in-review | — |', '| 04 | #4 | t | behavior | — | todo | — |', '',
  ].join('\n'));
  return { copy, repo, origin, root };
}

function run(f, { del = false, remote = 'origin', env = {} } = {}) {
  const args = [scopePath, 'slice-branches', '--root', f.root, ...(remote ? ['--remote', remote] : []), ...(del ? ['--delete-merged'] : [])];
  const r = spawnDecided(process.execPath, args, { cwd: f.repo, encoding: 'utf8', env: { ...process.env, ...env } }, 'scope.js slice-branches');
  return { status: r.status, out: r.stdout, err: r.stderr, lines: r.stdout.split('\n').filter(Boolean) };
}
const tip = (cwd, branch) => {
  const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};
const slicesIn = (cwd) => git(['for-each-ref', '--format=%(refname:short)', 'refs/heads/slice'], cwd).split('\n').filter(Boolean).sort();
const OTHER = slice('01', `${SCOPE}-too`);
const ALL = [slice('01'), slice('02'), slice('03'), slice('04'), OTHER].sort();
const KEPT = [slice('03'), slice('04'), OTHER].sort();
const verdicts = (f, place) => [['merged', '01'], ['merged', '02'], ['unmerged', '03'], ['unmerged', '04']].map(([word, id]) => `${word} ${place} ${slice(id)} ${tip(f.repo, slice(id))}`);
const squash = (f) => {
  git(['merge', '-q', '--squash', BRANCH], f.repo);
  git(['commit', '-q', '-m', 'feat: squashed (#1)'], f.repo);
};

test('#list: each local and remote slice branch of the scope is listed merged or unmerged with its tip, no other scope\'s is, and nothing is deleted.', () => {
  const f = fixture();
  const r = run(f);
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.deepStrictEqual(r.lines, [...verdicts(f, 'local'), ...verdicts(f, 'remote')], r.out + r.err);
  assert.deepStrictEqual([slicesIn(f.repo), slicesIn(f.origin)], [ALL, ALL]);
});

test('#delete: --delete-merged deletes the merged branches in both places, and keeps and names each unmerged one and one with no commit of its own.', () => {
  const f = fixture();
  const kept = [...verdicts(f, 'local'), ...verdicts(f, 'remote')].filter((l) => l.startsWith('unmerged'));
  const r = run(f, { del: true });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.deepStrictEqual(r.lines.filter((l) => l.startsWith('unmerged')), kept, r.out);
  for (const id of ['01', '02']) for (const place of ['local deleted ', 'remote deleted origin ']) assert.ok(r.lines.some((l) => l.startsWith(`${place}${slice(id)} `)), `${place}${id}: ${r.out}`);
  assert.deepStrictEqual([slicesIn(f.repo), slicesIn(f.origin)], [KEPT, KEPT]);
});

test('#printable: a slice branch prints a zero-width character of its id as an escape.', () => {
  const f = fixture();
  git(['branch', '-q', slice('0\u200b5'), slice('03')], f.repo);
  const r = run(f);
  assert.ok(r.lines.includes(`unmerged local ${slice('0\\u{200b}5')} ${tip(f.repo, slice('03'))}`), JSON.stringify(r.out));
});

// The record a handover keeps of the tips it pushed of `branch`.
const recordPushed = (f, branch, sha) => fs.writeFileSync(path.join(f.root, 'pushed-tips.json'), JSON.stringify({ [branch]: [sha] }));

test('#reused-name: an open slice whose tip a handover pushed is unmerged and stays, also where base holds an earlier run\'s merge of the same slice name.', () => {
  const f = fixture();
  commitOn(f.repo, 'earlier', 'earlier.md', 'main');
  git(['merge', '-q', '--no-ff', '-m', `feat: merge\n\nMerged slice: ${slice('03')}`, 'earlier'], f.repo);
  git(['checkout', '-q', BRANCH], f.repo);
  git(['merge', '-q', '-m', 'chore: merge main', 'main'], f.repo);
  git(['checkout', '-q', 'main'], f.repo);
  git(['push', '-q', 'origin', 'main', BRANCH], f.repo);
  const open = tip(f.repo, slice('03'));
  recordPushed(f, slice('03'), open);
  const r = run(f, { del: true });
  for (const place of ['local', 'remote']) assert.ok(r.lines.includes(`unmerged ${place} ${slice('03')} ${open}`), r.out + r.err);
  assert.deepStrictEqual([slicesIn(f.repo), slicesIn(f.origin)], [KEPT, KEPT]);
});

test('#rebased: a landed slice\'s remote branch at a tip from before its rebase stays while that tip is unknown, and goes once the record of pushed tips holds it.', () => {
  const f = fixture();
  const old = commitOn(f.repo, 'before-rebase', 'old.md', 'main');
  git(['push', '-q', '-f', 'origin', `${old}:refs/heads/${slice('01')}`], f.repo);
  assert.ok(run(f).lines.includes(`unmerged remote ${slice('01')} ${old}`));
  recordPushed(f, slice('01'), old);
  const r = run(f, { del: true });
  assert.ok(r.lines.includes(`remote deleted origin ${slice('01')} was ${old}`), r.out + r.err);
  assert.deepStrictEqual(slicesIn(f.origin), KEPT);
});

test('#wip-on-top: a pushed commit on top of a landed slice\'s recorded range reads unmerged in both places and stays.', () => {
  const f = fixture();
  const wip = commitOn(f.repo, slice('01'), 'wip.md');
  git(['push', '-q', 'origin', slice('01')], f.repo);
  recordPushed(f, slice('01'), wip);
  const r = run(f, { del: true });
  for (const place of ['local', 'remote']) assert.ok(r.lines.includes(`unmerged ${place} ${slice('01')} ${wip}`), r.out + r.err);
  assert.deepStrictEqual([tip(f.repo, slice('01')), tip(f.origin, slice('01'))], [wip, wip]);
});

test('#remote-ahead: branches are judged against the scope branch the remote holds, not the local one.', () => {
  const f = fixture();
  // The remote's scope branch never got the merge of 02.
  git(['push', '-q', '-f', 'origin', `${git(['rev-parse', `${BRANCH}~1`], f.repo)}:refs/heads/${BRANCH}`], f.repo);
  const r = run(f, { del: true });
  assert.ok(r.lines.includes(`unmerged remote ${slice('02')} ${tip(f.repo, slice('02'))}`), r.out + r.err);
  assert.deepStrictEqual(slicesIn(f.origin), [slice('02'), ...KEPT].sort());
});

test('#host-deleted: with the remote scope branch gone, the merged ones go once the remote base holds the local scope branch, a base this machine has yet to fetch included.', () => {
  const f = fixture();
  squash(f);
  git(['push', '-q', 'origin', 'main'], f.repo);
  git(['reset', '-q', '--hard', 'HEAD~1'], f.repo);
  git(['push', '-q', 'origin', '--delete', BRANCH], f.repo);
  const r = run(f, { del: true });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.deepStrictEqual([slicesIn(f.repo), slicesIn(f.origin)], [KEPT, KEPT], r.out);
});

test('#base-with-remote-prefix: a base documented as origin/main is asked of the remote by its branch name, so the merged ones go.', () => {
  const f = fixture();
  squash(f);
  git(['push', '-q', 'origin', 'main'], f.repo);
  git(['push', '-q', 'origin', '--delete', BRANCH], f.repo);
  fs.mkdirSync(path.join(f.repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'), '- **Base branch:** `origin/main`\n');
  const r = run(f, { del: true });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.deepStrictEqual([slicesIn(f.repo), slicesIn(f.origin)], [KEPT, KEPT], r.out);
});

test('#host-deleted-unlanded: with the remote scope branch gone and its work only on the local base, every branch is unmerged and stays.', () => {
  const f = fixture();
  squash(f);
  git(['push', '-q', 'origin', '--delete', BRANCH], f.repo);
  const r = run(f, { del: true });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.strictEqual(r.lines.filter((l) => l.startsWith('unmerged ')).length, 8, r.out);
  assert.deepStrictEqual([slicesIn(f.repo), slicesIn(f.origin)], [ALL, ALL]);
});

test('#gone: a remote slice branch that goes between the listing and its delete counts as deleted.', () => {
  const f = fixture();
  const origin = `'${f.origin}'`;
  const env = shim(f, `if [ "$1" = push ]; then "$real" --git-dir=${origin} update-ref -d refs/heads/${slice('01')}; fi`);
  const r = run(f, { del: true, env });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.match(r.out, new RegExp(`^remote gone origin ${slice('01')} `, 'm'));
});

test('#moved: a remote slice branch that moves after it was judged is kept and named, and the call exits 4.', () => {
  const f = fixture();
  const moved = tip(f.repo, slice('03'));
  const env = shim(f, `case "$*" in push*${slice('01')}*) "$real" --git-dir='${f.origin}' update-ref refs/heads/${slice('01')} ${moved};; esac`);
  const r = run(f, { del: true, env });
  assert.strictEqual(r.status, 4, r.out + r.err);
  assert.match(r.out, new RegExp(`^remote kept-moved origin ${slice('01')} `, 'm'));
  assert.strictEqual(tip(f.origin, slice('01')), moved);
});

// A git on PATH that runs `body` first and then the real git, which `$real` names.
function shim(f, body) {
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const bin = path.join(f.copy, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\nreal='${realGit}'\n${body}\nexec "$real" "$@"\n`, { mode: 0o755 });
  return { PATH: `${bin}${path.delimiter}${process.env.PATH}` };
}

for (const [away, set] of [
  ['unreachable', (f) => git(['remote', 'set-url', 'origin', 'https://user:SECRET@127.0.0.1:1/r.git'], f.repo)],
  ['timed-out', (f) => {
    writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: 500 } });
    git(['config', 'remote.origin.uploadpack', SILENT_REMOTE], f.repo);
  }],
]) {
  test(`#away-${away}: an ${away} remote reads unknown, names each local branch with its tip, and deletes nothing in either place.`, () => {
    const f = fixture();
    set(f);
    const r = run(f, { del: true });
    assert.strictEqual(r.status, 3, r.out + r.err);
    assert.match(r.lines[0], new RegExp(`^unknown remote origin: ${away}`), r.out);
    assert.deepStrictEqual(r.lines.slice(1), ['01', '02', '03', '04'].map((id) => `unknown local ${slice(id)} ${tip(f.repo, slice(id))}`));
    assert.doesNotMatch(r.out + r.err, /SECRET|127\.0\.0\.1/);
    assert.deepStrictEqual([slicesIn(f.repo), slicesIn(f.origin)], [ALL, ALL]);
  });
}

test('#no-remote: with no remote configured or given, the local branches are judged against the local scope branch.', () => {
  const f = fixture();
  const r = run(f, { del: true, remote: null });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.deepStrictEqual([slicesIn(f.repo), slicesIn(f.origin)], [KEPT, ALL], r.out);
});

for (const [name, match] of [['listing', '^for-each-ref .*slice'], ['ancestry', '^merge-base --is-ancestor']]) {
  test(`#killed-${name}: a local ${name} read a signal ended is no verdict: the call refuses and deletes nothing.`, () => {
    const f = fixture();
    const r = run(f, { del: true, env: { PATH: fakeGit({ match }).env.PATH } });
    assert.strictEqual(r.status, 1, r.out + r.err);
    assert.match(r.err, /^git \S+ was ended by signal SIGKILL/);
    assert.deepStrictEqual([slicesIn(f.repo), slicesIn(f.origin)], [ALL, ALL]);
  });
}

test('#usage: a missing --root, an unknown flag, and a --base refuse with exit 1.', () => {
  const f = fixture();
  for (const args of [[], ['--root', f.root, '--force'], ['--root', f.root, '--base', 'main']]) {
    const r = spawnDecided(process.execPath, [scopePath, 'slice-branches', ...args], { cwd: f.repo, encoding: 'utf8' }, 'scope.js slice-branches');
    assert.strictEqual(r.status, 1, `${args.join(' ')}: ${r.stdout}`);
    assert.match(r.stderr, /^slice-branches(:| needs)/, r.stderr);
  }
});

test('#base-other-remote-prefix: a branch the remote holds under a base documented with another remote\'s prefix deletes nothing.', () => {
  const f = fixture();
  squash(f);
  git(['remote', 'add', 'upstream', path.join(f.copy, 'nowhere')], f.repo);
  git(['push', '-q', 'origin', 'main:refs/heads/upstream/main'], f.repo);
  git(['push', '-q', 'origin', '--delete', BRANCH], f.repo);
  fs.mkdirSync(path.join(f.repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'), '- **Base branch:** `upstream/main`\n');
  const r = run(f, { del: true });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.deepStrictEqual([slicesIn(f.repo), slicesIn(f.origin)], [ALL, ALL], r.out);
});

test('#base-own-remote-prefix: a base documented as origin/upstream/main is the branch upstream/main of origin, so the slices it holds are deleted.', () => {
  const f = fixture();
  squash(f);
  git(['remote', 'add', 'upstream', path.join(f.copy, 'nowhere')], f.repo);
  git(['push', '-q', 'origin', 'main:refs/heads/upstream/main'], f.repo);
  git(['push', '-q', 'origin', '--delete', BRANCH], f.repo);
  fs.mkdirSync(path.join(f.repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'), '- **Remote:** `origin`\n- **Base branch:** `origin/upstream/main`\n');
  const r = run(f, { del: true });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.deepStrictEqual([slicesIn(f.repo), slicesIn(f.origin)], [KEPT, KEPT], r.out);
});
