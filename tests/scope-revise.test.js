'use strict';

// Suite for plugin/scripts/scope.js's `revise` verbs that start, record, and end a plan revision: `begin`, `replace`, `plan`, `published`, `writing`,
// `wrote`, `writes`, and `abort` (plugin/lib/revision.js, ADR 0356, INV-0281), and for the verbs a standing revision refuses. Consent comes
// from tests/scope-consent-setup.js. A fake `claude` first on PATH lists the sessions `sessions()` names, so a lock's holder is judged
// by that list alone. `tests/scope-revise-apply.test.js` holds `revise check` and `revise apply`.

const { dir, SESSION, next, git, runRoot, transcriptPath, file, quoteArgs, ok } = require('./scope-consent-setup');
const { copyFixture, templateOnce } = require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { call, scopePath } = require('./scope-setup');

const OTHER = '99999999-2222-4333-8444-555555555555';
const APPROVAL = 'merge it once CI is green';
const bin = path.join(dir, 'bin');
fs.mkdirSync(bin);
fs.writeFileSync(path.join(bin, 'claude'), '#!/bin/sh\ncat "$(dirname "$0")/list.json"\n', { mode: 0o755 });
process.env.PATH = bin + path.delimiter + process.env.PATH;
const sessions = (...ids) => fs.writeFileSync(path.join(bin, 'list.json'), JSON.stringify(ids.map((sessionId) => ({ sessionId }))));
sessions(SESSION, OTHER);

const template = templateOnce((d) => {
  git(d, 'init', '-q');
  git(d, 'commit', '-q', '--allow-empty', '-m', 'init');
  git(d, 'branch', 'feat/alpha');
  fs.writeFileSync(path.join(d, '.gitignore'), '.superdev/\n');
}, 'scope-revise-template-');
const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function repo(stage = 'implementing') {
  const top = copyFixture(template(), 'scope-revise-');
  made.push(top);
  const root = runRoot(top, 'alpha', stage);
  fs.writeFileSync(path.join(root, 'dod.md'), '- [ ] a criterion\n');
  return { top, root, ledger: path.join(root, 'ledger.md'), lock: path.join(root, 'run.lock') };
}
const on = (s, argv, stdin = '') => call([...argv, '--root', s.root], stdin, s.top);
const begin = (s, session = SESSION) => on(s, ['revise', 'begin', '--session', session]);
const step = (s, ...argv) => ok(on(s, ['step', ...argv]));
const read = (s) => fs.readFileSync(s.ledger, 'utf8');
const startedAt = (s) => /^\*\*Revision:\*\* (\S+)$/m.exec(read(s))[1];
// Every file of the run root but the digest, which the first check of a run seals.
const snapshot = (s) => Object.fromEntries(fs.readdirSync(s.root).filter((n) => n !== 'digest.json').sort().map((n) => [n, fs.readFileSync(path.join(s.root, n), 'utf8')]));
const refused = (r, ...reasons) => {
  assert.strictEqual(r.ok, false, `not refused: ${r.out}`);
  for (const reason of reasons) assert.match(r.err, reason);
};
const refusedUnchanged = (s, act, ...reasons) => {
  const before = snapshot(s);
  refused(act(), ...reasons);
  assert.deepStrictEqual(snapshot(s), before);
};
const PLAN = JSON.stringify({ envelope: { slices: [], reopened: [] }, dod: '- [ ] a criterion', writes: [{ item: 'edit 01', text: 'new' }, { item: 'create new-1', text: 'x' }] });

test('A revision begins at each stage before the pull request is submitted, a recorded draft pull request included.', () => {
  for (const stage of ['planned', 'implementing', 'merged', 'reviewed', 'documented-unreviewed', 'documented']) {
    const s = repo(stage);
    ok(on(s, ['pr', 'set', '#9']));
    assert.strictEqual(ok(begin(s)), 'begun', stage);
    assert.match(startedAt(s), /^\d{4}-\d\d-\d\dT[\d:.]+Z$/);
    assert.match(read(s), new RegExp(`\\*\\*Stage:\\*\\* ${stage}\n`));
    assert.match(fs.readFileSync(s.lock, 'utf8'), new RegExp(`^revise ${SESSION}\n[^]*session=${SESSION}\n`));
  }
});

