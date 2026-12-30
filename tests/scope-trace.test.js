'use strict';

// Suite for plugin/scripts/scope.js's run trace (ADR 0117): `<run-root>/trace.jsonl`, the `step` records the step verbs append,
// the single writer `appendTrace`, the `trace` reader and its filters, and the lines every reader skips. The shared init payload
// comes from tests/scope-setup.js; the suite runs in temporary directories of its own.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, spawn } = require('node:child_process');
const { spawnDecided } = require('./spawn-verdict');
const { sliceJson, scopePath, call, writeDod } = require('./scope-setup');
const { appendTrace, readTrace } = require('../plugin/lib/trace-log.js');

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-trace-')));
after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const ESC = String.fromCharCode(0x1b);
const CSI = String.fromCharCode(0x9b);
const LS = String.fromCharCode(0x2028);
const records = (root) => (fs.existsSync(path.join(root, 'trace.jsonl')) ? readTrace(fs.readFileSync(path.join(root, 'trace.jsonl'), 'utf8')) : []);
const ok = (argv, stdin, cwd = dir) => {
  const r = call(argv, stdin, cwd);
  assert.ok(r.ok, argv.join(' ') + ': ' + r.err);
  return r.out;
};
const cli = (argv, cwd = dir) => {
  const r = spawnDecided(process.execPath, [scopePath, ...argv], { cwd, encoding: 'utf8' }, argv.join(' '));
  return r;
};
// A fresh run root under `dir`, at `implementing`.
const fresh = (slug) => {
  const root = writeDod(path.join(dir, '.superdev', 'scopes', slug));
  ok(['init', 'feat/' + slug, 'implementing'], sliceJson);
  return root;
};

test('superdev-view\'s trace fixture holds exactly the step records scope.js writes for step set plan, step set implement, and step clear, `ts` aside.', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'mods', 'superdev-view', 'hooks', 'trace-fixtures.ts'), 'utf8');
  const fixture = JSON.parse(src.slice(src.indexOf('/* trace:start */') + 17, src.indexOf('/* trace:end */')));
  const root = fresh('view-steps');
  for (const argv of [['step', 'set', 'plan'], ['step', 'set', 'implement'], ['step', 'clear']]) ok([...argv, '--root', root]);
  const written = fs.readFileSync(path.join(root, 'trace.jsonl'), 'utf8').trim().split('\n').map((l) => { const { ts, ...rest } = JSON.parse(l); return rest; });
  assert.deepStrictEqual(written, fixture.filter((r) => r.kind === 'step'));
});

test('Only a step verb appends a record: set, block, and clear each append one `step` record, and a stage move closing the Step appends a clear.', () => {
  const root = fresh('steps');
  assert.deepEqual(records(root), [], 'init records nothing');
  ok(['step', 'set', 'review', '--root', root]);
  ok(['step', 'block', '--root', root]);
  ok(['step', 'set', 'document', '--root', root]);
  ok(['step', 'clear', '--root', root]);
  ok(['step', 'set', 'submit', '--root', root]);
  ok(['stage', 'set', 'reviewed', '--root', root]);
  assert.deepEqual(records(root).map(({ kind, op, name, slice }) => ({ kind, op, name, slice })), [
    { kind: 'step', op: 'set', name: 'review', slice: 'scope' },
    { kind: 'step', op: 'block', name: 'review', slice: 'scope' },
    { kind: 'step', op: 'set', name: 'document', slice: 'scope' },
    { kind: 'step', op: 'clear', name: undefined, slice: 'scope' },
    { kind: 'step', op: 'set', name: 'submit', slice: 'scope' },
    { kind: 'step', op: 'clear', name: undefined, slice: 'scope' },
  ]);
  for (const r of records(root)) assert.match(r.ts, /^\d{4}-\d\d-\d\dT[\d:.]+Z$/);
  const n = records(root).length;
  assert.ok(!call(['step', 'set', 'bogus-step', '--root', root]).ok, 'an unknown step is refused');
  assert.equal(records(root).length, n, 'a refused verb appends no record');
});

