'use strict';

// Suite for plugin/scripts/scope.js's `suite reusable --base` (ADR 0364, INV-0017, INV-0009): a **Markdown-only scope** needs no full
// run, judged from the scope's range base to the tip, and every condition that refuses it.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { scopePath, call, gitOut: g, commitAll, fixtureRepo } = require('./scope-setup');
const { fakeGit } = require('./fake-git');
const { runRecord } = require('./trace-record');
const { appendTrace } = require(scopePath);

const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

const VERIF = 'docs/agents/verification.md';
const CONFIG = '# V\n\n```sh\nnode run.js\n```\n';
const NEEDS_NONE = 'no full run needed: only Markdown changed';

const put = (repo, file, text) => {
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  fs.writeFileSync(path.join(repo, file), text);
};

// A repository whose `main` holds B, and whose checked-out `feat` holds T, one Markdown commit on top of B.
function fixture() {
  const f = fixtureRepo('markdown-only', (dir) => {
    put(dir, '.gitignore', '.superdev/\n');
    put(dir, 'a.js', 'x\n');
    put(dir, 'old.md', 'old\n');
    put(dir, 'docs/site.json', '{}\n');
    put(dir, VERIF, CONFIG);
    const B = commitAll(dir, 'base');
    g(['checkout', '-q', '-b', 'feat'], dir);
    put(dir, 'README.md', 'doc\n');
    return { B, T: commitAll(dir, 'docs') };
  }, 'scope-markdown-only-');
  made.push(f.repo);
  return f;
}

let n = 0;
// A run root holding the given header lines and trace run records.
function root(f, headers = [], runs = []) {
  const rt = path.join(f.repo, '.superdev', 'scopes', `m-${++n}`);
  fs.mkdirSync(rt, { recursive: true });
  fs.writeFileSync(path.join(rt, 'ledger.md'), `# Ledger — m-${n}\n\n**Stage:** documented\n**Branch:** feat\n${headers.map((h) => `${h}\n`).join('')}**Anchor:** #1 — m\n\n` +
    '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n');
  for (const r of runs) appendTrace(rt, runRecord([...r, '-', '1', 'cmd', '.']));
  return rt;
}
const ledger = (rt) => fs.readFileSync(path.join(rt, 'ledger.md'), 'utf8');
const judge = (f, rt, base = 'main') => call(['suite', 'reusable', '--branch', 'feat', ...(base ? ['--base', base] : []), '--root', rt], '', f.repo);

function accepts(f, rt, base) {
  const before = ledger(rt);
  const r = judge(f, rt, base);
  assert.ok(r.ok, r.err);
  assert.equal(r.out, NEEDS_NONE);
  assert.equal(ledger(rt), before, 'the ledger holds no new record');
}
function refuses(f, rt, reason, base) {
  const r = judge(f, rt, base);
  assert.ok(!r.ok, `accepted: ${r.out}`);
  assert.match(r.err, reason);
}

test('A scope that changed only Markdown needs no full run, and the call writes no suite record.', () => {
  const f = fixture();
  accepts(f, root(f));
  refuses(f, root(f), /no suite record to reuse$/, null);
});

test('A deleted and a renamed Markdown file, and an edit of the prose of the verification document, are Markdown changes.', () => {
  const f = fixture();
  fs.rmSync(path.join(f.repo, 'old.md'));
  fs.renameSync(path.join(f.repo, 'README.md'), path.join(f.repo, 'GUIDE.md'));
  put(f.repo, VERIF, `${CONFIG}\nSome prose.\n`);
  commitAll(f.repo, 'more docs');
  accepts(f, root(f));
});

test('After a clean merge of an updated base, the scope\'s own changes decide.', () => {
  const f = fixture();
  g(['checkout', '-q', 'main'], f.repo);
  put(f.repo, 'a.js', 'moved\n');
  const moved = commitAll(f.repo, 'base moves');
  g(['checkout', '-q', 'feat'], f.repo);
  g(['merge', '-q', '--no-ff', '-m', 'merge base', 'main'], f.repo);
  accepts(f, root(f, [`**Base:** ${moved}`]));
});

test('The remote-tracking base decides the same while the local base branch is behind it.', () => {
  const f = fixture();
  g(['checkout', '-q', 'main'], f.repo);
  put(f.repo, 'a.js', 'moved\n');
  g(['update-ref', 'refs/remotes/origin/main', commitAll(f.repo, 'base moves')], f.repo);
  g(['reset', '-q', '--hard', f.B], f.repo);
  g(['checkout', '-q', 'feat'], f.repo);
  g(['merge', '-q', '--no-ff', '-m', 'merge base', 'refs/remotes/origin/main'], f.repo);
  accepts(f, root(f), 'refs/remotes/origin/main');
});

