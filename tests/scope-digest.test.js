'use strict';

// Suite for the run digest (ADR 0227, INV-0117, INV-0181): scope.js detects an outside edit of a run's ledger or trace after the fact.
// A sidecar in the run root seals both files; every scope.js verb that writes to a run checks it first, reports a mismatch once
// on stderr and as a `tamper` trace line, re-seals, and goes on. Real repositories, real processes, and real lock files throughout (INV-0009).

const { test, after } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync, execFileSync } = require('node:child_process');
const { scopePath, sliceJson, writeDod } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { assertSpawnDecided } = require('./spawn-verdict');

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
  const r = spawnSync(process.execPath, [scopePath, ...argv], { cwd: f.repo, input, encoding: 'utf8', timeout: 120000, killSignal: 'SIGKILL' });
  assertSpawnDecided(r, 'scope.js ' + argv[0]);
  return r;
}
// A writing verb that touches the ledger on every call.
let n = 0;
const write = (f) => sc(f, ['degraded', 'add', `note ${++n}`, '--root', f.root]);

const ledgerFile = (f) => path.join(f.root, 'ledger.md');
const traceFile = (f) => path.join(f.root, 'trace.log');
const traceText = (f) => (fs.existsSync(traceFile(f)) ? fs.readFileSync(traceFile(f), 'utf8') : '');
const tampers = (f) => traceText(f).split('\n').filter((l) => l.split(' ')[3] === 'tamper').map((l) => l.split(' ')[4]);
const warnings = (r) => r.stderr.split('\n').filter((l) => /was changed outside scope\.js/.test(l));
const sh = (cwd, script) => {
  const r = spawnSync('sh', ['-c', script], { cwd, encoding: 'utf8', timeout: 20000 });
  assertSpawnDecided(r, 'sh');
  assert.strictEqual(r.status, 0, script + ': ' + r.stderr);
};
const snapshot = (dir) => Object.fromEntries(fs.readdirSync(dir).filter((e) => fs.statSync(path.join(dir, e)).isFile()).map((e) => [e, fs.readFileSync(path.join(dir, e), 'utf8')]));
const sealOf = (file) => {
  const b = fs.readFileSync(file);
  return { size: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') };
};

// One tamper is reported once: the next writing verb warns once naming the file and appends one tamper line, and the one after that is silent.
function assertReportedOnce(f, file, label, expectOk = true) {
  const before = tampers(f).length;
  const r = write(f);
  if (expectOk) assert.strictEqual(r.status, 0, `${label}: the verb completes: ${r.stderr}`);
  assert.strictEqual(warnings(r).length, 1, `${label}: one warning: ${r.stderr}`);
  assert.ok(warnings(r)[0].includes(file), `${label}: the warning names ${file}`);
  assert.strictEqual(tampers(f).length, before + 1, `${label}: one tamper line`);
  assert.strictEqual(tampers(f).at(-1), file, `${label}: the tamper line names ${file}`);
  const again = write(f);
  assert.strictEqual(warnings(again).length, 0, `${label}: reported once: ${again.stderr}`);
  assert.strictEqual(tampers(f).length, before + 1, `${label}: no second tamper line`);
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
  assert.deepStrictEqual(tampers(f), ['ledger.md'], 'one tamper line');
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
  assert.deepStrictEqual(tampers(clean), [], 'no tamper line');

  const f = fixture('planned');
  fs.writeFileSync(ledgerFile(f), fs.readFileSync(ledgerFile(f), 'utf8') + '\nedited from outside\n');
  const r = open(f);
  assert.strictEqual(r.status, 0, 'open completes over an edited planned ledger: ' + r.stderr);
  assert.strictEqual(warnings(r).length, 1, 'open reports the outside edit once: ' + r.stderr);
  assert.ok(warnings(r)[0].includes('ledger.md'), 'the warning names ledger.md');
  assert.deepStrictEqual(tampers(f), ['ledger.md'], 'one tamper line');
  assert.match(fs.readFileSync(ledgerFile(f), 'utf8'), /\*\*Step:\*\* plan/, 'open wrote the plan step');
  assert.strictEqual(warnings(write(f)).length, 0, 'reported once');
});


