'use strict';

// Suite for `scope.js abandon inventory` and `abandon apply` (ADR 0288, INV-0211, INV-0009): the items a run owns, the marks
// that show lost work, the refusals, the run lock, the token that hashes the item lines, and the teardown that token binds.
// Real git repositories, worktrees, and a real bare remote. The repository and its remote are built once into a template and
// copied for each case.

const { test, after } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { scopePath, writeOperatorConfig } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { spawnDecided, boundFromSamples } = require('./spawn-verdict');
const { verbAbandon } = require('../plugin/lib/abandon.js');

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const SCOPE = 'demo';
const BRANCH = `feat/${SCOPE}`;

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function commit(repo, file, body, msg) {
  fs.writeFileSync(path.join(repo, file), body);
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', msg], repo);
  return git(['rev-parse', 'HEAD'], repo);
}

const template = templateOnce((dir) => {
  const repo = path.join(dir, 'repo');
  const origin = path.join(dir, 'origin');
  fs.mkdirSync(repo);
  fs.mkdirSync(origin);
  git(['init', '-q', '--bare', '-b', 'main'], origin);
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 'test@example.com'], repo);
  git(['config', 'user.name', 'test'], repo);
  fs.mkdirSync(path.join(repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'docs', 'agents', 'code-management.md'), '- **Remote:** `origin`.\n');
  commit(repo, 'README.md', 'x\n', 'init');
  git(['remote', 'add', 'origin', origin], repo);
  git(['push', '-q', 'origin', 'main'], repo);
}, 'scope-abandon-template-');

// A run at `implementing`: a scopetree on the scope branch pushed to origin and advanced past main, two slicetrees (the
// first with an untracked file), two slice branches, staged pages, and on origin a `refs/superdev/<scope>` ref such as an
// earlier release sent, which abandon leaves alone (ADR 0353).
function fixture({ stage = 'implementing', ledger } = {}) {
  const copy = copyFixture(template(), 'scope-abandon-');
  made.push(copy);
  const repo = path.join(copy, 'repo');
  const origin = path.join(copy, 'origin');
  git(['remote', 'set-url', 'origin', origin], repo);
  const root = path.join(repo, '.superdev', 'scopes', SCOPE);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'ledger.md'), ledger || `# Ledger — ${SCOPE}\n\n**Stage:** ${stage}\n**Branch:** ${BRANCH}\n`);
  const scopetree = path.join(root, 'scopetree');
  git(['worktree', 'add', '-q', '-b', BRANCH, scopetree, 'main'], repo);
  commit(scopetree, 'scope.md', 'work\n', 'feat: scope work');
  git(['push', '-q', 'origin', BRANCH], repo);
  git(['fetch', '-q', 'origin'], repo);
  for (const id of ['01', '02']) {
    const tree = path.join(root, 'slicetrees', id);
    git(['worktree', 'add', '-q', '-b', `slice/${SCOPE}/${id}`, tree, BRANCH], repo);
    commit(tree, `slice-${id}.md`, 'slice\n', `feat: slice ${id}`);
  }
  fs.writeFileSync(path.join(root, 'slicetrees', '01', 'untracked.txt'), 'new\n');
  const pending = path.join(repo, '.superdev', 'kb-pending', SCOPE);
  fs.mkdirSync(pending, { recursive: true });
  fs.writeFileSync(path.join(pending, 'page.md'), '# page\n');
  git(['push', '-q', 'origin', `${BRANCH}:refs/superdev/${SCOPE}`], repo);
  return { repo, origin, root, scopetree, copy };
}

function inv(f, { extra = ['--remote', 'origin'], cwd, root, env } = {}) {
  const result = spawnDecided(process.execPath, [scopePath, 'abandon', 'inventory', '--root', root || f.root, '--base', 'main', ...extra], {
    cwd: cwd || f.repo, encoding: 'utf8', env: env || process.env
  }, 'scope.js abandon inventory');
  const lines = result.stdout.split('\n').filter(Boolean);
  const last = lines[lines.length - 1] || '';
  return {
    status: result.status,
    err: result.stderr,
    out: result.stdout,
    items: lines.filter((l) => !l.startsWith('token ')).map((l) => l.split('\t')),
    token: last.startsWith('token ') ? last.slice(6) : null,
  };
}

const find = (r, kind, subject) => r.items.find((i) => i[0] === kind && (!subject || i[1].includes(subject)));

test('#module: the verb\'s module exports the entry `scope.js abandon` calls.', () => {
  assert.strictEqual(typeof verbAbandon, 'function');
});

test('the inventory lists every item with its tip and marks the dirty tree, the uncontained branches, and the staged pages', () => {
  const f = fixture();
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  const sliceTip = (id) => git(['rev-parse', `refs/heads/slice/${SCOPE}/${id}`], f.repo);
  const scopeTip = git(['rev-parse', `refs/heads/${BRANCH}`], f.repo);
  const w01 = find(r, 'worktree', 'slicetrees/01');
  assert.ok(w01.includes('dirty'), 'slicetree 01 is dirty');
  assert.ok(w01.some((m) => m.startsWith('status=')));
  assert.ok(!find(r, 'worktree', 'slicetrees/02').includes('dirty'));
  assert.strictEqual(find(r, 'worktree', 'scopetree')[2], scopeTip);
  assert.deepStrictEqual(find(r, 'slice-branch', '/01').slice(2), [sliceTip('01'), 'uncontained 2', 'loss']);
  assert.strictEqual(find(r, 'slice-branch', '/02')[2], sliceTip('02'));
  assert.deepStrictEqual(find(r, 'scope-branch').slice(2), [scopeTip, 'uncontained 1']);
  assert.deepStrictEqual(find(r, 'scope-tracking').slice(2), [scopeTip, 'uncontained 1']);
  assert.deepStrictEqual(find(r, 'scope-remote').slice(1), ['origin refs/heads/feat/demo', scopeTip, 'uncontained 1']);
  assert.ok(!r.out.includes('run-state') && !r.out.includes('refs/superdev'), r.out);
  assert.deepStrictEqual(find(r, 'kb-pending').slice(3), ['pages=1', 'loss']);
  assert.deepStrictEqual(r.items[r.items.length - 1].slice(0, 2), ['run-root', fs.realpathSync(f.root)]);
  assert.ok(r.items.findIndex((i) => i[0] === 'worktree') < r.items.findIndex((i) => i[0] === 'slice-branch'), 'worktrees print first');
  assert.ok(r.items.findIndex((i) => i[1].endsWith('scopetree')) > r.items.findIndex((i) => i[1].endsWith('slicetrees/02')), 'the scopetree follows the slicetrees');
});

test('a remote scope branch ahead of the local one is listed with its own tip and its own uncontained count', () => {
  const f = fixture();
  const other = path.join(f.copy, 'other');
  git(['clone', '-q', f.origin, other], f.copy);
  git(['config', 'user.email', 't@example.com'], other);
  git(['config', 'user.name', 't'], other);
  git(['checkout', '-q', BRANCH], other);
  commit(other, 'a.md', 'a\n', 'feat: a');
  const ahead = commit(other, 'b.md', 'b\n', 'feat: b');
  git(['push', '-q', 'origin', BRANCH], other);
  git(['fetch', '-q', 'origin'], f.repo);
  const r = inv(f);
  assert.deepStrictEqual(find(r, 'scope-remote').slice(2), [ahead, 'uncontained 3']);
  assert.strictEqual(find(r, 'scope-branch')[3], 'uncontained 1');
});

test('a remote tip whose commits are not fetched is marked unknown', () => {
  const f = fixture();
  const other = path.join(f.copy, 'other');
  git(['clone', '-q', f.origin, other], f.copy);
  git(['config', 'user.email', 't@example.com'], other);
  git(['config', 'user.name', 't'], other);
  git(['checkout', '-q', BRANCH], other);
  commit(other, 'a.md', 'a\n', 'feat: a');
  git(['push', '-q', 'origin', BRANCH], other);
  const r = inv(f);
  assert.match(find(r, 'scope-remote')[3], /^unknown /);
});

test('two inventories of an unchanged repository print the same token', () => {
  const f = fixture();
  assert.strictEqual(inv(f).token, inv(f).token);
  assert.match(inv(f).token, /^[0-9a-f]{64}$/);
});

test('a new commit on a listed branch, a new untracked file, or a new slice branch changes the token', () => {
  const f = fixture();
  const t0 = inv(f).token;
  commit(path.join(f.root, 'slicetrees', '02'), 'more.md', 'm\n', 'feat: more');
  const t1 = inv(f).token;
  assert.notStrictEqual(t1, t0);
  fs.writeFileSync(path.join(f.root, 'slicetrees', '01', 'second.txt'), 's\n');
  const t2 = inv(f).token;
  assert.notStrictEqual(t2, t1);
  git(['branch', `slice/${SCOPE}/03`, 'main'], f.repo);
  assert.notStrictEqual(inv(f).token, t2);
});

test('a further edit to an already modified tracked file changes the token', () => {
  const f = fixture();
  const file = path.join(f.root, 'slicetrees', '01', 'slice-01.md');
  fs.writeFileSync(file, 'edit one\n');
  const t1 = inv(f).token;
  fs.writeFileSync(file, 'edit two\n');
  assert.notStrictEqual(inv(f).token, t1);
});

test('new content in an already listed untracked file changes the token', () => {
  const f = fixture();
  const t0 = inv(f).token;
  fs.writeFileSync(path.join(f.root, 'slicetrees', '01', 'untracked.txt'), 'changed\n');
  assert.notStrictEqual(inv(f).token, t0);
});

test('a deleted tracked file is inventoried as dirty', () => {
  const f = fixture();
  fs.rmSync(path.join(f.root, 'slicetrees', '01', 'slice-01.md'));
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.ok(find(r, 'worktree', 'slicetrees/01').includes('dirty'));
});

test('drafts and the capture patch are listed with their content hash', () => {
  const f = fixture();
  const sd = path.join(f.repo, '.superdev');
  for (const n of [`dod-draft-${SCOPE}.md`, `slice-draft-${SCOPE}.md`, `captures-${SCOPE}.patch`]) fs.writeFileSync(path.join(sd, n), `${n}\n`);
  const r = inv(f);
  for (const n of [`dod-draft-${SCOPE}.md`, `slice-draft-${SCOPE}.md`, `captures-${SCOPE}.patch`]) {
    const item = find(r, 'file', n);
    assert.ok(item, n);
    assert.strictEqual(item[2], crypto.createHash('sha256').update(`${n}\n`).digest('hex').slice(0, 16));
  }
});

test('the scope branch checked out in the main working tree is listed kept-checked-out', () => {
  const f = fixture();
  git(['worktree', 'remove', '--force', f.scopetree], f.repo);
  git(['checkout', '-q', BRANCH], f.repo);
  const r = inv(f);
  assert.ok(find(r, 'scope-branch').includes('kept-checked-out'));
});

