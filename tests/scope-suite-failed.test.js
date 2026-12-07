'use strict';

// Fixture repositories commit regardless of the maintainer's global git config.
const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `suite failed` verb (ADR 0237, ADR 0313): the ledger's record of the test files a red full run
// failed in, read back by `get failed`, and the recorded rerun that reads it (`tests/scope-suite-rerun.test.js`). A named file
// carries a red record to no later tip past a code commit.

const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { scopePath, run } = require('./scope-setup');
const { appendTrace } = require(scopePath);

after(() => {
  made.forEach((d) => fs.rmSync(d, { recursive: true, force: true }));
});

const g = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const callIn = (argv, cwd) => {
  const orig = console.log;
  const logged = [];
  console.log = (s) => logged.push(String(s));
  try {
    run(argv, cwd, '');
    return { ok: true, out: logged.join('\n') };
  } catch (e) {
    if (e.isRefusal) return { ok: false, err: e.message };
    throw e;
  } finally {
    console.log = orig;
  }
};

const DECLARED = '\n## Complete selector\n\nThe selector command selects every test a changed path can affect.\n\n```\nnode focus.js {paths}\n```\n';
const made = [];

// A repository whose `feat` branch holds R, the commit a full run failed at, and T, a fix commit on top of it.
function make(extra = DECLARED) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-failed-')));
  made.push(repo);
  g(['init', '-q', '-b', 'main'], repo);
  fs.writeFileSync(path.join(repo, '.gitignore'), '.superdev/\n');
  fs.mkdirSync(path.join(repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'docs', 'agents', 'verification.md'), `# V\n\n\`\`\`\nnode all.js\n\`\`\`\n${extra}`);
  fs.mkdirSync(path.join(repo, 'tests'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'src'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'tests', 'a.test.js'), 'a\n');
  fs.writeFileSync(path.join(repo, 'tests', 'b.test.js'), 'b\n');
  g(['add', '.'], repo);
  g(['commit', '-q', '-m', 'base'], repo);
  g(['checkout', '-q', '-b', 'feat'], repo);
  fs.writeFileSync(path.join(repo, 'src', 'x.js'), 'x\n');
  g(['add', '.'], repo);
  g(['commit', '-q', '-m', 'range'], repo);
  const R = g(['rev-parse', 'HEAD'], repo);
  fs.writeFileSync(path.join(repo, 'src', 'x.js'), 'fixed\n');
  g(['commit', '-q', '-am', 'fix'], repo);
  const T = g(['rev-parse', 'HEAD'], repo);
  let n = 0;
  const root = (lines) => {
    const rt = path.join(repo, '.superdev', 'scopes', `f-${++n}`);
    fs.mkdirSync(rt, { recursive: true });
    fs.writeFileSync(path.join(rt, 'ledger.md'), `# Ledger — f-${n}\n\n**Stage:** reviewed\n**Branch:** feat\n**Suite:** red @ ${R}\n**Anchor:** #1 — f\n\n` +
      '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n', 'utf8');
    for (const l of lines) appendTrace(rt, { kind: 'run', fields: l });
    return rt;
  };
  return { repo, R, T, root };
}

const FAILED = (sha) => ['full', 'fail', sha, 'clean'];
const ALONE = (sha, file, res = 'pass', tree = 'clean', dir = '.') => ['path', res, sha, tree, file, '1', 'node t.js', dir];
const ledgerOf = (rt) => fs.readFileSync(path.join(rt, 'ledger.md'), 'utf8');

const f = make();
const failedAt = (rt, files, cwdSha) => {
  g(['checkout', '-q', cwdSha], f.repo);
  try { return callIn(['suite', 'failed', ...files, '--root', rt], f.repo); } finally { g(['checkout', '-q', 'feat'], f.repo); }
};
const reusable = (rt) => callIn(['suite', 'reusable', '--branch', 'feat', '--root', rt], f.repo);
const good = [FAILED(f.R), ALONE(f.T, 'tests/a.test.js'), ALONE(f.T, 'tests/b.test.js')];

let rt, r, traced;
test('The verb records the files and HEAD, and `get failed` reads them back; the files carry no record past a code commit.', () => {
  rt = f.root(good);
  r = reusable(rt);
  assert.ok(!r.ok, 'a red record with no failed-files record stays red: ' + (r.err || ''));
  r = callIn(['get', 'failed', '--root', rt], f.repo);
  assert.ok(r.ok && r.out === '', 'get failed prints nothing on a ledger with no record: ' + JSON.stringify(r));
  r = failedAt(rt, ['tests/a.test.js', './tests/b.test.js'], f.R);
  assert.ok(r.ok, 'suite failed records: ' + (r.err || ''));
  assert.ok(ledgerOf(rt).includes(`**Failed:** tests/a.test.js tests/b.test.js @ ${f.R}\n`), 'the ledger carries the record: ' + ledgerOf(rt));
  traced = fs.readFileSync(path.join(rt, 'trace.log'), 'utf8');
  assert.ok(/ ledger suite failed tests\/a\.test\.js tests\/b\.test\.js$/m.test(traced) && !traced.includes('./tests/b.test.js'),
    'the trace names the root-relative paths the ledger records: ' + traced);
  r = callIn(['get', 'failed', '--root', rt], f.repo);
  assert.ok(r.ok && r.out === `tests/a.test.js tests/b.test.js @ ${f.R}`, 'get failed prints the record back: ' + JSON.stringify(r));
  r = reusable(rt);
  assert.ok(!r.ok && /red, not green \(the failed run predates the tip and src\/x\.js changed since and is not Markdown\)/.test(r.err),
    'the named files carry nothing to a later tip past a code commit: the repaired-failure carry is gone (ADR 0313): ' + (r.err || ''));
});

