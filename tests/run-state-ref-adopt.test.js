'use strict';

// Suite for the run-state fetch of `scope.js adopt` (ADR 0202, INV-0179, INV-0009). Real repositories and a
// real bare remote throughout. The seeded repository, its remote, and a clone of that remote are built once per
// process and copied per case.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { scopePath, sliceJson, writeOperatorConfig } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { assertSpawnDecided, SPAWN_CEILING_MS } = require('./spawn-verdict');
const { pushRunState } = require('../plugin/lib/run-state-ref.js');
const { publishText } = require('../plugin/lib/run-state.js');

after(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});

const SCOPE = 'push-scope';
const ref = `refs/superdev/${SCOPE}`;
const made = [];

function git(args, cwd, input) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'ignore'] }).trim();
}

const template = templateOnce((dir) => {
  const repo = path.join(dir, 'repo');
  const origin = path.join(dir, 'origin');
  fs.mkdirSync(repo);
  fs.mkdirSync(origin);
  git(['init', '-q', '--bare', '-b', 'main'], origin);
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 'test@example.com'], repo);
  git(['config', 'user.name', 'test'], repo);
  git(['config', 'maintenance.auto', 'false'], repo);
  fs.mkdirSync(path.join(repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'docs', 'agents', 'code-management.md'), '# CM\n\n- **Remote:** `origin`. Confirm.\n');
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  git(['remote', 'add', 'origin', origin], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  const clone = path.join(dir, 'clone');
  git(['clone', '-q', origin, clone], dir);
  fs.writeFileSync(path.join(dir, 'body.md'), seed({ a: repo, rootA: path.join(repo, '.superdev', 'scopes', SCOPE) }));
}, 'run-state-adopt-template-');

// `a`: the machine that ran the scope and pushed its state. `b`: a fresh clone of the remote. `body`: the snapshot `a`
// published, the anchor body an adopt reads.
function fixture() {
  const copy = copyFixture(template(), 'run-state-adopt-');
  made.push(copy);
  const origin = path.join(copy, 'origin');
  const a = path.join(copy, 'repo');
  const b = path.join(copy, 'clone');
  git(['remote', 'set-url', 'origin', origin], a);
  git(['remote', 'set-url', 'origin', origin], b);
  const rootA = path.join(a, '.superdev', 'scopes', SCOPE);
  const rootB = path.join(b, '.superdev', 'scopes', SCOPE);
  const body = fs.readFileSync(path.join(copy, 'body.md'), 'utf8');
  return { a, b, origin, rootA, rootB, body };
}

function run(args, cwd, input, env = {}) {
  const r = spawnSync(process.execPath, [scopePath, ...args], {
    cwd, input, encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL', env: { ...process.env, ...env },
  });
  assertSpawnDecided(r, 'scope.js ' + args[0]);
  return r;
}

// Machine A holds a ledger, a trace, reports, and an interface file, and has pushed them. Returns the snapshot. The
// template runs it once.
function seed(f) {
  const r = run(['init', `feat/${SCOPE}`, 'planned'], f.a, sliceJson);
  assert.strictEqual(r.status, 0, r.stderr);
  fs.writeFileSync(path.join(f.rootA, 'trace.jsonl'), '{"ts":"2026-01-01T00:00:00.000Z","slice":"scope","kind":"step","op":"set","name":"plan"}\n');
  fs.writeFileSync(path.join(f.rootA, 'interfaces.md'), 'iface\n');
  fs.mkdirSync(path.join(f.rootA, 'reports', 'S1'), { recursive: true });
  fs.writeFileSync(path.join(f.rootA, 'reports', 'S1', 'progress.md'), 'p\n');
  fs.writeFileSync(path.join(f.rootA, 'reports', 'S1', 'blob.bin'), Buffer.from([0, 255, 254, 10, 0]));
  assert.match(pushRunState(f.rootA, f.a), /run-state: sent/);
  return publishText(f.rootA);
}

// Replaces the remote ref with a parentless commit of the given `mktree` lines.
function plant(f, lines) {
  const tree = git(['mktree', '--missing'], f.origin, lines.join('\n') + '\n');
  const c = git(['-c', 'user.name=x', '-c', 'user.email=x@x', 'commit-tree', tree, '-m', 'x'], f.origin);
  git(['update-ref', ref, c], f.origin);
}

function listing(dir) {
  const out = [];
  const walk = (d) => {
    for (const n of fs.readdirSync(d)) {
      const p = path.join(d, n);
      if (fs.statSync(p).isDirectory()) walk(p);
      else out.push(path.relative(dir, p));
    }
  };
  walk(dir);
  // trace.jsonl: its content is judged where it matters. digest.json: the run's digest sidecar (ADR 0227), which every ledger write
  // creates and the run state never carries.
  return out.filter((n) => n !== 'trace.jsonl' && n !== 'digest.json').sort();
}

