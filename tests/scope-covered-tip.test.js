'use strict';

// Suite for plugin/scripts/scope.js's covered-tip verbs (ADR 0299, INV-0215): `covered set`, `covered advance`, the
// read-only `covered check`, `get covered`, and the record's independence from the reviewed tip and from `adopt`. Each
// case runs the real CLI in a child process from a copy of one fixture repository. A case that needs git itself to
// answer differently runs the CLI with a `git` wrapper first on PATH, built beside the fixture, that answers one call its
// own way and hands every other to the real git.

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
  fs.writeFileSync(path.join(dir, 'm.txt'), 'm\n');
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
}, 'scope-covered-tip-');

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const fresh = () => {
  const repo = copyFixture(template(), 'scope-covered-tip-case-');
  made.push(repo, path.join(repo, '..', path.basename(repo) + '-bin'));
  const root = path.join(repo, '.superdev', 'scopes', 'demo');
  const sc = (argv, env) => {
    const r = spawnDecided(process.execPath, [scopePath, ...argv], { cwd: repo, encoding: 'utf8', env: env || process.env }, 'scope.js ' + argv.join(' '));
    return r;
  };
  const rev = (ref) => git(repo, 'rev-parse', ref);
  const set = (tip) => {
    const r = sc(['covered', 'set', '--branch', 'feat/demo', ...(tip ? ['--tip', tip] : []), '--root', root]);
    assert.strictEqual(r.status, 0, 'covered set: ' + r.stderr);
  };
  // The verdict lines of `covered check`, judged on the branch or on `--sha`, against `base` (main by default).
  const check = ({ sha, base, env } = {}) => {
    const r = sc(['covered', 'check', ...(sha ? ['--sha', sha] : ['--branch', 'feat/demo']), '--base', base || 'main', '--root', root], env);
    assert.strictEqual(r.status, 0, 'covered check exits 0: ' + r.stderr);
    return r.stdout.split('\n').filter(Boolean);
  };
  // A commit on feat/demo that changes `a.txt`, as a hand fix would.
  const handCommit = (msg) => {
    fs.writeFileSync(path.join(repo, 'a.txt'), `${msg}\n`);
    git(repo, 'commit', '-q', '-am', msg);
    return rev('HEAD');
  };
  return { repo, root, sc, rev, set, check, handCommit };
};

test('the reproduction of #532: a hand commit on top of the reviewed tip reads uncovered and is named', () => {
  const f = fresh();
  assert.strictEqual(f.sc(['reviewed', 'set', '--branch', 'feat/demo', '--root', f.root]).status, 0, 'reviewed set');
  f.set();
  const hand = f.handCommit('test fix');
  const lines = f.check();
  assert.strictEqual(lines[0], 'uncovered commits', 'the verdict names the reason: ' + lines.join('\n'));
  assert.deepStrictEqual(lines.slice(1), [`${hand} test fix`], 'one line naming the hand commit');
});

