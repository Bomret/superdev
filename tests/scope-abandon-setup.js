'use strict';

// Shared setup of the scope-abandon suites (`tests/scope-abandon-*.test.js`): a run in a real git repository with worktrees
// and a real bare remote, the calls of `scope.js abandon`, and the readers of their output. The repository and its remote
// are built once per process into a template and copied for each case. Each suite requires it, so each suite runs on its
// own. It is no suite.

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { scopePath } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');

const made = [];
process.on('exit', () => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const SCOPE = 'demo';

const BRANCH = `feat/${SCOPE}`;

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function commit(repo, file, body, msg) {
  fs.writeFileSync(path.join(repo, file), body);
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', msg], repo);
  return git(['rev-parse', 'HEAD'], repo);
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
  fs.mkdirSync(path.join(repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'docs', 'agents', 'code-management.md'), '- **Remote:** `origin`.\n');
  commit(repo, 'README.md', 'x\n', 'init');
  git(['remote', 'add', 'origin', origin], repo);
  git(['push', '-q', 'origin', 'main'], repo);
}, 'scope-abandon-template-');

// A run at `implementing`: a scopetree on the scope branch pushed to origin and advanced past main, two slicetrees (the
// first with an untracked file), two slice branches, staged pages, and on origin a `refs/superdev/<scope>` ref such as an
// earlier release sent, which abandon leaves alone (ADR 0353).
function fixture({ stage = 'implementing', ledger } = {}) {
  const copy = copyFixture(template(), 'scope-abandon-');
  made.push(copy);
  const repo = path.join(copy, 'repo');
  const origin = path.join(copy, 'origin');
  git(['remote', 'set-url', 'origin', origin], repo);
  const root = path.join(repo, '.superdev', 'scopes', SCOPE);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'ledger.md'), ledger || `# Ledger — ${SCOPE}\n\n**Stage:** ${stage}\n**Branch:** ${BRANCH}\n`);
  const scopetree = path.join(root, 'scopetree');
  git(['worktree', 'add', '-q', '-b', BRANCH, scopetree, 'main'], repo);
  commit(scopetree, 'scope.md', 'work\n', 'feat: scope work');
  git(['push', '-q', 'origin', BRANCH], repo);
  git(['fetch', '-q', 'origin'], repo);
  for (const id of ['01', '02']) {
    const tree = path.join(root, 'slicetrees', id);
    git(['worktree', 'add', '-q', '-b', `slice/${SCOPE}/${id}`, tree, BRANCH], repo);
    commit(tree, `slice-${id}.md`, 'slice\n', `feat: slice ${id}`);
  }
  fs.writeFileSync(path.join(root, 'slicetrees', '01', 'untracked.txt'), 'new\n');
  const pending = path.join(repo, '.superdev', 'kb-pending', SCOPE);
  fs.mkdirSync(pending, { recursive: true });
  fs.writeFileSync(path.join(pending, 'page.md'), '# page\n');
  git(['push', '-q', 'origin', `${BRANCH}:refs/superdev/${SCOPE}`], repo);
  return { repo, origin, root, scopetree, copy };
}

function inv(f, { extra = ['--remote', 'origin'], cwd, root, env } = {}) {
  const result = spawnDecided(process.execPath, [scopePath, 'abandon', 'inventory', '--root', root || f.root, '--base', 'main', ...extra], {
    cwd: cwd || f.repo, encoding: 'utf8', env: env || process.env
  }, 'scope.js abandon inventory');
  const lines = result.stdout.split('\n').filter(Boolean);
  const last = lines[lines.length - 1] || '';
  return {
    status: result.status,
    err: result.stderr,
    out: result.stdout,
    items: lines.filter((l) => !l.startsWith('token ')).map((l) => l.split('\t')),
    token: last.startsWith('token ') ? last.slice(6) : null,
  };
}

const find = (r, kind, subject) => r.items.find((i) => i[0] === kind && (!subject || i[1].includes(subject)));

// `hook` is a shell command run once, just before `git worktree prune`: the first git call after the inventory is
// recomputed and the token matched. A `git` shim first on PATH runs it, so a ref moves in the window between the inventory and
// the deletes, which no command line can open. The shim is a fixture around unchanged code.
// `after` is `failList` (a `git worktree list` after the prune fails) or `failPrune` (the prune fails).
function apply(f, token, { extra = ['--remote', 'origin'], cwd, hook, after, env: given } = {}) {
  const env = { ...(given || process.env) };
  if (after) {
    const shim = path.join(f.copy, 'shim');
    fs.mkdirSync(shim, { recursive: true });
    const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
    const body = after === 'failList'
      ? `if [ "$1" = worktree ] && [ "$2" = prune ]; then : > "${shim}/done"; fi\nif [ "$1" = worktree ] && [ "$2" = list ] && [ -e "${shim}/done" ]; then echo boom >&2; exit 1; fi\n`
      : `if [ "$1" = worktree ] && [ "$2" = prune ]; then echo prune-boom >&2; exit 1; fi\n`;
    fs.writeFileSync(path.join(shim, 'git'), `#!/bin/sh\n${body}exec '${real}' "$@"\n`, { mode: 0o755 });
    env.PATH = `${shim}${path.delimiter}${process.env.PATH}`;
  } else if (hook) {
    const shim = path.join(f.copy, 'shim');
    fs.mkdirSync(shim, { recursive: true });
    const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
    fs.writeFileSync(path.join(shim, 'git'), `#!/bin/sh\nif [ "$1" = worktree ] && [ "$2" = prune ] && [ ! -e "${shim}/done" ]; then\n  : > "${shim}/done"\n  ${hook.replaceAll('git ', `'${real}' `)} >/dev/null 2>&1\nfi\nexec '${real}' "$@"\n`, { mode: 0o755 });
    env.PATH = `${shim}${path.delimiter}${process.env.PATH}`;
  }
  const result = spawnDecided(process.execPath, [scopePath, 'abandon', 'apply', '--root', f.root, '--base', 'main', ...extra, '--token', token], {
    cwd: cwd || f.repo, encoding: 'utf8', env
  }, 'scope.js abandon apply');
  return { status: result.status, err: result.stderr, out: result.stdout, lines: result.stdout.split('\n').filter(Boolean) };
}

