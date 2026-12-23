'use strict';

// Suite for plugin/scripts/scope.js's `consent quote` verb and the `quoted` kind `consent --root` reads (ADR 0345, INV-0271). Each case builds run
// roots in a temporary git repository, writes the session's transcript where and in the form Claude Code writes it, and reads the verdict back
// through `consent --root`, the interface a merge reads. A refusal waits for a transcript that lags, so a case puts every shape it refuses into one call.

require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { call, scopePath } = require('./scope-setup');

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-consent-quote-')));
process.env.CLAUDE_CONFIG_DIR = path.join(dir, 'claude-config');
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const SESSION = '11111111-2222-4333-8444-555555555555';
const APPROVAL = 'Yes, ship PR #1081 sobald full-suite grün ist';
let n = 0;

// A repository holding one run root and scope branch per `[slug, stage]` pair.
function repo(...runs) {
  const top = path.join(dir, 'repo' + n++);
  fs.mkdirSync(top);
  cp.execFileSync('git', ['init', '-q'], { cwd: top });
  cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: top });
  const roots = {};
  for (const [slug, stage] of runs) {
    cp.execFileSync('git', ['branch', `feat/${slug}`], { cwd: top });
    roots[slug] = runRoot(top, slug, stage);
  }
  return { top, roots, root: Object.values(roots)[0] };
}
function runRoot(top, slug, stage) {
  const root = path.join(top, '.superdev', 'scopes', slug);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'ledger.md'), `# Ledger — ${slug}\n\n**Stage:** ${stage}\n**Branch:** feat/${slug}\n**Anchor:** #7 — Title\n`);
  return root;
}

const HUMAN = { origin: { kind: 'human' } };
const now = () => new Date().toISOString();
const entry = (type, fields) => JSON.stringify({ type, uuid: `entry-${n++}`, isSidechain: false, timestamp: now(), ...fields });
const user = (content, extra = HUMAN) => entry('user', { message: { role: 'user', content }, ...extra });
const queued = (prompt, extra = {}) => entry('attachment', { attachment: { type: 'queued_command', commandMode: 'prompt', prompt, ...HUMAN, ...extra } });
const command = (name, args) => user(`<command-message>${name.slice(1)}</command-message>\n<command-name>${name}</command-name>${args === undefined ? '' : `\n<command-args>${args}</command-args>`}`);
// An `AskUserQuestion` call and its result entry, the answer beside the option labels it was asked with.
const card = (answer, { multiSelect = false, tool = 'AskUserQuestion' } = {}) => {
  const id = `toolu_${n++}`;
  const question = 'Which way?';
  return [
    entry('assistant', { message: { role: 'assistant', content: [{ type: 'tool_use', id, name: tool, input: {} }] } }),
    user([{ type: 'tool_result', tool_use_id: id, content: 'answered' }], { toolUseResult: { questions: [{ question, header: 'Way', multiSelect, options: [{ label: 'Merge it' }, { label: 'Wait' }] }], answers: { [question]: answer } } }),
  ].join('\n');
};

const slugOf = (p) => p.replace(/[^a-zA-Z0-9]/g, '-');
const transcriptPath = (project, session = SESSION) => path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', slugOf(project), `${session}.jsonl`);
function transcript(project, lines, session = SESSION) {
  const file = transcriptPath(project, session);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.join('\n') + '\n');
  return file;
}
function messageFile(text) {
  const file = path.join(dir, `message${n++}.txt`);
  fs.writeFileSync(file, text);
  return file;
}
const quote = (root, message = APPROVAL, session = SESSION) =>
  call(['consent', 'quote', '--root', root, '--session', session, '--message-file', messageFile(message), '--deploy', 'none'], '', dir);
