'use strict';

// Suite for the test evidence of a run whose ledger `scope.js adopt` wrote (ADR 0353, INV-0017): no passing run recorded before
// the adopt backs `suite reusable` or a reused pass of `test`, and a run made after it counts. Each case runs the real CLI over
// the `test` verb's fixture, whose run root keeps its trace across the adopt.

const { test } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { scopePath, testVerbFixture, writeDod } = require('./scope-setup');
const { spawnDecided } = require('./spawn-verdict');

// A run root `demo` whose full command is `full`, with one `test full` run of it recorded and written as the suite record.
function ranFull(full, result) {
  const f = testVerbFixture();
  const ledger = path.join(f.root, 'ledger.md');
  fs.writeFileSync(ledger, fs.readFileSync(ledger, 'utf8').replace('**Stage:** implementing\n', '**Stage:** implementing\n**Branch:** feat/demo\n'));
  writeDod(f.root);
  f.verif(full);
  f.tip = f.sh(f.S, ['rev-parse', 'HEAD']);
  assert.strictEqual(f.verb(['full']).status, result === 'green' ? 0 : 1);
  const set = f.cli(['suite', 'set', result, f.tip, '--root', f.root]);
  assert.strictEqual(set.status, 0, set.stderr);
  return f;
}

// The ledger lost and rebuilt from the run's own snapshot.
function adopt(f) {
  const body = f.cli(['publish', '--root', f.root]).stdout;
  fs.rmSync(path.join(f.root, 'ledger.md'));
  const r = spawnDecided(process.execPath, [scopePath, 'adopt', '--root', f.root], { cwd: f.S, input: body, encoding: 'utf8' }, 'scope.js adopt');
  assert.strictEqual(r.status, 0, r.stderr);
}

const reusable = (f) => f.cli(['suite', 'reusable', '--branch', 'HEAD', '--root', f.root]);

test('A green record made before the adopt is refused, and a full run made after the adopt runs its command and is accepted.', () => {
  const f = ranFull('echo FULLRAN', 'green');
  try {
    assert.strictEqual(reusable(f).status, 0);
    adopt(f);
    const before = reusable(f);
    assert.strictEqual(before.status, 1, before.stdout);
    assert.match(before.stderr, /no full run recorded at/);
    const ran = f.verb(['full']);
    assert.strictEqual(ran.status, 0, ran.stderr);
    assert.match(ran.stdout, /FULLRAN/, 'the pass from before the adopt is not reused');
    const after = reusable(f);
    assert.strictEqual(after.status, 0, after.stderr);
  } finally {
    f.end();
  }
});

test('A failed full run made before the adopt takes no rerun route after it, though the file then passes alone.', () => {
  const file = 'services/x/tests/a.bats';
  const f = ranFull('false', 'red');
  try {
    adopt(f);
    for (const argv of [['suite', 'failed', file], ['suite', 'rerun', file, '#9']]) {
      const r = f.cli([...argv, '--root', f.root]);
      assert.strictEqual(r.status, 0, r.stderr);
    }
    assert.strictEqual(f.verb(['path', file, '--', 'true']).status, 0);
    const r = reusable(f);
    assert.strictEqual(r.status, 1, r.stdout);
    assert.match(r.stderr, /before the adopt/);
  } finally {
    f.end();
  }
});

test('An adopt whose trace cannot be read is refused and writes no ledger.', () => {
  const f = ranFull('true', 'green');
  try {
    const body = f.cli(['publish', '--root', f.root]).stdout;
    fs.rmSync(path.join(f.root, 'ledger.md'));
    fs.rmSync(f.traceFile);
    fs.mkdirSync(f.traceFile);
    const r = spawnDecided(process.execPath, [scopePath, 'adopt', '--root', f.root], { cwd: f.S, input: body, encoding: 'utf8' }, 'scope.js adopt');
    assert.strictEqual(r.status, 1, r.stdout);
    assert.match(r.stderr, /trace\.jsonl .*cannot be read|cannot read trace\.jsonl/);
    assert.doesNotMatch(r.stderr, /\n\s+at /, 'no stack trace');
    assert.strictEqual(fs.existsSync(path.join(f.root, 'ledger.md')), false);
  } finally {
    f.end();
  }
});

test('A trace removed after the adopt takes the boundary with it: the first full run made then is accepted.', () => {
  const f = ranFull('true', 'green');
  try {
    adopt(f);
    fs.rmSync(f.traceFile);
    assert.strictEqual(f.verb(['full']).status, 0);
    const r = reusable(f);
    assert.strictEqual(r.status, 0, r.stderr);
  } finally {
    f.end();
  }
});

test('Red evidence on an adopted run is closed by a pass made after the adopt, never by one from before it.', () => {
  const f = ranFull('false', 'red');
  try {
    const red = f.tip;
    f.verif('true');
    const closer = f.sh(f.S, ['rev-parse', 'HEAD']);
    assert.strictEqual(f.verb(['full']).status, 0);
    const evidence = () => f.cli(['red-evidence', '--root', f.root, '--branch', 'HEAD']).stdout;
    assert.match(evidence(), new RegExp(`^covered ${red} by ${closer}$`, 'm'));
    adopt(f);
    assert.match(evidence(), new RegExp(`^red ${red} `, 'm'));
    assert.strictEqual(f.verb(['full']).status, 0);
    assert.match(evidence(), new RegExp(`^covered ${red} by ${closer}$`, 'm'));
  } finally {
    f.end();
  }
});
