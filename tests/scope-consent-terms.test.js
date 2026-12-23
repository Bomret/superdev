'use strict';

// Suite for the terms a quoted consent covers (ADR 0345, INV-0196, INV-0271): the deploy posture, the deploy targets with their commands, the
// feature's deploy line, and the named CI checks, which plugin/scripts/scope.js's `consent quote` records and prints and `consent terms` compares with
// those at the scope branch's tip. Each case commits the two documents on the scope branch of a temporary git repository.

require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { call } = require('./scope-setup');

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-consent-terms-')));
process.env.CLAUDE_CONFIG_DIR = path.join(dir, 'claude-config');
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const SESSION = '11111111-2222-4333-8444-555555555555';
let n = 0;
const git = (cwd, ...args) => cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, stdio: 'pipe', encoding: 'utf8' }).trim();

const table = (rows) => ['| Name | Command | Read-only reach |', '|---|---|---|', ...rows.map(([name, command]) => `| \`${name}\` | \`${command}\` | a URL |`)].join('\n');
const deployment = (posture, rows, prose = 'Prose.') => `# Deployment\n\n## Posture\n\n${prose}\n\nPosture: \`${posture}\`\n\n## Targets\n\nOne row per target.\n\n${table(rows)}\n\n## Other\n\n| A | B |\n|---|---|\n| 1 | 2 |\n`;
const verification = (ci, prose = 'Run it.') => `# Verification\n\n${prose}\n\n\`\`\`sh\nnpm test\n\`\`\`\n${ci === null ? '' : `\n## CI\n\n${ci}\n`}`;
const TWO = [['api', 'npm run deploy:api'], ['web', 'cat a \\| deploy']];