test('A revision is refused at every later stage and on an unreadable ledger, and changes nothing.', () => {
  for (const stage of ['submitted', 'shipped', 'closed', 'strange']) {
    const s = repo(stage);
    refusedUnchanged(s, () => begin(s), new RegExp(stage), /new feature that waits on this one/);
  }
  const s = repo();
  fs.rmSync(s.ledger);
  refusedUnchanged(s, () => begin(s), /no ledger/, /new feature that waits on this one/);
  refused(on(repo(), ['revise', 'begin']), /--session/);
});

test('A conducted run and a run another session works on are refused, also at planned; a stopped run and the caller\'s own run are not.', () => {
  const held = (stage, text, act = () => {}) => {
    const s = repo(stage);
    step(s, 'set', 'implement');
    act(s);
    fs.writeFileSync(s.lock, text);
    return s;
  };
  for (const stage of ['planned', 'implementing']) {
    for (const lock of [`implement ab12\nsession=${OTHER}\n`, 'implement ab12\n', `conducted ${OTHER}\n`, `conducted ${SESSION}\n`]) {
      const s = held(stage, lock);
      refusedUnchanged(s, () => begin(s), lock.startsWith('conducted') ? /conductor/ : /another session/);
    }
  }
  assert.strictEqual(ok(begin(held('implementing', 'implement ab12\n', (s) => step(s, 'block')))), 'begun', 'a block a minute ago');
  assert.strictEqual(ok(begin(held('implementing', `implement ab12\nsession=${SESSION}\n`))), 'begun', 'the own lock');
  assert.strictEqual(ok(begin(held('merged', 'implement ab12\n', (s) => step(s, 'clear')))), 'begun', 'no step stands');
  sessions(SESSION);
  assert.strictEqual(ok(begin(held('implementing', `implement ab12\nsession=${OTHER}\n`))), 'begun', 'a holder that is gone');
  sessions(SESSION, OTHER);
});

test('Of two sessions that begin at once, one begins and the other is refused.', async () => {
  const s = repo('merged');
  const runs = [SESSION, OTHER].map((id) => new Promise((resolve) => {
    cp.execFile(process.execPath, [scopePath, 'revise', 'begin', '--root', s.root, '--session', id], { cwd: s.top }, (e, stdout, stderr) => resolve({ code: e ? e.code : 0, stdout, stderr }));
  }));
  const [won, lost] = (await Promise.all(runs)).sort((a, b) => a.code - b.code);
  assert.strictEqual(won.stdout, 'begun\n', won.stderr);
  assert.strictEqual(lost.code, 1);
  assert.match(lost.stderr, /another session/);
});

test('A begin ends a typed, a quoted, and a waiting consent, names each, and none opens a merge after it or after the revision.', () => {
  const entry = (s, extra) => {
    const f = transcriptPath(s.top);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.appendFileSync(f, JSON.stringify({ type: 'user', uuid: `entry-${next()}`, timestamp: new Date().toISOString(), origin: { kind: 'human' }, message: { role: 'user' }, ...extra }) + '\n');
    return f;
  };
  const verdict = (s) => ok(on(s, ['consent', '--session', SESSION]));
  const give = {
    typed: (s) => {
      step(s, 'set', 'submit');
      step(s, 'clear');
      fs.writeFileSync(s.ledger, read(s).replace('documented', 'submitted'));
      const transcript = entry(s, { message: { role: 'user', content: '/superdev:ship' } });
      ok(call(['consent', 'record'], JSON.stringify({ session_id: SESSION, cwd: s.top, hook_event_name: 'UserPromptSubmit', prompt: '/superdev:ship', transcript_path: transcript }), s.top));
      fs.writeFileSync(s.ledger, read(s).replace('submitted', 'documented'));
    },
    quoted: (s) => {
      entry(s, { message: { role: 'user', content: APPROVAL } });
      ok(call(quoteArgs(s.root, APPROVAL), '', s.top));
    },
    waiting: (s) => ok(on(s, ['consent', 'pending', '--session', SESSION, '--question-file', file('Ship #7 now?'), '--yes', 'Yes'])),
  };
  for (const [kind, act] of Object.entries(give)) {
    const s = repo('documented');
    act(s);
    if (kind !== 'waiting') assert.strictEqual(verdict(s), kind);
    assert.match(ok(begin(s)), new RegExp(`^begun\nended ${kind} consent`), kind);
    assert.strictEqual(verdict(s), 'none', kind);
    if (kind === 'waiting') {
      const answers = { 'Ship #7 now?': 'Yes' };
      const transcript = entry(s, { message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'answered' }] }, toolUseResult: { answers } });
      ok(call(['consent', 'record'], JSON.stringify({ session_id: SESSION, cwd: s.top, hook_event_name: 'PostToolUse', tool_name: 'AskUserQuestion', tool_use_id: 't1', tool_response: { answers }, transcript_path: transcript }), s.top));
      assert.strictEqual(verdict(s), 'none', 'a late answer to the old question');
    }
    ok(on(s, ['revise', 'abort']));
    assert.strictEqual(verdict(s), 'none', `${kind}, after the revision`);
  }
});