test('#fresh-clone: the ref\'s files come back byte for byte, and the next push succeeds.', () => {
  const f = fixture();
  const { body } = f;
  const r = run(['adopt', '--root', f.rootB], f.b, body);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /run-state: fetched/, r.stdout);
  for (const p of ['trace.jsonl', 'interfaces.md', 'reports/S1/progress.md', 'reports/S1/blob.bin']) {
    const a = fs.readFileSync(path.join(f.rootA, p));
    const b = fs.readFileSync(path.join(f.rootB, p));
    // adopt records nothing, so the trace comes back byte for byte too.
    assert.ok(b.equals(a), p);
  }
  // The next `step clear` push, driven through the CLI, succeeds.
  assert.strictEqual(run(['step', 'set', 'review', '--root', f.rootB], f.b).status, 0);
  const cleared = run(['step', 'clear', '--root', f.rootB], f.b);
  assert.strictEqual(cleared.status, 0, cleared.stderr);
  assert.match(cleared.stdout, /run-state: sent/, cleared.stdout);
});

// A noteless anchor line takes the ref's verdict, so implement's ticks, which never reach the anchor, survive a
// resume on another machine; a noted anchor line, a review verdict, wins over the ref's older one (ADR 0206).
test('#dod-from-ref: the ref\'s dod.md merges into the copy the adopt step wrote from the anchor body.', () => {
  const f = fixture();
  const { body } = f;
  fs.writeFileSync(path.join(f.rootA, 'dod.md'), '- [x] works — S1 — met: the test passes\n- [ ] fast — S1 — not met: 3 s\n');
  assert.match(pushRunState(f.rootA, f.a), /run-state: sent/);
  fs.mkdirSync(f.rootB, { recursive: true });
  fs.writeFileSync(path.join(f.rootB, 'dod.md'), '- [ ] works — S1\n- [x] fast — S1 — met: 80 ms\n');
  const r = run(['adopt', '--root', f.rootB], f.b, body);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /dod\.md merged into the local copy, 1 verdict from the ref/, r.stdout);
  assert.strictEqual(fs.readFileSync(path.join(f.rootB, 'dod.md'), 'utf8'), '- [x] works — S1 — met: the test passes\n- [x] fast — S1 — met: 80 ms\n');
});

test('#stale-stage: a .run-state-* staging directory a killed adopt left in the root is removed.', () => {
  const f = fixture();
  const { body } = f;
  fs.mkdirSync(path.join(f.rootB, '.run-state-old', 'reports'), { recursive: true });
  fs.writeFileSync(path.join(f.rootB, '.run-state-old', 'reports', 'x'), 'x\n');
  const r = run(['adopt', '--root', f.rootB], f.b, body);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /run-state: fetched/, r.stdout);
  assert.ok(!fs.readdirSync(f.rootB).some((n) => n.startsWith('.run-state-')), fs.readdirSync(f.rootB).join(' '));
});

test('#keep-local-interfaces: a local interfaces.md stays, the unpack names it, and the rest still unpacks.', () => {
  const f = fixture();
  const { body } = f;
  fs.mkdirSync(f.rootB, { recursive: true });
  fs.writeFileSync(path.join(f.rootB, 'interfaces.md'), 'local\n');
  const r = run(['adopt', '--root', f.rootB], f.b, body);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /run-state: fetched .*kept the local interfaces\.md/, r.stdout);
  assert.strictEqual(fs.readFileSync(path.join(f.rootB, 'interfaces.md'), 'utf8'), 'local\n');
  assert.ok(fs.existsSync(path.join(f.rootB, 'reports', 'S1', 'progress.md')));
  assert.deepStrictEqual(fs.readdirSync(f.rootB).filter((n) => n.startsWith('.')), [], 'no staging dir left');
});

test('#no-ref: no ref on the remote adopts as before, with one note.', () => {
  const f = fixture();
  const { body } = f;
  git(['update-ref', '-d', ref], f.origin);
  const r = run(['adopt', '--root', f.rootB], f.b, body);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /run-state: not fetched, no .*ref/, r.stdout);
  assert.ok(fs.existsSync(path.join(f.rootB, 'ledger.md')));
  assert.deepStrictEqual(listing(f.rootB), ['ledger.md']);
});

test('#no-remote: no `Remote:` value adopts as before, with one note.', () => {
  const f = fixture();
  const { body } = f;
  fs.writeFileSync(path.join(f.b, 'docs', 'agents', 'code-management.md'), '# CM\n');
  const r = run(['adopt', '--root', f.rootB], f.b, body);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /run-state: not fetched/, r.stdout);
  assert.deepStrictEqual(listing(f.rootB), ['ledger.md']);
});

test('#keep-local: a local trace.jsonl keeps, the unpack is skipped and said, and the next push refuses.', () => {
  const f = fixture();
  const { body } = f;
  fs.mkdirSync(f.rootB, { recursive: true });
  fs.writeFileSync(path.join(f.rootB, 'trace.jsonl'), 'local\n');
  const r = run(['adopt', '--root', f.rootB], f.b, body);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /run-state: kept/, r.stdout);
  assert.ok(fs.readFileSync(path.join(f.rootB, 'trace.jsonl'), 'utf8').startsWith('local\n'));
  assert.ok(!fs.existsSync(path.join(f.rootB, 'interfaces.md')));
  assert.match(pushRunState(f.rootB, f.b), /refused/);
});

