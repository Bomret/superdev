'use strict';

// Suite for the run digest (ADR 0328, INV-0117, INV-0181): scope.js detects an outside edit of a run's ledger, trace, or dod.md after
// the fact. A sidecar in the run root seals the three files; every scope.js verb that writes to a run checks it first, reports a mismatch once
// on stderr, writes no trace record for it, re-seals, and goes on. Real repositories, real processes, and real lock files throughout
// (INV-0009).

const { test, after } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { scopePath, sliceJson, writeDod, settleDod } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { SPAWN_CEILING_MS, assertSpawnDecided, spawnDecided } = require('./spawn-verdict');

const traceLogPath = require.resolve('../plugin/lib/trace-log.js');
const made = [];
after(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

const template = templateOnce((dir) => {
  const repo = path.join(dir, 'repo');
  const origin = path.join(dir, 'origin');
  fs.mkdirSync(repo);
  fs.mkdirSync(origin);
  git(['init', '-q', '--bare', '-b', 'main'], origin);
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 'test@example.com'], repo);
  git(['config', 'user.name', 'test'], repo);
  fs.mkdirSync(path.join(repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'docs', 'agents', 'code-management.md'), '# CM\n\n- **Remote:** `origin`. Confirm.\n');
  fs.writeFileSync(path.join(repo, 'README.md'), 'x\n');
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  git(['remote', 'add', 'origin', origin], repo);
}, 'scope-digest-template-');

// A repository with a run `demo` at `implementing`, made by the real `init` verb.
function fixture(stage = 'implementing') {
  const copy = copyFixture(template(), 'scope-digest-');
  made.push(copy);
  const repo = path.join(copy, 'repo');
  git(['remote', 'set-url', 'origin', path.join(copy, 'origin')], repo);
  const f = { repo, origin: path.join(copy, 'origin'), root: path.join(repo, '.superdev', 'scopes', 'demo') };
  if (stage !== 'planned') writeDod(f.root);
  const r = sc(f, ['init', 'feat/demo', stage], sliceJson);
  assert.strictEqual(r.status, 0, 'init: ' + r.stderr);
  return f;
}

function sc(f, argv, input = '') {
  const r = spawnDecided(process.execPath, [scopePath, ...argv], { cwd: f.repo, input, encoding: 'utf8' }, 'scope.js ' + argv[0]);
  return r;
}
// A writing verb that touches the ledger on every call and writes no trace record.
let n = 0;
const write = (f) => sc(f, ['degraded', 'add', `note ${++n}`, '--root', f.root]);

