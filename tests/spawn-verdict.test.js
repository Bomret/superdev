'use strict';

// Suite for tests/spawn-verdict.js. Tests the assertSpawnDecided helper that guards against
// misattributing kills (timeout, signal) and launch failures to behaviour verdicts. Each case is a
// real spawnSync call — not a hand-built object literal — so what's asserted is the helper's
// verdict on what Node actually returns, the premise a hand-built literal only restates. That
// premise mattered here: an earlier revision of this suite hand-built the launch-failure shape as
// `{status: null, signal: null, error}`, which is also what a real ENOENT produces, but is NOT what
// a real EPIPE produces (`{status: 0, signal: null, error}` — a completed run) — the literal
// couldn't tell the two apart, and the helper's guard shipped reading every `error` as "never
// started" until a real spawn exposed the gap.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { assertSpawnDecided, boundFromSamples, shq, spawnDecided } = require('./spawn-verdict');

test('boundFromSamples: a fast sample floors the bound at 1000 ms, and each sample runs once per index 0..2.', () => {
  const seen = [];
  assert.equal(boundFromSamples((i) => seen.push(i)), 1000, 'a fast sample gives the 1000 ms floor');
  assert.deepStrictEqual(seen, [0, 1, 2], 'the sample runs three times');
});

test('boundFromSamples: a slower sample lifts the bound to ten times the slowest run, measured in this same run (INV-0009).', () => {
  let slowest = 0;
  const bound = boundFromSamples(() => {
    const started = Date.now();
    const r = spawnSync('sleep', ['0.2']);
    assertSpawnDecided(r, 'boundFromSamples slow sample');
    slowest = Math.max(slowest, Date.now() - started);
  });
  assert.ok(bound >= 10 * slowest, `bound ${bound} ms is at least ten times the slowest sample, ${slowest} ms`);
});

test('shq: a `$`, a backtick, a quote, a backslash, and a space reach `sh -c` as written (triage #1380).', () => {
  const weird = "a$HOME`true`'\"b c\\d";
  const echoed = spawnDecided('sh', ['-c', `printf %s ${shq(weird)}`], { encoding: 'utf8' }, 'shq round trip');
  assert.equal(echoed.stdout, weird, 'shq passes the string through the shell as written');
});

test('shq: a shell script written under a hostile TMPDIR, the shape tests/scope-containment.test.js writes its git wrappers and payloads in, touches the marker it names (triage #1380).', () => {
  const hostile = fs.mkdtempSync(path.join(os.tmpdir(), 'sv-$HOME `true` \'q-'));
  try {
    const marker = path.join(hostile, 'marker');
    const script = path.join(hostile, 'payload.sh');
    fs.writeFileSync(script, `#!/bin/sh\ntouch ${shq(marker)}\n`, { mode: 0o755 });
    const r = spawnDecided(script, [], {}, 'hostile TMPDIR script');
    assert.ok(fs.existsSync(marker), 'the script touched the marker inside the hostile directory');
  } finally {
    fs.rmSync(hostile, { recursive: true, force: true });
  }
});

// Node sets both signal (killSignal) and error (ETIMEDOUT). The helper must check signal first, so it names the kill,
// not "never started".
test('timeout kill: a real child outliving a short timeout.', () => {
  const result = spawnSync('sleep', ['5'], { timeout: 100, killSignal: 'SIGKILL' });
  try {
    assertSpawnDecided(result, 'timeout kill test');
    assert.fail('timeout kill should throw');
  } catch (e) {
    assert.match(e.message, /killed by its own bound/, 'timeout kill message names the kill, not a behaviour');
    assert.match(e.message, /SIGKILL/, 'timeout kill message includes the signal name');
  }
});

test('launch failure: a real nonexistent binary. status and signal are both null — the OS never got as far as running a process to report a status or kill.', () => {
  const result = spawnSync('this-binary-does-not-exist-spawn-verdict-selftest');
  try {
    assertSpawnDecided(result, 'launch failure test');
    assert.fail('launch failure should throw');
  } catch (e) {
    assert.match(e.message, /spawn never started/, 'launch failure message says it never started');
  }
});

// The helper must not throw — the call site's own assertion then checks the status.
test('genuine decided failure: a real child that exits non-zero. status is set, signal and error are both absent.', () => {
  const result = spawnSync(process.execPath, ['-e', 'process.exit(1)']);
  assert.doesNotThrow(() => {
    assertSpawnDecided(result, 'genuine failure test');
  }, 'genuine decided failure must not throw');
});

// Not producible with a literal one-liner spawn portably (it depends on a pipe actually backing up before the writer
// notices the reader is gone), so this drives it directly: pipe stdin into a child that exits immediately without
// ever reading it.
test('EPIPE on a completed run: a real child that exits before draining a payload larger than the pipe buffer. status is set (the process ran to completion) and error is EPIPE — a process that reported a status started, whatever error also carries.', () => {
  const result = spawnSync(process.execPath, ['-e', 'process.exit(0)'], {
    input: Buffer.alloc(2 * 1024 * 1024, 'x'), // larger than the OS pipe buffer
  });
  // Confirms the case this block claims to exercise actually happened — without this, a platform
  // that stops racing the EPIPE here would leave `doesNotThrow` trivially true on a plain success,
  // and the EPIPE-but-decided shape would silently drop out of coverage.
  assert.ok(result.error, 'the write must have raced an EPIPE for this case to test what it claims');
  assert.equal(result.error.code, 'EPIPE', 'the raced error is EPIPE specifically');
  assert.doesNotThrow(() => {
    assertSpawnDecided(result, 'EPIPE-on-success test');
  }, 'a completed run must not throw, even when writing its input raced an EPIPE');
});

