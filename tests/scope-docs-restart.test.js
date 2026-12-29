'use strict';

// Suite for plugin/scripts/scope.js's `docs restart` (INV-0229): the claim on a run's one doc-pass review restart, read from
// and recorded in the run's trace.jsonl as a `docs-restart` record. Each case runs the real CLI in a child process from a copy of
// one fixture repository whose run root `demo` carries the trace of the observed #760 run: a document step and its `step clear`,
// every record written by scope.js itself, so the digest sidecar seals it.

const { test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { copyFixture, templateOnce } = require('./fixture-git');
const { scopePath, sliceJson, testVerbFixture, settleDod } = require('./scope-setup');
const { spawnDecided } = require('./spawn-verdict');

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();
const spawn = (cwd, argv, input) => {
  const r = spawnDecided(process.execPath, [scopePath, ...argv], { cwd, input: input || '', encoding: 'utf8' }, 'scope.js ' + argv.join(' '));
  return r;
};

const template = templateOnce((dir) => {
  git(dir, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'a.txt'), '1\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'c1');
  const root = path.join(dir, '.superdev', 'scopes', 'demo');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), '## Definition of Done\n\n- [ ] The first thing holds — #1\n');
  const steps = [
    [['init', 'feat/demo', 'implementing'], sliceJson],
    [['stage', 'set', 'reviewed', '--root', root]],
    [['step', 'set', 'document', '--root', root]],
    [['unresolved', 'add', '-', '--root', root], 'docs: the README line a review had met no longer holds'],
    [['step', 'clear', '--root', root]],
  ];
  for (const [argv, input] of steps) {
    const r = spawn(dir, argv, input);
    assert.strictEqual(r.status, 0, `fixture ${argv.join(' ')}: ${r.stderr}`);
  }
}, 'scope-docs-restart-');

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

// A fresh copy of the fixture: its run root, and the CLI run in it.
const fresh = () => {
  const repo = copyFixture(template(), 'scope-docs-restart-case-');
  made.push(repo);
  const root = path.join(repo, '.superdev', 'scopes', 'demo');
  return { repo, root, sc: (argv) => spawn(repo, argv) };
};
const traceOf = (root) => fs.readFileSync(path.join(root, 'trace.jsonl'), 'utf8');
const claims = (root) => traceOf(root).split('\n').filter((l) => /"kind":"docs-restart"/.test(l)).length;

test('The #760 trace: the first call claims the restart and prints started; a second call prints spent.', () => {
  const { root, sc } = fresh();
  const first = sc(['docs', 'restart', '--root', root]);
  assert.strictEqual(first.status, 0, first.stderr);
  assert.strictEqual(first.stdout.trim(), 'started');
  const second = sc(['docs', 'restart', '--root', root]);
  assert.strictEqual(second.status, 0, second.stderr);
  assert.strictEqual(second.stdout.trim(), 'spent');
  assert.strictEqual(claims(root), 1, 'the second call appends no claim');
});

test('Started appends exactly one `docs-restart` record and reseals the digest, so the next writing verb finds no outside edit.', () => {
  const { root, sc } = fresh();
  const before = traceOf(root);
  assert.strictEqual(sc(['docs', 'restart', '--root', root]).stdout.trim(), 'started');
  const after = traceOf(root);
  assert.ok(after.startsWith(before), 'the claim is an append');
  const added = after.slice(before.length).split('\n').filter(Boolean);
  assert.strictEqual(added.length, 1, 'exactly one record');
  const { ts, ...rest } = JSON.parse(added[0]);
  assert.match(ts, /^\d{4}-\d\d-\d\dT[\d:.]+Z$/);
  assert.deepStrictEqual(rest, { slice: 'scope', kind: 'docs-restart' });
  const next = sc(['step', 'set', 'review', '--root', root]);
  assert.strictEqual(next.status, 0, next.stderr);
  assert.strictEqual(next.stderr, '', 'no outside-edit warning after the claim');
});

test('A trace edited outside scope.js warns on stderr, is resealed, and reads as spent: deleting the claim grants no second restart.', () => {
  const { root, sc } = fresh();
  assert.strictEqual(sc(['docs', 'restart', '--root', root]).stdout.trim(), 'started');
  const trace = path.join(root, 'trace.jsonl');
  const kept = fs.readFileSync(trace, 'utf8').split('\n').filter((l) => l && !/"kind":"docs-restart"/.test(l));
  fs.writeFileSync(trace, kept.join('\n') + '\n');
  const r = sc(['docs', 'restart', '--root', root]);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stderr, /trace\.jsonl in .* was changed outside scope\.js/);
  assert.strictEqual(r.stdout.trim(), 'spent', 'the edited trace is no trusted record');
  assert.strictEqual(claims(root), 0, 'no claim is appended');
  const again = sc(['docs', 'restart', '--root', root]);
  assert.strictEqual(again.stdout.trim(), 'spent', 'the reseal does not clear the verdict');
});

// The trace with its claim record deleted, as an outside edit leaves it.
const deleteClaim = (root) => {
  const trace = path.join(root, 'trace.jsonl');
  const kept = fs.readFileSync(trace, 'utf8').split('\n').filter((l) => l && !/"kind":"docs-restart"/.test(l));
  fs.writeFileSync(trace, kept.join('\n') + '\n');
};

test('A claim record deleted from the trace stays spent after another writing verb resealed the trace.', () => {
  const { root, sc } = fresh();
  assert.strictEqual(sc(['docs', 'restart', '--root', root]).stdout.trim(), 'started');
  deleteClaim(root);
  const next = sc(['step', 'set', 'review', '--root', root]);
  assert.match(next.stderr, /trace\.jsonl in .* was changed outside scope\.js/);
  assert.strictEqual(sc(['docs', 'restart', '--root', root]).stdout.trim(), 'spent');
  assert.strictEqual(claims(root), 0, 'no claim is appended');
});