test('Every writing verb the usage text lists, other than step, appends no record; open appends the `step set plan` it makes.', () => {
  const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, encoding: 'utf8' });
  git('init', '-q');
  git('commit', '-q', '--allow-empty', '-m', 'x');
  git('branch', 'prototype/x');
  git('branch', 'feat/g-interfaces'); // `interfaces` reads the branch its ledger names.
  const protoRemote = path.join(dir, 'proto-remote.git');
  git('init', '-q', '--bare', protoRemote);
  const usageText = require('../plugin/lib/usage.js').usage();
  const readOnly = new Set(['get', 'review-files', 'state', 'trace', 'publish', 'status', 'root', 'staging', 'adf', 'dod-line', 'dod-tags', 'dod-check', 'dod-own', 'dod', 'dod-merge', 'dod-sync', 'ci', 'section', 'tier', 'dod-open', 'contained', 'branch', 'checkout', 'lock', 'route', 'denial', 'consent', 'red-evidence', 'moved-rules', 'collisions', 'citations', 'source-set', 'push', 'run-state', 'test', 'prepare', 'config',
    'candidates', 'siblings', 'discard', 'abandon', 'conduct', 'afk', 'child', 'prerun', 'gate', 'design', 'check', 'merge', 'handover', 'fetch-run', 'follow', 'wip', 'slice-branches', 'revise', 'body-section']);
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
    findings: ['findings', 'batch', 'none'],
    covered: ['covered', 'set', '--branch', 'prototype/x'],
    deploy: ['deploy', 'set', 'prod', 'pending'],
    suite: ['suite', 'set', 'green', 'HEAD'],
    base: ['base', 'set', 'HEAD'],
    adopt: ['adopt'],
    interfaces: ['interfaces', '--base', 'HEAD'],
    prototype: ['prototype', 'push', '--remote', protoRemote, 'prototype/x'],
  };
  for (const v of usageVerbs) {
    if (v === 'open') {
      const oRoot = path.join(dir, '.superdev', 'scopes', 'g-open');
      ok(['open', 'feat/g-open', '--base', 'HEAD']);
      assert.deepEqual(records(oRoot).map(({ kind, op, name }) => [kind, op, name]), [['step', 'set', 'plan']], 'open records the step it makes');
      continue;
    }
    assert.ok(drivers[v], `usage lists writing verb "${v}" with no driver in this guard`);
    const gRoot = writeDod(path.join(dir, '.superdev', 'scopes', 'g-' + v));
    let target = gRoot;
    let argv = [...drivers[v], '--root', gRoot];
    let stdin;
    if (v === 'init') argv = drivers.init, stdin = sliceJson;
    else {
      ok(['init', 'feat/g-' + v, 'implementing'], sliceJson);
      if (v === 'adopt') {
        target = writeDod(path.join(dir, 'elsewhere', 'g-adopt'));
        argv = ['adopt', '--root', target];
        stdin = require(scopePath).publishText(gRoot);
      }
    }
    const n = records(target).length;
    ok(argv, stdin);
    assert.equal(records(target).length - n, v === 'step' ? 1 : 0, `${v} appends ${v === 'step' ? 'one record' : 'no record'}`);
  }
});

test('appendTrace writes one JSON object per line: control characters stay inside it, and concurrent writers leave every line whole.', async () => {
  const root = path.join(dir, 'writer');
  fs.mkdirSync(root);
  assert.equal(appendTrace(root, { slice: '01', kind: 'step', op: 'set', name: `a\nb\rc\td${LS}e f` }), true);
  const raw = fs.readFileSync(path.join(root, 'trace.jsonl'), 'utf8');
  assert.equal(raw.split('\n').length, 2, 'one line and its newline');
  assert.equal(records(root)[0].name, `a\nb\rc\td${LS}e f`, 'the value reads back whole');
  assert.deepEqual(Object.keys(records(root)[0]), ['ts', 'slice', 'kind', 'op', 'name']);
  const N = 8;
  const writer = `require(${JSON.stringify(path.join(__dirname, '..', 'plugin', 'lib', 'trace-log.js'))}).appendTrace(${JSON.stringify(root)}, {kind:'step', op:'set', name:'x'.repeat(5000)})`;
  await Promise.all(Array.from({ length: N }, () => new Promise((res) => spawn(process.execPath, ['-e', writer]).on('exit', res))));
  const lines = fs.readFileSync(path.join(root, 'trace.jsonl'), 'utf8').split('\n').filter(Boolean);
  assert.equal(lines.length, N + 1, 'every concurrent line landed');
  assert.ok(lines.slice(1).every((l) => JSON.parse(l).name === 'x'.repeat(5000)), 'no line torn or interleaved');
});

