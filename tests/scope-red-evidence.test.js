'use strict';

// Fixture repositories commit regardless of the maintainer's global git config.
const { test, after } = require('node:test');
const { copyFixture, templateOnce } = require('./fixture-git');

// Suite for plugin/scripts/scope.js's `red-evidence` verb: the scope review's red-evidence reading (`references/review-scope-mode.md`'s
// `### 4.2 Red evidence`). It reads the ledger's suite and failed records, the run trace, and a check-status file, and writes nothing.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { scopePath, run } = require('./scope-setup');
const { appendTrace } = require(scopePath);
const { runRecord } = require('./trace-record');

after(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});

const g = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const made = [];

// The verb in-process: its stdout lines, or the refusal it threw.
const verb = (argv, cwd) => {
  const logged = [];
  const orig = console.log;
  console.log = (s) => logged.push(String(s));
  process.exitCode = undefined;
  try {
    run(['red-evidence', ...argv], cwd, '');
    return { ok: true, code: process.exitCode || 0, out: logged.join('\n') };
  } catch (e) {
    if (e.isRefusal) return { ok: false, err: e.message };
    throw e;
  } finally {
    console.log = orig;
    process.exitCode = undefined;
  }
};

const VERIF = (extra = '') => `# V\n\n\`\`\`\nnode all.js\n\`\`\`\n${extra}`;
const commit = (repo, file, text, msg) => {
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  fs.writeFileSync(path.join(repo, file), text);
  g(['add', '-A'], repo);
  g(['commit', '-q', '-m', msg], repo);
  return g(['rev-parse', 'HEAD'], repo);
};

// A repository whose `feat` branch holds R (a range commit), then M and T on top of it, and a side commit S off R's ancestry.
// One template per distinct argument set, built once per process with its own commit SHAs in `shas.json`, and copied per
// call.
const templates = new Map();
function make(extra = '') {
  const key = JSON.stringify([extra]);
  if (!templates.has(key)) {
    templates.set(key, templateOnce((repo) => {
      g(['init', '-q', '-b', 'main'], repo);
      fs.writeFileSync(path.join(repo, '.gitignore'), '.superdev/\n');
      commit(repo, 'docs/agents/verification.md', VERIF(extra), 'base');
      commit(repo, 'tests/a.test.js', 'a\n', 'tests');
      const B = g(['rev-parse', 'HEAD'], repo);
      g(['checkout', '-q', '-b', 'feat'], repo);
      const R = commit(repo, 'src/x.js', 'x\n', 'range');
      const M = commit(repo, 'src/x.js', 'fixed\n', 'fix');
      const T = commit(repo, 'src/y.js', 'y\n', 'more');
      g(['checkout', '-q', '-b', 'side', B], repo);
      const S = commit(repo, 'src/z.js', 'z\n', 'side');
      g(['checkout', '-q', 'feat'], repo);
      fs.writeFileSync(path.join(repo, '.git', 'shas.json'), JSON.stringify({ B, R, M, T, S }));
    }, 'scope-red-template-'));
  }
  const repo = copyFixture(templates.get(key)(), 'scope-red-');
  made.push(repo);
  const { B, R, M, T, S } = JSON.parse(fs.readFileSync(path.join(repo, '.git', 'shas.json'), 'utf8'));
  let n = 0;
  // A run root: `header` lines (`Suite`, `Failed`) and trace run lines.
  const root = (header, lines = []) => {
    const rt = path.join(repo, '.superdev', 'scopes', `f-${++n}`);
    fs.mkdirSync(rt, { recursive: true });
    fs.writeFileSync(path.join(rt, 'ledger.md'), `# Ledger — f-${n}\n\n**Stage:** reviewed\n**Branch:** feat\n${header.map((h) => `${h}\n`).join('')}**Anchor:** #1 — f\n\n` +
      '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n', 'utf8');
    for (const l of lines) appendTrace(rt, runRecord(l));
    return rt;
  };
  const args = (rt, extra = []) => ['--root', rt, '--branch', 'feat', ...extra];
  return { repo, B, R, M, T, S, root, args };
}