const ledgerFile = (f) => path.join(f.root, 'ledger.md');
const ledgerText = (f) => fs.readFileSync(ledgerFile(f), 'utf8');
const runFiles = (f) => ['ledger.md', 'trace.jsonl', 'digest.json'].map((n) => (fs.existsSync(path.join(f.root, n)) ? fs.readFileSync(path.join(f.root, n), 'utf8') : null));
const traceText = (f) => (fs.existsSync(path.join(f.root, 'trace.jsonl')) ? fs.readFileSync(path.join(f.root, 'trace.jsonl'), 'utf8') : '');
// Rewrites the record's line, as a ledger from another run or a hand edit would carry it.
const writeRecord = (f, value) => fs.writeFileSync(ledgerFile(f), ledgerText(f).replace(/^\*\*Covered:\*\* .*$/m, `**Covered:** ${value}`));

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
// The environment of a CLI run whose `git --version` prints `version`, whose `git <failSub>` exits 2, and which logs
// every subcommand to `log`, every other call reaching the real git.
const wrapped = (f, { version, failSub, log } = {}) => {
  const bin = path.join(f.repo, '..', path.basename(f.repo) + '-bin');
  fs.mkdirSync(bin, { recursive: true });
  const lines = ['#!/bin/sh'];
  if (log) lines.push(`echo "$1" >> '${log}'`);
  if (version) lines.push(`if [ "$1" = "--version" ]; then echo '${version}'; exit 0; fi`);
  if (failSub) lines.push(`if [ "$1" = "${failSub}" ]; then exit 2; fi`);
  lines.push(`exec '${realGit}' "$@"`);
  fs.writeFileSync(path.join(bin, 'git'), lines.join('\n') + '\n', { mode: 0o755 });
  return { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` };
};

test('covered: a tip equal to the record, and a tip whose only commits past it are clean merges of base', () => {
  const f = fresh();
  f.set();
  const rec = f.rev('feat/demo');
  assert.deepStrictEqual(f.check(), [`covered ${rec}`], 'the tip equals the record');
  onMain(f, 'm.txt', 'm2\n', 'm2');
  merge(f, 'merge main', 'main');
  onMain(f, 'n.txt', 'n\n', 'm3');
  merge(f, 'merge main again', 'main');
  assert.deepStrictEqual(f.check(), [`covered ${rec}`], 'two clean base merges past the record');
});

test('uncovered commits: a hand commit, a conflict-resolving base merge, a clean merge of another branch, an octopus merge', () => {
  const cases = [
    ['a hand commit on top', (f) => [f.handCommit('hand')]],
    ['a base merge carrying a conflict resolution', (f) => {
      onMain(f, 'a.txt', 'main side\n', 'm2');
      const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'merge', '-q', '--no-ff', '-m', 'merge main with conflict', 'main'], { cwd: f.repo, encoding: 'utf8' });
      assert.notStrictEqual(r.status, 0, 'the merge conflicts');
      fs.writeFileSync(path.join(f.repo, 'a.txt'), 'resolved\n');
      git(f.repo, 'add', 'a.txt');
      git(f.repo, 'commit', '-q', '--no-edit');
      return [f.rev('HEAD')];
    }],
    ['a clean merge of a branch that is not base', (f) => {
      sideBranch(f, 'side', 'main', 's.txt');
      return [merge(f, 'merge side', 'side')];
    }],
    ['an octopus merge', (f) => {
      onMain(f, 'm.txt', 'm2\n', 'm2');
      sideBranch(f, 'side', 'main', 's.txt');
      return [merge(f, 'octopus', 'main', 'side')];
    }],
  ];
  for (const [name, arrange] of cases) {
    const f = fresh();
    f.set();
    const shas = arrange(f);
    const lines = f.check();
    assert.strictEqual(lines[0], 'uncovered commits', `${name}: ${lines.join(' | ')}`);
    assert.deepStrictEqual(lines.slice(1).map((l) => l.split(' ')[0]), shas, `${name}: names the commit`);
  }
});

test('a tag named like the base branch makes no merge of its commit a base merge', () => {
  const f = fresh();
  f.set();
  git(f.repo, 'switch', '-q', '-c', 'side', 'main');
  fs.writeFileSync(path.join(f.repo, 'side.txt'), 's\n');
  git(f.repo, 'add', '.');
  git(f.repo, 'commit', '-q', '-m', 'side work');
  git(f.repo, 'tag', 'main');
  git(f.repo, 'switch', '-q', 'feat/demo');
  git(f.repo, 'merge', '-q', '--no-ff', '-m', 'merge side', 'side');
  assert.deepStrictEqual(f.check(), ['uncovered commits', `${f.rev('HEAD')} merge side`]);
});

test('a killed read of the base branch reads uncovered git-failed, never a crash', () => {
  const f = fresh();
  f.set();
  f.handCommit('hand fix');
  assert.deepStrictEqual(f.check({ env: fakeGit({ match: '^rev-parse --verify --quiet --end-of-options refs/heads/main' }).env }), ['uncovered git-failed']);
});

test('each reason a record cannot vouch for the tip reads uncovered with its own reason, exits 0, and writes nothing', () => {
  const cases = [
    ['no-record', () => {}],
    ['unreadable-record', (f) => { f.set(); writeRecord(f, 'abc123'); }],
    ['unreadable-record', (f) => { f.set(); writeRecord(f, f.rev('feat/demo').slice(0, 12)); }],
    ['missing-commit', (f) => { f.set(); writeRecord(f, '0123456789abcdef'.repeat(3).slice(0, 40)); }],
    ['rewritten', (f) => {
      f.set();
      fs.writeFileSync(path.join(f.repo, 'a.txt'), 'amended\n');
      git(f.repo, 'commit', '-q', '--amend', '-am', 'c3 amended');
    }],
    ['rewritten', (f) => {
      // A record reachable only through a second parent is no first-parent ancestor.
      sideBranch(f, 'side', 'feat/demo~1', 's.txt');
      merge(f, 'merge side', 'side');
      f.set('side');
    }],
    ['git-too-old', (f) => {
      f.set();
      onMain(f, 'm.txt', 'm2\n', 'm2');
      merge(f, 'merge main', 'main');
      return wrapped(f, { version: 'git version 2.35.9' });
    }],
    ['git-failed', (f) => { f.set('feat/demo~1'); return wrapped(f, { failSub: 'rev-list' }); }],
    ['git-failed', (f) => { f.set('feat/demo~1'); return wrapped(f, { failSub: 'rev-parse' }); }],
  ];
  for (const [reason, arrange] of cases) {
    const f = fresh();
    const env = arrange(f);
    const before = runFiles(f);
    assert.deepStrictEqual(f.check({ env }), [`uncovered ${reason}`], `${reason}: one line naming the reason`);
    assert.deepStrictEqual(runFiles(f), before, `${reason}: no ledger change, no trace event, no digest seal`);
  }
});

test('a git older than 2.36 still judges a chain that holds no base merge, and covered advance still records', () => {
  const f = fresh();
  f.set();
  const env = wrapped(f, { version: 'git version 2.35.9' });
  const rec = f.rev('feat/demo');
  assert.deepStrictEqual(f.check({ env }), [`covered ${rec}`], 'a tip equal to the record');
  const hand = f.handCommit('hand');
  assert.deepStrictEqual(f.check({ env }), ['uncovered commits', `${hand} hand`], 'a single-parent chain past the record');
  const r = f.sc(['covered', 'advance', '--start', rec, '--branch', 'feat/demo', '--base', 'main', '--root', f.root], env);
  assert.strictEqual(r.stdout.trim(), `covered advance: recorded ${hand}`, 'advance from a start equal to the record');
});

test('covered advance names a missing branch with each unsafe character shown as an escape', () => {
  const f = fresh();
  f.set();
  const r = f.sc(['covered', 'advance', '--start', f.rev('feat/demo'), '--branch', 'feat/no\u009b\u200bne', '--base', 'main', '--root', f.root]);
  assert.strictEqual(r.stdout.trim(), 'covered advance: not recorded branch-missing feat/no\\u{9b}\\u{200b}ne', r.stderr);
});

test('covered check --sha judges a commit other than the branch tip, and an absent commit reads uncovered without a fetch', () => {
  const f = fresh();
  f.set('feat/demo~1');
  assert.deepStrictEqual(f.check({ sha: f.rev('feat/demo~1') }), [`covered ${f.rev('feat/demo~1')}`], 'the recorded commit itself');
  assert.strictEqual(f.check()[0], 'uncovered commits', 'the branch tip past it is not covered');
  const log = path.join(f.repo, '..', path.basename(f.repo) + '-bin', 'calls.log');
  const env = wrapped(f, { log });
  assert.deepStrictEqual(f.check({ sha: 'fedcba9876543210'.repeat(3).slice(0, 40), env }), ['uncovered missing-commit'], 'an absent head');
  assert.ok(!fs.readFileSync(log, 'utf8').split('\n').includes('fetch'), 'no fetch ran');
});

test('a base merge reads covered against a base-ref holding its merged-in parent, and uncovered against one behind it', () => {
  const f = fresh();
  f.set();
  onMain(f, 'm.txt', 'm2\n', 'm2');
  const m = merge(f, 'merge main', 'main');
  assert.strictEqual(f.check({ base: 'main' })[0], `covered ${f.rev('feat/demo~1')}`, 'against main');
  assert.deepStrictEqual(f.check({ base: 'main~1' }), ['uncovered commits', `${m} merge main`], 'against a base-ref behind the merged-in parent');
});

test('covered advance records the branch tip from a covered start, and nothing, exiting 0, otherwise', () => {
  const advance = (f, start) => {
    const r = f.sc(['covered', 'advance', '--start', start, '--branch', 'feat/demo', '--base', 'main', '--root', f.root]);
    assert.strictEqual(r.status, 0, 'covered advance exits 0: ' + r.stderr);
    return r.stdout.trim();
  };
  const f = fresh();
  f.set();
  const start = f.rev('feat/demo');
  const end = f.handCommit('docs');
  assert.strictEqual(advance(f, start), `covered advance: recorded ${end}`, 'a covered start');
  assert.strictEqual(f.sc(['get', 'covered', '--root', f.root]).stdout.trim(), end, 'the record moved to the branch tip');
  assert.strictEqual(traceText(f), '', 'neither the set nor the advance writes a trace record');

  const u = fresh();
  u.set('feat/demo~1');
  const before = runFiles(u);
  assert.match(advance(u, u.rev('feat/demo')), /^covered advance: not recorded \S+ commits$/, 'an uncovered start');
  assert.deepStrictEqual(runFiles(u), before, 'an uncovered start writes nothing');

  const r = fresh();
  r.set();
  const old = r.rev('feat/demo');
  git(r.repo, 'reset', '-q', '--hard', 'feat/demo~1');
  r.handCommit('rewritten');
  const mid = runFiles(r);
  assert.match(advance(r, old), /^covered advance: not recorded \S+$/, 'a start that is no ancestor of the branch tip');
  assert.deepStrictEqual(runFiles(r), mid, 'a start off the branch writes nothing');
});

test('covered set refuses a tip off the branch, and writes no trace record', () => {
  const f = fresh();
  sideBranch(f, 'side', 'main', 's.txt');
  const r = f.sc(['covered', 'set', '--branch', 'feat/demo', '--tip', 'side', '--root', f.root]);
  assert.notStrictEqual(r.status, 0, 'refused');
  assert.match(r.stderr, /no ancestor/, 'names why: ' + r.stderr);
  assert.ok(!/\*\*Covered:\*\*/.test(ledgerText(f)), 'no record written');
  f.set('feat/demo~1');
  f.set('feat/demo~1');
  f.set();
  assert.match(ledgerText(f), new RegExp(`\\*\\*Covered:\\*\\* ${f.rev('feat/demo')}`), 'the last changing write stands');
  assert.strictEqual(traceText(f), '', 'no covered write records a trace line');
});

test('covered set reads --branch as the branch, never as a tag of the same name', () => {
  const f = fresh();
  git(f.repo, 'tag', 'feat/demo', 'feat/demo~1');
  f.set();
  assert.deepStrictEqual(f.check(), [`covered ${f.rev('refs/heads/feat/demo')}`], 'set and check judge the same commit');
});

test('the covered tip and the reviewed tip leave each other alone', () => {
  const f = fresh();
  assert.strictEqual(f.sc(['reviewed', 'set', '--branch', 'feat/demo', '--tip', 'feat/demo~1', '--root', f.root]).status, 0, 'reviewed set');
  const reviewedLine = () => ledgerText(f).match(/^\*\*Reviewed:\*\* .*$/m)[0];
  const reviewedVerdict = () => f.sc(['reviewed', 'check', '--branch', 'feat/demo', '--base', 'main', '--root', f.root]).stdout;
  const line = reviewedLine();
  const verdict = reviewedVerdict();
  f.set();
  f.sc(['covered', 'advance', '--start', f.rev('feat/demo'), '--branch', 'feat/demo', '--base', 'main', '--root', f.root]);
  assert.strictEqual(reviewedLine(), line, 'covered set and advance leave the reviewed record');
  assert.strictEqual(reviewedVerdict(), verdict, 'and the reviewed check verdict');
  const covered = ledgerText(f).match(/^\*\*Covered:\*\* .*$/m)[0];
  assert.strictEqual(f.sc(['reviewed', 'set', '--branch', 'feat/demo', '--root', f.root]).status, 0, 'reviewed set again');
  assert.strictEqual(ledgerText(f).match(/^\*\*Covered:\*\* .*$/m)[0], covered, 'reviewed set leaves the covered record');
  assert.strictEqual(f.sc(['reviewed', 'clear', '--root', f.root]).status, 0, 'reviewed clear');
  assert.strictEqual(ledgerText(f).match(/^\*\*Covered:\*\* .*$/m)[0], covered, 'reviewed clear leaves the covered record');
});

test('adopt of a snapshot carrying a covered tip leaves the ledger with none', () => {
  const f = fresh();
  f.set();
  const body = 'Anchor text\n\n' + f.sc(['publish', '--root', f.root]).stdout;
  assert.match(body, /^\*\*Covered:\*\* [0-9a-f]{40}$/m, 'publish carries the line');
  const other = path.join(f.repo, '..', path.basename(f.repo) + '-bin', 'demo');
  fs.mkdirSync(other, { recursive: true });
  fs.copyFileSync(path.join(f.root, 'dod.md'), path.join(other, 'dod.md'));
  const r = spawnDecided(process.execPath, [scopePath, 'adopt', '--root', other], { cwd: f.repo, input: body, encoding: 'utf8' }, 'scope.js adopt');
  assert.strictEqual(r.status, 0, 'adopt: ' + r.stderr);
  assert.ok(!/\*\*Covered:\*\*/.test(fs.readFileSync(path.join(other, 'ledger.md'), 'utf8')), 'no covered tip adopted');
  assert.strictEqual(f.sc(['get', 'covered', '--root', other]).stdout.trim(), 'absent', 'get covered reads absent');
  assert.deepStrictEqual(f.check(), [`covered ${f.rev('feat/demo')}`], 'the original run still reads covered');
});

test('get covered, state, and --help show the record and the verbs', () => {
  const f = fresh();
  assert.strictEqual(f.sc(['get', 'covered', '--root', f.root]).stdout, 'absent\n', 'absent before a write');
  f.set();
  assert.strictEqual(f.sc(['get', 'covered', '--root', f.root]).stdout, `${f.rev('feat/demo')}\n`, 'the recorded sha');
  assert.match(f.sc(['state', '--root', f.root]).stdout, new RegExp(`^covered: ${f.rev('feat/demo')}$`, 'm'), 'state carries covered');
  assert.strictEqual(JSON.parse(f.sc(['state', '--json', '--root', f.root]).stdout).covered, f.rev('feat/demo'), 'state --json carries covered');
  const help = f.sc(['covered', '--help']).stdout;
  assert.deepStrictEqual(help.split('\n').filter((l) => /^ {2}covered /.test(l)).map((l) => l.trim().split(/\s+/).slice(0, 2).join(' ')), ['covered set', 'covered advance', 'covered check'], 'covered --help: ' + help);
  assert.match(f.sc(['--help']).stdout, /get stage\|step\|branch\|anchor\|docs\|pr\|reviewed\|covered\|/, 'get lists covered');
});

test('`covered check` names a commit whose subject holds escapes with no control or invisible character', () => {
  const f = fresh();
  f.set();
  const hand = f.handCommit('test \u001b[31m\u009b\u200bfix');
  assert.deepStrictEqual(f.check().slice(1), [`${hand} test fix`]);
});

test('a base with a configured remote\'s prefix makes no merge of a local namesake a base merge', () => {
  const f = fresh();
  git(f.repo, 'remote', 'add', 'upstream', path.join(f.repo, 'nowhere'));
  f.set();
  sideBranch(f, 'upstream/main', 'main', 'side.txt');
  const head = merge(f, 'merge side', 'refs/heads/upstream/main');
  const uncoveredMerge = ['uncovered commits', `${head} merge side`];
  assert.deepStrictEqual(f.check({ base: 'upstream/main' }), ['uncovered git-failed'], 'an unresolved tracking ref is never the namesake');
  git(f.repo, 'update-ref', 'refs/remotes/upstream/main', 'main');
  assert.deepStrictEqual(f.check({ base: 'upstream/main' }), uncoveredMerge);
  const { env } = fakeGit({ match: '^remote$' });
  assert.deepStrictEqual(f.check({ base: 'upstream/main', env }), ['uncovered git-failed']);
  assert.deepStrictEqual(f.check({ base: 'main', env }), uncoveredMerge, 'a bare name reads no remote');
});