const ledgerFile = (f) => path.join(f.root, 'ledger.md');
const traceFile = (f) => path.join(f.root, 'trace.jsonl');
const dodFile = (f) => path.join(f.root, 'dod.md');
const traceText = (f) => (fs.existsSync(traceFile(f)) ? fs.readFileSync(traceFile(f), 'utf8') : '');
const records = (f) => traceText(f).split('\n').filter(Boolean).map((l) => JSON.parse(l));
// A `step` record, as a hook or a parallel appender writes it through `appendTrace`.
const stepAppend = (root, name) => `require(${JSON.stringify(traceLogPath)}).appendTrace(${JSON.stringify(root)}, { kind: 'step', op: 'set', name: ${name} })`;
const warnings = (r) => r.stderr.split('\n').filter((l) => /was changed outside scope\.js/.test(l));
const sh = (cwd, script) => {
  const r = spawnDecided('sh', ['-c', script], { cwd, encoding: 'utf8' }, 'sh');
  assert.strictEqual(r.status, 0, script + ': ' + r.stderr);
};
const snapshot = (dir) => Object.fromEntries(fs.readdirSync(dir).filter((e) => fs.statSync(path.join(dir, e)).isFile()).map((e) => [e, fs.readFileSync(path.join(dir, e), 'utf8')]));
const sealOf = (file) => {
  const b = fs.readFileSync(file);
  return { size: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') };
};

// An outside edit is reported once: the next writing verb warns once naming the file and leaves the trace as it found it, and the
// one after that is silent.
function assertReportedOnce(f, file, label, expectOk = true) {
  const before = traceText(f);
  const r = write(f);
  if (expectOk) assert.strictEqual(r.status, 0, `${label}: the verb completes: ${r.stderr}`);
  assert.strictEqual(warnings(r).length, 1, `${label}: one warning: ${r.stderr}`);
  assert.ok(warnings(r)[0].includes(file), `${label}: the warning names ${file}`);
  assert.strictEqual(traceText(f), before, `${label}: no trace record`);
  const again = write(f);
  assert.strictEqual(warnings(again).length, 0, `${label}: reported once: ${again.stderr}`);
}

test('#ledger: an Edit-tool rewrite, a shell `sed -i`, an `echo >>` append, and a deletion.', () => {
  const f = fixture();
  assert.strictEqual(write(f).stderr, '', 'a plain write warns of nothing');
  assert.ok(fs.existsSync(path.join(f.root, 'digest.json')), 'the run holds a digest sidecar');
  fs.writeFileSync(ledgerFile(f), fs.readFileSync(ledgerFile(f), 'utf8').replace('scope.js CLI', 'scope.js CLX'));
  assertReportedOnce(f, 'ledger.md', 'ledger rewrite');
  sh(f.root, "sed -i.bak 's/CLX/CLY/' ledger.md && rm ledger.md.bak");
  assertReportedOnce(f, 'ledger.md', 'ledger sed -i');
  sh(f.root, 'echo "extra" >> ledger.md');
  assertReportedOnce(f, 'ledger.md', 'ledger echo >>');
  fs.rmSync(ledgerFile(f));
  // `degraded add` refuses on a run with no ledger, after it reports the deletion.
  assertReportedOnce(f, 'ledger.md', 'ledger deletion', false);
});

test('`init` writes a ledger, so it completes over a deletion and reports it.', () => {
  const f = fixture();
  write(f);
  fs.rmSync(ledgerFile(f));
  const re = sc(f, ['init', 'feat/demo', 'implementing'], sliceJson);
  assert.strictEqual(re.status, 0, 'init completes after a ledger deletion: ' + re.stderr);
  assert.strictEqual(warnings(re).length, 1, 'init reports the deletion once: ' + re.stderr);
  assert.ok(fs.existsSync(ledgerFile(f)), 'init wrote the ledger');
  assert.strictEqual(traceText(f), '', 'no trace record');
  assert.strictEqual(warnings(write(f)).length, 0, 'reported once');
});

// On an existing planned ledger it writes through `step set plan` without `init`, and checks first.
test('#open: `open` names no `--root`.', () => {
  const open = (f) => {
    git(['branch', '-f', 'feat/demo', 'main'], f.repo);
    return sc(f, ['open', 'feat/demo', '--base', 'main']);
  };
  const clean = fixture('planned');
  const ok = open(clean);
  assert.strictEqual(ok.status, 0, 'open over a planned ledger with no outside edit completes: ' + ok.stderr);
  assert.strictEqual(warnings(ok).length, 0, 'open reports nothing without an outside edit: ' + ok.stderr);
  assert.deepStrictEqual(records(clean).map((r) => r.kind), ['step'], 'the step record alone');

  const f = fixture('planned');
  fs.writeFileSync(ledgerFile(f), fs.readFileSync(ledgerFile(f), 'utf8') + '\nedited from outside\n');
  const r = open(f);
  assert.strictEqual(r.status, 0, 'open completes over an edited planned ledger: ' + r.stderr);
  assert.strictEqual(warnings(r).length, 1, 'open reports the outside edit once: ' + r.stderr);
  assert.ok(warnings(r)[0].includes('ledger.md'), 'the warning names ledger.md');
  assert.deepStrictEqual(records(f).map((x) => x.kind), ['step'], 'the step record alone, no record of the edit');
  assert.match(fs.readFileSync(ledgerFile(f), 'utf8'), /\*\*Step:\*\* plan/, 'open wrote the plan step');
  assert.strictEqual(warnings(write(f)).length, 0, 'reported once');
});

test('#trace: the same four, on `trace.jsonl`.', () => {
  const f = fixture();
  for (const step of ['implement', 'review']) sc(f, ['step', 'set', step, '--root', f.root]);
  fs.writeFileSync(traceFile(f), traceText(f).split('\n').slice(1).join('\n'));
  assertReportedOnce(f, 'trace.jsonl', 'trace rewrite');
  sh(f.root, "sed -i.bak 's/review/REVIEW/' trace.jsonl && rm trace.jsonl.bak");
  assertReportedOnce(f, 'trace.jsonl', 'trace sed -i');
  sh(f.root, `echo '{"kind":"edit","paths":["x"]}' >> trace.jsonl`);
  assertReportedOnce(f, 'trace.jsonl', 'trace foreign append');
  fs.rmSync(traceFile(f));
  assertReportedOnce(f, 'trace.jsonl', 'trace deletion');
});

test('#dod: an Edit-tool rewrite and a deletion of `dod.md`.', () => {
  const f = fixture();
  assert.strictEqual(write(f).stderr, '', 'a plain write warns of nothing');
  fs.writeFileSync(dodFile(f), '- [x] The fixture run is done — met: by hand\n');
  assertReportedOnce(f, 'dod.md', 'dod rewrite');
  fs.rmSync(dodFile(f));
  assertReportedOnce(f, 'dod.md', 'dod deletion');
});

test('#dod-merge: a `dod-merge` write reseals `dod.md`, so the next verb reports nothing.', () => {
  const f = fixture();
  write(f);
  const r = sc(f, ['dod-merge', '--root', f.root], '## Definition of Done\n\n- [ ] A second criterion\n');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stderr, '', 'dod-merge reports nothing');
  assert.strictEqual(warnings(write(f)).length, 0, 'the verb after dod-merge reports no outside edit');
});

