'use strict';

// Suite for `scope.js handover` (ADR 0354): the one call that pushes a run's scope branch and its integration branch.
// Real git repositories and a real bare remote throughout, copied from one template for each case.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { scopePath } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');

const SCOPE = 'push-me';
const BRANCH = `feat/${SCOPE}`;
const INTEGRATION = `integration/${SCOPE}`;
const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function commit(repo, file, body, msg) {
  fs.writeFileSync(path.join(repo, file), body);
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', msg], repo);
  return git(['rev-parse', 'HEAD'], repo);
}

function identify(repo) {
  git(['config', 'user.email', 'test@example.com'], repo);
  git(['config', 'user.name', 'test'], repo);
}

// `main` pushed to a bare `origin`; the scope branch and the integration branch each carry one commit of their own.
const template = templateOnce((dir) => {
  const repo = path.join(dir, 'repo');
  const origin = path.join(dir, 'origin');
  fs.mkdirSync(repo);
  fs.mkdirSync(origin);
  git(['init', '-q', '--bare', '-b', 'main'], origin);
  git(['init', '-q', '-b', 'main'], repo);
  identify(repo);
  git(['config', 'maintenance.auto', 'false'], repo);
  commit(repo, 'README.md', 'x\n', 'init');
  git(['remote', 'add', 'origin', origin], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  for (const [branch, file] of [[BRANCH, 'design.md'], [INTEGRATION, 'batch.md']]) {
    git(['checkout', '-q', '-b', branch, 'main'], repo);
    commit(repo, file, 'work\n', `docs: ${file}`);
  }
  git(['checkout', '-q', 'main'], repo);
}, 'scope-handover-template-');

// The run root's directory name is the scope. `doc` is the text of `docs/agents/code-management.md`, or null for none.
function fixture({ stage = 'implementing', branch = BRANCH, doc = null } = {}) {
  const copy = copyFixture(template(), 'scope-handover-');
  made.push(copy);
  const repo = path.join(copy, 'repo');
  const origin = path.join(copy, 'origin');
  git(['remote', 'set-url', 'origin', origin], repo);
  const root = path.join(copy, 'runs', SCOPE);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'ledger.md'), `# Ledger — ${SCOPE}\n\n**Stage:** ${stage}\n**Branch:** ${branch}\n`);
  if (doc !== null) {
    fs.mkdirSync(path.join(repo, 'docs', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'docs', 'agents', 'code-management.md'), doc);
  }
  return { copy, repo, origin, root };
}

function handover(f, { remote = 'origin', base = 'main', env = {} } = {}) {
  const args = [scopePath, 'handover', '--root', f.root, '--base', base];
  if (remote !== null) args.push('--remote', remote);
  const r = spawnDecided(process.execPath, args, { cwd: f.repo, encoding: 'utf8', env: { ...process.env, ...env } }, 'scope.js handover');
  // One line per branch starts at the margin; every detail line is indented.
  return { status: r.status, out: r.stdout, err: r.stderr, lines: r.stdout.split('\n').filter((l) => l && !l.startsWith(' ')) };
}

const tip = (cwd, branch) => {
  const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};
const both = [`pushed ${BRANCH}`, `pushed ${INTEGRATION}`];

test('#both-branches: a handover puts both branches on the remote, their new commits too, and an up-to-date branch reads pushed.', () => {
  const f = fixture();
  const first = handover(f);
  assert.strictEqual(first.status, 0, first.out + first.err);
  assert.deepStrictEqual(first.lines, both, first.out);
  for (const branch of [BRANCH, INTEGRATION]) assert.strictEqual(tip(f.origin, branch), tip(f.repo, branch), branch);
  for (const [branch, file] of [[BRANCH, 'more.md'], [INTEGRATION, 'batch2.md']]) {
    git(['checkout', '-q', branch], f.repo);
    commit(f.repo, file, 'new\n', `docs: ${file}`);
  }
  git(['checkout', '-q', 'main'], f.repo);
  const second = handover(f);
  assert.deepStrictEqual(second.lines, both, second.out);
  for (const branch of [BRANCH, INTEGRATION]) assert.strictEqual(tip(f.origin, branch), tip(f.repo, branch), branch);
  const third = handover(f);
  assert.strictEqual(third.status, 0, third.out + third.err);
  assert.deepStrictEqual(third.lines, both, third.out);
  assert.strictEqual(third.err, '', 'no error');
});
