'use strict';

// Fixture repositories commit regardless of the maintainer's global git config: a global
// `commit.gpgsign` whose signer is unavailable would fail every fixture commit with status 128 (#780).
const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `test path --since <ref> -- <command>`: the changed-path set taken from a ref, what it
// records, and what it refuses (ADR 0259, INV-0017).

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { testVerbFixture } = require('./scope-setup');
const { readTrace, decodePaths } = require('../plugin/lib/trace-log.js');

after(() => {
  end();
});

const { S, verif, sh, verb, lines, reset, traceFile, end } = testVerbFixture();
const write = (rel, text = 'x') => {
  fs.mkdirSync(path.dirname(path.join(S, rel)), { recursive: true });
  fs.writeFileSync(path.join(S, rel), text);
};
const lastRun = () => readTrace(fs.readFileSync(traceFile, 'utf8')).filter((e) => e.kind === 'run').pop();
verif('echo FULLRAN');
write('.gitignore', 'ignored.txt\n');
write('lib/old.js');
write('tests/old.test.js');
write('tests/gone.test.js');
sh(S, ['add', '-A']);
sh(S, ['commit', '-q', '-m', 'base']);
const base = sh(S, ['rev-parse', 'HEAD']);
// A committed change, a test file deleted, an uncommitted tracked change, an untracked file, and an ignored one.
write('lib/committed.js');
write('tests/new.test.js');
fs.rmSync(path.join(S, 'tests', 'gone.test.js'));
sh(S, ['add', '-A']);
sh(S, ['commit', '-q', '-m', 'slice']);
write('lib/old.js', 'changed');
write('lib/un tracked.js');
write('lib/ünï.js');
write('ignored.txt');

let r, e;
test('From a subdirectory, and with `diff.relative=true`, `path --since` finds the same tree-root-relative test file.', () => {
  sh(S, ['config', 'diff.relative', 'true']);
  sh(S, ['config', 'core.quotePath', 'true']);
  reset();
  r = verb(['path', '--since', base, '--', 'printf', 'P<%s>\\n'], { cwd: path.join(S, 'lib') });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.split('\n').filter(Boolean), ['P<../tests/new.test.js>'], 'a subdirectory caller under diff.relative gets the same root-relative set');
  assert.deepEqual(decodePaths(lastRun().fields[4]), ['../tests/new.test.js'], 'and records it as the cwd reaches it');
  sh(S, ['config', '--unset', 'diff.relative']);
  sh(S, ['config', '--unset', 'core.quotePath']);
});

test('`path --since` runs over the changed test-path files that exist, appended to the command, and records them.', () => {
  reset();
  r = verb(['path', '--since', base, '--', 'printf', 'P<%s>\\n']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.split('\n').filter(Boolean), ['P<tests/new.test.js>'], 'only the existing changed test file reaches the command');
  e = lastRun();
  assert.equal(e.fields[0], 'path');
  assert.deepEqual(decodePaths(e.fields[4]), ['tests/new.test.js'], 'the path run names the test file, not the deleted one');
  assert.equal(e.fields[7], '.', 'from the tree root');
  assert.ok(e.fields.slice(9).includes(`since=${base}`), 'the line ends in a since= field, so the carry counts it as naming no file');
  reset();
  assert.equal(verb(['path', 'tests/new.test.js', '--', 'true']).status, 0);
  assert.ok(!lastRun().fields.slice(9).some((f) => f.startsWith('since=')), 'an explicit file run carries no since= field');
  // From a subdirectory the command gets the file as the cwd reaches it, and the run records that spelling and the directory.
  reset();
  r = verb(['path', '--since', base, '--', 'printf', 'P<%s>\\n'], { cwd: path.join(S, 'lib') });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.split('\n').filter(Boolean), ['P<../tests/new.test.js>'], 'the path is reachable from the cwd');
  assert.equal(lastRun().fields[7], 'lib');
});

test('`path --since` leaves a lock file under a test path off the command: only the test file is appended.', () => {
  reset();
  write('tests/yarn.lock');
  r = verb(['path', '--since', base, '--', 'printf', 'P<%s>\\n']);
  fs.rmSync(path.join(S, 'tests', 'yarn.lock'));
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.split('\n').filter(Boolean), ['P<tests/new.test.js>']);
});