test('#dod-line: `dod-line --root` checks the digest first, and its own write reports nothing on the next verb.', () => {
  const f = fixture();
  write(f);
  const files = fs.mkdtempSync(path.join(f.repo, '..', 'dod-line-files-'));
  const match = path.join(files, 'match');
  const note = path.join(files, 'note');
  fs.writeFileSync(match, 'The fixture run is done');
  fs.writeFileSync(note, 'shown');
  const tick = () => sc(f, ['dod-line', '--root', f.root, '--match-file', match, '--verdict', 'met', '--note-file', note]);
  const r = tick();
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stderr, '', 'the tick reports nothing');
  assert.strictEqual(fs.readFileSync(dodFile(f), 'utf8'), '- [x] The fixture run is done — met: shown\n');
  assert.strictEqual(warnings(write(f)).length, 0, 'the verb after the tick reports no outside edit');
  fs.writeFileSync(dodFile(f), '- [ ] The fixture run is done\n');
  const again = tick();
  assert.strictEqual(again.status, 0, again.stderr);
  assert.strictEqual(warnings(again).length, 1, 'the tick reports the outside edit before it writes: ' + again.stderr);
  assert.strictEqual(warnings(write(f)).length, 0, 'reported once');
});

test('#dod-unreadable: a `dod.md` present but unreadable refuses the writing verb.', () => {
  const f = fixture();
  fs.rmSync(dodFile(f));
  fs.mkdirSync(dodFile(f));
  const before = fs.readFileSync(ledgerFile(f), 'utf8');
  const r = write(f);
  assert.notStrictEqual(r.status, 0, 'the verb refuses');
  assert.match(r.stderr, /dod\.md cannot be read/, r.stderr);
  assert.strictEqual(fs.readFileSync(ledgerFile(f), 'utf8'), before, 'the ledger is unchanged');
});

test('#both: each file is reported on its own.', () => {
  const f = fixture();
  sc(f, ['step', 'set', 'implement', '--root', f.root]);
  sh(f.root, 'echo a >> ledger.md; echo b >> trace.jsonl');
  const before = traceText(f);
  const r = write(f);
  assert.deepStrictEqual(warnings(r).map((w) => (w.includes('ledger.md') ? 'ledger.md' : 'trace.jsonl')).sort(), ['ledger.md', 'trace.jsonl']);
  assert.strictEqual(traceText(f), before, 'no trace record');
  assert.strictEqual(warnings(write(f)).length, 0);
});

