'use strict';

// Suite for plugin/scripts/scope.js's `check baseline` and `check after` verbs (INV-0256, ADR 0334). Each case runs the real
// CLI in a child process from a copy of one fixture repository: main (c1), a feature branch `feat/demo` that is the run
// `demo`'s scope branch, and a bare remote `origin`. Every call runs with a fake `claude` first on PATH (`fresh()`), so no case
// reads the real session list. A case that needs git to be ended by a signal runs the CLI with a `git` wrapper ahead of it
// that kills itself on `for-each-ref` and hands every other call to the real git.

const { test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { copyFixture, templateOnce } = require('./fixture-git');
const { scopePath, sliceJson } = require('./scope-setup');
const { spawnDecided } = require('./spawn-verdict');

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();
const realGit = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['git'], { encoding: 'utf8' }).split(/\r?\n/)[0].trim();

// Opens the implementing run `slug` (scope branch `feat/<slug>`) in `dir`, its dod.md written first.
const initRun = (dir, slug) => {
  const root = path.join(dir, '.superdev', 'scopes', slug);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), '## Definition of Done\n\n- [ ] The first thing holds — #1\n- [ ] The second thing holds — scope\n');
  const r = spawnSync(process.execPath, [scopePath, 'init', `feat/${slug}`, 'implementing'], { cwd: dir, input: sliceJson, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, 'fixture init: ' + r.stderr);
};

const template = templateOnce((dir) => {
  git(dir, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'a.txt'), '1\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'c1');
  git(dir, 'switch', '-q', '-c', 'feat/demo');
  fs.writeFileSync(path.join(dir, 'a.txt'), '2\n');
  git(dir, 'commit', '-q', '-am', 'c2');
  git(dir, 'switch', '-q', 'main');
  fs.writeFileSync(path.join(dir, '.gitignore'), '.superdev/\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'ignore');
  const bare = dir + '-origin.git';
  git(dir, 'init', '-q', '--bare', '-b', 'main', bare);
  git(dir, 'remote', 'add', 'origin', bare);
  git(dir, 'push', '-q', 'origin', 'main');
  initRun(dir, 'demo');
}, 'scope-after-step-');

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

// The main loop's session id every case passes as --session.
const MAIN = '11111111-2222-4333-8444-555555555555';

// A case's repository and its `bin` directory, first on PATH for every CLI call, holding a fake `claude` that answers
// `agents --json` from `bin/mode`: `list` prints `bin/list.json`, `fail` exits 3. `f.sessions(rows)` sets the listing, and every
// case starts on a listing naming only MAIN in the main checkout.
const fresh = () => {
  const repo = copyFixture(template(), 'scope-after-step-case-');
  const bin = repo + '-bin';
  made.push(repo, bin);
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'claude'), [
    '#!/bin/sh', 'd=$(dirname "$0")', '[ "$1 $2" = "agents --json" ] || exit 9', 'echo call >> "$d/calls"',
    'case "$(cat "$d/mode")" in', ' fail) exit 3;;', ' *) cat "$d/list.json";; esac', ''].join('\n'), { mode: 0o755 });
  const sessions = (rows) => {
    fs.writeFileSync(path.join(bin, 'mode'), 'list');
    fs.writeFileSync(path.join(bin, 'list.json'), JSON.stringify(rows.map((r) => ({ pid: 1, kind: 'interactive', status: 'busy', ...r }))));
  };
  const mode = (m) => fs.writeFileSync(path.join(bin, 'mode'), m);
  sessions([{ sessionId: MAIN, cwd: repo, name: 'main loop' }]);
  const root = path.join(repo, '.superdev', 'scopes', 'demo');
  const pathEnv = { ...process.env, PATH: bin + path.delimiter + process.env.PATH };
  const sc = (argv, env) => {
    const r = spawnDecided(process.execPath, [scopePath, ...argv], { cwd: repo, encoding: 'utf8', env: env || pathEnv }, 'scope.js ' + argv.join(' '));
    return r;
  };
  const baseline = (id = 'd1', env, session = MAIN) => sc(['check', 'baseline', '--dispatch', id, '--session', session, '--root', root], env);
  const after = (id = 'd1', env, session = MAIN) => sc(['check', 'after', '--dispatch', id, '--session', session, '--root', root], env);
  const bullets = () => sc(['get', 'degraded', '--root', root]).stdout.split('\n').filter(Boolean);
  return { repo, bin, root, sc, baseline, after, bullets, sessions, mode, pathEnv };
};

