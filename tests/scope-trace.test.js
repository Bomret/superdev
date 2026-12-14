'use strict';

// Suite for plugin/scripts/scope.js's run trace (ADR 0117): the ledger events every writing verb appends, the
// single writer `appendTrace`, and the `trace` reader. The shared init payload comes from tests/scope-setup.js;
// the suite runs in a temporary directory of its own.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { assertSpawnDecided } = require('./spawn-verdict');
const { sliceJson, scopePath, run, writeDod } = require('./scope-setup');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-trace-'));
after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

test('run trace (ADR 0117): ledger events, the single writer, and the reader.', async () => {
  const { appendTrace } = require(scopePath);
  const { spawnSync } = require('node:child_process');
  const root = path.join(dir, '.superdev', 'scopes', 'demo');
  const traceFile = path.join(root, 'trace.log');
  const lines = () => (fs.existsSync(traceFile) ? fs.readFileSync(traceFile, 'utf8').split('\n').filter(Boolean) : []);
  const quiet = (argv, stdin) => {
    const orig = console.log;
    console.log = () => {};
    try {
      run(argv, dir, stdin || '');
      return true;
    } catch (e) {
      if (e.isRefusal) return false;
      throw e;
    } finally {
      console.log = orig;
    }
  };

  writeDod(root);
  assert.ok(quiet(['init', 'feat/demo', 'implementing'], sliceJson), 'init');
  assert.equal(lines().length, 1, 'init appends one ledger line');
  assert.match(lines()[0], /^\d{4}-\d\d-\d\dT[\d:.]+Z scope main ledger init feat\/demo implementing$/, 'ledger line shape');
  assert.ok(quiet(['slice', '01', 'merged', '--root', root]), 'slice');
  assert.equal(lines().length, 2, 'slice appends one line');
  assert.match(lines()[1], / 01 main ledger slice 01 merged$/, 'slice line names its slice');
  assert.ok(quiet(['stage', 'set', 'reviewed', '--root', root]), 'stage forward');
  assert.equal(lines().length, 3);
  assert.ok(!quiet(['stage', 'set', 'implementing', '--root', root]), 'backward stage refused');
  assert.ok(!quiet(['slice', '99', 'merged', '--root', root]), 'unknown slice refused');
  assert.equal(lines().length, 3, 'a refused verb appends no line');
  assert.ok(quiet(['unresolved', 'add', 'secret-token-123', '--root', root]));
  assert.equal(lines().length, 4);
  assert.ok(!lines()[3].includes('secret-token-123'), 'bullet text stays out of the trace');
  assert.ok(quiet(['get', 'stage', '--root', root]));
  assert.equal(lines().length, 4, 'a read verb appends no line');

  // Every other writing verb appends exactly one ledger line; bullet text never reaches the trace.
  const adoptRoot = path.join(dir, 'elsewhere', 'demo');
  const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, encoding: 'utf8' });
  git('init', '-q');
  git('commit', '-q', '--allow-empty', '-m', 'x');
  git('branch', 'prototype/x');
  const protoRemote = path.join(dir, 'proto-remote.git');
  git('init', '-q', '--bare', protoRemote);
  const writers1 = [
    [['base', 'set', 'HEAD'], / ledger base set HEAD$/],
    [['suite', 'set', 'green', 'HEAD'], / ledger suite set green HEAD$/],
    [['deploy', 'set', 'prod', 'pending'], / ledger deploy set prod pending$/],
    [['docs', 'set', 'inline'], / ledger docs set inline$/],
    [['docs', 'clear'], / ledger docs clear$/],
    [['pr', 'set', '12'], / ledger pr set 12$/],
    [['pr', 'clear'], / ledger pr clear$/],
    [['reviewed', 'set', '--branch', 'HEAD'], / ledger reviewed set [0-9a-f]{40} [0-9a-f]{64}$/],
    [['reviewed', 'clear'], / ledger reviewed clear$/],
    [['degraded', 'add', 'secret-token-123'], / ledger degraded add$/],
    [['degraded', 'add-denial', 'secret-token-123'], / ledger degraded add-denial$/],
    [['degraded', 'reset-denials', 'secret-token-123'], / ledger degraded reset-denials$/],
    [['deferred', 'add', 'secret-token-123'], / ledger deferred add$/],
    [['deferred', 'resolve', 'secret-token-123'], / ledger deferred resolve$/],
    [['minors', 'add', '01'], / ledger minors add$/],
    [['minors', 'clear'], / ledger minors clear$/],
  ];
  for (const [argv, shape] of writers1) {
    const n = lines().length;
    assert.ok(quiet([...argv, '--root', root]), argv.join(' ') + ' succeeds');
    assert.equal(lines().length, n + 1, argv.join(' ') + ' appends one line');
    assert.match(lines()[n], shape, argv.join(' ') + ' line shape');
    assert.ok(!lines()[n].includes('secret-token-123'), argv.join(' ') + ' keeps bullet text out');
  }
  // Every ledger-writing verb the usage text lists is driven against a fresh run root and appends one
  // `ledger <verb> …` line: a verb added to the usage text with no driver here, or one that stops tracing, fails.
  {
    const usageText = require('../plugin/lib/usage.js').usage();
    const readOnly = new Set(['get', 'state', 'trace', 'publish', 'status', 'root', 'staging', 'dod-line', 'dod-tags', 'dod-check', 'dod-own', 'dod-merge', 'ci', 'section', 'tier', 'dod-open', 'contained', 'branch', 'checkout', 'lock', 'route', 'denial', 'consent', 'red-evidence', 'collisions', 'citations', 'source-set', 'push', 'run-state', 'test', 'prepare', 'config',
      'candidates', 'siblings',
      // discard removes the run trace with the ledger, so it leaves no line to append to (ADR 0208).
      'discard',
      // abandon inventory writes nothing (ADR 0288).
      'abandon',
      // conduct writes the conductor's record under .superdev/conduct/, no run root, so it has no trace to append to (ADR 0303).
      'conduct',
      // afk writes the afk record under .superdev/afk/, no run root, so it has no trace to append to (ADR 0306).
      'afk',
      // prerun writes the pre-run lock under .superdev/locks/, no run root, so it has no trace to append to (ADR 0322).
      'prerun',
      // gate decides from stdin and writes nothing (ADR 0305).
      'gate',
      // design names and moves a design page under .superdev/design/, no run root, so it has no trace to append to.
      'design']);
    const readOnlySub = /^\s+(deploy get|suite reusable|base resolve|reviewed check|covered check)\b/;
    const usageVerbs = new Set(usageText.split('\n').slice(1)
      .filter((l) => /^ {2}[^-\s]/.test(l) && !readOnlySub.test(l))
      .map((l) => l.trim().split(/\s+/)[0])
      .filter((v) => !readOnly.has(v)));
    assert.ok(usageVerbs.size >= 12, 'usage text yields the writing verbs: ' + [...usageVerbs].join(','));
    const drivers = {
      init: ['init', 'feat/g-init', 'implementing'],
      stage: ['stage', 'set', 'reviewed'],
      slice: ['slice', '01', 'merged'],
      step: ['step', 'set', 'review'],
      degraded: ['degraded', 'add', 'x'],
      unresolved: ['unresolved', 'add', 'x'],
      deferred: ['deferred', 'add', 'x'],
      related: ['related', 'add', 'x'],
      minors: ['minors', 'add', '01'],
      docs: ['docs', 'set', 'inline'],
      pr: ['pr', 'set', '12'],
      reviewed: ['reviewed', 'set', '--branch', 'HEAD'],
      covered: ['covered', 'set', '--branch', 'prototype/x'],
      deploy: ['deploy', 'set', 'prod', 'pending'],
      suite: ['suite', 'set', 'green', 'HEAD'],
      base: ['base', 'set', 'HEAD'],
      adopt: ['adopt'],
      prototype: ['prototype', 'push', '--remote', protoRemote, 'prototype/x'],
    };
    const traceOf = (r) => (fs.existsSync(path.join(r, 'trace.log')) ? fs.readFileSync(path.join(r, 'trace.log'), 'utf8').split('\n').filter(Boolean) : []);
    for (const v of usageVerbs) {
      // `open` traces the `init` and the `step set plan` it makes, the lines the pane starts `plan` from.
      if (v === 'open') {
        const oRoot = path.join(dir, '.superdev', 'scopes', 'g-open');
        assert.ok(quiet(['open', 'feat/g-open', '--base', 'HEAD']), 'open succeeds');
        assert.deepEqual(traceOf(oRoot).map((l) => l.replace(/^\S+ scope main /, '')), ['ledger init feat/g-open planned', 'ledger step set plan'], 'open traces the init and the step it makes');
        continue;
      }
      assert.ok(drivers[v], `usage lists writing verb "${v}" with no driver in this guard`);
      const gRoot = path.join(dir, '.superdev', 'scopes', 'g-' + v);
      let target = gRoot;
      let argv = [...drivers[v], '--root', gRoot];
      let stdin;
      writeDod(gRoot);
      if (v === 'init') argv = drivers.init, stdin = sliceJson;
      else {
        assert.ok(quiet(['init', 'feat/g-' + v, 'implementing'], sliceJson), v + ' fixture init');
        if (v === 'adopt') {
          target = path.join(dir, 'elsewhere', 'g-adopt');
          writeDod(target);
          argv = ['adopt', '--root', target];
          stdin = require(scopePath).publishText(gRoot);
        }
      }
      const n = traceOf(target).length;
      assert.ok(quiet(argv, stdin), `${v} succeeds`);
      const added = traceOf(target).slice(n);
      assert.equal(added.length, 1, `${v} appends one trace line`);
      assert.match(added[0], new RegExp(` ledger ${v}( |$)`), `${v} traces a ledger ${v} event`);
    }
  }
  {
    const n = lines().length;
    assert.ok(!quiet(['deferred', 'resolve', 'no-such-bullet', '--root', root]), 'a resolve matching nothing is refused');
    assert.equal(lines().length, n, 'a refused resolve appends no line');
  }
  // No-op clears: clearing absent headers must not trace a line (RED test for finding 1).
  // Create a fresh root for the no-op clear test since root already has unresolved/docs/pr from above
  const noopRoot = path.join(dir, '.superdev', 'scopes', 'noop');
  writeDod(noopRoot);
  assert.ok(quiet(['init', 'feat/noop', 'implementing'], sliceJson), 'init for noop root');
  const noop = lines().length;
  assert.ok(quiet(['unresolved', 'clear', '--root', noopRoot]), 'unresolved clear when absent succeeds');
  assert.equal(lines().length, noop, 'unresolved clear on absent header traces no line');
  assert.ok(quiet(['docs', 'clear', '--root', noopRoot]), 'docs clear when absent succeeds');
  assert.equal(lines().length, noop, 'docs clear on absent header traces no line');
  assert.ok(quiet(['pr', 'clear', '--root', noopRoot]), 'pr clear when absent succeeds');
  assert.equal(lines().length, noop, 'pr clear on absent header traces no line');
  const n0 = lines().length;
  writeDod(adoptRoot);
  assert.ok(quiet(['adopt', '--root', adoptRoot], require(scopePath).publishText(root)), 'adopt');
  assert.equal(fs.readFileSync(path.join(adoptRoot, 'trace.log'), 'utf8').split('\n').filter(Boolean).length, 1, 'adopt appends one line');
  assert.equal(lines().length, n0, 'adopt traces into the adopted root only');
  // An absent or empty field keeps its position.
  appendTrace(root, { slice: '', kind: 'note', fields: [undefined, ''] });
  assert.match(lines()[lines().length - 1], /^\S+ scope main note - -$/, 'placeholder fields');
  fs.writeFileSync(traceFile, lines().slice(0, 4).join('\n') + '\n');

  // Escaping: control characters never start a new line.
  const before = lines().length;
  appendTrace(root, { slice: '01', kind: 'edit', fields: ['impl', 'a\nb\rc\td\u2028e f'] });
  assert.equal(lines().length, before + 1, 'one new line');
  assert.ok(lines()[before].endsWith('edit impl a\\nb\\rc\\td\\u2028e\\x20f'), 'escaped: ' + lines()[before]);

  // Concurrent writers leave every line whole.
  const N = 8;
  const writers = [];
  const writer = `require(${JSON.stringify(scopePath)}).appendTrace(${JSON.stringify(root)}, {kind:'note', fields:['x'.repeat(5000)]})`;
  const procs = [];
  for (let i = 0; i < N; i++) procs.push(require('node:child_process').spawn(process.execPath, ['-e', writer]));
  for (const p of procs) writers.push(new Promise((res) => p.on('exit', res)));
  await Promise.all(writers);
  const notes = lines().filter((l) => / note /.test(l));
  assert.equal(notes.length, N, 'every concurrent line landed');
  assert.ok(notes.every((l) => /^\S+ scope main note x{5000}$/.test(l)), 'no line torn or interleaved');

  // Reader.
  const out = spawnSync(process.execPath, [scopePath, 'trace', '--root', root], { encoding: 'utf8', timeout: 20000 });
  assertSpawnDecided(out, 'trace');
  assert.equal(out.status, 0);
  const printed = out.stdout.split('\n').filter(Boolean);
  assert.equal(printed.length, lines().length, 'trace prints every line');
  assert.match(printed[0], / ledger init /, 'oldest first');
  const one = spawnSync(process.execPath, [scopePath, 'trace', '--slice', '01', '--root', root], { encoding: 'utf8', timeout: 20000 });
  assertSpawnDecided(one, 'trace --slice');
  assert.ok(one.stdout.split('\n').filter(Boolean).every((l) => l.split(' ')[1] === '01'), '--slice 01 prints only 01');
  assert.ok(one.stdout.includes('ledger slice 01 merged'));
  const none = spawnSync(process.execPath, [scopePath, 'trace', '--slice', '99', '--root', root], { encoding: 'utf8', timeout: 20000 });
  assertSpawnDecided(none, 'trace --slice none');
  assert.match(none.stdout.trim(), /^no match: the filter matched no line of this run's trace$/, 'a slice with no lines on a non-empty trace says the filter matched nothing');
  for (const content of [null, '']) {
    const empty = path.join(dir, 'empty' + content);
    fs.mkdirSync(empty, { recursive: true });
    if (content !== null) fs.writeFileSync(path.join(empty, 'trace.log'), content);
    const r2 = spawnSync(process.execPath, [scopePath, 'trace', '--root', empty], { encoding: 'utf8', timeout: 20000 });
    assertSpawnDecided(r2, 'trace empty');
    assert.equal(r2.status, 0, 'no trace exits 0');
    assert.match(r2.stdout.trim(), /^no trace/, 'one no-trace line');
  }
  // No verb takes a caller-chosen event.
  assert.ok(!quiet(['event', 'edit', 'x', '--root', root]), 'no verb appends a caller-chosen event');
  assert.equal(lines().length, before + 1 + N, 'and the trace is unchanged');
});

