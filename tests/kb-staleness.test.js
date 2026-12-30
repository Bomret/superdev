'use strict';

// Suite for plugin/lib/kb-staleness.js, reached through plugin/scripts/publish-kb.js (ADR 0302, INV-0219): after the
// ledger gate, a scope whose Merge stamp the base has moved past, or whose stamp cannot be compared with the base, stops
// the run before any backend call with every page kept, and `--allow-stale` lifts both stops. Shared fixtures live in
// tests/publish-kb-setup.js.

require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { makeRepo, commandsDoc, writeKbDoc, call, withState, git } = require('./publish-kb-setup');

const SCOPE = 'later';
const stampPath = (repo) => path.join(repo, '.superdev', 'kb-pending', SCOPE, '.merge-stamp');
const pagePath = (repo) => path.join(repo, '.superdev', 'kb-pending', SCOPE, 'p.md');
const head = (repo) => git(['rev-parse', 'HEAD'], repo).trim();
const commit = (repo, subject) => git(['commit', '-q', '--allow-empty', '-m', subject], repo);
const configure = (repo, bullets) =>
  fs.writeFileSync(path.join(repo, 'docs', 'agents', 'code-management.md'), `# Code host\n\n${bullets}\n`);

// A repository with a configured backend, one staged page, and a stamp naming the current tip.
function stampedRepo(stamp) {
  const repo = makeRepo();
  writeKbDoc(repo, commandsDoc('- **Backend:** Some Wiki.'));
  const dir = path.join(repo, '.superdev', 'kb-pending', SCOPE);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'p.md'), '---\ntitle: P\naction: upsert\n---\nbody text.\n');
  fs.writeFileSync(stampPath(repo), `${stamp ?? head(repo)}\n`);
  return repo;
}

const tmp = [];
after(() => {
  for (const d of tmp) fs.rmSync(d, { recursive: true, force: true });
});

// Replaces `git` on PATH with a script that logs its arguments, one call per line, then runs the real one. A `killOn`
// case pattern over the arguments ends the script by SIGKILL instead, as the local-read bound does to a git that outlasts it.
function withGitLog(fn, killOn) {
  const real = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['git'], { encoding: 'utf8' }).split('\n')[0].trim();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-gitlog-'));
  tmp.push(dir);
  const log = path.join(dir, 'calls.log');
  const kill = killOn ? `case "$*" in ${killOn}) kill -KILL $$;; esac\n` : '';
  fs.writeFileSync(path.join(dir, 'git'), `#!/bin/sh\nprintf '%s\\n' "$*" >> '${log}'\n${kill}exec '${real}' "$@"\n`, { mode: 0o755 });
  const prev = process.env.PATH;
  process.env.PATH = `${dir}${path.delimiter}${prev}`;
  try {
    fn(() => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean) : []));
  } finally {
    process.env.PATH = prev;
  }
}

test('a stamp the base moved past by two commits stops before any backend call, lists both commits, and keeps the page', () => {
  withState((stateFile) => {
    const repo = stampedRepo();
    commit(repo, 'feat: first later change');
    commit(repo, 'fix: second later change');
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, /first later change/);
    assert.match(res.err, /second later change/);
    assert.match(res.err, /nothing published/);
    assert.match(res.err, /--allow-stale/);
    assert.ok(fs.existsSync(pagePath(repo)), 'the page stays staged');
    assert.ok(!fs.existsSync(stateFile), 'nothing reached the backend');
  });
});

test('--allow-stale publishes the scope the stop refused', () => {
  withState(() => {
    const repo = stampedRepo();
    commit(repo, 'feat: later change');
    assert.equal(call(['--scope', SCOPE], repo).ok, false);
    const res = call(['--scope', SCOPE, '--allow-stale'], repo);
    assert.equal(res.ok, true, res.err);
    assert.match(res.out, /published \(created\): P/);
    assert.ok(!fs.existsSync(pagePath(repo)), 'the page is cleared');
  });
});

test('a stamp equal to the base tip publishes with no stop', () => {
  withState(() => {
    const repo = stampedRepo();
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, true, res.err);
    assert.match(res.out, /published \(created\): P/);
  });
});

test('a tag named like the base branch hides no commit the base moved past the stamp by', () => {
  withState((stateFile) => {
    const repo = stampedRepo();
    git(['tag', 'main'], repo);
    commit(repo, 'feat: later change');
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, /later change/);
    assert.ok(!fs.existsSync(stateFile), 'nothing reached the backend');
  });
});

