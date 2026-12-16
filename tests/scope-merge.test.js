'use strict';

// Suite for plugin/scripts/scope.js's pull-request merge verb (ADR 0334, INV-0254): the consent read, the stop refusal, the
// base branch's pinned-merge script run with the pull request, the tested tip, and the title as data, and the exit status of
// each script outcome. Each case copies one fixture repository whose `main` holds a code-management document with a merge
// script and whose scope branch holds another; the script writes the arguments it received to `args.out` in the checkout.

const { copyFixture, templateOnce } = require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { call } = require('./scope-setup');

const SESSION = '123e4567-e89b-42d3-a456-426614174000';
const git = (cwd, ...args) => cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, stdio: 'pipe', encoding: 'utf8' }).trim();

// A code-management document whose `## Merge` section holds `script` in its one `sh` fence.
const doc = (script) => `# Code host\n\n## Configuration\n\n- **Base branch:** \`main\`\n\n## Merge\n\nThe contract is in the script.\n\n\`\`\`sh\n${script}\n\`\`\`\n\n## Check status\n\nNothing.\n`;
const RECORD = 'printf "%s\\n" "$1" "$2" "$3" > args.out';
const scripted = (exit, extra = '') => `${RECORD}\n${extra}exit ${exit}`;

const fixture = templateOnce((dir) => {
  git(dir, 'init', '-q', '-b', 'main');
  fs.mkdirSync(path.join(dir, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.gitignore'), '.superdev/\nargs.out\n');
  fs.writeFileSync(path.join(dir, 'docs', 'agents', 'code-management.md'), doc(scripted(0)));
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'init');
  git(dir, 'checkout', '-q', '-b', 'feat/alpha');
  fs.writeFileSync(path.join(dir, 'docs', 'agents', 'code-management.md'), doc('touch scope-tip-script-ran\nexit 0'));
  git(dir, 'commit', '-q', '-am', 'the scope edits its own script');
  git(dir, 'checkout', '-q', 'main');
}, 'scope-merge-template-');
const checkouts = [];
const dirs = [];
after(() => [...checkouts, ...dirs].forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const tracePath = (root) => path.join(root, 'trace.jsonl');
const step = (op, name) => JSON.stringify({ ts: '2026-11-20T12:00:00.000Z', slice: 'scope', kind: 'step', op, ...(name === undefined ? {} : { name }) }) + '\n';
const CARRIED = [['set', 'submit'], ['clear'], ['set', 'ship'], ['block', 'ship']];

// A copy of the fixture on `main` with a run root for the scope `alpha`: a ledger naming the branch and the pull request, and
// a trace sealed by its digest that holds `events` (carried consent by default). `mainDoc` replaces main's document text.
function setup({ events = CARRIED, mainDoc } = {}) {
  const cwd = copyFixture(fixture(), 'scope-merge-');
  checkouts.push(cwd);
  if (mainDoc !== undefined) {
    fs.writeFileSync(path.join(cwd, 'docs', 'agents', 'code-management.md'), mainDoc);
    git(cwd, 'commit', '-q', '-am', 'main document');
  }
  const root = path.join(cwd, '.superdev', 'scopes', 'alpha');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'ledger.md'), '# Ledger — alpha\n\n**Stage:** submitted\n**Branch:** feat/alpha\n**PR:** #7\n');
  const bytes = Buffer.from(events.map((e) => step(...e)).join(''), 'utf8');
  fs.writeFileSync(tracePath(root), bytes);
  const state = { size: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') };
  fs.writeFileSync(path.join(root, 'digest.json'), JSON.stringify({ journal: state }) + '\n');
  const tip = git(cwd, 'rev-parse', 'feat/alpha');
  const titleFile = path.join(cwd, '.superdev', 'title.txt');
  const write = (title) => fs.writeFileSync(titleFile, title + '\n');
  write('feat(alpha): the title');
  return { cwd, root, tip, titleFile, write, argsOut: path.join(cwd, 'args.out') };
}
const merge = (s, { sha = s.tip, session = SESSION } = {}) =>
  call(['merge', '--root', s.root, '--session', session, '--sha', sha, '--title-file', s.titleFile], '', s.cwd);
const ran = (s) => fs.existsSync(s.argsOut);
const withSteerFile = (text, fn) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-merge-steer-'));
  dirs.push(d);
  const file = path.join(d, 'steer.txt');
  fs.writeFileSync(file, text);
  process.env.SUPERDEV_STEER_FILE = file;
  try { return fn(); } finally { delete process.env.SUPERDEV_STEER_FILE; }
};

test('no recorded consent refuses with exit 2, names /superdev:ship <scope>, and runs nothing', () => {
  const s = setup({ events: [] });
  const r = merge(s);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.exitCode, 2);
  assert.match(r.err, /\/superdev:ship alpha/);
  assert.strictEqual(ran(s), false);
});

test('with consent the base branch script runs with the pull request, the sha, and the title as its arguments', () => {
  const s = setup();
  const r = merge(s);
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(fs.readFileSync(s.argsOut, 'utf8').split('\n').slice(0, 3), ['7', s.tip, 'feat(alpha): the title']);
});

test('a sha that is not the scope branch\'s local tip refuses and runs nothing', () => {
  const s = setup();
  const r = merge(s, { sha: git(s.cwd, 'rev-parse', 'main') });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.exitCode, 2);
  assert.match(r.err, /local tip/);
  assert.strictEqual(ran(s), false);
});