test('a run lock under an hour old refuses at planned and at implementing, naming the lock and when it goes stale', () => {
  for (const stage of ['planned', 'implementing']) {
    const f = fixture({ stage });
    fs.writeFileSync(path.join(f.root, 'run.lock'), 'plan abc123\n');
    const r = inv(f);
    assert.strictEqual(r.status, 1);
    assert.strictEqual(r.out, '');
    assert.match(r.err, /run\.lock/);
    assert.match(r.err, /plan abc123/);
    assert.match(r.err, /goes stale at \d{4}-\d\d-\d\dT/);
  }
});

test('a run lock over an hour old is listed and does not refuse', () => {
  const f = fixture();
  const lock = path.join(f.root, 'run.lock');
  fs.writeFileSync(lock, 'plan abc123\n');
  const old = new Date(Date.now() - 2 * 3600 * 1000);
  fs.utimesSync(lock, old, old);
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.ok(find(r, 'lock').includes('stale'));
});

test('a run lock that is a directory refuses', () => {
  const f = fixture();
  fs.mkdirSync(path.join(f.root, 'run.lock'));
  const r = inv(f);
  assert.strictEqual(r.status, 1);
  assert.match(r.err, /not a regular file/);
});

test('a run at shipped or closed refuses naming /superdev:wrap-up; documented-unreviewed and submitted are inventoried', () => {
  for (const stage of ['shipped', 'closed']) {
    const r = inv(fixture({ stage }));
    assert.strictEqual(r.status, 1);
    assert.match(r.err, /\/superdev:wrap-up/);
  }
  for (const stage of ['documented-unreviewed', 'submitted']) {
    const r = inv(fixture({ stage }));
    assert.strictEqual(r.status, 0, r.err);
    assert.ok(find(r, 'run-root').includes(`stage=${stage}`));
  }
});

test('an absent ledger, an unreadable ledger, and a stage outside the stage rank each refuse', () => {
  const none = fixture();
  fs.rmSync(path.join(none.root, 'ledger.md'));
  assert.match(inv(none).err, /no ledger/);
  const dir = fixture();
  fs.rmSync(path.join(dir.root, 'ledger.md'));
  fs.mkdirSync(path.join(dir.root, 'ledger.md'));
  const unreadable = inv(dir);
  assert.strictEqual(unreadable.status, 1);
  assert.match(unreadable.err, /cannot be read/);
  const odd = inv(fixture({ ledger: `**Stage:** sideways\n**Branch:** ${BRANCH}\n` }));
  assert.strictEqual(odd.status, 1);
  assert.match(odd.err, /sideways/);
});

test('a run whose ledger was edited outside scope.js is still inventoried', () => {
  const f = fixture();
  const edited = inv(f);
  fs.appendFileSync(path.join(f.root, 'ledger.md'), '\nedited by hand\n');
  fs.writeFileSync(path.join(f.root, 'digest.json'), '{"stale":true}\n');
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.strictEqual(r.items.length, edited.items.length);
});

test('a --root that is a symlink leading outside .superdev/scopes refuses', () => {
  const f = fixture();
  const outside = path.join(f.copy, 'elsewhere');
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, 'ledger.md'), `**Stage:** implementing\n**Branch:** ${BRANCH}\n`);
  const link = path.join(f.repo, '.superdev', 'scopes', 'linked');
  fs.symlinkSync(outside, link);
  const r = inv(f, { root: link });
  assert.strictEqual(r.status, 1);
  assert.match(r.err, /no run root/);
});

test('a **Branch:** line naming base, or not <type>/<scope>, refuses', () => {
  const named = inv(fixture({ ledger: '**Stage:** implementing\n**Branch:** main\n' }));
  assert.strictEqual(named.status, 1);
  assert.match(named.err, /names the base branch/);
  const refMain = inv(fixture({ ledger: '**Stage:** implementing\n**Branch:** refs/heads/main\n' }));
  assert.match(refMain.err, /names the base branch/);
  const odd = inv(fixture({ ledger: '**Stage:** implementing\n**Branch:** feat/other\n' }));
  assert.strictEqual(odd.status, 1);
  assert.match(odd.err, /not <type>\/demo/);
});

test('an unreachable remote marks the remote branch unknown, and the inventory completes', () => {
  const f = fixture();
  git(['remote', 'set-url', 'origin', path.join(f.copy, 'no-such-remote')], f.repo);
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.match(find(r, 'scope-remote')[3], /^unknown /);
  assert.ok(r.token);
});

test('a branch of the run checked out in the main working tree is listed kept-checked-out', () => {
  const f = fixture();
  git(['branch', `slice/${SCOPE}/03`, 'main'], f.repo);
  git(['checkout', '-q', `slice/${SCOPE}/03`], f.repo);
  const r = inv(f);
  assert.ok(find(r, 'slice-branch', '/03').includes('kept-checked-out'));
  assert.ok(!find(r, 'slice-branch', '/01').includes('kept-checked-out'));
});

test('staged pages inside a listed worktree are marked as loss', () => {
  const f = fixture();
  const dir = path.join(f.root, 'slicetrees', '02', '.superdev', 'kb-pending', 'x');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'p.md'), 'p\n');
  const r = inv(f);
  assert.deepStrictEqual(find(r, 'kb-staged').slice(3), ['pages=1', 'loss']);
});

test('a stale worktree registration is listed as stale', () => {
  const f = fixture();
  fs.rmSync(path.join(f.root, 'slicetrees', '02'), { recursive: true });
  const r = inv(f);
  assert.ok(find(r, 'worktree', 'slicetrees/02').includes('stale'));
});

test('a directory under the run root that git no longer registers is listed with its files as loss before the run root', () => {
  const f = fixture();
  fs.writeFileSync(path.join(f.scopetree, 'left.txt'), 'left\n');
  fs.rmSync(path.join(f.scopetree, '.git'));
  git(['worktree', 'prune'], f.repo);
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  const item = find(r, 'unregistered-tree', 'scopetree');
  assert.ok(item, r.out);
  assert.deepStrictEqual(item.slice(3), ['files=4', 'loss'], 'README.md, docs/agents/code-management.md, scope.md, left.txt');
  assert.ok(!find(r, 'worktree', 'scopetree'));
  assert.strictEqual(r.items[r.items.length - 2][0], 'unregistered-tree');
});

function designPair(f, name) {
  const page = path.join(f.repo, '.superdev', 'design', `${name}.html`);
  const src = path.join(f.repo, '.superdev', 'design', 'src', name);
  fs.mkdirSync(src, { recursive: true });
  fs.writeFileSync(page, '<html></html>\n');
  fs.writeFileSync(path.join(src, 'a.md'), 'a\n');
  return { page, src };
}

test('the design sketch and its source directory of the feature are listed with no hash and no loss mark, and apply removes both', () => {
  const f = fixture();
  const d = designPair(f, SCOPE);
  const r = inv(f);
  assert.deepStrictEqual(find(r, 'design-sketch').slice(2), ['-']);
  assert.deepStrictEqual(find(r, 'design-source').slice(2), ['-']);
  const a = apply(f, r.token);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(a.lines.some((l) => l.startsWith(`design-sketch deleted ${d.page}`)), a.out);
  assert.ok(a.lines.some((l) => l.startsWith(`design-source deleted ${d.src}`)), a.out);
  assert.ok(!fs.existsSync(d.page) && !fs.existsSync(d.src));
});

test('a design source that is a link leading elsewhere is refused and its target stays', () => {
  const f = fixture();
  const d = designPair(f, SCOPE);
  fs.rmSync(d.src, { recursive: true });
  const elsewhere = path.join(f.copy, 'elsewhere');
  fs.mkdirSync(elsewhere);
  fs.writeFileSync(path.join(elsewhere, 'keep.md'), 'keep\n');
  fs.symlinkSync(elsewhere, d.src);
  const a = apply(f, inv(f).token);
  assert.strictEqual(a.status, 4, a.out + a.err);
  assert.ok(a.lines.some((l) => l.startsWith(`design-source failed ${d.src}`)), a.out);
  assert.ok(fs.existsSync(path.join(elsewhere, 'keep.md')));
  assert.ok(fs.existsSync(f.root), 'the run root stays while an item failed');
});

test('a design/src directory that is itself a link leading elsewhere is refused and its target stays', () => {
  const f = fixture();
  const d = designPair(f, SCOPE);
  const srcRoot = path.dirname(d.src);
  const elsewhere = path.join(f.copy, 'elsewhere-src');
  fs.mkdirSync(path.join(elsewhere, SCOPE), { recursive: true });
  fs.writeFileSync(path.join(elsewhere, SCOPE, 'keep.md'), 'keep\n');
  fs.rmSync(srcRoot, { recursive: true });
  fs.symlinkSync(elsewhere, srcRoot);
  const a = apply(f, inv(f).token);
  assert.strictEqual(a.status, 4, a.out + a.err);
  assert.ok(a.lines.some((l) => l.startsWith(`design-source failed ${d.src}`)), a.out);
  assert.ok(fs.existsSync(path.join(elsewhere, SCOPE, 'keep.md')));
  assert.ok(fs.existsSync(f.root), 'the run root stays while an item failed');
});

test('a regular file at .superdev/design or .superdev/design/src lists no design item and crashes nothing', () => {
  for (const atSrc of [false, true]) {
    const f = fixture();
    const design = path.join(f.repo, '.superdev', 'design');
    if (atSrc) {
      fs.mkdirSync(design, { recursive: true });
      fs.writeFileSync(path.join(design, 'src'), 'x\n');
    } else {
      fs.writeFileSync(design, 'x\n');
    }
    const r = inv(f);
    assert.strictEqual(r.status, 0, r.err);
    assert.ok(!find(r, 'design-source'), r.out);
    assert.ok(!find(r, 'design-sketch'), r.out);
    const a = apply(f, r.token);
    assert.strictEqual(a.status, 0, a.out + a.err);
  }
});

test('a design sketch file that is a link is unlinked and its target stays', () => {
  const f = fixture();
  const d = designPair(f, SCOPE);
  const target = path.join(f.copy, 'elsewhere-page.html');
  fs.writeFileSync(target, 'keep\n');
  fs.rmSync(d.page);
  fs.symlinkSync(target, d.page);
  const a = apply(f, inv(f).token);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(a.lines.some((l) => l.startsWith(`design-sketch deleted ${d.page}`)), a.out);
  assert.strictEqual(fs.lstatSync(d.page, { throwIfNoEntry: false }), undefined);
  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'keep\n');
});

test('a design sketch re-rendered between inventory and apply is removed with no token mismatch', () => {
  const f = fixture();
  const d = designPair(f, SCOPE);
  const r = inv(f);
  fs.writeFileSync(d.page, '<html>re-rendered</html>\n');
  fs.writeFileSync(path.join(d.src, 'b.md'), 'b\n');
  const a = apply(f, r.token);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(!a.out.includes('token-mismatch'));
  assert.ok(!fs.existsSync(d.page) && !fs.existsSync(d.src));
});