test('A claim record deleted from the trace stays spent after a `test path` run resealed the trace.', () => {
  const f = testVerbFixture();
  try {
    f.verif('echo FULLRAN');
    const file = 'services/x/tests/a.bats';
    assert.strictEqual(f.verb(['path', file, '--', 'true']).status, 0);
    const restart = () => f.cli(['docs', 'restart', '--root', f.root]).stdout.trim();
    assert.strictEqual(restart(), 'started');
    deleteClaim(f.root);
    const ran = f.verb(['path', file, '--', 'true']);
    assert.strictEqual(ran.status, 0, ran.stderr);
    assert.match(ran.stderr, /trace\.jsonl in .* was changed outside scope\.js/, 'the test run checked the run');
    assert.strictEqual(restart(), 'spent');
  } finally {
    f.end();
  }
});

test('A re-initialized run root moves the edited trace aside and grants the restart again.', () => {
  const { repo, root, sc } = fresh();
  assert.strictEqual(sc(['docs', 'restart', '--root', root]).stdout.trim(), 'started');
  deleteClaim(root);
  assert.strictEqual(sc(['step', 'set', 'review', '--root', root]).status, 0);
  settleDod(root);
  for (const s of ['documented', 'submitted', 'shipped', 'closed']) {
    const r = sc(['stage', 'set', s, '--root', root]);
    assert.strictEqual(r.status, 0, `${s}: ${r.stderr}`);
  }
  const re = spawn(repo, ['init', 'feat/demo', 'implementing'], sliceJson);
  assert.strictEqual(re.status, 0, re.stderr);
  assert.ok(fs.readdirSync(root).some((e) => /^trace-closed-.*\.jsonl$/.test(e)), 'the edited trace moved aside');
  for (const argv of [['step', 'set', 'document'], ['step', 'clear']]) {
    const r = sc([...argv, '--root', root]);
    assert.strictEqual(r.status, 0, `${argv.join(' ')}: ${r.stderr}`);
  }
  assert.strictEqual(sc(['docs', 'restart', '--root', root]).stdout.trim(), 'started', 'the new run has its own restart');
});

test('An empty, absent, or unreadable trace prints spent and appends no claim.', () => {
  for (const [name, spoil] of [
    ['empty', (f) => fs.writeFileSync(f, '')],
    ['absent', (f) => fs.rmSync(f)],
    ['unreadable', (f) => { fs.rmSync(f); fs.mkdirSync(f); }],
  ]) {
    const { root, sc } = fresh();
    const trace = path.join(root, 'trace.jsonl');
    spoil(trace);
    const r = sc(['docs', 'restart', '--root', root]);
    assert.strictEqual(r.status, 0, `${name}: ${r.stderr}`);
    assert.strictEqual(r.stdout.trim(), 'spent', name);
    if (fs.statSync(trace, { throwIfNoEntry: false })?.isFile()) assert.strictEqual(claims(root), 0, name);
  }
});

// The fixture's run, its ledger gone and rebuilt by `adopt` from its own published snapshot, as on a run root that lost it.
const adopted = ({ keepTrace }) => {
  const f = fresh();
  const body = f.sc(['publish', '--root', f.root]).stdout;
  fs.rmSync(path.join(f.root, 'ledger.md'));
  if (!keepTrace) fs.rmSync(path.join(f.root, 'trace.jsonl'));
  const r = spawn(f.repo, ['adopt', '--root', f.root], body);
  assert.strictEqual(r.status, 0, r.stderr);
  return f;
};

test('An adopted run prints spent and records no claim, with no trace and with a trace that gained records after the adopt.', () => {
  for (const keepTrace of [false, true]) {
    const { root, sc } = adopted({ keepTrace });
    assert.strictEqual(sc(['step', 'set', 'document', '--root', root]).status, 0);
    const r = sc(['docs', 'restart', '--root', root]);
    assert.strictEqual(r.status, 0, r.stderr);
    assert.strictEqual(r.stdout.trim(), 'spent', `keepTrace ${keepTrace}`);
    assert.strictEqual(r.stderr, '', 'the adopt leaves the digest check quiet');
    assert.strictEqual(claims(root), 0, 'no claim is appended');
  }
});

test('A run re-initialized after an adopted one closed has its own restart.', () => {
  const { repo, root, sc } = adopted({ keepTrace: true });
  settleDod(root);
  for (const s of ['documented', 'submitted', 'shipped', 'closed']) {
    const r = sc(['stage', 'set', s, '--root', root]);
    assert.strictEqual(r.status, 0, `${s}: ${r.stderr}`);
  }
  assert.strictEqual(spawn(repo, ['init', 'feat/demo', 'implementing'], sliceJson).status, 0);
  assert.strictEqual(sc(['step', 'set', 'document', '--root', root]).status, 0);
  assert.strictEqual(sc(['docs', 'restart', '--root', root]).stdout.trim(), 'started');
});

test('An extra argument or a missing --root is refused with exit 1, writing nothing.', () => {
  const { root, sc } = fresh();
  const trace = fs.readFileSync(path.join(root, 'trace.jsonl'));
  const extra = sc(['docs', 'restart', 'now', '--root', root]);
  assert.strictEqual(extra.status, 1);
  assert.match(extra.stderr, /docs restart: unrecognized argument "now"/);
  const noRoot = sc(['docs', 'restart']);
  assert.strictEqual(noRoot.status, 1);
  assert.match(noRoot.stderr, /--root/);
  assert.deepStrictEqual(fs.readFileSync(path.join(root, 'trace.jsonl')), trace, 'the trace is unchanged');
});