// `quote` in a process of its own, for the refusals that wait: several of them wait at the same time.
const quoteApart = (root, message = APPROVAL, session = SESSION) => new Promise((resolve) => {
  const argv = [scopePath, 'consent', 'quote', '--root', root, '--session', session, '--message-file', messageFile(message), '--deploy', 'none'];
  cp.execFile(process.execPath, argv, { cwd: dir }, (e, out, err) => resolve({ ok: !e, code: e ? e.code : 0, out, err }));
});
const verdict = (root, extra = []) => {
  const r = call(['consent', '--root', root, ...extra], '', dir);
  assert.ok(r.ok, r.err);
  return r.out;
};
const step = (root, ...argv) => {
  const r = call(['step', ...argv, '--root', root], '', dir);
  assert.ok(r.ok, r.err);
};
const quotedRecords = (root) => {
  const file = path.join(root, 'trace.jsonl');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.includes('"quoted"')) : [];
};

test('A message the operator typed between turns is recorded, printed with its scope, and read as quoted.', () => {
  const { top, root } = repo(['alpha', 'implementing']);
  transcript(top, [user('hello'), user(APPROVAL)]);
  const r = quote(root, `${APPROVAL}\n`);
  assert.ok(r.ok, r.err);
  assert.match(r.out, /scope alpha/);
  assert.ok(r.out.includes(APPROVAL), r.out);
  assert.strictEqual(verdict(root), 'quoted');
});

// Each shape in which Claude Code writes a message the operator typed, with the message the main loop hands over for it.
const TYPED = {
  'a message with an app-injected reminder beside it': [user([{ type: 'text', text: '<system-reminder>\nhidden\n</system-reminder>' }, { type: 'text', text: `${APPROVAL}\n` }]), APPROVAL],
  'a reminder inside the same text': [user(`<system-reminder>a</system-reminder>\n${APPROVAL}\n<system-reminder>b</system-reminder>`), APPROVAL],
  'a slash command with words beside its reference': [command('/superdev:implement', '#1085 and ship it once CI is green'), '/superdev:implement #1085 and ship it once CI is green'],
  'a slash command without arguments': [command('/ship-it'), '/ship-it'],
  'a message queued while a turn runs': [queued(APPROVAL), APPROVAL],
  'an own-words answer on a card': [card(APPROVAL), APPROVAL],
  'an own-words answer on a multi-select card': [card([APPROVAL], { multiSelect: true }), APPROVAL],
};
for (const [name, [line, message]] of Object.entries(TYPED)) {
  test(`Recorded: ${name}.`, () => {
    const { top, root } = repo(['alpha', 'implementing']);
    transcript(top, [line]);
    const r = quote(root, message);
    assert.ok(r.ok, r.err);
    assert.strictEqual(verdict(root), 'quoted');
  });
}

test('A match far from the end of a long transcript, beside a torn last line, is found.', () => {
  const { top, root } = repo(['alpha', 'implementing']);
  const file = transcript(top, [user(APPROVAL), ...Array.from({ length: 30 }, () => user('x'.repeat(100000)))]);
  fs.appendFileSync(file, '{"type":"user","message":{"role":"us');
  assert.ok(fs.statSync(file).size > 2 * 1024 * 1024);
  const r = quote(root);
  assert.ok(r.ok, r.err);
});

test('The transcript counts under an ancestor and a checkout of the repository, and one of another project refuses.', () => {
  const { top, root, roots } = repo(['alpha', 'implementing'], ['beta', 'implementing'], ['gamma', 'implementing']);
  const other = 'aaaaaaaa-2222-4333-8444-555555555555';
  transcript(path.join(dir, 'elsewhere'), [user(APPROVAL)], other);
  const refused = quote(root, APPROVAL, other);
  assert.strictEqual(refused.ok, false);
  assert.match(refused.err, /no transcript in a project of this repository/);
  assert.strictEqual(verdict(root), 'none');
  const ancestor = 'bbbbbbbb-2222-4333-8444-555555555555';
  transcript(dir, [user('ship from above')], ancestor);
  assert.ok(quote(roots.beta, 'ship from above', ancestor).ok);
  const tree = path.join(dir, `tree${n++}`);
  cp.execFileSync('git', ['worktree', 'add', '-q', '--detach', tree], { cwd: top, stdio: 'pipe' });
  const checkout = 'cccccccc-2222-4333-8444-555555555555';
  transcript(tree, [user('ship from a checkout')], checkout);
  assert.ok(quote(roots.gamma, 'ship from a checkout', checkout).ok);
});

