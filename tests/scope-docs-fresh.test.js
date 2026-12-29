'use strict';

// Suite for plugin/scripts/scope.js's `docs fresh` (ADR 0301, INV-0050): the read-only verdict on whether the inline doc
// pass the ledger's `**Docs:** inline@<sha>` record names still covers the scope branch tip, judged by the covered-tip
// chain walk (ADR 0299) and the run root's judged-current list, `docs-current`. Each case runs the real CLI in a child
// process from a copy of one fixture repository. A case that needs git itself to answer differently runs the CLI with a
// `git` wrapper first on PATH, built beside the fixture, that answers one call its own way and hands every other to the
// real git.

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

// main: c1 (a.txt, m.txt, README.md, docs/guide.md). feat/demo: c1 → c2 → c3. A run root `demo` at `implementing`.
const template = templateOnce((dir) => {
  git(dir, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'a.txt'), '1\n');
  fs.writeFileSync(path.join(dir, 'm.txt'), 'm\n');
  fs.writeFileSync(path.join(dir, 'README.md'), '# demo\n');
  fs.mkdirSync(path.join(dir, 'docs'));
  fs.writeFileSync(path.join(dir, 'docs', 'guide.md'), '# guide\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'c1');
  git(dir, 'switch', '-q', '-c', 'feat/demo');
  for (const n of ['2', '3']) {
    fs.writeFileSync(path.join(dir, 'a.txt'), `${n}\n`);
    git(dir, 'commit', '-q', '-am', `c${n}`);
  }
  const root = path.join(dir, '.superdev', 'scopes', 'demo');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), '## Definition of Done\n\n- [ ] The first thing holds — #1\n');
  const r = spawnSync(process.execPath, [scopePath, 'init', 'feat/demo', 'implementing'], { cwd: dir, input: sliceJson, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, 'fixture init: ' + r.stderr);
}, 'scope-docs-fresh-');

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const fresh = () => {
  const repo = copyFixture(template(), 'scope-docs-fresh-case-');
  made.push(repo, path.join(repo, '..', path.basename(repo) + '-bin'));
  const root = path.join(repo, '.superdev', 'scopes', 'demo');
  const sc = (argv, env) => {
    const r = spawnDecided(process.execPath, [scopePath, ...argv], { cwd: repo, encoding: 'utf8', env: env || process.env }, 'scope.js ' + argv.join(' '));
    return r;
  };
  const rev = (ref) => git(repo, 'rev-parse', ref);
  // Records the inline pass at `sha` (the branch tip by default) through the shipped `docs set`.
  const record = (sha) => {
    const r = sc(['docs', 'set', `inline@${sha || rev('feat/demo')}`, '--root', root]);
    assert.strictEqual(r.status, 0, 'docs set: ' + r.stderr);
  };
  // Writes the judged-current list as raw bytes.
  const list = (text) => fs.writeFileSync(path.join(root, 'docs-current'), text);
  // The verdict lines of `docs fresh` against `base` (main by default).
  const check = ({ base, env } = {}) => {
    const r = sc(['docs', 'fresh', '--root', root, '--branch', 'feat/demo', '--base', base || 'main'], env);
    assert.strictEqual(r.status, 0, 'docs fresh exits 0: ' + r.stderr);
    return r.stdout.split('\n').filter(Boolean);
  };
  const handCommit = (msg) => {
    fs.writeFileSync(path.join(repo, 'a.txt'), `${msg}\n`);
    git(repo, 'commit', '-q', '-am', msg);
    return rev('HEAD');
  };
  return { repo, root, sc, rev, record, list, check, handCommit };
};

test('fresh, with the listed paths, when the record is the branch tip and the list names tracked docs', () => {
  const f = fresh();
  f.list('README.md\ndocs/guide.md\n');
  f.record();
  assert.deepStrictEqual(f.check(), ['fresh', 'README.md', 'docs/guide.md']);
});

test('a listed path that holds a control character prints with its unsafe characters as escapes', () => {
  const f = fresh();
  const doc = 'docs/gu\u009b\u200bide.md';
  fs.writeFileSync(path.join(f.repo, doc), '# guide\n');
  git(f.repo, 'add', doc);
  git(f.repo, 'commit', '-q', '-m', 'doc');
  f.list(`${doc}\n`);
  f.record();
  assert.deepStrictEqual(f.check(), ['fresh', 'docs/gu\\u{9b}\\u{200b}ide.md']);
});

