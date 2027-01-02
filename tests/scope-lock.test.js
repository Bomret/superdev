'use strict';

// Suite for plugin/scripts/scope.js's `lock` verb (INV-0196, INV-0013): implement's entry liveness verdict from the ledger's
// stage and the run lock's age. The verb only reads, so each case builds its own run root in a temporary directory.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { call } = require('./scope-setup');

const HOUR = 60 * 60 * 1000;
const dirs = [];
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

// A run root at `stage` (null writes no ledger) whose lock was last modified `ageMs` ago (null writes no lock).
function setup({ stage = 'implementing', ageMs = null, content = 'plan abc123\n' }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-lock-'));
  dirs.push(root);
  if (stage !== null) fs.writeFileSync(path.join(root, 'ledger.md'), `# Run state\n\n**Stage:** ${stage}\n`);
  if (ageMs !== null) {
    const lock = path.join(root, 'run.lock');
    fs.writeFileSync(lock, content);
    const t = new Date(Date.now() - ageMs);
    fs.utimesSync(lock, t, t);
  }
  return root;
}
const lock = (root) => call(['lock', '--root', root]);
const ok = (root) => {
  const r = lock(root);
  assert.ok(r.ok, 'lock should not refuse: ' + r.err);
  return r.out;
};

test('proceed: stage planned at any lock age, no lock, a lock over an hour old.', () => {
  assert.strictEqual(ok(setup({ stage: 'planned', ageMs: 1000 })), 'proceed planned', 'planned with a fresh lock');
  assert.strictEqual(ok(setup({ stage: 'planned', ageMs: 5 * HOUR })), 'proceed planned', 'planned with an old lock');
  assert.strictEqual(ok(setup({ stage: 'implementing' })), 'proceed absent', 'no lock');
  assert.strictEqual(ok(setup({ stage: 'implementing', ageMs: 2 * HOUR })), 'proceed stale 120m', 'a two-hour-old lock');
});

test('live: a ten-minute-old lock at implementing prints its age, the stage, and the content on one line.', () => {
  assert.strictEqual(
    ok(setup({ stage: 'implementing', ageMs: 10 * 60 * 1000, content: 'plan abc123\nsecond line\n' })),
    'live 10m implementing plan abc123',
    'a fresh lock at another stage is live, and the line prints the first line alone'
  );
});

test('The boundary is plan-open\'s: a lock of exactly one hour is stale, and a lock dated in the future is live.', () => {
  assert.strictEqual(ok(setup({ stage: 'implementing', ageMs: HOUR })), 'proceed stale 60m', 'exactly one hour old is stale');
  assert.strictEqual(ok(setup({ stage: 'implementing', ageMs: HOUR - 60 * 1000 })), 'live 59m implementing plan abc123', 'a minute under the bound is live');
  assert.strictEqual(ok(setup({ stage: 'implementing', ageMs: -10 * 60 * 1000 })), 'live -10m implementing plan abc123', 'a future-dated lock reads as fresh');
});

test('A lock that is no regular file is refused with one line naming it.', () => {
  const root = setup({ stage: 'implementing' });
  fs.mkdirSync(path.join(root, 'run.lock'));
  const r = lock(root);
  assert.ok(!r.ok && /run lock .*run\.lock.* a directory/.test(r.err) && !r.err.includes('\n'), 'a directory lock is refused: ' + r.err);
});

test('A symlink lock is refused', () => {
  const root = setup({ stage: 'implementing' });
  fs.writeFileSync(path.join(root, 'target'), 'x');
  fs.symlinkSync(path.join(root, 'target'), path.join(root, 'run.lock'));
  const r = lock(root);
  assert.ok(!r.ok && /symbolic link/.test(r.err) && !r.err.includes('\n'), 'a symlink lock is refused: ' + r.err);
});

test('The refusal holds at stage planned too, as `open` refuses it.', () => {
  const root = setup({ stage: 'planned' });
  fs.mkdirSync(path.join(root, 'run.lock'));
  const r = lock(root);
  assert.ok(!r.ok && /a directory/.test(r.err) && !r.err.includes('\n'), 'a directory lock is refused at planned: ' + r.err);
});

