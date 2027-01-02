'use strict';

// Suite for plugin/scripts/scope.js's `prerun` verbs and `open --session`'s copy of the pre-run lock's records (ADR 0322, INV-0244,
// INV-0245): the lock path from a linked worktree, the .gitignore entry, the sweep, the listing, and the refusal of a bad session id.
// A fake `claude` first on PATH answers `claude agents --json` from a mode file beside it; every call runs as a child process.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { scopePath } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');

const SID = '3f2a9c1e-5b7d-4e8a-9c3b-1d2e3f4a5b6c';
const OTHER = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const dirs = [];
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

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
}, 'scope-prerun-template-');

// A repository, a linked worktree of it, and a `bin` holding the fake `claude` (`mode` `list` prints `list.json`, `fail` exits 3),
// which adds one character to `calls` per call. A call sees no `CLAUDE_CODE_SESSION_ID` but the one a case puts into `f.env`.
function fixture() {
  const copy = copyFixture(template(), 'scope-prerun-');
  dirs.push(copy);
  const repo = path.join(copy, 'repo');
  gitIn(['remote', 'set-url', 'origin', path.join(copy, 'origin')], repo);
  const wt = path.join(copy, 'wt');
  gitIn(['worktree', 'add', '-q', '-b', 'side', wt], repo);
  const bin = path.join(copy, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'claude'), [
    '#!/bin/sh', 'd=$(dirname "$0")', '[ "$1 $2" = "agents --json" ] || exit 9', 'printf x >> "$d/calls"',
    'case "$(cat "$d/mode")" in', ' fail) exit 3;;', ' *) cat "$d/list.json";; esac', ''].join('\n'), { mode: 0o755 });
  const f = { repo, wt, bin, locks: path.join(repo, '.superdev', 'locks') };
  f.listing = (...rows) => {
    fs.writeFileSync(path.join(bin, 'mode'), 'list');
    fs.writeFileSync(path.join(bin, 'list.json'), JSON.stringify(rows.map((r) => ({ pid: 1, kind: 'interactive', status: 'waiting', ...(typeof r === 'string' ? { sessionId: r } : r) }))));
  };
  f.unreadable = () => fs.writeFileSync(path.join(bin, 'mode'), 'fail');
  f.run = (argv, cwd = wt, input = '') => {
    const { CLAUDE_CODE_SESSION_ID, ...rest } = process.env;
    const env = { ...rest, ...f.env, PATH: bin + path.delimiter + process.env.PATH };
    const r = spawnDecided(process.execPath, [scopePath, ...argv], { cwd, encoding: 'utf8', env, input }, 'scope.js ' + argv[0]);
    return { status: r.status, out: r.stdout.replace(/\n$/, ''), err: r.stderr.trim() };
  };
  f.lockOf = (id) => path.join(f.locks, `${id}.lock`);
  f.age = (p, ms) => { const t = (Date.now() - ms) / 1000; fs.utimesSync(p, t, t); };
  return f;
}
const read = (p) => fs.readFileSync(p, 'utf8');

test('write then record from a linked worktree writes the lock in the main checkout and ignores .superdev/', () => {
  const f = fixture();
  f.listing(SID);
  assert.strictEqual(f.run(['prerun', 'write', '--session', SID, '--command', 'brainstorm']).out, '');
  assert.strictEqual(f.run(['prerun', 'record', '--session', SID, '#875']).status, 0);
  assert.strictEqual(read(f.lockOf(SID)), `pre-run\ncommand=brainstorm\nrecord=#875\nsession=${SID}\n`);
  assert.ok(read(path.join(f.repo, '.gitignore')).split('\n').includes('.superdev/'), '.gitignore names .superdev/');
  assert.ok(!fs.existsSync(path.join(f.wt, '.superdev')), 'nothing in the worktree');
  assert.strictEqual(gitIn(['status', '--porcelain', '--untracked-files=all'], f.repo).includes('.superdev'), false, 'no untracked lock');
  assert.strictEqual(gitIn(['status', '--porcelain', '--untracked-files=all'], f.wt).includes('.superdev'), false, 'no untracked lock from the worktree');
});

