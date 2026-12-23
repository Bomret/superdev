'use strict';

// Suite for plugin/scripts/scope.js's `consent withdraw` verb (ADR 0345, INV-0117, INV-0254, INV-0271). Each case builds a run root in a temporary git
// repository, records consent through the verbs that record it, and reads the verdict back through `consent --root`, the interface a merge reads.
// `tests/scope-merge.test.js` holds the cases in which a merge and a withdrawal meet.

require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { call } = require('./scope-setup');

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-consent-withdraw-')));
process.env.CLAUDE_CONFIG_DIR = path.join(dir, 'claude-config');
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const SESSION = '11111111-2222-4333-8444-555555555555';
const APPROVAL = 'merge it once CI is green';
const QUESTION = 'Ship #7 now?';
const YES = 'Yes, ship it';
let n = 0;

function repo(stage = 'submitted') {
  const top = path.join(dir, 'repo' + n++);
  const root = path.join(top, '.superdev', 'scopes', 'alpha');
  fs.mkdirSync(root, { recursive: true });
  cp.execFileSync('git', ['init', '-q'], { cwd: top });
  cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: top });
  cp.execFileSync('git', ['branch', 'feat/alpha'], { cwd: top });
  fs.writeFileSync(path.join(top, '.gitignore'), '.superdev/\n');
  fs.writeFileSync(path.join(root, 'ledger.md'), `# Ledger — alpha\n\n**Stage:** ${stage}\n**Branch:** feat/alpha\n**Anchor:** #7 — Title\n`);
  return { top, root };
}
const ok = (r) => {
  assert.ok(r.ok, r.err);
  return r.out;
};
const step = (s, ...argv) => ok(call(['step', ...argv, '--root', s.root], '', s.top));
const verdict = (s, extra = []) => ok(call(['consent', '--root', s.root, ...extra], '', s.top));
const withdraw = (s) => call(['consent', 'withdraw', '--root', s.root, '--session', SESSION], '', s.top);
const file = (text) => {
  const f = path.join(dir, `file${n++}.txt`);
  fs.writeFileSync(f, text);
  return f;
};

// Appends one typed entry to the session's transcript and returns the transcript's path. `at` defaults to now.
function typed(s, content, { at = new Date().toISOString(), ...extra } = {}) {
  const f = path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', s.top.replace(/[^a-zA-Z0-9]/g, '-'), `${SESSION}.jsonl`);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.appendFileSync(f, JSON.stringify({ type: 'user', uuid: `entry-${n++}`, timestamp: at, origin: { kind: 'human' }, message: { role: 'user', content }, ...extra }) + '\n');
  return f;
}
const hook = (s, input) => ok(call(['consent', 'record'], JSON.stringify({ session_id: SESSION, cwd: s.top, ...input }), s.top));
const quote = (s) => {
  typed(s, APPROVAL);
  return call(['consent', 'quote', '--root', s.root, '--session', SESSION, '--message-file', file(APPROVAL), '--deploy', 'none'], '', s.top);
};
const typeShip = (s, options) => typed(s, '<command-message>superdev:ship</command-message>\n<command-name>/superdev:ship</command-name>', options);
const hookShip = (s, transcript) => hook(s, { hook_event_name: 'UserPromptSubmit', prompt: '/superdev:ship', transcript_path: transcript });
const pending = (s) => ok(call(['consent', 'pending', '--root', s.root, '--session', SESSION, '--question-file', file(QUESTION), '--yes', YES], '', s.top));
const answer = (s) => {
  const id = `toolu_${n++}`;
  const answers = { [QUESTION]: YES };
  const transcript = typed(s, [{ type: 'tool_result', tool_use_id: id, content: 'answered' }], { toolUseResult: { answers }, origin: undefined });
  hook(s, { hook_event_name: 'PostToolUse', tool_name: 'AskUserQuestion', tool_use_id: id, tool_response: { answers }, transcript_path: transcript });
};

// How each kind comes to stand on a run whose submit step ended, and the ship states a withdrawal can meet.
const GIVE = {
  quoted: (s) => ok(quote(s)),
  typed: (s) => hookShip(s, typeShip(s)),
  yes: (s) => { pending(s); answer(s); },
  carried: (s) => { step(s, 'set', 'ship'); step(s, 'block'); },
};
const SHIP = {
  'never started': () => {},
  running: (s) => step(s, 'set', 'ship'),
  blocked: (s) => { step(s, 'set', 'ship'); step(s, 'block'); },
  'set again after a block': (s) => { step(s, 'set', 'ship'); step(s, 'block'); step(s, 'set', 'ship'); },
};

for (const [kind, give] of Object.entries(GIVE)) {
  test(`A withdrawal ends ${kind} consent in every ship state, and no later block or set of ship brings it back.`, () => {
    for (const [state, enter] of Object.entries(SHIP)) {
      const s = repo();
      step(s, 'set', 'submit');
      step(s, 'clear');
      give(s);
      assert.strictEqual(verdict(s), kind);
      enter(s);
      const out = ok(withdraw(s));
      assert.match(out, new RegExp(`ended ${kind} consent for scope alpha`), `${kind}, ship ${state}`);
      const none = (why) => assert.strictEqual(verdict(s), 'none', `${kind}, ship ${state}: ${why}`);
      none('after the withdrawal');
      step(s, 'block');
      none('a block');
      step(s, 'set', 'ship');
      none('ship set again');
      step(s, 'block');
      none('ship blocked again');
    }
  });
}

