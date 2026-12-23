'use strict';

// Suite for plugin/scripts/scope.js's `consent pending` and `consent record` verbs and the recorded kinds `consent --root` reads (ADR 0334,
// ADR 0341, INV-0254, INV-0266). Each case builds run roots in a temporary git repository, hands `consent record` a hook input as Claude Code gives it, and reads
// the verdict back through `consent --root`, the interface a merge reads. The transcript is a file the case writes in Claude Code's own form.

require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { call } = require('./scope-setup');

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-consent-record-')));
// `consent record` accepts only a transcript under <config dir>/projects/<project slug>/<session id>.jsonl; every spawned scope.js inherits this config dir.
process.env.CLAUDE_CONFIG_DIR = path.join(dir, 'claude-config');
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const SESSION = '11111111-2222-4333-8444-555555555555';
const MAIN = 'aaaaaaaa-2222-4333-8444-555555555555';
const QUESTION = 'Ship #12 now? Nobody has reviewed it.';
const YES = 'Yes, merge it';
let n = 0;

// A repository holding one run root per `[slug, stage]` pair; each has a ledger, and the submit step the chain ends before ship.
function repo(runs) {
  const top = path.join(dir, 'repo' + n++);
  fs.mkdirSync(top);
  cp.execFileSync('git', ['init', '-q'], { cwd: top });
  const roots = {};
  for (const [slug, stage] of runs) {
    const root = path.join(top, '.superdev', 'scopes', slug);
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(path.join(root, 'ledger.md'), `# Ledger — ${slug}\n\n**Stage:** ${stage}\n**Branch:** feat/${slug}\n**Anchor:** #${slug.length} — Title of ${slug}\n`);
    for (const argv of [['step', 'set', 'submit'], ['step', 'clear']]) assert.ok(call([...argv, '--root', root], '', top).ok);
    roots[slug] = root;
  }
  return { top, roots };
}

const entry = (message, extra = {}) => JSON.stringify({ type: 'user', message: { role: 'user', ...message }, ...extra });
const typedEntry = (name, args) => entry({ content: `<command-message>${name.slice(1)}</command-message>\n<command-name>${name}</command-name>\n<command-args>${args}</command-args>` });
const answerEntry = (id, answers, timestamp = new Date().toISOString()) => entry({ content: [{ type: 'tool_result', tool_use_id: id,
  content: `Your questions have been answered: ${Object.entries(answers).map(([q, a]) => `"${q}"="${a}"`).join(', ')}. You can now continue.` }] }, { toolUseResult: { answers }, timestamp });
const slugOf = (p) => p.replace(/[^a-zA-Z0-9]/g, '-');
const transcriptPath = (top, session) => path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', slugOf(top), `${session}.jsonl`);
// Writes the session's transcript where Claude Code keeps it and returns its path.
const transcript = (top, session, ...lines) => {
  const file = transcriptPath(top, session);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.join('\n') + '\n');
  return file;
};

const verdict = (root, extra = []) => {
  const r = call(['consent', '--root', root, ...extra]);
  assert.ok(r.ok, r.err);
  return r.out;
};
// Registers the ship question for `session`, by default SESSION, the session the typed prompts below come from.
const pending = (root, question = QUESTION, yes = YES, session = SESSION) => {
  const file = path.join(dir, `q${n++}.txt`);
  fs.writeFileSync(file, question + '\n');
  const r = call(['consent', 'pending', '--root', root, '--question-file', file, '--yes', yes, '--session', session]);
  assert.ok(r.ok, r.err);
};
const record = (top, input) => {
  const r = call(['consent', 'record'], JSON.stringify({ session_id: MAIN, cwd: top, ...input }), top);
  assert.ok(r.ok, 'consent record never refuses');
  assert.strictEqual(r.out, '', 'consent record prints nothing');
};
const answered = (top, answers, extra = {}) => record(top, { hook_event_name: 'PostToolUse', tool_name: 'AskUserQuestion', tool_use_id: 'tu1',
  tool_response: { answers }, transcript_path: transcript(top, extra.session_id || MAIN, answerEntry('tu1', answers)), ...extra });