test('list prints the lock live while the listing names it, dead once it does not, and live by mtime when the listing is unreadable', () => {
  const f = fixture();
  f.listing({ sessionId: SID, name: 'Plan the thing' });
  f.run(['prerun', 'write', '--session', SID, '--command', 'plan']);
  f.run(['prerun', 'record', '--session', SID, '#875', '#876']);
  const cells = (o) => o.out.split('\t');
  let c = cells(f.run(['prerun', 'list']));
  assert.deepStrictEqual([c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[8]], ['live', 'other', '0m', 'plan', '-', '#875,#876', SID, 'Plan the thing']);
  assert.strictEqual(path.basename(c[7]), `${SID}.lock`);
  f.listing(OTHER);
  assert.strictEqual(cells(f.run(['prerun', 'list']))[0], 'dead');
  f.unreadable();
  f.age(f.lockOf(SID), 10 * 60 * 1000);
  c = cells(f.run(['prerun', 'list']));
  assert.deepStrictEqual([c[0], c[2], c[8]], ['live', '10m', '-']);
  f.age(f.lockOf(SID), 2 * 60 * 60 * 1000);
  assert.strictEqual(cells(f.run(['prerun', 'list']))[0], 'dead', 'an unreadable listing reads an old lock dead');
});

test('list prints no raw control character, and no invisible character of a session name', () => {
  const f = fixture();
  f.listing({ sessionId: SID, name: 'Plan\u009b\u200bthe thing' });
  assert.strictEqual(f.run(['prerun', 'write', '--session', SID, '--command', 'plan']).status, 0);
  assert.strictEqual(f.run(['prerun', 'record', '--session', SID, '#8\u009b\u200b75']).status, 0);
  const c = f.run(['prerun', 'list']).out.split('\t');
  assert.strictEqual(c[8], 'Plan\\u{9b}\\u{200b}the thing');
  assert.doesNotMatch(c.join(' '), /\u009b/);
  assert.doesNotMatch(c[8], /\u200b/);
});

test('list writes nothing and leaves the mtime; a lock without a holder prints no line', () => {
  const f = fixture();
  f.unreadable();
  f.run(['prerun', 'write', '--session', SID, '--command', 'plan']);
  assert.strictEqual(read(f.lockOf(SID)), 'pre-run\n', 'no holder lines without a listing naming the session');
  assert.strictEqual(f.run(['prerun', 'list']).out, '');
  f.listing(SID);
  f.run(['prerun', 'write', '--session', SID, '--command', 'plan']);
  f.age(f.lockOf(SID), 5 * 60 * 1000);
  const before = fs.statSync(f.lockOf(SID)).mtimeMs;
  f.run(['prerun', 'list']);
  assert.strictEqual(fs.statSync(f.lockOf(SID)).mtimeMs, before);
});

test('write removes a lock whose session the listing does not name, and keeps every lock when the listing is unreadable', () => {
  const f = fixture();
  fs.mkdirSync(f.locks, { recursive: true });
  const gone = f.lockOf(OTHER);
  const body = `pre-run\ncommand=plan\nsession=${OTHER}\n`;
  fs.writeFileSync(gone, body);
  f.age(gone, 60 * 1000);
  f.unreadable();
  f.run(['prerun', 'write', '--session', SID, '--command', 'plan']);
  assert.strictEqual(read(gone), body, 'kept on an unreadable listing');
  f.listing(SID);
  f.run(['prerun', 'write', '--session', SID, '--command', 'plan']);
  assert.ok(!fs.existsSync(gone), 'removed once a readable listing omits it');
  assert.ok(fs.existsSync(f.lockOf(SID)), 'own lock stays');
});