for (const [label, garble] of [['absent', null], ['unreadable', '{not json']]) {
  test(`#no-digest: a run with no sidecar, or an unreadable one, is sealed on its first check and reports nothing. (${label})`, () => {
    const f = fixture();
    write(f);
    const side = path.join(f.root, 'digest.json');
    if (garble === null) fs.rmSync(side);
    else fs.writeFileSync(side, garble);
    sh(f.root, 'echo "an outside line" >> trace.jsonl');
    const before = traceText(f);
    const r = write(f);
    assert.strictEqual(r.status, 0, r.stderr);
    assert.strictEqual(r.stderr, '', `${label} sidecar: nothing reported`);
    assert.strictEqual(traceText(f), before, `${label} sidecar: no trace record`);
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(side, 'utf8')).journal, sealOf(traceFile(f)), `${label} sidecar: sealed`);
    sh(f.root, 'echo "outside" >> ledger.md');
    assertReportedOnce(f, 'ledger.md', `${label} sidecar, then an edit`);
  });
}

test('#sanctioned: no outside edit across ledger verbs, hook appends, parallel appenders, rotation, discard, and push then adopt.', async () => {
  const f = fixture();
  for (let i = 0; i < 4; i++) assert.strictEqual(write(f).stderr, '');
  sc(f, ['slice', '01', 'in-progress', '--root', f.root]);
  sc(f, ['step', 'set', 'implement', '--root', f.root]);
  // Eight parallel appenders, each its own process.
  const append = (tag, count) => new Promise((resolve) => {
    const code = `for (let i = 0; i < ${count}; i++) ${stepAppend(f.root, `process.argv[1] + '-' + i`)};`;
    const p = spawn(process.execPath, ['-e', code, tag], { stdio: 'ignore' });
    p.on('exit', (status) => resolve(status));
  });
  const statuses = await Promise.all(Array.from({ length: 8 }, (_, i) => append('a' + i, 25)));
  assert.deepStrictEqual(statuses, Array(8).fill(0));
  const lines = traceText(f).split('\n').filter(Boolean);
  assert.strictEqual(lines.length, 201, 'every parallel append landed beside the step record');
  assert.ok(lines.every((l) => JSON.parse(l).kind === 'step'), 'no torn line');
  const r = write(f);
  assert.strictEqual(r.stderr, '', 'after hook and parallel appends: ' + r.stderr);
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(f.root, 'digest.json'), 'utf8')).journal, sealOf(traceFile(f)));
  // The lock leaves nothing behind.
  assert.ok(!fs.existsSync(path.join(f.root, 'digest.lock')), 'no lock left');
});

test('init\'s rotation: a closed run\'s trace moves aside, and the new run starts a fresh digest.', () => {
  const f = fixture();
  sc(f, ['step', 'set', 'implement', '--root', f.root]);
  settleDod(f.root);
  for (const s of ['merged', 'reviewed', 'documented', 'submitted', 'shipped', 'closed']) {
    const r = sc(f, ['stage', 'set', s, '--root', f.root]);
    assert.strictEqual(r.status, 0, `stage ${s}: ${r.stderr}`);
  }
  const re = sc(f, ['init', 'feat/demo', 'implementing'], sliceJson);
  assert.strictEqual(re.status, 0, re.stderr);
  assert.strictEqual(re.stderr, '', 'init over a closed run reports no outside edit');
  assert.ok(fs.readdirSync(f.root).some((e) => /^trace-closed-.*\.jsonl$/.test(e)), 'the old trace moved aside');
  assert.ok(!fs.existsSync(traceFile(f)), 'the new run starts with no trace');
  assert.strictEqual(write(f).stderr, '', 'the verb after the rotation reports no outside edit');
});

test('discard removes the sidecar with the run.', () => {
  const f = fixture('planned');
  write(f);
  assert.ok(fs.existsSync(path.join(f.root, 'digest.json')));
  const r = sc(f, ['discard', '--root', f.root]);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stderr, '');
  assert.ok(!fs.existsSync(f.root), 'the run root and its sidecar are gone');
});