const f = make();

test('A trace record of the removed run\'s kind reads without error and changes no finding.', () => {
  const OLD_KIND = ['fail', 'to', 'pass'].join('-');
  const rt = f.root([`**Suite:** red @ ${f.T}`, `**Failed:** tests/a.test.js @ ${f.T}`]);
  appendTrace(rt, { slice: '01', kind: OLD_KIND, range: `${f.R}..${f.T}`, outcome: 'settled-from-trace', command: 'node a.js' });
  assert.deepStrictEqual(verb(f.args(rt), f.repo), { ok: true, code: 0, out: `red ${f.T} files=tests/a.test.js` });
  const quiet = f.root([`**Suite:** green @ ${f.T}`]);
  appendTrace(quiet, { slice: '01', kind: OLD_KIND, range: `${f.R}..${f.T}`, outcome: 'pass', command: 'node a.js' });
  assert.strictEqual(verb(f.args(quiet), f.repo).out, 'none', 'an old outcome record backs no finding');
});

test('A red record at the tip prints the commit and the failed files its paired `Failed` record names.', () => {
  {
    const rt = f.root([`**Suite:** red @ ${f.T}`, `**Failed:** tests/a.test.js @ ${f.T}`]);
    const r = verb(f.args(rt), f.repo);
    assert.deepStrictEqual(r, { ok: true, code: 0, out: `red ${f.T} files=tests/a.test.js` }, 'a red record at the tip is a finding');
  }
  // A red record at an ancestor of the tip is a finding too; a `Failed` record of another SHA pairs with nothing.
  {
    const rt = f.root([`**Suite:** red @ ${f.R}`, `**Failed:** tests/a.test.js @ ${f.T}`]);
    assert.strictEqual(verb(f.args(rt), f.repo).out, `red ${f.R} files=`, 'red at an ancestor; the mismatched Failed record names no file');
  }
  // A red record off the tip's ancestry, and every other record, find nothing; no record and no CI input reads nothing.
  {
    assert.strictEqual(verb(f.args(f.root([`**Suite:** red @ ${f.S}`])), f.repo).out, 'none', 'red off the ancestry');
    // A git error other than "not an ancestor" is no "not an ancestor": the record's commit does not exist, so the verb refuses.
    assert.match(verb(f.args(f.root([`**Suite:** red @ ${'0'.repeat(40)}`])), f.repo).err, /ancestor/, 'a record commit git cannot read refuses');
    for (const res of ['green', 'none', 'denied']) {
      assert.strictEqual(verb(f.args(f.root([`**Suite:** ${res} @ ${f.T}`])), f.repo).out, 'none', `${res} record`);
    }
    assert.strictEqual(verb(f.args(f.root([])), f.repo).out, 'nothing-to-read', 'no record, no CI input');
  }
  // Refusals: a missing flag, a branch that resolves to nothing, an unreadable record, and half a CI input.
  {
    const rt = f.root([`**Suite:** red @ ${f.T}`]);
    assert.match(verb(['--root', rt], f.repo).err, /needs --branch/, 'a missing --branch');
    assert.match(verb(['--root', rt, '--branch', 'feat', '--base', 'main'], f.repo).err, /--base/, '--base is no option of the verb');
    assert.match(verb(['--root', rt, '--branch', 'nope'], f.repo).err, /does not resolve/, 'an unknown branch');
    assert.match(verb(f.args(f.root(['**Suite:** garbage'])), f.repo).err, /unreadable suite record/, 'an unreadable record');
    assert.match(verb(f.args(rt, ['--ci-head', f.T]), f.repo).err, /--ci-head and --ci-file/, '--ci-head without --ci-file');
    assert.match(verb(f.args(rt, ['--ci-file', 'x']), f.repo).err, /--ci-head and --ci-file/, '--ci-file without --ci-head');
    // An unresolved branch refuses up front, CI input only included.
    const tsv = path.join(f.repo, '.superdev', 'unresolved.tsv');
    fs.mkdirSync(path.dirname(tsv), { recursive: true });
    fs.writeFileSync(tsv, 'lint\tfailure\n');
    assert.match(verb(['--root', f.root([]), '--branch', 'nope', '--ci-head', f.T, '--ci-file', tsv], f.repo).err, /does not resolve/, 'an unknown branch with CI input only');
  }
  // Coverage: runs on a clean tree at a later commit on the tip's ancestry close the record. Each run is given as
  // `runRecord`'s values: run, outcome, sha, state, files, ms, command, dir.
  const PATH_RUN = (sha, file, res = 'pass', tree = 'clean', dir = '.') => ['path', res, sha, tree, file, '1', 'node t.js', dir];
  // A run of kind `focused`, which no release writes: it parses and closes nothing (ADR 0313).
  const FOCUSED = (sha, paths, res = 'pass', tree = 'clean') => ['focused', res, sha, tree, paths];
  const FULL = (sha, res = 'pass', tree = 'clean') => ['full', res, sha, tree, '-', '1', 'node all.js', '.'];
  const UNKNOWN_FAIL = ['path', 'fail', 'unknown', 'unknown', 'tests/other.test.js', '1', 'node t.js', '.'];
  const red = (lines, fail = true) => f.root([`**Suite:** red @ ${f.R}`, ...(fail ? [`**Failed:** tests/a.test.js @ ${f.R}`] : [])], lines);
  // The verb's full output. A plainly covered record raises no finding, so `none` follows its line; a red line takes no `none`.
  const out = (rt, cwd = f.repo) => verb(f.args(rt), cwd).out;
  const REDLINE = `red ${f.R} files=tests/a.test.js`;
  {
    assert.strictEqual(out(red([PATH_RUN(f.M, 'tests/a.test.js')])), `covered ${f.R} by ${f.M}\nnone`, 'covered by a file run at a later commit');
    assert.strictEqual(out(red([FOCUSED(f.T, ['tests/a.test.js', 'src/x.js'])])), REDLINE, 'a focused run an earlier release wrote covers nothing');
    assert.strictEqual(out(red([FULL(f.T)])), REDLINE, 'a full run does not close a record that names a failed file');
    assert.strictEqual(out(red([PATH_RUN(f.T, 'tests/a.test.js', 'pass', 'clean', '.')], true)), `covered ${f.R} by ${f.T}\nnone`, 'a file run at the tip covers');
    assert.strictEqual(out(red([PATH_RUN(f.M, 'tests/a.test.js'), UNKNOWN_FAIL])), REDLINE, 'a failed run whose commit reads unknown after the pass stands against it (triage #265)');
    assert.strictEqual(out(red([UNKNOWN_FAIL, PATH_RUN(f.M, 'tests/a.test.js')])), `covered ${f.R} by ${f.M}\nnone`, 'an unreadable failed run before the pass stands against nothing');
    assert.strictEqual(out(red([PATH_RUN(f.M, 'tests/a.test.js'), FULL(f.M, 'fail')])), REDLINE, 'a failed full run at the commit is never hidden');
    // Each failed file needs its own passing file run at one commit, or a run naming both.
    const two = (lines) => f.root([`**Suite:** red @ ${f.R}`, `**Failed:** tests/a.test.js tests/b.test.js @ ${f.R}`], lines);
    assert.strictEqual(out(two([PATH_RUN(f.M, 'tests/a.test.js')])), `red ${f.R} files=tests/a.test.js tests/b.test.js`, 'one of two failed files run does not cover');
    assert.strictEqual(out(two([PATH_RUN(f.M, 'tests/a.test.js'), PATH_RUN(f.M, 'tests/b.test.js')])), `covered ${f.R} by ${f.M}\nnone`, 'a file run of each covers');
    assert.strictEqual(out(two([PATH_RUN(f.M, 'tests/a.test.js'), PATH_RUN(f.T, 'tests/b.test.js')])), `red ${f.R} files=tests/a.test.js tests/b.test.js`, 'passes at two commits cover at neither');
    // A pass `scope.js test` reported by reuse is a pass line like any other (ADR 0315).
    const REUSED = (sha, file) => ['path', 'pass', sha, 'clean', file, '0', 'node t.js', '.', 'abc123', 'reused=2026-12-07T10:00:00Z'];
    assert.strictEqual(out(red([REUSED(f.M, 'tests/a.test.js')])), `covered ${f.R} by ${f.M}\nnone`, 'a reused file pass covers');
    assert.strictEqual(out(red([PATH_RUN(f.R, 'tests/a.test.js')])), REDLINE, 'a run at the record\'s own commit does not cover it');
    assert.strictEqual(out(red([PATH_RUN(f.S, 'tests/a.test.js')])), REDLINE, 'a run at a commit off the ancestry does not cover it');
    assert.strictEqual(out(red([PATH_RUN(f.M, 'tests/a.test.js', 'pass', 'dirty')])), REDLINE, 'a dirty tree does not cover');
    assert.strictEqual(out(red([PATH_RUN(f.M, 'tests/a.test.js', 'unknown')])), REDLINE, 'an unknown result never covers');
    assert.strictEqual(out(red([PATH_RUN(f.M, 'tests/a.test.js', 'pass', 'unknown')])), REDLINE, 'an unknown tree never covers');
    assert.strictEqual(out(red([PATH_RUN(f.M, 'tests/a.test.js'), PATH_RUN(f.M, 'tests/a.test.js', 'fail')])), REDLINE, 'a failed run at the commit is never hidden');
    assert.strictEqual(out(red([PATH_RUN(f.M, 'tests/a.test.js', 'pass', 'clean', 'sub')])), REDLINE, 'a run from outside the tree root does not cover');
  }
  // A record with no failed file: a passing full run on a clean tree at a later commit covers it, and a file run or a focused run does not.
  {
    const bare = (lines) => red(lines, false);
    assert.strictEqual(out(bare([FULL(f.M)])), `covered ${f.R} by ${f.M}\nnone`, 'a full run at a later commit covers');
    assert.strictEqual(out(bare([FULL(f.T)])), `covered ${f.R} by ${f.T}\nnone`, 'a full run at the tip covers');
    assert.strictEqual(out(bare([FULL(f.R)])), `red ${f.R} files=`, 'a full run at the record\'s own commit does not cover it');
    assert.strictEqual(out(bare([FULL(f.M, 'pass', 'dirty')])), `red ${f.R} files=`, 'a dirty full run does not cover');
    assert.strictEqual(out(bare([FULL(f.M, 'unknown')])), `red ${f.R} files=`, 'an unknown full run never covers');
    assert.strictEqual(out(bare([FULL(f.M), FULL(f.M, 'fail')])), `red ${f.R} files=`, 'a failed full run at the commit is never hidden');
    assert.strictEqual(out(bare([FULL(f.M), UNKNOWN_FAIL])), `red ${f.R} files=`, 'a failed run whose commit reads unknown after the pass stands against it');
    assert.strictEqual(out(bare([PATH_RUN(f.M, 'tests/a.test.js')])), `red ${f.R} files=`, 'a file run closes no record that names no file');
    assert.strictEqual(out(bare([FOCUSED(f.M, ['src/x.js'])])), `red ${f.R} files=`, 'a focused run an earlier release wrote covers nothing');
    assert.strictEqual(out(bare([FULL(f.M, 'pass', 'clean'), ['whole', 'fail', f.M, 'clean']])), `covered ${f.R} by ${f.M}\nnone`, 'a whole line an earlier release wrote stands against nothing');
  }
  // A record at the tip itself has no later commit: no run closes it, so the line stays red.
  assert.strictEqual(out(f.root([`**Suite:** red @ ${f.T}`], [FULL(f.T)])), `red ${f.T} files=`, 'a full run at the red commit closes nothing');
  // The named CI checks: judged through `ci.js`, a finding only on a red state at the tip or an ancestor of it (INV-0191).
  {
    const c = make('\n## CI\n\n- `lint`\n- `test`\n');
    const status = (text) => {
      const file = path.join(c.repo, '.superdev', `status-${made.length}-${Math.abs(text.length)}-${text.charCodeAt(0)}.tsv`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text);
      return file;
    };
    const rt = c.root([]);
    const ci = (head, text, root = rt) => verb(c.args(root, ['--ci-head', head, '--ci-file', status(text)]), c.repo).out;
    const FAILED = 'lint\tfailure\thttp://l/1\ntest\tsuccess\n';
    assert.strictEqual(ci(c.T, FAILED), `ci: red ${c.T}\nci-failed lint http://l/1 ${c.T}`, 'a failed check at the tip is a finding');
    assert.strictEqual(ci(c.R, FAILED), `ci: red ${c.R}\nci-failed lint http://l/1 ${c.R}`, 'a failed check at an ancestor is a finding');
    assert.strictEqual(ci(c.T, 'lint\tfailure\ta\ntest\terror\tb\n'), `ci: red ${c.T}\nci-failed lint a ${c.T}\nci-failed test b ${c.T}`, 'one finding per failed check');
    assert.strictEqual(ci(c.S, FAILED), `ci: red ${c.S} (head is no ancestor of the tip)\nnone`, 'a head that is no ancestor of the tip raises no finding');
    assert.strictEqual(ci(c.T, 'lint\tqueued\ntest\tsuccess\n'), `ci: unknown ${c.T}\nci-unknown lint queued ${c.T}\nnone`, 'a pending check raises no finding');
    assert.strictEqual(ci(c.T, 'lint\tsuccess\ntest\tsuccess\n'), `ci: green ${c.T}\nnone`, 'a green verdict raises no finding');
    assert.strictEqual(ci(c.T, 'nothing\n'), `ci: unknown ${c.T} (no check report read)\nci-unknown lint missing ${c.T}\nci-unknown test missing ${c.T}\nnone`, 'an input holding no report is undecided');
    g(['checkout', '-q', '-b', 'noci', c.B], c.repo);
    const noCi = commit(c.repo, 'docs/agents/verification.md', VERIF(), 'no ci');
    g(['checkout', '-q', 'feat'], c.repo);
    assert.strictEqual(ci(noCi, FAILED), `ci: unknown ${noCi} (no named checks at that commit)\nnone`, 'a head with no named checks is undecided');
    const m = make('\n## CI\n\nnone\n\n- `lint`\n');
    assert.strictEqual(verb(m.args(m.root([]), ['--ci-head', m.T, '--ci-file', status(FAILED)]), m.repo).out, 'ci-malformed', 'a malformed section is an unread source, never none');
    // A red local record and a failed check are reported together; a CI input alone is no "nothing to read".
    const both = c.root([`**Suite:** red @ ${c.T}`]);
    assert.strictEqual(ci(c.T, FAILED, both), `red ${c.T} files=\nci: red ${c.T}\nci-failed lint http://l/1 ${c.T}`, 'both sources');
    // No recorded run closes a failed check: the review log does.
    const FULL_AT_M = [['full', 'pass', c.M, 'clean', '-', '1', 'node all.js', '.']];
    assert.strictEqual(ci(c.R, FAILED, c.root([], FULL_AT_M)), `ci: red ${c.R}\nci-failed lint http://l/1 ${c.R}`, 'a later passing full run closes no failed check');
    assert.match(verb(c.args(rt, ['--ci-head', c.T, '--ci-file', path.join(c.repo, 'absent.tsv')]), c.repo).err, /absent\.tsv/, 'an unreadable check-status file refuses');
  }
  // The verb writes no ledger, trace, digest, or git change.
  {
    const rt = f.root([`**Suite:** red @ ${f.R}`, `**Failed:** tests/a.test.js @ ${f.R}`], [['path', 'pass', f.M, 'clean', 'tests/a.test.js', '1', 'node t.js', '.']]);
    const snap = () => [...fs.readdirSync(rt).sort().map((n) => `${n}=${fs.readFileSync(path.join(rt, n), 'utf8')}`),
      g(['status', '--porcelain', '--ignored'], f.repo), g(['rev-parse', 'HEAD', 'feat'], f.repo), g(['for-each-ref'], f.repo)].join('\n--\n');
    const before = snap();
    assert.strictEqual(verb(f.args(rt), f.repo).ok, true);
    assert.strictEqual(snap(), before, 'the ledger, the trace, the run root, and git are unchanged');
  }
});