test('the sweep keeps a lock newer than the listing, a symbolic link, and a lock the listing names', () => {
  const f = fixture();
  f.listing(SID, OTHER);
  fs.mkdirSync(f.locks, { recursive: true });
  const named = f.lockOf(OTHER);
  fs.writeFileSync(named, `pre-run\ncommand=plan\nsession=${OTHER}\n`);
  const ghost = '99999999-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
  const future = f.lockOf(ghost);
  fs.writeFileSync(future, `pre-run\ncommand=plan\nsession=${ghost}\n`);
  f.age(future, -60 * 60 * 1000);
  const target = path.join(f.repo, 'target');
  fs.writeFileSync(target, 'x');
  const link = f.lockOf('11111111-4e5f-4a6b-8c7d-9e0f1a2b3c4d');
  fs.symlinkSync(target, link);
  f.run(['prerun', 'write', '--session', SID, '--command', 'plan']);
  assert.ok(fs.existsSync(named) && fs.existsSync(future), 'listed and newer locks stay');
  assert.ok(fs.lstatSync(link).isSymbolicLink() && read(target) === 'x', 'the link and its target stay');
});

test('a bad session id writes no file anywhere; a record with a newline adds no line', () => {
  const f = fixture();
  f.listing(SID);
  for (const bad of ['../x', '', '${CLAUDE_SESSION_ID}']) {
    const r = f.run(['prerun', 'write', '--session', bad, '--command', 'brainstorm']);
    assert.strictEqual(r.status, 0);
    assert.match(r.out, /^prerun write: /);
  }
  assert.strictEqual(f.run(['prerun', 'write', '--command', 'plan']).status, 0, 'no --session at all');
  assert.ok(!fs.existsSync(path.join(f.repo, '.superdev')) && !fs.existsSync(path.join(f.repo, 'x.lock')) && !fs.existsSync(path.join(f.repo, '..', 'x.lock')));
  f.run(['prerun', 'write', '--session', SID, '--command', 'plan']);
  f.run(['prerun', 'record', '--session', SID, '#1\nsession=evil\ncommand=plan']);
  const lines = read(f.lockOf(SID)).trimEnd().split('\n');
  assert.strictEqual(lines.filter((l) => l.startsWith('session=')).length, 1);
  assert.deepStrictEqual(lines, ['pre-run', 'command=plan', 'record=#1 session=evil command=plan', `session=${SID}`]);
});

test('a record with no reference, as an unquoted #<n> leaves it in a shell, prints one line and changes nothing', () => {
  const f = fixture();
  f.listing(SID);
  f.run(['prerun', 'write', '--session', SID, '--command', 'plan']);
  const before = read(f.lockOf(SID));
  const r = f.run(['prerun', 'record', '--session', SID]);
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.out, 'prerun record: no reference given, nothing recorded');
  assert.strictEqual(read(f.lockOf(SID)), before);
});

test('a plan re-run by the session that holds the run lock opens again, and abandon takes --session to pass the same lock', () => {
  const f = fixture();
  f.listing(SID);
  const o = f.run(['open', 'fix/repro', '--base', 'main', '--session', SID], f.repo);
  assert.strictEqual(o.out.split('\n')[0], 'cut', o.err);
  const again = f.run(['open', 'fix/repro', '--base', 'main', '--session', SID], f.repo);
  assert.strictEqual(again.out.split('\n')[0], 'existing', again.err);
  const other = f.run(['open', 'fix/repro', '--base', 'main', '--session', OTHER], f.repo);
  assert.strictEqual(other.out.split('\n')[0], 'locked', 'a different session stays locked out');
  const root = path.join(f.repo, '.superdev', 'scopes', 'repro');
  const refused = f.run(['abandon', 'inventory', '--root', root, '--base', 'main'], f.repo);
  assert.notStrictEqual(refused.status, 0);
  assert.match(refused.err, /held by the live session/);
  assert.notStrictEqual(f.run(['abandon', 'inventory', '--root', root, '--base', 'main', '--session', OTHER], f.repo).status, 0, 'another session is refused');
  const own = f.run(['abandon', 'inventory', '--root', root, '--base', 'main', '--session', SID], f.repo);
  assert.strictEqual(own.status, 0, own.err);
});