const prompted = (top, prompt, lines = [typedEntry('/superdev:ship', '')], extra = {}) => record(top, { hook_event_name: 'UserPromptSubmit', prompt,
  transcript_path: transcript(top, extra.session_id || MAIN, ...lines), ...extra });

test('A yes to the pending ship question, shown in the transcript, records yes.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  pending(roots.alpha);
  assert.strictEqual(verdict(roots.alpha), 'none', 'registering a pending question grants nothing');
  answered(top, { [QUESTION]: YES });
  assert.strictEqual(verdict(roots.alpha), 'yes');
});

test('An answer that is not the exact yes to the pending question records nothing.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  pending(roots.alpha);
  answered(top, { [QUESTION]: 'Something else I typed' });
  answered(top, { 'Another question of the call?': YES });
  answered(top, { [QUESTION]: YES.toLowerCase() });
  assert.strictEqual(verdict(roots.alpha), 'none', 'a free-text answer, another question, and a near label record nothing');
  const plain = repo([['beta', 'submitted']]);
  answered(plain.top, { [QUESTION]: YES });
  assert.strictEqual(verdict(plain.roots.beta), 'none', 'an answer with no pending question records nothing');
});

test('An answer the transcript does not show records nothing.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  pending(roots.alpha);
  const answers = { [QUESTION]: YES };
  const base = { hook_event_name: 'PostToolUse', tool_name: 'AskUserQuestion', tool_use_id: 'tu1', tool_response: { answers } };
  record(top, { ...base, transcript_path: transcript(top, MAIN, answerEntry('other-id', answers)) });
  record(top, { ...base, transcript_path: transcript(top, MAIN, answerEntry('tu1', { [QUESTION]: 'No' })) });
  const absent = 'bbbbbbbb-2222-4333-8444-555555555555';
  record(top, { ...base, session_id: absent, transcript_path: transcriptPath(top, absent) });
  assert.strictEqual(verdict(roots.alpha), 'none');
});

test('An answer that precedes the active pending record records nothing: a replayed old answer under a re-registered question.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  pending(roots.alpha);
  const answers = { [QUESTION]: YES };
  const base = { hook_event_name: 'PostToolUse', tool_name: 'AskUserQuestion', tool_use_id: 'tu1', tool_response: { answers } };
  record(top, { ...base, transcript_path: transcript(top, MAIN, answerEntry('tu1', answers, '2000-01-01T00:00:00.000Z')) });
  assert.strictEqual(verdict(roots.alpha), 'none');
});

test('A pending question is answered once: the yes is consumed by its record.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  pending(roots.alpha);
  answered(top, { [QUESTION]: YES });
  answered(top, { [QUESTION]: YES });
  const records = fs.readFileSync(path.join(roots.alpha, 'trace.jsonl'), 'utf8').split('\n').filter((l) => l.includes('"op":"record"'));
  assert.strictEqual(records.length, 1);
});

test('A typed /superdev:ship with a scope argument records typed for that one run.', () => {
  const { top, roots } = repo([['alpha', 'submitted'], ['beta', 'submitted']]);
  prompted(top, '/superdev:ship beta', [typedEntry('/superdev:ship', 'beta')]);
  assert.strictEqual(verdict(roots.beta), 'typed');
  assert.strictEqual(verdict(roots.alpha), 'none');
  prompted(top, '/superdev:ship feat/alpha', [typedEntry('/superdev:ship', 'feat/alpha')]);
  assert.strictEqual(verdict(roots.alpha), 'typed', 'a branch name binds too');
});

test('A typed /superdev:ship with an empty argument records typed for the one run at submitted.', () => {
  const { top, roots } = repo([['alpha', 'submitted'], ['beta', 'implementing']]);
  prompted(top, '/superdev:ship');
  assert.strictEqual(verdict(roots.alpha), 'typed');
});