test('Two processes appending to one run root at once leave both records whole and the digest sealed: the next writing verb prints no outside-edit warning.', async () => {
  const root = fresh('concurrent');
  const lib = JSON.stringify(path.join(__dirname, '..', 'plugin', 'lib', 'trace-log.js'));
  const writer = (name) => `require(${lib}).appendTrace(${JSON.stringify(root)}, {kind:'step', op:'set', name:${JSON.stringify(name)}})`;
  await Promise.all(['alpha', 'beta'].map((name) => new Promise((res) => spawn(process.execPath, ['-e', writer(name)]).on('exit', res))));
  assert.deepEqual(records(root).map((r) => r.name).sort(), ['alpha', 'beta'], 'both records landed whole');
  const next = cli(['step', 'set', 'review', '--root', root]);
  assert.equal(next.status, 0, next.stderr);
  assert.equal(next.stderr, '', 'the digest sealed both appends');
});

test('trace prints each record as one JSON line, oldest first, and escapes ESC, U+009B, and U+2028 so no terminal reads them raw.', () => {
  const root = fresh('reader');
  ok(['step', 'set', 'review', '--root', root]);
  appendTrace(root, { slice: '01', kind: 'run', id: 'a-1-0000', run: 'path', outcome: 'fail', command: `x${ESC}[31m${CSI}y${LS}z` });
  const out = cli(['trace', '--root', root]);
  assert.equal(out.status, 0, out.stderr);
  const printed = out.stdout.split('\n').filter(Boolean);
  assert.equal(printed.length, 2);
  assert.equal(JSON.parse(printed[0]).name, 'review', 'oldest first');
  assert.ok(!/[\x1b\x9b\u2028]/.test(out.stdout), 'no raw control character reaches the output');
  assert.ok(printed[1].includes('\\u001b[31m\\u009by\\u2028z'), 'each is written as a \\u escape: ' + printed[1]);
  assert.equal(JSON.parse(printed[1]).command, `x${ESC}[31m${CSI}y${LS}z`, 'and reads back whole');
  const one = cli(['trace', '--slice', '01', '--root', root]);
  assert.deepEqual(one.stdout.split('\n').filter(Boolean).map((l) => JSON.parse(l).kind), ['run'], '--slice 01 prints only 01');
  assert.match(cli(['trace', '--slice', '99', '--root', root]).stdout.trim(), /^no match: the filter matched no record of this run's trace$/);
  for (const content of [null, '']) {
    const empty = path.join(dir, 'empty' + content);
    fs.mkdirSync(empty, { recursive: true });
    if (content !== null) fs.writeFileSync(path.join(empty, 'trace.jsonl'), content);
    const r = cli(['trace', '--root', empty]);
    assert.equal(r.status, 0, 'no trace exits 0');
    assert.match(r.stdout.trim(), /^no trace/, 'one no-trace line');
  }
  assert.ok(!call(['event', 'edit', 'x', '--root', root]).ok, 'no verb appends a caller-chosen record');
});

test('A torn line, `[]`, `"x"`, a record of kind `edit`, and a record with no kind are skipped by trace, suite reusable, and consent.', () => {
  const junk = ['{"ts":"2026-01-01T00:00:00.000Z","kind":"st', '[]', '"x"', '{"ts":"2026-01-01T00:00:00.000Z","slice":"01","kind":"edit","paths":["a.js"]}', '{"ts":"2026-01-01T00:00:00.000Z","slice":"01"}', 'not json at all'];
  // trace: only the valid record prints.
  const t = path.join(dir, 'junk-trace');
  fs.mkdirSync(t);
  const valid = '{"ts":"2026-01-01T00:00:01.000Z","slice":"scope","kind":"step","op":"set","name":"review"}';
  fs.writeFileSync(path.join(t, 'trace.jsonl'), [...junk, valid, ...junk].join('\n') + '\n');
  assert.equal(cli(['trace', '--root', t]).stdout.trim(), valid);
  assert.deepEqual(readTrace(junk.join('\n')), [], 'readTrace yields no record from them');
  // consent: submit, ship, block ship carried across junk lines a writing verb resealed.
  const root = fresh('junk-consent');
  const addJunk = () => fs.appendFileSync(path.join(root, 'trace.jsonl'), junk.join('\n') + '\n');
  ok(['step', 'set', 'submit', '--root', root]);
  addJunk();
  ok(['step', 'set', 'ship', '--root', root]);
  addJunk();
  ok(['step', 'block', '--root', root]);
  assert.equal(ok(['consent', '--root', root]), 'carried', 'the junk lines change no step sequence');
  // suite reusable: a full pass record among junk lines backs reuse at the tip.
  const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: g, encoding: 'utf8' }).stdout.trim();
  const g = path.join(dir, 'junk-reuse');
  fs.mkdirSync(g);
  git('init', '-q');
  git('commit', '-q', '--allow-empty', '-m', 'x');
  const head = git('rev-parse', 'HEAD');
  const sRoot = writeDod(path.join(g, '.superdev', 'scopes', 'junk-reuse'));
  ok(['init', 'feat/junk-reuse', 'implementing'], sliceJson, g);
  ok(['suite', 'set', 'green', head, '--root', sRoot], '', g);
  const pass = { ts: '2026-01-01T00:00:02.000Z', slice: 'scope', kind: 'run', id: 'b-2-0000', run: 'full', outcome: 'pass', sha: head, state: 'clean', files: [], ms: 5, command: 'true', dir: '.', hash: 'h' };
  fs.writeFileSync(path.join(sRoot, 'trace.jsonl'), [...junk, JSON.stringify(pass), ...junk].join('\n') + '\n');
  fs.rmSync(path.join(sRoot, 'digest.json'), { force: true });
  assert.equal(cli(['suite', 'reusable', '--branch', 'HEAD', '--root', sRoot], g).stdout.trim(), 'reusable');
});