test('open --session copies the pre-run lock records into run.lock, and list names it under the run root', () => {
  const f = fixture();
  f.listing(SID);
  f.run(['prerun', 'write', '--session', SID, '--command', 'plan'], f.repo);
  f.run(['prerun', 'record', '--session', SID, '#875'], f.repo);
  const o = f.run(['open', 'fix/repro', '--base', 'main', '--session', SID], f.repo);
  assert.strictEqual(o.out.split('\n')[0], 'cut', o.err);
  const lock = path.join(f.repo, '.superdev', 'scopes', 'repro', 'run.lock');
  assert.ok(read(lock).split('\n').includes('record=#875'), read(lock));
  assert.ok(fs.existsSync(f.lockOf(SID)), 'the pre-run lock stays');
  const nonce = o.out.match(/^lock (\w+)$/m)[1];
  f.run(['prerun', 'record', '--session', SID, '#900'], f.repo);
  f.run(['open', 'fix/repro', '--base', 'main', '--session', SID, '--lock', nonce], f.repo);
  assert.deepStrictEqual(read(lock).split('\n').filter((l) => l.startsWith('record=')), ['record=#875', 'record=#900']);
  const rows = f.run(['prerun', 'list'], f.repo).out.split('\n').map((l) => l.split('\t'));
  assert.ok(rows.some((c) => c[7] === lock && c[5] === '#875,#900'), 'the run lock is listed');
});

test('open --session under a revised label copies the pre-run lock records into the new run.lock', () => {
  const f = fixture();
  f.listing(SID);
  f.run(['prerun', 'write', '--session', SID, '--command', 'plan'], f.repo);
  f.run(['prerun', 'record', '--session', SID, '#875'], f.repo);
  assert.strictEqual(f.run(['open', 'fix/repro', '--base', 'main', '--session', SID], f.repo).out.split('\n')[0], 'cut');
  const o = f.run(['open', 'fix/repro-two', '--base', 'main', '--session', SID], f.repo);
  assert.strictEqual(o.out.split('\n')[0], 'cut', o.err);
  const lock = path.join(f.repo, '.superdev', 'scopes', 'repro-two', 'run.lock');
  assert.ok(read(lock).split('\n').includes('record=#875'), read(lock));
});

test('open --session writes no holder lines, and so no record line, when the listing is unreadable', () => {
  const f = fixture();
  fs.mkdirSync(f.locks, { recursive: true });
  fs.writeFileSync(f.lockOf(SID), `pre-run\ncommand=plan\nrecord=#875\nsession=${SID}\n`);
  f.unreadable();
  const o = f.run(['open', 'fix/repro', '--base', 'main', '--session', SID], f.repo);
  assert.strictEqual(o.out.split('\n')[0], 'cut', o.err);
  const lock = read(path.join(f.repo, '.superdev', 'scopes', 'repro', 'run.lock'));
  assert.ok(!lock.includes('record='), lock);
});

test('the sweep judges a lock with no holder lines by its file stem', () => {
  const f = fixture();
  fs.mkdirSync(f.locks, { recursive: true });
  const bare = f.lockOf(OTHER);
  fs.writeFileSync(bare, 'pre-run\n');
  f.age(bare, 60 * 1000);
  f.listing(SID);
  f.run(['prerun', 'write', '--session', SID, '--command', 'plan']);
  assert.ok(!fs.existsSync(bare), 'a holder-less lock of an unlisted session is removed');
});

test('list and remove refuse --command, which only write takes', () => {
  const f = fixture();
  f.listing(SID);
  f.run(['prerun', 'write', '--session', SID, '--command', 'plan']);
  for (const argv of [['list', '--command', 'plan'], ['remove', '--command', 'plan']]) {
    const r = f.run(['prerun', ...argv]);
    assert.notStrictEqual(r.status, 0, argv[0]);
    assert.match(r.err, /unrecognized argument "--command"/, argv[0]);
  }
  const rec = f.run(['prerun', 'record', '--session', SID, '--command', 'plan', '#875']);
  assert.notStrictEqual(rec.status, 0, 'record');
  assert.match(rec.err, /unrecognized argument "--command"/, 'record');
  assert.ok(!f.run(['prerun', 'list', '--session', SID]).out.includes('--command'), 'no record was written');
});