test('A typed ship that binds to no single run, sits in other text, or carries a flag records nothing.', () => {
  const { top, roots } = repo([['alpha', 'submitted'], ['beta', 'submitted'], ['gamma', 'implementing']]);
  prompted(top, '/superdev:ship');
  prompted(top, 'please run /superdev:ship alpha', [entry({ content: 'please run /superdev:ship alpha' })]);
  prompted(top, '/superdev:ship alpha --unattended', [typedEntry('/superdev:ship', 'alpha --unattended')]);
  prompted(top, '/superdev:ship alpha --conducted', [typedEntry('/superdev:ship', 'alpha --conducted')]);
  prompted(top, '/superdev:ship gamma', [typedEntry('/superdev:ship', 'gamma')]);
  prompted(top, '/superdev:ship alpha beta', [typedEntry('/superdev:ship', 'alpha beta')]);
  prompted(top, '/superdev:shipping alpha', [typedEntry('/superdev:shipping', 'alpha')]);
  prompted(top, '/superdev:ship alpha', [typedEntry('/superdev:ship', 'beta')]);
  for (const slug of ['alpha', 'beta', 'gamma']) assert.strictEqual(verdict(roots[slug]), 'none', slug);
});

test('Under a conducted lock the exact yes label records yes while a ship question is pending.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  fs.writeFileSync(path.join(roots.alpha, 'run.lock'), `conducted ${SESSION}\n`);
  const conducted = (prompt, extra = {}) => prompted(top, prompt, [entry({ content: prompt })], { session_id: SESSION, ...extra });
  conducted(YES);
  assert.strictEqual(verdict(roots.alpha), 'none', 'a yes with no pending question records nothing');
  pending(roots.alpha);
  for (const text of ['conducted: continue', 'conducted: resync', YES + ' please', 'yes']) conducted(text);
  conducted(YES, { session_id: '99999999-2222-4333-8444-555555555555' });
  assert.strictEqual(verdict(roots.alpha), 'none', 'continue, resync, other text, and another session record nothing');
  conducted(YES);
  assert.strictEqual(verdict(roots.alpha), 'yes');
});

test('A conducted yes label with surrounding whitespace records yes, and a prompt holding more or less than the label records nothing.', () => {
  for (const padded of [YES + '\n', '  ' + YES, ' ' + YES + ' \n']) {
    const { top, roots } = repo([['alpha', 'submitted']]);
    fs.writeFileSync(path.join(roots.alpha, 'run.lock'), `conducted ${SESSION}\n`);
    pending(roots.alpha);
    prompted(top, padded, [entry({ content: padded })], { session_id: SESSION });
    assert.strictEqual(verdict(roots.alpha), 'yes', JSON.stringify(padded));
  }
  const { top, roots } = repo([['alpha', 'submitted']]);
  fs.writeFileSync(path.join(roots.alpha, 'run.lock'), `conducted ${SESSION}\n`);
  pending(roots.alpha);
  for (const text of [YES + '\nplease', 'ok ' + YES, YES.slice(0, -1) + '\n', YES.slice(0, 5)]) prompted(top, text, [entry({ content: text })], { session_id: SESSION });
  assert.strictEqual(verdict(roots.alpha), 'none');
});

test('A label registered with trailing whitespace matches its trimmed prompt, and the answer path accepts a padded label.', () => {
  const a = repo([['alpha', 'submitted']]);
  fs.writeFileSync(path.join(a.roots.alpha, 'run.lock'), `conducted ${SESSION}\n`);
  pending(a.roots.alpha, QUESTION, YES + ' \n');
  prompted(a.top, YES, [entry({ content: YES })], { session_id: SESSION });
  assert.strictEqual(verdict(a.roots.alpha), 'yes');
  const b = repo([['beta', 'submitted']]);
  pending(b.roots.beta);
  answered(b.top, { [QUESTION]: YES + '\n' });
  assert.strictEqual(verdict(b.roots.beta), 'yes');
  const c = repo([['gamma', 'submitted']]);
  pending(c.roots.gamma);
  answered(c.top, { [QUESTION]: YES + ' extra' });
  assert.strictEqual(verdict(c.roots.gamma), 'none');
});

// A typed user entry as Claude Code writes it, stamped `timestamp`.
const typedText = (text, timestamp = new Date().toISOString()) => entry({ content: text }, { timestamp });
const OTHER = '99999999-2222-4333-8444-555555555555';
// An attended run: the lock an implement run writes.
const attended = (slugs) => {
  const r = repo(slugs.map((s) => [s, 'submitted']));
  for (const s of slugs) fs.writeFileSync(path.join(r.roots[s], 'run.lock'), 'implement abcdef\n');
  return r;
};

