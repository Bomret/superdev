'use strict';

// Suite for plugin/scripts/scope.js's `reviewed check` (ADR 0273, INV-0201): the read-only verdict on a recorded
// reviewed tip, `delta <sha> <old range base>`, `unchanged <sha>`, or `whole <reason>`. `tests/scope-findings.test.js` holds
// what the verdict takes from the review log and the trailing word for changed criteria on an unmoved tip. Each case runs the real CLI in
// a child process from a copy of one fixture repository. A case that needs git itself to answer differently runs the
// CLI with a `git` wrapper first on PATH, built in the fixture, that answers one call its own way and hands every other
// to the real git.

const { test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { copyFixture, templateOnce } = require('./fixture-git');
const { scopePath, sliceJson } = require('./scope-setup');
const { spawnDecided } = require('./spawn-verdict');
const { fakeGit } = require('./fake-git');

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();
const realGit = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['git'], { encoding: 'utf8' }).split(/\r?\n/)[0].trim();

// main: c1. feat/demo: c1 → c2 → c3. A run root `demo` at `implementing` whose dod.md holds two criteria.
const template = templateOnce((dir) => {
  git(dir, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'a.txt'), '1\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'c1');
  git(dir, 'switch', '-q', '-c', 'feat/demo');
  for (const n of ['2', '3']) {
    fs.writeFileSync(path.join(dir, 'a.txt'), `${n}\n`);
    git(dir, 'commit', '-q', '-am', `c${n}`);
  }
  const root = path.join(dir, '.superdev', 'scopes', 'demo');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), '## Definition of Done\n\n- [ ] The first thing holds — #1\n- [ ] The second thing holds — scope\n');
  const r = spawnSync(process.execPath, [scopePath, 'init', 'feat/demo', 'implementing'], { cwd: dir, input: sliceJson, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, 'fixture init: ' + r.stderr);
}, 'scope-reviewed-check-');

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const fresh = () => {
  const repo = copyFixture(template(), 'scope-reviewed-check-case-');
  made.push(repo, path.join(repo, '..', path.basename(repo) + '-bin'));
  const root = path.join(repo, '.superdev', 'scopes', 'demo');
  const sc = (argv, env) => {
    const r = spawnDecided(process.execPath, [scopePath, ...argv], { cwd: repo, encoding: 'utf8', env: env || process.env }, 'scope.js ' + argv.join(' '));
    return r;
  };
  const rev = (ref) => git(repo, 'rev-parse', ref);
  const set = (tip) => assert.strictEqual(sc(['reviewed', 'set', '--branch', 'feat/demo', ...(tip ? ['--tip', tip] : []), '--root', root]).status, 0, 'reviewed set');
  const check = (env) => {
    const r = sc(['reviewed', 'check', '--branch', 'feat/demo', '--base', 'main', '--root', root], env);
    assert.strictEqual(r.status, 0, 'reviewed check exits 0: ' + r.stderr);
    const lines = r.stdout.split('\n').filter(Boolean);
    assert.strictEqual(lines.length, 1, 'reviewed check prints one verdict line: ' + r.stdout);
    return lines[0];
  };
  return { repo, root, sc, rev, set, check };
};

test('a recorded ancestor tip, unchanged criteria, and a recent git: the delta since that tip', () => {
  const f = fresh();
  f.set('feat/demo~1');
  assert.strictEqual(f.check(), `delta ${f.rev('feat/demo~1')} ${f.rev('main')}`, 'delta <recorded sha> <old range base>');
});

test('a tag named like the base branch gives the delta no other old range base', () => {
  const f = fresh();
  f.set('feat/demo~1');
  git(f.repo, 'tag', 'main', 'feat/demo~1');
  assert.strictEqual(f.check(), `delta ${f.rev('feat/demo~1')} ${f.rev('refs/heads/main')}`);
});

test('a killed read of the base branch reads whole git-failed', () => {
  const f = fresh();
  f.set('feat/demo~1');
  assert.strictEqual(f.check(fakeGit({ match: '^rev-parse --verify --quiet --end-of-options refs/heads/main' }).env), 'whole git-failed');
});

