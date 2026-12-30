'use strict';

// Suite for plugin/scripts/scope.js's `suite reusable` carry ladder (ADR 0128, ADR 0313, INV-0017): a green record at R carries to a
// tip T across a Markdown-only delta, across Markdown and test files a file run named and passed at T, and across any other delta
// where a passing selector run covers it; a change to the run configuration refuses every carry; a failed run whose commit reads
// `unknown` after the record refuses every reader (triage #265).

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { scopePath, call, gitOut: g, head, commitAll, fixtureRepo } = require('./scope-setup');
const { appendTrace } = require(scopePath);

const VERIF = path.join('docs', 'agents', 'verification.md');
const SELECTOR = '# V\n\n```sh\nnode run.js\n```\n\n## Complete selector\n\n```sh\nnode sel.js {paths}\n```\n\n- `sel.js`\n';

const callIn = (argv, cwd) => call(argv, '', cwd);
// A run line: the kind, result, commit, tree state, then the file list, the directory (`.` the tree root), and the command.
const { runRecord } = require('./trace-record');
const runLine = (kind, result, sha, tree, files) => runRecord([kind, result, sha, tree, files || '-', '1', 'cmd', '.']);
const pathRun = (result, sha, files, tree = 'clean') => runLine('path', result, sha, tree, files);
// The record of a `test path --listed <from>` run at `sha`.
const listedRun = (from, sha, files, tree = 'clean') => runRecord(['path', 'pass', sha, tree, files, '1', 'cmd', '.', '-', `since=${from}`]);