test('A symlink lock is refused at stage planned too', () => {
  const root = setup({ stage: 'planned' });
  fs.writeFileSync(path.join(root, 'target'), 'x');
  fs.symlinkSync(path.join(root, 'target'), path.join(root, 'run.lock'));
  const r = lock(root);
  assert.ok(!r.ok && /symbolic link/.test(r.err) && !r.err.includes('\n'), 'a symlink lock is refused at planned: ' + r.err);
});

test('An unreadable ledger is one `lock:` refusal line.', () => {
  const root = setup({ stage: null });
  fs.mkdirSync(path.join(root, 'ledger.md'));
  const r = lock(root);
  assert.ok(!r.ok && /^lock: cannot read the ledger/.test(r.err.trim()) && !r.err.trim().includes('\n'), 'an unreadable ledger is refused: ' + r.err);
});

test('An empty lock prints no trailing space.', () => {
  assert.strictEqual(ok(setup({ stage: 'implementing', ageMs: 10 * 60 * 1000, content: '' })), 'live 10m implementing', 'an empty lock leaves no trailing space');
});

test('A root that is no directory, and a leftover argument, are refused.', () => {
  assert.ok(!call(['lock', '--root', path.join(os.tmpdir(), 'scope-lock-no-such-dir')]).ok, 'a missing root is refused');
  assert.ok(!call(['lock', '--root', setup({}), 'extra']).ok, 'a leftover argument is refused');
});

test('The verb leaves the lock\'s mtime and content as they were.', () => {
  const root = setup({ stage: 'implementing', ageMs: 10 * 60 * 1000 });
  const p = path.join(root, 'run.lock');
  const before = fs.statSync(p).mtimeMs;
  ok(root);
  assert.strictEqual(fs.statSync(p).mtimeMs, before, 'mtime unchanged');
  assert.strictEqual(fs.readFileSync(p, 'utf8'), 'plan abc123\n', 'content unchanged');
  assert.ok(!fs.existsSync(path.join(root, 'trace.jsonl')), 'no trace record written');
});

// ---- A lock that names its holder session (INV-0244, INV-0245, ADR 0322) ----
// A fake `claude` first on PATH answers `claude agents --json` from a mode file beside it. `open` and `abandon` run as child processes
// under that PATH; the repository is a copy of one template with a bare `origin`.

const { execFileSync } = require('node:child_process');
const { scopePath } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');
const { readLock } = require('../plugin/lib/run-lock.js');

const SID = '3f2a9c1e-5b7d-4e8a-9c3b-1d2e3f4a5b6c';
const OTHER = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';

const gitIn = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const template = templateOnce((dir) => {
  const repo = path.join(dir, 'repo');
  const origin = path.join(dir, 'origin');
  fs.mkdirSync(repo);
  fs.mkdirSync(origin);
  gitIn(['init', '-q', '--bare', '-b', 'main'], origin);
  gitIn(['init', '-q', '-b', 'main'], repo);
  gitIn(['config', 'user.email', 'test@example.com'], repo);
  gitIn(['config', 'user.name', 'test'], repo);
  fs.mkdirSync(path.join(repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'docs', 'agents', 'code-management.md'), '- **Remote:** `origin`.\n');
  fs.writeFileSync(path.join(repo, 'README.md'), 'x\n');
  gitIn(['add', '.'], repo);
  gitIn(['commit', '-q', '-m', 'init'], repo);
  gitIn(['remote', 'add', 'origin', origin], repo);
  gitIn(['push', '-q', 'origin', 'main'], repo);
}, 'scope-lock-template-');

