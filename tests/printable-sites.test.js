'use strict';

// Suite for the print sites of `lib/printable.js` (INV-0216) that no other suite's fixture reaches: each case runs the real
// CLI, feeds a name, path, or text holding a C1 control and a zero-width space (and an escape sequence where the input can
// carry one), and reads what prints. A name, path, or ref shows each such character as an escape; free text drops it. A value a
// caller reads back prints as written where it holds no control character, and `open`'s root line always does.

const { test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { scopePath } = require('./scope-setup');
const { spawnDecided } = require('./spawn-verdict');
const { renderReport } = require('../plugin/lib/kb-report.js');

// A C1 control and a zero-width space, and the escapes `visible` shows for them. No git ref or path refuses either.
const EVIL = '\u009b\u200b';
// An emoji with its variation selector: default-ignorable, and part of many real names.
const EMOJI = '\u2764\ufe0f';
const SHOWN = '\\u{9b}\\u{200b}';
const ESC = '\u001b[31m';
const RAW = /[\u001b\u009b\u200b]/;

const made = [];
after(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});
const tmp = () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'printable-sites-')));
  made.push(dir);
  return dir;
};
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const put = (dir, file, text = 'x\n') => {
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  fs.writeFileSync(path.join(dir, file), text);
};
const commit = (dir, message, file, text) => {
  if (file) put(dir, file, text);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '--allow-empty', '-m', message);
  return git(dir, 'rev-parse', 'HEAD');
};
// A repository on `main` with one commit, at `dir`.
const initRepo = (dir) => {
  fs.mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.email', 't@example.com');
  git(dir, 'config', 'user.name', 't');
  commit(dir, 'init', 'README.md');
  return dir;
};
const sc = (cwd, argv, input = '') =>
  spawnDecided(process.execPath, [scopePath, ...argv], { cwd, input, encoding: 'utf8' }, 'scope.js ' + argv.slice(0, 2).join(' '));
const printed = (r, want) => {
  const all = r.stdout + r.stderr;
  assert.ok(all.includes(want), `${JSON.stringify(want)} in ${JSON.stringify(all)}`);
  assert.doesNotMatch(all, RAW, JSON.stringify(all));
};

test('push: a refused push names the branch with escapes and prints the remote commit subjects without the characters.', () => {
  const top = tmp();
  const origin = path.join(top, 'origin');
  fs.mkdirSync(origin);
  git(origin, 'init', '-q', '--bare', '-b', 'main');
  const repo = initRepo(path.join(top, 'repo'));
  git(repo, 'remote', 'add', 'origin', origin);
  git(repo, 'push', '-q', 'origin', 'main');
  const branch = `feat/x${EVIL}y`;
  git(repo, 'checkout', '-q', '-b', branch);
  commit(repo, `theirs ${ESC}a${EVIL}b`, 'theirs.md');
  git(repo, 'push', '-q', 'origin', branch);
  git(repo, 'reset', '-q', '--hard', 'main');
  commit(repo, 'ours', 'ours.md');
  const root = path.join(top, 'run');
  put(root, 'ledger.md', `# Ledger — run\n\n**Stage:** planned\n**Branch:** ${branch}\n`);
  const r = sc(repo, ['push', '--root', root, '--remote', 'origin', '--base', 'main']);
  assert.match(r.stdout, /^refused\n/, r.stdout + r.stderr);
  printed(r, `feat/x${SHOWN}y`);
  printed(r, 'theirs ab');
});

test('collisions: a path that holds a control character prints with escapes.', () => {
  const repo = initRepo(tmp());
  commit(repo, 'adr', 'docs/adr/0001-a.md');
  const fork = git(repo, 'rev-parse', 'HEAD');
  git(repo, 'checkout', '-q', '-b', 'scope');
  commit(repo, 'mine', `docs/adr/0002-mi${EVIL}ne.md`);
  git(repo, 'checkout', '-q', 'main');
  commit(repo, 'base', 'docs/adr/0002-base.md');
  const r = sc(repo, ['collisions', '--base', 'main', '--branch', 'scope', '--range-base', fork]);
  printed(r, `docs/adr/0002-mi${SHOWN}ne.md`);
});

test('kb report: the scope and the backend print with escapes.', () => {
  const report = renderReport(`s${EVIL}`, `b${EVIL}`, []);
  assert.ok(report.includes(`scope: s${SHOWN}\nbackend: b${SHOWN}`), report);
  assert.doesNotMatch(report, RAW);
});

test('kb report: a file name and a parent print with escapes.', () => {
  const report = renderReport('s', 'b', [
    { kind: 'untried', filename: `p${EVIL}.md`, reason: 'r' },
    { kind: 'created', title: 't', parent: `q${EVIL}`, kept: ['k'] },
  ]);
  assert.ok(report.includes(`never tried: p${SHOWN}.md`), report);
  assert.ok(report.includes(`link kept in parent "q${SHOWN}": k`), report);
  assert.doesNotMatch(report, RAW);
});

