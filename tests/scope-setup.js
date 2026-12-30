'use strict';

// Shared setup of the scope suites (`tests/scope*.test.js`): the temporary directory the CLI runs in, the
// console-capture `call` helper, the `init` payload, and the `verification.md` text builder. Each suite requires
// it, so each suite runs on its own. It is no suite. `tmp` is created on first read, so a suite that needs only
// `verif` creates no directory.

const { copyFixture, templateOnce } = require('./fixture-git');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { run } = require('../plugin/scripts/scope.js');
const scopePath = require.resolve('../plugin/scripts/scope.js');

let dir;
const tmpDir = () => (dir = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'scope-selftest-')));

// Capture console.log output per call, plus a direct process.stdout.write (dod-line's body mode
// writes its exact bytes that way, rather than through console.log's own added trailing newline).
// A refusal comes back as `{ ok: false, err, exitCode, out }`: the message, the exit status (undefined means 1), and what printed.
// `cwd` defaults to the suite's temporary directory.
const call = (argv, stdinJson, cwd) => {
  const logged = [];
  const orig = console.log;
  const origWrite = process.stdout.write;
  console.log = (s) => logged.push(String(s));
  process.stdout.write = (s) => {
    logged.push(String(s));
    return true;
  };
  try {
    run(argv, cwd || tmpDir(), stdinJson || '');
    return { ok: true, out: logged.join('\n') };
  } catch (e) {
    if (e.isRefusal) return { ok: false, err: e.message, exitCode: e.exitCode, out: logged.join('\n') };
    throw e;
  } finally {
    console.log = orig;
    process.stdout.write = origWrite;
  }
};

// `call`, through the real CLI in a child process, so a refusal comes back as stderr prints it: `main()` filters it there,
// which `call` bypasses.
const cli = (argv, stdinJson, cwd) => {
  const r = require('./spawn-verdict').spawnDecided(process.execPath, [scopePath, ...argv],
    { cwd: cwd || tmpDir(), input: stdinJson || '', encoding: 'utf8' }, 'scope.js ' + argv.slice(0, 2).join(' '));
  const out = r.stdout.replace(/\n$/, '');
  return r.status === 0 ? { ok: true, out } : { ok: false, err: r.stderr.replace(/\n$/, ''), exitCode: r.status, out };
};

const sliceJson = JSON.stringify({
  anchor: '#187 — Run state owned by a deterministic CLI (scope.js)',
  slices: [
    { id: '01', issue: '#188', title: 'scope.js CLI', type: 'behavior', 'depends-on': '—' },
    { id: '02', issue: '#189', title: 'ledger-guard hook', type: 'behavior', 'depends-on': '01' },
  ],
});

// The Definition of Done every entry to the `implementing` stage needs: writes `<root>/dod.md` with one criterion line.
const writeDod = (root) => {
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), '- [ ] The fixture run is done\n');
  return root;
};
// The local date a bullet verb appends to the bullet it adds, ` (YYYY-MM-DD)` (lib/ledger-records.js), and two full commit ids
// for a slice's `--range`.
const pad2 = (v) => String(v).padStart(2, '0');
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; })();
const dated = (text) => `${text} (${today})`;
const RANGE = `${'a'.repeat(40)}..${'b'.repeat(40)}`;
// The fixture's Definition of Done settled as met, as wrap-up leaves it before `stage set closed` (INV-0265).
const settleDod = (root) => {
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), '- [x] The fixture run is done — met: shown\n');
  return root;
};
// The run root `init feat/<slug>` resolves to under `cwd` (the suite's temporary directory by default).
const scopeRoot = (slug, cwd) => path.join(cwd || tmpDir(), '.superdev', 'scopes', slug);

// `verification.md` text: the first fence is the full command, the second the focused one, `extra` a trailing section.
const verif = (full, focused, extra = '') =>
  `# V\n\n\`\`\`sh\n${full}\n\`\`\`\n` + (focused ? `\n\`\`\`sh\n${focused}\n\`\`\`\n` : '') + extra;