// A repository, and a `bin` directory holding the fake `claude` (`mode` picks its answer: `list` prints `list.json`, `fail`, `junk`,
// `empty`, or `hang`, which records its pid in `pid` and sleeps) and a link to git alone, for the `absent` PATH. A call sees no
// `CLAUDE_CODE_SESSION_ID` of the session that runs the suite, only what the case puts into `f.env`.
function fixture() {
  const copy = copyFixture(template(), 'scope-lock-');
  dirs.push(copy);
  const repo = path.join(copy, 'repo');
  gitIn(['remote', 'set-url', 'origin', path.join(copy, 'origin')], repo);
  const bin = path.join(copy, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'claude'), [
    '#!/bin/sh', 'd=$(dirname "$0")', '[ "$1 $2" = "agents --json" ] || exit 9',
    'case "$(cat "$d/mode")" in', ' fail) exit 3;;', ' junk) echo nope;;', " empty) echo '[]';;",
    ' hang) echo $$ > "$d/pid"; exec sleep 600;;', ' *) cat "$d/list.json";; esac', ''].join('\n'), { mode: 0o755 });
  const only = path.join(copy, 'only-git');
  fs.mkdirSync(only);
  fs.symlinkSync(execFileSync('which', ['git'], { encoding: 'utf8' }).trim(), path.join(only, 'git'));
  const f = { copy, repo, bin, only, root: path.join(repo, '.superdev', 'scopes', 'repro') };
  f.listing = (...ids) => {
    fs.writeFileSync(path.join(bin, 'mode'), 'list');
    fs.writeFileSync(path.join(bin, 'list.json'), JSON.stringify(ids.map((id) => ({ pid: 1, kind: 'interactive', sessionId: id, status: 'waiting' }))));
  };
  f.mode = (m) => fs.writeFileSync(path.join(bin, 'mode'), m);
  f.lock = path.join(f.root, 'run.lock');
  f.age = (ms) => { const t = (Date.now() - ms) / 1000; fs.utimesSync(f.lock, t, t); };
  f.run = (argv, { absent = false } = {}) => {
    const { CLAUDE_CODE_SESSION_ID, ...rest } = process.env;
    const env = { ...rest, ...f.env, PATH: absent ? only : bin + path.delimiter + process.env.PATH };
    const r = spawnDecided(process.execPath, [scopePath, ...argv], { cwd: repo, encoding: 'utf8', env }, 'scope.js ' + argv[0]);
    return { status: r.status, out: r.stdout.trim(), err: r.stderr.trim(), word: r.stdout.split('\n')[0] };
  };
  f.open = (extra = [], o) => f.run(['open', 'fix/repro', '--base', 'main', ...extra], o);
  f.abandon = (o) => f.run(['abandon', 'inventory', '--root', f.root, '--base', 'main', '--remote', 'origin'], o);
  f.verb = (o) => f.run(['lock', '--root', f.root], o);
  return f;
}
const withStage = (f, stage) => {
  const p = path.join(f.root, 'ledger.md');
  fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(/\*\*Stage:\*\* \w+/, `**Stage:** ${stage}`));
};

test('a plan lock past the hour whose holder the session list names stays live: open stops locked, abandon refuses naming the session, lock reads live', () => {
  const f = fixture();
  f.listing(SID);
  const first = f.open(['--session', SID]);
  assert.strictEqual(first.word, 'cut', first.err);
  const nonce = first.out.match(/^lock (\w+)$/m)[1];
  assert.strictEqual(fs.readFileSync(f.lock, 'utf8'), `plan ${nonce}\ncommand=plan\nstep=plan\nsession=${SID}\n`);
  f.age(61 * 60 * 1000);
  const second = f.open();
  assert.strictEqual(second.word, 'locked', second.out + second.err);
  assert.strictEqual(second.status, 3);
  assert.ok(!/^lock /m.test(second.out), 'no new nonce');
  const ab = f.abandon();
  assert.strictEqual(ab.status, 1);
  assert.ok(ab.err.includes(SID) && !/goes stale at/.test(ab.err), ab.err);
  withStage(f, 'implementing');
  assert.match(f.verb().out, /^live 61m implementing plan \w+$/);
});

test('a holder the session list does not name reads by nothing but its age: lock proceeds stale, open and abandon proceed under the hour', () => {
  const f = fixture();
  f.listing(SID);
  f.open(['--session', SID]);
  f.listing(OTHER);
  f.age(10 * 60 * 1000);
  withStage(f, 'implementing');
  assert.strictEqual(f.verb().out, 'proceed stale 10m');
  withStage(f, 'planned');
  const ab = f.abandon();
  assert.strictEqual(ab.status, 0, ab.err);
  assert.ok(ab.out.includes('\tstale') || /lock\b.*stale/.test(ab.out), ab.out);
  const again = f.open();
  assert.strictEqual(again.word, 'existing', again.out + again.err);
});