test('a stamp with a remote configured is counted against <remote>/<base>', () => {
  withState(() => {
    const repo = stampedRepo();
    configure(repo, '- **Remote:** `origin`.\n- **Base branch:** `main`.');
    commit(repo, 'feat: local only');
    git(['update-ref', 'refs/remotes/origin/main', head(repo)], repo);
    commit(repo, 'feat: beyond the remote');
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, /local only/);
    assert.doesNotMatch(res.err, /beyond the remote/, 'the local main past origin/main is not counted');
  });
});

test('a base branch documented as origin/main is counted against origin/main', () => {
  withState(() => {
    const repo = stampedRepo();
    configure(repo, '- **Remote:** `origin`.\n- **Base branch:** `origin/main`.');
    git(['update-ref', 'refs/remotes/origin/main', head(repo)], repo);
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, true, res.err);
  });
});

test('a stamp naming a commit the checkout lacks stops as could-not-check naming the fetch; --allow-stale lifts it', () => {
  withState((stateFile) => {
    const repo = stampedRepo('a'.repeat(40));
    configure(repo, '- **Remote:** `origin`.\n- **Base branch:** `main`.');
    git(['update-ref', 'refs/remotes/origin/main', head(repo)], repo);
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, /could not check/);
    assert.ok(res.err.includes('git fetch origin refs/heads/main'), res.err);
    assert.ok(fs.existsSync(pagePath(repo)));
    assert.ok(!fs.existsSync(stateFile));
    assert.equal(call(['--scope', SCOPE, '--allow-stale'], repo).ok, true);
  });
});

for (const bad of ['--all', 'HEAD', 'main', 'abc123', `${'a'.repeat(40)} --all`, '']) {
  test(`a stamp holding ${JSON.stringify(bad)} stops as could-not-check and reaches git as no argument`, () => {
    withState((stateFile) => {
      const repo = stampedRepo(bad);
      withGitLog((calls) => {
        const res = call(['--scope', SCOPE], repo);
        assert.equal(res.ok, false);
        assert.match(res.err, /could not check/);
        assert.match(res.err, /not a full commit sha/);
        const stampCalls = calls().filter((c) => /^rev-list\b/.test(c) || /^rev-parse\b.*--verify/.test(c));
        assert.deepStrictEqual(stampCalls, [], 'no git call that takes the stamp ran');
      });
      assert.ok(fs.existsSync(pagePath(repo)));
      assert.ok(!fs.existsSync(stateFile));
    });
  });
}

// The kill shim is a POSIX script, so these cases run where `sh` is the git stand-in.
for (const [verb, pattern] of [['rev-parse', 'rev-parse*--verify*'], ['rev-list', 'rev-list*'], ['show', 'show*']]) {
  test(`a git ${verb} ended by a signal stops as could-not-check naming the signal, never an absence`, { skip: process.platform === 'win32' }, () => {
    withState((stateFile) => {
      const repo = stampedRepo();
      commit(repo, 'feat: later change');
      withGitLog(() => {
        const res = call(['--scope', SCOPE], repo);
        assert.equal(res.ok, false);
        assert.match(res.err, /could not check/);
        assert.match(res.err, /ended by signal SIGKILL/);
        assert.doesNotMatch(res.err, /is not in this checkout/);
      }, pattern);
      assert.ok(fs.existsSync(pagePath(repo)));
      assert.ok(!fs.existsSync(stateFile));
    });
  });
}

test('a remote configured with <remote>/<base> absent locally stops as could-not-check naming the fetch', () => {
  withState(() => {
    const repo = stampedRepo();
    configure(repo, '- **Remote:** `origin`.\n- **Base branch:** `main`.');
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, /could not check/);
    assert.ok(res.err.includes('origin/main'), res.err);
    assert.ok(res.err.includes('git fetch origin refs/heads/main'), res.err);
    assert.equal(call(['--scope', SCOPE, '--allow-stale'], repo).ok, true);
  });
});

test('an absent Base branch reads as main', () => {
  withState(() => {
    const repo = stampedRepo();
    configure(repo, '- **Remote:** `origin`.');
    commit(repo, 'feat: later change');
    git(['update-ref', 'refs/remotes/origin/main', head(repo)], repo);
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, /later change/);
  });
});