test('push then adopt: the ref carries trace.jsonl and its digest, and an adopted run reports no outside edit.', () => {
  const f = fixture();
  write(f);
  sc(f, ['step', 'set', 'implement', '--root', f.root]);
  const body = sc(f, ['publish', '--root', f.root]).stdout;
  const cleared = sc(f, ['step', 'clear', '--root', f.root]);
  assert.match(cleared.stdout, /run-state: sent/, cleared.stdout + cleared.stderr);
  const ref = 'refs/superdev/demo';
  const pushedTrace = git(['show', `${ref}:trace.jsonl`], f.origin) + '\n';
  const pushed = sealOf(traceFile(f));
  assert.strictEqual(git(['show', `${ref}:trace.jsonl.digest`], f.origin), `${Buffer.byteLength(pushedTrace)} ${crypto.createHash('sha256').update(pushedTrace).digest('hex')}`, 'trace.jsonl.digest matches the pushed trace');
  assert.strictEqual(pushed.size, Buffer.byteLength(pushedTrace), 'the pushed trace is the local one');
  for (const e of fs.readdirSync(f.root)) fs.rmSync(path.join(f.root, e), { recursive: true, force: true });
  writeDod(f.root);
  const adopted = sc(f, ['adopt', '--root', f.root], body);
  assert.strictEqual(adopted.status, 0, adopted.stderr);
  assert.match(adopted.stdout, /run-state: fetched/, adopted.stdout);
  assert.strictEqual(adopted.stderr, '', 'adopt reports no outside edit');
  assert.ok(!fs.existsSync(path.join(f.root, 'trace.jsonl.digest')), 'the unpacked digest moves into the sidecar');
  assert.strictEqual(traceText(f), pushedTrace, 'adopt unpacked the pushed trace');
  const next = write(f);
  assert.strictEqual(next.stderr, '', 'the verb after adopt reports no outside edit: ' + next.stderr);
  // An adopt that keeps the local trace keeps the local sidecar's trace digest: only the ledger, which adopt rebuilds, is sealed anew.
  const side = path.join(f.root, 'digest.json');
  const localTrace = JSON.parse(fs.readFileSync(side, 'utf8')).journal;
  fs.rmSync(ledgerFile(f));
  fs.writeFileSync(side, JSON.stringify({ journal: localTrace }) + '\n');
  const kept = sc(f, ['adopt', '--root', f.root], body);
  assert.strictEqual(kept.status, 0, kept.stderr);
  assert.match(kept.stdout, /kept the local trace\.jsonl/, kept.stdout);
  assert.strictEqual(kept.stderr, '', 'an adopt that keeps its trace reports no outside edit');
  assert.ok(JSON.parse(fs.readFileSync(side, 'utf8')).ledger, 'adopt sealed the ledger it rebuilt');
  assert.strictEqual(write(f).stderr, '', 'the verb after the keeping adopt reports no outside edit');
});

test('#dod-adopt: an adopt that merges the ref\'s verdict into `dod.md` reseals it, so the next verb reports nothing.', () => {
  const f = fixture();
  const ticked = sc(f, ['dod-merge', '--root', f.root], '- [x] The fixture run is done — met: shown\n');
  assert.strictEqual(ticked.status, 0, ticked.stderr);
  sc(f, ['step', 'set', 'implement', '--root', f.root]);
  const body = sc(f, ['publish', '--root', f.root]).stdout;
  const cleared = sc(f, ['step', 'clear', '--root', f.root]);
  assert.match(cleared.stdout, /run-state: sent/, cleared.stdout + cleared.stderr);
  for (const e of fs.readdirSync(f.root)) fs.rmSync(path.join(f.root, e), { recursive: true, force: true });
  writeDod(f.root);
  const adopted = sc(f, ['adopt', '--root', f.root], body);
  assert.strictEqual(adopted.status, 0, adopted.stderr);
  assert.match(adopted.stdout, /1 verdict from the ref/, adopted.stdout);
  assert.match(fs.readFileSync(dodFile(f), 'utf8'), /met: shown/, 'the ref\'s verdict landed');
  const next = write(f);
  assert.strictEqual(warnings(next).length, 0, 'the verb after adopt reports no outside edit: ' + next.stderr);
});