test('A run root holding only an old trace.log reads as no trace: trace prints nothing recorded, consent reads none, suite reusable finds no record.', () => {
  const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: g, encoding: 'utf8' }).stdout.trim();
  const g = path.join(dir, 'old-log');
  fs.mkdirSync(g);
  git('init', '-q');
  git('commit', '-q', '--allow-empty', '-m', 'x');
  const head = git('rev-parse', 'HEAD');
  const root = writeDod(path.join(g, '.superdev', 'scopes', 'old-log'));
  ok(['init', 'feat/old-log', 'implementing'], sliceJson, g);
  ok(['suite', 'set', 'green', head, '--root', root], '', g);
  fs.writeFileSync(path.join(root, 'trace.log'), [
    `2026-11-19T10:00:01.000Z scope main ledger step set submit`,
    `2026-11-19T10:00:02.000Z scope main ledger step set ship`,
    `2026-11-19T10:00:03.000Z scope main ledger step block ship`,
    `2026-11-19T10:00:04.000Z scope main run full pass ${head} clean - 5 true . h`,
  ].join('\n') + '\n');
  assert.match(cli(['trace', '--root', root], g).stdout.trim(), /^no trace: this run has recorded no events$/);
  assert.equal(ok(['consent', '--root', root], '', g), 'none');
  const r = cli(['suite', 'reusable', '--branch', 'HEAD', '--root', root], g);
  assert.notEqual(r.stdout.trim(), 'reusable', 'no run record backs reuse: ' + r.stdout);
});

