'use strict';

// Fixture repositories commit regardless of the maintainer's global git config: a global
// `commit.gpgsign` whose signer is unavailable would fail every fixture commit with status 128 (#780).
const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's ref-taking test forms, `test selector --since <ref>`, `test files --since <ref>`, and
// `test path --listed <ref> <file>… -- <command>`, and the refused `test path --since`: the changed-path set taken from a ref, what
// each records, and what each refuses (ADR 0259, ADR 0335, INV-0017).

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { testVerbFixture } = require('./scope-setup');
const { readTrace } = require('../plugin/lib/trace-log.js');

after(() => {
  end();
});

const { S, root, verif, sh, verb, lines, reset, traceFile, end } = testVerbFixture();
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
test('`path --since` is refused at any position, naming `test files --since` and `test path --listed`, with no record or tail.', () => {
  for (const argv of [
    ['path', '--since', base, '--', 'echo', 'RAN'],
    ['path', 'tests/new.test.js', '--since', base, '--', 'echo', 'RAN'],
    ['path', '--since', '--', 'echo', 'RAN'],
  ]) {
    reset();
    fs.rmSync(path.join(root, 'tails'), { recursive: true, force: true });
    r = verb(argv);
    assert.notEqual(r.status, 0, argv.join(' ') + ' is refused');
    assert.match(r.stderr, /--since is refused; list the files with `test files --since <ref>` and run `test path --listed <ref> <file>… -- <command>`/, argv.join(' ') + ': ' + r.stderr);
    assert.ok(!r.stdout.includes('RAN'), argv.join(' ') + ': nothing runs');
    assert.deepEqual(lines(), [], argv.join(' ') + ': nothing is recorded');
    assert.ok(!fs.existsSync(path.join(root, 'tails')), argv.join(' ') + ': no tail');
  }
  // A plain file run still holds no since.
  reset();
  assert.equal(verb(['path', 'tests/new.test.js', '--', 'true']).status, 0);
  assert.equal(lastRun().since, undefined, 'an explicit file run holds no since');
});

test('The usage lists the path forms, no `path --since` form, and no focused form.', () => {
  const usage = require('../plugin/lib/usage.js').usage();
  assert.doesNotMatch(usage, /test focused/);
  assert.doesNotMatch(usage, /test path --since/);
  assert.match(usage, /test path --listed <ref> <file>… -- <command>/);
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
    assert.equal(e.run, 'selector');
    assert.ok(e.files.includes('tests/gone.test.js'), 'the selector run names the deleted path');
    assert.equal(e.dir, '.', 'from the tree root');
    // From a subdirectory the command still runs at the tree root over root-relative paths.
    reset();
    r = verb(['selector', '--since', base], { cwd: path.join(S, 'lib') });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.includes('S<lib/committed.js>'), 'root-relative paths from a subdirectory: ' + r.stdout);
    assert.equal(lastRun().dir, '.');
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

// `test files --since <ref>` (ADR 0335): the changed test-path files that exist, one per line, cwd-relative, with no slot or record.
// A lock file under a test path is no test file, and stays off the listing.
const filesOut = (r) => r.stdout.split('\n').filter(Boolean).sort();
const withListing = (fn) => {
  write('tests/old.test.js', 'changed');
  write('tests/un tracked.test.js');
  write('tests/helper.js');
  write('tests/yarn.lock');
  write('lib/src.js', 'changed');
  try { fn(); } finally {
    sh(S, ['checkout', '--', 'tests/old.test.js']);
    for (const f of ['tests/un tracked.test.js', 'tests/helper.js', 'tests/yarn.lock', 'lib/src.js']) fs.rmSync(path.join(S, f), { force: true });
  }
};

test('`files --since` prints every existing changed test-path file, a helper included, from the root and a subdirectory, under `diff.relative`.', () => {
  withListing(() => {
    const want = ['tests/helper.js', 'tests/new.test.js', 'tests/old.test.js', 'tests/un tracked.test.js'];
    reset();
    r = verb(['files', '--since', base]);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(filesOut(r), want, 'committed, uncommitted, untracked, and a helper; no deleted test file and no source file');
    assert.deepEqual(lines(), [], 'a listing writes no record');
    sh(S, ['config', 'diff.relative', 'true']);
    sh(S, ['config', 'core.quotePath', 'true']);
    try {
      r = verb(['files', '--since', base], { cwd: path.join(S, 'lib') });
      assert.equal(r.status, 0, r.stderr);
      assert.deepEqual(filesOut(r), want.map((f) => '../' + f), 'cwd-relative from a subdirectory, whatever diff.relative says');
    } finally {
      sh(S, ['config', '--unset', 'diff.relative']);
      sh(S, ['config', '--unset', 'core.quotePath']);
    }
    // A ledger the run tree cannot read refuses every run, and leaves a listing alone.
    const ledger = path.join(path.dirname(path.dirname(S)), 'ledger.md');
    fs.chmodSync(ledger, 0o000);
    try {
      r = verb(['files', '--since', base]);
      assert.equal(r.status, 0, r.stderr);
      assert.deepEqual(filesOut(r), want, 'the listing reads no ledger');
    } finally {
      fs.chmodSync(ledger, 0o644);
    }
  });
});

test('`files --since` refuses each malformed call with empty stdout, and records nothing.', () => {
  const tree = sh(S, ['rev-parse', 'HEAD^{tree}']);
  for (const argv of [
    ['files'], ['files', '--since'], ['files', '--since', '--'], ['files', '--since', '-x'], ['files', '--since', ''],
    ['files', '--since', 'no-such-ref'], ['files', '--since', tree], ['files', '--since', base, 'extra'], ['files', 'extra', '--since', base],
  ]) {
    reset();
    r = verb(argv);
    assert.notEqual(r.status, 0, argv.join(' ') + ' is refused');
    assert.equal(r.stdout, '', argv.join(' ') + ': nothing on stdout');
    assert.match(r.stderr, /^test files: /, argv.join(' ') + ': ' + r.stderr);
    assert.deepEqual(lines(), [], argv.join(' ') + ': nothing is recorded');
  }
});

test('`files --since` refuses a listed path whose name holds a newline, with empty stdout and nothing recorded.', () => {
  const name = 'tests/a\nb.test.js';
  fs.writeFileSync(path.join(S, name), 'x');
  try {
    reset();
    r = verb(['files', '--since', base]);
    assert.notEqual(r.status, 0);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /^test files: .*newline/);
    assert.deepEqual(lines(), []);
  } finally {
    fs.rmSync(path.join(S, name), { force: true });
  }
});

