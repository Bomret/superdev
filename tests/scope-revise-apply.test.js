'use strict';

// Suite for plugin/scripts/scope.js's `revise check` and `revise apply` (plugin/lib/revise-apply.js, ADR 0356, INV-0280): the slice
// table, `dod.md`, the headers, and the stage a finished revision leaves, and each refusal. Every case begins its revision with
// `revise begin`. A fake `claude` first on PATH lists no session, so no lock names a holder.

const { copyFixture, templateOnce } = require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const cp = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { call } = require('./scope-setup');

const SESSION = '11111111-2222-4333-8444-555555555555';
const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-revise-apply-')));
fs.writeFileSync(path.join(dir, 'claude'), '#!/bin/sh\necho "[]"\n', { mode: 0o755 });
process.env.PATH = dir + path.delimiter + process.env.PATH;
const made = [dir];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const git = (cwd, ...args) => cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, stdio: 'pipe', encoding: 'utf8' }).trim();
const template = templateOnce((d) => {
  git(d, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(d, '.gitignore'), '.superdev/\n');
  git(d, 'add', '.');
  git(d, 'commit', '-q', '-m', 'init');
  git(d, 'checkout', '-q', '-b', 'feat/alpha');
}, 'scope-revise-apply-template-');

const ok = (r) => {
  assert.ok(r.ok, r.err);
  return r.out;
};
const slice = (id, extra = {}) => ({ id, issue: `#${Number(id) + 10}`, title: `Slice ${id}`, type: 'behavior', ...extra });
const DOD = '- [x] First — #11 — met: seen\n- [ ] Second — #12 — accepted: later\n- [ ] Third — #12, #13 — ceiling: a deploy\n- [ ] Fourth — scope\n';
const PLAIN = DOD.replace(/ — (met|accepted|ceiling): .*/g, '').replace('[x]', '[ ]');

// A run of slices 01, merged with a range, 02, and 03, which waits on 02.
function run(stage = 'implementing', slices = [slice('01'), slice('02'), slice('03', { 'depends-on': '02' })], dod = DOD) {
  const top = copyFixture(template(), 'scope-revise-apply-');
  made.push(top);
  const root = path.join(top, '.superdev', 'scopes', 'alpha');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), dod);
  const f = { top, root, on: (argv, stdin = '') => call([...argv, '--root', root], stdin, top) };
  ok(call(['init', 'feat/alpha', stage === 'planned' ? 'planned' : 'implementing'], JSON.stringify({ anchor: '#7 — Alpha', slices }), top));
  if (stage !== 'planned') {
    const base = git(top, 'rev-parse', 'HEAD');
    f.range = `${base}..${commit(f, 'one.txt', 'feat(alpha): one (#11)')}`;
    ok(f.on(['slice', '01', 'merged', '--range', f.range]));
  }
  return f;
}
function commit(f, file, message) {
  fs.mkdirSync(path.dirname(path.join(f.top, file)), { recursive: true });
  fs.writeFileSync(path.join(f.top, file), 'x');
  git(f.top, 'add', '.');
  git(f.top, 'commit', '-q', '-m', message);
  return git(f.top, 'rev-parse', 'HEAD');
}
const begin = (f) => ok(f.on(['revise', 'begin', '--session', SESSION]));
const SAME = () => [slice('01'), slice('02'), slice('03', { 'depends-on': '02' })];
function revise(f, sub, envelope = {}, dod = PLAIN) {
  const file = path.join(dir, `dod-${made.length}-${Math.random()}.md`);
  fs.writeFileSync(file, dod);
  return f.on(['revise', sub, '--dod-file', file], JSON.stringify({ anchor: '#7 — Alpha', slices: SAME(), edited: [], dropped: [], reopened: [], ...envelope }));
}
const apply = (f, envelope, dod) => ok(revise(f, 'apply', envelope, dod));
const rows = (f) => ok(f.on(['get', 'slices'])).split('\n').map((l) => l.split('\t'));
const get = (f, field) => ok(f.on(['get', field]));
const dodOf = (f) => fs.readFileSync(path.join(f.root, 'dod.md'), 'utf8');
const files = (d, base = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name), base) : [path.relative(base, path.join(d, e.name))]));
const snapshot = (f) => Object.fromEntries(files(f.root).filter((n) => n !== 'digest.json').sort().map((n) => [n, fs.readFileSync(path.join(f.root, n), 'utf8')]));
// `check` and `apply` both refuse for `reason` and change nothing.
function refused(f, reason, envelope, dod) {
  const before = snapshot(f);
  for (const sub of ['check', 'apply']) {
    const r = revise(f, sub, envelope, dod);
    assert.strictEqual(r.ok, false, `${sub} not refused: ${r.out}`);
    assert.match(r.err, reason, sub);
    assert.deepStrictEqual(snapshot(f), before, sub);
  }
}

