'use strict';

// Suite for how the verbs of plugin/scripts/scope.js read a base spelled with a remote's prefix (ADR 0354): one table of
// spellings, what `config base` prints for each, and which branch each verb that takes a base reads. The verbs that read the
// `Base branch:` value themselves have their case in their own suites (`scope-follow`, `scope-slice-branches`, `scope-merge`,
// `scope-after-step-check`, `kb-staleness`).
// Real git repositories and two real bare remotes throughout, copied from one template for each case.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { scopePath } = require('./scope-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { spawnDecided } = require('./spawn-verdict');

const BRANCH = 'feat/demo';
const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

function commitOn(repo, branch, from, file) {
  git(repo, 'checkout', '-q', '-B', branch, from);
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  fs.writeFileSync(path.join(repo, file), `${file}\n`);
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', file);
}

// Tags name the commits: `fork`, where the scope branch was cut; `moved`, a commit base gained; `foreign`, the tip the remote
// holds of the scope branch; and `landed`, which holds all of them and the scope branch. `feat/merged` is the scope branch with
// `moved` merged into it.
const template = templateOnce((dir) => {
  const repo = path.join(dir, 'repo');
  fs.mkdirSync(repo);
  for (const remote of ['origin', 'upstream']) git(dir, 'init', '-q', '--bare', '-b', 'main', path.join(dir, remote));
  git(repo, 'init', '-q', '-b', 'main');
  for (const [key, value] of [['user.email', 'test@example.com'], ['user.name', 'test']]) git(repo, 'config', key, value);
  git(repo, 'commit', '-q', '--allow-empty', '-m', 'init');
  git(repo, 'tag', 'fork');
  commitOn(repo, BRANCH, 'fork', 'docs/adr/0002-mine.md');
  commitOn(repo, 'work', 'fork', 'docs/adr/0002-theirs.md');
  git(repo, 'tag', 'moved');
  commitOn(repo, 'work', 'fork', 'foreign.md');
  git(repo, 'tag', 'foreign');
  git(repo, 'checkout', '-q', '-B', 'work', 'moved');
  for (const side of [BRANCH, 'foreign']) git(repo, 'merge', '-q', '--no-ff', '-m', `merge ${side}`, side);
  git(repo, 'tag', 'landed');
  git(repo, 'checkout', '-q', '-b', 'feat/merged', BRANCH);
  git(repo, 'merge', '-q', '--no-ff', '-m', 'merge base', 'moved');
  git(repo, 'checkout', '-q', '--detach', 'fork');
  git(repo, 'branch', '-q', '-D', 'work');
}, 'scope-base-prefix-template-');

// Each place a spelling can name: the remote branch and the local refs that stand for it.
const PLACES = {
  main: { remote: 'origin', branch: 'main', refs: ['refs/heads/main', 'refs/remotes/origin/main'] },
  'upstream\'s main': { remote: 'upstream', branch: 'main', refs: ['refs/remotes/upstream/main'] },
  'origin\'s upstream/main': { remote: 'origin', branch: 'upstream/main', refs: ['refs/remotes/origin/upstream/main'] },
};

// A repository whose base is `place`: that place alone is at `landed`. Every other place is at `fork`, and so is a local branch
// of each prefixed spelling, which no verb may read.
function fixture(place) {
  const copy = copyFixture(template(), 'scope-base-prefix-');
  made.push(copy);
  const repo = path.join(copy, 'repo');
  for (const remote of ['origin', 'upstream']) git(repo, 'remote', 'add', remote, path.join(copy, remote));
  git(repo, 'push', '-q', 'origin', `foreign^{commit}:refs/heads/${BRANCH}`);
  for (const [name, { remote, branch, refs }] of Object.entries(PLACES)) {
    const at = name === place ? 'landed' : 'fork';
    git(repo, 'push', '-q', remote, `${at}^{commit}:refs/heads/${branch}`);
    for (const ref of refs) git(repo, 'update-ref', ref, `${at}^{commit}`);
  }
  for (const spelling of ['origin/main', 'upstream/main', 'origin/upstream/main']) git(repo, 'update-ref', `refs/heads/${spelling}`, 'fork^{commit}');
  const root = path.join(repo, '.superdev', 'scopes', 'demo');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'ledger.md'), `# Ledger — demo\n\n**Stage:** implementing\n**Branch:** ${BRANCH}\n`);
  fs.writeFileSync(path.join(root, 'dod.md'), '## Definition of Done\n\n- [ ] The first thing holds — scope\n');
  const sc = (...args) => spawnDecided(process.execPath, [scopePath, ...args], { cwd: repo, encoding: 'utf8' }, `scope.js ${args[0]}`);
  return { repo, root, sc, rev: (name) => git(repo, 'rev-parse', `${name}^{commit}`) };
}