for (const mode of ['fail', 'junk', 'empty', 'hang', 'absent']) {
  test(`an unreadable session list (${mode}) judges a holder lock by its mtime, a hang is reaped`, () => {
    const f = fixture();
    f.listing(SID);
    f.open(['--session', SID]);
    withStage(f, 'implementing');
    f.mode(mode === 'absent' ? 'fail' : mode);
    const o = { absent: mode === 'absent' };
    f.age(61 * 60 * 1000);
    assert.strictEqual(f.verb(o).out, 'proceed stale 61m');
    f.age(10 * 60 * 1000);
    assert.match(f.verb(o).out, /^live 10m implementing plan \w+$/);
    if (mode === 'fail') {
      withStage(f, 'planned');
      const opened = f.open(['--session', OTHER], o);
      assert.strictEqual(opened.word, 'locked', opened.out + opened.err);
      const ab = f.abandon(o);
      assert.strictEqual(ab.status, 1);
      assert.match(ab.err, /goes stale at/);
    }
    if (mode === 'hang') {
      const pid = Number(fs.readFileSync(path.join(f.bin, 'pid'), 'utf8'));
      assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' }, 'the hung listing is reaped');
    }
  });
}

test('holder lines change no printed lock text, no abandon token, and no nonce; implement locks read as before', () => {
  const f = fixture();
  f.listing(SID);
  f.open();
  const nonce = fs.readFileSync(f.lock, 'utf8').split(' ')[1].trim();
  f.age(61 * 60 * 1000);
  const plain = f.abandon();
  assert.strictEqual(plain.status, 0, plain.err);
  assert.match(plain.out, /^token [0-9a-f]+$/m);
  assert.match(plain.out, /lock\b.*stale/);
  fs.writeFileSync(f.lock, `plan ${nonce}\ncommand=plan\nstep=plan\nsession=${OTHER}\n`);
  f.age(61 * 60 * 1000);
  assert.strictEqual(f.abandon().out, plain.out, 'same token and lock item');
  fs.writeFileSync(f.lock, `plan ${nonce}\nnote=extra\n`);
  f.age(61 * 60 * 1000);
  assert.strictEqual(f.abandon().out, plain.out, 'a later non-holder line changes no token');
  const a = setup({ stage: 'implementing', ageMs: 10 * 60 * 1000, content: 'plan abc123\n' });
  const b = setup({ stage: 'implementing', ageMs: 10 * 60 * 1000, content: `plan abc123\ncommand=plan\nstep=plan\nrecord=x\nsession=${SID}\n` });
  fs.writeFileSync(path.join(f.bin, 'mode'), 'list');
  fs.writeFileSync(path.join(f.bin, 'list.json'), JSON.stringify([{ sessionId: SID }]));
  const saved = process.env.PATH;
  process.env.PATH = f.bin + path.delimiter + saved;
  try { assert.strictEqual(ok(b), ok(a), 'the same live line'); } finally { process.env.PATH = saved; }
  assert.strictEqual(readLock(path.join(b, 'run.lock'), 'x').nonce, 'abc123');
  const c = setup({ stage: 'implementing', ageMs: 1000, content: 'implement abc123\nplan deadbeef\n' });
  assert.strictEqual(readLock(path.join(c, 'run.lock'), 'x').nonce, null, 'a later plan line is no nonce');
  assert.strictEqual(ok(setup({ stage: 'implementing', ageMs: 5000, content: 'conducted 3f2a9c1e\n' })), 'live 0m implementing conducted 3f2a9c1e');
});

test('open --session writes holder lines only for a valid id the listing names, and a repeat --lock call keeps them', () => {
  for (const bad of ['../../x', 'not-a-uuid', '{session_id}', '-', '', null]) {
    const f = fixture();
    f.listing(SID);
    const r = f.open(bad === null ? ['--session'] : ['--session', bad]);
    assert.strictEqual(r.word, 'cut', r.err);
    assert.match(fs.readFileSync(f.lock, 'utf8'), /^plan \w+\n$/, `no holder for ${bad}`);
  }
  const unlisted = fixture();
  unlisted.listing(OTHER);
  unlisted.open(['--session', SID]);
  assert.match(fs.readFileSync(unlisted.lock, 'utf8'), /^plan \w+\n$/, 'a listing that does not name the id');
  const f = fixture();
  f.listing(SID);
  const first = f.open(['--session', SID]);
  const nonce = first.out.match(/^lock (\w+)$/m)[1];
  const before = fs.readFileSync(f.lock, 'utf8');
  const again = f.open(['--lock', nonce]);
  assert.strictEqual(again.word, 'existing', again.out + again.err);
  assert.strictEqual(fs.readFileSync(f.lock, 'utf8'), before);
});