test('a listed or missing path with an emoji and its variation selector prints as written', () => {
  const f = fresh();
  const doc = 'docs/\u2764\ufe0f.md';
  fs.writeFileSync(path.join(f.repo, doc), '# guide\n');
  git(f.repo, 'add', doc);
  git(f.repo, 'commit', '-q', '-m', 'doc');
  f.list(`${doc}\n`);
  f.record();
  assert.deepStrictEqual(f.check(), ['fresh', doc]);
  const gone = 'docs/gone\u2764\ufe0f.md';
  f.list(`${gone}\n`);
  assert.deepStrictEqual(f.check(), ['stale missing-path', gone]);
});

// A commit on main touching `file`, made with feat/demo checked out again afterwards. Returns the new main tip.
const onMain = (f, file, content, msg) => {
  git(f.repo, 'switch', '-q', 'main');
  fs.writeFileSync(path.join(f.repo, file), content);
  git(f.repo, 'add', file);
  git(f.repo, 'commit', '-q', '-m', msg);
  git(f.repo, 'switch', '-q', 'feat/demo');
  return f.rev('main');
};
// A branch `name` cut from `from`, carrying one commit that adds `file`; feat/demo is checked out again afterwards.
const sideBranch = (f, name, from, file) => {
  git(f.repo, 'switch', '-q', '-c', name, from);
  fs.writeFileSync(path.join(f.repo, file), `${name}\n`);
  git(f.repo, 'add', file);
  git(f.repo, 'commit', '-q', '-m', `${name} work`);
  git(f.repo, 'switch', '-q', 'feat/demo');
};
const merge = (f, msg, ...refs) => {
  git(f.repo, 'merge', '-q', '--no-ff', '-m', msg, ...refs);
  return f.rev('HEAD');
};

test('fresh after a conflict-free merge of the base branch onto the recorded commit', () => {
  const f = fresh();
  f.list('README.md\n');
  f.record();
  onMain(f, 'm.txt', 'm2\n', 'm2');
  merge(f, 'merge main', 'main');
  assert.deepStrictEqual(f.check(), ['fresh', 'README.md']);
});

test('stale commits after a commit that is no clean base merge, naming each commit that broke coverage', () => {
  const cases = [
    ['a non-merge commit', (f) => [f.handCommit('hand')]],
    ['a hand-resolved base merge', (f) => {
      onMain(f, 'a.txt', 'main side\n', 'm2');
      const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'merge', '-q', '--no-ff', '-m', 'merge main with conflict', 'main'], { cwd: f.repo, encoding: 'utf8' });
      assert.notStrictEqual(r.status, 0, 'the merge conflicts');
      fs.writeFileSync(path.join(f.repo, 'a.txt'), 'resolved\n');
      git(f.repo, 'add', 'a.txt');
      git(f.repo, 'commit', '-q', '--no-edit');
      return [f.rev('HEAD')];
    }],
    ['a clean merge of a branch that is not the base', (f) => {
      sideBranch(f, 'side', 'main', 's.txt');
      return [merge(f, 'merge side', 'side')];
    }],
  ];
  for (const [name, arrange] of cases) {
    const f = fresh();
    f.list('README.md\n');
    f.record();
    const shas = arrange(f);
    const lines = f.check();
    assert.strictEqual(lines[0], 'stale commits', `${name}: ${lines.join(' | ')}`);
    assert.deepStrictEqual(lines.slice(1).map((l) => l.split(' ')[0]), shas, `${name}: names the commit`);
  }
});