test('--design-sketch draft-foo alone lists and removes that draft sketch and source, and joins an intent file', () => {
  const f = fixture();
  const d = designPair(f, 'draft-foo');
  const keep = designPair(f, 'draft-bar');
  const args = ['--base', 'main', '--design-sketch', 'draft-foo'];
  const r = abandonCall(f, 'inventory', args);
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(r.items.map((i) => i[0]), ['design-sketch', 'design-source']);
  const a = abandonCall(f, 'apply', [...args, '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(!fs.existsSync(d.page) && !fs.existsSync(d.src));
  assert.ok(fs.existsSync(keep.page) && fs.existsSync(keep.src));
  detour(f);
  const both = abandonCall(f, 'inventory', ['--base', 'main', '--intent-file', '.superdev/brainstorm/x.md', '--design-sketch', 'draft-bar', '--prototype', 'prototype/y']);
  assert.deepStrictEqual(both.items.map((i) => i[0]), ['intent-file', 'design-sketch', 'design-source', 'prototype-worktree', 'prototype-branch']);
});

test('--intent-file, --design-sketch, and --prototype together are applied: each target goes and a sibling page stays', () => {
  const f = fixture();
  const d = detour(f);
  const page = designPair(f, 'draft-bar');
  const keep = designPair(f, 'draft-keep');
  const args = ['--base', 'main', '--intent-file', '.superdev/brainstorm/x.md', '--design-sketch', 'draft-bar', '--prototype', 'prototype/y'];
  const r = abandonCall(f, 'inventory', args);
  assert.strictEqual(r.status, 0, r.err);
  const a = abandonCall(f, 'apply', [...args, '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(lineFor(a, 'design-sketch deleted '), a.out);
  assert.ok(lineFor(a, 'design-source deleted '), a.out);
  assert.ok(!fs.existsSync(d.intent) && !fs.existsSync(d.tree) && !fs.existsSync(page.page) && !fs.existsSync(page.src));
  assert.ok(!refExists(f.repo, 'refs/heads/prototype/y'));
  assert.ok(fs.existsSync(keep.page) && fs.existsSync(keep.src));
});

test('--design-sketch with no value, or followed by another flag, exits as a mistaken call', () => {
  const f = fixture();
  for (const args of [['--design-sketch'], ['--design-sketch', '--prototype', 'prototype/y'], ['--design-sketch', '']]) {
    const r = abandonCall(f, 'inventory', ['--base', 'main', ...args]);
    assert.strictEqual(r.status, 1, args.join(' '));
    assert.strictEqual(r.out, '');
    assert.match(r.err, /--design-sketch needs a value/);
  }
});

test('--design-sketch ../x, living-x, a duplicate, and --root with --design-sketch exit as mistaken calls naming --design-sketch', () => {
  const f = fixture();
  for (const args of [['--design-sketch', '../x'], ['--design-sketch', 'living-x'], ['--design-sketch', 'draft-'], ['--design-sketch', 'draft-a', '--design-sketch', 'draft-a'], ['--root', f.root, '--design-sketch', 'draft-foo']]) {
    const r = abandonCall(f, 'inventory', ['--base', 'main', ...args]);
    assert.strictEqual(r.status, 1, args.join(' '));
    assert.strictEqual(r.out, '');
    assert.match(r.err, /--design-sketch/, args.join(' '));
  }
});

test('the retired sketch flag is refused as an unknown flag', () => {
  const f = fixture();
  const r = abandonCall(f, 'inventory', ['--base', 'main', '--design-' + 'page', 'draft-foo']);
  assert.strictEqual(r.status, 1, r.out + r.err);
  assert.strictEqual(r.out, '');
  assert.ok(r.err.includes('unrecognized argument "--design-' + 'page"'), r.err);
});

test('abandon apply without its options and an unknown subverb refuse', () => {
  const f = fixture();
  for (const sub of ['apply', 'bogus']) {
    const r = spawnSync(process.execPath, [scopePath, 'abandon', sub], { cwd: f.repo, encoding: 'utf8' });
    assert.strictEqual(r.status, 1);
    assert.strictEqual(r.stdout, '');
  }
});

// `hook` is a shell command run once, just before `git worktree prune`: the first git call after the inventory is
// recomputed and the token matched. A `git` shim first on PATH runs it, so a ref moves in the window between the inventory and
// the deletes, which no command line can open. The shim is a fixture around unchanged code.
// `after` is `failList` (a `git worktree list` after the prune fails) or `failPrune` (the prune fails).
function apply(f, token, { extra = ['--remote', 'origin'], cwd, hook, after, env: given } = {}) {
  const env = { ...(given || process.env) };
  if (after) {
    const shim = path.join(f.copy, 'shim');
    fs.mkdirSync(shim, { recursive: true });
    const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
    const body = after === 'failList'
      ? `if [ "$1" = worktree ] && [ "$2" = prune ]; then : > "${shim}/done"; fi\nif [ "$1" = worktree ] && [ "$2" = list ] && [ -e "${shim}/done" ]; then echo boom >&2; exit 1; fi\n`
      : `if [ "$1" = worktree ] && [ "$2" = prune ]; then echo prune-boom >&2; exit 1; fi\n`;
    fs.writeFileSync(path.join(shim, 'git'), `#!/bin/sh\n${body}exec '${real}' "$@"\n`, { mode: 0o755 });
    env.PATH = `${shim}${path.delimiter}${process.env.PATH}`;
  } else if (hook) {
    const shim = path.join(f.copy, 'shim');
    fs.mkdirSync(shim, { recursive: true });
    const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
    fs.writeFileSync(path.join(shim, 'git'), `#!/bin/sh\nif [ "$1" = worktree ] && [ "$2" = prune ] && [ ! -e "${shim}/done" ]; then\n  : > "${shim}/done"\n  ${hook.replaceAll('git ', `'${real}' `)} >/dev/null 2>&1\nfi\nexec '${real}' "$@"\n`, { mode: 0o755 });
    env.PATH = `${shim}${path.delimiter}${process.env.PATH}`;
  }
  const result = spawnDecided(process.execPath, [scopePath, 'abandon', 'apply', '--root', f.root, '--base', 'main', ...extra, '--token', token], {
    cwd: cwd || f.repo, encoding: 'utf8', env
  }, 'scope.js abandon apply');
  return { status: result.status, err: result.stderr, out: result.stdout, lines: result.stdout.split('\n').filter(Boolean) };
}

const refExists = (repo, ref) => spawnSync('git', ['rev-parse', '--verify', '--quiet', ref], { cwd: repo }).status === 0;
const remoteHas = (f, ref) => git(['ls-remote', f.origin, ref], f.repo) !== '';
const lineFor = (r, prefix) => r.lines.find((l) => l.startsWith(prefix));

test('apply with the inventory token removes every item, names each deleted branch with its tip, and the run is no candidate', () => {
  const f = fixture();
  const tips = ['01', '02'].map((id) => git(['rev-parse', `refs/heads/slice/${SCOPE}/${id}`], f.repo));
  const scopeTip = git(['rev-parse', `refs/heads/${BRANCH}`], f.repo);
  fs.writeFileSync(path.join(f.repo, '.superdev', `dod-draft-${SCOPE}.md`), 'draft\n');
  const r = apply(f, inv(f).token);
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.ok(r.lines.includes(`slice-branch deleted slice/${SCOPE}/01 was ${tips[0]}`), r.out);
  assert.ok(r.lines.includes(`slice-branch deleted slice/${SCOPE}/02 was ${tips[1]}`));
  assert.ok(r.lines.includes(`local deleted ${BRANCH} was ${scopeTip}`));
  assert.ok(r.lines.includes(`remote deleted origin ${BRANCH} was ${scopeTip}`));
  assert.ok(lineFor(r, `tracking deleted refs/remotes/origin/${BRANCH}`) || lineFor(r, `tracking gone refs/remotes/origin/${BRANCH}`), r.out); // the remote delete may clear the tracking ref first
  assert.ok(!r.out.includes('run-state'), r.out);
  assert.ok(!r.out.includes(f.origin), 'no line prints the remote URL');
  assert.ok(!fs.existsSync(f.root));
  assert.ok(!fs.existsSync(path.join(f.repo, '.superdev', 'kb-pending', SCOPE)));
  assert.ok(!fs.existsSync(path.join(f.repo, '.superdev', `dod-draft-${SCOPE}.md`)));
  assert.strictEqual(git(['worktree', 'list'], f.repo).split('\n').length, 1);
  for (const ref of [`refs/heads/${BRANCH}`, `refs/remotes/origin/${BRANCH}`, `refs/heads/slice/${SCOPE}/01`, `refs/heads/slice/${SCOPE}/02`]) assert.ok(!refExists(f.repo, ref), ref);
  assert.ok(!remoteHas(f, `refs/heads/${BRANCH}`));
  assert.ok(remoteHas(f, `refs/superdev/${SCOPE}`), 'a ref an earlier release sent stays');
  const cand = spawnSync(process.execPath, [scopePath, 'candidates'], { cwd: f.repo, encoding: 'utf8' });
  assert.ok(!cand.stdout.includes(SCOPE), cand.stdout);
});

test('a token taken before a new commit lands deletes nothing and prints the new inventory', () => {
  const f = fixture();
  const old = inv(f).token;
  commit(f.scopetree, 'more.md', 'more\n', 'feat: more');
  const r = apply(f, old);
  assert.strictEqual(r.status, 3);
  assert.strictEqual(r.lines[0], 'token-mismatch');
  assert.ok(r.lines.some((l) => l.startsWith('token ')) && r.lines.some((l) => l.startsWith('run-root\t')));
  assert.ok(fs.existsSync(f.root));
  assert.ok(refExists(f.repo, `refs/heads/slice/${SCOPE}/01`));
  assert.ok(remoteHas(f, `refs/heads/${BRANCH}`));
});

test('a remote scope branch advanced after the inventory reads kept-moved, keeps its tracking ref and the run root, and exits 4', () => {
  const f = fixture();
  const token = inv(f).token;
  const other = path.join(f.copy, 'other');
  git(['clone', '-q', f.origin, other], f.copy);
  git(['config', 'user.email', 't@example.com'], other);
  git(['config', 'user.name', 't'], other);
  git(['checkout', '-q', BRANCH], other);
  const moved = commit(other, 'late.md', 'late\n', 'feat: late');
  const r = apply(f, token, { hook: `git -C '${other}' push -q origin ${BRANCH}` });
  assert.strictEqual(r.status, 4, r.out);
  const line = lineFor(r, 'remote kept-moved');
  assert.ok(line && line.includes(moved) && line.includes('run by hand'), r.out);
  assert.ok(lineFor(r, 'tracking not-reached'));
  assert.ok(refExists(f.repo, `refs/remotes/origin/${BRANCH}`));
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
  assert.ok(remoteHas(f, `refs/heads/${BRANCH}`));
});

test('an apply cut short by an unreachable remote is finished by a second inventory and apply', () => {
  const f = fixture();
  git(['remote', 'set-url', 'origin', path.join(f.copy, 'nowhere')], f.repo);
  const first = apply(f, inv(f).token);
  assert.strictEqual(first.status, 4, first.out);
  assert.ok(lineFor(first, 'remote failed'));
  assert.ok(!fs.existsSync(f.scopetree), 'the worktrees went before the remote step');
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
  assert.ok(!first.out.includes('nowhere'), 'no line prints the remote URL');
  git(['remote', 'set-url', 'origin', f.origin], f.repo);
  const second = apply(f, inv(f).token);
  assert.strictEqual(second.status, 0, second.out);
  assert.ok(!second.lines.some((l) => l.startsWith('worktree')), 'removed worktrees are no longer listed');
  assert.ok(!fs.existsSync(f.root));
  assert.ok(!remoteHas(f, `refs/heads/${BRANCH}`));
});

test('a scope branch checked out in the main working tree reads kept-checked-out and the main tree keeps its branch', () => {
  const f = fixture();
  git(['worktree', 'remove', '--force', f.scopetree], f.repo);
  git(['checkout', '-q', BRANCH], f.repo);
  const r = apply(f, inv(f).token);
  assert.strictEqual(r.status, 4, r.out);
  assert.ok(lineFor(r, `local kept-checked-out ${BRANCH}`), r.out);
  assert.strictEqual(git(['rev-parse', '--abbrev-ref', 'HEAD'], f.repo), BRANCH);
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('a symlink planted at kb-pending/<scope> is not followed', () => {
  const f = fixture();
  const outside = path.join(f.copy, 'outside');
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, 'keep.md'), 'keep\n');
  const link = path.join(f.repo, '.superdev', 'kb-pending', SCOPE);
  fs.rmSync(link, { recursive: true });
  fs.symlinkSync(outside, link, 'dir');
  const r = apply(f, inv(f).token);
  assert.strictEqual(r.status, 4, r.out);
  assert.ok(lineFor(r, 'kb-pending failed'), r.out);
  assert.strictEqual(fs.readFileSync(path.join(outside, 'keep.md'), 'utf8'), 'keep\n');
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('with no remote configured every local item and the run root go, the remote items read not-reached, and the exit is 0', () => {
  const f = fixture();
  git(['remote', 'remove', 'origin'], f.repo);
  fs.rmSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'));
  const r = apply(f, inv(f, { extra: [] }).token, { extra: [] });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.ok(lineFor(r, 'remote not-reached'));
  assert.ok(!fs.existsSync(f.root));
  assert.ok(!refExists(f.repo, `refs/heads/${BRANCH}`));
});

test('a local slice branch that gained a commit after the inventory reads kept-moved and the run root stays', () => {
  const f = fixture();
  const token = inv(f).token;
  const ref = `refs/heads/slice/${SCOPE}/02`;
  const tip = git(['rev-parse', ref], f.repo);
  const moved = git(['commit-tree', `${tip}^{tree}`, '-p', tip, '-m', 'extra'], f.repo);
  const r = apply(f, token, { hook: `git -C '${f.repo}' update-ref ${ref} ${moved}` });
  assert.strictEqual(r.status, 4, r.out);
  const line = lineFor(r, `slice-branch kept-moved slice/${SCOPE}/02`);
  assert.ok(line && line.includes(moved), r.out);
  assert.strictEqual(git(['rev-parse', `refs/heads/slice/${SCOPE}/02`], f.repo), moved);
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('a worktree listing that fails during apply keeps every branch, the checked-out scope branch included, and the run root', () => {
  const f = fixture();
  git(['worktree', 'remove', '--force', f.scopetree], f.repo);
  git(['checkout', '-q', BRANCH], f.repo);
  const r = apply(f, inv(f).token, { after: 'failList' });
  assert.strictEqual(r.status, 4, r.out);
  assert.ok(lineFor(r, `local failed ${BRANCH}: worktrees not listed`), r.out);
  assert.ok(lineFor(r, `slice-branch failed slice/${SCOPE}/01: worktrees not listed`), r.out);
  assert.ok(refExists(f.repo, `refs/heads/${BRANCH}`));
  assert.strictEqual(git(['rev-parse', '--abbrev-ref', 'HEAD'], f.repo), BRANCH);
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('a failed worktree prune reads failed and keeps the run root', () => {
  const f = fixture();
  const r = apply(f, inv(f).token, { after: 'failPrune' });
  assert.strictEqual(r.status, 4, r.out);
  assert.ok(lineFor(r, 'worktree failed prune: prune-boom'), r.out);
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('the Merge stamp beside a staged page counts as no page in the inventory', () => {
  const f = fixture();
  fs.writeFileSync(path.join(f.repo, '.superdev', 'kb-pending', SCOPE, '.merge-stamp'), 'a'.repeat(40) + '\n');
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(find(r, 'kb-pending').slice(3), ['pages=1', 'loss']);
});

test('items removed between the inventory and the deletes read gone and the exit is 0', () => {
  const f = fixture();
  const draft = path.join(f.repo, '.superdev', `dod-draft-${SCOPE}.md`);
  fs.writeFileSync(draft, 'draft\n');
  const token = inv(f).token;
  const pending = path.join(f.repo, '.superdev', 'kb-pending', SCOPE);
  const hook = `git -C '${f.repo}' update-ref -d refs/heads/slice/${SCOPE}/02 && rm '${draft}' && rm -r '${pending}'`;
  const r = apply(f, token, { hook });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.ok(lineFor(r, `slice-branch gone slice/${SCOPE}/02`), r.out);
  assert.ok(lineFor(r, `file gone ${draft}`), r.out);
  assert.ok(lineFor(r, `kb-pending gone ${pending}`), r.out);
  assert.ok(!fs.existsSync(f.root));
});

test('a tracking ref that survives the remote delete is removed by the leased tracking delete', () => {
  const f = fixture();
  const track = `refs/remotes/origin/${BRANCH}`;
  const tip = git(['rev-parse', track], f.repo);
  const token = inv(f).token;
  // The shim puts the tracking ref back once the remote delete has run.
  const shim = path.join(f.copy, 'shim');
  fs.mkdirSync(shim, { recursive: true });
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  fs.writeFileSync(path.join(shim, 'git'), `#!/bin/sh\n'${real}' "$@"\ns=$?\nif [ "$s" = 0 ] && [ "$1" = push ] && [ ! -e "${shim}/done" ]; then : > "${shim}/done"; '${real}' update-ref ${track} ${tip}; fi\nexit $s\n`, { mode: 0o755 });
  const result = spawnDecided(process.execPath, [scopePath, 'abandon', 'apply', '--root', f.root, '--base', 'main', '--remote', 'origin', '--token', token], {
    cwd: f.repo, encoding: 'utf8', env: { ...process.env, PATH: `${shim}${path.delimiter}${process.env.PATH}` }
  }, 'scope.js abandon apply');
  assert.strictEqual(result.status, 0, result.stdout + result.stderr);
  assert.ok(result.stdout.split('\n').includes(`tracking deleted ${track} was ${tip}`), result.stdout);
  assert.ok(!refExists(f.repo, track));
});

// The targets with no run root: an intent file and named prototype branches (`--intent-file`, `--prototype`).
function detour(f) {
  const brainstorm = path.join(f.repo, '.superdev', 'brainstorm');
  fs.mkdirSync(brainstorm, { recursive: true });
  const intent = path.join(brainstorm, 'x.md');
  fs.writeFileSync(intent, '# idea\n');
  const tree = path.join(f.repo, '.superdev', 'prototypes', 'y');
  git(['worktree', 'add', '-q', '-b', 'prototype/y', tree, 'main'], f.repo);
  commit(tree, 'proto.md', 'p\n', 'wip: prototype');
  fs.writeFileSync(path.join(tree, 'dirty.txt'), 'd\n');
  return { intent, tree };
}

function abandonCall(f, sub, args, { env } = {}) {
  const result = spawnDecided(process.execPath, [scopePath, 'abandon', sub, ...args], {
    cwd: f.repo, encoding: 'utf8', env: env || process.env
  }, `scope.js abandon ${sub}`);
  const lines = result.stdout.split('\n').filter(Boolean);
  const last = lines[lines.length - 1] || '';
  return { status: result.status, err: result.stderr, out: result.stdout, lines, items: lines.filter((l) => !l.startsWith('token ')).map((l) => l.split('\t')), token: last.startsWith('token ') ? last.slice(6) : null };
}

test('an intent file and a prototype branch are inventoried with tip and dirty worktree, and apply removes all three', () => {
  const f = fixture();
  const d = detour(f);
  const args = ['--base', 'main', '--intent-file', '.superdev/brainstorm/x.md', '--prototype', 'prototype/y'];
  const r = abandonCall(f, 'inventory', args);
  assert.strictEqual(r.status, 0, r.err);
  const tip = git(['rev-parse', 'refs/heads/prototype/y'], f.repo);
  assert.strictEqual(find(r, 'intent-file')[1], fs.realpathSync(d.intent));
  assert.deepStrictEqual(find(r, 'prototype-branch').slice(1, 4), ['refs/heads/prototype/y', tip, 'uncontained 1']);
  assert.ok(find(r, 'prototype-worktree').includes('dirty'));
  const a = abandonCall(f, 'apply', [...args, '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(lineFor(a, 'intent-file deleted '), a.out);
  assert.ok(lineFor(a, 'prototype-worktree deleted '), a.out);
  assert.ok(a.lines.includes(`prototype-branch deleted prototype/y was ${tip}`), a.out);
  assert.ok(!fs.existsSync(d.intent) && !fs.existsSync(d.tree) && !refExists(f.repo, 'refs/heads/prototype/y'));
  assert.ok(fs.existsSync(f.root), 'the run is no target here');
});

test('an intent file outside .superdev/brainstorm, or a symlink leading out of it, refuses with nothing deleted', () => {
  const f = fixture();
  detour(f);
  const outside = path.join(f.copy, 'outside.md');
  fs.writeFileSync(outside, 'keep\n');
  fs.symlinkSync(outside, path.join(f.repo, '.superdev', 'brainstorm', 'link.md'));
  for (const target of [outside, '.superdev/brainstorm/link.md', 'README.md', '.superdev/brainstorm/../scopes/demo/ledger.md']) {
    for (const sub of ['inventory', 'apply']) {
      const r = abandonCall(f, sub, ['--base', 'main', '--intent-file', target, ...(sub === 'apply' ? ['--token', 'x'] : [])]);
      assert.strictEqual(r.status, 1, `${sub} ${target}`);
      assert.match(r.err, /no intent file/);
    }
  }
  assert.strictEqual(fs.readFileSync(outside, 'utf8'), 'keep\n');
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('--prototype main, prototype/../x, and feat/other refuse before any git call', () => {
  const f = fixture();
  const shim = path.join(f.copy, 'shim');
  fs.mkdirSync(shim, { recursive: true });
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  fs.writeFileSync(path.join(shim, 'git'), `#!/bin/sh\n: > "${shim}/called"\nexec '${real}' "$@"\n`, { mode: 0o755 });
  const env = { ...process.env, PATH: `${shim}${path.delimiter}${process.env.PATH}` };
  for (const name of ['main', 'prototype/../x', 'feat/other', 'prototype/', 'prototype/a/b']) {
    const r = abandonCall(f, 'inventory', ['--base', 'main', '--prototype', name], { env });
    assert.strictEqual(r.status, 1, name);
    assert.match(r.err, /no prototype branch/);
  }
  assert.ok(!fs.existsSync(path.join(shim, 'called')), 'no git process ran');
});

test('--root with --intent-file refuses, and an absent target refuses', () => {
  const f = fixture();
  assert.strictEqual(abandonCall(f, 'inventory', ['--root', f.root, '--base', 'main', '--intent-file', 'a.md']).status, 1);
  assert.match(abandonCall(f, 'inventory', ['--base', 'main']).err, /needs --root/);
  assert.match(abandonCall(f, 'inventory', ['--prototype', 'prototype/y']).err, /needs --base/);
});

test('a prototype branch that gained a commit after the inventory is kept as kept-moved', () => {
  const f = fixture();
  const d = detour(f);
  const args = ['--base', 'main', '--prototype', 'prototype/y'];
  const r = abandonCall(f, 'inventory', args);
  git(['-C', d.tree, 'add', 'dirty.txt'], f.repo);
  git(['-C', d.tree, 'commit', '-q', '-m', 'late'], f.repo);
  const moved = git(['rev-parse', 'refs/heads/prototype/y'], f.repo);
  // The commit moves the worktree's status, so the stale token mismatches. A fresh inventory then a move after it is the case.
  assert.strictEqual(abandonCall(f, 'apply', [...args, '--token', r.token]).status, 3);
  const fresh = abandonCall(f, 'inventory', args);
  const shim = path.join(f.copy, 'shim');
  fs.mkdirSync(shim, { recursive: true });
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  const body = `if [ "$1" = worktree ] && [ "$2" = prune ] && [ ! -e "${shim}/done" ]; then : > "${shim}/done"; '${real}' -C '${f.repo}' commit-tree -p ${moved} -m late2 ${moved}^{tree} > "${shim}/new" 2>/dev/null; '${real}' -C '${f.repo}' update-ref refs/heads/prototype/y "$(cat ${shim}/new)"; fi\n`;
  fs.writeFileSync(path.join(shim, 'git'), `#!/bin/sh\n${body}exec '${real}' "$@"\n`, { mode: 0o755 });
  const a = abandonCall(f, 'apply', [...args, '--token', fresh.token], { env: { ...process.env, PATH: `${shim}${path.delimiter}${process.env.PATH}` } });
  assert.strictEqual(a.status, 4, a.out + a.err);
  assert.ok(lineFor(a, 'prototype-branch kept-moved prototype/y'), a.out);
  assert.ok(refExists(f.repo, 'refs/heads/prototype/y'));
});

test('--root with --prototype removes the named prototype after the run\'s own items and before the run root', () => {
  const f = fixture();
  detour(f);
  const base = ['--root', f.root, '--base', 'main', '--remote', 'origin', '--prototype', 'prototype/y'];
  const r = abandonCall(f, 'inventory', base);
  const kinds = r.items.map((i) => i[0]);
  assert.ok(kinds.indexOf('kb-pending') < kinds.indexOf('prototype-worktree') && kinds.indexOf('prototype-branch') < kinds.indexOf('run-root'), kinds.join());
  const a = abandonCall(f, 'apply', [...base, '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  const kinds2 = a.lines.map((l) => l.split(' ')[0]);
  assert.ok(kinds2.lastIndexOf('local') < kinds2.indexOf('prototype-worktree') && kinds2.indexOf('prototype-branch') < kinds2.indexOf('run-root'), a.out);
  assert.ok(!refExists(f.repo, 'refs/heads/prototype/y') && !fs.existsSync(f.root));
});

// A `git` shim first on PATH whose `body` runs before the real git, for a fixture around unchanged code.
function shimEnv(f, body) {
  const shim = path.join(f.copy, 'shim-env');
  fs.mkdirSync(shim, { recursive: true });
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  fs.writeFileSync(path.join(shim, 'git'), `#!/bin/sh\n${body}\nexec '${real}' "$@"\n`, { mode: 0o755 });
  return { ...process.env, PATH: `${shim}${path.delimiter}${process.env.PATH}` };
}

test('a local scope branch whose read fails with a non-1 exit is listed unknown, not dropped', () => {
  const f = fixture();
  const env = shimEnv(f, `case "$*" in rev-parse*"refs/heads/${BRANCH}"*) echo corrupt >&2; exit 128;; esac`);
  const r = abandonCall(f, 'inventory', ['--root', f.root, '--base', 'main', '--remote', 'origin'], { env });
  const item = find(r, 'scope-branch');
  assert.ok(item, r.out);
  assert.ok(item.slice(3).some((m) => m.startsWith('unknown')), r.out);
});

test('work committed or edited inside a nested repository moves the token', () => {
  const f = fixture();
  const nested = path.join(f.scopetree, 'nested');
  fs.mkdirSync(nested);
  const ng = (args) => git(['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], nested);
  ng(['init', '-q']);
  fs.writeFileSync(path.join(nested, 'a.txt'), '1\n');
  ng(['add', '.']);
  ng(['commit', '-q', '-m', 'one']);
  const t0 = inv(f).token;
  assert.strictEqual(inv(f).token, t0);
  fs.writeFileSync(path.join(nested, 'a.txt'), '2\n');
  const t1 = inv(f).token;
  assert.notStrictEqual(t1, t0, 'an edit to a tracked file inside the nested repository');
  ng(['commit', '-q', '-am', 'two']);
  const t2 = inv(f).token;
  assert.notStrictEqual(t2, t1, 'a commit inside the nested repository');
  assert.notStrictEqual(t2, t0);
  fs.writeFileSync(path.join(nested, 'b.txt'), 'x\n');
  const t3 = inv(f).token;
  fs.writeFileSync(path.join(nested, 'b.txt'), 'y\n');
  assert.notStrictEqual(inv(f).token, t3, 'an edit to an untracked file inside the nested repository');
});

const RUN_ARGS = (f) => ['--root', f.root, '--base', 'main', '--remote', 'origin'];

test('a slicetree directory deleted before the inventory is listed stale and reads gone on apply', () => {
  const f = fixture();
  const tree = path.join(f.root, 'slicetrees', '01');
  fs.rmSync(tree, { recursive: true, force: true });
  const r = abandonCall(f, 'inventory', RUN_ARGS(f));
  assert.ok(r.items.some((i) => i[0] === 'worktree' && i[1].endsWith(path.join('slicetrees', '01')) && i.includes('stale')), r.out);
  const a = abandonCall(f, 'apply', [...RUN_ARGS(f), '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(a.lines.some((l) => l.startsWith('worktree gone ') && l.endsWith(path.join('slicetrees', '01'))), a.out);
  assert.ok(!fs.existsSync(f.root));
});

test('a locked slicetree is removed by apply', () => {
  const f = fixture();
  const tree = path.join(f.root, 'slicetrees', '02');
  git(['worktree', 'lock', tree], f.repo);
  const r = abandonCall(f, 'inventory', RUN_ARGS(f));
  const a = abandonCall(f, 'apply', [...RUN_ARGS(f), '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(a.lines.some((l) => l.startsWith('worktree deleted ') && l.includes(path.join('slicetrees', '02'))), a.out);
  assert.ok(!fs.existsSync(f.root));
});

test('a worktree listing that fails at inventory time reads failed with the listing reason and keeps the run root', () => {
  const f = fixture();
  const env = shimEnv(f, 'if [ "$1" = worktree ] && [ "$2" = list ]; then echo boom >&2; exit 1; fi');
  const r = abandonCall(f, 'inventory', RUN_ARGS(f), { env });
  const a = abandonCall(f, 'apply', [...RUN_ARGS(f), '--token', r.token], { env });
  assert.strictEqual(a.status, 4, a.out + a.err);
  assert.ok(a.lines.some((l) => l.startsWith('worktree failed ') && l.includes('could not list worktrees')), a.out);
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('a worktree whose HEAD could not be read reads failed with its own reason, not the listing reason', () => {
  const f = fixture();
  const env = shimEnv(f, 'case "$(pwd)" in */slicetrees/01) if [ "$1" = rev-parse ] && [ "$2" = HEAD ]; then echo boom >&2; exit 128; fi;; esac');
  const r = abandonCall(f, 'inventory', RUN_ARGS(f), { env });
  const a = abandonCall(f, 'apply', [...RUN_ARGS(f), '--token', r.token], { env });
  assert.strictEqual(a.status, 4, a.out + a.err);
  const line = a.lines.find((l) => l.startsWith('worktree failed ') && l.includes(path.join('slicetrees', '01')));
  assert.ok(line && line.includes('could not read its HEAD') && !line.includes('could not list'), a.out);
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('--prototype naming the base through --base refuses before any git call', () => {
  const f = fixture();
  const env = shimEnv(f, `: > "${path.join(f.copy, 'called')}"`);
  for (const sub of ['inventory', 'apply']) {
    const r = abandonCall(f, sub, ['--base', 'prototype/y', '--prototype', 'prototype/y', ...(sub === 'apply' ? ['--token', 'x'] : [])], { env });
    assert.strictEqual(r.status, 1, sub);
    assert.match(r.err, /names the base branch/);
  }
  assert.ok(!fs.existsSync(path.join(f.copy, 'called')), 'no git process ran');
});

test('a --prototype whose branch does not exist lists nothing and apply removes nothing', () => {
  const f = fixture();
  const args = ['--base', 'main', '--prototype', 'prototype/nope'];
  const r = abandonCall(f, 'inventory', args);
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(r.items, []);
  const a = abandonCall(f, 'apply', [...args, '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.strictEqual(a.out.trim(), '');
});

test('a prototype branch checked out outside .superdev/prototypes lists no worktree and reads prototype-branch failed on apply', () => {
  const f = fixture();
  const elsewhere = path.join(f.copy, 'elsewhere');
  git(['worktree', 'add', '-q', '-b', 'prototype/z', elsewhere, 'main'], f.repo);
  const args = ['--base', 'main', '--prototype', 'prototype/z'];
  const r = abandonCall(f, 'inventory', args);
  assert.ok(!find(r, 'prototype-worktree'), r.out);
  assert.ok(find(r, 'prototype-branch'), r.out);
  const a = abandonCall(f, 'apply', [...args, '--token', r.token]);
  assert.strictEqual(a.status, 4, a.out + a.err);
  assert.ok(lineFor(a, 'prototype-branch failed prototype/z'), a.out);
  assert.ok(refExists(f.repo, 'refs/heads/prototype/z'));
  assert.ok(fs.existsSync(elsewhere));
});

test('a stale prototype worktree registration reads gone, is pruned, and its branch goes', () => {
  const f = fixture();
  const d = detour(f);
  fs.rmSync(d.tree, { recursive: true, force: true });
  const args = ['--base', 'main', '--prototype', 'prototype/y'];
  const r = abandonCall(f, 'inventory', args);
  assert.ok(find(r, 'prototype-worktree').includes('stale'), r.out);
  const a = abandonCall(f, 'apply', [...args, '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(lineFor(a, 'prototype-worktree gone '), a.out);
  assert.ok(lineFor(a, 'prototype-branch deleted prototype/y'), a.out);
  assert.ok(!refExists(f.repo, 'refs/heads/prototype/y'));
  assert.ok(!git(['worktree', 'list'], f.repo).includes('prototypes'));
});

test('a nested repository whose HEAD read fails marks the tree unknown, and an unborn HEAD that gains a commit moves the token', () => {
  const f = fixture();
  const nested = path.join(f.scopetree, 'nested');
  fs.mkdirSync(nested);
  const ng = (args) => git(['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], nested);
  ng(['init', '-q']);
  fs.writeFileSync(path.join(nested, 'a.txt'), '1\n');
  const unborn = inv(f).token;
  ng(['add', '.']);
  ng(['commit', '-q', '-m', 'first']);
  assert.notStrictEqual(inv(f).token, unborn, 'the first commit of an unborn nested repository');
  const env = shimEnv(f, 'case "$(pwd)" in */nested) if [ "$1" = rev-parse ]; then echo boom >&2; exit 128; fi;; esac');
  const r = abandonCall(f, 'inventory', ['--root', f.root, '--base', 'main', '--remote', 'origin'], { env });
  const item = r.items.find((i) => i[0] === 'worktree' && i[1].endsWith('scopetree'));
  assert.ok(item.some((m) => m.startsWith('unknown')), r.out);
});

test('--prototype naming the base through a remote-qualified --base refuses', () => {
  const f = fixture();
  const r = abandonCall(f, 'inventory', ['--base', 'origin/prototype/y', '--prototype', 'prototype/y', '--remote', 'origin']);
  assert.strictEqual(r.status, 1, r.out);
  assert.match(r.err, /names the base branch/);
});

test('a base named through another configured remote refuses for the scope branch and for --prototype', () => {
  const f = fixture();
  git(['remote', 'add', 'upstream', path.join(f.copy, 'upstream')], f.repo);
  for (const target of [['--root', f.root, '--base', `upstream/${BRANCH}`], ['--prototype', 'prototype/y', '--base', 'upstream/prototype/y']]) {
    const r = abandonCall(f, 'inventory', [...target, '--remote', 'origin']);
    assert.strictEqual(r.status, 1, r.out);
    assert.match(r.err, /names the base branch/);
  }
});

test('a base spelled with another configured remote\'s prefix judges each branch against its remote-tracking ref', () => {
  const f = fixture();
  detour(f);
  git(['remote', 'add', 'upstream', f.origin], f.repo);
  git(['fetch', '-q', 'upstream'], f.repo);
  const run = (base) => abandonCall(f, 'inventory', ['--root', f.root, '--prototype', 'prototype/y', '--remote', 'origin', '--base', base]);
  const r = run('upstream/main');
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(find(r, 'prototype-branch')[3], 'uncontained 1', r.out);
  assert.deepStrictEqual(r.items, run('main').items, r.out);
  // A local branch spelled as the base, holding the scope branch's tip, is no base while the remotes are unread.
  git(['branch', 'upstream/main', BRANCH], f.repo);
  const env = require('./fake-git.js').fakeGit({ match: '^remote$' }).env;
  for (const target of [['--root', f.root, '--prototype', 'prototype/y'], ['--prototype', 'prototype/y']]) {
    const unread = abandonCall(f, 'inventory', [...target, '--remote', 'origin', '--base', 'upstream/main'], { env });
    assert.strictEqual(unread.status, 0, unread.err);
    const judged = unread.items.filter((i) => /-(branch|remote)$/.test(i[0]));
    assert.ok(judged.length >= 1, unread.out);
    for (const item of judged) assert.ok(item.slice(3).some((m) => m.startsWith('unknown remote not read: ')), unread.out);
  }
});

// The no-verdict reads (ADR 0290, INV-0009): a fake git ends one read with SIGKILL and runs every other call.
const { fakeGit, calls } = require('./fake-git.js');

test('#no-verdict-remote: a killed `git remote` read lists every item, the tracking ref at tip - marked unknown, and apply deletes no tracking ref', () => {
  const f = fixture();
  const killed = fakeGit({ match: '^remote$' });
  const plain = inv(f);
  const r = inv(f, { env: killed.env });
  assert.strictEqual(r.status, 0, r.err);
  const tracking = find(r, 'scope-tracking');
  assert.deepStrictEqual(tracking.slice(1, 3), [`refs/remotes/origin/${BRANCH}`, '-'], r.out);
  assert.ok(tracking[3].startsWith('unknown remote not read: '), r.out);
  assert.deepStrictEqual(r.items.map((i) => i[0]), plain.items.map((i) => i[0]), 'every other item is still listed');
  const a = apply(f, r.token, { env: killed.env });
  const line = lineFor(a, `tracking failed refs/remotes/origin/${BRANCH}`);
  assert.ok(line && line.includes('remote not read'), a.out + a.err);
  // `git push --delete` may clear the tracking ref as git's own side effect; apply itself deletes none.
  assert.ok(!calls(killed.log).some((c) => c.startsWith('update-ref -d') && c.includes(`refs/remotes/origin/${BRANCH}`)), 'apply runs no delete of the tracking ref');
  assert.ok(lineFor(a, 'run-root not-reached'), a.out);
  assert.ok(fs.existsSync(f.root), 'the run root stays');
});

test('#no-verdict-base: with `git remote` killed, a base that ends in the branch name refuses in both subverbs, and nothing is deleted', () => {
  const f = fixture();
  git(['remote', 'add', 'upstream', path.join(f.copy, 'upstream')], f.repo);
  git(['branch', 'prototype/y'], f.repo);
  const { env } = fakeGit({ match: '^remote$' });
  for (const target of [['--root', f.root, '--base', `upstream/${BRANCH}`], ['--prototype', 'prototype/y', '--base', 'upstream/prototype/y']]) {
    for (const sub of [['inventory'], ['apply', '--token', '0'.repeat(64)]]) {
      const r = abandonCall(f, sub[0], [...sub.slice(1), ...target, '--remote', 'origin'], { env });
      assert.strictEqual(r.status, 1, r.out);
      assert.match(r.err, /names the base branch/);
    }
  }
  for (const name of [BRANCH, 'prototype/y']) assert.ok(git(['rev-parse', '--verify', `refs/heads/${name}`], f.repo), `${name} stays`);
});

test('#no-verdict-containment: a killed containment read marks the branch item unknown, never uncontained', () => {
  const f = fixture();
  const r = inv(f, { env: fakeGit({ match: '^merge-tree --write-tree --end-of-options refs/heads/main ' }).env });
  assert.strictEqual(r.status, 0, r.err);
  const scope = find(r, 'scope-branch');
  assert.ok(scope.slice(3).some((m) => m.startsWith('unknown merge-tree')), r.out);
  assert.ok(!scope.slice(3).some((m) => m.startsWith('uncontained')), r.out);
});

test('#no-verdict-main-tree: a killed mainWorkTree read refuses with the no-verdict line, never "not inside a git repository"', () => {
  const f = fixture();
  const r = inv(f, { env: fakeGit({ match: '^rev-parse --git-common-dir' }).env });
  assert.notStrictEqual(r.status, 0);
  assert.deepStrictEqual(r.err.trim().split('\n'), ['git rev-parse was ended by signal SIGKILL — no verdict']);
});

// A code-management.md that exists but cannot be read (INV-0213, triage #602): a directory in its place.
const unreadableDoc = (f) => {
  const doc = path.join(f.repo, 'docs', 'agents', 'code-management.md');
  fs.rmSync(doc);
  fs.mkdirSync(doc);
};

test('an unreadable code-management.md with no --remote refuses the inventory and the apply, naming the failure, and removes nothing', () => {
  const f = fixture();
  unreadableDoc(f);
  const r = inv(f, { extra: [] });
  assert.strictEqual(r.status, 1, r.out);
  assert.match(r.err, /abandon: docs\/agents\/code-management\.md cannot be read \(EISDIR\)/);
  assert.strictEqual(r.out, '', 'no item line and no token');
  const a = abandonCall(f, 'apply', ['--root', f.root, '--base', 'main', '--token', 'x']);
  assert.strictEqual(a.status, 1, a.out);
  assert.match(a.err, /cannot be read \(EISDIR\)/);
  assert.ok(fs.existsSync(f.root) && fs.existsSync(f.scopetree), 'the run root and its scopetree stay');
  const d = detour(f);
  const t = abandonCall(f, 'inventory', ['--base', 'main', '--intent-file', '.superdev/brainstorm/x.md', '--prototype', 'prototype/y']);
  assert.strictEqual(t.status, 1, t.out);
  assert.match(t.err, /cannot be read \(EISDIR\)/, 'the detour inventory refuses the same way');
  assert.ok(fs.existsSync(d.intent), 'the intent file stays');
});

test('with an explicit --remote an unreadable code-management.md still inventories, and reports nothing about the document', () => {
  const f = fixture();
  unreadableDoc(f);
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.ok(find(r, 'scope-remote', 'origin'), 'the explicit remote is read');
  assert.doesNotMatch(r.out, /code-management|run-state/, r.out);
});

// The branches a handover leaves on origin (ADR 0354): slice 01 merged into the integration branch, slice 02 open, and both
// slices and the integration branch pushed and fetched. A scope whose name begins like this one has a branch there too.
const INTEGRATION = `integration/${SCOPE}`;
const PLACES = (name) => [`refs/heads/${name}`, `refs/remotes/origin/${name}`];
function handedOver() {
  const f = fixture();
  const tree = path.join(f.copy, 'integration-tree');
  git(['worktree', 'add', '-q', '-b', INTEGRATION, tree, BRANCH], f.repo);
  git(['merge', '-q', '--no-ff', '-m', 'feat: merge slice 01', `slice/${SCOPE}/01`], tree);
  git(['worktree', 'remove', '--force', tree], f.repo);
  git(['push', '-q', 'origin', `slice/${SCOPE}/01`, `slice/${SCOPE}/02`, INTEGRATION, `main:refs/heads/slice/${SCOPE}-two/01`], f.repo);
  git(['fetch', '-q', 'origin'], f.repo);
  return { ...f, tip: (name) => git(['rev-parse', `refs/heads/${name}`], f.repo) };
}
// Advances `name` on origin from another clone, whose commit this repository does not hold, and returns that commit. With
// `push` false the commit stays in that clone's `HEAD`.
function advanceElsewhere(f, name, { push = true } = {}) {
  const other = path.join(f.copy, 'other');
  if (!fs.existsSync(other)) git(['clone', '-q', f.origin, other], f.copy);
  git(['config', 'user.email', 't@example.com'], other);
  git(['config', 'user.name', 't'], other);
  git(['checkout', '-q', '--detach', `origin/${name}`], other);
  const at = commit(other, 'elsewhere.md', 'e\n', 'feat: elsewhere');
  if (push) git(['push', '-q', 'origin', `HEAD:refs/heads/${name}`], other);
  return at;
}
const originBranches = (f) => git(['for-each-ref', '--format=%(refname:short)', 'refs/heads/'], f.origin).split('\n').sort();

test('the slice branches and the integration branch are listed locally, as tracking refs, and on the remote, and no other scope\'s are', () => {
  const f = handedOver();
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  const rows = (group) => r.items.filter((i) => i[0].startsWith(`${group}-`)).map((i) => i.slice(0, 3));
  const three = (group, name) => [
    [`${group}-branch`, `refs/heads/${name}`, f.tip(name)],
    [`${group}-tracking`, `refs/remotes/origin/${name}`, f.tip(name)],
    [`${group}-remote`, `origin refs/heads/${name}`, f.tip(name)],
  ];
  assert.deepStrictEqual(rows('slice').sort(), [...three('slice', `slice/${SCOPE}/01`), ...three('slice', `slice/${SCOPE}/02`)].sort());
  assert.deepStrictEqual(rows('integration'), three('integration', INTEGRATION));
});

test('a remote slice branch that appears or moves after the inventory changes the token, and apply deletes nothing', () => {
  for (const change of [
    (f) => git(['push', '-q', 'origin', `main:refs/heads/slice/${SCOPE}/03`], f.repo),
    (f) => advanceElsewhere(f, `slice/${SCOPE}/02`),
  ]) {
    const f = handedOver();
    const { token } = inv(f);
    change(f);
    // The push updated this clone's tracking ref; without it only the remote tells of the branch.
    spawnSync('git', ['update-ref', '-d', `refs/remotes/origin/slice/${SCOPE}/03`], { cwd: f.repo });
    const before = git(['ls-remote', f.origin], f.repo);
    const r = apply(f, token);
    assert.strictEqual(r.status, 3, r.out + r.err);
    assert.strictEqual(r.lines[0], 'token-mismatch');
    assert.strictEqual(git(['ls-remote', f.origin], f.repo), before);
    for (const ref of PLACES(`slice/${SCOPE}/01`)) assert.ok(refExists(f.repo, ref), ref);
  }
});

test('a slice branch whose commits exist nowhere else is marked as a loss in each place, and one the integration branch holds is not', () => {
  const f = handedOver();
  const r = inv(f);
  const marks = (group, id) => r.items.filter((i) => i[0].startsWith(`${group}-`) && i[1].endsWith(id)).map((i) => i.slice(3));
  assert.deepStrictEqual(marks('slice', '/01'), Array(3).fill([`held-by ${INTEGRATION}`]), r.out);
  assert.deepStrictEqual(marks('slice', '/02'), Array(3).fill(['uncontained 2', 'loss']), r.out);
  assert.deepStrictEqual(marks('integration', INTEGRATION), Array(3).fill(['uncontained 3', 'loss']), r.out);
});

test('a slice branch the scope branch holds is no loss, nor is an earlier tip of a landed slice that was rebased after its push', () => {
  const f = handedOver();
  const pushed = f.tip(`slice/${SCOPE}/02`);
  const base = f.tip(BRANCH);
  // Slice 02 is rebased, lands in the scope branch, and keeps its earlier tip on origin.
  const rebased = git(['commit-tree', `${pushed}^{tree}`, '-p', base, '-m', 'feat: slice 02, rebased'], f.repo);
  git(['update-ref', `refs/heads/${BRANCH}`, rebased], f.repo);
  git(['update-ref', `refs/heads/slice/${SCOPE}/02`, rebased], f.repo);
  fs.appendFileSync(path.join(f.root, 'ledger.md'), `\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n| 02 | #2 | t | behavior | — | merged | ${base}..${rebased} |\n`);
  fs.writeFileSync(path.join(f.root, 'pushed-tips.json'), JSON.stringify({ [`slice/${SCOPE}/02`]: [pushed] }));
  const r = inv(f);
  assert.deepStrictEqual(find(r, 'slice-branch', '/02').slice(2), [rebased, `held-by ${BRANCH}`], r.out);
  assert.deepStrictEqual(find(r, 'slice-remote', '/02').slice(2), [pushed, `held-by ${BRANCH}`], r.out);
});

test('an earlier pushed tip of a landed slice that holds a commit the landing dropped is marked as a loss', () => {
  const f = handedOver();
  const base = f.tip(BRANCH);
  const kept = f.tip(`slice/${SCOPE}/02`);
  // Slice 02 is pushed with one commit more, reset to the commit before it, and lands in the scope branch without it.
  const dropped = commit(path.join(f.root, 'slicetrees', '02'), 'dropped.md', 'd\n', 'feat: dropped');
  git(['push', '-q', 'origin', `slice/${SCOPE}/02`], f.repo);
  git(['reset', '-q', '--hard', kept], path.join(f.root, 'slicetrees', '02'));
  git(['update-ref', `refs/heads/${BRANCH}`, kept], f.repo);
  fs.appendFileSync(path.join(f.root, 'ledger.md'), `\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n| 02 | #2 | t | behavior | — | merged | ${base}..${kept} |\n`);
  fs.writeFileSync(path.join(f.root, 'pushed-tips.json'), JSON.stringify({ [`slice/${SCOPE}/02`]: [dropped] }));
  const r = inv(f);
  assert.deepStrictEqual(find(r, 'slice-branch', '/02').slice(2), [kept, `held-by ${BRANCH}`], r.out);
  for (const kind of ['slice-tracking', 'slice-remote']) assert.deepStrictEqual(find(r, kind, '/02').slice(2), [dropped, 'uncontained 3', 'loss'], r.out);
});

test('an earlier pushed tip of a landed slice is no loss where the slice was rebased and a later commit removed a file the tip added', () => {
  const f = handedOver();
  const tree = path.join(f.root, 'slicetrees', '02');
  const pushed = commit(tree, 'extra.md', 'e\n', 'feat: extra');
  git(['push', '-q', 'origin', `slice/${SCOPE}/02`], f.repo);
  const base = commit(f.scopetree, 'moved.md', 'm\n', 'feat: scope moves');
  git(['rebase', '-q', BRANCH], tree);
  git(['rm', '-q', 'extra.md'], tree);
  git(['commit', '-q', '-m', 'fix: remove extra'], tree);
  const landed = f.tip(`slice/${SCOPE}/02`);
  git(['update-ref', `refs/heads/${BRANCH}`, landed], f.repo);
  fs.appendFileSync(path.join(f.root, 'ledger.md'), `\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n| 02 | #2 | t | behavior | — | merged | ${base}..${landed} |\n`);
  fs.writeFileSync(path.join(f.root, 'pushed-tips.json'), JSON.stringify({ [`slice/${SCOPE}/02`]: [pushed] }));
  const r = inv(f);
  assert.deepStrictEqual(find(r, 'slice-branch', '/02').slice(2), [landed, `held-by ${BRANCH}`], r.out);
  for (const kind of ['slice-tracking', 'slice-remote']) assert.deepStrictEqual(find(r, kind, '/02').slice(2), [pushed, `held-by ${BRANCH}`], r.out);
});

test('an earlier pushed tip of a landed slice whose merge commit holds work of its own is marked as a loss, also where the landing took each ordinary commit', () => {
  const f = handedOver();
  const tree = path.join(f.root, 'slicetrees', '02');
  const own = f.tip(`slice/${SCOPE}/02`);
  const base = f.tip(BRANCH);
  // The pushed tip is a merge that adds a file neither parent has. The slice then lands rebased, without that merge.
  const added = commit(tree, 'only-in-the-merge.md', 'm\n', 'feat: only in the merge');
  const pushed = git(['commit-tree', `${added}^{tree}`, '-p', own, '-p', base, '-m', 'chore: merge the scope branch'], f.repo);
  git(['reset', '-q', '--hard', pushed], tree);
  git(['push', '-q', 'origin', `slice/${SCOPE}/02`], f.repo);
  const landed = git(['commit-tree', `${own}^{tree}`, '-p', base, '-m', 'feat: slice 02, rebased'], f.repo);
  git(['update-ref', `refs/heads/${BRANCH}`, landed], f.repo);
  git(['reset', '-q', '--hard', landed], tree);
  fs.appendFileSync(path.join(f.root, 'ledger.md'), `\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n| 02 | #2 | t | behavior | — | merged | ${base}..${landed} |\n`);
  fs.writeFileSync(path.join(f.root, 'pushed-tips.json'), JSON.stringify({ [`slice/${SCOPE}/02`]: [pushed] }));
  const r = inv(f);
  assert.deepStrictEqual(find(r, 'slice-branch', '/02').slice(2), [landed, `held-by ${BRANCH}`], r.out);
  const { length } = git(['rev-list', `main..${pushed}`], f.repo).split('\n');
  for (const kind of ['slice-tracking', 'slice-remote']) assert.deepStrictEqual(find(r, kind, '/02').slice(2), [pushed, `uncontained ${length}`, 'loss'], r.out);
});

// A commit on the integration branch in a tree of its own: `change` runs there, and the branch's new tip is pushed.
function onIntegration(f, change) {
  const tree = path.join(f.copy, 'integration-tree');
  git(['worktree', 'add', '-q', tree, INTEGRATION], f.repo);
  change(tree);
  git(['worktree', 'remove', '--force', tree], f.repo);
  git(['push', '-q', 'origin', INTEGRATION], f.repo);
}

test('a slice landed and reverted in a branch whose content base holds is marked as a loss, and one base holds by a squash merge is not', () => {
  const f = handedOver();
  onIntegration(f, (tree) => {
    git(['revert', '--no-edit', '-m', '1', 'HEAD'], tree);
    git(['merge', '-q', '--no-ff', '-m', 'feat: merge slice 02', `slice/${SCOPE}/02`], tree);
  });
  git(['merge', '-q', '--squash', INTEGRATION], f.repo);
  git(['commit', '-q', '-m', 'feat: squashed'], f.repo);
  const r = inv(f);
  const marks = (group, id) => r.items.filter((i) => i[0].startsWith(`${group}-`) && i[1].endsWith(id)).map((i) => i.slice(3));
  assert.deepStrictEqual(marks('integration', INTEGRATION), Array(3).fill([]), r.out);
  assert.deepStrictEqual(marks('slice', '/01'), Array(3).fill([`held-by ${INTEGRATION}`, 'uncontained 2', 'loss']), r.out);
  assert.deepStrictEqual(marks('slice', '/02'), Array(3).fill([`held-by ${INTEGRATION}`]), r.out);
});

test('a branch whose commits cancel out is marked as lost work, also where the slice branch that landed in it is gone', () => {
  const f = handedOver();
  // Base takes the scope's own work, so the landed and reverted slice is all the integration branch adds to it.
  git(['merge', '-q', '--ff-only', BRANCH], f.repo);
  onIntegration(f, (tree) => git(['revert', '--no-edit', '-m', '1', 'HEAD'], tree));
  git(['worktree', 'remove', '--force', path.join(f.root, 'slicetrees', '01')], f.repo);
  git(['branch', '-q', '-D', `slice/${SCOPE}/01`], f.repo);
  git(['push', '-q', 'origin', '--delete', `slice/${SCOPE}/01`], f.repo);
  const r = inv(f);
  assert.strictEqual(r.items.filter((i) => i[1].endsWith('/01')).length, 0, r.out);
  assert.deepStrictEqual(r.items.filter((i) => i[0].startsWith('integration-')).map((i) => i.slice(3)), Array(3).fill(['uncontained 3', 'loss']), r.out);
  assert.deepStrictEqual(find(r, 'scope-branch').slice(3), [], r.out);
});

test('a remote slice or integration tip this machine does not hold is listed unknown and marked as a possible loss', () => {
  const f = handedOver();
  for (const name of [`slice/${SCOPE}/01`, INTEGRATION]) {
    const at = advanceElsewhere(f, name);
    const r = inv(f);
    assert.deepStrictEqual(r.items.find((i) => i[1] === `origin refs/heads/${name}`).slice(2), [at, 'unknown the tip does not resolve to a commit here', 'possible-loss'], r.out);
    // With the remotes unread and a base that may carry a remote's prefix, such a tip stays a possible loss.
    const unread = abandonCall(f, 'inventory', ['--root', f.root, '--remote', 'origin', '--base', 'upstream/main'], { env: fakeGit({ match: '^remote$' }).env });
    const [tip, mark, loss] = unread.items.find((i) => i[1] === `origin refs/heads/${name}`).slice(2);
    assert.deepStrictEqual([tip, mark.startsWith('unknown remote not read: '), loss], [at, true, 'possible-loss'], unread.out);
  }
});

test('a killed ancestry read marks the slice branches unknown, never held or lost', () => {
  const f = handedOver();
  const r = inv(f, { env: fakeGit({ match: '^merge-base --is-ancestor' }).env });
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(find(r, 'slice-remote', '/01').slice(3), ['unknown merge-base signal SIGKILL'], r.out);
});

test('a killed containment read of the holder marks the holder\'s own lines unknown, so a landed and reverted slice it holds never reads as safe', () => {
  const f = handedOver();
  git(['merge', '-q', '--ff-only', BRANCH], f.repo);
  onIntegration(f, (tree) => {
    git(['revert', '--no-edit', '-m', '1', 'HEAD'], tree);
    git(['merge', '-q', '--no-ff', '-m', 'feat: merge slice 02', `slice/${SCOPE}/02`], tree);
  });
  git(['merge', '-q', '--squash', INTEGRATION], f.repo);
  git(['commit', '-q', '-m', 'feat: squashed'], f.repo);
  // Only the first test of the holder against base is ended, so a second one would answer that base holds it.
  const r = inv(f, { env: fakeGit({ match: `^merge-tree --write-tree --end-of-options refs/heads/main ${f.tip(INTEGRATION)}`, nth: 1 }).env });
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(find(r, 'slice-branch', '/01').slice(3), [`held-by ${INTEGRATION}`], r.out);
  const holder = r.items.filter((i) => i[0].startsWith('integration-')).map((i) => i.slice(3));
  assert.deepStrictEqual(holder, Array(3).fill(['unknown merge-tree signal SIGKILL']), r.out);
});

test('apply deletes every slice and integration branch of the scope locally, as a tracking ref, and on the remote, a tip this machine lacks included', () => {
  const f = handedOver();
  const elsewhere = advanceElsewhere(f, `slice/${SCOPE}/02`);
  const r = apply(f, inv(f).token);
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.ok(r.lines.includes(`remote deleted origin slice/${SCOPE}/02 was ${elsewhere}`), r.out);
  assert.deepStrictEqual(originBranches(f), ['main', `slice/${SCOPE}-two/01`]);
  for (const name of [`slice/${SCOPE}/01`, `slice/${SCOPE}/02`, INTEGRATION]) for (const ref of PLACES(name)) assert.ok(!refExists(f.repo, ref), ref);
  assert.ok(!fs.existsSync(f.root));
});

test('a remote slice or integration branch that moved during the apply is kept and named with its tracking ref and the run root', () => {
  for (const name of [`slice/${SCOPE}/02`, INTEGRATION]) {
    const f = handedOver();
    const { token } = inv(f);
    const moved = advanceElsewhere(f, name, { push: false });
    const r = apply(f, token, { hook: `git -C '${path.join(f.copy, 'other')}' push -q origin HEAD:refs/heads/${name}` });
    assert.strictEqual(r.status, 4, r.out);
    const line = lineFor(r, `remote kept-moved origin ${name}`);
    assert.ok(line && line.includes(moved) && line.includes('run by hand'), r.out);
    assert.ok(lineFor(r, `tracking not-reached refs/remotes/origin/${name}`), r.out);
    assert.deepStrictEqual(originBranches(f), ['main', name, `slice/${SCOPE}-two/01`].sort());
    assert.ok(refExists(f.repo, `refs/remotes/origin/${name}`));
    assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
  }
});

test('a remote that stops answering during the apply spends one shared bound, and every tracking ref and the run root stay', () => {
  const f = handedOver();
  const { token } = inv(f);
  const before = originBranches(f);
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: boundFromSamples(() => git(['ls-remote', 'origin'], f.repo)) } });
  const r = apply(f, token, { env: shimEnv(f, 'if [ "$1" = push ]; then exec sleep 900; fi') });
  assert.strictEqual(r.status, 4, r.out + r.err);
  const remotes = [`slice/${SCOPE}/01`, `slice/${SCOPE}/02`, INTEGRATION, BRANCH];
  assert.deepStrictEqual(r.lines.filter((l) => l.startsWith('remote ')).map((l) => l.split(/[ :]/).slice(1, 4).join(' ')),
    remotes.map((name, i) => `${i ? 'not-attempted' : 'timed-out'} origin ${name}`), r.out);
  for (const name of remotes) assert.ok(refExists(f.repo, `refs/remotes/origin/${name}`), name);
  assert.deepStrictEqual(originBranches(f), before);
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('a failed remote listing is named for every branch of the run and deletes no remote branch', () => {
  const f = handedOver();
  const env = shimEnv(f, 'if [ "$1" = ls-remote ]; then echo "fatal: boom" >&2; exit 128; fi');
  const before = originBranches(f);
  const r = inv(f, { env });
  assert.strictEqual(r.status, 0, r.err);
  for (const [kind, ref] of [['slice-remote', `slice/${SCOPE}/`], ['integration-remote', INTEGRATION], ['scope-remote', BRANCH]]) {
    assert.deepStrictEqual(find(r, kind).slice(1), [`origin refs/heads/${ref}`, '-', 'unknown ls-remote failed: fatal: boom'], r.out);
  }
  const a = apply(f, r.token, { env });
  assert.strictEqual(a.status, 4, a.out);
  for (const name of [`slice/${SCOPE}/`, INTEGRATION, BRANCH]) assert.ok(lineFor(a, `remote failed origin ${name}: the inventory could not read`), a.out);
  assert.deepStrictEqual(originBranches(f), before);
  assert.ok(refExists(f.repo, `refs/remotes/origin/slice/${SCOPE}/02`), 'the tracking ref stays beside its remote branch');
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('with no remote configured the local integration branch goes with the slice branches and the exit is 0', () => {
  const f = handedOver();
  git(['remote', 'remove', 'origin'], f.repo);
  fs.rmSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'));
  const r = apply(f, inv(f, { extra: [] }).token, { extra: [] });
  assert.strictEqual(r.status, 0, r.out + r.err);
  assert.deepStrictEqual(git(['for-each-ref', '--format=%(refname)'], f.repo).split('\n'), ['refs/heads/main']);
  assert.ok(!fs.existsSync(f.root));
});

test('an integration branch that is the base is deleted in no place', () => {
  const f = handedOver();
  const args = ['--root', f.root, '--base', INTEGRATION, '--remote', 'origin'];
  const a = abandonCall(f, 'apply', [...args, '--token', abandonCall(f, 'inventory', args).token]);
  assert.strictEqual(a.status, 4, a.out + a.err);
  assert.ok(lineFor(a, `remote failed origin ${INTEGRATION} names the base branch`), a.out);
  assert.ok(originBranches(f).includes(INTEGRATION));
  for (const ref of PLACES(INTEGRATION)) assert.ok(refExists(f.repo, ref), ref);
});

test('no code-management.md and no --remote keeps the no-remote inventory: no remote branch', () => {
  const f = fixture();
  fs.rmSync(path.join(f.repo, 'docs'), { recursive: true });
  const r = inv(f, { extra: [] });
  assert.strictEqual(r.status, 0, r.err);
  assert.strictEqual(find(r, 'scope-remote'), undefined);
});

test('a branch name prints in the inventory with no control or invisible character', () => {
  const f = fixture();
  git(['branch', `slice/${SCOPE}/x\u009b\u200by`, BRANCH], f.repo);
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.ok(find(r, 'slice-branch', `slice/${SCOPE}/x\\u{9b}\\u{200b}y`), r.out);
  assert.doesNotMatch(r.out, /[\u009b\u200b]/);
  const a = apply(f, r.token);
  assert.ok(a.out.includes(`x\\u{9b}\\u{200b}y`), a.out + a.err);
  assert.doesNotMatch(a.out, /[\u009b\u200b]/);
});

test('an unread remote given as a URL with a login names no login in the inventory', () => {
  const f = fixture();
  const bin = path.join(f.copy, 'gitbin');
  fs.mkdirSync(bin);
  const real = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(bin, 'git'), '#!/bin/sh\ncase "$*" in remote) kill -9 $$;; esac\nexec "' + real + '" "$@"\n', { mode: 0o755 });
  const r = inv(f, { extra: ['--remote', 'https://bot:s3cret@example.invalid/r.git'], env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH } });
  assert.strictEqual(r.status, 0, r.err);
  assert.strictEqual(find(r, 'scope-remote')[1], '<remote> refs/heads/feat/demo');
  assert.doesNotMatch(r.out, /s3cret/);
});

test('a tag spelled like base does not stand for the base branch, so the scope branch keeps its uncontained mark', () => {
  const f = fixture();
  git(['tag', 'main', BRANCH], f.repo);
  const r = inv(f);
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(find(r, 'scope-branch').slice(3), ['uncontained 1']);
});

test('a hand command quotes a branch name that holds shell syntax', () => {
  const f = fixture();
  const name = `slice/${SCOPE}/a;b`;
  git(['branch', name, 'main'], f.repo);
  git(['checkout', '-q', name], f.repo);
  const r = apply(f, inv(f).token);
  assert.ok(r.out.includes(`git branch -D '${name}'`), r.out);
});
