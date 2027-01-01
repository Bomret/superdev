'use strict';

// Suite for plugin/scripts/scope.js's `consent review` verb (ADR 0370, INV-0289): the claim of the one scope review ship starts per recorded merge
// consent. Each case builds a run root in a temporary git repository, records consent through the verbs that record it, and reads the verdict back
// through `consent --root`.

const { dir, SESSION, next, git, runRoot, transcriptPath, file, quoteArgs, ok } = require('./scope-consent-setup');
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const { call, scopePath } = require('./scope-setup');

const APPROVAL = 'merge it once CI is green';
const QUESTION = 'Ship #7 now?';
const YES = 'Yes, ship it';

function repo() {
  const top = path.join(dir, 'repo' + next());
  fs.mkdirSync(top);
  git(top, 'init', '-q');
  git(top, 'commit', '-q', '--allow-empty', '-m', 'init');
  git(top, 'branch', 'feat/alpha');
  fs.writeFileSync(path.join(top, '.gitignore'), '.superdev/\n');
  const s = { top, root: runRoot(top, 'alpha', 'submitted') };
  step(s, 'set', 'submit');
  step(s, 'clear');
  return s;
}
const run = (s, argv, input = '') => call([...argv, '--root', s.root], input, s.top);
const step = (s, ...argv) => ok(run(s, ['step', ...argv]));
const verdict = (s) => ok(run(s, ['consent'])).trim();
const claim = (s) => ok(run(s, ['consent', 'review'])).trim();
const block = (s) => { step(s, 'set', 'ship'); step(s, 'block'); };
const trace = (s) => path.join(s.root, 'trace.jsonl');
const claims = (s) => fs.readFileSync(trace(s), 'utf8').split('\n').filter((l) => l.includes('"op":"review"')).length;

// Appends one typed entry to the session's transcript and returns the transcript's path.
function typed(s, content, extra = {}) {
  const f = transcriptPath(s.top);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.appendFileSync(f, JSON.stringify({ type: 'user', uuid: `entry-${next()}`, timestamp: new Date().toISOString(), origin: { kind: 'human' }, message: { role: 'user', content }, ...extra }) + '\n');
  return f;
}
const hook = (s, input) => ok(call(['consent', 'record'], JSON.stringify({ session_id: SESSION, cwd: s.top, ...input }), s.top));
const GIVE = {
  typed: (s) => hook(s, {
    hook_event_name: 'UserPromptSubmit', prompt: '/superdev:ship',
    transcript_path: typed(s, '<command-message>superdev:ship</command-message>\n<command-name>/superdev:ship</command-name>'),
  }),
  yes: (s) => {
    ok(run(s, ['consent', 'pending', '--session', SESSION, '--question-file', file(QUESTION), '--yes', YES]));
    const id = `toolu_${next()}`;
    const answers = { [QUESTION]: YES };
    const transcript = typed(s, [{ type: 'tool_result', tool_use_id: id, content: 'answered' }], { toolUseResult: { answers }, origin: undefined });
    hook(s, { hook_event_name: 'PostToolUse', tool_name: 'AskUserQuestion', tool_use_id: id, tool_response: { answers }, transcript_path: transcript });
  },
  quoted: (s) => {
    typed(s, APPROVAL);
    ok(call(quoteArgs(s.root, APPROVAL), '', s.top));
  },
};

for (const [kind, give] of Object.entries(GIVE)) {
  const after = kind === 'quoted' ? 'quoted' : 'carried';
  test(`A blocked ship step under ${kind} consent starts one review, and the consent then reads ${after} through the next ship step.`, () => {
    const s = repo();
    give(s);
    block(s);
    assert.strictEqual(verdict(s), kind);
    assert.strictEqual(claim(s), 'started');
    assert.strictEqual(claims(s), 1, 'the claim is in the trace');
    assert.strictEqual(verdict(s), after);
    assert.strictEqual(claim(s), 'spent');
    step(s, 'set', 'review');
    step(s, 'clear');
    assert.strictEqual(verdict(s), after, 'the review leaves the consent standing');
    step(s, 'set', 'ship');
    assert.strictEqual(verdict(s), after, 'the started ship step still holds it');
    step(s, 'block');
    assert.strictEqual(claim(s), 'spent', 'a second blocked ship step under the same consent');
    assert.strictEqual(claims(s), 1);
  });

  test(`A new consent after one claimed under ${kind} consent allows one more start.`, () => {
    const s = repo();
    give(s);
    block(s);
    assert.strictEqual(claim(s), 'started');
    GIVE.typed(s);
    assert.strictEqual(verdict(s), 'typed');
    block(s);
    assert.strictEqual(claim(s), 'started');
    assert.strictEqual(claim(s), 'spent');
  });
}