test('The red and ci-failed lines print no control character, from the Failed record and from the host\'s check report; a file name holding none prints as written.', () => {
  const EVIL = '\u001b[31m\u009b\u200b';
  const h = make('\n## CI\n\n- `lint`\n');
  const red = h.root([`**Suite:** red @ ${h.T}`, `**Failed:** tests/a${EVIL}.test.js tests/b.test.js @ ${h.T}`]);
  const shown = '\\u{1b}[31m\\u{9b}\\u{200b}';
  assert.strictEqual(verb(h.args(red), h.repo).out, `red ${h.T} files=tests/a${shown}.test.js tests/b.test.js`);
  const named = h.root([`**Suite:** red @ ${h.T}`, `**Failed:** tests/\u2764\ufe0f.test.js @ ${h.T}`]);
  assert.strictEqual(verb(h.args(named), h.repo).out, `red ${h.T} files=tests/\u2764\ufe0f.test.js`);
  const tsv = path.join(h.repo, '.superdev', 'evil.tsv');
  fs.writeFileSync(tsv, `lint\tfailure\thttps://ci/${EVIL}1\n`);
  const out = verb(h.args(h.root([]), ['--ci-head', h.T, '--ci-file', tsv]), h.repo).out;
  assert.strictEqual(out, `ci: red ${h.T}\nci-failed lint https://ci/${shown}1 ${h.T}`);
});

