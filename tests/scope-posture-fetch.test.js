'use strict';

// Suite for the one fetch of plugin/lib/deployment-doc.js's `readPosture` (INV-0213, INV-0203, INV-0216, INV-0009): `config
// posture --at` and `route --merge` at a commit the repository does not hold. Real git repositories and bare remotes, copied
// from one template for each case.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { copyFixture, templateOnce, SILENT_REMOTE } = require('./fixture-git');
const { fakeGit, calls } = require('./fake-git');
const { cli, writeOperatorConfig } = require('./scope-setup');

const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const DOD = '## Definition of Done\n\n- [x] a — met: ok\n';

const codeHost = (repo, remote, base) => fs.writeFileSync(path.join(repo, 'docs', 'agents', 'code-management.md'),
  `# Code host\n\n${remote ? `- **Remote:** \`${remote}\`.\n` : ''}${base ? `- **Base branch:** \`${base}\`.\n` : ''}`);

// `origin` and `upstream` are bare remotes at the commit `repo` holds. `work` holds one commit more, `merge`, whose deployment
// document reads `manual`.
const template = templateOnce((dir) => {
  const repo = path.join(dir, 'repo');
  fs.mkdirSync(path.join(repo, 'docs', 'agents'), { recursive: true });
  git(repo, 'init', '-q', '-b', 'main');
  for (const [key, value] of [['user.email', 't@example.com'], ['user.name', 't']]) git(repo, 'config', key, value);
  codeHost(repo, 'origin', 'main');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'first');
  for (const remote of ['origin', 'upstream']) git(dir, 'clone', '-q', '--bare', repo, path.join(dir, remote));
  git(dir, 'clone', '-q', repo, path.join(dir, 'work'));
  const work = path.join(dir, 'work');
  for (const [key, value] of [['user.email', 't@example.com'], ['user.name', 't']]) git(work, 'config', key, value);
  fs.writeFileSync(path.join(work, 'docs', 'agents', 'deployment.md'), '# Deployment\n\nPosture: `manual`\n');
  git(work, 'add', '-A');
  git(work, 'commit', '-q', '-m', 'merge');
  git(work, 'tag', 'v1');
}, 'scope-posture-fetch-template-');

// A copy whose remote `on` holds the merge commit on its branch `branch`, beside a tag `v1`.
function fixture({ on = 'origin', branch = 'main' } = {}) {
  const dir = copyFixture(template(), 'scope-posture-fetch-');
  made.push(dir);
  const repo = path.join(dir, 'repo');
  for (const remote of ['origin', 'upstream']) git(repo, 'remote', 'add', remote, path.join(dir, remote));
  if (on) git(path.join(dir, 'work'), 'push', '-q', path.join(dir, on), `HEAD:refs/heads/${branch}`, 'v1');
  const root = path.join(repo, '.superdev', 'scopes', 'x');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), DOD);
  fs.writeFileSync(path.join(root, 'ledger.md'), '# Run state\n\n**Stage:** shipped\n');
  return { dir, repo, merge: git(path.join(dir, 'work'), 'rev-parse', 'HEAD'), first: git(repo, 'rev-parse', 'HEAD') };
}

const posture = (f, at = f.merge) => cli(['config', 'posture', '--at', at], '', f.repo);
const route = (f, at = f.merge) => cli(['route', '--root', path.join(f.repo, '.superdev', 'scopes', 'x'), '--merge', at, '--target', 'pve'], DOD, f.repo);
const READS = { 'config posture': [posture, 'manual'], route: [route, 'verify-ship'] };

// Every branch, tag, and tracking ref, HEAD, the index, and the working files. A fetch also writes `.git/FETCH_HEAD`, which is left out.
const state = (repo) => [
  git(repo, 'for-each-ref'), fs.readFileSync(path.join(repo, '.git', 'HEAD'), 'utf8'), git(repo, 'ls-files', '-s'), git(repo, 'status', '--porcelain', '-uall'),
].join('\n--\n');

for (const [name, [read, answer]] of Object.entries(READS)) {
  test(`${name} at a merge commit only the remote holds reads the posture that commit records and changes no branch, tag, tracking ref, or working file.`, () => {
    const f = fixture();
    const before = state(f.repo);
    assert.deepEqual(read(f), { ok: true, out: answer });
    assert.equal(state(f.repo), before);
  });
}

// The git calls `fn` made that reach a remote.
function networkCalls(fn) {
  const fake = fakeGit({ match: '^no call matches this$' });
  fake.withPath(fn);
  return calls(fake.log).filter((line) => /^(ls-remote|fetch|pull|clone|remote update)\b/.test(line));
}

// Both reads refuse with `reason`, name the commit, print no verdict, and leave `state` as it was.
function refuses(f, reason, at = f.merge) {
  const before = state(f.repo);
  const messages = Object.entries(READS).map(([name, [read]]) => {
    const r = read(f, at);
    assert.equal(r.ok, false, `${name}: ${r.out}`);
    assert.equal(r.out, '', name);
    assert.ok(r.err.includes(at), r.err);
    assert.match(r.err, reason, name);
    return r.err;
  });
  assert.equal(state(f.repo), before);
  return messages;
}

// `origin` served through a shell script in place of git-upload-pack.
function served(f, body) {
  const script = path.join(f.dir, 'upload-pack.sh');
  fs.writeFileSync(script, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  git(f.repo, 'config', 'remote.origin.uploadpack', `'${script}'`);
}

test('A read of a commit the repository does not hold asks the remote with one listing and one fetch.', () => {
  const f = fixture();
  assert.deepEqual(networkCalls(() => posture(f)).map((line) => line.split(' ')[0]), ['ls-remote', 'fetch']);
});

test('A commit the repository holds is read with no network call, also with an unreachable remote.', () => {
  const f = fixture();
  git(f.repo, 'fetch', '-q', '--no-tags', '--refmap=', 'origin', 'main');
  git(f.repo, 'remote', 'set-url', 'origin', path.join(f.dir, 'gone'));
  assert.deepEqual(networkCalls(() => {
    for (const [read, answer] of Object.values(READS)) assert.deepEqual(read(f), { ok: true, out: answer });
  }), []);
});

for (const base of ['main', 'origin/main']) {
  test(`With no configured remote, the base \`${base}\` is asked of no remote and the refusal names the missing remote.`, () => {
    const f = fixture();
    codeHost(f.repo, null, base);
    assert.deepEqual(networkCalls(() => refuses(f, /configures no remote/)), []);
  });
}