// One fixture repository, with the verification configuration declaring a complete selector. R is the record's commit.
const fixture = () => fixtureRepo('carry-ladder', (dir) => {
  fs.writeFileSync(path.join(dir, '.gitignore'), '.superdev/\n');
  fs.writeFileSync(path.join(dir, 'a.js'), 'x\n');
  fs.mkdirSync(path.join(dir, 'tests'));
  fs.writeFileSync(path.join(dir, 'tests', 'a.test.js'), 't\n');
  fs.writeFileSync(path.join(dir, 'tests', 'helper.js'), 'h\n');
  fs.mkdirSync(path.join(dir, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(dir, VERIF), SELECTOR);
  return { R: commitAll(dir, 'code') };
}, 'scope-carry-');

// A ledger root holding a record, and the trace lines given.
function rooter(repo) {
  let n = 0;
  return (record, lines) => {
    const rt = path.join(repo, '.superdev', 'scopes', `carry-${++n}`);
    fs.mkdirSync(rt, { recursive: true });
    fs.writeFileSync(
      path.join(rt, 'ledger.md'),
      `# Ledger — carry-${n}\n\n**Stage:** documented\n**Branch:** main\n**Suite:** ${record}\n**Anchor:** #1 — carry\n\n` +
        '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n',
      'utf8'
    );
    for (const l of lines) appendTrace(rt, l);
    return rt;
  };
}

// Commits `edit()` on a new branch `name` cut from `from`; returns the commit and checks main out again.
function branchCommit(repo, name, from, edit) {
  g(['checkout', '-q', '-b', name, from], repo);
  edit();
  const tip = commitAll(repo, name);
  g(['checkout', '-q', 'main'], repo);
  return tip;
}
const put = (repo, file, text) => {
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  fs.writeFileSync(path.join(repo, file), text);
};

test('suite reusable: a green record carries across Markdown-only commits, with no run at the tip needed (ADR 0128)', () => {
  const { repo, R } = fixture();
  try {
    const root = rooter(repo);
    const backed = [runLine('full', 'pass', R, 'clean')];
    const reusable = (rt, branch = 'main') => callIn(['suite', 'reusable', '--branch', branch, '--root', rt], repo);
    const T = branchCommit(repo, 'md', R, () => put(repo, 'README.md', 'doc\n'));
    let r = reusable(root(`green @ ${R}`, backed), 'md');
    assert.ok(r.ok && r.out === 'reusable', 'a Markdown-only delta carries with no run at T: ' + (r.err || ''));
    r = reusable(root(`green @ ${R}`, [...backed, pathRun('pass', T, 'tests/a.test.js', 'dirty')]), 'md');
    assert.ok(r.ok, 'a passing run on a dirty tree refuses nothing: ' + (r.err || ''));
    r = reusable(root(`green @ ${R}`, [runLine('path', 'pass', R, 'clean')]), 'md');
    assert.ok(!r.ok && new RegExp(`no full run recorded at ${R}`).test(r.err), 'a file run at R backs nothing: ' + (r.err || ''));
    r = reusable(root(`green @ ${R}`, [runLine('full', 'pass', R, 'dirty')]), 'md');
    assert.ok(!r.ok && /dirty/.test(r.err), 'a dirty full run at R backs nothing: ' + (r.err || ''));
    for (const [lines, re, what] of [
      [[pathRun('fail', T)], /path run at the tip failed/, 'a failed file run at T'],
      [[pathRun('fail', T), pathRun('pass', T)], /path run at the tip failed/, 'a failed file run hidden by a later pass'],
      [[runLine('selector', 'fail', T, 'clean')], /selector run at the tip failed/, 'a failed selector run at T'],
      [[runLine('full', 'fail', T, 'clean')], /full run at the tip failed/, 'a failed full run at T'],
      [[pathRun('unknown', T)], /path run at the tip is unknown/, 'an unknown run at T'],
    ]) {
      r = reusable(root(`green @ ${R}`, [...backed, ...lines]), 'md');
      assert.ok(!r.ok && /predates tip/.test(r.err) && re.test(r.err), `${what} refuses: ${r.err || ''}`);
    }
    // A run kind an earlier release wrote backs nothing, for or against.
    r = reusable(root(`green @ ${R}`, [...backed, runLine('focused', 'fail', T, 'clean'), runLine('whole', 'fail', T, 'clean')]), 'md');
    assert.ok(r.ok, 'focused and whole lines an earlier release wrote count as no evidence: ' + (r.err || ''));
    // R must be an ancestor of T, and resolvable.
    const S = branchCommit(repo, 'side', R, () => put(repo, 'side.md', 's\n'));
    r = reusable(root(`green @ ${S}`, [runLine('full', 'pass', S, 'clean')]), 'md');
    assert.ok(!r.ok && /not an ancestor/.test(r.err), 'a record off the tip line refuses: ' + (r.err || ''));
    const bogus = 'e'.repeat(40);
    r = reusable(root(`green @ ${bogus}`, [runLine('full', 'pass', bogus, 'clean')]), 'md');
    assert.ok(!r.ok && /could not tell whether/.test(r.err) && !/not an ancestor/.test(r.err), 'a git error is named, not read as "not an ancestor": ' + (r.err || ''));
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test('suite reusable: the Markdown carry refuses a Markdown file under a test path, a non-Markdown path, and a configuration change (ADR 0230)', () => {
  const { repo, R } = fixture();
  try {
    const root = rooter(repo);
    const backed = [runLine('full', 'pass', R, 'clean')];
    const via = (name, edit, lines = []) => {
      const tip = branchCommit(repo, name, R, edit);
      return callIn(['suite', 'reusable', '--branch', name, '--root', root(`green @ ${R}`, [...backed, ...lines, pathRun('pass', tip, 'tests/a.test.js')])], repo);
    };
    let r = via('t-md', () => put(repo, 'tests/fixture.md', 'f\n'));
    assert.ok(!r.ok && /tests\/fixture\.md changed since/.test(r.err), 'a Markdown file under a test path no file run named refuses: ' + (r.err || ''));
    r = via('code', () => put(repo, 'b.js', 'y\n'));
    assert.ok(!r.ok && /b\.js changed since/.test(r.err), 'a code path with no selector run refuses: ' + (r.err || ''));
    r = via('cfg', () => put(repo, VERIF, SELECTOR.replace('node run.js', 'node other.js')));
    assert.ok(!r.ok && /verification\.md changed its full command/.test(r.err), 'a full-command change refuses: ' + (r.err || ''));
    r = via('cfg-sel', () => put(repo, VERIF, SELECTOR.replace('{paths}', '{paths} --all')));
    assert.ok(!r.ok && /verification\.md changed its complete-selector command/.test(r.err), 'a selector-command change refuses: ' + (r.err || ''));
    r = via('cfg-prose', () => put(repo, VERIF, `${SELECTOR}\nSome prose.\n`));
    assert.ok(r.ok, 'a prose-only edit of verification.md carries: ' + (r.err || ''));
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test('suite reusable: a delta of Markdown and test files carries on a passing --listed run of the changed test files (ADR 0313, ADR 0358)', () => {
  const { repo, R } = fixture();
  try {
    const root = rooter(repo);
    const named = pathRun('pass', R, 'tests/a.test.js');
    const backed = [runLine('full', 'pass', R, 'clean'), named];
    const T = branchCommit(repo, 'files', R, () => {
      put(repo, 'tests/a.test.js', 't2\n');
      put(repo, 'NOTES.md', 'n\n');
    });
    const reusable = (rt) => callIn(['suite', 'reusable', '--branch', 'files', '--root', rt], repo);
    let r = reusable(root(`green @ ${R}`, backed));
    assert.ok(!r.ok && /no passing clean `--listed` run of tests\/a\.test\.js/.test(r.err), 'no file run at T refuses: ' + (r.err || ''));
    r = reusable(root(`green @ ${R}`, [...backed, listedRun(R, T, 'tests/a.test.js', 'dirty')]));
    assert.ok(!r.ok && /no passing clean `--listed` run/.test(r.err), 'a dirty-tree file run refuses: ' + (r.err || ''));
    r = reusable(root(`green @ ${R}`, [...backed, listedRun(R, R, 'tests/a.test.js')]));
    assert.ok(!r.ok, 'a file run at another commit backs nothing: ' + (r.err || ''));
    r = reusable(root(`green @ ${R}`, [...backed, listedRun(R, T, 'tests/other.test.js')]));
    assert.ok(!r.ok && /no passing clean `--listed` run of tests\/a\.test\.js/.test(r.err), 'a run of another file refuses: ' + (r.err || ''));
    r = reusable(root(`green @ ${R}`, [...backed, pathRun('pass', T, 'tests/a.test.js')]));
    assert.ok(!r.ok && /no passing clean `--listed` run of tests\/a\.test\.js/.test(r.err), 'a run with no --listed mark can have run single cases, so it refuses: ' + (r.err || ''));
    r = reusable(root(`green @ ${R}`, [...backed, listedRun(R, T, 'tests/a.test.js')]));
    assert.ok(r.ok && r.out === 'reusable', 'a passing --listed run of the changed test file carries: ' + (r.err || ''));
    r = reusable(root(`green @ ${R}`, [...backed, pathRun('fail', T, 'tests/a.test.js'), listedRun(R, T, 'tests/a.test.js')]));
    assert.ok(!r.ok && /path run at the tip failed/.test(r.err), 'a failed file run at T is not hidden by a later pass: ' + (r.err || ''));
    // The run line is from the tree root: a line from a subdirectory with a relative name resolves against it.
    r = reusable(root(`green @ ${R}`, [...backed, runRecord(['path', 'pass', T, 'clean', 'a.test.js', '1', 'cmd', 'tests', '-', `since=${R}`])]));
    assert.ok(!r.ok && /no passing clean `--listed` run/.test(r.err), 'a run from a subdirectory is no run from the root: ' + (r.err || ''));
    // A test file an earlier file run names carries by file run, a new test whose first run was a RED run included.
    const fresh = branchCommit(repo, 'fresh', R, () => put(repo, 'tests/fresh.test.js', 'n\n'));
    r = callIn(['suite', 'reusable', '--branch', 'fresh', '--root', root(`green @ ${R}`, [...backed, pathRun('fail', R, 'tests/fresh.test.js'), listedRun(R, fresh, 'tests/fresh.test.js')])], repo);
    assert.ok(r.ok && r.out === 'reusable', 'a new test file an earlier RED run named carries on its passing file run: ' + (r.err || ''));
    // A test file no earlier run line names (a helper, which `test files --since` also lists) takes the selector,
    // never the file carry, whatever the carry run names.
    for (const [name, edit] of [
      ['new-test', () => put(repo, 'tests/new.test.js', 'n\n')],
      ['helper', () => put(repo, 'tests/helper.js', 'h2\n')],
    ]) {
      const tip = branchCommit(repo, name, R, edit);
      const file = name === 'helper' ? 'tests/helper.js' : 'tests/new.test.js';
      r = callIn(['suite', 'reusable', '--branch', name, '--root', root(`green @ ${R}`, [...backed, pathRun('pass', tip, file)])], repo);
      assert.ok(!r.ok && new RegExp(`${file.replace('.', '\\.')} changed since and is not Markdown or a test file a file run named`).test(r.err), `${name}: a file run of it as the only evidence refuses: ${r.err || ''}`);
      r = callIn(['suite', 'reusable', '--branch', name, '--root', root(`green @ ${R}`, [...backed, runLine('selector', 'pass', tip, 'clean', file)])], repo);
      assert.ok(r.ok, `${name}: a passing selector run over it carries: ${r.err || ''}`);
    }
    // A helper an earlier `test path --listed` or `--since` line lists (a listing holds every changed test-path file) is named by
    // no file run: changed again in the delta it takes the selector. The same line without the marker is a file run that named it.
    const since = (sha, files) => runRecord(['path', 'pass', sha, 'clean', files, '1', 'cmd', '.', '-', `since=${R}`]);
    const again = branchCommit(repo, 'helper-again', R, () => put(repo, 'tests/helper.js', 'h3\n'));
    r = callIn(['suite', 'reusable', '--branch', 'helper-again', '--root', root(`green @ ${R}`, [...backed, since(R, 'tests/helper.js'), pathRun('pass', again, 'tests/helper.js')])], repo);
    assert.ok(!r.ok && /tests\/helper\.js changed since and is not Markdown or a test file a file run named/.test(r.err), 'a helper only a --listed line names refuses the file carry: ' + (r.err || ''));
    // A passing clean `--listed` run from the tree root at the tip is the carry run for a test file an earlier plain run named.
    r = reusable(root(`green @ ${R}`, [...backed, since(T, 'tests/a.test.js')]));
    assert.ok(r.ok && r.out === 'reusable', 'a --listed run at the tip carries a named test file: ' + (r.err || ''));
    const tailed = (sha, files) => runRecord(['path', 'pass', sha, 'clean', files, '1', 'cmd', '.', '-', `since=${R}`, 'tail=tails/x.log']);
    r = callIn(['suite', 'reusable', '--branch', 'helper-again', '--root', root(`green @ ${R}`, [...backed, tailed(R, 'tests/helper.js'), pathRun('pass', again, 'tests/helper.js')])], repo);
    assert.ok(!r.ok && /tests\/helper\.js changed since and is not Markdown or a test file a file run named/.test(r.err), 'a --since line that also ends in a tail= mark still names no file: ' + (r.err || ''));
    r = callIn(['suite', 'reusable', '--branch', 'helper-again', '--root', root(`green @ ${R}`, [...backed, pathRun('pass', R, 'tests/helper.js'), listedRun(R, again, 'tests/helper.js')])], repo);
    assert.ok(r.ok, 'a file run that named it explicitly counts: ' + (r.err || ''));
    // A deletion-only test change takes the selector too.
    const del = branchCommit(repo, 'del', R, () => fs.rmSync(path.join(repo, 'tests', 'a.test.js')));
    r = callIn(['suite', 'reusable', '--branch', 'del', '--root', root(`green @ ${R}`, [...backed, pathRun('pass', del, 'tests/a.test.js')])], repo);
    assert.ok(!r.ok && /tests\/a\.test\.js changed since/.test(r.err), 'a deleted test file refuses the file carry: ' + (r.err || ''));
    r = callIn(['suite', 'reusable', '--branch', 'del', '--root', root(`green @ ${R}`, [...backed, runLine('selector', 'pass', del, 'clean', 'tests/a.test.js')])], repo);
    assert.ok(r.ok, 'a passing selector run over the deletion carries: ' + (r.err || ''));
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test('suite reusable: a code delta carries on a passing selector run over its paths, and refuses without one (ADR 0313)', () => {
  const { repo, R } = fixture();
  try {
    const root = rooter(repo);
    const backed = [runLine('full', 'pass', R, 'clean')];
    const T = branchCommit(repo, 'code', R, () => put(repo, 'a.js', 'y\n'));
    const reusable = (lines, rec = R) => callIn(['suite', 'reusable', '--branch', 'code', '--root', root(`green @ ${rec}`, [...backed, ...lines])], repo);
    let r = reusable([]);
    assert.ok(!r.ok && /a\.js changed since/.test(r.err) && /no selector run is recorded at the tip/.test(r.err), 'no selector run refuses: ' + (r.err || ''));
    r = reusable([runLine('selector', 'pass', T, 'clean', 'a.js')]);
    assert.ok(r.ok && r.out === 'reusable', 'a passing selector run over a.js carries: ' + (r.err || ''));
    r = reusable([runLine('selector', 'pass', T, 'clean', 'b.js')]);
    assert.ok(!r.ok && /covered fewer paths/.test(r.err), 'a run over other paths refuses: ' + (r.err || ''));
    r = reusable([runLine('selector', 'pass', T, 'dirty', 'a.js')]);
    assert.ok(!r.ok && /dirty/.test(r.err), 'a dirty-tree selector run refuses: ' + (r.err || ''));
    r = reusable([runLine('selector', 'fail', T, 'clean', 'a.js'), runLine('selector', 'pass', T, 'clean', 'a.js')]);
    assert.ok(!r.ok && /selector run at the tip failed/.test(r.err), 'a failed selector run is not hidden by a later pass: ' + (r.err || ''));
    r = reusable([runLine('selector', 'pass', T, 'clean', 'a.js'), runLine('full', 'fail', T, 'clean')]);
    assert.ok(!r.ok && /full run at the tip failed/.test(r.err), 'a failed full run at T refuses: ' + (r.err || ''));
    r = reusable([runLine('focused', 'pass', T, 'clean', 'a.js')]);
    assert.ok(!r.ok, 'a focused run an earlier release wrote backs nothing: ' + (r.err || ''));
    // A selector file changed since R is no covered change.
    const S = branchCommit(repo, 'selfile', R, () => put(repo, 'sel.js', 'z\n'));
    r = callIn(['suite', 'reusable', '--branch', 'selfile', '--root', root(`green @ ${R}`, [...backed, runLine('selector', 'pass', S, 'clean', 'sel.js')])], repo);
    assert.ok(!r.ok && /sel\.js is a selector file/.test(r.err), 'a selector file refuses the carry: ' + (r.err || ''));
    // A repository that declares no selector refuses a code delta.
    const N = branchCommit(repo, 'nodecl', R, () => {
      put(repo, VERIF, '# V\n\n```sh\nnode run.js\n```\n');
      put(repo, 'a.js', 'q\n');
    });
    r = callIn(['suite', 'reusable', '--branch', 'nodecl', '--root', root(`green @ ${R}`, [...backed, runLine('selector', 'pass', N, 'clean', 'a.js,docs/agents/verification.md')])], repo);
    assert.ok(!r.ok && /(changed its complete-selector|carries no complete-selector declaration)/.test(r.err), 'no declaration refuses: ' + (r.err || ''));
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test('suite reusable: a failed run whose commit reads unknown after the record refuses tip reuse, every carry, and the rerun (triage #265)', () => {
  const { repo, R } = fixture();
  try {
    const root = rooter(repo);
    const unknownFail = runLine('path', 'fail', 'unknown', 'unknown', 'tests/a.test.js');
    // Tip reuse: a passing full run at the tip, an unreadable failed run after it.
    let r = callIn(['suite', 'reusable', '--branch', 'main', '--root', root(`green @ ${R}`, [runLine('full', 'pass', R, 'clean'), unknownFail])], repo);
    assert.ok(!r.ok && /commit could not be read/.test(r.err), 'tip reuse refuses: ' + (r.err || ''));
    r = callIn(['suite', 'reusable', '--branch', 'main', '--root', root(`green @ ${R}`, [unknownFail, runLine('full', 'pass', R, 'clean')])], repo);
    assert.ok(r.ok, 'an unreadable failed run before the backing run stands against nothing: ' + (r.err || ''));
    const md = branchCommit(repo, 'md', R, () => put(repo, 'README.md', 'doc\n'));
    r = callIn(['suite', 'reusable', '--branch', 'md', '--root', root(`green @ ${R}`, [runLine('full', 'pass', R, 'clean'), unknownFail])], repo);
    assert.ok(!r.ok && /commit could not be read/.test(r.err), 'the Markdown carry refuses: ' + (r.err || ''));
    const files = branchCommit(repo, 'files', R, () => put(repo, 'tests/a.test.js', 't2\n'));
    r = callIn(['suite', 'reusable', '--branch', 'files', '--root', root(`green @ ${R}`, [runLine('full', 'pass', R, 'clean'), pathRun('pass', R, 'tests/a.test.js'), unknownFail, pathRun('pass', files, 'tests/a.test.js')])], repo);
    assert.ok(!r.ok && /commit could not be read/.test(r.err), 'the file carry refuses: ' + (r.err || ''));
    const code = branchCommit(repo, 'code', R, () => put(repo, 'a.js', 'y\n'));
    r = callIn(['suite', 'reusable', '--branch', 'code', '--root', root(`green @ ${R}`, [runLine('full', 'pass', R, 'clean'), unknownFail, runLine('selector', 'pass', code, 'clean', 'a.js')])], repo);
    assert.ok(!r.ok && /commit could not be read/.test(r.err), 'the selector carry refuses: ' + (r.err || ''));
    assert.ok(md && files && code);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test('suite reusable: a git error while deciding the carry refuses, naming the failed read', () => {
  const { repo, R } = fixture();
  try {
    const root = rooter(repo);
    const gfT = branchCommit(repo, 'gf', R, () => put(repo, 'gf.md', 'g\n'));
    for (const [spec, re, what] of [
      [`${gfT}^{tree}`, /git could not list the paths changed since/, 'an unreadable tip tree'],
      [`${gfT}:docs`, /git could not read the tip's verification configuration/, 'an unreadable docs tree at the tip'],
      [`${gfT}:${VERIF.split(path.sep).join('/')}`, /git could not read the tip's verification configuration/, 'an unreadable verification.md at the tip'],
    ]) {
      const oid = g(['rev-parse', spec], repo);
      const obj = path.join(repo, '.git', 'objects', oid.slice(0, 2), oid.slice(2));
      fs.renameSync(obj, `${obj}.aside`);
      let r;
      try {
        r = callIn(['suite', 'reusable', '--branch', 'gf', '--root', root(`green @ ${R}`, [runLine('full', 'pass', R, 'clean')])], repo);
      } finally {
        fs.renameSync(`${obj}.aside`, obj);
      }
      assert.ok(!r.ok && re.test(r.err), `${what} refuses: ${r.err || ''}`);
    }
    assert.ok(head(repo));
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});