const ledgerFile = (f) => path.join(f.root, 'ledger.md');
const runFiles = (f) => ['ledger.md', 'trace.jsonl', 'digest.json'].map((n) => (fs.existsSync(path.join(f.root, n)) ? fs.readFileSync(path.join(f.root, n), 'utf8') : null));
// Rewrites the record's line in the fixture's ledger, as a ledger from another run or a hand edit would carry it.
const writeRecord = (f, value) => {
  const text = fs.readFileSync(ledgerFile(f), 'utf8');
  fs.writeFileSync(ledgerFile(f), text.replace(/^\*\*Reviewed:\*\* .*$/m, `**Reviewed:** ${value}`));
};
// The environment of a CLI run whose `git --version` prints `version`, or whose `git <sub>` exits 2, every other call reaching the real git.
const wrapped = (f, { version, failSub }) => {
  const bin = path.join(f.repo, '..', path.basename(f.repo) + '-bin');
  fs.mkdirSync(bin, { recursive: true });
  const lines = ['#!/bin/sh'];
  if (version) lines.push(`if [ "$1" = "--version" ]; then echo '${version}'; exit 0; fi`);
  if (failSub) lines.push(`if [ "$1" = "${failSub}" ]; then exit 2; fi`);
  lines.push(`exec '${realGit}' "$@"`);
  fs.writeFileSync(path.join(bin, 'git'), lines.join('\n') + '\n', { mode: 0o755 });
  return { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` };
};

// A commit on main, merged into the scope branch.
const mergeMain = (f) => {
  git(f.repo, 'switch', '-q', 'main');
  fs.writeFileSync(path.join(f.repo, 'm.txt'), 'm\n');
  git(f.repo, 'add', 'm.txt');
  git(f.repo, 'commit', '-q', '-m', 'm1');
  git(f.repo, 'switch', '-q', 'feat/demo');
  git(f.repo, 'merge', '-q', '--no-ff', '-m', 'merge main', 'main');
};

test('commits without a merge need no recent git: a delta on a git that cannot show a merge\'s resolution', () => {
  const f = fresh();
  f.set('feat/demo~1');
  assert.strictEqual(f.check(wrapped(f, { version: 'git version 2.35.9' })), `delta ${f.rev('feat/demo~1')} ${f.rev('main')}`);
});

test('a changed criterion leaves the delta standing and is said at its end', () => {
  const f = fresh();
  f.set('feat/demo~1');
  fs.appendFileSync(path.join(f.root, 'dod.md'), '- [ ] A third thing holds — #2\n');
  assert.strictEqual(f.check(), `delta ${f.rev('feat/demo~1')} ${f.rev('main')} criteria-changed`);
});

test('the branch tip equals the recorded tip: unchanged', () => {
  const f = fresh();
  f.set();
  assert.strictEqual(f.check(), `unchanged ${f.rev('feat/demo')}`, 'unchanged <recorded sha>');
});

test('each reason the record no longer holds reads the whole range, with its own reason, and writes nothing', () => {
  const cases = [
    ['no-record', () => {}],
    ['unreadable-record', (f) => { f.set('feat/demo~1'); writeRecord(f, 'not a record'); }],
    ['missing-commit', (f) => {
      f.set('feat/demo~1');
      const digest = fs.readFileSync(ledgerFile(f), 'utf8').match(/^\*\*Reviewed:\*\* \S+ (\S+)$/m)[1];
      writeRecord(f, `${'0123456789abcdef'.repeat(3).slice(0, 40)} ${digest}`);
    }],
    ['rewritten', (f) => {
      f.set();
      fs.writeFileSync(path.join(f.repo, 'a.txt'), 'amended\n');
      git(f.repo, 'commit', '-q', '--amend', '-am', 'c3 amended');
    }],
    ['dod-unreadable', (f) => { f.set('feat/demo~1'); fs.rmSync(path.join(f.root, 'dod.md')); }],
    ['untraceable-base', (f) => {
      f.set('feat/demo~1');
      git(f.repo, 'switch', '-q', '--orphan', 'lonely');
      fs.writeFileSync(path.join(f.repo, 'b.txt'), 'b\n');
      git(f.repo, 'add', 'b.txt');
      git(f.repo, 'commit', '-q', '-m', 'lonely');
      git(f.repo, 'switch', '-q', '-f', 'feat/demo');
    }, 'lonely'],
    ['git-too-old', (f) => { f.set('feat/demo~1'); mergeMain(f); return wrapped(f, { version: 'git version 2.35.9' }); }],
    ['git-too-old', (f) => { f.set('feat/demo~1'); mergeMain(f); return wrapped(f, { version: 'git version unknown' }); }],
    ['git-failed', (f) => { f.set('feat/demo~1'); return wrapped(f, { failSub: 'rev-list' }); }],
  ];
  for (const [reason, arrange, base] of cases) {
    const f = fresh();
    const env = arrange(f);
    const before = runFiles(f);
    const r = f.sc(['reviewed', 'check', '--branch', 'feat/demo', '--base', base || 'main', '--root', f.root], env);
    assert.strictEqual(r.status, 0, `${reason}: exits 0: ${r.stderr}`);
    assert.strictEqual(r.stdout, `whole ${reason}\n`, `${reason}: one whole line naming the reason`);
    assert.deepStrictEqual(runFiles(f), before, `${reason}: no ledger change, no trace event, no digest seal`);
  }
});

test('a recorded tip reachable only through a second parent is no first-parent ancestor: rewritten', () => {
  const f = fresh();
  git(f.repo, 'switch', '-q', '-c', 'side');
  fs.writeFileSync(path.join(f.repo, 's.txt'), 's\n');
  git(f.repo, 'add', 's.txt');
  git(f.repo, 'commit', '-q', '-m', 's1');
  git(f.repo, 'switch', '-q', 'feat/demo');
  fs.writeFileSync(path.join(f.repo, 'a.txt'), '4\n');
  git(f.repo, 'commit', '-q', '-am', 'c4');
  git(f.repo, 'merge', '-q', '--no-ff', '-m', 'merge side', 'side');
  f.set('side');
  assert.strictEqual(f.check(), 'whole rewritten', 'an ancestor off the first-parent chain reads as rewritten');
  f.set('feat/demo~1');
  assert.strictEqual(f.check(), `delta ${f.rev('feat/demo~1')} ${f.rev('main')}`, 'its first-parent neighbour still reads as a delta');
});

test('the old range base: the recorded Base where it is an ancestor of the recorded tip, else the merge-base', () => {
  const f = fresh();
  f.set('feat/demo~1');
  assert.strictEqual(f.sc(['base', 'set', 'feat/demo~1', '--root', f.root]).status, 0, 'base set at the recorded tip');
  assert.strictEqual(f.check(), `delta ${f.rev('feat/demo~1')} ${f.rev('feat/demo~1')}`, 'a recorded Base that is an ancestor of the recorded tip is the old range base');
  assert.strictEqual(f.sc(['base', 'set', 'feat/demo', '--root', f.root]).status, 0, 'base set past the recorded tip');
  assert.strictEqual(f.check(), `delta ${f.rev('feat/demo~1')} ${f.rev('main')}`, 'a recorded Base past the recorded tip gives way to the merge-base');
});

test('a vendor-suffixed git version reads as its numbers', () => {
  for (const version of ['git version 2.39.3 (Apple Git-146)', 'git version 2.45.1.windows.1']) {
    const f = fresh();
    f.set('feat/demo~1');
    const base = f.rev('main');
    mergeMain(f);
    assert.strictEqual(f.check(wrapped(f, { version })), `delta ${f.rev('feat/demo~2')} ${base}`, `${version} is recent enough`);
  }
});

test('the delta and unchanged verdicts write nothing either', () => {
  const f = fresh();
  f.set('feat/demo~1');
  const before = runFiles(f);
  assert.match(f.check(), /^delta /, 'a delta');
  assert.deepStrictEqual(runFiles(f), before, 'delta writes nothing');
  f.set();
  const mid = runFiles(f);
  assert.match(f.check(), /^unchanged /, 'unchanged');
  assert.deepStrictEqual(runFiles(f), mid, 'unchanged writes nothing');
});

test('a base with a configured remote\'s prefix gives the old range base from its tracking ref, never a local namesake', () => {
  const f = fresh();
  git(f.repo, 'remote', 'add', 'upstream', path.join(f.repo, 'nowhere'));
  f.set('feat/demo~1');
  git(f.repo, 'branch', 'upstream/main', 'feat/demo~1');
  const check = (env) => f.sc(['reviewed', 'check', '--branch', 'feat/demo', '--base', 'upstream/main', '--root', f.root], env).stdout.trim();
  assert.strictEqual(check(), 'whole untraceable-base', 'an unresolved tracking ref is never the namesake');
  git(f.repo, 'update-ref', 'refs/remotes/upstream/main', 'main');
  assert.strictEqual(check(), `delta ${f.rev('feat/demo~1')} ${f.rev('refs/heads/main')}`);
  assert.strictEqual(check(fakeGit({ match: '^remote$' }).env), 'whole git-failed');
});