test('No blocked ship step after the last submit step prints spent and records nothing.', () => {
  const s = repo();
  GIVE.typed(s);
  assert.strictEqual(claim(s), 'spent', 'no ship step');
  step(s, 'set', 'ship');
  assert.strictEqual(claim(s), 'spent', 'a running ship step');
  step(s, 'clear');
  assert.strictEqual(claim(s), 'spent', 'a cleared ship step');
  const again = repo();
  GIVE.quoted(again);
  block(again);
  step(again, 'set', 'submit');
  step(again, 'clear');
  assert.strictEqual(claim(again), 'spent', 'a submit step after the block');
  assert.strictEqual(claims(s) + claims(again), 0);
});

test('A blocked ship step with no recorded consent, or after a withdrawal, prints spent and records nothing.', () => {
  const s = repo();
  block(s);
  assert.strictEqual(claim(s), 'spent', 'no consent record');
  const w = repo();
  GIVE.typed(w);
  block(w);
  ok(run(w, ['consent', 'withdraw', '--session', SESSION]));
  assert.strictEqual(claim(w), 'spent', 'withdrawn');
  assert.strictEqual(claims(s) + claims(w), 0);
});

test('A withdrawal after the claim ends the carried consent.', () => {
  const s = repo();
  GIVE.typed(s);
  block(s);
  assert.strictEqual(claim(s), 'started');
  assert.match(ok(run(s, ['consent', 'withdraw', '--session', SESSION])), /ended carried consent/);
  assert.strictEqual(verdict(s), 'none');
});

test('A conducted lock prints spent and records nothing.', () => {
  const s = repo();
  GIVE.typed(s);
  block(s);
  fs.writeFileSync(path.join(s.root, 'run.lock'), `conducted ${SESSION}\n`);
  assert.strictEqual(claim(s), 'spent');
  assert.strictEqual(claims(s), 0);
});

test('Afk consent alone prints spent and records nothing.', () => {
  const s = repo();
  const runId = ok(call(['afk', 'init', '--mode', 'auto', '--deadline', '60', '--version', '1.0.0', '--anchor', '#7:feat/alpha'], '', s.top)).trim().split(' ')[1];
  ok(call(['afk', 'anchor', '#7', '--run', runId, '--state', 'running', '--session', SESSION], '', s.top));
  assert.strictEqual(ok(run(s, ['consent', '--session', SESSION])), 'afk');
  step(s, 'set', 'ship');
  step(s, 'clear');
  assert.strictEqual(claim(s), 'spent');
  assert.strictEqual(claims(s), 0);
});

test('A missing, empty, unreadable, or edited trace prints spent, and an edited one stays spent after a reseal.', () => {
  for (const [name, spoil] of [
    ['missing', (f) => fs.rmSync(f)],
    ['empty', (f) => fs.writeFileSync(f, '')],
    ['unreadable', (f) => { fs.rmSync(f); fs.mkdirSync(f); }],
    ['edited', (f) => fs.writeFileSync(f, fs.readFileSync(f, 'utf8').split('\n').filter((l) => !l.includes('"op":"review"')).join('\n'))],
  ]) {
    const s = repo();
    GIVE.typed(s);
    block(s);
    if (name === 'edited') assert.strictEqual(claim(s), 'started');
    spoil(trace(s));
    assert.strictEqual(claim(s), 'spent', name);
    assert.strictEqual(claim(s), 'spent', `${name}, asked again`);
  }
});

test('On an adopted run only a consent recorded after the adoption starts a review.', () => {
  const s = repo();
  GIVE.quoted(s);
  const body = ok(run(s, ['publish']));
  fs.writeFileSync(path.join(s.root, 'dod.md'), '## Definition of Done\n\n- [ ] The first thing holds — #7\n');
  fs.rmSync(path.join(s.root, 'ledger.md'));
  ok(run(s, ['adopt'], body));
  block(s);
  assert.strictEqual(claim(s), 'spent', 'a consent from before the adoption');
  GIVE.typed(s);
  block(s);
  assert.strictEqual(claim(s), 'started');
});

test('The help names `consent review`, and an unknown argument is refused with nothing recorded.', () => {
  const s = repo();
  GIVE.typed(s);
  block(s);
  const help = cp.execFileSync(process.execPath, [scopePath, 'consent', 'review', '--help'], { cwd: s.top, encoding: 'utf8' });
  assert.match(help, /consent review --root <run-root>/);
  const r = run(s, ['consent', 'review', 'now']);
  assert.ok(!r.ok);
  assert.match(r.err, /consent review: unrecognized argument "now"/);
  assert.strictEqual(claims(s), 0);
});