test('The exact yes label typed outside a conducted run, in the session that registered the question, records yes.', () => {
  const { top, roots } = attended(['alpha']);
  pending(roots.alpha);
  prompted(top, YES, [typedText(YES)], { session_id: SESSION });
  assert.strictEqual(verdict(roots.alpha), 'yes');
});

test('An attended yes label typed with a trailing newline or surrounding spaces records yes; with no pending question, or as a different reply, nothing.', () => {
  for (const padded of [YES + '\n', '  ' + YES + '  ']) {
    const { top, roots } = attended(['alpha']);
    pending(roots.alpha);
    prompted(top, padded, [typedText(padded)], { session_id: SESSION });
    assert.strictEqual(verdict(roots.alpha), 'yes', JSON.stringify(padded));
  }
  const none = attended(['alpha']);
  prompted(none.top, YES, [typedText(YES)], { session_id: SESSION });
  assert.strictEqual(verdict(none.roots.alpha), 'none', 'no pending question');
  const other = attended(['alpha']);
  pending(other.roots.alpha);
  for (const text of ['yes', 'Yes, ship it now', 'go ahead']) prompted(other.top, text, [typedText(text)], { session_id: SESSION });
  assert.strictEqual(verdict(other.roots.alpha), 'none', 'a different reply');
});

test('An attended yes label the transcript shows typed before the question was registered records nothing.', () => {
  const { top, roots } = attended(['alpha']);
  pending(roots.alpha);
  prompted(top, YES, [typedText(YES, '2000-01-01T00:00:00.000Z')], { session_id: SESSION });
  assert.strictEqual(verdict(roots.alpha), 'none');
});

test('An attended typed yes followed by a notification entry in the transcript records yes.', () => {
  const { top, roots } = attended(['alpha']);
  pending(roots.alpha);
  prompted(top, YES, [typedText(YES), typedText('<task-notification>\n<status>completed</status>\n</task-notification>')], { session_id: SESSION });
  assert.strictEqual(verdict(roots.alpha), 'yes');
});

test('With two runs pending in one session, a typed yes answers only the newer run.', () => {
  const { top, roots } = attended(['alpha', 'beta']);
  pending(roots.alpha);
  // The trace stamps milliseconds and the in-process `call` can write both records within one, which leaves no newer run; wait for the clock to tick.
  for (const t = Date.now(); Date.now() === t;);
  pending(roots.beta);
  prompted(top, YES, [typedText(YES)], { session_id: SESSION });
  assert.strictEqual(verdict(roots.beta), 'yes');
  assert.strictEqual(verdict(roots.alpha), 'none');
});

test('A newer pending record on a conducted run never outranks an attended run for a typed yes.', () => {
  const { top, roots } = attended(['alpha', 'beta']);
  pending(roots.alpha);
  fs.writeFileSync(path.join(roots.beta, 'run.lock'), `conducted ${OTHER}\n`);
  pending(roots.beta);
  prompted(top, YES, [typedText(YES)], { session_id: SESSION });
  assert.strictEqual(verdict(roots.alpha), 'yes');
  assert.strictEqual(verdict(roots.beta), 'none');
});

// A pending record as an earlier release's `consent pending` wrote it, with no session, through the trace writer that verb used.
const legacyPending = (root) => {
  const { appendTrace } = require('../plugin/lib/trace-log.js');
  appendTrace(root, { kind: 'consent', op: 'pending', question: QUESTION, yes: YES });
};

test('A pending record with no session records nothing for a typed yes and yes for its card answer.', () => {
  const { top, roots } = attended(['alpha']);
  legacyPending(roots.alpha);
  prompted(top, YES, [typedText(YES)], { session_id: SESSION });
  assert.strictEqual(verdict(roots.alpha), 'none', 'a typed yes');
  answered(top, { [QUESTION]: YES });
  assert.strictEqual(verdict(roots.alpha), 'yes', 'its card answer');
});

test('A shipped run\'s pending question takes no card answer and no conducted yes.', () => {
  const { top, roots } = repo([['alpha', 'shipped'], ['beta', 'closed']]);
  pending(roots.alpha);
  answered(top, { [QUESTION]: YES });
  fs.writeFileSync(path.join(roots.beta, 'run.lock'), `conducted ${MAIN}\n`);
  pending(roots.beta);
  prompted(top, YES, [typedText(YES)]);
  assert.strictEqual(verdict(roots.alpha), 'none', 'card');
  assert.strictEqual(verdict(roots.beta), 'none', 'conducted');
});

