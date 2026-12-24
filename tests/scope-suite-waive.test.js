'use strict';

// Suite for plugin/scripts/scope.js's **Suite waiver** (ADR 0349, INV-0274): `suite waive` and its ledger line, `get waived`, and
// what `suite reusable`, `red-evidence`, and `adopt` make of the line.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { scopePath, call, gitOut: g, commitAll, fixtureRepo, dated } = require('./scope-setup');
const { spawnDecided } = require('./spawn-verdict');
const { appendTrace } = require(scopePath);
const { runRecord } = require('./trace-record');

const made = [];
after(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});

// A repository whose `feat` branch holds R (a code commit), then T (a code commit) on top of it, checked out at T.
const make = () => {
  const f = fixtureRepo('waive', (dir) => {
    fs.writeFileSync(path.join(dir, '.gitignore'), '.superdev/\n');
    fs.mkdirSync(path.join(dir, 'docs', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'docs', 'agents', 'verification.md'), '# V\n\n```\nnode all.js\n```\n\n## CI\n\n- `lint`\n');
    commitAll(dir, 'base');
    g(['checkout', '-q', '-b', 'feat'], dir);
    fs.writeFileSync(path.join(dir, 'x.js'), 'x\n');
    const R = commitAll(dir, 'range');
    fs.writeFileSync(path.join(dir, 'x.js'), 'y\n');
    return { R, T: commitAll(dir, 'more') };
  }, 'scope-waive-');
  made.push(f.repo);
  return f;
};
const f = make();

let n = 0;
// A run root holding the given header lines and trace run records.
const root = (headers = [], runs = [], repo = f.repo) => {
  const rt = path.join(repo, '.superdev', 'scopes', `w-${++n}`);
  fs.mkdirSync(rt, { recursive: true });
  fs.writeFileSync(path.join(rt, 'ledger.md'), `# Ledger — w-${n}\n\n**Stage:** documented\n**Branch:** feat/w-${n}\n${headers.map((h) => `${h}\n`).join('')}**Anchor:** #1 — w\n\n` +
    '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n');
  for (const r of runs) appendTrace(rt, runRecord(r));
  return rt;
};
const ledger = (rt) => fs.readFileSync(path.join(rt, 'ledger.md'), 'utf8');
const get = (rt, field) => call(['get', field, '--root', rt], '', f.repo).out;
const waive = (rt, kind, commit, words = '', extra = ['--ending', 'red'], repo = f.repo) =>
  call(['suite', 'waive', kind, commit, ...extra, '--root', rt], words, repo);

test('suite waive records the full commit, and get waived and state print the line', () => {
  const rt = root();
  assert.strictEqual(get(rt, 'waived'), '', 'no waiver prints nothing');
  assert.match(call(['state', '--root', rt], '', f.repo).out, /^waived:$/m, 'state prints an empty field');
  const w = waive(rt, 'ship', f.T.slice(0, 10));
  assert.ok(w.ok, w.err);
  assert.strictEqual(get(rt, 'waived'), `ship ${f.T}`);
  assert.ok(ledger(rt).includes(`\n**Waived:** ship ${f.T}\n`), 'the header line');
  assert.match(call(['state', '--root', rt], '', f.repo).out, new RegExp(`^waived: ship ${f.T}$`, 'm'));
});

test('a second waiver of one kind replaces the first, and the other kind stands', () => {
  const rt = root();
  assert.ok(waive(rt, 'review', f.R).ok);
  assert.ok(waive(rt, 'ship', f.R).ok);
  assert.strictEqual(get(rt, 'waived'), `ship ${f.R}, review ${f.R}`);
  assert.ok(waive(rt, 'ship', f.T).ok);
  assert.strictEqual(get(rt, 'waived'), `ship ${f.T}, review ${f.R}`);
  assert.strictEqual(ledger(rt).match(/\*\*Waived:\*\*/g).length, 1, 'one line');
});