// ---- A step's end strips the holder lines (INV-0244, ADR 0322) ----
// `step clear`, `step block`, and a stage move rewrite a lock that carries holder lines to its first line, so the lock reads by its mtime.

const ENDS = {
  'step clear': (f) => f.run(['step', 'clear', '--root', f.root]),
  'step block': (f) => f.run(['step', 'block', '--root', f.root]),
  'stage set': (f) => f.run(['stage', 'set', 'merged', '--root', f.root]),
};
for (const [name, end] of Object.entries(ENDS)) {
  for (const standing of [true, false]) {
    test(`${name} ${standing ? 'with' : 'without'} a standing step leaves a holder lock as its first line, judged by its mtime`, () => {
      const f = fixture();
      f.listing(SID);
      const opened = f.open(['--session', SID]);
      const nonce = opened.out.match(/^lock (\w+)$/m)[1];
      withStage(f, 'implementing');
      if (standing) assert.strictEqual(f.run(['step', 'set', 'implement', '--root', f.root, '--session', SID]).status, 0);
      else {
        // `open` leaves step `plan` standing: clear it, then put the holder lines back.
        assert.strictEqual(f.run(['step', 'clear', '--root', f.root]).status, 0);
        fs.writeFileSync(f.lock, `plan ${nonce}\ncommand=plan\nstep=plan\nsession=${SID}\n`);
      }
      f.age(10 * 60 * 1000);
      assert.match(f.verb().out, /^live 10m /, 'the listed holder keeps it live');
      f.listing(OTHER);
      assert.strictEqual(f.verb().out, 'proceed stale 10m', 'the holder is judged by its mtime alone once the listing omits it');
      f.listing(SID);
      f.age(61 * 60 * 1000);
      assert.match(f.verb().out, /^live 61m /, 'the listed holder keeps an old lock live');
      const r = end(f);
      assert.strictEqual(r.status, 0, r.err);
      assert.strictEqual(fs.readFileSync(f.lock, 'utf8'), `plan ${nonce}\n`);
      f.listing(OTHER);
      if (standing) {
        assert.match(f.verb().out, /^live 0m /, 'the fresh mtime reads live with the old holder unlisted');
        f.age(61 * 60 * 1000);
      } else {
        assert.strictEqual(f.verb().out, 'proceed stale 61m', 'no trace record, so the strip keeps the old mtime');
      }
      f.listing(SID);
      assert.strictEqual(f.verb().out, 'proceed stale 61m', 'the old mtime reads stale though a listing names the old holder');
    });
  }
}

test('a step end leaves an absent lock absent, a symlinked lock and its target untouched, and a holder-free lock byte-identical', () => {
  for (const end of Object.values(ENDS)) {
    const absent = fixture();
    absent.open();
    withStage(absent, 'implementing');
    fs.rmSync(absent.lock);
    assert.strictEqual(end(absent).status, 0);
    assert.ok(!fs.existsSync(absent.lock), 'no lock created');

    const linked = fixture();
    linked.open();
    withStage(linked, 'implementing');
    const target = path.join(linked.copy, 'target.lock');
    const body = `plan abc\ncommand=plan\nsession=${SID}\n`;
    fs.writeFileSync(target, body);
    fs.rmSync(linked.lock);
    fs.symlinkSync(target, linked.lock);
    assert.strictEqual(end(linked).status, 0);
    assert.ok(fs.lstatSync(linked.lock).isSymbolicLink());
    assert.strictEqual(fs.readFileSync(target, 'utf8'), body, 'the target is untouched');

    const plain = fixture();
    plain.open();
    withStage(plain, 'implementing');
    fs.writeFileSync(plain.lock, 'plan abc\nnote=x\n');
    assert.strictEqual(end(plain).status, 0);
    assert.strictEqual(fs.readFileSync(plain.lock, 'utf8'), 'plan abc\nnote=x\n');
  }
});

test('a step end rewrites a holder lock through a replacement file, so a name that still links the lock keeps its bytes', () => {
  for (const end of Object.values(ENDS)) {
    const f = fixture();
    f.listing(SID);
    f.open(['--session', SID]);
    withStage(f, 'implementing');
    const before = fs.readFileSync(f.lock, 'utf8');
    const link = path.join(f.copy, 'lock.link');
    fs.linkSync(f.lock, link);
    assert.strictEqual(end(f).status, 0);
    assert.strictEqual(fs.readFileSync(f.lock, 'utf8'), before.split('\n')[0] + '\n', 'the lock reads as its first line');
    assert.strictEqual(fs.readFileSync(link, 'utf8'), before, 'the old file was never truncated');
  }
});