const refExists = (repo, ref) => spawnSync('git', ['rev-parse', '--verify', '--quiet', ref], { cwd: repo }).status === 0;

const lineFor = (r, prefix) => r.lines.find((l) => l.startsWith(prefix));

// The targets with no run root: an intent file and named prototype branches (`--intent-file`, `--prototype`).
function detour(f) {
  const brainstorm = path.join(f.repo, '.superdev', 'brainstorm');
  fs.mkdirSync(brainstorm, { recursive: true });
  const intent = path.join(brainstorm, 'x.md');
  fs.writeFileSync(intent, '# idea\n');
  const tree = path.join(f.repo, '.superdev', 'prototypes', 'y');
  git(['worktree', 'add', '-q', '-b', 'prototype/y', tree, 'main'], f.repo);
  commit(tree, 'proto.md', 'p\n', 'wip: prototype');
  fs.writeFileSync(path.join(tree, 'dirty.txt'), 'd\n');
  return { intent, tree };
}

function abandonCall(f, sub, args, { env } = {}) {
  const result = spawnDecided(process.execPath, [scopePath, 'abandon', sub, ...args], {
    cwd: f.repo, encoding: 'utf8', env: env || process.env
  }, `scope.js abandon ${sub}`);
  const lines = result.stdout.split('\n').filter(Boolean);
  const last = lines[lines.length - 1] || '';
  return { status: result.status, err: result.stderr, out: result.stdout, lines, items: lines.filter((l) => !l.startsWith('token ')).map((l) => l.split('\t')), token: last.startsWith('token ') ? last.slice(6) : null };
}

// A `git` shim first on PATH whose `body` runs before the real git, for a fixture around unchanged code.
function shimEnv(f, body) {
  const shim = path.join(f.copy, 'shim-env');
  fs.mkdirSync(shim, { recursive: true });
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  fs.writeFileSync(path.join(shim, 'git'), `#!/bin/sh\n${body}\nexec '${real}' "$@"\n`, { mode: 0o755 });
  return { ...process.env, PATH: `${shim}${path.delimiter}${process.env.PATH}` };
}

// A code-management.md that exists but cannot be read (INV-0213, triage #602): a directory in its place.
const unreadableDoc = (f) => {
  const doc = path.join(f.repo, 'docs', 'agents', 'code-management.md');
  fs.rmSync(doc);
  fs.mkdirSync(doc);
};

// The branches a handover leaves on origin (ADR 0354): slice 01 merged into the integration branch, slice 02 open, and both
// slices and the integration branch pushed and fetched. A scope whose name begins like this one has a branch there too.
const INTEGRATION = `integration/${SCOPE}`;

const PLACES = (name) => [`refs/heads/${name}`, `refs/remotes/origin/${name}`];

function handedOver() {
  const f = fixture();
  const tree = path.join(f.copy, 'integration-tree');
  git(['worktree', 'add', '-q', '-b', INTEGRATION, tree, BRANCH], f.repo);
  git(['merge', '-q', '--no-ff', '-m', 'feat: merge slice 01', `slice/${SCOPE}/01`], tree);
  git(['worktree', 'remove', '--force', tree], f.repo);
  git(['push', '-q', 'origin', `slice/${SCOPE}/01`, `slice/${SCOPE}/02`, INTEGRATION, `main:refs/heads/slice/${SCOPE}-two/01`], f.repo);
  git(['fetch', '-q', 'origin'], f.repo);
  return { ...f, tip: (name) => git(['rev-parse', `refs/heads/${name}`], f.repo) };
}

// Advances `name` on origin from another clone, whose commit this repository does not hold, and returns that commit. With
// `push` false the commit stays in that clone's `HEAD`.
function advanceElsewhere(f, name, { push = true } = {}) {
  const other = path.join(f.copy, 'other');
  if (!fs.existsSync(other)) git(['clone', '-q', f.origin, other], f.copy);
  git(['config', 'user.email', 't@example.com'], other);
  git(['config', 'user.name', 't'], other);
  git(['checkout', '-q', '--detach', `origin/${name}`], other);
  const at = commit(other, 'elsewhere.md', 'e\n', 'feat: elsewhere');
  if (push) git(['push', '-q', 'origin', `HEAD:refs/heads/${name}`], other);
  return at;
}

module.exports = {
  SCOPE, BRANCH, git, commit, fixture, inv, find, apply,
  refExists, lineFor, detour, abandonCall, shimEnv, unreadableDoc, INTEGRATION, PLACES,
  handedOver, advanceElsewhere,
};