test('A withdrawal before a resubmit still keeps a later ship block from carrying a consent.', () => {
  const s = repo('documented');
  ok(quote(s));
  ok(withdraw(s));
  step(s, 'set', 'submit');
  step(s, 'clear');
  step(s, 'set', 'ship');
  step(s, 'block');
  assert.strictEqual(verdict(s), 'none');
});

test('A withdrawal names every kind it ended.', () => {
  const s = repo();
  step(s, 'set', 'submit');
  step(s, 'clear');
  GIVE.typed(s);
  GIVE.quoted(s);
  assert.match(ok(withdraw(s)), /ended typed, quoted consent/);
  assert.match(ok(withdraw(s)), /no consent stood for scope alpha/);
});

test('After a withdrawal a typed ship, a yes to a newly registered question, and a newly typed approval each give consent again, while ship runs too.', () => {
  for (const kind of ['typed', 'yes', 'quoted']) {
    for (const enter of [SHIP['never started'], SHIP.running, SHIP.blocked]) {
      const s = repo();
      step(s, 'set', 'submit');
      step(s, 'clear');
      GIVE.typed(s);
      enter(s);
      ok(withdraw(s));
      GIVE[kind](s);
      assert.strictEqual(verdict(s), kind);
      step(s, 'set', 'ship');
      step(s, 'clear');
      assert.strictEqual(verdict(s), 'none', 'the end of the ship step ends it');
    }
  }
});

test('An approval typed before the withdrawal can no longer be quoted.', () => {
  const s = repo('implementing');
  typed(s, APPROVAL);
  ok(withdraw(s));
  const r = call(['consent', 'quote', '--root', s.root, '--session', SESSION, '--message-file', file(APPROVAL), '--deploy', 'none'], '', s.top);
  assert.strictEqual(r.ok, false);
  assert.match(r.err, /older than the last event/);
});

test('A ship command typed before the withdrawal and recorded after it gives no consent, and neither does one with no readable time.', () => {
  for (const at of [undefined, 'never']) {
    const s = repo();
    step(s, 'set', 'submit');
    step(s, 'clear');
    const transcript = typeShip(s, { at });
    ok(withdraw(s));
    hookShip(s, transcript);
    assert.strictEqual(verdict(s), 'none');
  }
});

test('A withdrawal ends the pending ship question: a yes to it records nothing until it is registered again.', () => {
  const s = repo();
  step(s, 'set', 'submit');
  step(s, 'clear');
  pending(s);
  ok(withdraw(s));
  answer(s);
  assert.strictEqual(verdict(s), 'none');
  pending(s);
  answer(s);
  assert.strictEqual(verdict(s), 'yes');
});

test('A trace that cannot be written refuses and claims no withdrawal.', () => {
  const s = repo('implementing');
  ok(quote(s));
  const trace = path.join(s.root, 'trace.jsonl');
  fs.chmodSync(trace, 0o444);
  const r = withdraw(s);
  fs.chmodSync(trace, 0o644);
  assert.strictEqual(r.ok, false);
  assert.match(r.err, /cannot be written; nothing withdrawn/);
  assert.strictEqual(r.out, '');
  assert.strictEqual(verdict(s), 'quoted');
});

test('Afk consent outlives a withdrawal, which says so, for the session it covers.', () => {
  const s = repo();
  step(s, 'set', 'submit');
  step(s, 'clear');
  const afk = (...argv) => ok(call(['afk', ...argv], '', s.top));
  afk('init', '--mode', 'auto', '--deadline', '3600', '--version', '0.140.0', '--anchor', '#7:feat/alpha');
  afk('anchor', '#7', '--state', 'running', '--session', SESSION, '--run', /^run (\S+)$/m.exec(afk('get'))[1]);
  GIVE.typed(s);
  assert.match(ok(withdraw(s)), /afk consent still covers scope alpha/);
  assert.strictEqual(verdict(s), 'none');
  assert.strictEqual(verdict(s, ['--session', SESSION]), 'afk');
});

test('At shipped and closed the merge may have landed, and at any other stage with no merge started the verb says nothing of it.', () => {
  for (const stage of ['shipped', 'closed']) assert.match(ok(withdraw(repo(stage))), /may have landed/, stage);
  assert.doesNotMatch(ok(withdraw(repo('submitted'))), /may have landed/);
});

test('Refused: a conducted run, a missing or malformed session, and an extra argument, each withdrawing nothing.', () => {
  const s = repo('implementing');
  ok(quote(s));
  const refused = (r, why) => {
    assert.strictEqual(r.ok, false);
    assert.match(r.err, why);
  };
  refused(call(['consent', 'withdraw', '--root', s.root], '', s.top), /--session/);
  refused(call(['consent', 'withdraw', '--root', s.root, '--session', 'x'], '', s.top), /--session/);
  refused(call(['consent', 'withdraw', '--root', s.root, '--session', SESSION, 'extra'], '', s.top), /unrecognized argument/);
  fs.writeFileSync(path.join(s.root, 'run.lock'), 'conducted ffffffff-2222-4333-8444-555555555555\n');
  refused(withdraw(s), /conductor/);
  fs.rmSync(path.join(s.root, 'run.lock'));
  assert.strictEqual(verdict(s), 'quoted');
});