test('open: the root line prints the run root as written.', () => {
  const repo = initRepo(path.join(tmp(), `r${EVIL}${EMOJI}`));
  const r = sc(repo, ['open', 'feat/demo', '--base', 'main']);
  assert.match(r.stdout, /^cut$/m, r.stdout + r.stderr);
  const root = r.stdout.match(/^root (.*)$/m)[1];
  assert.strictEqual(root, path.join(repo, '.superdev', 'scopes', 'demo'));
  assert.ok(fs.existsSync(root));
});

test('a path or criterion a caller reads back prints as written where it holds no control character.', () => {
  const repo = initRepo(path.join(tmp(), `r${EMOJI}`));
  const root = runRoot(repo, 'planned');
  put(root, 'dod.md', `## Definition of Done\n\n- [ ] ${EMOJI} works — docs\n`);
  assert.match(sc(repo, ['dod-open', '--root', root]).stdout, new RegExp(`\tdocs\t-\t${EMOJI} works\n`));

  put(repo, `docs/adr/0001-a.md`);
  const fork = commit(repo, 'adr');
  git(repo, 'checkout', '-q', '-b', 'scope');
  commit(repo, 'mine', `docs/adr/0002-${EMOJI}.md`);
  commit(repo, 'cite', `${EMOJI}.md`, 'ADR 0002\n');
  git(repo, 'checkout', '-q', 'main');
  commit(repo, 'base', 'docs/adr/0002-base.md');
  const c = sc(repo, ['collisions', '--base', 'main', '--branch', 'scope', '--range-base', fork]);
  assert.ok(c.stdout.includes(` docs/adr/0002-${EMOJI}.md `), c.stdout + c.stderr);
  const cited = sc(repo, ['citations', '--range-base', fork, '--branch', 'scope', '0002']);
  assert.ok(cited.stdout.includes(`${EMOJI}.md:1 0002`), cited.stdout + cited.stderr);

  // A stand-in `claude` lists the session, so the write records it and no real `claude` starts.
  const session = '11111111-2222-4333-8444-555555555555';
  const bin = tmp();
  fs.writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\necho '[{"pid":1,"kind":"interactive","status":"waiting","sessionId":"${session}"}]'\n`, { mode: 0o755 });
  const env = { ...process.env, PATH: bin + path.delimiter + process.env.PATH };
  const prerun = (argv) => spawnDecided(process.execPath, [scopePath, 'prerun', ...argv, '--session', session], { cwd: repo, encoding: 'utf8', env }, 'scope.js prerun');
  prerun(['write', '--command', 'plan']);
  const listed = prerun(['list']);
  assert.ok(listed.stdout.includes(`\t${path.join(repo, '.superdev', 'locks', `${session}.lock`)}\t`), listed.stdout + listed.stderr);
});

test('status: a pending scope\'s publish command and a deploy target print with escapes.', () => {
  const repo = initRepo(tmp());
  const root = path.join(repo, '.superdev', 'scopes', 'demo');
  put(root, 'ledger.md', `# Ledger — demo\n\n**Stage:** shipped\n**Branch:** feat/demo\n**Deploy:** pr${EVIL}od ok\n`);
  put(repo, `.superdev/kb-pending/s${EVIL}/page.md`, '---\ntitle: T\naction: upsert\n---\nbody\n');
  const r = sc(repo, ['status']);
  printed(r, `publish-kb s${SHOWN}`);
  printed(r, `pr${SHOWN}od ok`);
});

test('conduct elsewhere: an unreadable path prints with escapes on stderr.', () => {
  const repo = initRepo(tmp());
  const r = sc(repo, ['conduct', 'elsewhere', 'feat/demo', path.join(repo, `no${EVIL}`)]);
  printed(r, `no${SHOWN}`);
});

test('conduct auth: an expired login prints its expiry text without the characters.', () => {
  // The date parser skips a parenthesized comment, so the expiry can carry any text there and still read.
  const r = sc(tmp(), ['conduct', 'auth'], JSON.stringify({ loggedIn: true, authMethod: 'claude.ai', loginExpiresAt: `Jan 1 2000 (${ESC}a${EVIL})` }));
  printed(r, 'login expired at Jan 1 2000 (a)');
});

test('conduct classify: a relayed question and a limit reset clause print without the characters.', () => {
  const dir = tmp();
  const result = (text, extra) => JSON.stringify({ type: 'result', subtype: 'success', is_error: false, session_id: '11111111-2222-4333-8444-555555555555', result: text, ...extra });
  printed(sc(dir, ['conduct', 'classify', '--exit', '0'], result(`conducted: question which ${ESC}a${EVIL}b?`)), 'relayed which ab?');
  printed(sc(dir, ['conduct', 'classify', '--exit', '1'], result(`You've hit your session limit · resets 3pm ${ESC}a${EVIL}b`)), 'reset resets 3pm ab');
});