test('each record that cannot vouch for the tip reads stale with its own exact reason', () => {
  const cases = [
    ['no-record', () => {}],
    ['not-inline', (f) => { f.sc(['docs', 'set', 'inline', '--root', f.root]); }],
    ['not-inline', (f) => { f.sc(['docs', 'set', 'writer', '--root', f.root]); }],
    ['unreadable-record', (f) => { f.record(f.rev('feat/demo').slice(0, 12)); }],
    ['unreadable-record', (f) => { f.record('z'.repeat(40)); }],
    ['missing-commit', (f) => { f.record('0123456789abcdef'.repeat(3).slice(0, 40)); }],
    ['rewritten', (f) => {
      f.record();
      fs.writeFileSync(path.join(f.repo, 'a.txt'), 'amended\n');
      git(f.repo, 'commit', '-q', '--amend', '-am', 'c3 amended');
    }],
    ['rewritten', (f) => {
      // A record reachable only through a second parent is off the first-parent chain.
      sideBranch(f, 'side', 'feat/demo~1', 's.txt');
      merge(f, 'merge side', 'side');
      f.record(f.rev('side'));
    }],
  ];
  for (const [reason, arrange] of cases) {
    const f = fresh();
    f.list('README.md\n');
    arrange(f);
    assert.deepStrictEqual(f.check(), [`stale ${reason}`], `${reason}: one line naming the reason`);
  }
});

test('each judged-current list that cannot vouch reads stale with its own exact reason', () => {
  const cases = [
    ['no-list', () => {}],
    ['unreadable-list', (f) => fs.mkdirSync(path.join(f.root, 'docs-current'))],
    ['invalid-list', (f) => f.list('')],
    ['invalid-list', (f) => f.list('README.md\n\ndocs/guide.md\n')],
    ['invalid-list', (f) => f.list('README.md\n   \n')],
    ['invalid-list', (f) => f.list('none: nothing relevant\nREADME.md\n')],
    ['invalid-list', (f) => f.list('none:\n')],
    ['invalid-list', (f) => f.list('none:   \n')],
    ['invalid-list', (f) => f.list('/etc/passwd\n')],
    ['invalid-list', (f) => f.list('docs/../README.md\n')],
    ['invalid-list', (f) => f.list('..\\README.md\n')],
    ['invalid-list', (f) => f.list('C:/Users/x/README.md\n')],
    ['invalid-list', (f) => f.list('/c/Users/x/README.md\n')],
    ['invalid-list', (f) => f.list('README\0.md\n')],
    ['invalid-list', (f) => f.list('README.md\r\n')],
    ['invalid-list', (f) => f.list('README.md\rdocs/guide.md\n')],
  ];
  for (const [reason, arrange] of cases) {
    const f = fresh();
    f.record();
    arrange(f);
    assert.deepStrictEqual(f.check(), [`stale ${reason}`], `${reason} (${JSON.stringify(arrange.toString())}): one line naming the reason`);
  }
});

test('stale missing-path names each listed path absent as a file at the branch tip, whatever the working tree holds', () => {
  const f = fresh();
  fs.writeFileSync(path.join(f.repo, 'untracked.md'), 'only on disk\n');
  f.list('README.md\nuntracked.md\ndocs\ngone.md\n');
  f.record();
  assert.deepStrictEqual(f.check(), ['stale missing-path', 'untracked.md', 'docs', 'gone.md']);
});