test('list marks the --session holder own, and a name with a tab, newline, or | prints on one line', () => {
  const f = fixture();
  f.listing({ sessionId: SID, name: 'a\tb\nc|d' });
  f.run(['prerun', 'write', '--session', SID, '--command', 'brainstorm']);
  const own = f.run(['prerun', 'list', '--session', SID]);
  assert.strictEqual(own.out.split('\n').length, 1);
  const c = own.out.split('\t');
  assert.strictEqual(c.length, 9);
  assert.deepStrictEqual([c[1], c[8]], ['own', 'a b c d']);
  assert.strictEqual(f.run(['prerun', 'list', '--session', OTHER]).out.split('\t')[1], 'other');
});

test('remove deletes the own lock only, and a write that cannot succeed prints one line and exits 0', () => {
  const f = fixture();
  f.listing(SID, OTHER);
  f.run(['prerun', 'write', '--session', SID, '--command', 'plan']);
  f.run(['prerun', 'write', '--session', OTHER, '--command', 'plan']);
  f.run(['prerun', 'remove', '--session', SID]);
  assert.ok(!fs.existsSync(f.lockOf(SID)) && fs.existsSync(f.lockOf(OTHER)));
  fs.rmSync(f.locks, { recursive: true });
  fs.writeFileSync(f.locks, 'a file where the directory belongs');
  const r = f.run(['prerun', 'write', '--session', SID, '--command', 'plan']);
  assert.strictEqual(r.status, 0);
  assert.match(r.out, /^prerun write: [^\n]+$/);
});

test('list shows an invisible character of a session name as an escape and prints a record as written.', () => {
  const f = fixture();
  f.listing({ sessionId: SID, name: 'Pl\u200ban' });
  f.run(['prerun', 'write', '--session', SID, '--command', 'plan']);
  f.run(['prerun', 'record', '--session', SID, '#8\u2764\ufe0f']);
  const c = f.run(['prerun', 'list']).out.split('\t');
  assert.deepStrictEqual([c[5], c[8]], ['#8\u2764\ufe0f', 'Pl\\u{200b}an']);
});

// ---- A run between two steps: a run lock with no holder and a `last=` line (ADR 0374, INV-0166) ----

// Writes the run lock of scope `slug` as `lines`, `ageMs` old, and returns its path.
const runLock = (f, slug, lines, ageMs = 0) => {
  const p = path.join(f.repo, '.superdev', 'scopes', slug, 'run.lock');
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, lines.join('\n') + '\n');
  f.age(p, ageMs);
  return p;
};
const rows = (o) => o.out.split('\n').filter(Boolean).map((l) => l.split('\t'));
const between = (o) => rows(o).filter((c) => c[0] === 'between').map((c) => path.basename(path.dirname(c[7])));

test('a review step that ends in a busy or waiting session leaves its run listed as between for another session, and a new step ends that', () => {
  for (const status of ['busy', 'waiting']) {
    const f = fixture();
    f.listing({ sessionId: SID, name: 'Work\u200b it|now', status });
    f.env = { CLAUDE_CODE_SESSION_ID: SID };
    const root = path.join(f.repo, '.superdev', 'scopes', 'demo');
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(path.join(root, 'dod.md'), '- [ ] x\n');
    f.run(['init', 'fix/demo', 'implementing'], f.repo, '{"anchor":"#1 — t","slices":[]}');
    const lock = runLock(f, 'demo', ['implement abc']);
    f.run(['step', 'set', 'implement', '--root', root, '--session', SID]);
    fs.writeFileSync(lock, 'implement abc\n');
    assert.strictEqual(f.run(['stage', 'set', 'merged', '--root', root]).status, 0);
    assert.deepStrictEqual(between(f.run(['prerun', 'list', '--session', OTHER])), ['demo'], 'the change from implement to review');
    f.run(['step', 'set', 'review', '--root', root, '--session', SID]);
    assert.deepStrictEqual(rows(f.run(['prerun', 'list', '--session', OTHER])).map((c) => c[0]), ['live']);
    f.run(['step', 'clear', '--root', root]);
    const c = rows(f.run(['prerun', 'list', '--session', OTHER]));
    assert.deepStrictEqual(c, [['between', 'other', '0m', '-', '-', '-', SID, lock, 'Work\\u{200b} it now']]);
    f.run(['step', 'set', 'document', '--root', root]);
    assert.strictEqual(f.run(['prerun', 'list', '--session', OTHER]).out, '', 'a new step with no session removes the trace of the last one');
    f.run(['step', 'block', '--root', root]);
    assert.strictEqual(f.run(['prerun', 'list', '--session', OTHER]).out, '', 'a blocked step names no session');
  }
});