test('A damaged or unwritable used-message memory records no yes, typed or card, and a typed ship still records.', () => {
  for (const damage of [(file) => fs.writeFileSync(file, '{'), (file) => fs.mkdirSync(file)]) {
    const { top, roots } = attended(['alpha']);
    const used = path.join(top, '.superdev', 'consent', 'used.json');
    fs.mkdirSync(path.dirname(used), { recursive: true });
    damage(used);
    pending(roots.alpha);
    prompted(top, YES, [typedText(YES)], { session_id: SESSION });
    answered(top, { [QUESTION]: YES });
    assert.strictEqual(verdict(roots.alpha), 'none');
    prompted(top, '/superdev:ship alpha', [typedEntry('/superdev:ship', 'alpha')]);
    assert.strictEqual(verdict(roots.alpha), 'typed');
  }
});

test('The exact yes label typed outside a conducted run from another session records nothing.', () => {
  const { top, roots } = attended(['alpha']);
  pending(roots.alpha);
  prompted(top, YES, [typedText(YES)], { session_id: OTHER });
  assert.strictEqual(verdict(roots.alpha), 'none');
});

test('A transcript Claude Code did not write for this session and project records nothing.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  pending(roots.alpha);
  const ship = [typedEntry('/superdev:ship', 'alpha')];
  const forged = path.join(dir, `forged${n++}.jsonl`);
  fs.writeFileSync(forged, ship.join('\n') + '\n');
  prompted(top, '/superdev:ship alpha', ship, { transcript_path: forged });
  const answers = { [QUESTION]: YES };
  const base = { hook_event_name: 'PostToolUse', tool_name: 'AskUserQuestion', tool_use_id: 'tu1', tool_response: { answers } };
  fs.writeFileSync(forged, answerEntry('tu1', answers) + '\n');
  record(top, { ...base, transcript_path: forged });
  prompted(top, '/superdev:ship alpha', ship, { transcript_path: transcript(top, SESSION, ...ship) });
  const other = path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', 'some-other-project', `${MAIN}.jsonl`);
  fs.mkdirSync(path.dirname(other), { recursive: true });
  fs.writeFileSync(other, ship.join('\n') + '\n');
  prompted(top, '/superdev:ship alpha', ship, { transcript_path: other });
  assert.strictEqual(verdict(roots.alpha), 'none', 'a transcript outside the projects directory, named for another session, or in another project records nothing');
  prompted(top, '/superdev:ship alpha', ship);
  assert.strictEqual(verdict(roots.alpha), 'typed', 'the session\'s own transcript records');
});

test('A typed ship a later user entry follows records nothing: an earlier prompt is not replayed.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  prompted(top, '/superdev:ship alpha', [typedEntry('/superdev:ship', 'alpha'), entry({ content: 'and then I typed this' })]);
  assert.strictEqual(verdict(roots.alpha), 'none');
});

// Claude Code writes a skill's slash command as the command entry and, at the same instant, a second user entry with `isMeta: true` holding the skill body.
const skillBodyEntry = (name) => entry({ content: [{ type: 'text', text: `Base directory for this skill: /plugin/skills/${name.split(':')[1]}\n\n# ${name}` }] }, { isMeta: true, turnCompanion: true });

test('A typed ship followed by the skill-body meta entry Claude Code writes records typed.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  prompted(top, '/superdev:ship alpha', [typedEntry('/superdev:ship', 'alpha'), skillBodyEntry('superdev:ship')]);
  assert.strictEqual(verdict(roots.alpha), 'typed');
});

test('A typed ship followed by its meta entry and then a real user entry records nothing.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  prompted(top, '/superdev:ship alpha', [typedEntry('/superdev:ship', 'alpha'), skillBodyEntry('superdev:ship'), entry({ content: 'and then I typed this' })]);
  assert.strictEqual(verdict(roots.alpha), 'none');
});

test('Two runs holding the same pending question and yes label record nothing.', () => {
  const { top, roots } = repo([['alpha', 'submitted'], ['beta', 'submitted']]);
  pending(roots.alpha);
  pending(roots.beta);
  answered(top, { [QUESTION]: YES });
  assert.strictEqual(verdict(roots.alpha), 'none');
  assert.strictEqual(verdict(roots.beta), 'none');
});