test('a step end refreshes a holder-free lock\'s mtime as every trace line does and rewrites no byte, and leaves a directory at the lock path alone', () => {
  for (const end of Object.values(ENDS)) {
    const plain = fixture();
    plain.open();
    withStage(plain, 'implementing');
    const before = fs.readFileSync(plain.lock, 'utf8');
    plain.age(61 * 60 * 1000);
    assert.strictEqual(end(plain).status, 0);
    assert.strictEqual(fs.readFileSync(plain.lock, 'utf8'), before);
    assert.ok(Date.now() - fs.statSync(plain.lock).mtimeMs < 10 * 60 * 1000, 'the end verb\'s trace line refreshed the mtime');

    const dir = fixture();
    dir.open();
    withStage(dir, 'implementing');
    fs.rmSync(dir.lock);
    fs.mkdirSync(dir.lock);
    end(dir);
    assert.ok(fs.lstatSync(dir.lock).isDirectory(), 'the directory stays');
    assert.deepStrictEqual(fs.readdirSync(dir.lock), [], 'nothing is written into it');
  }
});

// ---- A chain step's `step set --session` names its session as the holder (INV-0244, ADR 0329) ----

// An implementing run whose plan lock carries no holder, and `step set <step>` with `extra` arguments.
const implementing = () => {
  const f = fixture();
  f.open();
  withStage(f, 'implementing');
  f.nonce = fs.readFileSync(f.lock, 'utf8').split('\n')[0].split(' ')[1];
  f.set = (step, extra = [], o) => f.run(['step', 'set', step, '--root', f.root, ...extra], o);
  return f;
};

test('step set review --session <listed id> holds an old lock live for lock, prerun list, open, and abandon; step clear lets it read stale', () => {
  const f = implementing();
  f.listing(SID);
  const r = f.set('review', ['--session', SID]);
  assert.strictEqual(r.status, 0, r.err);
  assert.strictEqual(fs.readFileSync(f.lock, 'utf8'), `plan ${f.nonce}\ncommand=review\nstep=review\nsession=${SID}\n`);
  f.age(2 * HOUR);
  assert.strictEqual(f.verb().out, `live 120m implementing plan ${f.nonce}`, 'lock prints the first line alone');
  assert.match(f.run(['prerun', 'list']).out, new RegExp(`^live\\tother\\t120m\\treview\\treview\\t-\\t${SID}\\t`, 'm'));
  // `open` takes only a planned run; the standing step and its holder are what it judges.
  withStage(f, 'planned');
  const opened = f.open(['--session', OTHER]);
  assert.strictEqual(opened.word, 'locked', opened.out + opened.err);
  const ab = f.abandon();
  assert.strictEqual(ab.status, 1);
  assert.ok(ab.err.includes(SID), ab.err);
  assert.strictEqual(f.run(['step', 'clear', '--root', f.root]).status, 0);
  assert.strictEqual(fs.readFileSync(f.lock, 'utf8'), `plan ${f.nonce}\n`);
  withStage(f, 'implementing');
  f.age(2 * HOUR);
  assert.strictEqual(f.verb().out, 'proceed stale 120m');
});

test('a step holder leaves abandon\'s token as the plan lock\'s first line gives it', () => {
  const f = implementing();
  withStage(f, 'planned');
  f.age(2 * HOUR);
  const plain = f.abandon();
  assert.match(plain.out, /^token [0-9a-f]+$/m);
  f.listing(SID);
  f.set('review', ['--session', SID]);
  f.listing(OTHER);
  f.age(2 * HOUR);
  assert.strictEqual(f.abandon().out, plain.out, 'the same token and lock item');
});

for (const mode of ['fail', 'empty']) {
  test(`step set --session with the listing ${mode === 'fail' ? 'failing' : 'naming no session'} writes no holder, and the lock reads by its mtime`, () => {
    const f = implementing();
    f.mode(mode);
    assert.strictEqual(f.set('review', ['--session', SID]).status, 0);
    assert.strictEqual(fs.readFileSync(f.lock, 'utf8'), `plan ${f.nonce}\n`);
    f.age(2 * HOUR);
    assert.strictEqual(f.verb().out, 'proceed stale 120m');
  });
}