test('the scope branch\'s own different script never runs: the base branch\'s script does', () => {
  const s = setup();
  assert.ok(merge(s).ok);
  assert.strictEqual(fs.existsSync(path.join(s.cwd, 'scope-tip-script-ran')), false);
  assert.ok(ran(s));
});

test('a title holding a quote, a command substitution, a backtick, and a newline reaches the script unchanged and runs nothing', () => {
  const s = setup();
  const title = 'a "q" $(touch injected) `touch injected2` \\n line\nsecond $HOME';
  s.write(title);
  assert.ok(merge(s).ok);
  assert.strictEqual(fs.readFileSync(s.argsOut, 'utf8'), `7\n${s.tip}\n${title}\n`);
  assert.strictEqual(fs.existsSync(path.join(s.cwd, 'injected')) || fs.existsSync(path.join(s.cwd, 'injected2')), false);
});

test('a steering stop in force refuses the merge and runs nothing', () => {
  const s = setup();
  const r = withSteerFile('1 2026-11-20T12:00:00.000Z stop\n', () => merge(s));
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.exitCode, 2);
  assert.match(r.err, /stop/);
  assert.strictEqual(ran(s), false);
});

test('a steering file holding no stop entry leaves the merge running', () => {
  const s = setup();
  assert.ok(withSteerFile('', () => merge(s)).ok);
  assert.ok(ran(s));
});

test('a code-management document with no merge script refuses naming /superdev:setup', () => {
  for (const mainDoc of ['# Code host\n\n- **Base branch:** `main`\n\n## Merge\n\nProse only.\n', '# Code host\n\n- **Base branch:** `main`\n']) {
    const s = setup({ mainDoc });
    const r = merge(s);
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.exitCode, 2);
    assert.match(r.err, /\/superdev:setup/);
    assert.strictEqual(ran(s), false);
  }
});

test('each script exit maps to its own verb exit status', () => {
  const cases = [[0, undefined], [3, 3], [4, 4], [1, 1], [9, 1]];
  for (const [scriptExit, verbExit] of cases) {
    const s = setup({ mainDoc: doc(scripted(scriptExit, 'echo "host said no"\n')) });
    const r = merge(s);
    if (verbExit === undefined) {
      assert.ok(r.ok, r.err);
      assert.match(r.out, /merged/);
    } else {
      assert.strictEqual(r.exitCode, verbExit, `script exit ${scriptExit}`);
      assert.match(r.err, /^merge: /);
      if (verbExit === 3) assert.match(r.err, /host said no/);
    }
  }
});

test('afk consent read with the main session\'s --session lets the verb merge', () => {
  const s = setup({ events: [] });
  const afk = (...argv) => call(['afk', ...argv], '', s.cwd);
  assert.ok(afk('init', '--mode', 'auto', '--version', '0.140.0', '--anchor', '#1:feat/alpha').ok);
  const run = /^run (\S+)$/m.exec(afk('get').out)[1];
  assert.ok(afk('anchor', '#1', '--state', 'running', '--session', SESSION, '--run', run).ok);
  assert.ok(merge(s).ok);
  assert.ok(ran(s));
  assert.strictEqual(merge(setup({ events: [] })).ok, false, 'no afk record, no consent');
});

// The seeds and this repository's own document: each `## Merge` section holds one script that pins the sha and sends no bypass.
const { mergeScript } = require('../plugin/lib/merge.js');
const SCRIPT_DOCS = ['plugin/references/code-management-github.md', 'plugin/references/code-management-forgejo.md', 'docs/agents/code-management.md'];

test('each seed and this repository\'s document carries a pinned merge script with no bypass', () => {
  for (const rel of SCRIPT_DOCS) {
    const script = mergeScript(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8'));
    assert.ok(script, `${rel} holds a script in its ## Merge section`);
    assert.match(script, /--arg sha "\$2"|-f "sha=\$2"/, `${rel} pins the sha`);
    assert.doesNotMatch(script, /--admin|force_merge/, `${rel} sends no bypass`);
    assert.match(script, /exit 3/);
    assert.match(script, /exit 4/);
  }
  assert.match(mergeScript(fs.readFileSync(path.join(__dirname, '..', SCRIPT_DOCS[1]), 'utf8')), /WIP:/, 'the Forgejo script keeps its WIP: strip');
});

test('the GitHub script maps the host\'s HTTP status to its exit, with a stub gh answering', () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-merge-bin-'));
  dirs.push(bin);
  const stub = path.join(bin, 'gh');
  const github = mergeScript(fs.readFileSync(path.join(__dirname, '..', SCRIPT_DOCS[2]), 'utf8'));
  const answer = (reply) => {
    fs.writeFileSync(stub, `#!/bin/sh\nprintf '%b\\n' ${JSON.stringify(reply)}\n`, { mode: 0o755 });
    const r = cp.spawnSync('sh', ['-c', github, 'sh', '7', 'a'.repeat(40), 'title'], { env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` }, encoding: 'utf8' });
    return r;
  };
  assert.strictEqual(answer('HTTP/2.0 200 OK\n\n{"merged":true}').status, 0);
  const refused = answer('HTTP/2.0 409 Conflict\n\n{"message":"Head branch was modified"}');
  assert.strictEqual(refused.status, 3);
  assert.match(refused.stdout, /Head branch was modified/);
  assert.strictEqual(answer('connection refused').status, 4);
  assert.strictEqual(answer('HTTP/2.0 403 Forbidden\n\n{}').status, 1);
});