const firstLine = (r) => (r.stdout + r.stderr).split('\n')[0];

// One call per verb that takes a base, as the part of its output that tells which base it read.
const VERBS = {
  contained: (f, base) => f.sc('contained', base, BRANCH, '--remote', 'origin').stdout.split('\n').slice(0, 2).join(' '),
  'base resolve': (f, base) => firstLine(f.sc('base', 'resolve', '--branch', BRANCH, '--base', base, '--root', f.root)),
  collisions: (f, base) => firstLine(f.sc('collisions', '--base', base, '--branch', BRANCH, '--range-base', f.rev('fork'))),
  'covered check': (f, base) => {
    f.sc('covered', 'set', '--branch', 'feat/merged', '--tip', f.rev(BRANCH), '--root', f.root);
    return firstLine(f.sc('covered', 'check', '--branch', 'feat/merged', '--base', base, '--root', f.root));
  },
  'reviewed check': (f, base) => {
    f.sc('reviewed', 'set', '--branch', 'feat/merged', '--tip', f.rev(BRANCH), '--root', f.root);
    return firstLine(f.sc('reviewed', 'check', '--branch', 'feat/merged', '--base', base, '--root', f.root));
  },
  'abandon inventory': (f, base) => firstLine(f.sc('abandon', 'inventory', '--root', f.root, '--remote', 'origin', '--base', base)),
  // A live ledger is no run `open` may start, so this call finds the scope branch alone.
  open: (f, base) => {
    fs.rmSync(f.root, { recursive: true });
    return firstLine(f.sc('open', BRANCH, '--base', base, '--remote', 'origin'));
  },
  push: (f, base) => firstLine(f.sc('push', '--root', f.root, '--remote', 'origin', '--base', base)),
  handover: (f, base) => firstLine(f.sc('handover', '--root', f.root, '--remote', 'origin', '--base', base)),
  'branch delete': (f, base) => firstLine(f.sc('branch', 'delete', '--root', f.root, '--remote', 'origin', '--base', base)),
};

// What each verb answers where it read the place at `landed`. `push` and `handover` replace the foreign tip only where their own
// remote holds base.
const expected = (f, place) => {
  const word = PLACES[place].remote === 'origin' ? 'overwritten' : 'push-failed';
  const own = f.rev(BRANCH);
  return {
    contained: `contained base ${f.rev('landed')}`,
    'base resolve': own,
    collisions: 'adr docs/adr 0002 docs/adr/0002-mine.md docs/adr/0002-theirs.md next 0003',
    'covered check': `covered ${own}`,
    'reviewed check': `delta ${own} ${own}`,
    'abandon inventory': `scope-branch\trefs/heads/${BRANCH}\t${own}`,
    open: 'reused',
    push: word,
    handover: `${word} ${BRANCH}`,
    'branch delete': `contained ${BRANCH} ${own}`,
  };
};

for (const [spelling, place, printed] of [
  ['main', 'main', 'main'],
  ['origin/main', 'main', 'main'],
  ['upstream/main', 'upstream\'s main', 'upstream/main'],
  ['origin/upstream/main', 'origin\'s upstream/main', 'origin/upstream/main'],
]) {
  test(`config base prints ${printed} for a base documented as ${spelling}`, () => {
    const f = fixture(place);
    fs.mkdirSync(path.join(f.repo, 'docs', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(f.repo, 'docs', 'agents', 'code-management.md'), `- **Remote:** \`origin\`.\n- **Base branch:** \`${spelling}\`.\n`);
    assert.strictEqual(f.sc('config', 'base').stdout.trim(), printed);
  });
  for (const [verb, read] of Object.entries(VERBS)) {
    test(`${verb} reads the base ${spelling} as ${place}`, () => {
      const f = fixture(place);
      const want = expected(f, place)[verb];
      assert.strictEqual(read(f, spelling), want);
    });
  }
}