test('#trace: the same four, on `trace.log`.', () => {
  const f = fixture();
  write(f);
  fs.writeFileSync(traceFile(f), traceText(f).split('\n').slice(1).join('\n'));
  assertReportedOnce(f, 'trace.log', 'trace rewrite');
  sh(f.root, "sed -i.bak 's/ledger/LEDGER/' trace.log && rm trace.log.bak");
  assertReportedOnce(f, 'trace.log', 'trace sed -i');
  sh(f.root, 'echo "2026-01-01T00:00:00.000Z scope main edit impl x" >> trace.log');
  assertReportedOnce(f, 'trace.log', 'trace foreign append');
  fs.rmSync(traceFile(f));
  assertReportedOnce(f, 'trace.log', 'trace deletion');
});

test('#both: each file is reported on its own.', () => {
  const f = fixture();
  write(f);
  sh(f.root, 'echo a >> ledger.md; echo b >> trace.log');
  const r = write(f);
  assert.deepStrictEqual(warnings(r).map((w) => (w.includes('ledger.md') ? 'ledger.md' : 'trace.log')).sort(), ['ledger.md', 'trace.log']);
  assert.deepStrictEqual(tampers(f).sort(), ['ledger.md', 'trace.log']);
  assert.strictEqual(warnings(write(f)).length, 0);
});

for (const [label, garble] of [['absent', null], ['unreadable', '{not json']]) {
  test(`#no-digest: a run with no sidecar, or an unreadable one, is sealed on its first check and reports nothing. (${label})`, () => {
    const f = fixture();
    write(f);
    const side = path.join(f.root, 'digest.json');
    if (garble === null) fs.rmSync(side);
    else fs.writeFileSync(side, garble);
    sh(f.root, 'echo "an old release wrote this" >> trace.log');
    const r = write(f);
    assert.strictEqual(r.status, 0, r.stderr);
    assert.strictEqual(r.stderr, '', `${label} sidecar: nothing reported`);
    assert.deepStrictEqual(tampers(f), [], `${label} sidecar: no tamper line`);
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(side, 'utf8')).trace, sealOf(traceFile(f)), `${label} sidecar: sealed`);
    sh(f.root, 'echo "outside" >> ledger.md');
    assertReportedOnce(f, 'ledger.md', `${label} sidecar, then an edit`);
  });
}

test('#sanctioned: no tamper across ledger verbs, hook appends, parallel appenders, rotation, discard, and push then adopt.', async () => {
  const f = fixture();
  for (let i = 0; i < 4; i++) assert.strictEqual(write(f).stderr, '');
  sc(f, ['slice', '01', 'in-progress', '--root', f.root]);
  sc(f, ['step', 'set', 'implement', '--root', f.root]);
  // A hook append and eight parallel appenders, each its own process.
  const append = (tag, count) => new Promise((resolve) => {
    const code = `const { appendTrace } = require(${JSON.stringify(traceLogPath)});` +
      `for (let i = 0; i < ${count}; i++) appendTrace(${JSON.stringify(f.root)}, { slice: 's', agent: process.argv[1], kind: 'edit', fields: ['impl', 'f' + i] });`;
    const p = spawn(process.execPath, ['-e', code, tag], { stdio: 'ignore' });
    p.on('exit', (status) => resolve(status));
  });
  const statuses = await Promise.all(Array.from({ length: 8 }, (_, i) => append('a' + i, 25)));
  assert.deepStrictEqual(statuses, Array(8).fill(0));
  const lines = traceText(f).split('\n').filter(Boolean);
  assert.strictEqual(lines.filter((l) => l.split(' ')[3] === 'edit').length, 200, 'every parallel append landed whole');
  assert.ok(lines.every((l) => /^\d{4}-\d\d-\d\dT[\d:.]+Z \S+ \S+ \S+/.test(l)), 'no torn line');
  const r = write(f);
  assert.strictEqual(r.stderr, '', 'after hook and parallel appends: ' + r.stderr);
  assert.deepStrictEqual(tampers(f), []);
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(f.root, 'digest.json'), 'utf8')).trace, sealOf(traceFile(f)));
  // The lock leaves nothing behind.
  assert.ok(!fs.existsSync(path.join(f.root, 'digest.lock')), 'no lock left');
});