// `tmp` is removed when the process exits, as `templateOnce` removes its template (tests/fixture-git.js), so a suite that
// reads it registers nothing for its cleanup.
process.on('exit', () => {
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
});

// The git repositories of the suite-record suites (`tests/scope-suite-*.test.js`). `gitOut` runs git and returns its trimmed
// stdout. Every fixture repository is on `main`, carries a user identity, and runs no automatic maintenance, so its refs stay
// loose and `head` reads the commit HEAD names from the ref files, asking git only where no loose ref file holds it.
// `fixtureRepo(key, build, prefix)` builds the repository of one `key` once per process: `build(dir)` fills a fresh repository
// and returns what it records (its commits). Each call returns a copy of that repository, `{ repo, ...record }`, which the
// caller removes. `commitAll(repo, message)` commits every change in the working tree and returns the new commit.
const gitOut = (args, cwd, env) =>
  require('node:child_process').execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const head = (repo) => {
  const gitDir = path.join(repo, '.git');
  const ref = fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim();
  if (!ref.startsWith('ref: ')) return ref;
  const file = path.join(gitDir, ref.slice('ref: '.length));
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : gitOut(['rev-parse', 'HEAD'], repo);
};
const commitAll = (repo, message) => {
  gitOut(['add', '-A'], repo);
  gitOut(['commit', '-q', '-m', message], repo);
  return head(repo);
};
const repoTemplates = templateOnce((root) => {
  const empty = path.join(root, 'empty');
  fs.mkdirSync(empty);
  gitOut(['init', '-q', '-b', 'main'], empty);
  fs.appendFileSync(path.join(empty, '.git', 'config'), '[user]\n\temail = test@example.com\n\tname = test\n[maintenance]\n\tauto = false\n[gc]\n\tauto = 0\n');
}, 'scope-repo-templates-');
const builtRepos = new Map();
const fixtureRepo = (key, build, prefix = 'scope-repo-') => {
  let built = builtRepos.get(key);
  if (!built) {
    const tdir = path.join(repoTemplates(), 't' + builtRepos.size);
    fs.cpSync(path.join(repoTemplates(), 'empty'), tdir, { recursive: true });
    built = { tdir, record: build(tdir) };
    builtRepos.set(key, built);
  }
  return { repo: copyFixture(built.tdir, prefix), ...built.record };
};