test('Each refusal exits nonzero with its own message, runs nothing, and records nothing.', () => {
  const refusals = [
    [['path', '--since', base, 'tests/new.test.js', '--', 'echo', 'RAN'], /--since takes no paths/],
    [['path', 'tests/new.test.js', '--since', base, '--', 'echo', 'RAN'], /--since takes no paths/],
    [['path', '--since', '--', 'echo', 'RAN'], /--since needs a ref/],
    [['path', '--since', '-x', '--', 'echo', 'RAN'], /starts with a dash/],
    [['path', '--since', 'no-such-ref', '--', 'echo', 'RAN'], /cannot resolve/],
    [['path', '--since', 'HEAD~5000', '--', 'echo', 'RAN'], /cannot resolve/],
  ];
  for (const [argv, msg] of refusals) {
    reset();
    r = verb(argv);
    assert.notEqual(r.status, 0, argv.join(' ') + ' is refused');
    assert.match(r.stderr, msg, argv.join(' ') + ': ' + r.stderr);
    assert.ok(!/FULLRAN|F<|RAN/.test(r.stdout), argv.join(' ') + ': nothing runs');
    assert.deepEqual(lines(), [], argv.join(' ') + ': nothing is recorded');
  }
  // A set with no test file is refused, never run as the full command.
  sh(S, ['add', '-A']);
  sh(S, ['commit', '-q', '-m', 'all']);
  const tip = sh(S, ['rev-parse', 'HEAD']);
  write('lib/only-code.js');
  reset();
  r = verb(['path', '--since', tip, '--', 'echo', 'RAN']);
  assert.notEqual(r.status, 0, 'a path set with no test file is refused');
  assert.match(r.stderr, /no test file changed since/);
  assert.ok(!r.stdout.includes('RAN'));
  assert.deepEqual(lines(), []);
});

test('The usage lists the path forms and no focused form.', () => {
  const usage = require('../plugin/lib/usage.js').usage();
  assert.doesNotMatch(usage, /test focused/);
  assert.match(usage, /test path --since <ref> -- <command>/);
});

// `test selector --since <ref>` (ADR 0313): the declared complete selector's own command over every changed path.
const SELECTOR_DOC = '# V\n\n```sh\necho FULLRAN\n```\n\n## Complete selector\n\n```sh\nprintf \'S<%s>\\n\' {paths}\n```\n\n- `tools/select.js`\n';
const verifRel = 'docs/agents/verification.md';

test('`selector --since` runs the declared selector over every changed path, a deleted one included, and records a selector run.', () => {
  reset();
  write(verifRel, SELECTOR_DOC);
  try {
    r = verb(['selector', '--since', base]);
    assert.equal(r.status, 0, r.stderr);
    const got = r.stdout.split('\n').filter(Boolean);
    assert.ok(got.includes('S<tests/gone.test.js>') && got.includes('S<lib/committed.js>') && got.includes('S<lib/old.js>'), 'the command got every changed path: ' + got.join(' '));
    assert.ok(!got.some((l) => l.includes('ignored.txt')), 'an ignored file is no changed path');
    e = lastRun();
    assert.equal(e.fields[0], 'selector');
    assert.ok(decodePaths(e.fields[4]).includes('tests/gone.test.js'), 'the selector run names the deleted path');
    assert.equal(e.fields[7], '.', 'from the tree root');
    // From a subdirectory the command still runs at the tree root over root-relative paths.
    reset();
    r = verb(['selector', '--since', base], { cwd: path.join(S, 'lib') });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.includes('S<lib/committed.js>'), 'root-relative paths from a subdirectory: ' + r.stdout);
    assert.equal(lastRun().fields[7], '.');
  } finally {
    sh(S, ['checkout', '--', verifRel]);
  }
});

test('`selector` refuses a repository that declares no selector, a selector command with no {paths}, no `--since`, and a ref that names no commit, running nothing.', () => {
  const cases = [
    [null, ['selector', '--since', base], /declares no complete selector/],
    [SELECTOR_DOC.replace(' {paths}', ''), ['selector', '--since', base], /no command with \{paths\}/],
    [SELECTOR_DOC, ['selector'], /needs --since <ref>/],
    [SELECTOR_DOC, ['selector', '--since', 'no-such-ref'], /cannot resolve/],
    [SELECTOR_DOC, ['selector', '--since', base, 'tests/new.test.js'], /takes no paths/],
  ];
  for (const [doc, argv, msg] of cases) {
    reset();
    if (doc !== null) write(verifRel, doc);
    try {
      r = verb(argv);
      assert.notEqual(r.status, 0, argv.join(' ') + ' is refused');
      assert.match(r.stderr, msg, argv.join(' ') + ': ' + r.stderr);
      assert.ok(!/S<|FULLRAN/.test(r.stdout), argv.join(' ') + ': nothing runs');
      assert.deepEqual(lines(), [], argv.join(' ') + ': nothing is recorded');
    } finally {
      sh(S, ['checkout', '--', verifRel]);
    }
  }
});

test('The usage lists the selector form.', () => {
  assert.match(require('../plugin/lib/usage.js').usage(), /test selector --since <ref>/);
});