test('A batch consent recorded before a revision covers the run no more, and a batch recorded after it does.', () => {
  const s = repo('documented');
  const afk = (...argv) => ok(call(['afk', ...argv], '', s.top));
  const batch = () => {
    const run = /^run (\S+)$/m.exec(afk('init', '--mode', 'auto', '--deadline', '100', '--version', '0.1.0', '--anchor', '#7:feat/alpha', '--anchor', '#8:feat/beta'))[1];
    afk('anchor', '#7', '--state', 'running', '--session', SESSION, '--run', run);
    return run;
  };
  const run = batch();
  assert.strictEqual(afk('consent', 'alpha', '--session', SESSION), 'consent');
  assert.match(ok(begin(s, OTHER)), /^begun\nended the unattended batch consent/);
  assert.strictEqual(afk('consent', 'alpha', '--session', SESSION), 'none');
  assert.strictEqual(ok(on(s, ['consent', '--session', SESSION])), 'none');
  ok(on(s, ['revise', 'abort']));
  assert.strictEqual(afk('consent', 'feat/alpha', '--session', SESSION), 'none', 'after the revision');
  afk('end', '--run', run);
  batch();
  assert.strictEqual(afk('consent', 'alpha', '--session', SESSION), 'consent', 'a later batch');
});

test('While a revision stands, each later step, every stage move, init, open, and the merge are refused with the remedy.', () => {
  const s = repo('planned');
  ok(begin(s));
  const remedy = /\/superdev:plan.*Revise/;
  for (const name of ['implement', 'review', 'document', 'submit', 'ship']) refusedUnchanged(s, () => on(s, ['step', 'set', name]), remedy);
  refusedUnchanged(s, () => on(s, ['stage', 'set', 'implementing']), remedy);
  const slices = JSON.stringify({ anchor: '#7', slices: [] });
  refusedUnchanged(s, () => call(['init', 'feat/alpha', 'planned'], slices, s.top), remedy);
  refusedUnchanged(s, () => call(['open', 'feat/alpha', '--base', 'main'], '', s.top), remedy);
  fs.writeFileSync(s.ledger, read(s).replace('planned', 'submitted'));
  refusedUnchanged(s, () => on(s, ['merge', '--session', SESSION, '--sha', 'a'.repeat(40), '--title-file', file('t')]), remedy);
  sessions(OTHER);
  refused(on(s, ['step', 'set', 'review']), remedy);
  sessions(SESSION, OTHER);
  step(s, 'set', 'plan');
});

test('A second begin prints resumed with the start and leaves the ledger and the trace as they were.', () => {
  const s = repo();
  ok(begin(s));
  ok(on(s, ['revise', 'plan'], PLAN));
  const before = snapshot(s);
  assert.strictEqual(ok(begin(s)), `resumed ${startedAt(s)}`);
  assert.deepStrictEqual(snapshot(s), before);
  refused(begin(s, OTHER), /another session/);
  sessions(OTHER);
  assert.strictEqual(ok(begin(s, OTHER)), `resumed ${startedAt(s)}`, 'the first session is gone');
  sessions(SESSION, OTHER);
});

// Publishes the run's state into `body` and confirms it, as a revision does before its first store write.
const confirm = (s, body = '') => ok(on(s, ['revise', 'published'], ok(on(s, ['publish'], body))));