// The fixture of the `scope.js test` verb's suites (`tests/scope-test-verb-*.test.js`): a run root `demo` with slice 03's
// tree `S` (a git repository holding a stub `bats` on PATH), its own temporary directory `D`, and the helpers that
// run the verb, a bash driver, and read the run trace. `verif` writes `verification.md` and commits it. `end` removes `D`.
const verifText = verif;
const testVerbFixture = () => {
  // Every helper's spawn runs through `spawnDecided`: the shared hang ceiling, set after the caller's options so no caller shortens it.
  const { spawnDecided } = require('./spawn-verdict');
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-test-verb-'));
  const root = path.join(D, '.superdev', 'scopes', 'demo');
  const S = path.join(root, 'slicetrees', '03');
  fs.mkdirSync(path.join(S, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(root, 'ledger.md'),
    '# Ledger — demo\n\n**Stage:** implementing\n\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n| 03 | #3 | t | behavior | — | in-progress | — |\n');
  const bin = path.join(D, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'bats'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const env = Object.assign({}, process.env, { PATH: bin + path.delimiter + process.env.PATH });
  const sh = (cwd, argv) => {
    const r = spawnDecided('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...argv], { cwd, encoding: 'utf8' }, 'git ' + argv[0]);
    return r.stdout.trim();
  };
  const cli = (argv) => {
    const r = spawnDecided(process.execPath, [scopePath, ...argv], { cwd: S, encoding: 'utf8' }, 'scope.js ' + argv.join(' '));
    return r;
  };
  sh(S, ['init', '-q']);
  // A file run needs its file to exist (triage #1210); verif's commit takes it into the tree.
  fs.mkdirSync(path.join(S, 'services', 'x', 'tests'), { recursive: true });
  fs.writeFileSync(path.join(S, 'services', 'x', 'tests', 'a.bats'), '');
  const verif = (full, focused, whole) => {
    fs.writeFileSync(path.join(S, 'docs', 'agents', 'verification.md'),
      verifText(full, focused, whole ? `\n## Whole-repo command\n\n\`${whole}\`\n` : ''));
    sh(S, ['add', '-A']);
    sh(S, ['commit', '-q', '--allow-empty', '-m', 'v']);
  };
  const traceFile = path.join(root, 'trace.jsonl');
  // The trace's records as `trace-record.js`'s `positional` strings, so without a `run` record's duration, which the duration case
  // reads itself; the `start` records are left out, the start suite (`scope-test-verb-start.test.js`) reads them.
  const lines = () => (fs.existsSync(traceFile) ? require('../plugin/lib/trace-log.js').readTrace(fs.readFileSync(traceFile, 'utf8'))
    .filter((r) => r.kind !== 'start').map(require('./trace-record').positional) : []);
  const verb = (argv, o) => {
    const r = spawnDecided(process.execPath, [scopePath, 'test', ...argv], Object.assign({ cwd: S, encoding: 'utf8', env }, o), 'scope.js test ' + argv.join(' '));
    return r;
  };
  const bash = (script, o) => {
    const r = spawnDecided('bash', ['-c', script], Object.assign({ cwd: S, encoding: 'utf8', env }, o), 'bash driver');
    return r;
  };
  // An empty trace starts with no digest too: a trace deleted beside a present digest is an outside edit (ADR 0227).
  const reset = () => { fs.rmSync(traceFile, { force: true }); fs.rmSync(path.join(root, 'digest.json'), { force: true }); };
  const end = () => fs.rmSync(D, { recursive: true, force: true });
  return { D, root, S, bin, env, sh, cli, verif, traceFile, lines, verb, bash, reset, end };
};

// The first-moment cases of the `test` verb (`tests/scope-test-verb-first-moment-*.test.js`), one signal per suite: a
// signal at the first moment the command is alive leaves nothing running, because the handlers and the watcher exist
// before the command starts, so no instant lacks a killer. Several rounds, because the instant is a race. Each round is
// its own bash driver, so the driver's bound covers one round's work, never the sum of every round's under machine load.
const firstMoment = (sig) => {
  const assert = require('node:assert');
  const { PROBE_LIFE_S, VERDICT_WINDOW_MS } = require('./spawn-verdict');
  const { D, verif, bash, lines, reset, end } = testVerbFixture();
  try {
    reset();
    const k = path.join(D, 'q' + sig);
    fs.mkdirSync(k);
    // The whole command's output goes to /dev/null, so neither the leader nor a leaked child holds the driver open: a round ends
    // on its `alive` verdict. On the group's SIGTERM the leader forks a late child (`late`) and exits, so the child appears
    // after the group's signal and outlives the leader, and only the watcher's repeated signal on the group ends it.
    verif(`exec >/dev/null 2>&1; trap "sleep ${PROBE_LIFE_S} & echo \\$! > ${k}/late; exit 0" TERM; echo $$ > ${k}/pid.$$.tmp; mv ${k}/pid.$$.tmp ${k}/pid; sleep ${PROBE_LIFE_S} & echo $! > ${k}/spid; wait`, 'true');
    // The `alive` poll is a verdict window (`VERDICT_WINDOW_MS`) shorter than the probe children's life (`PROBE_LIFE_S`), so a
    // child the cleanup leaks is still alive when the window closes.
    // The last round waits for the child before it signals, so at least one round has the child running whatever the race does.
    // One constant bounds the loop and picks that waiting round.
    const rounds = 8;
    let withChild = 0;
    for (let n = 1; n <= rounds; n++) {
      const waitFor = n === rounds ? 'spid' : 'pid';
      const out = bash(`alive() { for f in pid spid late; do [ -s ${k}/$f ] && kill -0 $(<${k}/$f) 2>/dev/null && return 0; done; return 1; };` +
        ` rm -f ${k}/pid ${k}/spid ${k}/late; node ${scopePath} test full & V=$!;` +
        ` while [ ! -s ${k}/${waitFor} ]; do sleep 0.01; done; [ -s ${k}/spid ] && echo running; kill -${sig} $V;` +
        ` for i in $(seq ${VERDICT_WINDOW_MS / 20}); do kill -0 $V 2>/dev/null || break; sleep 0.02; done;` +
        ` kill -0 $V 2>/dev/null && { kill -9 $V $(cat ${k}/pid ${k}/spid ${k}/late 2>/dev/null) 2>/dev/null; echo alive; exit 0; }; wait $V;` +
        ` for i in $(seq ${VERDICT_WINDOW_MS / 20}); do alive || break; sleep 0.02; done; sleep 0.1;` +
        ` alive && { for f in pid spid late; do [ -s ${k}/$f ] && kill -9 $(<${k}/$f) 2>/dev/null; done; echo alive; exit 0; }; echo gone`);
      assert.equal(out.stdout.trim().split('\n').pop(), 'gone', 'SIG' + sig + ' right after the start, round ' + n + ': no child is left running: ' + out.stdout + out.stderr);
      assert.deepEqual(lines(), [], 'SIG' + sig + ' right after the start, round ' + n + ': no line is written');
      if (out.stdout.includes('running')) withChild++;
    }
    assert.ok(withChild >= 1, 'SIG' + sig + ': at least one round had the command\'s child running when the signal arrived');
  } finally {
    end();
  }
};

// The bound a network-bound case runs a git call under, taken from this run rather than fixed (AGENTS.md, ADR 0086,
// INV-0009), the way tests/publish-kb-setup.js's `hangBound()` does. A healthy git call under the same bound must
// clear it however busy the machine is, so this samples a healthy local fetch through tests/spawn-verdict.js's
// `boundFromSamples`. Measured once per process.
let fetchBoundMs;
const fetchBound = () => {
  if (fetchBoundMs) return fetchBoundMs;
  const { boundFromSamples, spawnDecided } = require('./spawn-verdict');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-fetch-bound-'));
  try {
    const git = (args, cwd) => {
      const r = spawnDecided('git', args, { cwd, encoding: 'utf8' }, `git ${args[0]}`);
      if (r.status !== 0) throw new Error(`git ${args.join(' ')} exited ${r.status}: ${r.stderr}`);
    };
    const origin = path.join(root, 'origin');
    const repo = path.join(root, 'repo');
    fs.mkdirSync(origin);
    fs.mkdirSync(repo);
    git(['init', '-q', '--bare', '-b', 'main'], origin);
    git(['init', '-q', '-b', 'main'], repo);
    git(['-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'x'], repo);
    git(['remote', 'add', 'origin', origin], repo);
    git(['push', '-q', 'origin', 'main'], repo);
    return (fetchBoundMs = boundFromSamples(() => git(['fetch', '--no-tags', 'origin', 'main'], repo)));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
};

// Writes `.superdev/info.json` into the main working tree `repo` (the operator configuration, ADR 0207): `content` is the file's
// text, or an object that is written as JSON.
const writeOperatorConfig = (repo, content) => {
  fs.mkdirSync(path.join(repo, '.superdev'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.superdev', 'info.json'), typeof content === 'string' ? content : JSON.stringify(content));
};


module.exports = {
  fetchBound,
  writeOperatorConfig,
  testVerbFixture,
  firstMoment,
  get tmp() {
    return tmpDir();
  },
  call,
  cli,
  sliceJson,
  writeDod,
  settleDod,
  dated,
  RANGE,
  scopeRoot,
  verif,
  scopePath,
  run,
  gitOut,
  head,
  commitAll,
  fixtureRepo,
};