test('step set with no --session, a bare --session, or one holding no session id strips an earlier step\'s holder and succeeds', () => {
  for (const extra of [[], ['--session'], ['--session', '{session_id}'], ['--session', ''], ['--session', 'not-a-uuid']]) {
    const f = implementing();
    f.listing(SID);
    f.set('implement', ['--session', SID]);
    assert.match(fs.readFileSync(f.lock, 'utf8'), /session=/);
    const r = f.set('review', extra);
    assert.strictEqual(r.status, 0, `${JSON.stringify(extra)}: ${r.err}`);
    assert.strictEqual(fs.readFileSync(f.lock, 'utf8'), `plan ${f.nonce}\n`, JSON.stringify(extra));
  }
});

test('step set --session in a run root with no run.lock succeeds and creates none', () => {
  const f = implementing();
  fs.rmSync(f.lock);
  f.listing(SID);
  const r = f.set('review', ['--session', SID]);
  assert.strictEqual(r.status, 0, r.err);
  assert.ok(!fs.existsSync(f.lock));
});

// ---- The line `last=<session id>` a step's end leaves (INV-0244, INV-0245, ADR 0374) ----

const CLOSERS = { 'step clear': ENDS['step clear'], 'stage set': ENDS['stage set'] };
const body = (f) => fs.readFileSync(f.lock, 'utf8');

for (const [name, end] of Object.entries(CLOSERS)) {
  test(`${name} leaves the first line and one lowercase last= line, over a holder lock, over implement's own lock, and after an earlier closer`, () => {
    const f = implementing();
    f.listing(SID);
    f.env = { CLAUDE_CODE_SESSION_ID: SID.toUpperCase() };
    f.set('implement', ['--session', SID]);
    assert.strictEqual(end(f).status, 0);
    assert.strictEqual(body(f), `plan ${f.nonce}\nlast=${SID}\n`, 'over a holder lock');
    f.env = { CLAUDE_CODE_SESSION_ID: OTHER };
    assert.strictEqual(f.run(['step', 'clear', '--root', f.root]).status, 0);
    assert.strictEqual(body(f), `plan ${f.nonce}\nlast=${OTHER}\n`, 'a second closer in a row leaves one line');

    const own = implementing();
    own.env = { CLAUDE_CODE_SESSION_ID: SID };
    own.set('implement');
    fs.writeFileSync(own.lock, 'implement abc\n');
    assert.strictEqual(end(own).status, 0);
    assert.strictEqual(body(own), `implement abc\nlast=${SID}\n`, 'over a lock without a holder');
  });

  test(`${name} without a session id in its environment writes no last= line and removes an earlier one`, () => {
    for (const env of [{}, { CLAUDE_CODE_SESSION_ID: '' }, { CLAUDE_CODE_SESSION_ID: 'not-a-uuid' }]) {
      const f = implementing();
      f.env = env;
      fs.writeFileSync(f.lock, `implement abc\nlast=${SID}\n`);
      assert.strictEqual(end(f).status, 0);
      assert.strictEqual(body(f), 'implement abc\n', JSON.stringify(env));
    }
  });
}

test('step block writes no last= line and removes an earlier one', () => {
  const f = implementing();
  f.env = { CLAUDE_CODE_SESSION_ID: SID };
  f.set('review');
  fs.writeFileSync(f.lock, 'implement abc\n');
  f.run(['step', 'block', '--root', f.root]);
  assert.strictEqual(body(f), 'implement abc\n');
  fs.writeFileSync(f.lock, `implement abc\nlast=${SID}\n`);
  f.run(['step', 'block', '--root', f.root]);
  assert.strictEqual(body(f), 'implement abc\n');
});

test('a same-stage or refused stage set and a refused step set leave a last= line; a successful step set removes it, with a holder or without', () => {
  const f = implementing();
  f.listing(SID);
  f.env = { CLAUDE_CODE_SESSION_ID: OTHER };
  const line = `implement abc\nlast=${SID}\n`;
  fs.writeFileSync(f.lock, line);
  assert.strictEqual(f.run(['stage', 'set', 'implementing', '--root', f.root]).status, 0);
  assert.notStrictEqual(f.run(['stage', 'set', 'planned', '--root', f.root]).status, 0);
  assert.notStrictEqual(f.set('nonsense').status, 0);
  assert.strictEqual(body(f), line);
  assert.strictEqual(f.set('review').status, 0);
  assert.strictEqual(body(f), 'implement abc\n', 'no holder recorded');
  fs.writeFileSync(f.lock, line);
  assert.strictEqual(f.set('review', ['--session', SID]).status, 0);
  assert.strictEqual(body(f), `implement abc\ncommand=review\nstep=review\nsession=${SID}\n`, 'a holder recorded');
});