test('Refused before any transcript is judged: a malformed session, a missing or empty message file, and an unreadable transcript.', () => {
  const { top, root } = repo(['alpha', 'implementing']);
  transcript(top, [user(APPROVAL)]);
  const refused = (r, why) => {
    assert.strictEqual(r.ok, false);
    assert.match(r.err, why);
  };
  refused(quote(root, APPROVAL, '../../etc'), /--session needs/);
  refused(call(['consent', 'quote', '--root', root, '--session', SESSION, '--deploy', 'none'], '', dir), /--message-file/);
  refused(call(['consent', 'quote', '--root', root, '--session', SESSION, '--message-file', path.join(dir, 'absent'), '--deploy', 'none'], '', dir), /does not exist/);
  refused(call(['consent', 'quote', '--root', root, '--session', SESSION, '--message-file', messageFile(APPROVAL)], '', dir), /needs --deploy/);
  refused(quote(root, ' \n'), /empty/);
  const broken = 'dddddddd-2222-4333-8444-555555555555';
  fs.mkdirSync(transcriptPath(top, broken));
  refused(quote(root, APPROVAL, broken), /cannot be read/);
  assert.strictEqual(verdict(root), 'none');
  assert.strictEqual(fs.existsSync(path.join(root, 'trace.jsonl')), false);
});

test('A quoted consent outlives the submit step and a resubmit, a blocked ship, and a ship set again over a running one, and ends when a ship step ends.', () => {
  const { top, root } = repo(['alpha', 'implementing']);
  transcript(top, [user(APPROVAL)]);
  assert.ok(quote(root).ok);
  const stands = (why) => assert.strictEqual(verdict(root), 'quoted', why);
  for (let i = 0; i < 2; i++) {
    step(root, 'set', 'submit');
    step(root, 'clear');
    stands('after a submit step');
  }
  step(root, 'set', 'ship');
  stands('while ship runs');
  step(root, 'block');
  stands('a blocked ship, ahead of carried');
  step(root, 'set', 'ship');
  step(root, 'set', 'ship');
  stands('ship set again over a running one');
  step(root, 'clear');
  assert.strictEqual(verdict(root), 'none');
});

test('A quote recorded while a ship step runs counts.', () => {
  const { top, root } = repo(['alpha', 'submitted']);
  step(root, 'set', 'submit');
  step(root, 'clear');
  step(root, 'set', 'ship');
  transcript(top, [user(APPROVAL)]);
  assert.ok(quote(root).ok);
  assert.strictEqual(verdict(root), 'quoted');
});

test('A quote leaves a pending ship question standing.', () => {
  const { top, root } = repo(['alpha', 'submitted']);
  const at = ['--root', root, '--session', SESSION];
  assert.ok(call(['consent', 'pending', ...at, '--question-file', messageFile('Ship #7 now?'), '--yes', 'Yes, ship it']).ok);
  const file = transcript(top, [user(APPROVAL)]);
  assert.ok(quote(root).ok);
  const later = new Date(Date.now() + 1000).toISOString();
  fs.appendFileSync(file, user('Yes, ship it', { ...HUMAN, timestamp: later }) + '\n');
  assert.ok(call(['consent', 'record'], JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: 'Yes, ship it', session_id: SESSION, cwd: top, transcript_path: file }), top).ok);
  step(root, 'set', 'submit');
  assert.strictEqual(verdict(root), 'quoted', 'the yes ends at the submit step, and the quoted consent stays');
  assert.strictEqual(fs.readFileSync(path.join(root, 'trace.jsonl'), 'utf8').split('\n').filter((l) => l.includes('"source":"yes"')).length, 1);
});