test('The verb refuses no file, a spaced token, and a file HEAD does not hold, and writes nothing then.', () => {
  rt = f.root(good);
  assert.ok(!callIn(['suite', 'failed', '--root', rt], f.repo).ok, 'no file refuses');
  assert.ok(!callIn(['suite', 'failed', 'tests/missing.test.js', '--root', rt], f.repo).ok, 'a missing file refuses');
  assert.ok(!callIn(['suite', 'failed', 'two words', '--root', rt], f.repo).ok, 'a spaced token refuses');
  assert.ok(!ledgerOf(rt).includes('**Failed:**'), 'a refused verb writes no record');
});

// Commit O holds only `foo.test.js` and `ab.test.js`; commit L holds only `:foo.test.js` and `a[b].test.js`. A global
// pathspec mode in the environment changes no answer.
test('`suite failed` and `suite rerun` read a test file\'s name literally: `:foo.test.js` is that file and never pathspec magic, and `a[b].test.js` is that file and never a glob over `ab.test.js`.', () => {
  const lit = make();
  g(['checkout', '-q', '-b', 'only-plain'], lit.repo);
  fs.writeFileSync(path.join(lit.repo, 'foo.test.js'), 'foo\n');
  fs.writeFileSync(path.join(lit.repo, 'ab.test.js'), 'ab\n');
  g(['add', '.'], lit.repo);
  g(['commit', '-q', '-m', 'plain names'], lit.repo);
  g(['checkout', '-q', '-b', 'only-literal', lit.T], lit.repo);
  fs.writeFileSync(path.join(lit.repo, ':foo.test.js'), 'colon\n');
  fs.writeFileSync(path.join(lit.repo, 'a[b].test.js'), 'bracket\n');
  g(['add', '.'], lit.repo);
  g(['commit', '-q', '-m', 'literal names'], lit.repo);
  const L = g(['rev-parse', 'HEAD'], lit.repo);
  const at = (branch, argv) => {
    g(['checkout', '-q', branch], lit.repo);
    try { return callIn(argv, lit.repo); } finally { g(['checkout', '-q', 'feat'], lit.repo); }
  };
  for (const mode of [null, 'GIT_GLOB_PATHSPECS', 'GIT_ICASE_PATHSPECS']) {
    const label = mode ? ` under ${mode}=1` : '';
    if (mode) process.env[mode] = '1';
    try {
      for (const name of [':foo.test.js', 'a[b].test.js']) {
        let x = lit.root([]);
        let res = at('only-literal', ['suite', 'failed', name, '--root', x]);
        assert.ok(res.ok, `suite failed records ${name} the tip holds${label}: ${res.err || ''}`);
        assert.ok(ledgerOf(x).includes(`**Failed:** ${name} @ ${L}\n`), `the record names ${name}${label}: ${ledgerOf(x)}`);
        res = at('only-plain', ['suite', 'failed', name, '--root', x = lit.root([])]);
        assert.ok(!res.ok && res.err.includes(`${name} is not a file at the tip`), `suite failed refuses ${name} where the tip holds only its plain sibling${label}: ${JSON.stringify(res)}`);
        res = at('only-literal', ['suite', 'rerun', name, '#9', '--root', x = lit.root([])]);
        assert.ok(res.ok, `suite rerun records ${name} the tip holds${label}: ${res.err || ''}`);
        assert.ok(ledgerOf(x).includes(`**Rerun:** ${name} @ ${L} #9\n`), `the rerun record names ${name}${label}: ${ledgerOf(x)}`);
        res = at('only-plain', ['suite', 'rerun', name, '#9', '--root', x = lit.root([])]);
        assert.ok(!res.ok && res.err.includes(`${name} is not a file at the tip`), `suite rerun refuses ${name} where the tip holds only its plain sibling${label}: ${JSON.stringify(res)}`);
      }
    } finally {
      if (mode) delete process.env[mode];
    }
  }
});

test('A record for another commit, or none at the tip\'s ancestor, decides nothing.', () => {
  rt = f.root(good);
  assert.ok(failedAt(rt, ['tests/a.test.js'], f.T).ok);
  assert.ok(!reusable(rt).ok, 'a failed-files record for another commit carries nothing');
});