test('An unreachable remote refuses as a remote that could not be read.', () => {
  const f = fixture();
  git(f.repo, 'remote', 'set-url', 'origin', path.join(f.dir, 'gone'));
  refuses(f, /the remote could not be read/);
});

test('A remote that never answers refuses as a read its time bound ended.', () => {
  const f = fixture();
  git(f.repo, 'config', 'remote.origin.uploadpack', SILENT_REMOTE);
  writeOperatorConfig(f.repo, { 'code-host': { pushTimeoutMs: 500 } });
  refuses(f, /the time to read the remote ran out/);
});

test('A remote without the configured base branch refuses as a missing branch.', () => {
  const f = fixture();
  codeHost(f.repo, 'origin', 'trunk');
  refuses(f, /the remote has no branch of the configured base name/);
});

test('A base replaced between the listing and the fetch refuses as a moved branch.', () => {
  const f = fixture();
  const origin = path.join(f.dir, 'origin');
  const listing = path.join(f.dir, 'listing-served');
  served(f, `if [ -e '${listing}' ]; then git --git-dir='${origin}' update-ref refs/heads/main ${f.first}; fi\n: > '${listing}'\nexec git upload-pack "$@"`);
  for (const [read] of Object.values(READS)) {
    git(origin, 'update-ref', 'refs/heads/main', f.merge);
    fs.rmSync(listing, { force: true });
    const r = read(f);
    assert.equal(r.ok, false, r.out);
    assert.equal(r.out, '');
    assert.match(r.err, /the remote base branch moved while it was read/);
  }
});

test('A base that does not hold the commit refuses as such.', () => {
  refuses(fixture({ on: null }), /the remote base branch does not hold it/);
});

test('A refusal shows no remote URL, no credential, and no text the remote wrote.', () => {
  const url = fixture();
  git(url.repo, 'remote', 'set-url', 'origin', 'https://user:s3cret@127.0.0.1:1/x.git');
  const wrote = fixture();
  served(wrote, 'echo "remote-words" >&2; exit 1');
  const literal = fixture();
  codeHost(literal.repo, 'https://user:s3cret@127.0.0.1:1/x.git', 'main');
  for (const f of [url, wrote, literal]) {
    for (const message of refuses(f, /the remote could not be read/)) assert.doesNotMatch(message, /s3cret|127\.0\.0\.1|remote-words/);
  }
});

for (const [base, on, branch] of [['origin/main', 'origin', 'main'], ['upstream/main', 'upstream', 'main'], ['upstream/release/1', 'upstream', 'release/1'], [null, 'origin', 'main']]) {
  test(`The base ${base === null ? 'no bullet names' : `\`${base}\``} is read as branch ${branch} of ${on}.`, () => {
    // A fixture per read: the first read brings the commit, and a second one on the same repository would ask no remote.
    for (const [read, answer] of Object.values(READS)) {
      const f = fixture({ on, branch });
      codeHost(f.repo, 'origin', base);
      assert.deepEqual(read(f), { ok: true, out: answer });
    }
  });
}

test('A remote or base value that opens with a dash never reaches git as an option.', () => {
  const f = fixture();
  const marker = path.join(f.dir, 'ran');
  const script = path.join(f.dir, 'pwn.sh');
  fs.writeFileSync(script, `#!/bin/sh\n: > '${marker}'\n`, { mode: 0o755 });
  codeHost(f.repo, `--upload-pack=${script}`, 'main');
  refuses(f, /the remote could not be read/);
  codeHost(f.repo, 'origin', `--upload-pack=${script}`);
  refuses(f, /the remote has no branch of the configured base name/);
  assert.equal(fs.existsSync(marker), false);
});

test('Every other config key refuses a commit the repository does not hold, with no network call.', () => {
  const f = fixture();
  assert.deepEqual(networkCalls(() => {
    for (const key of ['remote', 'base', 'commands', 'unattended-deploy']) {
      const r = cli(['config', key, '--at', f.merge], '', f.repo);
      assert.deepEqual([r.ok, r.out], [false, ''], key);
      assert.match(r.err, /is not in this repository; fetch base first/, key);
    }
  }), []);
});