// A row of the listing: another live session `id` in `cwd`, with `name` where given.
const other = (id, cwd, name) => ({ sessionId: id, ...(cwd === undefined ? {} : { cwd }), ...(name === undefined ? {} : { name }) });
const S1 = 'aaaaaaaa-0000-4000-8000-000000000001';
const S2 = 'bbbbbbbb-0000-4000-8000-000000000002';

test('a branch switched while another session works in the main checkout reads as observed during the dispatch, naming that session', () => {
  const f = fresh();
  f.sessions([{ sessionId: MAIN, cwd: f.repo }, other(S1, f.repo, 'Issue #9')]);
  assert.match(f.baseline('ship-step').stdout, /baseline recorded ship-step/);
  git(f.repo, 'switch', '-q', 'feat/demo');
  const r = f.after('ship-step');
  assert.strictEqual(r.status, 0, r.stderr);
  const b = f.bullets().filter((x) => /after-step/.test(x));
  assert.ok(b.length > 0);
  for (const x of b) {
    assert.match(x, /, observed during dispatch ship-step; other sessions live in this repository: `Issue #9` in `[^`]+` \(\d{4}-\d{2}-\d{2}\)$/);
  }
});

test('a file written into the main checkout is one bullet naming the dispatch', () => {
  const f = fresh();
  assert.match(f.baseline().stdout, /baseline recorded d1/);
  fs.writeFileSync(path.join(f.repo, 'stray.txt'), 'x\n');
  const r = f.after();
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(f.bullets().filter((b) => /after-step/.test(b)).length, 1);
  assert.match(f.bullets()[0], /^after-step check: main checkout status changed.*, observed during dispatch d1; no other session live in this repository \(\d{4}-\d{2}-\d{2}\)$/);
  // The same drift reported again is the same bullet, recorded once: a baseline taken before the stray file, then `after`.
  fs.rmSync(path.join(f.repo, 'stray.txt'));
  f.baseline();
  fs.writeFileSync(path.join(f.repo, 'stray.txt'), 'x\n');
  assert.strictEqual(f.after().status, 0);
  assert.strictEqual(f.bullets().filter((b) => /after-step/.test(b)).length, 1, 'a repeated report collapses to one bullet');
});

test('an edit of .git/config, of a hook, a new local branch, and a new outside worktree are one bullet each', () => {
  const f = fresh();
  f.baseline('d2');
  git(f.repo, 'config', 'user.nickname', 'zz');
  fs.mkdirSync(path.join(f.repo, '.git', 'hooks'), { recursive: true });
  fs.writeFileSync(path.join(f.repo, '.git', 'hooks', 'pre-commit'), '#!/bin/sh\n');
  git(f.repo, 'branch', 'stray');
  const outside = f.repo + '-outside';
  made.push(outside);
  git(f.repo, 'worktree', 'add', '-q', '-b', 'wt-branch', outside);
  assert.strictEqual(f.after('d2').status, 0);
  const b = f.bullets().join('\n');
  assert.match(b, /\.git\/config section \[user\] added, observed during dispatch d2/);
  assert.match(b, /\.git\/hooks\/pre-commit added, observed during dispatch d2/);
  assert.match(b, /ref refs\/heads\/stray added/);
  assert.match(b, /worktree .*-outside added, observed during dispatch d2/);
  assert.match(b, /ref refs\/heads\/wt-branch added/);
});

test('another live run, this run\'s slicetree, a push -u, a fetch, and its own merge raise nothing', () => {
  const f = fresh();
  f.baseline('d3');
  initRun(f.repo, 'other');
  git(f.repo, 'branch', 'feat/other');
  git(f.repo, 'branch', 'slice/other/01');
  git(f.repo, 'worktree', 'add', '-q', path.join(f.repo, '.superdev', 'scopes', 'other', 'scopetree'), 'feat/other');
  git(f.repo, 'worktree', 'add', '-q', path.join(f.root, 'slicetrees', '01'), '-b', 'slice/demo/01', 'feat/demo');
  git(f.repo, 'worktree', 'remove', '--force', path.join(f.root, 'slicetrees', '01'));
  git(f.repo, 'push', '-q', '-u', 'origin', 'feat/demo');
  git(f.repo, 'fetch', '-q', 'origin');
  git(f.repo, 'merge', '-q', '--no-ff', '-m', 'merge', 'feat/demo');
  const r = f.after('d3');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /^clean d3/);
  assert.deepStrictEqual(f.bullets().filter((b) => /after-step/.test(b)), []);
});

test('a handover, its upstream section for the integration branch included, raises nothing', () => {
  const f = fresh();
  git(f.repo, 'branch', 'integration/demo', 'feat/demo');
  f.baseline('d9');
  const pushed = f.sc(['handover', '--root', f.root, '--remote', 'origin', '--base', 'main']);
  assert.strictEqual(pushed.status, 0, pushed.stdout + pushed.stderr);
  assert.match(git(f.repo, 'config', 'branch.integration/demo.remote'), /^origin$/, 'the handover wrote the section');
  assert.match(f.after('d9').stdout, /^clean d9/);
});

test('a tag a fetch auto-follows raises nothing', () => {
  const f = fresh();
  git(f.repo, 'tag', 'v1');
  git(f.repo, 'push', '-q', 'origin', 'v1');
  git(f.repo, 'tag', '-d', 'v1');
  f.baseline('d5');
  git(f.repo, 'fetch', '-q', '--tags', 'origin');
  const r = f.after('d5');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /^clean d5/);
  assert.deepStrictEqual(f.bullets().filter((b) => /after-step/.test(b)), []);
});

test('a tag moved with tag -f or deleted is reported', () => {
  const f = fresh();
  git(f.repo, 'tag', 'v2');
  git(f.repo, 'tag', 'v3');
  git(f.repo, 'commit', '-q', '--allow-empty', '-m', 'next');
  f.baseline('d6');
  git(f.repo, 'tag', '-f', 'v2');
  git(f.repo, 'tag', '-d', 'v3');
  const r = f.after('d6');
  assert.strictEqual(r.status, 0, r.stderr);
  const b = f.bullets().join('\n');
  assert.match(b, /ref refs\/tags\/v2 moved/);
  assert.match(b, /ref refs\/tags\/v3 deleted/);
});

test('a ref under refs/superdev/ or refs/superdev-seen/ that a step adds is reported like any other ref', () => {
  const f = fresh();
  f.baseline('d9');
  git(f.repo, 'update-ref', 'refs/superdev/demo', 'HEAD');
  git(f.repo, 'update-ref', 'refs/superdev-seen/abc/demo', 'HEAD');
  f.after('d9');
  const b = f.bullets().join('\n');
  assert.match(b, /ref refs\/superdev\/demo added/);
  assert.match(b, /ref refs\/superdev-seen\/abc\/demo added/);
});

test('a non-base branch moved onto the scope tip is reported', () => {
  const f = fresh();
  git(f.repo, 'branch', 'other-b');
  f.baseline('d10');
  git(f.repo, 'branch', '-f', 'other-b', 'feat/demo');
  f.after('d10');
  assert.match(f.bullets().join('\n'), /ref refs\/heads\/other-b moved from/);
});

test('the base branch fast-forwarded to a fetched remote base that moved raises nothing', () => {
  const f = fresh();
  f.baseline('d11');
  const clone = f.repo + '-clone';
  made.push(clone);
  git(f.repo, 'clone', '-q', git(f.repo, 'remote', 'get-url', 'origin'), clone);
  fs.writeFileSync(path.join(clone, 'r.txt'), 'r\n');
  git(clone, 'add', 'r.txt');
  git(clone, 'commit', '-q', '-m', 'remote');
  git(clone, 'push', '-q', 'origin', 'main');
  git(f.repo, 'fetch', '-q', 'origin');
  git(f.repo, 'merge', '-q', '--ff-only', 'origin/main');
  assert.match(f.after('d11').stdout, /^clean d11/);
});

test('the base branch landing on a squash commit with the scope tip\'s tree raises nothing', () => {
  const f = fresh();
  git(f.repo, 'switch', '-q', 'feat/demo');
  git(f.repo, 'merge', '-q', '--no-edit', 'main');
  git(f.repo, 'switch', '-q', 'main');
  f.baseline('d12');
  git(f.repo, 'merge', '-q', '--squash', 'feat/demo');
  git(f.repo, 'commit', '-q', '-m', 'squash');
  assert.match(f.after('d12').stdout, /^clean d12/);
});

test('an outside worktree switched onto a live run\'s branch is reported', () => {
  const f = fresh();
  const outside = f.repo + '-outside2';
  made.push(outside);
  git(f.repo, 'worktree', 'add', '-q', '--detach', outside);
  f.baseline('d13');
  git(outside, 'switch', '-q', 'feat/demo');
  f.after('d13');
  assert.match(f.bullets().join('\n'), /worktree .*-outside2 switched from detached to feat\/demo/);
});

test('an outside worktree on a live run\'s branch, removed or switched to another owned branch, is reported', () => {
  const f = fresh();
  git(f.repo, 'branch', 'slice/demo/01', 'feat/demo');
  const gone = f.repo + '-outside3';
  const moved = f.repo + '-outside4';
  made.push(gone, moved);
  git(f.repo, 'worktree', 'add', '-q', gone, 'feat/demo');
  git(f.repo, 'worktree', 'add', '-q', moved, 'slice/demo/01');
  f.baseline('d14');
  git(f.repo, 'worktree', 'remove', gone);
  git(moved, 'switch', '-q', '--detach');
  git(moved, 'switch', '-q', 'feat/demo');
  f.after('d14');
  const b = f.bullets().join('\n');
  assert.match(b, /worktree .*-outside3 removed/);
  assert.match(b, /worktree .*-outside4 switched from slice\/demo\/01 to feat\/demo/);
});

// Commits the configured base branch `develop` on main, then cuts `develop` from it.
const configureDevelop = (f, spelling = 'develop', remote = null) => {
  fs.mkdirSync(path.join(f.repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'), `${remote ? `- **Remote:** \`${remote}\`.\n` : ''}- **Base branch:** \`${spelling}\`.\n`);
  git(f.repo, 'add', '.');
  git(f.repo, 'commit', '-q', '-m', 'configure base');
  git(f.repo, 'branch', 'develop');
};

test('a configured base other than main: its move onto the own merge reads clean, and the same move on main is reported', () => {
  const f = fresh();
  configureDevelop(f);
  f.baseline('d15');
  git(f.repo, 'branch', '-f', 'develop', 'feat/demo');
  assert.match(f.after('d15').stdout, /^clean d15/);
  f.baseline('d16');
  git(f.repo, 'update-ref', 'refs/heads/main', 'feat/demo');
  f.after('d16');
  assert.match(f.bullets().join('\n'), /ref refs\/heads\/main moved from/);
});

test('a base configured as origin/develop: the local branch moving onto the own merge reads clean', () => {
  const f = fresh();
  configureDevelop(f, 'origin/develop');
  f.baseline('d17');
  git(f.repo, 'branch', '-f', 'develop', 'feat/demo');
  assert.match(f.after('d17').stdout, /^clean d17/);
});

test('a base configured as origin/upstream/main: the local branch upstream/main moving onto the own merge reads clean', () => {
  const f = fresh();
  git(f.repo, 'remote', 'add', 'upstream', path.join(f.repo, 'nowhere'));
  configureDevelop(f, 'origin/upstream/main', 'origin');
  git(f.repo, 'branch', 'upstream/main');
  f.baseline('d18');
  git(f.repo, 'branch', '-f', 'upstream/main', 'feat/demo');
  assert.match(f.after('d18').stdout, /^clean d18/);
});

test('a base-branch move that is neither the own merge nor the fetched remote base is reported', () => {
  const f = fresh();
  f.baseline('d4');
  fs.writeFileSync(path.join(f.repo, 'b.txt'), 'b\n');
  git(f.repo, 'add', 'b.txt');
  git(f.repo, 'commit', '-q', '-m', 'operator');
  f.after('d4');
  assert.match(f.bullets().join('\n'), /ref refs\/heads\/main moved from/);
});

test('a run torn down between baseline and check raises nothing for its own refs', () => {
  const f = fresh();
  initRun(f.repo, 'other');
  git(f.repo, 'branch', 'feat/other');
  git(f.repo, 'branch', 'slice/other/01');
  f.baseline('d5');
  git(f.repo, 'branch', '-D', 'feat/other', 'slice/other/01');
  fs.rmSync(path.join(f.repo, '.superdev', 'scopes', 'other'), { recursive: true, force: true });
  const r = f.after('d5');
  assert.match(r.stdout, /^clean d5/);
});

test('a missing or consumed baseline reads not checked and adds a bullet', () => {
  const f = fresh();
  const r = f.after('nope');
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /^not checked no baseline recorded for dispatch nope/);
  assert.match(f.bullets()[0], /not checked during dispatch nope/);
  f.baseline('d6');
  assert.match(f.after('d6').stdout, /^clean/);
  assert.match(f.after('d6').stdout, /^not checked/);
});