test('A run at planned, shipped, or closed, the ship labels, a typed ship command, and a conducted run each refuse the quote.', () => {
  const { top, root, roots } = repo(['alpha', 'implementing'], ['p', 'planned'], ['s', 'shipped'], ['c', 'closed'], ['held', 'submitted']);
  transcript(top, [user(APPROVAL), user('Yes, ship it'), user('Merge now'), command('/superdev:ship', 'alpha')]);
  for (const slug of ['p', 's', 'c']) assert.match(quote(roots[slug]).err, /is at stage/);
  assert.match(quote(root, 'Yes, ship it').err, /consent hook/);
  assert.match(quote(root, '/superdev:ship alpha').err, /consent hook/);
  assert.ok(call(['consent', 'pending', '--root', root, '--session', SESSION, '--question-file', messageFile('Ship?'), '--yes', 'Merge now']).ok);
  assert.match(quote(root, 'Merge now').err, /yes label/);
  fs.writeFileSync(path.join(roots.held, 'run.lock'), `conducted ${SESSION}\n`);
  assert.match(quote(roots.held).err, /conductor/);
  for (const r of Object.values(roots)) assert.deepStrictEqual(quotedRecords(r), []);
  assert.strictEqual(verdict(roots.held, ['--conducted']), 'none');
});

test('No file of the run root holds the message or a hash of it, and the printed message carries no raw control character.', () => {
  const { top, root } = repo(['alpha', 'implementing']);
  const message = 'ship it\u001b[31m, all green';
  transcript(top, [user(message)]);
  const r = quote(root, message);
  assert.ok(r.ok, r.err);
  assert.ok(!r.out.includes('\u001b'), 'the escape is printed escaped');
  const record = JSON.parse(quotedRecords(root)[0]);
  assert.deepStrictEqual(Object.keys(record).sort(), ['at', 'entry', 'kind', 'op', 'slice', 'source', 'terms', 'ts']);
  for (const f of fs.readdirSync(root)) assert.ok(!fs.readFileSync(path.join(root, f), 'utf8').includes('all green'), f);
});

test('A run trace that cannot be written refuses, and the message stays usable.', () => {
  const { top, root } = repo(['alpha', 'implementing']);
  transcript(top, [user(APPROVAL)]);
  fs.mkdirSync(path.join(root, 'trace.jsonl'));
  assert.throws(() => { const r = quote(root); if (!r.ok) throw new Error(r.err); });
  fs.rmdirSync(path.join(root, 'trace.jsonl'));
  assert.ok(quote(root).ok);
});

test('`scope.js consent quote --help` prints the verb\'s entry.', () => {
  const help = cp.execFileSync(process.execPath, [scopePath, 'consent', 'quote', '--help'], { cwd: dir, encoding: 'utf8' });
  assert.match(help, /^\s+consent quote --root <run-root> --session <uuid> --message-file <path> --deploy <value>/m);
});