test('An added, an edited, and a dropped slice and a changed dependency give the new table, and each remaining row keeps its status and range.', () => {
  const f = run();
  begin(f);
  const envelope = {
    slices: [slice('01'), slice('03', { title: 'New | title' }), slice('04', { type: 'docs', 'depends-on': '01, 03' })],
    edited: ['03'], dropped: ['02'], reopened: ['Fifth'],
  };
  const dod = PLAIN.replace(' — #12, #13', ' — #13').replace('Second — #12', 'Fifth — #14');
  const before = snapshot(f);
  const shown = ok(revise(f, 'check', envelope, dod));
  assert.deepStrictEqual(snapshot(f), before, 'check writes nothing');
  const out = apply(f, envelope, dod);
  assert.strictEqual(out, shown, 'check prints what apply does');
  assert.deepStrictEqual(out.split('\n').sort(), ['added 04', 'dropped 02', 'edited 03', 'reopened Fifth']);
  assert.deepStrictEqual(rows(f), [
    ['01', '#11', 'Slice 01', 'behavior', '—', 'merged', f.range],
    ['03', '#13', 'New | title', 'behavior', '—', 'todo', '—'],
    ['04', '#14', 'Slice 04', 'docs', '01, 03', 'todo', '—'],
  ]);
  assert.strictEqual(get(f, 'revised'), 'absent', 'slice 03 had not started');
  assert.match(get(f, 'revisions'), /^begun ([0-9a-f]{8}), finished \1 slices [0-9a-f]{12}$/);
  assert.strictEqual(get(f, 'revision'), 'absent');
  assert.match(ok(f.on(['lock'])), /^proceed/);
  assert.ok(!fs.existsSync(path.join(f.root, 'revision.json')));
});

const AGAIN = 'tier judged again at the next implement start';
const tierSet = (f, value) => ok(f.on(['tier', 'set', value, '--reason', 'judged by size']));
const ADDED = { slices: [...SAME(), slice('04')] };
const DROPPED = { slices: [slice('01'), slice('02')], dropped: ['03'] };
const DROPPED_DOD = PLAIN.replace(', #13', '');

test('An added, an edited, or a dropped slice turns a recorded tier into unjudged, and check and apply say that the tier is judged again.', () => {
  for (const value of ['lite', 'full']) {
    for (const [line, envelope, dod] of [['added 04', ADDED], ['edited 03', { edited: ['03'] }], ['dropped 03', DROPPED, DROPPED_DOD]]) {
      const f = run();
      tierSet(f, value);
      begin(f);
      const before = snapshot(f);
      assert.strictEqual(ok(revise(f, 'check', envelope, dod)), `${line}\n${AGAIN}`);
      assert.deepStrictEqual(snapshot(f), before, 'check writes nothing');
      assert.strictEqual(apply(f, envelope, dod), `${line}\n${AGAIN}`);
      assert.match(get(f, 'tier'), /^unknown — unjudged: \S/);
      assert.match(ok(f.on(['tier'])), /^tier: unknown\nsimplicity: dispatch\nreason: unjudged: \S/);
    }
  }
});