test('No store write starts before the anchor shows the revision as its newest one, a second start included, unless the store carries no run state.', () => {
  const s = repo();
  const before = ok(on(s, ['publish']));
  ok(begin(s));
  refused(on(s, ['revise', 'published'], before), /no plan is stored/);
  ok(on(s, ['revise', 'plan'], PLAN));
  const blocked = () => refusedUnchanged(s, () => on(s, ['revise', 'writing', 'edit 01']), /no store write starts/, /revise published/);
  blocked();
  const shown = ok(on(s, ['publish']));
  for (const body of ['', before, shown.replace(/begun [0-9a-f]{8}/, 'begun 0a1b2c3d'), shown.replace(/(begun [0-9a-f]{8})/, '$1, taken 0a1b2c3d'), shown.replaceAll('feat/alpha', 'feat/other')]) {
    refusedUnchanged(s, () => on(s, ['revise', 'published'], body), /unfinished/);
  }
  // A second start, with a write already landed.
  ok(on(s, ['revise', 'wrote', 'create new-1', '--ref', '#12']));
  ok(begin(s));
  blocked();
  confirm(s);
  ok(on(s, ['revise', 'writing', 'edit 01']));
  ok(on(s, ['revise', 'plan'], PLAN));
  ok(on(s, ['revise', 'writing', 'edit 01']));
  // Every later start needs its own read-back, also where the anchor showed the revision before.
  ok(begin(s));
  blocked();
  confirm(s);
  // A plan that opens other criteria again needs its own publish.
  ok(on(s, ['revise', 'plan'], PLAN.replace('"reopened":[]', '"reopened":["a criterion"]')));
  blocked();
  confirm(s);
  ok(on(s, ['revise', 'writing', 'edit 01']));

  const bare = repo();
  ok(begin(bare));
  refused(on(bare, ['revise', 'plan', '--other'], PLAN), /--other/);
  ok(on(bare, ['revise', 'plan', '--snapshot-less'], PLAN));
  ok(on(bare, ['revise', 'writing', 'edit 01']));
  ok(begin(bare));
  ok(on(bare, ['revise', 'writing', 'edit 01']));
});

test('A call with --snapshot-less says that the publish gate is off, and a plan stored again without the flag puts the gate back.', () => {
  const s = repo();
  ok(begin(s));
  assert.match(ok(on(s, ['revise', 'plan', '--snapshot-less'], PLAN)), /^publish gate off: /);
  assert.strictEqual(ok(on(s, ['revise', 'plan'], PLAN)), '');
  refusedUnchanged(s, () => on(s, ['revise', 'writing', 'edit 01']), /no store write starts/);
  confirm(s);
  ok(on(s, ['revise', 'writing', 'edit 01']));

  const lost = repo();
  ok(begin(lost));
  fs.rmSync(path.join(lost.root, 'revision.json'));
  assert.match(ok(on(lost, ['revise', 'replace', '--snapshot-less', '--session', SESSION])), /^replaced\npublish gate off: /);
});