test('an unreadable stamp stops as could-not-check; --allow-stale lifts it', () => {
  withState(() => {
    const repo = stampedRepo();
    fs.rmSync(stampPath(repo));
    fs.mkdirSync(stampPath(repo));
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, /could not check/);
    assert.match(res.err, /\.merge-stamp/);
    assert.ok(fs.existsSync(pagePath(repo)));
    assert.equal(call(['--scope', SCOPE, '--allow-stale'], repo).ok, true);
  });
});

test('a configured remote that config refuses stops as could-not-check', () => {
  withState(() => {
    const repo = stampedRepo();
    configure(repo, '- **Remote:** `-upload-pack=x`.');
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, /could not check/);
    assert.match(res.err, /config remote/);
  });
});

test('a staging directory with no stamp publishes as it always did', () => {
  withState(() => {
    const repo = stampedRepo();
    fs.rmSync(stampPath(repo));
    commit(repo, 'feat: later change');
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, true, res.err);
  });
});

test('a commit subject holding a terminal escape prints without it', () => {
  withState(() => {
    const repo = stampedRepo();
    commit(repo, 'feat: red \u001b[31mtext\u001b]0;title\u0007 end');
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, false);
    assert.doesNotMatch(res.err, /[\u001b\u0007]/);
    assert.match(res.err, /red text end/);
  });
});

test('more than ten commits are capped with a count of the rest', () => {
  withState(() => {
    const repo = stampedRepo();
    for (let i = 1; i <= 12; i++) commit(repo, `chore: change ${i}`);
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, false);
    assert.equal((res.err.match(/chore: change/g) || []).length, 10);
    assert.match(res.err, /12 commits/);
    assert.match(res.err, /2 more/);
  });
});

test('--help names --allow-stale', () => {
  const res = call(['--help'], process.cwd());
  assert.match(res.out, /--allow-stale/);
});

test('an invisible character in the base name shows as an escape in the refusal and the fetch command', () => {
  withState(() => {
    const repo = stampedRepo();
    configure(repo, '- **Remote:** origin\n- **Base branch:** ma\u200bin');
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, false);
    assert.ok(res.err.includes('origin/ma\\u{200b}in is not in this checkout — fetch with git fetch origin refs/heads/ma\\u{200b}in'), res.err);
    assert.ok(!res.err.includes('\u200b'), res.err);
  });
});

test('a remote configured as a URL holding a login prints as <remote> in the refusal and the fetch command', () => {
  withState(() => {
    const repo = stampedRepo();
    configure(repo, '- **Remote:** https://bot:s3cret@example.invalid/r.git');
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, false);
    assert.ok(res.err.includes('<remote>/main is not in this checkout — fetch with git fetch <remote> refs/heads/main'), res.err);
    assert.ok(!res.err.includes('s3cret'), res.err);
  });
});

test('a base branch documented with another remote\'s prefix is counted against that remote\'s branch', () => {
  withState(() => {
    const repo = stampedRepo();
    configure(repo, '- **Remote:** `origin`.\n- **Base branch:** `upstream/main`.');
    git(['remote', 'add', 'upstream', path.join(repo, 'nowhere')], repo);
    git(['update-ref', 'refs/remotes/origin/upstream/main', head(repo)], repo);
    commit(repo, 'feat: landed upstream');
    git(['update-ref', 'refs/remotes/upstream/main', head(repo)], repo);
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, false, 'the publish stops');
    assert.match(res.err, /landed upstream/);
  });
});

test('a base branch documented as the configured remote\'s branch of a prefixed name is counted against that branch', () => {
  withState(() => {
    const repo = stampedRepo();
    configure(repo, '- **Remote:** `origin`.\n- **Base branch:** `origin/upstream/main`.');
    for (const remote of ['origin', 'upstream']) git(['remote', 'add', remote, path.join(repo, 'nowhere')], repo);
    git(['update-ref', 'refs/remotes/upstream/main', head(repo)], repo);
    commit(repo, 'feat: landed on origin');
    git(['update-ref', 'refs/remotes/origin/upstream/main', head(repo)], repo);
    const res = call(['--scope', SCOPE], repo);
    assert.equal(res.ok, false, 'the publish stops');
    assert.match(res.err, /landed on origin/);
  });
});