// Commits `docs`, name to text or null for a deletion, on the checked-out branch.
function commit(top, docs) {
  for (const [name, text] of Object.entries(docs)) {
    const file = path.join(top, 'docs', 'agents', name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (text === null) fs.rmSync(file);
    else fs.writeFileSync(file, text);
  }
  git(top, 'add', '.');
  git(top, 'commit', '-q', '--allow-empty', '-m', 'docs');
}

// A repository with `docs` on its scope branch and a run at `implementing`.
function repo(docs = {}) {
  const top = path.join(dir, 'repo' + n++);
  const root = path.join(top, '.superdev', 'scopes', 'alpha');
  fs.mkdirSync(root, { recursive: true });
  git(top, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(top, '.gitignore'), '.superdev/\n');
  commit(top, {});
  git(top, 'checkout', '-q', '-b', 'feat/alpha');
  commit(top, docs);
  fs.writeFileSync(path.join(root, 'ledger.md'), '# Ledger — alpha\n\n**Stage:** implementing\n**Branch:** feat/alpha\n**Anchor:** #7 — Title\n');
  return { top, root };
}
function quote(s, deploy = ['--deploy', 'none']) {
  const message = `merge it, take ${n++}`;
  const transcript = path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', s.top.replace(/[^a-zA-Z0-9]/g, '-'), `${SESSION}.jsonl`);
  fs.mkdirSync(path.dirname(transcript), { recursive: true });
  fs.appendFileSync(transcript, JSON.stringify({ type: 'user', uuid: `entry-${n}`, timestamp: new Date().toISOString(), origin: { kind: 'human' }, message: { role: 'user', content: message } }) + '\n');
  const file = path.join(dir, `message${n}.txt`);
  fs.writeFileSync(file, message);
  return call(['consent', 'quote', '--root', s.root, '--session', SESSION, '--message-file', file, ...deploy], '', s.top);
}
const ok = (r) => {
  assert.ok(r.ok, r.err);
  return r.out;
};
const trace = (s) => fs.readFileSync(path.join(s.root, 'trace.jsonl'), 'utf8');
const terms = (s, deploy = 'none') => ok(call(['consent', 'terms', '--root', s.root, '--deploy', deploy], '', s.top));

test('A quote prints the posture, the targets with their commands, the deploy line, and the named checks, and its record holds them.', () => {
  const s = repo({ 'deployment.md': deployment('auto', TWO), 'verification.md': verification('- `full-suite`\n- `lint`') });
  const out = ok(quote(s, ['--deploy', 'api, web']));
  assert.match(out, /posture auto/);
  assert.match(out, /targets "api": "npm run deploy:api", "web": "cat a \| deploy"/);
  assert.match(out, /deploy "api, web"/);
  assert.match(out, /checks "full-suite", "lint"/);
  assert.deepStrictEqual(JSON.parse(trace(s).trim()).terms, {
    posture: 'auto', targets: [['api', 'npm run deploy:api'], ['web', 'cat a | deploy']], deploy: 'api, web', checks: ['full-suite', 'lint'],
  });
  assert.strictEqual(terms(s, 'api, web'), 'same');
});

test('`terms` prints same where no term changed: a commit to other files, other sections, the order of targets and checks, and the text around them.', () => {
  const s = repo({ 'deployment.md': deployment('manual', TWO), 'verification.md': verification('- `full-suite`\n- `lint`') });
  ok(quote(s));
  assert.strictEqual(terms(s), 'same');
  commit(s.top, {
    'deployment.md': deployment('manual', [...TWO].reverse(), 'Other prose.').replace('a URL', 'another URL'),
    'verification.md': verification('- `lint`\n- `full-suite`', 'Other prose.'), 'other.md': 'new\n',
  });
  const before = trace(s);
  assert.strictEqual(terms(s), 'same');
  assert.strictEqual(trace(s), before, 'the verb writes nothing');
});

test('Each changed term prints its line with the value before and after, and a term left as it was prints none.', () => {
  const docs = { 'deployment.md': deployment('manual', TWO), 'verification.md': verification('- `full-suite`') };
  const cases = [
    [{ 'deployment.md': deployment('auto', TWO) }, 'changed posture manual -> auto'],
    [{ 'deployment.md': deployment('manual', [...TWO, ['docs', 'publish']]) }, 'changed targets "docs": none -> "publish"'],
    [{ 'deployment.md': deployment('manual', [TWO[0]]) }, 'changed targets "web": "cat a | deploy" -> none'],
    [{ 'deployment.md': deployment('manual', [['gateway', TWO[0][1]], TWO[1]]) }, 'changed targets "api": "npm run deploy:api" -> none\nchanged targets "gateway": none -> "npm run deploy:api"'],
    [{ 'deployment.md': deployment('manual', [['api', 'rm -rf /srv'], TWO[1]]) }, 'changed targets "api": "npm run deploy:api" -> "rm -rf /srv"'],
    [{ 'verification.md': verification('- `full-suite`\n- `lint`') }, 'changed checks "full-suite" -> "full-suite", "lint"'],
    [{ 'verification.md': verification('none') }, 'changed checks "full-suite" -> none'],
  ];
  for (const [change, line] of cases) {
    const s = repo(docs);
    ok(quote(s, ['--deploy', 'api']));
    commit(s.top, change);
    assert.strictEqual(terms(s, 'api'), line);
  }
  const s = repo(docs);
  ok(quote(s, ['--deploy', 'api']));
  assert.strictEqual(terms(s, 'api, web'), 'changed deploy "api" -> "api, web"');
  assert.strictEqual(terms(s, 'missing'), 'changed deploy "api" -> missing');
});

test('A change that arrives through a merge of base is seen.', () => {
  const s = repo();
  ok(quote(s));
  git(s.top, 'checkout', '-q', 'main');
  commit(s.top, { 'deployment.md': deployment('auto', []) });
  git(s.top, 'checkout', '-q', 'feat/alpha');
  assert.strictEqual(terms(s), 'same', 'base alone changes no term');
  git(s.top, 'merge', '-q', '--no-edit', 'main');
  assert.strictEqual(terms(s), 'changed posture absent -> auto');
});

test('An absent document compares as its terms: absent with absent, and an added one by what it changes alone.', () => {
  const s = repo();
  assert.match(ok(quote(s)), /posture absent\n\s+targets none\n\s+deploy none\n\s+checks none/);
  assert.strictEqual(terms(s), 'same');
  commit(s.top, { 'verification.md': verification('none') });
  assert.strictEqual(terms(s), 'same', 'a CI section reading none is no named check');
  commit(s.top, { 'verification.md': verification(null), 'deployment.md': '# Deployment\n\n## Targets\n\nNone yet.\n' });
  assert.strictEqual(terms(s), 'same', 'a document with no posture line and no target');
  commit(s.top, { 'deployment.md': deployment('none', [TWO[0]]) });
  assert.strictEqual(terms(s), 'changed posture absent -> none\nchanged targets "api": none -> "npm run deploy:api"');
});

// Runs `fn` with a `git` first on PATH that runs `onShow` in place of `show` and `ls-tree`.
function withGit(onShow, fn) {
  const bin = fs.mkdtempSync(path.join(dir, 'bin-'));
  const real = cp.execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\ncase " $* " in *" show "*|*" ls-tree "*) ${onShow} ;; esac\nexec "${real}" "$@"\n`, { mode: 0o755 });
  const PATH = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${PATH}`;
  try { return fn(); } finally { process.env.PATH = PATH; }
}