test('The record names every write with its state and reference, a started one apart from a landed one.', () => {
  const s = repo();
  refused(on(s, ['revise', 'plan'], PLAN), /no plan revision/);
  ok(begin(s));
  refused(on(s, ['revise', 'writing', 'edit 01']), /edit 01/);
  for (const bad of ['', '{', '{}', '{"envelope":{"reopened":[]},"dod":"","writes":[]}', '{"envelope":{"reopened":[]},"dod":"x","writes":[{"item":"a"},{"item":"a"}]}', '{"envelope":{"reopened":[]},"dod":"x","writes":[{"item":"a\\nb"}]}',
    '{"envelope":{},"dod":"x","writes":[]}', '{"envelope":{"reopened":[1]},"dod":"x","writes":[]}']) {
    refusedUnchanged(s, () => on(s, ['revise', 'plan'], bad), /revise plan/);
  }
  ok(on(s, ['revise', 'plan'], PLAN));
  assert.strictEqual(ok(on(s, ['revise', 'writes'])), 'open\tedit 01\t-\nopen\tcreate new-1\t-');
  confirm(s);
  ok(on(s, ['revise', 'writing', 'edit 01']));
  ok(on(s, ['revise', 'wrote', 'edit 01']));
  ok(on(s, ['revise', 'writing', 'create new-1']));
  assert.strictEqual(ok(on(s, ['revise', 'writes'])), 'landed\tedit 01\t-\nstarted\tcreate new-1\t-');
  ok(on(s, ['revise', 'wrote', 'create new-1', '--ref', '#12']));
  assert.strictEqual(ok(on(s, ['revise', 'writes'])), 'landed\tedit 01\t-\nlanded\tcreate new-1\t#12');
  refused(on(s, ['revise', 'writing', 'create new-1']), /landed/);
  ok(on(s, ['revise', 'plan'], PLAN.replace('"new"', '"newer"')));
  assert.match(ok(on(s, ['revise', 'writes'])), /landed\tcreate new-1\t#12/, 'a new text keeps the states');
  refused(on(s, ['revise', 'plan'], PLAN.replace('edit 01', 'edit 02')), /edit 01/);
});

const replace = (s, body = '', session = SESSION) => on(s, ['revise', 'replace', '--session', session], body);
test('A replacement is refused with no revision, with the record at hand, for another session, and at a submitted stage, and changes the ledger only once confirmed.', () => {
  const s = repo();
  refusedUnchanged(s, () => replace(s), /no plan revision stands/);
  ok(begin(s));
  const body = ok(on(s, ['publish']));
  refusedUnchanged(s, () => replace(s, body), /holds the record/);
  fs.rmSync(path.join(s.root, 'revision.json'));
  refusedUnchanged(s, () => replace(s, body, OTHER), /another session/);
  refusedUnchanged(s, () => on(s, ['revise', 'replace'], body), /--session/);
  const [ledger, lock] = [read(s), fs.readFileSync(s.lock, 'utf8')];
  const shown = ok(replace(s, body));
  assert.deepStrictEqual([read(s), fs.readFileSync(s.lock, 'utf8')], [ledger, lock]);
  ok(on(s, ['revise', 'published'], shown));
  assert.match(ok(on(s, ['get', 'revisions'])), /^begun [0-9a-f]{8}, taken [0-9a-f]{8}$/);
  refusedUnchanged(s, () => replace(s, shown), /holds the record/);

  const bare = repo();
  ok(begin(bare));
  fs.rmSync(path.join(bare.root, 'revision.json'));
  assert.match(ok(on(bare, ['revise', 'replace', '--snapshot-less', '--session', SESSION])), /^replaced$/m);
  assert.strictEqual(ok(begin(bare)), `resumed ${startedAt(bare)} replaced`);
  fs.writeFileSync(bare.ledger, read(bare).replace('**Stage:** implementing', '**Stage:** submitted'));
  refusedUnchanged(bare, () => replace(bare), /takes no plan revision/);
});

test('An abort ends a revision that wrote nothing, lets the next step start, and is refused after a write and without the record.', () => {
  const s = repo();
  ok(begin(s));
  ok(on(s, ['revise', 'plan'], PLAN));
  assert.strictEqual(ok(on(s, ['revise', 'abort'])), 'aborted');
  assert.doesNotMatch(read(s), /^\*\*Revision:/m);
  assert.match(ok(on(s, ['get', 'revisions'])), /^begun ([0-9a-f]{8}), aborted \1$/);
  assert.match(ok(on(s, ['lock'])), /^proceed/);
  step(s, 'set', 'implement');
  refused(on(s, ['revise', 'abort']), /no plan revision/);

  for (const mark of ['writing', 'wrote']) {
    const w = repo();
    ok(begin(w));
    ok(on(w, ['revise', 'plan'], PLAN));
    confirm(w);
    ok(on(w, ['revise', mark, 'edit 01']));
    refusedUnchanged(w, () => on(w, ['revise', 'abort']), /edit 01/);
  }
});

test('The revision line survives a publish and an adopt on another machine, where the record is missing.', () => {
  const s = repo();
  ok(begin(s));
  assert.strictEqual(ok(on(s, ['get', 'revision'])), startedAt(s));
  assert.match(ok(on(s, ['state'])), new RegExp(`^revision: ${startedAt(s)}$`, 'm'));
  assert.match(ok(call(['status'], '', s.top)), /revision.*not finished/);
  const body = ok(on(s, ['publish']));
  const other = repo();
  fs.rmSync(other.ledger);
  ok(on(other, ['adopt'], body));
  assert.strictEqual(startedAt(other), startedAt(s));
  for (const act of [() => begin(other), () => on(other, ['revise', 'plan'], PLAN), () => on(other, ['revise', 'writes']), () => on(other, ['revise', 'abort'])]) {
    refusedUnchanged(other, act, new RegExp(`no record of the plan revision begun ${startedAt(s)}; only the machine that holds it`));
  }
  const third = repo();
  fs.rmSync(third.ledger);
  refused(on(third, ['adopt'], body.replace(startedAt(s), 'soon')), /Revision/);
});