test('init\'s rotation: a closed run\'s trace moves aside, and the new run starts a fresh digest.', () => {
  const f = fixture();
  for (const s of ['merged', 'reviewed', 'documented', 'submitted', 'shipped', 'closed']) {
    const r = sc(f, ['stage', 'set', s, '--root', f.root]);
    assert.strictEqual(r.status, 0, `stage ${s}: ${r.stderr}`);
  }
  const re = sc(f, ['init', 'feat/demo', 'implementing'], sliceJson);
  assert.strictEqual(re.status, 0, re.stderr);
  assert.strictEqual(re.stderr, '', 'init over a closed run reports no tamper');
  assert.ok(fs.readdirSync(f.root).some((e) => /^trace-closed-.*\.log$/.test(e)), 'the old trace moved aside');
  assert.strictEqual(write(f).stderr, '', 'the verb after the rotation reports no tamper');
  assert.deepStrictEqual(tampers(f), []);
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

test('push then adopt: the ref carries the trace\'s digest, and an adopted run reports no tamper.', () => {
  const f = fixture();
  write(f);
  sc(f, ['step', 'set', 'implement', '--root', f.root]);
  const body = sc(f, ['publish', '--root', f.root]).stdout;
  const cleared = sc(f, ['step', 'clear', '--root', f.root]);
  assert.match(cleared.stdout, /run-state: sent/, cleared.stdout + cleared.stderr);
  const ref = 'refs/superdev/demo';
  const pushedTrace = git(['show', `${ref}:trace.log`], f.origin) + '\n';
  const pushed = sealOf(traceFile(f));
  assert.strictEqual(git(['show', `${ref}:trace.digest`], f.origin), `${Buffer.byteLength(pushedTrace)} ${crypto.createHash('sha256').update(pushedTrace).digest('hex')}`, 'trace.digest matches the pushed trace');
  assert.strictEqual(pushed.size, Buffer.byteLength(pushedTrace), 'the pushed trace is the local one');
  for (const e of fs.readdirSync(f.root)) fs.rmSync(path.join(f.root, e), { recursive: true, force: true });
  writeDod(f.root);
  const adopted = sc(f, ['adopt', '--root', f.root], body);
  assert.strictEqual(adopted.status, 0, adopted.stderr);
  assert.match(adopted.stdout, /run-state: fetched/, adopted.stdout);
  assert.strictEqual(adopted.stderr, '', 'adopt reports no tamper');
  assert.ok(!fs.existsSync(path.join(f.root, 'trace.digest')), 'the unpacked digest moves into the sidecar');
  const next = write(f);
  assert.strictEqual(next.stderr, '', 'the verb after adopt reports no tamper: ' + next.stderr);
  assert.deepStrictEqual(tampers(f), []);
  // An adopt that keeps the local trace keeps the local sidecar's trace digest: only the ledger, which adopt rebuilds, is sealed anew.
  const side = path.join(f.root, 'digest.json');
  const localTrace = JSON.parse(fs.readFileSync(side, 'utf8')).trace;
  fs.rmSync(ledgerFile(f));
  fs.writeFileSync(side, JSON.stringify({ trace: localTrace }) + '\n');
  const kept = sc(f, ['adopt', '--root', f.root], body);
  assert.strictEqual(kept.status, 0, kept.stderr);
  assert.match(kept.stdout, /kept the local trace\.log/, kept.stdout);
  assert.strictEqual(kept.stderr, '', 'an adopt that keeps its trace reports no tamper');
  assert.ok(JSON.parse(fs.readFileSync(side, 'utf8')).ledger, 'adopt sealed the ledger it rebuilt');
  assert.strictEqual(write(f).stderr, '', 'the verb after the keeping adopt reports no tamper');
});


test('#lock: a lock older than the stale age, or one whose token names a dead process, is broken at once, and an append waiting on it lands.', async () => {
  const f = fixture();
  const lock = path.join(f.root, 'digest.lock');
  const append = () => {
    const code = `const { appendTrace } = require(${JSON.stringify(traceLogPath)}); process.exit(appendTrace(${JSON.stringify(f.root)}, { kind: 'edit', fields: ['impl', 'late'] }) ? 0 : 3);`;
    const r = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', timeout: 60000, killSignal: 'SIGKILL' });
    assertSpawnDecided(r, 'append behind a lock');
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
  // and its 90 s bound kills it, which assertSpawnDecided reports as no verdict (INV-0009).
  const holder = spawn(process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(lock)}, process.pid + '-tok', { flag: 'wx' }); console.log('held'); setInterval(() => {}, 1000);`], { stdio: ['ignore', 'pipe', 'ignore'] });
  await new Promise((resolve) => holder.stdout.once('data', resolve));
  holder.kill('SIGKILL');
  await new Promise((resolve) => holder.on('exit', resolve));
  assert.ok(fs.existsSync(lock), 'the killed holder left its lock');
  const ahead = new Date(Date.now() + 3600 * 1000);
  fs.utimesSync(lock, ahead, ahead);
  const code = `const ok = require(${JSON.stringify(traceLogPath)}).appendTrace(${JSON.stringify(f.root)}, { kind: 'edit', fields: ['impl', 'late'] }); console.log(JSON.stringify({ ok }));`;
  const dead = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', timeout: 90000, killSignal: 'SIGKILL' });
  assertSpawnDecided(dead, 'append behind a dead holder');
  assert.ok(JSON.parse(dead.stdout).ok, 'an append lands behind the killed holder\'s lock');
  assert.strictEqual(traceText(f).split('\n').filter((l) => l.includes(' edit impl late')).length, 2, 'both appends landed');
  assert.ok(!fs.existsSync(lock), 'the lock was broken and released');
  assert.strictEqual(write(f).stderr, '', 'no tamper after the broken lock');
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
  const code = `const fs = require('fs'); const ok = require(${JSON.stringify(traceLogPath)}).appendTrace(${JSON.stringify(f.root)}, { kind: 'edit', fields: ['impl', 'waited'] });` +
    `console.log(ok && fs.existsSync(${JSON.stringify(marker)}) ? 'after' : 'before');`;
  const r = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', timeout: 60000, killSignal: 'SIGKILL' });
  assertSpawnDecided(r, 'append behind a live holder');
  assert.strictEqual(r.stdout.trim(), 'after', 'the append waited for the live holder and broke nothing');
  await new Promise((resolve) => (holder.exitCode !== null ? resolve() : holder.on('exit', resolve)));
  assert.ok(!fs.existsSync(path.join(f.root, 'digest.lock')), 'the lock is released');
});

// The holders hand off through marker files, never a clock: the first stays inside its hold until the second is inside its own,
// and the second stays inside until the test releases it. Each wait has a 30 s ceiling that only turns a hang into its own exit
// code, so a regressed lock fails with a decided verdict naming the wait (INV-0009).
test('#lock-owner: a holder whose lock was broken after the stale bound removes no lock but its own, so the holder after it keeps its lock.', async () => {
  const f = fixture();
  const lock = path.join(f.root, 'digest.lock');
  const secondIn = path.join(f.root, 'second-in');
  const release = path.join(f.root, 'release');
  const digestPath = require.resolve('../plugin/lib/run-digest.js');
  const waitFor = 'const waitFor = (file, code) => { const until = Date.now() + 30000; while (!require("fs").existsSync(file)) {' +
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
test('#adopt-race: a hook append that lands while adopt moves the trace into place is no tamper, however the two interleave.', async () => {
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
  if (exposed) fs.appendFileSync(traceFile(f), '2026-01-01T00:00:00.000Z scope main edit impl raced\n');
  fs.rmSync(lock, { force: true });
  await done;
  assert.ok(fs.existsSync(traceFile(f)), 'adopt unpacked the trace');
  if (!exposed) {
    const code = `process.exit(require(${JSON.stringify(traceLogPath)}).appendTrace(${JSON.stringify(f.root)}, { kind: 'edit', fields: ['impl', 'raced'] }) ? 0 : 3);`;
    const late = spawnSync(process.execPath, ['-e', code], { timeout: 60000, killSignal: 'SIGKILL' });
    assertSpawnDecided(late, 'append after adopt');
    assert.strictEqual(late.status, 0);
  }
  assert.ok(traceText(f).includes('edit impl raced'), 'the raced append is in the trace');
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(f.root, 'digest.json'), 'utf8')).trace, sealOf(traceFile(f)), 'the digest matches the trace with the append');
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
  assertReportedOnce(f, 'ledger.md', 'the tamper those verbs left stands for the next writer');
});

for (const argv of [['reusable', '--branch', 'main']]) {
  test(`#reusable: \`suite reusable\` re-seals the ledger when it records a reused run, so it checks the digest first whatever order its flags take, and its \`Suite\` header write reaches the trace as a ledger line. (${argv})`, () => {
    const f = fixture();
    const tip = git(['rev-parse', 'main'], f.repo);
    write(f);
    const code = `const { appendTrace } = require(${JSON.stringify(traceLogPath)});` +
      `appendTrace(${JSON.stringify(f.root)}, { slice: 's', kind: 'run', fields: ['full', 'pass', ${JSON.stringify(tip)}, 'clean', '-', '1', 'cmd', '.'] });`;
    sh(f.repo, `${JSON.stringify(process.execPath)} -e ${JSON.stringify(code)}`);
    sh(f.root, 'echo "outside" >> ledger.md');
    const label = argv.join(' ');
    const r = sc(f, ['suite', '--root', f.root, ...argv]);
    assert.strictEqual(r.status, 0, `${label}: ${r.stderr}`);
    assert.strictEqual(warnings(r).length, 1, `${label}: warns of the outside edit: ${r.stderr}`);
    assert.deepStrictEqual(tampers(f), ['ledger.md'], `${label}: one tamper line`);
    const lines = traceText(f).split('\n').map((l) => l.split(' '));
    const at = (pred) => lines.findIndex((l) => pred(l));
    const ledgerAt = at((l) => l[3] === 'ledger' && l[4] === 'suite' && l[5] === 'reusable');
    assert.ok(ledgerAt >= 0, `${label}: the Suite header write is a ledger line`);
    assert.ok(at((l) => l[3] === 'tamper') < ledgerAt, `${label}: the tamper line comes before the ledger write`);
    assert.strictEqual(warnings(write(f)).length, 0, `${label}: a later writer records no second tamper`);
    assert.deepStrictEqual(tampers(f), ['ledger.md'], `${label}: still one tamper line`);
    // A second call at the same tip finds the header current, so it accepts without writing and traces no ledger line.
    const reusableLines = () => traceText(f).split('\n').filter((l) => l.split(' ')[3] === 'ledger' && l.split(' ')[4] === 'suite' && l.split(' ')[5] === 'reusable').length;
    assert.strictEqual(reusableLines(), 1, `${label}: one ledger line before the second call`);
    const again = sc(f, ['suite', '--root', f.root, ...argv]);
    assert.strictEqual(again.status, 0, `${label}, second call: ${again.stderr}`);
    assert.strictEqual(reusableLines(), 1, `${label}: an accept that writes no header traces no ledger line`);
  });
}

test('#gone: no hook registration or module named ledger-guard or ledger-writes remains.', () => {
  const plugin = path.join(__dirname, '..', 'plugin');
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  assert.deepStrictEqual(walk(plugin).filter((p) => /ledger-guard|ledger-writes/.test(path.basename(p))), []);
  assert.doesNotMatch(fs.readFileSync(path.join(plugin, 'hooks', 'hooks.json'), 'utf8'), /ledger-guard/);
  assert.deepStrictEqual(fs.readdirSync(__dirname).filter((e) => /ledger-guard|ledger-writes/.test(e)), []);
});