test('Refusals that wait for a transcript that lags.', { concurrency: true }, async (t) => {
  await Promise.all([
    t.test('Nothing but a whole message the operator typed counts: every other shape records nothing, and the refusal names why.', async () => {
      const { top, root } = repo(['alpha', 'implementing']);
      transcript(top, [
        user(`Do not do this: ${APPROVAL}`), // the message is a substring of the typed one
        user(`${APPROVAL} nicht`),
        user(APPROVAL, { origin: { kind: 'peer', body: APPROVAL } }),
        user(APPROVAL, { origin: { kind: 'task-notification' } }),
        user(APPROVAL, {}), // no origin
        user(APPROVAL, { ...HUMAN, isMeta: true }),
        user(APPROVAL, { ...HUMAN, isSidechain: true }),
        user(APPROVAL, { ...HUMAN, isCompactSummary: true }),
        user(`<system-reminder>${APPROVAL}</system-reminder>`),
        user([{ type: 'text', text: APPROVAL }, { type: 'image', source: {} }]),
        user([{ type: 'tool_result', tool_use_id: 'toolu_bash', content: APPROVAL }], { toolUseResult: { stdout: APPROVAL } }),
        card(APPROVAL, { tool: 'mcp__other__ask' }),
        card(['Wait', APPROVAL], { multiSelect: true }),
        card(`Wait, ${APPROVAL}`, { multiSelect: true }),
        queued(APPROVAL, { origin: { kind: 'peer' }, isMeta: true }),
        queued(APPROVAL, { origin: undefined }),
        queued(APPROVAL, { commandMode: 'task-notification' }),
        entry('assistant', { message: { role: 'assistant', content: [{ type: 'text', text: APPROVAL }] } }),
      ]);
      const r = await quoteApart(root);
      assert.strictEqual(r.ok, false);
      assert.match(r.err, /holds no message the operator typed that equals the whole message/);
      assert.strictEqual(verdict(root), 'none');
      assert.deepStrictEqual(quotedRecords(root), []);
    }),
    t.test('A picked option on a card records nothing.', async () => {
      const { top, root } = repo(['alpha', 'implementing']);
      transcript(top, [card('Merge it'), card(['Merge it'], { multiSelect: true })]);
      assert.strictEqual((await quoteApart(root, 'Merge it')).ok, false);
      assert.strictEqual(verdict(root), 'none');
    }),
    t.test('One message gives one consent: not twice, not to a second run, not from a fork of the session, and not after the first run is gone.', async () => {
      const { top, root, roots } = repo(['alpha', 'implementing'], ['beta', 'implementing']);
      const typed = user(APPROVAL);
      transcript(top, [typed, queued(APPROVAL)]); // every equal entry found at the quote is used up
      assert.ok(quote(root).ok);
      const fork = 'eeeeeeee-2222-4333-8444-555555555555';
      transcript(top, [JSON.stringify({ ...JSON.parse(typed), uuid: 'copied-under-another-id' })], fork);
      const [again, second, forked] = await Promise.all([quoteApart(root), quoteApart(roots.beta), quoteApart(roots.beta, APPROVAL, fork)]);
      for (const r of [again, second, forked]) {
        assert.strictEqual(r.ok, false);
        assert.match(r.err, /already gave a consent/);
      }
      assert.strictEqual(quotedRecords(root).length, 1);
      fs.rmSync(root, { recursive: true });
      assert.strictEqual((await quoteApart(runRoot(top, 'alpha', 'implementing'))).ok, false);
      assert.strictEqual(verdict(roots.beta), 'none');
    }),
    t.test('Two processes that claim one message at once record one consent.', async () => {
      const { top, root, roots } = repo(['alpha', 'implementing'], ['beta', 'implementing']);
      transcript(top, [user(APPROVAL)]);
      const both = await Promise.all([quoteApart(root), quoteApart(roots.beta)]);
      assert.deepStrictEqual(both.map((r) => r.code).sort(), [0, 1]);
      assert.strictEqual(quotedRecords(root).length + quotedRecords(roots.beta).length, 1);
    }),
    t.test('A message older than an ended ship step, or with no readable time, refuses; the same words typed again record a new consent.', async () => {
      const { top, root } = repo(['alpha', 'submitted']);
      const file = transcript(top, [user(APPROVAL, { ...HUMAN, timestamp: '2026-01-01T00:00:00.000Z' }), user(APPROVAL, { ...HUMAN, timestamp: 'never' })]);
      step(root, 'set', 'ship');
      step(root, 'clear');
      const old = await quoteApart(root);
      assert.strictEqual(old.ok, false);
      assert.match(old.err, /older than the last event/);
      fs.appendFileSync(file, user(APPROVAL, { ...HUMAN, timestamp: new Date(Date.now() + 1000).toISOString() }) + '\n');
      assert.ok(quote(root).ok);
      assert.strictEqual(verdict(root), 'quoted');
    }),
  ]);
});