test('a git call ended by a signal reads not checked, never clean', () => {
  const f = fresh();
  const bin = f.repo + '-gitbin';
  made.push(bin);
  fs.mkdirSync(bin, { recursive: true });
  const wrapper = path.join(bin, 'git');
  fs.writeFileSync(wrapper, `#!/bin/sh\nfor a in "$@"; do if [ "$a" = for-each-ref ]; then kill -9 $$; fi; done\nexec "${realGit}" "$@"\n`, { mode: 0o755 });
  const env = { ...f.pathEnv, PATH: bin + path.delimiter + f.pathEnv.PATH };
  const base = f.baseline('d7', env);
  assert.match(base.stdout, /^not checked git for-each-ref was ended by signal/);
  const r = f.after('d7');
  assert.match(r.stdout, /^not checked the baseline was not taken/);
  f.baseline('d8');
  const r2 = f.after('d8', env);
  assert.match(r2.stdout, /^not checked git for-each-ref was ended by signal/);
  assert.doesNotMatch(r2.stdout, /clean/);
});

test('a worktree path holding a newline reaches the bullet as one escaped line', { skip: process.platform === 'win32' }, () => {
  const f = fresh();
  f.baseline('d9');
  const odd = f.repo + '-odd\nname';
  made.push(odd);
  git(f.repo, 'worktree', 'add', '-q', '--detach', odd);
  f.after('d9');
  const hit = f.bullets().filter((b) => /worktree/.test(b));
  assert.strictEqual(hit.length, 1);
  assert.match(hit[0], /-odd\\nname added, observed during dispatch d9; no other session live in this repository \(\d{4}-\d{2}-\d{2}\)$/);
});