test('A yes answered while the ship step runs is no consent: the blocked step reads carried.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  const step = (...argv) => assert.ok(call(['step', ...argv, '--root', roots.alpha], '', top).ok);
  step('set', 'ship');
  pending(roots.alpha);
  answered(top, { [QUESTION]: YES });
  step('block');
  assert.strictEqual(verdict(roots.alpha), 'carried');
});

test('A blocked ship step reads typed or yes where a recorded consent stands, and carried where none does.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  const step = (...argv) => assert.ok(call(['step', ...argv, '--root', roots.alpha], '', top).ok);
  prompted(top, '/superdev:ship alpha', [typedEntry('/superdev:ship', 'alpha')]);
  step('set', 'ship');
  step('block');
  assert.strictEqual(verdict(roots.alpha), 'typed');
});

test('A hook input that is malformed, or of another event, records nothing and prints nothing.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  for (const raw of ['', 'not json', '[]', '{}', JSON.stringify({ cwd: top }), JSON.stringify({ hook_event_name: 'UserPromptSubmit', cwd: top, prompt: '/superdev:ship' }),
    JSON.stringify({ hook_event_name: 'PreToolUse', cwd: top, transcript_path: transcript(top, MAIN, typedEntry('/superdev:ship', '')), prompt: '/superdev:ship' })]) {
    const r = call(['consent', 'record'], raw, top);
    assert.ok(r.ok);
    assert.strictEqual(r.out, '');
  }
  assert.strictEqual(verdict(roots.alpha), 'none');
});

test('consent reads a typed or yes record across a step block and the same ship step set again, and none after a step clear.', () => {
  for (const kind of ['typed', 'yes']) {
    const { top, roots } = repo([['alpha', 'submitted']]);
    if (kind === 'typed') prompted(top, '/superdev:ship alpha', [typedEntry('/superdev:ship', 'alpha')]);
    else { pending(roots.alpha); answered(top, { [QUESTION]: YES }); }
    const step = (...argv) => assert.ok(call(['step', ...argv, '--root', roots.alpha], '', top).ok);
    assert.strictEqual(verdict(roots.alpha), kind, 'before the ship step starts');
    step('set', 'ship');
    assert.strictEqual(verdict(roots.alpha), kind, 'while the ship step runs');
    step('block');
    assert.strictEqual(verdict(roots.alpha), kind, 'after the ship step blocked');
    step('set', 'ship');
    assert.strictEqual(verdict(roots.alpha), kind, 'when the same ship step is set again');
    step('clear');
    assert.strictEqual(verdict(roots.alpha), 'none', 'after a ship step that ended with step clear');
  }
});

test('A consent recorded while a ship step runs is no consent for it, and a new submit step withdraws a record.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  const step = (...argv) => assert.ok(call(['step', ...argv, '--root', roots.alpha], '', top).ok);
  step('set', 'ship');
  prompted(top, '/superdev:ship alpha', [typedEntry('/superdev:ship', 'alpha')]);
  assert.strictEqual(verdict(roots.alpha), 'none');
  step('block');
  prompted(top, '/superdev:ship alpha', [typedEntry('/superdev:ship', 'alpha')]);
  assert.strictEqual(verdict(roots.alpha), 'typed');
  step('set', 'submit');
  assert.strictEqual(verdict(roots.alpha), 'none', 'a record from before the last submit step is withdrawn');
});

test('Carried consent still reads carried, and a typed record outranks it.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  const step = (...argv) => assert.ok(call(['step', ...argv, '--root', roots.alpha], '', top).ok);
  step('set', 'ship');
  step('block');
  assert.strictEqual(verdict(roots.alpha), 'carried');
  prompted(top, '/superdev:ship alpha', [typedEntry('/superdev:ship', 'alpha')]);
  assert.strictEqual(verdict(roots.alpha), 'typed');
});