test('`files --since` with no changed test file prints nothing and exits 0.', () => {
  write('lib/src.js', 'x');
  try {
    reset();
    r = verb(['files', '--since', 'HEAD']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, '');
  } finally {
    fs.rmSync(path.join(S, 'lib', 'src.js'), { force: true });
  }
});

// `test path --listed <ref> <file>… -- <command>` (ADR 0335): the command runs as given, and the record carries the `since` mark.
test('`path --listed` runs the command with nothing appended and records the files as given, marked with since.', () => {
  reset();
  r = verb(['path', '--listed', base, 'tests/new.test.js', '--', 'printf', 'P<%s>\\n', 'only']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.split('\n').filter(Boolean), ['P<only>'], 'no file is appended to the command');
  e = lastRun();
  assert.equal(e.run, 'path');
  assert.deepEqual(e.files, ['tests/new.test.js']);
  assert.equal(e.since, base);
});

test('`path --listed` refuses a bad ref, a misplaced or repeated mark, --since beside it, and every plain-form refusal, before any record.', () => {
  const tree = sh(S, ['rev-parse', 'HEAD^{tree}']);
  for (const [argv, msg] of [
    [['path', '--listed', '--', 'echo', 'RAN'], /--listed needs a ref/],
    [['path', '--listed', '', 'tests/new.test.js', '--', 'echo', 'RAN'], /--listed needs a ref/],
    [['path', '--listed', '-h', 'tests/new.test.js', '--', 'echo', 'RAN'], /starts with a dash/],
    [['path', '--listed', 'no-such-ref', 'tests/new.test.js', '--', 'echo', 'RAN'], /cannot resolve/],
    [['path', '--listed', tree, 'tests/new.test.js', '--', 'echo', 'RAN'], /cannot resolve/],
    [['path', 'tests/new.test.js', '--listed', base, '--', 'echo', 'RAN'], /--listed stands first/],
    [['path', '--listed', base, '--listed', base, 'tests/new.test.js', '--', 'echo', 'RAN'], /--listed stands first/],
    [['path', '--listed', base, '--since', base, '--', 'echo', 'RAN'], /--listed takes no --since/],
    [['path', '--listed', base, '--', 'echo', 'RAN'], /needs at least one test file/],
    [['path', '--listed', base, '', '--', 'echo', 'RAN'], /empty file argument/],
    [['path', '--listed', base, 'tests/new.test.js', 'echo', 'RAN'], /needs `--`/],
    [['path', '--listed', base, 'tests/new.test.js', '--'], /needs a command/],
  ]) {
    reset();
    r = verb(argv);
    assert.notEqual(r.status, 0, argv.join(' ') + ' is refused');
    assert.match(r.stderr, msg, argv.join(' ') + ': ' + r.stderr);
    assert.ok(!r.stdout.includes('RAN') && !r.stdout.includes('usage:'), argv.join(' ') + ': nothing runs');
    assert.deepEqual(lines(), [], argv.join(' ') + ': nothing is recorded');
  }
});