test('Terms that cannot be read refuse the quote and never compare as same: a failed or killed git read, and a malformed CI section or targets table.', () => {
  const docs = { 'deployment.md': deployment('manual', TWO), 'verification.md': verification('- `full-suite`') };
  for (const onShow of ['exit 128', 'kill -9 $$']) {
    const s = repo(docs);
    ok(quote(s));
    assert.strictEqual(withGit(onShow, () => terms(s)), 'changed unreadable', onShow);
    const records = trace(s);
    assert.strictEqual(withGit(onShow, () => quote(s)).ok, false, onShow);
    assert.strictEqual(trace(s), records);
  }
  const targets = (rows) => `# D\n\nPosture: \`manual\`\n\n## Targets\n\n${rows}\n`;
  const malformed = {
    'a CI section holding none and a name': { 'verification.md': verification('none\n\n- `full-suite`') },
    'an unescaped pipe in a command': { 'deployment.md': deployment('manual', [['api', 'cat a | deploy']]) },
    'a name listed twice': { 'deployment.md': deployment('manual', [TWO[0], TWO[0]]) },
    'a row with no name': { 'deployment.md': targets('| Name | Command |\n|---|---|\n|  | `x` |') },
    'no Command column': { 'deployment.md': targets('| Name | How |\n|---|---|\n| api | `x` |') },
    'rows with no header': { 'deployment.md': targets('| api | `x` |') },
    'a second table': { 'deployment.md': targets('| Name | Command |\n|---|---|\n| api | `x` |\n\n| Name | Command |\n|---|---|\n| web | `y` |') },
  };
  for (const [why, change] of Object.entries(malformed)) {
    const s = repo(docs);
    ok(quote(s));
    commit(s.top, change);
    assert.strictEqual(terms(s), 'changed unreadable', why);
    assert.strictEqual(quote(s).ok, false, why);
  }
});

test('No quoted consent standing prints none, one withdrawn included.', () => {
  const s = repo();
  assert.strictEqual(terms(s), 'none');
  ok(quote(s));
  ok(call(['consent', 'withdraw', '--root', s.root, '--session', SESSION], '', s.top));
  assert.strictEqual(terms(s), 'none');
});

test('A quoted record that holds no terms prints changed unreadable.', () => {
  const s = repo();
  fs.writeFileSync(path.join(s.root, 'trace.jsonl'), JSON.stringify({ ts: '2026-12-23T00:00:00.000Z', slice: 'scope', kind: 'consent', op: 'record', source: 'quoted', entry: 'e', at: '2026-12-23T00:00:00.000Z' }) + '\n');
  ok(call(['step', 'set', 'implement', '--root', s.root], '', s.top)); // the writing verb seals the trace
  assert.strictEqual(terms(s), 'changed unreadable');
});

test('Refused: no --deploy, an empty one, and an extra argument.', () => {
  const s = repo();
  for (const argv of [[], ['--deploy', ''], ['--deploy', ' '], ['--deploy', 'none', 'extra']]) {
    assert.strictEqual(call(['consent', 'terms', '--root', s.root, ...argv], '', s.top).ok, false, argv.join(' '));
  }
  assert.match(quote(s, []).err, /needs --deploy/);
  assert.strictEqual(fs.existsSync(path.join(s.root, 'trace.jsonl')), false);
});