test('test verb: the line asking for a progress-log entry shows paths that hold a control character with escapes.', () => {
  const root = path.join(tmp(), `d${EVIL}`, '.superdev', 'scopes', 'demo');
  put(root, 'ledger.md', '# Ledger — demo\n\n**Stage:** implementing\n\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n| 03 | #3 | t | behavior | — | in-progress | — |\n');
  put(root, 'reports/03/progress.md');
  const tree = initRepo(path.join(root, 'slicetrees', '03'));
  put(tree, 'a.test.js', '');
  put(tree, 'docs/agents/verification.md', '# V\n\n```sh\nfalse\n```\n');
  commit(tree, 'tests');
  const r = sc(tree, ['test', 'path', 'a.test.js', '--', 'false']);
  assert.match(r.stdout, /append one line to /, r.stdout + r.stderr);
  printed(r, `d${SHOWN}`);
});

test('test verb: the progress-log and output tail paths print as written where they hold no control character.', () => {
  const root = path.join(tmp(), `d${EMOJI}`, '.superdev', 'scopes', 'demo');
  put(root, 'ledger.md', '# Ledger — demo\n\n**Stage:** implementing\n\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n| 03 | #3 | t | behavior | — | in-progress | — |\n');
  put(root, 'reports/03/progress.md');
  const tree = initRepo(path.join(root, 'slicetrees', '03'));
  put(tree, 'a.test.js', '');
  put(tree, 'docs/agents/verification.md', '# V\n\n```sh\nfalse\n```\n');
  commit(tree, 'tests');
  const r = sc(tree, ['test', 'path', 'a.test.js', '--', 'false']);
  assert.ok(r.stdout.includes(`append one line to ${path.join(root, 'reports', '03', 'progress.md')} saying`), r.stdout + r.stderr);
  assert.ok(fs.existsSync(r.stdout.match(/\(output tail: (.*)\)$/m)[1]), r.stdout);
});

// A repository whose own directory name holds the characters, so every path the CLI builds under it carries them.
const evilRepo = () => initRepo(path.join(tmp(), `r${EVIL}`));
const runRoot = (repo, stage) => {
  const root = path.join(repo, '.superdev', 'scopes', 'demo');
  put(root, 'ledger.md', `# Ledger — demo\n\n**Stage:** ${stage}\n**Branch:** feat/demo\n`);
  return root;
};

test('init: the rotation line shows the rotated ledger\'s path with escapes.', () => {
  const repo = evilRepo();
  runRoot(repo, 'closed');
  const r = sc(repo, ['init', 'feat/demo', 'planned'], JSON.stringify({ anchor: '#1 — a', slices: [] }));
  // The run root `init` prints after it is data its caller reads back, so only the rotation line is filtered.
  const line = (r.stdout + r.stderr).split('\n').find((l) => l.startsWith('rotated closed ledger to '));
  assert.ok(line, r.stdout + r.stderr);
  assert.ok(line.includes(`r${SHOWN}`), line);
  assert.doesNotMatch(line, RAW);
});

test('a run file changed outside scope.js is named with its run root shown with escapes.', () => {
  const repo = evilRepo();
  const root = runRoot(repo, 'planned');
  assert.strictEqual(sc(repo, ['step', 'set', 'plan', '--root', root]).status, 0);
  fs.appendFileSync(path.join(root, 'ledger.md'), 'x\n');
  const r = sc(repo, ['step', 'set', 'plan', '--root', root]);
  assert.match(r.stderr, /was changed outside scope\.js/, r.stdout + r.stderr);
  printed(r, `r${SHOWN}`);
});

test('staging: the wrote line and the waiting-pages line show the directory with escapes.', () => {
  const repo = evilRepo();
  const root = runRoot(repo, 'shipped');
  put(repo, '.superdev/kb-pending/demo/page.md', '---\ntitle: T\naction: upsert\n---\nbody\n');
  printed(sc(repo, ['staging', 'demo', '--line']), `r${SHOWN}`);
  printed(sc(repo, ['staging', 'demo', '--stamp', git(repo, 'rev-parse', 'HEAD')]), `r${SHOWN}`);
  assert.ok(fs.existsSync(root));
});

test('status: a staged file that is no page is named with escapes.', () => {
  const repo = initRepo(tmp());
  runRoot(repo, 'shipped');
  put(repo, `.superdev/kb-pending/demo/str${EVIL}ay.txt`);
  printed(sc(repo, ['status']), `str${SHOWN}ay.txt`);
});

test('checkout: an unregistered scopetree is named with escapes.', () => {
  const repo = evilRepo();
  const root = runRoot(repo, 'implementing');
  git(repo, 'branch', 'feat/demo');
  // The scopetree is registered on another branch, whose name the reason quotes.
  git(repo, 'worktree', 'add', '-q', '-b', `x${EVIL}y`, path.join(root, 'scopetree'));
  const r = sc(repo, ['checkout', '--root', root]);
  assert.match(r.stdout, /^unregistered /, r.stdout + r.stderr);
  printed(r, `x${SHOWN}y`);
});

test('consent withdraw: the scope prints with escapes.', () => {
  const root = path.join(tmp(), '.superdev', 'scopes', `s${EVIL}`);
  put(root, 'ledger.md', '# Ledger — s\n\n**Stage:** implementing\n**Branch:** feat/s\n');
  const r = sc(initRepo(tmp()), ['consent', 'withdraw', '--root', root, '--session', '11111111-2222-4333-8444-555555555555']);
  printed(r, `no consent stood for scope s${SHOWN}`);
});