test('--session reads afk consent from the afk record, and no --session reads none.', () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  const afk = path.join(top, '.superdev', 'afk');
  fs.mkdirSync(afk, { recursive: true });
  fs.writeFileSync(path.join(afk, 'record.json'), JSON.stringify({ run: '33333333-2222-4333-8444-555555555555', started: '2026-12-16T10:00:00.000Z', status: 'running', mode: 'auto', version: '0.140.0',
    anchors: [{ key: 'a', label: 'feat/alpha', state: 'running', session: MAIN }] }));
  const r = call(['consent', '--root', roots.alpha, '--session', MAIN], '', top);
  assert.strictEqual(r.out, 'afk');
  assert.strictEqual(verdict(roots.alpha), 'none', 'afk consent is not consulted without --session');
  assert.strictEqual(call(['consent', '--root', roots.alpha, '--session', SESSION], '', top).out, 'none', 'another session is no afk consent');
  assert.ok(!call(['consent', '--root', roots.alpha, '--session', 'nope'], '', top).ok, 'a value that is no session id refuses');
});

test('consent pending refuses a missing flag, a missing or empty question file, and an extra argument.', () => {
  const { roots } = repo([['alpha', 'submitted']]);
  const file = path.join(dir, 'empty.txt');
  fs.writeFileSync(file, '\n');
  for (const argv of [['--yes', YES], ['--question-file', file], ['--question-file', file, '--yes', YES], ['--question-file', path.join(dir, 'gone.txt'), '--yes', YES]]) {
    assert.ok(!call(['consent', 'pending', '--root', roots.alpha, ...argv]).ok, argv.join(' '));
  }
  assert.ok(!call(['consent', 'pending', '--root', roots.alpha, '--question-file', file, '--yes', YES, 'extra']).ok);
  const q = path.join(dir, 'q-label.txt');
  fs.writeFileSync(q, QUESTION + '\n');
  for (const label of ['conducted: continue', ' conducted: resync\n']) assert.ok(!call(['consent', 'pending', '--root', roots.alpha, '--question-file', q, '--yes', label, '--session', SESSION]).ok, label);
});

test('consent pending refuses a missing, empty, unexpanded, or malformed --session, names the session, and writes no trace record.', () => {
  const { roots } = repo([['alpha', 'submitted']]);
  const q = path.join(dir, 'q-session.txt');
  fs.writeFileSync(q, QUESTION + '\n');
  const before = fs.readFileSync(path.join(roots.alpha, 'trace.jsonl'), 'utf8');
  for (const extra of [[], ['--session', ''], ['--session', '${CLAUDE_SESSION_ID}'], ['--session', 'not-a-session']]) {
    const r = call(['consent', 'pending', '--root', roots.alpha, '--question-file', q, '--yes', YES, ...extra]);
    assert.ok(!r.ok, JSON.stringify(extra));
    assert.match(r.err, /session/, JSON.stringify(extra));
  }
  assert.strictEqual(fs.readFileSync(path.join(roots.alpha, 'trace.jsonl'), 'utf8'), before);
});

test('The consent record kind is a trace kind `trace --kind consent` filters.', () => {
  const { roots } = repo([['alpha', 'submitted']]);
  pending(roots.alpha);
  const r = call(['trace', '--kind', 'consent', '--root', roots.alpha]);
  assert.match(r.out, /"kind":"consent","op":"pending","question":"Ship #12 now\? Nobody has reviewed it\.","yes":"Yes, merge it"/);
});

// Preloaded into a spawned `consent record`: writes the file `FIRST_READ_MARK` names once the verb has read the transcript `FIRST_READ_OF` the first time.
const tap = path.join(dir, 'first-read.js');
fs.writeFileSync(tap, `const fs = require('fs');
const { openSync, closeSync } = fs;
let seen;
fs.openSync = (file, ...rest) => { const fd = openSync(file, ...rest); if (file === process.env.FIRST_READ_OF) seen = fd; return fd; };
fs.closeSync = (fd) => { closeSync(fd); if (fd === seen) fs.writeFileSync(process.env.FIRST_READ_MARK, ''); };
`);