for (const [what, named, edit] of [
  ['a changed code file', /a\.js changed since/, (r) => put(r, 'a.js', 'y\n')],
  ['a Markdown file under a test path', /tests\/fixture\.md is a test path/, (r) => put(r, 'tests/fixture.md', 'f\n')],
  ['a code file renamed to Markdown', /a\.js changed since/, (r) => fs.renameSync(path.join(r, 'a.js'), path.join(r, 'a.md'))],
  ['a deleted code file', /a\.js changed since/, (r) => fs.rmSync(path.join(r, 'a.js'))],
  ['an .mdx file', /page\.mdx changed since/, (r) => put(r, 'page.mdx', 'p\n')],
  ['a non-Markdown file under docs/', /docs\/site\.json changed since/, (r) => put(r, 'docs/site.json', '{"a":1}\n')],
  ['a changed full command', /verification\.md changed its full command/, (r) => put(r, VERIF, CONFIG.replace('run.js', 'other.js'))],
  ['a changed list of named checks', /verification\.md names CI checks/,(r) => put(r, VERIF, `${CONFIG}\n## CI\n\n- \`lint\`\n`)],
]) {
  test(`A later commit with ${what} refuses.`, () => {
    const f = fixture();
    edit(f.repo);
    commitAll(f.repo, 'later');
    refuses(f, root(f), named);
  });
}

test('A repository that names a CI check refuses, also where the scope removes that check.', () => {
  const f = fixture();
  g(['checkout', '-q', 'main'], f.repo);
  put(f.repo, VERIF, `${CONFIG}\n## CI\n\n- \`lint\`\n`);
  commitAll(f.repo, 'names a check');
  g(['checkout', '-q', '-B', 'feat'], f.repo);
  put(f.repo, 'README.md', 'doc\n');
  commitAll(f.repo, 'docs');
  refuses(f, root(f), /names CI checks/);
  put(f.repo, VERIF, CONFIG);
  commitAll(f.repo, 'names no check');
  refuses(f, root(f), /names CI checks/);
});

test('A range with no changed path and a base that does not resolve refuse.', () => {
  const f = fixture();
  refuses(f, root(f), /no-such-base/, 'no-such-base');
  g(['branch', '-f', 'main', 'feat'], f.repo);
  refuses(f, root(f), /changed no path/);
});

test('The current suite record refuses unless it is green at an ancestor of the tip or of the retired kind.', () => {
  const f = fixture();
  for (const result of ['red', 'denied', 'none']) {
    for (const sha of [f.B, f.T]) refuses(f, root(f, [`**Suite:** ${result} @ ${sha}`]), new RegExp(`only Markdown.*suite record .*${result}`));
  }
  refuses(f, root(f, ['**Suite:** gibberish']), /only Markdown.*suite record .*unreadable/);
  g(['checkout', '-q', '-b', 'side', f.B], f.repo);
  put(f.repo, 'side.md', 's\n');
  const side = commitAll(f.repo, 'side');
  g(['checkout', '-q', 'feat'], f.repo);
  refuses(f, root(f, [`**Suite:** green @ ${side}`]), /only Markdown.*not an ancestor/);
  accepts(f, root(f, [`**Suite:** green @ ${f.B}`]));
  accepts(f, root(f, [`**Suite:** red @ ${f.B} whole`]));
});

test('A failed run or a latest unknown run at the tip refuses.', () => {
  const f = fixture();
  for (const run of ['full', 'path', 'selector']) {
    refuses(f, root(f, [], [[run, 'fail', f.T, 'clean'], [run === 'full' ? 'path' : run, 'pass', f.T, 'clean']]), new RegExp(`a ${run} run at the tip failed`));
    refuses(f, root(f, [], [[run, 'unknown', f.T, 'clean']]), new RegExp(`latest ${run} run at the tip is unknown`));
  }
});

test('A run of unreadable commit that did not pass refuses until a later full run passes.', () => {
  const f = fixture();
  const lost = ['path', 'fail', 'unknown', 'unknown'];
  const pass = ['full', 'pass', f.B, 'clean'];
  refuses(f, root(f, [], [lost]), /commit could not be read/);
  refuses(f, root(f, [], [pass, lost]), /commit could not be read/);
  accepts(f, root(f, [], [lost, pass]));
});

test('An ended listing of the changed paths and an ended read of the verification document refuse.', () => {
  const f = fixture();
  for (const [match, reason] of [['diff --name-only', /git could not list the paths/], ['(show|ls-tree) ', /git could not read the tip's verification configuration/]]) {
    fakeGit({ match }).withPath(() => refuses(f, root(f), reason));
  }
});

test('A green record and a ship waiver keep their own line, with and without --base.', () => {
  const f = fixture();
  const green = () => root(f, [`**Suite:** green @ ${f.B}`], [['full', 'pass', f.B, 'clean']]);
  const waived = () => root(f, [`**Suite:** red @ ${f.T}`, `**Waived:** ship ${f.T}`]);
  for (const base of ['main', null]) {
    assert.equal(judge(f, green(), base).out, 'reusable');
    assert.equal(judge(f, waived(), base).out, `reusable: ship suite waiver for ${f.T}, no passing run`);
  }
});
