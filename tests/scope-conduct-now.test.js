'use strict';

// Suite for the Now line of plugin/scripts/scope.js's `conduct status` (ADR 0318, INV-0241): one line per participant whose
// conduct record holds a live or a resumable session, read from that session's transcript under CLAUDE_CONFIG_DIR. Each case
// runs the CLI with CLAUDE_CONFIG_DIR pointing at a fixture configuration directory of its own, holding fixture transcripts.

const { copyFixture, templateOnce } = require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { scopePath } = require('./scope-setup');
const { spawnDecided } = require('./spawn-verdict');

const git = (cwd, ...args) => cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, stdio: 'pipe' });
const fixture = templateOnce((dir) => {
  git(dir, 'init', '-q');
  fs.writeFileSync(path.join(dir, '.gitignore'), '.superdev/\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'init');
}, 'scope-conduct-now-template-');
const scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-conduct-now-')));
after(() => fs.rmSync(scratch, { recursive: true, force: true }));
const checkouts = [];
const repo = () => { const d = copyFixture(fixture(), 'scope-conduct-now-'); checkouts.push(d); return d; };
after(() => checkouts.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const ID = '123e4567-e89b-42d3-a456-426614174000';
const dir = () => fs.realpathSync(fs.mkdtempSync(path.join(scratch, 'd-')));
const T = (ago) => new Date(Date.now() - ago).toISOString();
const use = (id, name, input, ago) => ({ type: 'assistant', timestamp: T(ago), message: { content: [{ type: 'tool_use', id, name, input }] } });
const result = (id, ago, content = 'ok') => ({ type: 'user', timestamp: T(ago), message: { content: [{ type: 'tool_result', tool_use_id: id, content }] } });
const jsonl = (entries) => entries.map((e) => JSON.stringify(e)).join('\n') + '\n';

// A checkout with a record of one participant `alpha` holding `fields`, and an empty configuration directory.
function setup(fields, { path: participant = dir() } = {}) {
  const cwd = repo();
  const config = dir();
  const env = { ...process.env, CLAUDE_CONFIG_DIR: config };
  const cli = (argv) => {
    const r = spawnDecided(process.execPath, [scopePath, 'conduct', ...argv], { cwd, encoding: 'utf8', env }, 'scope.js conduct ' + argv.join(' '));
    return r;
  };
  assert.strictEqual(cli(['init', 'feat/x', '--mode', 'auto', '--deadline', '14400']).status, 0);
  assert.strictEqual(cli(['add', 'feat/x', '--component', 'alpha', '--path', participant]).status, 0);
  for (const [f, v] of Object.entries(fields)) assert.strictEqual(cli(['set', 'feat/x', '--component', 'alpha', f, v]).status, 0);
  const project = path.join(config, 'projects', '-some-project');
  fs.mkdirSync(project, { recursive: true });
  const main = (content) => fs.writeFileSync(path.join(project, `${ID}.jsonl`), content);
  // One subagent transcript and its meta, `meta` null for no meta file; `mtime` in seconds since the epoch where given.
  const agent = (name, content, meta, mtime) => {
    const d = path.join(project, ID, 'subagents');
    fs.mkdirSync(d, { recursive: true });
    const file = path.join(d, `agent-${name}.jsonl`);
    fs.writeFileSync(file, content);
    if (meta !== null) fs.writeFileSync(path.join(d, `agent-${name}.meta.json`), JSON.stringify(meta));
    if (mtime !== undefined) fs.utimesSync(file, mtime, mtime);
    return file;
  };
  const status = () => {
    const r = cli(['status', 'feat/x']);
    assert.strictEqual(r.status, 0, r.stderr);
    return r.stdout;
  };
  const now = () => status().split('\n').filter((l) => l.startsWith('alpha now: '));
  return { cwd, config, project, main, agent, status, now, cli };
}

test('a running session whose last main-transcript entry is an unanswered Bash call names it running', () => {
  const s = setup({ live: ID });
  s.main(jsonl([use('t1', 'Read', { file_path: '/a' }, 90000), result('t1', 89000), use('t2', 'Bash', { command: 'npm test' }, 5000)]));
  const lines = s.now();
  assert.strictEqual(lines.length, 1);
  assert.match(lines[0], /^alpha now: controller Bash "npm test" running \d+ seconds ago$/);
});

test('a running subagent call newer than the controller\'s unanswered Agent call is named, and the Agent call counted', () => {
  const s = setup({ live: ID });
  s.main(jsonl([use('t1', 'Agent', { description: 'build slice 01', subagent_type: 'superdev:implementer' }, 300000)]));
  s.agent('a1', jsonl([use('u1', 'Bash', { command: 'node tests/x.test.js' }, 10000)]), { agentType: 'superdev:implementer', finished: false });
  const [line] = s.now();
  assert.match(line, /^alpha now: superdev:implementer Bash "node tests\/x\.test\.js" running \d+ seconds ago \(\+1 running, oldest 5 minutes ago Agent\)$/);
});

test('an unfinished subagent silent for longer than three newer finished ones is still read and counted', () => {
  const s = setup({ live: ID });
  s.main(jsonl([]));
  const old = Date.now() / 1000 - 3600;
  s.agent('silent', jsonl([use('s1', 'Grep', { pattern: 'x' }, 3600000)]), { agentType: 'superdev:slice-reviewer', finished: false }, old);
  for (const [i, n] of ['f1', 'f2', 'f3'].entries()) {
    s.agent(n, jsonl([use(`${n}c`, 'Read', { file_path: `/${n}` }, 30000 - i * 1000), result(`${n}c`, 29000 - i * 1000)]), { agentType: 'superdev:doc-reader', finished: true }, old + 600 + i * 60);
  }
  const [line] = s.now();
  assert.match(line, /^alpha now: superdev:doc-reader Read "\/f3" done \d+ seconds ago \(\+1 running, oldest 1 hours ago Grep\)$/);
});

test('a running step agent and its unfinished workers head the Now line, nested transcripts read from the one subagents directory', () => {
  const s = setup({ live: ID });
  s.main(jsonl([use('t1', 'Agent', { description: 'review', subagent_type: 'superdev:review-step' }, 300000)]));
  s.agent('step', jsonl([use('s1', 'Agent', { description: 'final review', subagent_type: 'superdev:final-reviewer' }, 200000)]), { agentType: 'superdev:review-step', spawnDepth: 1, finished: false });
  s.agent('w1', jsonl([use('w1c', 'Read', { file_path: '/x' }, 10000)]), { agentType: 'superdev:final-reviewer', parentAgentId: 'step', spawnDepth: 2, finished: false });
  s.agent('w2', jsonl([use('w2c', 'Grep', { pattern: 'y' }, 20000)]), { agentType: 'superdev:simplicity-reviewer', parentAgentId: 'step', spawnDepth: 2, finished: false });
  s.agent('w3', jsonl([use('w3c', 'Grep', { pattern: 'z' }, 90000), result('w3c', 80000)]), { agentType: 'superdev:doc-reader', parentAgentId: 'step', spawnDepth: 2, finished: true });
  const [line] = s.now();
  assert.match(line, /^alpha now: \[step review-step; workers final-reviewer, simplicity-reviewer\] superdev:final-reviewer Read "\/x" running \d+ seconds ago \(\+\d+ running, oldest 5 minutes ago Agent\)$/);
});

test('a worker is an unfinished subagent whose parentAgentId is the running step agent', () => {
  const s = setup({ live: ID });
  s.main(jsonl([use('t1', 'Bash', { command: 'ls' }, 5000)]));
  s.agent('step', jsonl([use('s1', 'Read', { file_path: '/a' }, 60000)]), { agentType: 'superdev:review-step', spawnDepth: 1, finished: false });
  s.agent('w1', jsonl([use('w1c', 'Read', { file_path: '/x' }, 10000)]), { agentType: 'superdev:final-reviewer', parentAgentId: 'step', spawnDepth: 2, finished: false });
  s.agent('o1', jsonl([use('o1c', 'Read', { file_path: '/y' }, 20000)]), { agentType: 'superdev:implementer', parentAgentId: 'gone', spawnDepth: 2, finished: false });
  assert.match(s.now()[0], /^alpha now: \[step review-step; workers final-reviewer\] /);
});

test('a finished step agent heads no Now line', () => {
  const s = setup({ live: ID });
  s.main(jsonl([use('t1', 'Bash', { command: 'ls' }, 5000)]));
  s.agent('step', jsonl([use('s1', 'Read', { file_path: '/a' }, 60000), result('s1', 59000)]), { agentType: 'superdev:review-step', spawnDepth: 1, finished: true });
  assert.match(s.now()[0], /^alpha now: controller Bash "ls" running \d+ seconds ago$/);
});

test('an unfinished step agent last written before the controller\'s newest call is an interrupted step and heads no Now line', () => {
  const s = setup({ live: ID });
  s.main(jsonl([use('t1', 'Bash', { command: 'ls' }, 5000)]));
  s.agent('step', jsonl([use('s1', 'Read', { file_path: '/a' }, 600000)]), { agentType: 'superdev:review-step', spawnDepth: 1, finished: false }, Date.now() / 1000 - 3600);
  assert.match(s.now()[0], /^alpha now: controller Bash "ls" running \d+ seconds ago \(\+1 running, oldest 10 minutes ago Read\)$/);
});

test('an unfinished step agent silent in one long worker call still heads the Now line while its worker is being written', () => {
  const s = setup({ live: ID });
  s.main(jsonl([use('t1', 'Bash', { command: 'ls' }, 5000)]));
  s.agent('step', jsonl([use('s1', 'Agent', { description: 'final review', subagent_type: 'superdev:final-reviewer' }, 600000)]), { agentType: 'superdev:review-step', spawnDepth: 1, finished: false }, Date.now() / 1000 - 3600);
  s.agent('w1', jsonl([use('w1c', 'Read', { file_path: '/x' }, 2000)]), { agentType: 'superdev:final-reviewer', parentAgentId: 'step', spawnDepth: 2, finished: false });
  assert.match(s.now()[0], /^alpha now: \[step review-step; workers final-reviewer\] /);
});

test('an interrupted step whose unfinished worker is also stale heads no Now line', () => {
  const s = setup({ live: ID });
  s.main(jsonl([use('t1', 'Bash', { command: 'ls' }, 5000)]));
  const old = Date.now() / 1000 - 3600;
  s.agent('step', jsonl([use('s1', 'Agent', { description: 'final review', subagent_type: 'superdev:final-reviewer' }, 600000)]), { agentType: 'superdev:review-step', spawnDepth: 1, finished: false }, old);
  s.agent('w1', jsonl([use('w1c', 'Read', { file_path: '/x' }, 590000)]), { agentType: 'superdev:final-reviewer', parentAgentId: 'step', spawnDepth: 2, finished: false }, old);
  assert.match(s.now()[0], /^alpha now: controller Bash "ls" running \d+ seconds ago \(\+2 running, oldest 10 minutes ago Agent\)$/);
});

test('a step agent silent while a depth-2 descendant is being written still heads the Now line', () => {
  const s = setup({ live: ID });
  s.main(jsonl([use('t1', 'Bash', { command: 'ls' }, 5000)]));
  const old = Date.now() / 1000 - 3600;
  s.agent('step', jsonl([use('s1', 'Agent', { description: 'review', subagent_type: 'superdev:final-reviewer' }, 600000)]), { agentType: 'superdev:review-step', spawnDepth: 1, finished: false }, old);
  s.agent('w1', jsonl([use('w1c', 'Agent', { description: 'dig', subagent_type: 'superdev:doc-reader' }, 590000)]), { agentType: 'superdev:final-reviewer', parentAgentId: 'step', spawnDepth: 2, finished: false }, old);
  s.agent('d1', jsonl([use('d1c', 'Read', { file_path: '/y' }, 2000)]), { agentType: 'superdev:doc-reader', parentAgentId: 'w1', spawnDepth: 3, finished: false });
  assert.match(s.now()[0], /^alpha now: \[step review-step; workers/);
});

test('with live unset and session set, an unanswered last call reads ended, never running', () => {
  const s = setup({ session: ID });
  s.main(jsonl([use('t1', 'Bash', { command: 'sleep 1' }, 60000)]));
  const [line] = s.now();
  assert.match(line, /^alpha now: controller Bash "sleep 1" ended 1 minutes ago$/);
});

test('with live unset and session set, an answered last call reads ended, never done', () => {
  const s = setup({ session: ID });
  s.main(jsonl([use('t1', 'Bash', { command: 'sleep 1' }, 60000), result('t1', 50000), use('t2', 'Read', { file_path: '/a' }, 40000)]));
  s.agent('a1', jsonl([use('u1', 'Grep', { pattern: 'x' }, 20000), result('u1', 10000)]), { agentType: 'superdev:doc-reader', finished: false });
  const [line] = s.now();
  assert.match(line, /^alpha now: superdev:doc-reader Grep "x" ended \d+ seconds ago$/);
});

test('a subagent meta file over its read cap reads as no meta, type agent', () => {
  const s = setup({ live: ID });
  s.main(jsonl([]));
  s.agent('big', jsonl([use('b1', 'Grep', { pattern: 'x' }, 5000)]), { agentType: 'superdev:doc-reader', finished: false, pad: 'x'.repeat(8192) });
  const [line] = s.now();
  assert.match(line, /^alpha now: agent Grep "x" running \d+ seconds ago$/);
});

test('a last line of one tool result over 1 MB gives no call in the last 1 MB, and a subagent call is named instead', () => {
  const s = setup({ live: ID });
  s.main(jsonl([use('t1', 'Read', { file_path: '/big' }, 60000), result('t1', 59000, 'SECRET'.repeat(200000))]));
  assert.deepStrictEqual(s.now(), ['alpha now: unknown (no call in the last 1 MB)']);
  assert.doesNotMatch(s.status(), /SECRET/);
  s.agent('a1', jsonl([use('u1', 'Glob', { pattern: '**/*.js' }, 2000)]), { agentType: 'Explore', finished: false });
  assert.match(s.now()[0], /^alpha now: Explore Glob "\*\*\/\*\.js" running \d+ seconds ago$/);
});

test('a line and a multi-byte character split across a 64 KB boundary are read whole', () => {
  const s = setup({ live: ID });
  const head = jsonl([use('t0', 'Read', { file_path: '/a' }, 9000), result('t0', 8000)]);
  // The command's run of two-byte characters spans the boundary 64 KB before the end; one ASCII byte shifts the boundary
  // onto the second byte of a character where it would otherwise fall between two.
  for (const prefix of ['', 'x']) {
    const line = JSON.stringify(use('t1', 'Bash', { command: prefix + 'é'.repeat(40000) }, 1000)) + '\n';
    const file = Buffer.from(head + line);
    const runStart = Buffer.byteLength(head) + Buffer.from(line).indexOf('é') ;
    if ((file.length - 65536 - runStart) % 2 !== 1) continue;
    s.main(file);
    const [now] = s.now();
    assert.ok(!now.includes('�'));
    assert.match(now, new RegExp(`^alpha now: controller Bash "${prefix}${'é'.repeat(80 - prefix.length)}" running \\d+ seconds ago$`));
    return;
  }
  assert.fail('no prefix put the boundary inside a character');
});

test('a missing transcript, an unreadable one, a non-JSON line, and a meta without agentType each read as stated', (t) => {
  const s = setup({ live: ID });
  assert.deepStrictEqual(s.now(), ['alpha now: unknown (no transcript)']);
  assert.match(s.status(), /^alpha path /m);
  s.main('not json at all\n' + jsonl([use('t1', 'Edit', { file_path: '/b' }, 4000)]));
  s.agent('m', jsonl([use('u1', 'WebFetch', { url: 'https://example.com' }, 1000)]), {});
  assert.match(s.now()[0], /^alpha now: agent WebFetch "https:\/\/example\.com" running \d+ seconds ago \(\+1 running, oldest \d+ seconds ago Edit\)$/);
  if (process.platform === 'win32' || (process.getuid && process.getuid() === 0)) return t.skip('permission bits do not deny this reader');
  fs.chmodSync(path.join(s.project, `${ID}.jsonl`), 0o000);
  try {
    assert.deepStrictEqual(s.now(), ['alpha now: unknown (transcript unreadable)']);
    assert.match(s.status(), /^alpha steering none$/m);
  } finally {
    fs.chmodSync(path.join(s.project, `${ID}.jsonl`), 0o644);
  }
});

test('a target holding escapes, controls, and newlines prints stripped and collapsed, and astral targets cut on a code point', () => {
  const s = setup({ live: ID });
  s.main(jsonl([use('t1', 'Bash', { command: 'echo \u001b[31mred\u001b[0m\nnext\tcol\u0007 \u001b]0;title\u0007end' }, 1000)]));
  const [esc] = s.now();
  assert.ok(!/[\u0000-\u001f\u007f]/.test(esc));
  assert.match(esc, /^alpha now: controller Bash "echo red next col end" running/);
  s.main(jsonl([use('t1', 'Bash', { command: '😀'.repeat(300) }, 1000)]));
  const [astral] = s.now();
  assert.ok(Array.from(astral).length <= 240);
  assert.ok(astral.includes(`"${'😀'.repeat(80)}"`));
  assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(astral));
  s.main(jsonl([use('t1', '😀'.repeat(300), { command: 'x' }, 1000)]));
  const [long] = s.now();
  assert.strictEqual(Array.from(long).length, 240);
  assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])/.test(long));
});