// A typed yes label as the hook meets it: the verb starts on a transcript holding `before`, and the prompt's own entry is written after the verb's first read.
async function promptedLate(top, before) {
  const file = transcript(top, SESSION, ...before);
  const mark = path.join(dir, `mark${n++}`);
  const child = cp.spawn(process.execPath, ['--require', tap, require('./scope-setup').scopePath, 'consent', 'record', '--wait', '60'],
    { cwd: top, stdio: ['pipe', 'ignore', 'ignore'], env: { ...process.env, FIRST_READ_OF: file, FIRST_READ_MARK: mark } });
  const ended = new Promise((resolve) => child.on('exit', resolve));
  child.stdin.end(JSON.stringify({ session_id: SESSION, cwd: top, hook_event_name: 'UserPromptSubmit', prompt: YES, transcript_path: file }));
  while (!fs.existsSync(mark) && child.exitCode === null) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok(fs.existsSync(mark), 'the verb read the transcript');
  // A later millisecond than every entry before: the used-message memory matches an entry by its time too.
  for (const t = Date.now(); Date.now() === t;);
  const own = typedYes(`u${n++}`);
  fs.appendFileSync(file, own + '\n');
  assert.strictEqual(await ended, 0);
  return own;
}
const typedYes = (uuid) => entry({ content: YES }, { uuid, timestamp: new Date().toISOString() });

test('Two runs pending in one session, each answered in turn: the second yes records though the first is the newest entry when the hook starts.', async () => {
  const { top, roots } = attended(['alpha', 'beta']);
  pending(roots.alpha);
  for (const t = Date.now(); Date.now() === t;);
  pending(roots.beta);
  const first = await promptedLate(top, []);
  assert.strictEqual(verdict(roots.beta), 'yes');
  assert.strictEqual(verdict(roots.alpha), 'none');
  await promptedLate(top, [first]);
  assert.strictEqual(verdict(roots.alpha), 'yes');
});

test('A conducted run\'s second ship question takes its yes though the earlier yes is the newest entry when the hook starts.', async () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  fs.writeFileSync(path.join(roots.alpha, 'run.lock'), `conducted ${SESSION}\n`);
  pending(roots.alpha);
  const first = await promptedLate(top, []);
  assert.strictEqual(verdict(roots.alpha, ['--conducted']), 'yes');
  // The ship step that started on the first yes blocks, and ship asks again.
  for (const argv of [['step', 'set', 'ship'], ['step', 'block']]) assert.ok(call([...argv, '--root', roots.alpha], '', top).ok);
  pending(roots.alpha);
  assert.strictEqual(verdict(roots.alpha, ['--conducted']), 'none');
  await promptedLate(top, [first]);
  assert.strictEqual(verdict(roots.alpha, ['--conducted']), 'yes');
});

test('A used newest yes lets no older unused yes prove the answer.', () => {
  const { top, roots } = attended(['alpha']);
  pending(roots.alpha);
  const older = typedYes('older');
  for (const t = Date.now(); Date.now() === t;);
  const newer = typedYes('newer');
  const used = path.join(top, '.superdev', 'consent', 'used.json');
  fs.mkdirSync(path.dirname(used), { recursive: true });
  fs.writeFileSync(used, JSON.stringify({ used: [{ id: 'newer', at: JSON.parse(newer).timestamp }] }));
  prompted(top, YES, [older, newer], { session_id: SESSION });
  assert.strictEqual(verdict(roots.alpha), 'none');
});

// Claude Code runs a UserPromptSubmit hook before it writes the prompt to the transcript: `--wait` makes the check look again until the transcript shows it.
test('consent record --wait records a typed ship the transcript shows only after the verb started.', async () => {
  const { top, roots } = repo([['alpha', 'submitted']]);
  const input = (file) => JSON.stringify({ session_id: MAIN, cwd: top, hook_event_name: 'UserPromptSubmit', prompt: '/superdev:ship alpha', transcript_path: file });
  const late = transcriptPath(top, MAIN);
  fs.mkdirSync(path.dirname(late), { recursive: true });
  const child = cp.spawn(process.execPath, [require('./scope-setup').scopePath, 'consent', 'record', '--wait', '30'], { cwd: top, stdio: ['pipe', 'ignore', 'ignore'] });
  const ended = new Promise((resolve) => child.on('exit', resolve));
  child.stdin.end(input(late));
  fs.writeFileSync(late, typedEntry('/superdev:ship', 'alpha') + '\n');
  assert.strictEqual(await ended, 0);
  assert.strictEqual(verdict(roots.alpha), 'typed');
});