test('#old-ref: a ref an older release pushed, holding trace.log and trace.digest, unpacks with no trace.', () => {
  const f = fixture();
  const { body } = f;
  const blobSha = (text) => git(['hash-object', '-w', '--stdin'], f.origin, text);
  const old = '2026-01-01T00:00:00.000Z scope main ledger step set ship\n';
  plant(f, [`100644 blob ${blobSha(old)}\ttrace.log`, `100644 blob ${blobSha(`${old.length} x\n`)}\ttrace.digest`, `100644 blob ${blobSha('iface\n')}\tinterfaces.md`]);
  const r = run(['adopt', '--root', f.rootB], f.b, body);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(!fs.existsSync(path.join(f.rootB, 'trace.jsonl')), 'no trace.jsonl is made from the old ref');
  assert.strictEqual(run(['consent', '--root', f.rootB], f.b).stdout.trim(), 'none', 'consent reads none');
  assert.strictEqual(run(['trace', '--root', f.rootB], f.b).stdout.trim(), 'no trace: this run has recorded no events');
});

test('#keep-local-reports: a local reports/ keeps the same way.', () => {
  const f = fixture();
  const { body } = f;
  fs.mkdirSync(path.join(f.rootB, 'reports'), { recursive: true });
  const r = run(['adopt', '--root', f.rootB], f.b, body);
  assert.match(r.stdout, /run-state: kept/, r.stdout);
  assert.ok(!fs.existsSync(path.join(f.rootB, 'interfaces.md')));
});

test('#refuse-entries: a symlink, a submodule, an absolute path, or a `..` path refuses and writes nothing.', () => {
  const blobSha = (f, text) => git(['hash-object', '-w', '--stdin'], f.origin, text);
  const bad = {
    symlink: (f, b) => [`100644 blob ${b}\ttrace.jsonl`, `120000 blob ${b}\tinterfaces.md`],
    submodule: (f, b) => [`100644 blob ${b}\ttrace.jsonl`, `160000 commit ${'1'.repeat(40)}\treports`],
    dotdot: (f, b) => [`100644 blob ${b}\ttrace.jsonl`, `100644 blob ${b}\t..`],
    nested: (f, b) => {
      const inner = git(['mktree'], f.origin, `100644 blob ${b}\t..\n`);
      return [`100644 blob ${b}\ttrace.jsonl`, `040000 tree ${inner}\treports`];
    },
  };
  for (const [name, mk] of Object.entries(bad)) {
    const f = fixture();
    const { body } = f;
    plant(f, mk(f, blobSha(f, 'x\n')));
    const outside = path.join(f.b, '.superdev', 'scopes');
    const r = run(['adopt', '--root', f.rootB], f.b, body);
    assert.match(r.stdout, /run-state: not fetched, .*refus/i, `${name}: ${r.stdout}`);
    assert.deepStrictEqual(listing(f.rootB), ['ledger.md'], name);
    assert.ok(!fs.existsSync(path.join(outside, 'trace.jsonl')), name);
  }
});

test('#entry-name-printable: a refused remote tree entry is named without the escape sequences and default-ignorable characters its path holds.', () => {
  const blobSha = (f, text) => git(['hash-object', '-w', '--stdin'], f.origin, text);
  const odd = 'x\u001b[2J​\u{e0041}y';
  const unclean = /[\u001b]|\p{Default_Ignorable_Code_Point}/u;
  const refused = fixture();
  plant(refused, [`100644 blob ${blobSha(refused, 'x\n')}\ttrace.jsonl`, `120000 blob ${blobSha(refused, 'x\n')}\t${odd}`]);
  const r = run(['adopt', '--root', refused.rootB], refused.b, refused.body);
  assert.match(r.stdout, /run-state: not fetched, refused tree entry xy: mode 120000/, JSON.stringify(r.stdout));
  assert.doesNotMatch(r.stdout, unclean, JSON.stringify(r.stdout));
});

test('#hung-worktree: a remote that outlasts the bound ends within it, and adopt reports it, with `info.json` only in the main checkout, read by an adopt run from a linked worktree.', () => {
  const f = fixture();
  const { body } = f;
  const hang = path.join(f.b, 'hang.sh');
  fs.writeFileSync(hang, '#!/bin/sh\nexec sleep 8\n');
  fs.chmodSync(hang, 0o755);
  git(['config', 'remote.origin.uploadpack', hang], f.b);
  writeOperatorConfig(f.b, { 'code-host': { pushTimeoutMs: 1500 } });
  const wt = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'run-state-adopt-wt-')), 'tree');
  made.push(path.dirname(wt));
  git(['worktree', 'add', '-q', '--detach', wt], f.b);
  const r = run(['adopt', '--root', f.rootB], wt, body);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /bound/, r.stdout);
  assert.deepStrictEqual(listing(f.rootB), ['ledger.md']);
});