// The environment of a CLI run whose `git --version` prints `version` and whose `git <failSub>` exits 2, every other
// call reaching the real git.
const wrapped = (f, { version, failSub } = {}) => {
  const bin = path.join(f.repo, '..', path.basename(f.repo) + '-bin');
  fs.mkdirSync(bin, { recursive: true });
  const lines = ['#!/bin/sh'];
  if (version) lines.push(`if [ "$1" = "--version" ]; then echo '${version}'; exit 0; fi`);
  if (failSub) lines.push(`if [ "$1" = "${failSub}" ]; then exit 2; fi`);
  lines.push(`exec '${realGit}' "$@"`);
  fs.writeFileSync(path.join(bin, 'git'), lines.join('\n') + '\n', { mode: 0o755 });
  return { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` };
};

test('a git failure or a git too old reads stale, never fresh, prints the verdict line, and exits 0', { skip: process.platform === 'win32' && 'a sh wrapper on PATH' }, () => {
  const cases = [
    ['git-failed', (f) => wrapped(f, { failSub: 'rev-parse' })],
    ['git-failed', (f) => { f.handCommit('docs'); f.record(f.rev('feat/demo~1')); return wrapped(f, { failSub: 'rev-list' }); }],
    ['git-failed', (f) => wrapped(f, { failSub: 'cat-file' })],
    ['git-too-old', (f) => { onMain(f, 'm.txt', 'm2\n', 'm2'); merge(f, 'merge main', 'main'); return wrapped(f, { version: 'git version 2.35.9' }); }],
  ];
  for (const [reason, arrange] of cases) {
    const f = fresh();
    f.list('README.md\n');
    f.record();
    const env = arrange(f);
    assert.deepStrictEqual(f.check({ env }), [`stale ${reason}`], `${reason}: the verdict line`);
  }
});

const runFiles = (f) => ['ledger.md', 'trace.jsonl', 'digest.json', 'run.lock'].map((n) => (fs.existsSync(path.join(f.root, n)) ? fs.readFileSync(path.join(f.root, n), 'utf8') : null));

test('docs fresh leaves the ledger, the trace, and the digest byte-identical, and needs no run lock', () => {
  const f = fresh();
  f.list('README.md\n');
  f.record();
  fs.rmSync(path.join(f.root, 'run.lock'), { force: true });
  const before = runFiles(f);
  assert.deepStrictEqual(f.check(), ['fresh', 'README.md'], 'fresh');
  f.handCommit('hand');
  assert.strictEqual(f.check()[0], 'stale commits', 'stale');
  assert.deepStrictEqual(runFiles(f), before, 'no ledger change, no trace event, no digest seal, no lock');
});

test('a usage error refuses with exit 1, naming the missing option or the extra argument', () => {
  const f = fresh();
  const cases = [
    [['docs', 'fresh', '--branch', 'feat/demo', '--base', 'main'], /--root/],
    [['docs', 'fresh', '--root', f.root, '--base', 'main'], /--branch/],
    [['docs', 'fresh', '--root', f.root, '--branch', 'feat/demo'], /--base/],
    [['docs', 'fresh', '--root', f.root, '--branch', 'feat/demo', '--base', 'main', 'extra'], /extra/],
  ];
  for (const [argv, named] of cases) {
    const r = f.sc(argv);
    assert.strictEqual(r.status, 1, argv.join(' ') + ': ' + r.stderr);
    assert.match(r.stderr, named, argv.join(' ') + ': ' + r.stderr);
    assert.strictEqual(r.stdout, '', 'no verdict printed');
  }
});

test('docs set inline@<sha>, get docs, publish, and adopt round-trip the value, and --help names docs fresh', () => {
  const f = fresh();
  const value = `inline@${f.rev('feat/demo')}`;
  f.record();
  assert.strictEqual(f.sc(['get', 'docs', '--root', f.root]).stdout.trim(), value, 'get docs');
  const body = 'Anchor text\n\n' + f.sc(['publish', '--root', f.root]).stdout;
  assert.ok(body.split('\n').includes(`**Docs:** ${value}`), 'publish carries the line');
  const other = path.join(f.repo, '..', path.basename(f.repo) + '-bin', 'demo');
  fs.mkdirSync(other, { recursive: true });
  fs.copyFileSync(path.join(f.root, 'dod.md'), path.join(other, 'dod.md'));
  const r = spawnDecided(process.execPath, [scopePath, 'adopt', '--root', other], { cwd: f.repo, input: body, encoding: 'utf8' }, 'scope.js adopt');
  assert.strictEqual(r.status, 0, 'adopt: ' + r.stderr);
  assert.strictEqual(f.sc(['get', 'docs', '--root', other]).stdout.trim(), value, 'the adopted ledger reads the same value');
  const help = f.sc(['--help']).stdout;
  assert.match(help, /docs fresh /, 'usage names docs fresh');
  assert.match(help, /inline@<sha>/, 'usage names the inline@<sha> form');
});

test('fresh with a none: list, printing that line, with no tip check', () => {
  const f = fresh();
  f.list('none: the scope changed only test code\n');
  f.record();
  assert.deepStrictEqual(f.check(), ['fresh', 'none: the scope changed only test code']);
});

test('a commit subject and the list\'s own lines print with no control or invisible character', () => {
  const f = fresh();
  f.list('none: nothing\u001b[31m\u009b\u200b to judge\n');
  f.record();
  assert.deepStrictEqual(f.check(), ['fresh', 'none: nothing to judge']);
  const hand = f.handCommit('test \u001b[31m\u009b\u200bfix');
  assert.deepStrictEqual(f.check(), ['stale commits', `${hand} test fix`]);
});