// Every mtime is set into the past with `utimes` and read back through `stat`; no wall-clock ceiling (ADR 0086).
test('Each trace record refreshes its run\'s lock (ADR 0220, INV-0186): the lock\'s timestamp moves to now, its bytes stay, and the refresh creates nothing, follows no symlink, touches no other run root, and never changes the append\'s result.', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-trace-lock-'));
  const past = (Date.now() - 2 * 60 * 60 * 1000) / 1000;
  const mtime = (p) => fs.lstatSync(p).mtimeMs;
  const aged = (p) => { fs.utimesSync(p, past, past); return mtime(p); };
  const root = (name) => { const r = path.join(base, '.superdev', 'scopes', name); fs.mkdirSync(r, { recursive: true }); return r; };
  const event = { slice: '01', kind: 'step', op: 'set', name: 'review' };
  try {
    const a = root('a');
    const b = root('b');
    const lockA = path.join(a, 'run.lock');
    const lockB = path.join(b, 'run.lock');
    const bytes = Buffer.from('plan 081fc1cfad64\né\x00tail');
    fs.writeFileSync(lockA, bytes);
    fs.writeFileSync(lockB, 'other');
    const beforeA = aged(lockA);
    const beforeB = aged(lockB);
    assert.strictEqual(appendTrace(a, event), true, 'the record is written');
    assert.ok(mtime(lockA) > beforeA + 60 * 60 * 1000, 'the record refreshes the lock');
    assert.ok(fs.statSync(lockA).atimeMs > beforeA + 60 * 60 * 1000, 'the atime moves too');
    assert.ok(fs.readFileSync(lockA).equals(bytes), 'the lock bytes are identical after a refresh');
    assert.strictEqual(mtime(lockB), beforeB, 'a record for one run root refreshes no other run root\'s lock');

    const c = root('c');
    assert.strictEqual(appendTrace(c, event), true, 'the record is written without a lock');
    assert.ok(!fs.existsSync(path.join(c, 'run.lock')), 'a trace write never creates a lock');

    const d = root('d');
    const target = path.join(base, 'target.lock');
    fs.writeFileSync(target, 'target');
    const beforeTarget = aged(target);
    fs.symlinkSync(target, path.join(d, 'run.lock'));
    assert.strictEqual(appendTrace(d, event), true, 'the record is written beside a symlinked lock');
    assert.strictEqual(mtime(target), beforeTarget, 'a symlinked lock\'s target stays as it was');
    assert.strictEqual(fs.readFileSync(target, 'utf8'), 'target', 'and its content too');

    const e = root('e');
    const lockDir = path.join(e, 'run.lock');
    fs.mkdirSync(lockDir);
    const beforeDir = aged(lockDir);
    assert.strictEqual(appendTrace(e, event), true, 'the record is written beside a directory lock');
    assert.strictEqual(mtime(lockDir), beforeDir, 'a directory lock is left as it is');

    const f = root('f');
    const lockF = path.join(f, 'run.lock');
    fs.writeFileSync(lockF, 'x');
    fs.mkdirSync(path.join(f, 'trace.jsonl'));
    const beforeF = aged(lockF);
    assert.strictEqual(appendTrace(f, event), false, 'the failed append reports itself');
    assert.strictEqual(mtime(lockF), beforeF, 'a failed append refreshes no lock');

    const gone = path.join(base, '.superdev', 'scopes', 'gone');
    assert.strictEqual(appendTrace(gone, event), false, 'no record lands in a removed run root');
    assert.ok(!fs.existsSync(gone), 'and no file or directory is left behind');

    const g = writeDod(path.join(base, '.superdev', 'scopes', 'demo'));
    const out = spawnDecided(process.execPath, [scopePath, 'init', 'feat/demo', 'implementing'], { cwd: base, input: sliceJson, encoding: 'utf8' }, 'scope.js init');
    assert.strictEqual(out.status, 0, out.stderr);
    const lockG = path.join(g, 'run.lock');
    fs.writeFileSync(lockG, 'implement');
    const beforeG = aged(lockG);
    const verb = spawnDecided(process.execPath, [scopePath, 'step', 'set', 'implement', '--root', g], { cwd: base, encoding: 'utf8' }, 'scope.js step set');
    assert.strictEqual(verb.status, 0, verb.stderr);
    assert.ok(mtime(lockG) > beforeG + 60 * 60 * 1000, 'a step verb\'s record refreshes the lock');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('trace filters (ADR 0261): --kind, --last, and --slice combine as AND; an unknown kind such as `edit` is refused naming the four kinds; a malformed flag is refused naming it.', () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-trace-filters-')));
  try {
    const root = path.join(base, '.superdev', 'scopes', 'demo');
    fs.mkdirSync(root, { recursive: true });
    const R = [
      { ts: '2026-11-19T10:00:01.000Z', slice: 'scope', kind: 'step', op: 'set', name: 'implement' },
      { ts: '2026-11-19T10:00:02.000Z', slice: '01', kind: 'start', id: 'a-1-0000', run: 'path', pid: 1, boot: 2 },
      { ts: '2026-11-19T10:00:03.000Z', slice: '01', kind: 'run', id: 'a-1-0000', run: 'path', outcome: 'pass' },
      { ts: '2026-11-19T10:00:04.000Z', slice: '02', kind: 'run', id: 'b-2-0000', run: 'full', outcome: 'fail' },
      { ts: '2026-11-19T10:00:05.000Z', slice: 'scope', kind: 'docs-restart' },
    ].map((r) => JSON.stringify(r));
    fs.writeFileSync(path.join(root, 'trace.jsonl'), R.join('\n') + '\n');
    const before = fs.readFileSync(path.join(root, 'trace.jsonl'));
    const out = (argv) => ok([...argv, '--root', root], '', base);
    assert.equal(out(['trace', '--kind', 'start,run', '--last', '2']), [R[2], R[3]].join('\n'), '--last applies after --kind');
    assert.equal(out(['trace', '--kind', 'start,run', '--slice', '01']), [R[1], R[2]].join('\n'), '--kind and --slice combine as AND');
    assert.equal(out(['trace', '--kind', 'docs-restart,step']), [R[0], R[4]].join('\n'));
    assert.equal(out(['trace']), R.join('\n'));
    const refused = (argv, flag) => {
      const r = call([...argv, '--root', root], '', base);
      assert.ok(!r.ok, argv.join(' ') + ' is refused');
      assert.ok(r.err.includes(flag), `${argv.join(' ')}: the refusal names ${flag}: ${r.err}`);
      return r.err;
    };
    for (const kind of ['edit', 'ledger', 'run-start', 'tamper', 'bogus']) {
      assert.match(refused(['trace', '--kind', kind], '--kind'), /the kinds are run, start, step, docs-restart, consent, revision$/, `${kind} names every kind`);
    }
    for (const v of ['0', '-1', 'x', '1.5']) refused(['trace', '--last', v], '--last');
    refused(['trace', '--last'], '--last');
    refused(['trace', '--kind'], '--kind');
    refused(['trace', '--slice', '--kind', 'step'], '--slice');
    refused(['trace', '--window', 'x'], '--window');
    for (const verb of ['windows', 'untraced']) assert.match(refused([verb, '--slice', '01'], verb), /unknown verb/, `${verb} is an unknown verb`);
    assert.deepEqual(fs.readFileSync(path.join(root, 'trace.jsonl')), before, 'no filter changes the trace');
    assert.deepEqual(fs.readdirSync(root).sort(), ['trace.jsonl'], 'and no filter writes a ledger or a digest');
    const empty = path.join(base, 'empty');
    fs.mkdirSync(empty);
    fs.writeFileSync(path.join(empty, 'trace.jsonl'), '');
    const e = call(['trace', '--kind', 'step', '--root', empty], '', base);
    assert.ok(e.ok, e.err);
    assert.equal(e.out, 'no trace: this run has recorded no events', 'an empty trace still prints the no-events line under a filter');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