test('fixture-git.js appends to a pre-existing GIT_CONFIG_* set instead of clobbering it, and a second require adds nothing.', () => {
  const probe = "require('./tests/fixture-git');require('./tests/fixture-git');" +
    "const e=process.env;console.log([e.GIT_CONFIG_COUNT,e.GIT_CONFIG_KEY_0,e.GIT_CONFIG_KEY_1,e.GIT_CONFIG_VALUE_1," +
    "e.GIT_CONFIG_KEY_2,e.GIT_CONFIG_VALUE_2,e.GIT_CONFIG_KEY_3,e.GIT_CONFIG_VALUE_3].join());";
  const r = spawnDecided(process.execPath, ['-e', probe], {
    cwd: require('node:path').join(__dirname, '..'),
    encoding: 'utf8',
    env: { ...process.env, GIT_FIXTURE_GPGSIGN: '', GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'safe.directory', GIT_CONFIG_VALUE_0: '*' }
  }, 'fixture-git probe');
  assert.equal(r.stdout.trim(), '4,safe.directory,commit.gpgsign,false,maintenance.auto,false,gc.auto,0',
    'fixture-git keeps KEY_0 and appends gpgsign, maintenance.auto, and gc.auto from index 1');
});

// Git drops `GIT_CONFIG_COUNT` from the environment of a push's receiving side, so only a config file reaches it there.
test('A push to a fixture remote under fixture-git.js starts no auto maintenance in that remote, which could repack a template while copyFixture copies it.', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fixture-push-'));
  try {
    const probe = `require(${JSON.stringify(path.join(__dirname, 'fixture-git'))});
      const git = (...args) => require('node:child_process').execFileSync('git', args, { stdio: ['ignore', 'pipe', 'inherit'] });
      git('init', '-q', '--bare', 'origin');
      git('init', '-q', 'a');
      git('-C', 'a', '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'x');
      process.env.GIT_TRACE = '1';
      git('-C', 'a', 'push', '-q', '../origin', 'HEAD:main');`;
    const r = spawnDecided(process.execPath, ['-e', probe], {
      cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_FIXTURE_GPGSIGN: '', GIT_CONFIG_SYSTEM: '' }
    }, 'fixture push probe');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /unpack-objects|index-pack/, 'the trace shows the receiving side');
    assert.doesNotMatch(r.stderr, /maintenance run|gc --auto/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Every hang guard takes `SPAWN_CEILING_MS`, so a fixed bound a spawn runs under (`timeout: <digits>`, `killAfterMs: <digits>`)
// or a fixed kill window (a `setTimeout` that kills, with a literal of four digits or more), or a fixed poll window (a loop
// count of three digits or more beside a sleep) shortens the ceiling again.
// The allowlist holds each bound that is itself the behaviour under test: a caller bound a case configures, or a short bound
// that proves a kill is named. Each entry is a file, the option, and its literal.
test('no suite fixes a hang-guard bound or a poll window outside the named allowlist.', () => {
  const allowed = [
    ['main-work-tree.test.js', 'timeout', '300'],
    ['spawn-verdict.test.js', 'timeout', '100'],
    ['update-check.test.js', 'timeout', '0'],
  ];
  const hits = [];
  for (const file of fs.readdirSync(__dirname).filter((f) => f.endsWith('.js'))) {
    const lines = fs.readFileSync(path.join(__dirname, file), 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (/^\s*\/\//.test(line)) return;
      for (const m of line.matchAll(/\b(timeout|killAfterMs):\s*(\d+)(?!\d|\s*page)/g)) {
        if (!allowed.some(([f, opt, n]) => f === file && opt === m[1] && n === m[2])) hits.push(`${file}:${i + 1}: ${m[0]}`);
      }
      if (/setTimeout\([^;]*kill[^;]*\b\d{4,}\b/.test(line)) hits.push(`${file}:${i + 1}: a fixed kill window`);
      // A fixed wait window: a bash `seq` of three digits or more, or a JS loop counting to three digits or more that waits
      // within its next two lines. A verdict window a case configures derives from `VERDICT_WINDOW_MS`, so it holds no such literal.
      if (/\bseq\s+\d{3,}/.test(line)) hits.push(`${file}:${i + 1}: a fixed poll window (seq)`);
      if (/\bfor\s*\([^;]*;\s*\w+\s*<=?\s*\d{3,}\s*;/.test(line) && /setTimeout|sleep|Atomics\.wait/.test(lines.slice(i, i + 3).join('\n'))) {
        hits.push(`${file}:${i + 1}: a fixed poll window (loop count)`);
      }
    });
  }
  assert.deepStrictEqual(hits, [], 'a fixed bound replaces SPAWN_CEILING_MS:\n' + hits.join('\n'));
});