test('A sidecar an older release wrote, under its `trace` key, seals nothing: the first check reseals the trace and reports nothing.', () => {
  const f = fixture();
  sc(f, ['step', 'set', 'implement', '--root', f.root]);
  const side = path.join(f.root, 'digest.json');
  const old = JSON.parse(fs.readFileSync(side, 'utf8'));
  fs.writeFileSync(side, JSON.stringify({ ledger: old.ledger, trace: { size: 1, sha256: 'a' } }) + '\n');
  const r = write(f);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(warnings(r).length, 0, 'an old trace key is dropped silently: ' + r.stderr);
  const now = JSON.parse(fs.readFileSync(side, 'utf8'));
  assert.strictEqual(now.trace, undefined, 'the old key is gone');
  assert.deepStrictEqual(now.journal, sealOf(traceFile(f)), 'the trace is sealed under journal');
});

test('#lock: a lock older than the stale age, or one whose token names a dead process, is broken at once, and an append waiting on it lands.', async () => {
  const f = fixture();
  const lock = path.join(f.root, 'digest.lock');
  const append = () => {
    const code = `process.exit(${stepAppend(f.root, "'late'")} ? 0 : 3);`;
    const r = spawnDecided(process.execPath, ['-e', code], { encoding: 'utf8' }, 'append behind a lock');
    return r;
  };
  // An old lock is broken at once.
  fs.writeFileSync(lock, '');
  const old = new Date(Date.now() - 3600 * 1000);
  fs.utimesSync(lock, old, old);
  assert.strictEqual(append().status, 0, 'an append lands over an old lock');
  assert.ok(!fs.existsSync(lock), 'the old lock is gone');
  // A holder killed with its lock in place: its token names a dead process. The lock's mtime is set an hour into the future, so
  // the stale-age rule can never break it and only the dead-holder check can. A waiter with no dead-holder check waits forever,
  // and the shared spawn ceiling kills it, which assertSpawnDecided reports as no verdict (INV-0009).
  const holder = spawn(process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(lock)}, process.pid + '-tok', { flag: 'wx' }); console.log('held'); setInterval(() => {}, 1000);`], { stdio: ['ignore', 'pipe', 'ignore'] });
  await new Promise((resolve) => holder.stdout.once('data', resolve));
  holder.kill('SIGKILL');
  await new Promise((resolve) => holder.on('exit', resolve));
  assert.ok(fs.existsSync(lock), 'the killed holder left its lock');
  const ahead = new Date(Date.now() + 3600 * 1000);
  fs.utimesSync(lock, ahead, ahead);
  const code = `const ok = ${stepAppend(f.root, "'late'")}; console.log(JSON.stringify({ ok }));`;
  const dead = spawnDecided(process.execPath, ['-e', code], { encoding: 'utf8' }, 'append behind a dead holder');
  assert.ok(JSON.parse(dead.stdout).ok, 'an append lands behind the killed holder\'s lock');
  assert.strictEqual(records(f).filter((r) => r.name === 'late').length, 2, 'both appends landed');
  assert.ok(!fs.existsSync(lock), 'the lock was broken and released');
  assert.strictEqual(write(f).stderr, '', 'no outside edit after the broken lock');
});

// No duration is asserted.
test('#lock-live: a lock a live process holds, younger than the stale age, is waited for with no budget and never broken: the holder holds for 3 s, and the append lands only after the holder\'s last act inside its hold.', async () => {
  const f = fixture();
  const marker = path.join(f.root, 'holder-done');
  const digestPath = require.resolve('../plugin/lib/run-digest.js');
  const holder = spawn(process.execPath, ['-e',
    `const fs = require('fs'); const { withRunLock } = require(${JSON.stringify(digestPath)});` +
    `withRunLock(${JSON.stringify(f.root)}, () => { console.log('held'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000); fs.writeFileSync(${JSON.stringify(marker)}, 'x'); });`], { stdio: ['ignore', 'pipe', 'ignore'] });
  await new Promise((resolve) => holder.stdout.once('data', resolve));
  const code = `const fs = require('fs'); const ok = ${stepAppend(f.root, "'waited'")};` +
    `console.log(ok && fs.existsSync(${JSON.stringify(marker)}) ? 'after' : 'before');`;
  const r = spawnDecided(process.execPath, ['-e', code], { encoding: 'utf8' }, 'append behind a live holder');
  assert.strictEqual(r.stdout.trim(), 'after', 'the append waited for the live holder and broke nothing');
  await new Promise((resolve) => (holder.exitCode !== null ? resolve() : holder.on('exit', resolve)));
  assert.ok(!fs.existsSync(path.join(f.root, 'digest.lock')), 'the lock is released');
});

// The holders hand off through marker files, never a clock. Each wait's ceiling (SPAWN_CEILING_MS) only turns a hang into its own exit code (INV-0009).
test('#lock-owner: a holder whose lock was broken after the stale bound removes no lock but its own, so the holder after it keeps its lock.', async () => {
  const f = fixture();
  const lock = path.join(f.root, 'digest.lock');
  const secondIn = path.join(f.root, 'second-in');
  const release = path.join(f.root, 'release');
  const digestPath = require.resolve('../plugin/lib/run-digest.js');
  const waitFor = 'const waitFor = (file, code) => { const until = Date.now() + ' + SPAWN_CEILING_MS + '; while (!require("fs").existsSync(file)) {' +
    ' if (Date.now() > until) process.exit(code); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5); } };';
  const run = (body) => {
    const p = spawn(process.execPath, ['-e',
      `const { withRunLock } = require(${JSON.stringify(digestPath)}); ${waitFor} withRunLock(${JSON.stringify(f.root)}, () => { ${body} });`], { stdio: ['ignore', 'pipe', 'ignore'] });
    p.exited = new Promise((resolve) => p.on('exit', (code, signal) => resolve(code ?? signal)));
    return p;
  };
  const first = run(`console.log('held'); waitFor(${JSON.stringify(secondIn)}, 4);`);
  await new Promise((resolve) => first.stdout.once('data', resolve));
  const aged = new Date(Date.now() - 3600 * 1000);
  fs.utimesSync(lock, aged, aged);
  const second = run(`require('fs').writeFileSync(${JSON.stringify(secondIn)}, ''); waitFor(${JSON.stringify(release)}, 5);`);
  try {
    assert.strictEqual(await first.exited, 0, 'the second holder broke the old lock and was inside before the first ended (exit 4: the first holder\'s wait for the second reached its ceiling)');
    assert.ok(fs.existsSync(lock), 'the first holder left the second holder\'s lock alone');
    fs.writeFileSync(release, '');
    assert.strictEqual(await second.exited, 0, 'the second holder ended its hold (exit 5: its wait for the release marker reached its ceiling)');
    assert.ok(!fs.existsSync(lock), 'the second holder released its own lock');
  } finally {
    // A failed assertion leaves the second holder waiting on a marker the test never writes.
    second.kill('SIGKILL');
    await second.exited;
  }
});

// The test holds the lock and watches whether the trace appears under it: adopt that moves the trace outside the lock
// exposes the gap, and the append made in it is what the digest must still match.
test('#adopt-race: a hook append that lands while adopt moves the trace into place is no outside edit, however the two interleave.', async () => {
  const f = fixture();
  write(f);
  sc(f, ['step', 'set', 'implement', '--root', f.root]);
  assert.match(sc(f, ['step', 'clear', '--root', f.root]).stdout, /run-state: sent/);
  for (const e of fs.readdirSync(f.root)) fs.rmSync(path.join(f.root, e), { recursive: true, force: true });
  const lock = path.join(f.root, 'digest.lock');
  fs.closeSync(fs.openSync(lock, 'wx'));
  const stateRefPath = require.resolve('../plugin/lib/run-state-ref.js');
  const adopt = spawn(process.execPath, ['-e', `console.log(require(${JSON.stringify(stateRefPath)}).fetchRunState(${JSON.stringify(f.root)}, ${JSON.stringify(f.repo)}))`], { stdio: ['ignore', 'pipe', 'ignore'] });
  const done = new Promise((resolve) => adopt.on('exit', resolve));
  const until = Date.now() + 1200;
  let exposed = false;
  while (Date.now() < until) {
    if (fs.existsSync(traceFile(f))) { exposed = true; break; }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  if (exposed) fs.appendFileSync(traceFile(f), '{"ts":"2026-01-01T00:00:00.000Z","slice":"scope","kind":"step","op":"set","name":"raced"}\n');
  fs.rmSync(lock, { force: true });
  await done;
  assert.ok(fs.existsSync(traceFile(f)), 'adopt unpacked the trace');
  if (!exposed) {
    const code = `process.exit(${stepAppend(f.root, "'raced'")} ? 0 : 3);`;
    const late = spawnDecided(process.execPath, ['-e', code], {}, 'append after adopt');
    assert.strictEqual(late.status, 0);
  }
  assert.ok(records(f).some((r) => r.name === 'raced'), 'the raced append is in the trace');
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(f.root, 'digest.json'), 'utf8')).journal, sealOf(traceFile(f)), 'the digest matches the trace with the append');
});

test('#read-only: status, get, and trace leave every file of the run, its sidecar included, byte for byte, even over an outside edit.', () => {
  const f = fixture();
  write(f);
  sh(f.root, 'echo "outside" >> ledger.md');
  const before = snapshot(f.root);
  for (const argv of [['status'], ['get', 'stage', '--root', f.root], ['trace', '--root', f.root], ['publish', '--root', f.root]]) {
    const r = sc(f, argv);
    assert.strictEqual(r.status, 0, argv[0] + ': ' + r.stderr);
    assert.strictEqual(warnings(r).length, 0, argv[0] + ' checks nothing');
  }
  assert.deepStrictEqual(snapshot(f.root), before, 'no file of the run changed');
  assert.ok(!fs.existsSync(path.join(f.root, 'digest.lock')));
  assertReportedOnce(f, 'ledger.md', 'the outside edit those verbs left stands for the next writer');
});

for (const argv of [['reusable', '--branch', 'main']]) {
  test(`#reusable: \`suite reusable\` re-seals the ledger when it records a reused run, so it checks the digest first whatever order its flags take, and its \`Suite\` header write records nothing in the trace. (${argv})`, () => {
    const f = fixture();
    const tip = git(['rev-parse', 'main'], f.repo);
    write(f);
    const code = `const { appendTrace } = require(${JSON.stringify(traceLogPath)});` +
      `appendTrace(${JSON.stringify(f.root)}, { slice: 's', kind: 'run', id: 'a-1-0000', run: 'full', outcome: 'pass', sha: ${JSON.stringify(tip)}, state: 'clean', files: [], ms: 1, command: 'cmd', dir: '.' });`;
    sh(f.repo, `${JSON.stringify(process.execPath)} -e ${JSON.stringify(code)}`);
    sh(f.root, 'echo "outside" >> ledger.md');
    const label = argv.join(' ');
    const before = traceText(f);
    const r = sc(f, ['suite', '--root', f.root, ...argv]);
    assert.strictEqual(r.status, 0, `${label}: ${r.stderr}`);
    assert.strictEqual(warnings(r).length, 1, `${label}: warns of the outside edit: ${r.stderr}`);
    assert.strictEqual(traceText(f), before, `${label}: the trace holds the run record alone`);
    assert.strictEqual(warnings(write(f)).length, 0, `${label}: a later writer reports no second outside edit`);
    const again = sc(f, ['suite', '--root', f.root, ...argv]);
    assert.strictEqual(again.status, 0, `${label}, second call: ${again.stderr}`);
    assert.strictEqual(warnings(again).length, 0, `${label}: the second call reports nothing`);
  });
}

test('#gone: no hook registration or module named ledger-guard or ledger-writes remains.', () => {
  const plugin = path.join(__dirname, '..', 'plugin');
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  assert.deepStrictEqual(walk(plugin).filter((p) => /ledger-guard|ledger-writes/.test(path.basename(p))), []);
  assert.doesNotMatch(fs.readFileSync(path.join(plugin, 'hooks', 'hooks.json'), 'utf8'), /ledger-guard/);
  assert.deepStrictEqual(fs.readdirSync(__dirname).filter((e) => /ledger-guard|ledger-writes/.test(e)), []);
});