test('the Now line sits after the run-root lines and before the steering lines, and prints for a missing checkout', () => {
  const gone = path.join(scratch, 'gone-checkout');
  const s = setup({ live: ID }, { path: gone });
  s.main(jsonl([use('t1', 'Bash', { command: 'ls' }, 1000)]));
  const lines = s.status().trim().split('\n');
  assert.deepStrictEqual(lines.map((l) => l.replace(/^alpha (now|path|checkout|steering).*$/, '$1')), ['component alpha', 'path', 'checkout', 'now', 'steering']);
});

test('a hand-edited live value outside the id form prints unknown and reads no file outside the projects directory', () => {
  const s = setup({});
  const record = path.join(s.cwd, '.superdev', 'conduct', 'feat-x.md');
  fs.appendFileSync(record, 'live: ../../x\n');
  fs.writeFileSync(path.join(s.config, 'x.jsonl'), jsonl([use('t1', 'Bash', { command: 'LEAKED' }, 1000)]));
  assert.deepStrictEqual(s.now(), ['alpha now: unknown (record id is not a session id)']);
  assert.doesNotMatch(s.status(), /LEAKED/);
});

test('a status read leaves the configuration directory and the run roots byte-identical', () => {
  const participant = dir();
  const root = path.join(participant, '.superdev', 'scopes', 'x');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'ledger.md'), '# Ledger — x\n\n**Stage:** implementing\n');
  const s = setup({ live: ID }, { path: participant });
  s.main(jsonl([use('t1', 'Bash', { command: 'ls' }, 1000)]));
  s.agent('a1', jsonl([use('u1', 'Read', { file_path: '/r' }, 500)]), { agentType: 'Explore', finished: false });
  const snap = (d) => {
    const out = {};
    const walk = (x) => {
      for (const e of fs.readdirSync(x, { withFileTypes: true })) {
        const p = path.join(x, e.name);
        if (e.isDirectory()) walk(p);
        else out[p] = [fs.readFileSync(p, 'utf8'), fs.statSync(p).mtimeMs];
      }
    };
    walk(d);
    return out;
  };
  const before = { config: snap(s.config), root: snap(root) };
  assert.match(s.now()[0], /^alpha now: Explore Read/);
  assert.deepStrictEqual({ config: snap(s.config), root: snap(root) }, before);
});

test('a Now line shows an invisible character of the component name as an escape', () => {
  const s = setup({});
  assert.strictEqual(s.cli(['add', 'feat/x', '--component', 'be\u200bta', '--path', dir()]).status, 0);
  assert.strictEqual(s.cli(['set', 'feat/x', '--component', 'be\u200bta', 'live', ID]).status, 0);
  s.main(jsonl([use('t1', 'Bash', { command: 'npm test' }, 5000)]));
  assert.match(s.status(), /^be\\u\{200b\}ta now: controller Bash "npm test" running/m);
});