test('no between row while the session is idle, unlisted, without a status, unreadable, or the caller\'s own, whatever the lock\'s age', () => {
  const f = fixture();
  runLock(f, 'demo', ['implement abc', `last=${SID}`], 2 * 60 * 60 * 1000);
  const list = (session = OTHER) => f.run(['prerun', 'list', '--session', session]);
  f.listing({ sessionId: SID, status: 'busy' });
  assert.deepStrictEqual(rows(list()).map((c) => [c[0], c[2]]), [['between', '120m']]);
  assert.deepStrictEqual(between(f.run(['prerun', 'list'])), ['demo'], 'no --session');
  assert.strictEqual(list(SID).out, '', 'the caller\'s own');
  assert.strictEqual(list(SID.toUpperCase()).out, '', 'the caller\'s own in upper case');
  f.listing({ sessionId: SID, status: 'idle' });
  assert.strictEqual(list().out, '');
  f.listing({ sessionId: OTHER, status: 'busy' });
  assert.strictEqual(list().out, '');
  for (const status of [undefined, null, 1]) {
    f.listing({ sessionId: SID, status });
    assert.strictEqual(list().out, '', `status ${status}`);
  }
  f.unreadable();
  assert.strictEqual(list().out, '');
});

test('a session that holds another run lock or a pre-run lock, with or without holder lines, gives its earlier run no between row', () => {
  for (const slug of ['aaa', 'zzz']) {
    const f = fixture();
    f.listing({ sessionId: SID, status: 'busy' });
    runLock(f, 'demo', ['implement abc', `last=${SID}`]);
    runLock(f, slug, ['implement def', 'command=review', 'step=review', `session=${SID}`]);
    assert.deepStrictEqual(rows(f.run(['prerun', 'list'])).map((c) => c[0]), ['live'], slug);
  }
  for (const lines of [['pre-run'], ['pre-run', 'command=plan', `session=${SID}`]]) {
    const f = fixture();
    f.listing({ sessionId: SID, status: 'busy' });
    runLock(f, 'demo', ['implement abc', `last=${SID}`]);
    fs.mkdirSync(f.locks, { recursive: true });
    fs.writeFileSync(f.lockOf(SID), lines.join('\n') + '\n');
    assert.deepStrictEqual(between(f.run(['prerun', 'list'])), []);
  }
});

test('of several locks that name one session as the last, only the newest by mtime is between, in either order, and each session counts alone', () => {
  for (const [aaa, zzz, want] of [[1000, 60000, 'aaa'], [60000, 1000, 'zzz']]) {
    const f = fixture();
    f.listing({ sessionId: SID, status: 'busy' }, { sessionId: OTHER, status: 'waiting' });
    runLock(f, 'aaa', ['implement a', `last=${SID}`], aaa);
    runLock(f, 'mmm', ['implement m', `last=${OTHER}`], 120000);
    runLock(f, 'zzz', ['implement z', `last=${SID}`], zzz);
    assert.deepStrictEqual(between(f.run(['prerun', 'list'])).sort(), [want, 'mmm'].sort());
  }
});

test('list reads the session list once for several locks, and not at all where no lock has a holder or a last= line', () => {
  const f = fixture();
  const calls = () => { try { return read(path.join(f.bin, 'calls')).length; } catch { return 0; } };
  f.listing({ sessionId: SID, status: 'busy' });
  runLock(f, 'plain', ['implement abc']);
  f.run(['prerun', 'list']);
  assert.strictEqual(calls(), 0);
  runLock(f, 'demo', ['implement abc', `last=${SID}`]);
  runLock(f, 'other', ['implement abc', 'command=review', `session=${OTHER}`]);
  f.run(['prerun', 'list']);
  assert.strictEqual(calls(), 1);
});