// The one spawned `scope.js test focused` case in scope-test-verb-record.test.js shows the verb writes this field.
test('A focused run\'s path set reads back whole through the trace\'s own writer and reader, for any path (ADR 0175).', () => {
  const { encodePaths, decodePaths, appendTrace, readTrace } = require('../plugin/lib/trace-log.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-trace-paths-'));
  try {
    const last = () => readTrace(fs.readFileSync(path.join(dir, 'trace.log'), 'utf8')).filter((e) => e.kind === 'run').pop();
    for (const set of [['a b.ts', 'c.ts'], ['x,y.ts', 'z.ts'], ['-lead.ts'], ['-'], ['café.ts', '100%.ts', 'back\\slash.ts', 'p%2Cq.ts']]) {
      assert.ok(appendTrace(dir, { slice: '01', kind: 'run', fields: ['focused', 'pass', 'abc', 'clean', encodePaths(set)] }));
      assert.deepEqual(decodePaths(last().fields[4]), set, `the set reads back whole: ${JSON.stringify(set)}`);
    }
    assert.deepEqual(decodePaths('-'), [], 'a line with no path set reads an empty set');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('A run line\'s trailing arguments field reads back whole through the trace\'s own writer and reader, for any argument list, and a line written without the field reads no arguments (`decodeArgs` of the absent field and of `-`).', () => {
  const { encodeArgs, decodeArgs, appendTrace, readTrace } = require('../plugin/lib/trace-log.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-trace-args-'));
  try {
    const last = () => readTrace(fs.readFileSync(path.join(dir, 'trace.log'), 'utf8')).filter((e) => e.kind === 'run').pop();
    for (const args of [['a b', 'c'], ['x,y', 'z'], ['--grep', 'a'], ['-'], ['100%', 'p%2Cq'], ['back\\slash', 'café'], [], [''], ['', ''], ['a', '']]) {
      assert.ok(appendTrace(dir, { slice: '01', kind: 'run', fields: ['path', 'pass', 'abc', 'clean', 'a.test.js', '-', encodeArgs(args)] }));
      assert.deepEqual(decodeArgs(last().fields[6]), args, `the arguments read back whole: ${JSON.stringify(args)}`);
    }
    assert.ok(appendTrace(dir, { slice: '01', kind: 'run', fields: ['path', 'pass', 'abc', 'clean', 'a.test.js'] }));
    assert.deepEqual(decodeArgs(last().fields[6]), [], 'a line in the layout without the field reads no arguments');
    assert.ok(appendTrace(dir, { slice: '01', kind: 'run', fields: ['path', 'pass', 'abc', 'clean', 'a.test.js', '12'] }));
    assert.deepEqual(decodeArgs(last().fields[6]), [], 'a line that ends at its duration reads no arguments');
    assert.notEqual(encodeArgs(['--a']), encodeArgs(['--b']), 'arguments that differ encode differently');
    assert.notEqual(encodeArgs(['']), encodeArgs([]), 'one empty argument encodes apart from no arguments');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Every mtime is set into the past with `utimes` and read back through `stat`; no wall-clock ceiling (ADR 0086).
test('Each trace line refreshes its run\'s lock (ADR 0220, INV-0186): the lock\'s timestamp moves to now, its bytes stay, and the refresh creates nothing, follows no symlink, touches no other run root, and never changes the append\'s result.', () => {
  const { appendTrace } = require('../plugin/lib/trace-log.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-trace-lock-'));
  const past = (Date.now() - 2 * 60 * 60 * 1000) / 1000;
  const mtime = (p) => fs.lstatSync(p).mtimeMs;
  const aged = (p) => { fs.utimesSync(p, past, past); return mtime(p); };
  const root = (name) => { const r = path.join(dir, '.superdev', 'scopes', name); fs.mkdirSync(r, { recursive: true }); return r; };
  const event = { slice: '01', kind: 'edit', fields: ['impl', 'a.js'] };
  try {
    // A regular lock: its timestamp moves to now and its bytes stay. Another run root's lock stays as it was.
    const a = root('a');
    const b = root('b');
    const lockA = path.join(a, 'run.lock');
    const lockB = path.join(b, 'run.lock');
    const bytes = Buffer.from('plan 081fc1cfad64\né\x00tail');
    fs.writeFileSync(lockA, bytes);
    fs.writeFileSync(lockB, 'other');
    const beforeA = aged(lockA);
    const beforeB = aged(lockB);
    assert.strictEqual(appendTrace(a, event), true, 'the line is written');
    assert.ok(mtime(lockA) > beforeA + 60 * 60 * 1000, 'the trace line refreshes the lock');
    assert.ok(fs.statSync(lockA).atimeMs > beforeA + 60 * 60 * 1000, 'the atime moves too');
    assert.ok(fs.readFileSync(lockA).equals(bytes), 'the lock bytes are identical after a refresh');
    assert.strictEqual(mtime(lockB), beforeB, 'a line for one run root refreshes no other run root\'s lock');

    // No lock: none is created.
    const c = root('c');
    assert.strictEqual(appendTrace(c, event), true, 'the line is written without a lock');
    assert.ok(!fs.existsSync(path.join(c, 'run.lock')), 'a trace write never creates a lock');

    // A symlinked lock: the link's target keeps its timestamp.
    const d = root('d');
    const target = path.join(dir, 'target.lock');
    fs.writeFileSync(target, 'target');
    const beforeTarget = aged(target);
    fs.symlinkSync(target, path.join(d, 'run.lock'));
    assert.strictEqual(appendTrace(d, event), true, 'the line is written beside a symlinked lock');
    assert.strictEqual(mtime(target), beforeTarget, 'a symlinked lock\'s target stays as it was');
    assert.strictEqual(fs.readFileSync(target, 'utf8'), 'target', 'and its content too');

    // A lock that is a directory: left as it is, and the line still counts as written.
    const e = root('e');
    const lockDir = path.join(e, 'run.lock');
    fs.mkdirSync(lockDir);
    const beforeDir = aged(lockDir);
    assert.strictEqual(appendTrace(e, event), true, 'the line is written beside a directory lock');
    assert.strictEqual(mtime(lockDir), beforeDir, 'a directory lock is left as it is');

    // A trace append that fails refreshes nothing: the trace file is a directory here.
    const f = root('f');
    const lockF = path.join(f, 'run.lock');
    fs.writeFileSync(lockF, 'x');
    fs.mkdirSync(path.join(f, 'trace.log'));
    const beforeF = aged(lockF);
    assert.strictEqual(appendTrace(f, event), false, 'the failed append reports itself');
    assert.strictEqual(mtime(lockF), beforeF, 'a failed append refreshes no lock');

    // A run root a discard or wrap-up emptied away: the write leaves no file behind.
    const gone = path.join(dir, '.superdev', 'scopes', 'gone');
    assert.strictEqual(appendTrace(gone, event), false, 'no line lands in a removed run root');
    assert.ok(!fs.existsSync(gone), 'and no file or directory is left behind');

    // A scope.js verb that appends a trace line refreshes the lock through the same writer.
    const g = path.join(dir, '.superdev', 'scopes', 'demo');
    writeDod(g);
    const out = require('node:child_process').spawnSync(process.execPath, [scopePath, 'init', 'feat/demo', 'implementing'], { cwd: dir, input: sliceJson, encoding: 'utf8', timeout: 20000 });
    assertSpawnDecided(out, 'scope.js init');
    assert.strictEqual(out.status, 0, out.stderr);
    const lockG = path.join(g, 'run.lock');
    fs.writeFileSync(lockG, 'implement');
    const beforeG = aged(lockG);
    const verb = require('node:child_process').spawnSync(process.execPath, [scopePath, 'step', 'set', 'implement', '--root', g], { cwd: dir, encoding: 'utf8', timeout: 20000 });
    assertSpawnDecided(verb, 'scope.js step set');
    assert.strictEqual(verb.status, 0, verb.stderr);
    assert.ok(mtime(lockG) > beforeG + 60 * 60 * 1000, 'a ledger verb\'s trace line refreshes the lock');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('trace filters (ADR 0261): --kind, --last, and --slice combine as AND, every printed line byte-identical to the recorded one; older releases\' lines read; a malformed flag is refused naming it.', () => {
  const { call } = require('./scope-setup');
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-trace-filters-')));
  try {
    const root = path.join(dir, '.superdev', 'scopes', 'demo');
    fs.mkdirSync(root, { recursive: true });
    const L = [
      '2026-11-19T10:00:01.000Z 01 main dispatch superdev:implementer tu1 build',
      '2026-11-19T10:00:02.000Z 01 a1 run path pass abc clean t.test.js 12 node\\x20t.test.js',
      '2026-11-19T10:00:03.000Z 01 main fail-to-pass a..b fail-to-pass control=0,put-back=1 node\\x20t.test.js',
      '2026-11-19T10:00:04.000Z 01 main verdict 01 approved',
      '2026-11-19T10:00:05.000Z scope main revert x.js',
      '2026-11-19T10:00:06.000Z 02 main dispatch superdev:implementer tu2 build -',
      '2026-11-19T10:00:07.000Z 01 main fail-to-pass b..c pass-to-pass control=0,put-back=0 node\\x20u.test.js',
    ];
    fs.writeFileSync(path.join(root, 'trace.log'), L.join('\n') + '\n');
    const before = fs.readFileSync(path.join(root, 'trace.log'));
    const ok = (argv) => { const r = call([...argv, '--root', root], '', dir); assert.ok(r.ok, r.err); return r.out; };
    assert.equal(ok(['trace', '--kind', 'fail-to-pass,run', '--last', '2']), [L[2], L[6]].join('\n'), '--last applies after --kind, lines byte-identical');
    assert.equal(ok(['trace', '--kind', 'fail-to-pass,run', '--slice', '01']), [L[1], L[2], L[6]].join('\n'), '--kind and --slice combine as AND');
    assert.equal(ok(['trace', '--kind', 'verdict,revert']), [L[3], L[4]].join('\n'), 'the legacy kinds are accepted and older lines read');
    assert.equal(ok(['trace']), L.join('\n'), 'a trace holding older-release lines reads whole');
    assert.equal(ok(['trace', '--kind', 'tamper']), "no match: the filter matched no line of this run's trace", 'a filter matching nothing says so');
    const refused = (argv, flag) => {
      const r = call([...argv, '--root', root], '', dir);
      assert.ok(!r.ok, argv.join(' ') + ' is refused');
      assert.ok(r.err.includes(flag), `${argv.join(' ')}: the refusal names ${flag}: ${r.err}`);
      return r.err;
    };
    assert.match(refused(['trace', '--kind', 'bogus'], '--kind'), /edit, run, run-start, ledger/, 'an unknown kind names the known kinds');
    for (const v of ['0', '-1', 'x', '1.5']) refused(['trace', '--last', v], '--last');
    refused(['trace', '--last'], '--last');
    refused(['trace', '--kind'], '--kind');
    refused(['trace', '--slice', '--kind', 'edit'], '--slice');
    refused(['trace', '--window', 'x'], '--window');
    for (const verb of ['windows', 'untraced']) assert.match(refused([verb, '--slice', '01'], verb), /unknown verb/, `${verb} is an unknown verb`);
    assert.deepEqual(fs.readFileSync(path.join(root, 'trace.log')), before, 'no filter changes the trace');
    assert.deepEqual(fs.readdirSync(root).sort(), ['trace.log'], 'and no filter writes a ledger or a digest');
    const empty = path.join(dir, 'empty');
    fs.mkdirSync(empty);
    fs.writeFileSync(path.join(empty, 'trace.log'), '');
    const e = call(['trace', '--kind', 'edit', '--root', empty], '', dir);
    assert.ok(e.ok, e.err);
    assert.equal(e.out, 'no trace: this run has recorded no events', 'an empty trace still prints the no-events line under a filter');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