test('The ci line shows an invisible character of an unresolvable head as an escape.', () => {
  const tsv = path.join(f.repo, 'status.tsv');
  fs.writeFileSync(tsv, 'lint\tsuccess\n');
  const out = verb(f.args(f.root([]), ['--ci-head', 'no\u200bsuch', '--ci-file', tsv]), f.repo).out;
  assert.ok(out.startsWith('ci: unknown no\\u{200b}such (no\\u{200b}such resolves to no commit)'), out);
});

// A `status` file with one line per given `[check, state]`, and the verb's output for it at the tip of a repository naming `lint`.
const ciRepo = make('\n## CI\n\n- `lint`\n- `test`\n');
const ciOut = (root, reports, head = ciRepo.T) => {
  const file = path.join(root, 'status.tsv');
  fs.writeFileSync(file, reports.map(([name, state]) => `${name}\t${state}\thttp://${name}\n`).join(''));
  return verb(ciRepo.args(root, ['--ci-head', head, '--ci-file', file]), ciRepo.repo).out;
};
const findings = (root, argv, input = '') => execFileSync(process.execPath, [scopePath, 'findings', ...argv, '--root', root], { cwd: ciRepo.repo, input, encoding: 'utf8' }).trim();

test('Each check state is red, unknown, or green to the review: four states are red, and every other but success is unknown.', () => {
  const root = ciRepo.root([]);
  const at = (state) => ciOut(root, [['lint', state], ['test', 'success']]);
  for (const state of ['failure', 'error', 'timed_out', 'startup_failure']) {
    assert.strictEqual(at(state), `ci: red ${ciRepo.T}\nci-failed lint http://lint ${ciRepo.T}`, state);
  }
  for (const state of ['cancelled', 'action_required', 'skipped', 'neutral', 'stale', 'warning', 'pending', 'in_progress', 'queued']) {
    assert.strictEqual(at(state), `ci: unknown ${ciRepo.T}\nci-unknown lint ${state} ${ciRepo.T}\nnone`, state);
  }
  assert.strictEqual(at('success'), `ci: green ${ciRepo.T}\nnone`);
  assert.strictEqual(ciOut(root, [['lint', 'cancelled'], ['lint', 'failure'], ['test', 'pending']]),
    `ci: red ${ciRepo.T}\nci-failed lint http://lint ${ciRepo.T}\nci-unknown test pending ${ciRepo.T}`, 'a red report beside a cancelled one of the same check is red');
});

