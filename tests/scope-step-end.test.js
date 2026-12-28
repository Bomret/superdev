'use strict';

// Suite for what `scope.js step clear`, `step block`, `stage set`, and `adopt` do towards a git remote: none of them
// sends run state or reads it (ADR 0353, INV-0276). Real repositories and a real bare remote throughout. A `git` on PATH
// records every subcommand it is asked for, so a case can show that no network call was made. The repository and its remote
// are built once per process, and each case works in its own copy.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { scopePath, sliceJson } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');

const made = [];
after(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});

const SCOPE = 'demo';

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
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
}, 'scope-step-end-template-');

// A repository holding a `planned` run `demo` with a report, made by the real `init` verb.
function fixture() {
  const copy = copyFixture(template(), 'scope-step-end-');
  made.push(copy);
  const repo = path.join(copy, 'repo');
  const origin = path.join(copy, 'origin');
  git(['remote', 'set-url', 'origin', origin], repo);
  const root = path.join(repo, '.superdev', 'scopes', SCOPE);
  const f = { copy, repo, origin, root };
  const r = sc(f, ['init', `feat/${SCOPE}`, 'planned'], sliceJson);
  assert.strictEqual(r.status, 0, r.stderr);
  fs.mkdirSync(path.join(root, 'reports', '01'), { recursive: true });
  fs.writeFileSync(path.join(root, 'reports', '01', 'progress.md'), 'p\n');
  return f;
}

function sc(f, argv, input = '', env = process.env) {
  return spawnDecided(process.execPath, [scopePath, ...argv], { cwd: f.repo, input, encoding: 'utf8', env }, 'scope.js ' + argv[0]);
}

// Runs `argv` behind a recording `git`, and returns the result with every git argument line that reaches a remote.
function watched(f, argv, input) {
  const bin = fs.mkdtempSync(path.join(f.copy, 'bin-'));
  const log = path.join(bin, 'calls');
  const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\necho "$*" >> '${log}'\nexec '${real}' "$@"\n`, { mode: 0o755 });
  const r = sc(f, argv, input, { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` });
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n') : [];
  return { ...r, network: calls.filter((l) => /(^| )(push|fetch|ls-remote|pull|clone)( |$)/.test(l)) };
}

const superdevRefs = (f) => git(['ls-remote', f.origin, 'refs/superdev/*'], f.repo);

// The three forms of the remote a run can meet.
const REMOTES = {
  reachable: () => {},
  none: (f) => git(['remote', 'remove', 'origin'], f.repo),
  unreachable: (f) => git(['remote', 'set-url', 'origin', path.join(f.copy, 'missing')], f.repo),
};

const STEP_ENDS = {
  'step clear': ['step', 'clear'],
  'step block': ['step', 'block'],
  'a stage set that closes the step': ['stage', 'set', 'implementing'],
};

for (const [remote, arrange] of Object.entries(REMOTES)) {
  for (const [name, argv] of Object.entries(STEP_ENDS)) {
    test(`${name} with a ${remote} remote sends no run state: no run-state line, no network call, no ref (INV-0276).`, () => {
      const f = fixture();
      arrange(f);
      fs.writeFileSync(path.join(f.root, 'dod.md'), '- [ ] works\n');
      fs.mkdirSync(path.join(f.root, 'tails'));
      fs.writeFileSync(path.join(f.root, 'tails', 'abc.log'), 'secret output\n');
      assert.strictEqual(sc(f, ['step', 'set', 'plan', '--root', f.root]).status, 0);
      const r = watched(f, [...argv, '--root', f.root]);
      assert.strictEqual(r.status, 0, r.stderr);
      assert.doesNotMatch(r.stdout, /run-state:/, r.stdout);
      assert.deepStrictEqual(r.network, []);
      assert.strictEqual(superdevRefs(f), '');
    });
  }
}