test('each waiver leaves one Degraded bullet with the commit, the ending, the failed files, and the words', () => {
  const bullet = (kind, words, extra) => {
    const rt = root();
    const w = waive(rt, kind, f.T, words, extra);
    assert.ok(w.ok, w.err);
    assert.strictEqual(get(rt, 'denials'), '0', 'no waiver counts as a refused dispatch');
    return get(rt, 'degraded');
  };
  assert.strictEqual(bullet('ship', '', ['--ending', 'unfinished']),
    dated(`ship suite waiver for ${f.T}: the local full suite ended unfinished; failed test files: none known; no reason given`));
  assert.strictEqual(bullet('review', 'feed is down\n', ['--ending', 'red', '--failed', 'tests/a.test.js', '--failed', 'tests/b c.test.js']),
    dated(`review suite waiver for ${f.T}: the local full suite ended red; failed test files: tests/a.test.js, tests/b c.test.js; the operator's words: "feed is down"`));
  assert.match(bullet('ship', ' \n\n', ['--ending', 'denied']), /ended denied; .*; no reason given \(/, 'blank words are none');
  for (const [words, folded] of [
    ['first\nsecond\r\n\r\nthird\rlast', 'first second third last'],
    ['- a list\n- of two', '- a list - of two'],
    ['denied: not my fault', 'denied: not my fault'],
    ['denials reset: x', 'denials reset: x'],
    ['--ending "q" `$(x)` (2026-01-02)', '--ending "q" `$(x)` (2026-01-02)'],
  ]) {
    assert.ok(bullet('ship', words).endsWith(dated(`; the operator's words: "${folded}"`)), JSON.stringify(words));
  }
});

test('a waiver leaves the denial count and the suite record as they were', () => {
  const rt = root([`**Suite:** red @ ${f.T}`]);
  assert.ok(call(['degraded', 'add-denial', 'final-reviewer refused', '--root', rt], '', f.repo).ok);
  assert.ok(waive(rt, 'ship', f.T, 'denials reset: now').ok);
  assert.strictEqual(get(rt, 'denials'), '1');
  assert.strictEqual(get(rt, 'suite'), `red ${f.T}`);
});

test('a refused waiver prints one line and writes nothing', () => {
  const rt = root();
  const before = ledger(rt);
  const refused = (args, message) => {
    const r = call(['suite', 'waive', ...args, '--root', rt], 'words', f.repo);
    assert.ok(!r.ok, args.join(' '));
    assert.match(r.err, message);
    assert.ok(!r.err.includes('\n'), 'one line');
    assert.strictEqual(ledger(rt), before, 'nothing written');
  };
  refused(['merge', f.T, '--ending', 'red'], /unknown waiver kind "merge"/);
  refused(['--ending', 'red'], /unknown waiver kind ""/);
  refused(['ship', '--ending', 'red'], /needs a <commit>/);
  refused(['ship', 'no-such-commit', '--ending', 'red'], /does not resolve to a commit/);
  refused(['ship', f.T, '--ending', 'green'], /unknown ending "green"/);
  refused(['ship', f.T], /unknown ending ""/);
  refused(['ship', f.T, 'extra', '--ending', 'red'], /unrecognized argument "extra"/);
  refused(['ship', f.T, '--ending', 'red', '--failed', 'a\nb'], /line break/);
});

test('the CLI reads the words on stdin, wherever --root stands', () => {
  for (const order of [(rt) => ['suite', 'waive', 'ship', f.T, '--ending', 'red', '--root', rt], (rt) => ['suite', '--root', rt, 'waive', 'ship', f.T, '--ending', 'red']]) {
    const rt = root();
    const r = spawnDecided(process.execPath, [scopePath, ...order(rt)], { cwd: f.repo, input: 'typed words\n', encoding: 'utf8' }, 'scope.js suite waive');
    assert.strictEqual(r.status, 0, r.stderr);
    assert.match(get(rt, 'degraded'), /the operator's words: "typed words"/);
  }
});

const reusable = (rt, repo = f.repo) => call(['suite', 'reusable', '--branch', 'feat', '--root', rt], '', repo);

test('suite reusable accepts a ship waiver for the tip over a red, a denied, and no record, names it, and leaves the record', () => {
  for (const [headers, runs, record] of [
    [[`**Suite:** red @ ${f.T}`], [['full', 'fail', f.T, 'clean']], `red ${f.T}`],
    [[`**Suite:** denied @ ${f.T}`], [], `denied ${f.T}`],
    [[`**Suite:** none @ ${f.T}`], [], `none ${f.T}`],
    [[], [], ''],
  ]) {
    const rt = root(headers, runs);
    const without = reusable(rt);
    assert.ok(!without.ok, 'no waiver, no reuse');
    assert.ok(waive(rt, 'ship', f.T).ok);
    const r = reusable(rt);
    assert.ok(r.ok, r.err);
    assert.strictEqual(r.out, `reusable: ship suite waiver for ${f.T}, no passing run`);
    assert.strictEqual(get(rt, 'suite'), record);
  }
});

test('suite reusable names the passing run, not the waiver, where one stands at the tip', () => {
  const rt = root([], [['full', 'pass', f.T, 'clean']]);
  assert.ok(waive(rt, 'ship', f.T).ok);
  assert.strictEqual(reusable(rt).out, 'reusable');
});

test('a commit on top, a Markdown-only one included, takes suite reusable back to its answer without a waiver', () => {
  for (const file of ['notes.md', 'z.js']) {
    const { repo, T } = make();
    const plain = root([`**Suite:** red @ ${T}`], [], repo);
    const waived = root([`**Suite:** red @ ${T}`], [], repo);
    assert.ok(waive(waived, 'ship', T, '', undefined, repo).ok);
    fs.writeFileSync(path.join(repo, file), 'n\n');
    commitAll(repo, 'on top');
    const r = reusable(waived, repo);
    assert.ok(!r.ok, file);
    assert.strictEqual(r.err, reusable(plain, repo).err, file);
  }
});

test('a review waiver and a waiver for another commit open no reuse', () => {
  for (const [kind, commit] of [['review', f.T], ['ship', f.R]]) {
    const rt = root([`**Suite:** red @ ${f.T}`]);
    assert.ok(waive(rt, kind, commit).ok);
    assert.ok(!reusable(rt).ok, `${kind} ${commit}`);
  }
});

test('a record review invalidated refuses the waiver while an unresolved entry stands', () => {
  const rt = root([`**Suite:** none @ ${f.T}`]);
  assert.ok(waive(rt, 'ship', f.T).ok);
  assert.ok(call(['unresolved', 'add', 'a defect', '--root', rt], '', f.repo).ok);
  const r = reusable(rt);
  assert.ok(!r.ok);
  assert.strictEqual(r.err, 'suite record is none, not green — not reusable');
  assert.ok(call(['unresolved', 'clear', '--root', rt], '', f.repo).ok);
  assert.ok(reusable(rt).ok, 'accepted once no entry stands');
  const red = root([`**Suite:** red @ ${f.T}`]);
  assert.ok(waive(red, 'ship', f.T).ok);
  assert.ok(call(['unresolved', 'add', 'a defect', '--root', red], '', f.repo).ok);
  assert.ok(reusable(red).ok, 'an unresolved entry beside a red record refuses nothing here');
});

test('an unreadable suite record or waiver line opens nothing', () => {
  const bad = root(['**Suite:** garbage', `**Waived:** ship ${f.T}`]);
  assert.match(reusable(bad).err, /unreadable suite record/);
  for (const value of [`ship ${f.T.slice(0, 10)}`, `ship ${f.T} extra`, `ship: ${f.T}`]) {
    assert.ok(!reusable(root([`**Suite:** red @ ${f.T}`, `**Waived:** ${value}`])).ok, value);
  }
});

// The red-evidence reading at the tip `feat`, with the check status `ci` of the tip where given.
const evidence = (rt, ci) => {
  const extra = [];
  if (ci) {
    const file = path.join(rt, 'ci.tsv');
    fs.writeFileSync(file, ci);
    extra.push('--ci-head', f.T, '--ci-file', file);
  }
  return call(['red-evidence', '--branch', 'feat', ...extra, '--root', rt], '', f.repo).out;
};

test('red-evidence prints waived in place of red for the commit a review waiver names, also from a later tip', () => {
  for (const sha of [f.T, f.R]) {
    const rt = root([`**Suite:** red @ ${sha}`, `**Failed:** tests/a.test.js @ ${sha}`]);
    assert.strictEqual(evidence(rt), `red ${sha} files=tests/a.test.js`);
    assert.ok(waive(rt, 'review', sha).ok);
    assert.strictEqual(evidence(rt), `waived ${sha}\nnone`);
  }
});

test('red-evidence keeps red for a ship waiver and for a review waiver of another commit, and a failed CI check always prints', () => {
  for (const [kind, commit] of [['ship', f.T], ['review', f.R]]) {
    const rt = root([`**Suite:** red @ ${f.T}`]);
    assert.ok(waive(rt, kind, commit).ok);
    assert.strictEqual(evidence(rt), `red ${f.T} files=`, `${kind} ${commit}`);
  }
  const rt = root([`**Suite:** red @ ${f.T}`]);
  assert.ok(waive(rt, 'review', f.T).ok);
  assert.strictEqual(evidence(rt, 'lint\tfailure\thttp://l/1\n'), `waived ${f.T}\nci: failed ${f.T}\nci-failed lint http://l/1 ${f.T}`);
});

test('adopt drops the waiver line and keeps the bullet, and a ledger without the line adopts as published', () => {
  const adopt = (rt) => {
    const snapshot = call(['publish', '--root', rt], '', f.repo).out;
    const other = path.join(rt, 'elsewhere', path.basename(rt));
    fs.mkdirSync(other, { recursive: true });
    fs.writeFileSync(path.join(other, 'dod.md'), '- [ ] done\n');
    const r = call(['adopt', '--root', other], `# Anchor\n\n${snapshot}\n`, f.repo);
    assert.ok(r.ok, r.err);
    return other;
  };
  const plain = root([`**Suite:** red @ ${f.T}`]);
  assert.strictEqual(ledger(adopt(plain)), ledger(plain), 'no waiver: the ledger comes back whole');
  const rt = root([`**Suite:** red @ ${f.T}`]);
  assert.ok(waive(rt, 'ship', f.T).ok);
  assert.ok(waive(rt, 'review', f.T).ok);
  assert.match(call(['publish', '--root', rt], '', f.repo).out, /\*\*Waived:\*\* ship /, 'the published state shows the line');
  const other = adopt(rt);
  assert.strictEqual(get(other, 'waived'), '');
  assert.ok(!/Waived/.test(ledger(other)));
  assert.match(get(other, 'degraded'), /^ship suite waiver for /);
  assert.ok(!reusable(other).ok, 'the adopted run opens no merge');
});