test('A red check whose finding at that commit is fixed or accepted prints as covered, and any other finding leaves it red.', () => {
  const root = ciRepo.root([]);
  const red = [['lint', 'failure'], ['test', 'success']];
  const raised = `ci: red ${ciRepo.R}\nci-failed lint http://lint ${ciRepo.R}`;
  const covered = (id) => `ci: red ${ciRepo.R}\nci-covered lint by ${id} ${ciRepo.R}\nnone`;
  const other = findings(root, ['add', 'blocking', '--check', 'lint', '--sha', ciRepo.T], 'lint fails at the tip\n');
  findings(root, ['set', other, 'accepted']);
  const check = findings(root, ['add', 'blocking', '--check', 'test', '--sha', ciRepo.R], 'test fails\n');
  findings(root, ['set', check, 'accepted']);
  assert.strictEqual(ciOut(root, red, ciRepo.R), raised, 'a finding of another commit or another check covers nothing');
  const id = findings(root, ['add', 'blocking', '--check', 'lint', '--sha', ciRepo.R], 'lint fails\n');
  assert.strictEqual(ciOut(root, red, ciRepo.R), raised, 'an open finding covers nothing');
  findings(root, ['set', id, 'fixed', '--commit', ciRepo.M]);
  assert.strictEqual(ciOut(root, red, ciRepo.R), covered(id), 'fixed');
  findings(root, ['set', id, 'open']);
  findings(root, ['set', id, 'accepted']);
  assert.strictEqual(ciOut(root, red, ciRepo.R), covered(id), 'accepted');
  fs.appendFileSync(path.join(root, 'findings.json'), ' ');
  assert.strictEqual(ciOut(root, red, ciRepo.R), raised, 'a damaged log hides no red check');
});