test('a dispatch id outside letters, digits, dot, underscore, and hyphen is refused', () => {
  const f = fresh();
  assert.notStrictEqual(f.baseline('../x').status, 0);
});

// The session clause of the one after-step bullet a stray file in the main checkout raises; every bullet of a check carries the same one.
const clauseOf = (f) => {
  const b = f.bullets().filter((x) => /after-step check: main checkout status changed/.test(x));
  assert.strictEqual(b.length, 1, b.join('\n'));
  return /observed during dispatch [^;]+; (.*) \(\d{4}-\d{2}-\d{2}\)$/.exec(b[0])[1];
};
const stray = (f) => fs.writeFileSync(path.join(f.repo, 'stray.txt'), 'x\n');

test('a session in an outside worktree is named, two sessions in id order on every bullet of the check', () => {
  const f = fresh();
  const outside = f.repo + '-wt';
  made.push(outside);
  git(f.repo, 'worktree', 'add', '-q', '--detach', outside);
  f.sessions([{ sessionId: MAIN, cwd: f.repo }, other(S2, path.join(outside, 'sub'), 'second'), other(S1, f.repo, 'first')]);
  f.baseline('o1');
  stray(f);
  git(f.repo, 'branch', 'stray-b');
  f.after('o1');
  const b = f.bullets().filter((x) => /after-step/.test(x));
  assert.strictEqual(b.length, 2);
  for (const x of b) assert.match(x, /; other sessions live in this repository: `first` in `[^`]+`, `second` in `[^`]+-wt\/sub` \(/);
});

test('a session in a sibling directory sharing the repository\'s name prefix is not named', () => {
  const f = fresh();
  const sib = f.repo + '-sib';
  made.push(sib);
  fs.mkdirSync(sib);
  f.sessions([{ sessionId: MAIN, cwd: f.repo }, other(S1, sib, 'sib')]);
  f.baseline('p1');
  stray(f);
  f.after('p1');
  assert.strictEqual(clauseOf(f), 'no other session live in this repository');
});

test('the --session row is never named, its id given in another letter case', () => {
  const f = fresh();
  f.baseline('c1', undefined, MAIN.toUpperCase());
  stray(f);
  f.after('c1', undefined, MAIN.toUpperCase());
  assert.strictEqual(clauseOf(f), 'no other session live in this repository');
});

test('a session live only at the baseline, or only at the check, is named', () => {
  const f = fresh();
  f.sessions([{ sessionId: MAIN, cwd: f.repo }, other(S1, f.repo, 'gone')]);
  f.baseline('l1');
  f.sessions([{ sessionId: MAIN, cwd: f.repo }]);
  stray(f);
  f.after('l1');
  assert.match(clauseOf(f), /^other sessions live in this repository: `gone` in `[^`]+`$/);
  const g = fresh();
  g.baseline('l2');
  g.sessions([{ sessionId: MAIN, cwd: g.repo }, other(S1, g.repo, 'late')]);
  stray(g);
  g.after('l2');
  assert.match(clauseOf(g), /^other sessions live in this repository: `late` in `[^`]+`$/);
});

test('a listing that fails, is empty, or lacks the --session row reads as not read at that moment, never as no other session', () => {
  const f = fresh();
  f.mode('fail');
  f.baseline('n1');
  f.sessions([{ sessionId: MAIN, cwd: f.repo }]);
  stray(f);
  f.after('n1');
  assert.strictEqual(clauseOf(f), 'no other session live at the check; other sessions not read at the baseline: claude agents --json unreadable the call failed');
  const g = fresh();
  g.sessions([{ sessionId: MAIN, cwd: g.repo }, other(S1, g.repo, 'seen')]);
  g.baseline('n2');
  g.sessions([]);
  stray(g);
  g.after('n2');
  assert.match(clauseOf(g), /^other sessions live in this repository: `seen` in `[^`]+`; other sessions not read at the check: claude agents --json does not list session [^;]+$/);
  const h = fresh();
  h.sessions([other(S1, path.join(h.repo, '..'))]);
  h.baseline('n3');
  h.mode('fail');
  stray(h);
  h.after('n3');
  assert.strictEqual(clauseOf(h), `other sessions not read at the baseline: claude agents --json does not list session ${MAIN}; other sessions not read at the check: claude agents --json unreadable the call failed`);
});

test('a check that fails at the check with no baseline session named states that none was live at the baseline', () => {
  const f = fresh();
  f.baseline('n4');
  f.mode('fail');
  stray(f);
  f.after('n4');
  assert.strictEqual(clauseOf(f), 'no other session live at the baseline; other sessions not read at the check: claude agents --json unreadable the call failed');
});

test('a clean check reads no listing: the session list is read once at the baseline and not again by a clean check', () => {
  const f = fresh();
  const calls = () => fs.readFileSync(path.join(f.bin, 'calls'), 'utf8').split('\n').filter(Boolean).length;
  f.baseline('n5');
  assert.strictEqual(calls(), 1);
  const r = f.after('n5');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /^clean n5$/m);
  assert.strictEqual(calls(), 1);
});

test('a baseline record with no session field reads as not read at the baseline', () => {
  const f = fresh();
  f.baseline('r1');
  const file = path.join(f.root, 'after-step', 'r1.json');
  const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete rec.sessions;
  fs.writeFileSync(file, JSON.stringify(rec) + '\n');
  stray(f);
  f.after('r1');
  assert.strictEqual(clauseOf(f), 'no other session live at the check; other sessions not read at the baseline: the baseline record holds no session read');
});

test('a row without cwd is named in an unknown directory, and a name with a backtick, @, and a trailing date stays inside its span', () => {
  const f = fresh();
  f.sessions([{ sessionId: MAIN, cwd: f.repo }, other(S1, undefined), other(S2, f.repo, 'a`b @team (2026-01-01)')]);
  f.baseline('u1');
  stray(f);
  f.after('u1');
  assert.match(clauseOf(f), new RegExp(`^other sessions live in this repository: \`${S1}\` in an unknown directory, \`a'b @team \\(2026-01-01\\)\` in \`[^\`]+\`$`));
  assert.match(f.bullets()[0], /\(2026-01-01\)` in `[^`]+` \(\d{4}-\d{2}-\d{2}\)$/);
});

test('a symlinked spelling of the main checkout matches it', () => {
  const f = fresh();
  const link = f.repo + '-link';
  made.push(link);
  fs.symlinkSync(f.repo, link, 'junction');
  f.sessions([{ sessionId: MAIN, cwd: f.repo }, other(S1, link, 'linked')]);
  f.baseline('s1');
  stray(f);
  f.after('s1');
  assert.match(clauseOf(f), /^other sessions live in this repository: `linked` in `[^`]+`$/);
});

test('a missing or malformed --session is refused', () => {
  const f = fresh();
  for (const sub of ['baseline', 'after']) {
    const missing = f.sc(['check', sub, '--dispatch', 'm1', '--root', f.root]);
    assert.notStrictEqual(missing.status, 0);
    assert.match(missing.stderr, /--session/);
    const bad = f.sc(['check', sub, '--dispatch', 'm1', '--session', '${CLAUDE_SESSION_ID}', '--root', f.root]);
    assert.notStrictEqual(bad.status, 0);
    assert.match(bad.stderr, /--session/);
  }
});

test('a report whose session clause differs records a second bullet; a not checked bullet carries no clause', () => {
  const f = fresh();
  f.baseline('k1');
  stray(f);
  f.after('k1');
  fs.rmSync(path.join(f.repo, 'stray.txt'));
  f.sessions([{ sessionId: MAIN, cwd: f.repo }, other(S1, f.repo, 'new')]);
  f.baseline('k1');
  stray(f);
  f.after('k1');
  assert.strictEqual(f.bullets().filter((x) => /after-step check: main checkout status changed/.test(x)).length, 2);
  f.after('k1');
  const nc = f.bullets().filter((x) => /not checked/.test(x));
  assert.strictEqual(nc.length, 1);
  assert.doesNotMatch(nc[0], /session/);
});

// The run state publishes a bullet and the pull request body copies it, so no bullet names a superdev path or script (INV-0269).
const toolNamed = /\.superdev|scope\.js/;
const neutral = (bullets) => {
  for (const b of bullets) assert.doesNotMatch(b, toolNamed);
  return bullets.join('\n');
};

test('the stray-file bullet names no superdev path', () => {
  const f = fresh();
  f.baseline('t1');
  stray(f);
  f.after('t1');
  assert.match(neutral(f.bullets()), /main checkout status changed \(a file written or removed outside the local run records\)/);
});

test('a base branch that cannot be read is a not checked bullet naming no script', () => {
  const f = fresh();
  fs.mkdirSync(path.join(f.repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'), '- **Base branch:** `-x`.\n');
  f.baseline('t2');
  f.after('t2');
  assert.match(neutral(f.bullets()), /not checked during dispatch t2: the base branch could not be read \(the lookup exited with status \d+\)/);
});

test('a worktree in the local run records is named by its branch, not its path', () => {
  const f = fresh();
  const proto = (name) => path.join(f.repo, '.superdev', 'prototypes', name);
  git(f.repo, 'worktree', 'add', '-q', '-b', 'proto-gone', proto('gone'));
  git(f.repo, 'worktree', 'add', '-q', '-b', 'proto-from', proto('moved'));
  git(f.repo, 'branch', 'proto-to');
  f.baseline('t3');
  git(f.repo, 'worktree', 'remove', proto('gone'));
  git(proto('moved'), 'switch', '-q', 'proto-to');
  git(f.repo, 'worktree', 'add', '-q', '-b', 'proto-new', proto('new'));
  git(f.repo, 'worktree', 'add', '-q', '--detach', proto('loose'));
  f.after('t3');
  const b = neutral(f.bullets());
  assert.match(b, /worktree in the local run records on branch proto-new added/);
  assert.match(b, /worktree in the local run records with a detached HEAD added/);
  assert.match(b, /worktree in the local run records on branch proto-gone removed/);
  assert.match(b, /worktree in the local run records switched from proto-from to proto-to/);
});

test('worktrees in the local run records that word alike are each printed with their path', () => {
  const f = fresh();
  const proto = (name) => path.join(f.repo, '.superdev', 'prototypes', name);
  f.baseline('t5');
  for (const name of ['one', 'two']) git(f.repo, 'worktree', 'add', '-q', '--detach', proto(name));
  const out = f.after('t5').stdout.replace(/\\/g, '/');
  for (const name of ['one', 'two']) assert.ok(out.includes(`/.superdev/prototypes/${name} added, observed during dispatch t5`), out);
  assert.match(neutral(f.bullets()), /worktree in the local run records with a detached HEAD added/);
  assert.strictEqual(f.bullets().filter((b) => /worktree/.test(b)).length, 1);
});

test('a session working in the local run records is named without its directory', () => {
  const f = fresh();
  const dir = path.join(f.repo, '.superdev', 'inline', 'x');
  fs.mkdirSync(dir, { recursive: true });
  f.sessions([{ sessionId: MAIN, cwd: f.repo }, other(S1, dir, 'inliner')]);
  f.baseline('t4');
  stray(f);
  const out = f.after('t4').stdout.replace(/\\/g, '/');
  neutral(f.bullets());
  assert.strictEqual(clauseOf(f), 'other sessions live in this repository: `inliner` in a directory of the local run records');
  assert.match(out, /`inliner` in `[^`]+\/\.superdev\/inline\/x`/);
});

test('a session named after a superdev command is recorded as another session and printed by its name', () => {
  const f = fresh();
  f.sessions([{ sessionId: MAIN, cwd: f.repo }, other(S1, f.repo, '/SuperDev:implement #9')]);
  f.baseline('t6');
  stray(f);
  const r = f.after('t6');
  assert.match(clauseOf(f), /^other sessions live in this repository: another session in `[^`]+`$/);
  assert.match(r.stdout, /`\/SuperDev:implement #9` in `/);
});

// On win32 the fake `claude` is a copy of node, which runs the `agents` script from the case's working directory.
test('an MSYS-spelled cwd matches its worktree on win32', { skip: process.platform !== 'win32' }, () => {
  const f = fresh();
  fs.copyFileSync(process.execPath, path.join(f.bin, 'claude.exe'));
  fs.writeFileSync(path.join(f.repo, 'agents'), `process.stdout.write(require('fs').readFileSync(${JSON.stringify(path.join(f.bin, 'list.json'))}, 'utf8'));\n`);
  fs.appendFileSync(path.join(f.repo, '.git', 'info', 'exclude'), 'agents\n');
  const msys = '/' + f.repo[0].toLowerCase() + f.repo.slice(2).split(path.sep).join('/');
  f.sessions([{ sessionId: MAIN, cwd: f.repo }, other(S1, msys, 'msys')]);
  f.baseline('w1');
  stray(f);
  f.after('w1');
  assert.match(clauseOf(f), /^other sessions live in this repository: `msys` in `[^`]+`$/);
});

test('a session name prints with no control or invisible character', () => {
  const f = fresh();
  f.sessions([{ sessionId: MAIN, cwd: f.repo }, other(S1, f.repo, 'na\u009b\u200bme')]);
  f.baseline('t7');
  stray(f);
  const r = f.after('t7');
  assert.match(r.stdout, /`na\\u\{9b\}\\u\{200b\}me` in `/);
  assert.doesNotMatch(r.stdout, /[\u009b\u200b]/);
});

test('a not checked line quoting the baseline record shows its invisible character as an escape', () => {
  const f = fresh();
  f.baseline('d9');
  const dir = path.join(f.root, 'after-step');
  const file = path.join(dir, fs.readdirSync(dir)[0]);
  fs.writeFileSync(file, JSON.stringify({ v: 1, dispatch: 'd9', failed: 'bad \u200bread' }) + '\n');
  assert.match(f.after('d9').stdout, /^not checked the baseline was not taken: bad \\u\{200b\}read/);
});