test('Changed criteria or dependencies alone and an abort keep the recorded tier, and a run with no record gets none, each with no line about the tier.', () => {
  const criteria = [{ reopened: ['Fifth'] }, `${PLAIN}- [ ] Fifth — #12\n`];
  for (const [change, dod] of [criteria, [{ slices: [slice('01'), slice('02'), slice('03')] }]]) {
    const f = run();
    tierSet(f, 'full');
    begin(f);
    for (const sub of ['check', 'apply']) assert.doesNotMatch(ok(revise(f, sub, change, dod)), /tier/);
    assert.strictEqual(get(f, 'tier'), 'full — judged by size');
  }
  const aborted = run();
  tierSet(aborted, 'full');
  begin(aborted);
  assert.doesNotMatch(ok(aborted.on(['revise', 'abort'])), /tier/);
  assert.strictEqual(get(aborted, 'tier'), 'full — judged by size');

  const none = run();
  begin(none);
  assert.strictEqual(ok(revise(none, 'check', ADDED)), 'added 04');
  assert.strictEqual(apply(none, ADDED), 'added 04');
  assert.strictEqual(get(none, 'tier'), 'absent');
  tierSet(none, 'lite');
  assert.strictEqual(get(none, 'built-at-lite'), '01', 'the first record names each slice past todo');

  // A damaged record stays through a changed slice, so the next record names each slice past todo.
  const damaged = run();
  ok(damaged.on(['slice', '02', 'in-progress']));
  const file = path.join(damaged.root, 'ledger.md');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/^\*\*Stage:\*\*.*$/m, '$&\n**Tier:** full'));
  begin(damaged);
  assert.strictEqual(apply(damaged, ADDED), 'added 04');
  assert.deepStrictEqual(fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.startsWith('**Tier:**')), ['**Tier:** full']);
  tierSet(damaged, 'full');
  assert.strictEqual(get(damaged, 'built-at-lite'), '01, 02');
});

test('After a revision that changed the slices of a full run tier set takes either value and names no slice built at full, and without one it refuses lite.', () => {
  for (const value of ['lite', 'full']) {
    const f = run();
    // The first record names slice 01, which nothing tells how it was built.
    tierSet(f, 'full');
    for (const id of ['02', '03']) ok(f.on(['slice', id, 'in-progress']));
    ok(f.on(['slice', '02', 'merged', '--range', f.range]));
    assert.strictEqual(f.on(['tier', 'set', 'lite', '--reason', 'small slices']).ok, false);
    begin(f);
    apply(f, ADDED);
    tierSet(f, value);
    assert.strictEqual(get(f, 'tier'), `${value} — judged by size`);
    assert.strictEqual(get(f, 'built-at-lite'), '01', value);
  }
});

test('A revision keeps the list of slices built at lite, an edited slice included, less the dropped ones.', () => {
  const started = (f, id) => ['in-progress', 'todo'].forEach((status) => ok(f.on(['slice', id, status])));
  for (const [envelope, dod, left] of [
    [ADDED, PLAIN, '01, 02, 03'], [{ edited: ['02'] }, PLAIN, '01, 02, 03'], [{ reopened: ['First'] }, PLAIN, '01, 02, 03'], [DROPPED, DROPPED_DOD, '01, 02'],
  ]) {
    const f = run();
    tierSet(f, 'lite');
    for (const id of ['02', '03']) started(f, id);
    begin(f);
    apply(f, envelope, dod);
    assert.strictEqual(get(f, 'built-at-lite'), left);
  }
  const f = run('planned');
  tierSet(f, 'lite');
  started(f, '03');
  begin(f);
  apply(f, DROPPED, DROPPED_DOD);
  assert.doesNotMatch(fs.readFileSync(path.join(f.root, 'ledger.md'), 'utf8'), /Built at lite/, 'no line stays once it names no slice');
});