test('A red local record that names no file closes on the file runs of the test the operator named in the log.', () => {
  const pass = ['path', 'pass', ciRepo.M, 'clean', 'tests/a.test.js', '1', 'node t.js', '.'];
  const root = ciRepo.root([`**Suite:** red @ ${ciRepo.R}`], [pass]);
  const out = () => verb(ciRepo.args(root), ciRepo.repo).out;
  assert.strictEqual(out(), `red ${ciRepo.R} files=`);
  const id = findings(root, ['add', 'blocking', '--check', 'local suite', '--sha', ciRepo.R], 'the local suite fails\n');
  assert.strictEqual(out(), `red ${ciRepo.R} files=`, 'a finding that names no file changes nothing');
  findings(root, ['set', id, 'open', '--file', 'tests/b.test.js']);
  assert.strictEqual(out(), `red ${ciRepo.R} files=tests/b.test.js`, 'the named test has not passed');
  const named = ciRepo.root([`**Suite:** red @ ${ciRepo.R}`], [pass]);
  findings(named, ['add', 'blocking', '--check', 'local suite', '--sha', ciRepo.R, '--file', 'tests/a.test.js'], 'the local suite fails\n');
  assert.strictEqual(verb(ciRepo.args(named), ciRepo.repo).out, `covered ${ciRepo.R} by ${ciRepo.M}\nnone`);
});