test('writing and removing the last= line keeps an old lock\'s mtime where no trace record refreshes it, so the lock stays stale', () => {
  const f = implementing();
  f.env = { CLAUDE_CODE_SESSION_ID: SID };
  f.run(['step', 'clear', '--root', f.root]);
  fs.writeFileSync(f.lock, 'implement abc\n');
  for (const [env, want] of [[{ CLAUDE_CODE_SESSION_ID: SID }, `implement abc\nlast=${SID}\n`], [{}, 'implement abc\n']]) {
    f.env = env;
    f.age(2 * HOUR);
    const before = fs.statSync(f.lock).mtimeMs;
    assert.strictEqual(f.run(['step', 'clear', '--root', f.root]).status, 0);
    assert.strictEqual(body(f), want);
    assert.strictEqual(Math.round(fs.statSync(f.lock).mtimeMs), Math.round(before));
    assert.strictEqual(f.verb().out, 'proceed stale 120m');
  }
});

test('a closer with a session id creates no lock, and leaves a symbolic link and a directory alone', () => {
  for (const end of Object.values(CLOSERS)) {
    const make = () => { const f = implementing(); f.env = { CLAUDE_CODE_SESSION_ID: SID }; return f; };
    const absent = make();
    fs.rmSync(absent.lock);
    assert.strictEqual(end(absent).status, 0);
    assert.ok(!fs.existsSync(absent.lock));

    const linked = make();
    const target = path.join(linked.copy, 'target.lock');
    fs.writeFileSync(target, 'plan abc\n');
    fs.rmSync(linked.lock);
    fs.symlinkSync(target, linked.lock);
    assert.strictEqual(end(linked).status, 0);
    assert.ok(fs.lstatSync(linked.lock).isSymbolicLink());
    assert.strictEqual(fs.readFileSync(target, 'utf8'), 'plan abc\n');

    const dir = make();
    fs.rmSync(dir.lock);
    fs.mkdirSync(dir.lock);
    assert.strictEqual(end(dir).status, 0);
    assert.deepStrictEqual(fs.readdirSync(dir.lock), []);
  }
});

test('a last= line changes no lock text, no abandon token, and no nonce, and a repeated open and a revise begin write a lock without it', () => {
  const f = implementing();
  f.listing(OTHER);
  withStage(f, 'planned');
  f.age(2 * HOUR);
  const plain = f.abandon();
  assert.match(plain.out, /^token [0-9a-f]+$/m);
  fs.writeFileSync(f.lock, `plan ${f.nonce}\nlast=${SID}\n`);
  f.age(2 * HOUR);
  assert.strictEqual(f.abandon().out, plain.out);
  withStage(f, 'implementing');
  f.age(10 * 60 * 1000);
  assert.strictEqual(f.verb().out, `live 10m implementing plan ${f.nonce}`);
  withStage(f, 'planned');
  const again = f.open(['--lock', f.nonce]);
  assert.strictEqual(again.word, 'existing', again.out + again.err);
  assert.strictEqual(body(f), `plan ${f.nonce}\n`);

  const r = implementing();
  r.listing(SID);
  r.run(['step', 'clear', '--root', r.root]);
  fs.writeFileSync(r.lock, `implement abc\nlast=${OTHER}\n`);
  const begun = r.run(['revise', 'begin', '--root', r.root, '--session', SID]);
  assert.strictEqual(begun.status, 0, begun.err);
  assert.strictEqual(body(r), `revise ${SID}\ncommand=plan\nstep=plan\nsession=${SID}\n`);
});

test('live: the stage and the lock content print no control or invisible character.', () => {
  const EVIL = '\u001b[31m\u009b\u200b';
  assert.strictEqual(
    ok(setup({ stage: `implementing${EVIL}`, ageMs: 10 * 60 * 1000, content: `plan\tab${EVIL}c123\n` })),
    'live 10m implementing plan abc123'
  );
});