test('Each envelope that breaks a rule is refused by check and apply, naming the slice, and changes no file.', () => {
  const f = run();
  refused(f, /no plan revision/);
  ok(f.on(['slice', '02', 'in-progress']));
  begin(f);
  const without = (id) => SAME().filter((s) => s.id !== id).map((s) => ({ ...s, 'depends-on': undefined }));
  const changed = (id, extra) => SAME().map((s) => (s.id === id ? { ...s, ...extra } : s));
  for (const [reason, envelope] of [
    [/01.*missing/, { slices: without('01') }],
    [/01.*merged/, { slices: without('01'), dropped: ['01'] }],
    [/01.*merged/, { edited: ['01'] }],
    [/01.*merged/, { slices: changed('01', { title: 'Other' }) }],
    [/03.*missing/, { slices: without('03') }],
    [/02.*started/, { slices: without('02'), dropped: ['02'] }],
    [/cycle.*02/, { slices: changed('02', { 'depends-on': '03' }) }],
    [/03.*09/, { slices: changed('03', { 'depends-on': '09' }) }],
    [/02.*03/, { slices: changed('02', { 'depends-on': '03' }).map((s) => (s.id === '03' ? slice('03') : s)) }],
    [/03.*title/, { slices: changed('03', { title: 'Other' }) }],
    [/03.*issue/, { slices: changed('03', { issue: '#99' }), edited: ['03'] }],
    [/no slice "09"/, { edited: ['09'] }],
    [/no slice "09"/, { dropped: ['09'] }],
    [/03.*dropped/, { dropped: ['03'] }],
    [/duplicate.*03/, { slices: [...SAME(), slice('03')] }],
    [/anchor/, { anchor: '' }],
    [/edited/, { edited: undefined }],
  ]) refused(f, reason, envelope);
  assert.strictEqual(f.on(['revise', 'check', '--dod-file', path.join(dir, 'none')], '{}').ok, false);
  assert.strictEqual(f.on(['revise', 'check'], '{}').ok, false);

  const g = run();
  begin(g);
  refused(g, /04.*02/, { slices: [slice('01'), slice('03'), slice('04', { 'depends-on': '02' })], dropped: ['02'] });
  refused(g, /Second.*dropped/, { slices: [slice('01'), slice('03')], dropped: ['02'] });
  refused(g, /Reworded.*reopened/, {}, PLAIN.replace('Second', 'Reworded'));
  refused(g, /Nowhere/, { reopened: ['Nowhere'] });
  refused(g, /First.*#13/, {}, PLAIN.replace('First — #11', 'First — #11, #13'));
  // Another machine can hold a verdict of the old owner.
  refused(g, /Fourth.*#13/, {}, PLAIN.replace('Fourth — scope', 'Fourth — #13'));
});

test('Any sign of a start keeps a slice from being dropped, whatever its row and the tier say, and puts an edited one on the revised line.', () => {
  const signs = {
    'a local slice branch': (f) => git(f.top, 'branch', 'slice/alpha/03'),
    'a remote slice branch as last fetched': (f) => git(f.top, 'update-ref', 'refs/remotes/origin/slice/alpha/03', 'HEAD'),
    'a slicetree': (f) => fs.mkdirSync(path.join(f.root, 'slicetrees', '03'), { recursive: true }),
    'a progress log': (f) => { fs.mkdirSync(path.join(f.root, 'reports', '03'), { recursive: true }); fs.writeFileSync(path.join(f.root, 'reports', '03', 'progress.md'), 'x\n'); },
    'a commit on the scope branch': (f) => commit(f, 'three.txt', 'feat(alpha): start three (#13)'),
    'a pushed tip on record': (f) => fs.writeFileSync(path.join(f.root, 'pushed-tips.json'), JSON.stringify({ 'slice/alpha/03': [git(f.top, 'rev-parse', 'HEAD')] })),
    'a blocked row': (f) => ok(f.on(['slice', '03', 'blocked'])),
  };
  for (const [name, sign] of Object.entries(signs)) {
    const f = run();
    sign(f);
    begin(f);
    refused(f, /03.*started/, { slices: [slice('01'), slice('02')], dropped: ['03'] }, PLAIN.replace(', #13', ''));
    apply(f, { edited: ['03'] });
    assert.strictEqual(get(f, 'revised'), '03', name);
    assert.strictEqual(rows(f)[2][5], 'todo', name);
  }
  const second = PLAIN.replace(', #13', '');
  const drop03 = { slices: [slice('01'), slice('02')], dropped: ['03'] };

  // An earlier revision put the row back to todo, and the uncommitted work shows nowhere else.
  const again = run();
  ok(again.on(['slice', '03', 'in-progress']));
  begin(again);
  apply(again, { edited: ['03'] });
  begin(again);
  refused(again, /03.*started/, drop03, second);
  refused(again, /03.*04/, { slices: [slice('01'), slice('02'), slice('03', { 'depends-on': '02, 04' }), slice('04')], edited: ['03'] });

  // An earlier revision moved the run to the full tier, where the slice's commits stay on the scope branch.
  const full = run();
  commit(full, 'three.txt', 'feat(alpha): start three (#13)');
  begin(full);
  apply(full, { slices: [...SAME(), slice('04'), slice('05')] });
  begin(full);
  refused(full, /03.*started/, { slices: [...drop03.slices, slice('04'), slice('05')], dropped: ['03'] }, second);
  apply(full, { slices: [...SAME(), slice('04'), slice('05')], edited: ['03'] });
  assert.strictEqual(get(full, 'revised'), '03', 'a commit at the full tier');

  // The commits a slice merge brought are the merged slice's, whatever they name.
  const merged = run('implementing', [...SAME(), slice('04'), slice('05')]);
  git(merged.top, 'checkout', '-q', '-b', 'slice/alpha/04');
  commit(merged, 'four.txt', 'feat(alpha): four, which prepares #13 (#14)');
  git(merged.top, 'checkout', '-q', 'feat/alpha');
  git(merged.top, 'merge', '-q', '--no-ff', '-m', 'feat(alpha): merge four (#14)\n\nMerged slice: slice/alpha/04', 'slice/alpha/04');
  begin(merged);
  apply(merged, { slices: [...drop03.slices, slice('04'), slice('05')], dropped: ['03'] }, second);

  const other = run();
  commit(other, 'x.txt', 'feat(alpha): of another issue (#130)');
  begin(other);
  apply(other, { edited: ['03'] });
  assert.strictEqual(get(other, 'revised'), 'absent', '#130 is not #13');
});

test('A slice git shows merged is neither edited nor dropped while its row reads todo.', () => {
  const f = run();
  const start = git(f.top, 'rev-parse', 'HEAD');
  commit(f, 'three.txt', `feat(alpha): three\n\nCompleted slice: slice/alpha/03 from ${start}`);
  begin(f);
  refused(f, /03.*merged/, { edited: ['03'] });
  refused(f, /03.*merged/, { slices: [slice('01'), slice('02')], dropped: ['03'] }, PLAIN.replace(', #13', ''));
});

test('An edited blocked, in-review, and in-progress slice reads todo with its branch, slicetree, and commits untouched, and no earlier log entry is current.', () => {
  for (const status of ['blocked', 'in-review', 'in-progress']) {
    const f = run();
    ok(f.on(['slice', '02', status]));
    const tree = path.join(f.root, 'slicetrees', '02');
    git(f.top, 'worktree', 'add', '-q', '-b', 'slice/alpha/02', tree);
    fs.writeFileSync(path.join(tree, 'wip.txt'), 'uncommitted');
    const tip = git(f.top, 'rev-parse', 'slice/alpha/02');
    const log = path.join(f.root, 'reports', '02', 'progress.md');
    fs.mkdirSync(path.dirname(log), { recursive: true });
    fs.writeFileSync(log, 'dispatch: superdev:slice-reviewer\n## Review\nclean\nmerge refused: x');
    begin(f);
    apply(f, { edited: ['02'] });
    assert.strictEqual(rows(f)[1][5], 'todo', status);
    assert.strictEqual(get(f, 'revised'), '02');
    assert.strictEqual(git(f.top, 'rev-parse', 'slice/alpha/02'), tip);
    assert.strictEqual(fs.readFileSync(path.join(tree, 'wip.txt'), 'utf8'), 'uncommitted');
    assert.match(fs.readFileSync(log, 'utf8'), /merge refused: x\ndispatch: plan revision \S+\n$/);
    ok(f.on(['slice', '02', 'in-progress']));
    assert.strictEqual(get(f, 'revised'), '02', 'until it merges');
    ok(f.on(['slice', '02', 'merged', '--range', f.range]));
    assert.strictEqual(get(f, 'revised'), 'absent');
    assert.ok(!fs.existsSync(path.join(f.root, 'reports', '01')), 'no log is created');
  }
});

test('The criteria follow the file: an untouched one keeps the run\'s verdict, else the anchor\'s, and a reworded, new, or re-owned one has none.', () => {
  const f = run();
  begin(f);
  const dod = '# Definition of Done\n\n- [ ] Fourth — scope — not met: from the anchor\n- [x] Second, sharper — #12 — met: stale\n- [ ] First   — #11\n- [x] Third — #12 — met: the anchor\'s\n- [x] New — #13 — met: stale\n';
  apply(f, { edited: ['02'], reopened: ['Second, sharper', 'New'] }, dod);
  assert.strictEqual(dodOf(f), '# Definition of Done\n\n- [ ] Fourth — scope — not met: from the anchor\n- [ ] Second, sharper — #12\n- [x] First — #11 — met: seen\n- [ ] Third — #12 — ceiling: a deploy\n- [ ] New — #13\n');

  const g = run();
  begin(g);
  apply(g, { reopened: ['First'] }, PLAIN.replace('First — #11', 'First — #13'));
  assert.match(dodOf(g), /^- \[ \] First — #13$/m, 'a new owner that is not merged opens it again');
});

test('A revision that replaced a lost one must reopen each criterion an earlier plan of it opened again and that stands open, and no other one.', () => {
  const plan = (f, ...reopened) => ok(f.on(['revise', 'plan'], JSON.stringify({ envelope: { reopened }, dod: 'x', writes: [] })));
  const replace = (f) => {
    fs.rmSync(path.join(f.root, 'revision.json'));
    refused(f, /holds no record/);
    ok(f.on(['revise', 'replace', '--snapshot-less', '--session', SESSION]));
  };
  for (const stored of [false, true]) {
    const f = run();
    // A finished revision asks nothing of a later one.
    begin(f);
    apply(f, { reopened: ['First'] });
    fs.writeFileSync(path.join(f.root, 'dod.md'), DOD);
    begin(f);
    plan(f, 'Third');
    replace(f);
    plan(f, 'Fourth');
    replace(f);
    // This machine's own plan asks nothing of its next one.
    if (stored) plan(f, 'Second');
    refused(f, /Third.*"reopened" lacks it/, { reopened: ['Fourth'] });
    refused(f, /Fourth.*"reopened" lacks it/, { reopened: ['Third'] });
    apply(f, { reopened: ['Third', 'Fourth'] });
    assert.strictEqual(dodOf(f), '- [x] First — #11 — met: seen\n- [ ] Second — #12 — accepted: later\n- [ ] Third — #12, #13\n- [ ] Fourth — scope\n');
  }
});

test('A run at documented goes back to implementing without its review, documentation, coverage, and suite records, and keeps every other line.', () => {
  const f = run();
  for (const id of ['02', '03']) ok(f.on(['slice', id, 'merged', '--range', f.range]));
  for (const argv of [['stage', 'set', 'merged'], ['reviewed', 'set', '--branch', 'feat/alpha'], ['covered', 'set', '--branch', 'feat/alpha'], ['stage', 'set', 'reviewed'], ['docs', 'set', 'done'], ['stage', 'set', 'documented'],
    ['suite', 'set', 'green', 'HEAD'], ['base', 'set', 'main'], ['pr', 'set', '#5'], ['minors', 'add', '02'], ['deferred', 'add', 'later'], ['step', 'set', 'plan'], ['degraded', 'add', 'a pass'], ['unresolved', 'add', 'a defect'], ['related', 'add', 'an older defect — #7']]) ok(f.on(argv));
  const ledger = path.join(f.root, 'ledger.md');
  const sha = git(f.top, 'rev-parse', 'HEAD');
  fs.writeFileSync(ledger, fs.readFileSync(ledger, 'utf8').replace(/^\*\*Branch:/m, `**Rerun:** a.test.js #9 @ ${sha}\n**Failed:** a.test.js @ ${sha}\n**Waived:** review ${sha}\n**Deploy:** prod pending\n$&`));
  const old = fs.readFileSync(ledger, 'utf8');
  fs.writeFileSync(path.join(f.root, 'docs-current'), 'README.md\n');
  begin(f);
  apply(f, { slices: [...SAME(), slice('04')] });
  const ended = ['Step', 'Docs', 'Suite', 'Rerun', 'Failed', 'Reviewed', 'Covered', 'Waived'];
  for (const name of [...ended, 'PR', 'Base', 'Minors', 'Deferred', 'Degraded', 'Unresolved', 'Related', 'Deploy']) assert.ok(old.includes(`\n**${name}:**`), `the fixture carries ${name}`);
  const expected = old.split('\n').filter((l) => !ended.some((name) => l.startsWith(`**${name}:**`))).join('\n')
    .replace('**Stage:** documented', '**Stage:** implementing').replace(/^\| 03 .*$/m, '$&\n| 04 | #14 | Slice 04 | behavior | — | todo | — |');
  assert.strictEqual(fs.readFileSync(ledger, 'utf8').replace(/^\*\*Revisions:.*\n/m, ''), expected);
  assert.ok(!fs.existsSync(path.join(f.root, 'docs-current')));
  ok(f.on(['stage', 'set', 'merged']));
  assert.strictEqual(f.on(['stage', 'set', 'implementing']).ok, false, 'no other verb moves a stage backward');
});

test('A planned run stays planned, also where no dod.md stands yet.', () => {
  for (const gone of [false, true]) {
    const f = run('planned', [slice('01'), slice('02')]);
    if (gone) fs.rmSync(path.join(f.root, 'dod.md'));
    begin(f);
    apply(f, { slices: [slice('01'), slice('02', { title: 'Other' })], edited: ['02'] }, gone ? '- [ ] Any — #11\n' : undefined);
    assert.strictEqual(get(f, 'stage'), 'planned');
    assert.strictEqual(rows(f)[1][2], 'Other');
    assert.strictEqual(fs.existsSync(path.join(f.root, 'dod.md')), !gone);
  }
});

test('A single merged slice takes a second slice and an epic and keeps its row, though the plan\'s own commits name its issue.', () => {
  const f = run('implementing', [slice('01')], '- [x] First — #11 — met: seen\n');
  begin(f);
  apply(f, { anchor: '#20 — The epic', slices: [slice('01'), slice('02', { 'depends-on': '01' })], reopened: ['More'] }, '- [x] First — #11 — met: seen\n- [ ] More — #12\n');
  assert.strictEqual(get(f, 'anchor'), '#20 — The epic');
  assert.deepStrictEqual(rows(f)[0], ['01', '#11', 'Slice 01', 'behavior', '—', 'merged', f.range]);
  assert.strictEqual(dodOf(f), '- [x] First — #11 — met: seen\n- [ ] More — #12\n');

  // The lone slice's issue is the anchor: a commit of design documents alone is the plan's, any other is the slice's.
  for (const [file, revised] of [['docs/adr/0001-x.md', 'absent'], ['code.js', '01']]) {
    const top = run('planned', [slice('01', { issue: '#7' })]);
    commit(top, file, 'docs(alpha): plan (#7)');
    begin(top);
    apply(top, { slices: [slice('01', { issue: '#7' })], edited: ['01'] });
    assert.strictEqual(get(top, 'revised'), revised, file);
  }
});

test('A write cut off before the ledger leaves the revision unfinished, and the next apply ends as one uncut call does.', () => {
  const envelope = { edited: ['02'], reopened: ['Second'], slices: [...SAME(), slice('04')] };
  const [whole, cut] = [0, 1].map(() => {
    const f = run();
    ok(f.on(['slice', '02', 'in-progress']));
    fs.mkdirSync(path.join(f.root, 'reports', '02'), { recursive: true });
    fs.writeFileSync(path.join(f.root, 'reports', '02', 'progress.md'), 'dispatch: a\n');
    begin(f);
    return f;
  });
  apply(whole, envelope);
  const old = ['ledger.md', 'revision.json'].map((n) => [path.join(cut.root, n), fs.readFileSync(path.join(cut.root, n), 'utf8')]);
  const started = get(cut, 'revision');
  apply(cut, envelope);
  // What a cut before the ledger write leaves: the new dod.md and log beside the old ledger and the revision's record.
  for (const [file, text] of old) fs.writeFileSync(file, text);
  assert.strictEqual(f2(cut, ['step', 'set', 'implement']), false, 'the revision still stands');
  apply(cut, envelope);
  // Each run's revision has an id of its own.
  const plain = (f) => fs.readFileSync(path.join(f.root, 'ledger.md'), 'utf8').replaceAll(f.range, 'R').replace(/(begun|finished) [0-9a-f]{8}/g, '$1 ID');
  assert.strictEqual(plain(cut), plain(whole));
  assert.strictEqual(dodOf(cut), dodOf(whole));
  assert.strictEqual(fs.readFileSync(path.join(cut.root, 'reports', '02', 'progress.md'), 'utf8'), `dispatch: a\ndispatch: plan revision ${started}\n`);
});
const f2 = (f, argv) => f.on(argv).ok;

test('The history of revisions and the revised line are published and adopted, and a damaged one is refused.', () => {
  const f = run();
  ok(f.on(['slice', '02', 'in-progress']));
  begin(f);
  apply(f, { edited: ['02'] });
  const body = ok(f.on(['publish']));
  const adopt = (text) => {
    const other = run();
    fs.rmSync(path.join(other.root, 'ledger.md'));
    return [other, other.on(['adopt'], text)];
  };
  const [other, r] = adopt(body);
  ok(r);
  assert.deepStrictEqual([get(other, 'revisions'), get(other, 'revised')], [get(f, 'revisions'), '02']);
  assert.match(get(other, 'revisions'), /^begun ([0-9a-f]{8}), finished \1/);
  assert.match(adopt(body.replace('**Revisions:** begun', '**Revisions:** many'))[1].err, /\*\*Revisions:\*\*/);
  assert.match(adopt(body.replace(/, finished .*/, ''))[1].err, /disagree/, 'a standing revision needs its line');
  assert.strictEqual(adopt(body.replace('**Revised:** 02', '**Revised:** ../x'))[1].ok, false);
});

test('On a shared anchor check and apply take the lines dod-own prints for this repository, an added slice under its draft id before it has an issue.', () => {
  const f = run();
  const own = (tag) => `- [x] First — #11 — met: seen\n- [ ] Second — #12\n- [ ] Third — #12, #13\n- [ ] New — ${tag}\n- [ ] Reachable: the API answers — scope (API)\n- [ ] Release risk: none — scope (API)\n`;
  fs.writeFileSync(path.join(f.root, 'dod.md'), own('').replace('- [ ] New — \n', ''));
  const web = '- [x] Web shows it — #90 — met: there\n';
  const trim = (tag, ...more) => {
    const map = path.join(dir, 'map.txt');
    fs.writeFileSync(map, `#11 API\n#12 API\n#13 API\n${tag} API\n#90 Web\n`);
    return call(['dod-own', '--component', 'API', '--slices-file', map, ...more], `## Definition of Done\n\n${web}${own(tag)}`, f.top);
  };
  begin(f);
  const envelope = (issue) => ({ slices: [...SAME(), slice('04', { issue })], reopened: ['New'] });
  refused(f, /Web shows it/, envelope('new'), `${web}${own('04')}`);
  ok(revise(f, 'check', envelope('new'), ok(trim('04', '--plan'))));
  assert.match(trim('04').err, /not a "<store-ref> <component>" pair: 04 API/, 'a run\'s own trim takes no draft id');
  apply(f, envelope('#14'), ok(trim('#14')));
  assert.strictEqual(dodOf(f), `## Definition of Done\n\n${own('#14')}`);
});

test('A lone slice that gains an epic keeps the verdicts of its untagged criteria, and a criterion a new slice shares opens again.', () => {
  const f = run('planned', [slice('01')], '- [x] First — met: seen\n- [ ] Second — not met: half\n');
  begin(f);
  const envelope = { anchor: '#20 — Alpha', slices: [slice('01'), slice('02')], reopened: ['New'] };
  refused(f, /Second.*#12/, envelope, '- [ ] First — #11\n- [ ] Second — #11, #12\n- [ ] New — #12\n');
  apply(f, envelope, '- [ ] First — #11\n- [ ] Second — #11\n- [ ] New — #12\n');
  assert.strictEqual(dodOf(f), '- [x] First — #11 — met: seen\n- [ ] Second — #11 — not met: half\n- [ ] New — #12\n');
  assert.match(get(f, 'anchor'), /^#20/);
});
