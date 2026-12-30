'use strict';

// Suite for plugin/scripts/scope.js's `findings` verb and its module lib/review-log.js (ADR 0359, ADR 0361, INV-0201): the
// review log's findings, fix cycles, and closing batch, its seal and its lasting edit mark, and what `reviewed set` and
// `reviewed check` read from it. Every call is the real CLI in a child process, over a copy of one fixture repository.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync, execFileSync } = require('node:child_process');
const { copyFixture, templateOnce } = require('./fixture-git');
const { scopePath, sliceJson, settleDod } = require('./scope-setup');
const { spawnDecided } = require('./spawn-verdict');

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();

// feat/demo with two commits past main, and a live run root at `implementing`.
const template = templateOnce((dir) => {
  git(dir, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'a.txt'), '1\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'c1');
  git(dir, 'switch', '-q', '-c', 'feat/demo');
  for (const n of ['2', '3']) {
    fs.writeFileSync(path.join(dir, 'a.txt'), `${n}\n`);
    git(dir, 'commit', '-q', '-am', `c${n}`);
  }
  const root = path.join(dir, '.superdev', 'scopes', 'demo');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), '- [ ] The first thing holds — #1\n');
  const r = spawnSync(process.execPath, [scopePath, 'init', 'feat/demo', 'implementing'], { cwd: dir, input: sliceJson, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, 'fixture init: ' + r.stderr);
}, 'scope-findings-');

const made = [];
after(() => {
  for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
});

const fresh = () => {
  const repo = copyFixture(template(), 'scope-findings-case-');
  made.push(repo);
  const root = path.join(repo, '.superdev', 'scopes', 'demo');
  const log = path.join(root, 'findings.json');
  const sc = (argv, input = '') => spawnDecided(process.execPath, [scopePath, ...argv, '--root', root], { cwd: repo, input, encoding: 'utf8' }, 'scope.js ' + argv.join(' '));
  const ok = (argv, input) => {
    const r = sc(argv, input);
    assert.strictEqual(r.status, 0, argv.join(' ') + ': ' + r.stderr);
    return r.stdout.trim();
  };
  const refused = (argv, why, input) => {
    const before = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : null;
    const r = sc(argv, input);
    assert.strictEqual(r.status, 1, argv.join(' ') + ' refuses: ' + r.stdout);
    assert.match(r.stderr, why, argv.join(' '));
    assert.strictEqual(fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : null, before, argv.join(' ') + ' writes nothing');
  };
  const add = (text, grade = 'blocking', ...flags) => ok(['findings', 'add', grade, ...flags], text);
  const list = (...flags) => ok(['findings', 'list', ...flags]);
  const set = (...flags) => ok(['reviewed', 'set', '--branch', 'feat/demo', ...flags]);
  const check = () => ok(['reviewed', 'check', '--branch', 'feat/demo', '--base', 'main']);
  const rev = (ref) => git(repo, 'rev-parse', ref);
  const commit = (n) => {
    fs.writeFileSync(path.join(repo, 'a.txt'), `${n}\n`);
    git(repo, 'commit', '-q', '-am', `c${n}`);
  };
  return { repo, root, log, sc, ok, refused, add, list, set, check, rev, commit };
};

test('a finding is added, listed with every recorded field, and set to each state', () => {
  const f = fresh();
  const tip = f.rev('HEAD');
  assert.strictEqual(f.add('Loses a write\nwhen two run\n', 'blocking', '--source', '01'), 'F1');
  assert.strictEqual(f.add('unit is red', 'blocking', '--check', 'unit', '--sha', tip, '--file', 'tests/a.js', '--file', 'tests/b.js'), 'F2');
  assert.strictEqual(f.add('A stale name', 'harmless'), 'F3');
  assert.strictEqual(f.add('Loses a write again', 'blocking', '--returns', 'F1'), 'F4');
  assert.strictEqual(f.list(), [
    'F1 blocking open', '  source: 01', '  text: Loses a write', '    when two run',
    'F2 blocking open', `  check: unit ${tip}`, '  file: tests/a.js', '  file: tests/b.js', '  text: unit is red',
    'F3 harmless open', '  text: A stale name',
    'F4 blocking open', '  returns: F1', '  text: Loses a write again',
    'cycles blocking 0 batch 0', 'batch absent',
  ].join('\n'));
  f.ok(['findings', 'set', 'F1', 'fixed', '--commit', 'HEAD', '--file', 'tests/c.js']);
  assert.match(f.list(), new RegExp(`^F1 blocking fixed\n  source: 01\n  commit: ${tip}\n  file: tests/c.js\n`));
  for (const state of ['reported', 'taken-back', 'accepted', 'open']) {
    f.ok(['findings', 'set', 'F3', state]);
    assert.match(f.list(), new RegExp(`^F3 harmless ${state}$`, 'm'));
  }
  f.ok(['findings', 'set', 'F3', 'accepted']);
  assert.deepStrictEqual(f.list('--open').split('\n').filter((l) => /^F/.test(l)), ['F2 blocking open', 'F4 blocking open']);
});

test('the same source and text prints the existing id, and another source, commit, or returned finding is a new one', () => {
  const f = fresh();
  const [a, b] = [f.rev('HEAD'), f.rev('HEAD~1')];
  assert.strictEqual(f.add('Same', 'harmless', '--source', '01'), 'F1');
  assert.strictEqual(f.add('Same\n', 'harmless', '--source', '01'), 'F1');
  assert.strictEqual(f.add('Same', 'harmless', '--source', '02'), 'F2');
  assert.strictEqual(f.add('red', 'blocking', '--check', 'unit', '--sha', a), 'F3');
  assert.strictEqual(f.add('red', 'blocking', '--check', 'unit', '--sha', b), 'F4');
  assert.strictEqual(f.add('Same', 'blocking', '--source', '01', '--returns', 'F1'), 'F5');
  assert.strictEqual(f.add('Same', 'blocking', '--source', '01', '--returns', 'F1'), 'F5');
});

test('a failed check at one commit is one finding, however its text is worded', () => {
  const f = fresh();
  const [a, b] = [f.rev('HEAD'), f.rev('HEAD~1')];
  assert.strictEqual(f.add('unit is red', 'blocking', '--check', 'unit', '--sha', a), 'F1');
  assert.strictEqual(f.add('The check unit failed', 'blocking', '--check', 'unit', '--sha', a), 'F1');
  assert.strictEqual(f.add('unit is red', 'blocking', '--check', 'lint', '--sha', a), 'F2');
  assert.strictEqual(f.add('unit is red', 'blocking', '--check', 'unit', '--sha', b), 'F3');
});

test('a harmless finding a later review grades blocking becomes blocking, by its id or by the same text, and a closed one opens again', () => {
  const f = fresh();
  const head = (id) => f.list().match(new RegExp(`^${id} .*$`, 'm'))[0];
  f.add('Loses a write', 'harmless');
  f.ok(['findings', 'set', 'F1', 'open', '--grade', 'blocking']);
  assert.strictEqual(head('F1'), 'F1 blocking open', 'restated under its id');
  f.add('Drops a row', 'harmless');
  assert.strictEqual(f.add('Drops a row', 'blocking'), 'F2');
  assert.strictEqual(head('F2'), 'F2 blocking open', 'found again with the same text');
  assert.strictEqual(f.add('Drops a row', 'harmless'), 'F2');
  assert.strictEqual(head('F2'), 'F2 blocking open', 'a harmless add lowers no grade');
  for (const state of ['reported', 'taken-back']) {
    f.ok(['findings', 'set', 'F2', state, '--grade', 'harmless']);
    f.add('Drops a row', 'harmless');
    assert.strictEqual(head('F2'), `F2 harmless ${state}`, 'a harmless add opens no closed finding');
    f.add('Drops a row', 'blocking');
    assert.strictEqual(head('F2'), 'F2 blocking open', `a blocking add opens a ${state} one`);
  }
  f.ok(['findings', 'batch', 'done']);
  f.set();
  assert.strictEqual(f.check(), `unchanged ${f.rev('HEAD')} open`, 'the raised findings keep the review open after the batch');
  f.ok(['findings', 'set', 'F2', 'accepted']);
  f.add('Drops a row', 'blocking');
  assert.strictEqual(head('F2'), 'F2 blocking accepted', 'the operator\'s acceptance stands');
});

test('the closing batch keeps the base it was first opened with, through later commits and a second open', () => {
  const f = fresh();
  const base = f.rev('HEAD');
  f.refused(['findings', 'batch', 'open'], /open needs --base <commit>/);
  f.refused(['findings', 'batch', 'open', '--base', 'nope'], /does not resolve/);
  f.refused(['findings', 'batch', 'done', '--base', base], /only of findings batch open/);
  f.ok(['findings', 'batch', 'open', '--base', 'HEAD']);
  assert.ok(f.list().endsWith(`batch open\n  base: ${base}`), f.list());
  f.commit('4');
  f.ok(['findings', 'batch', 'open', '--base', 'HEAD']);
  assert.ok(f.list().endsWith(`batch open\n  base: ${base}`), 'opened again after an interruption: ' + f.list());
  f.ok(['findings', 'batch', 'done']);
  assert.match(f.list(), /^batch done$/m);
});

test('a finding\'s text is stored with the local-path placeholders', () => {
  const f = fresh();
  f.add(`See ${path.join(f.repo, 'a.txt')} line 3`);
  assert.match(f.list(), /text: See \[checkout\][\\/]a\.txt line 3/);
  assert.ok(!fs.readFileSync(f.log, 'utf8').includes(path.basename(f.repo)), 'no local path in the log');
});

test('every malformed findings call is refused with nothing written', () => {
  const f = fresh();
  const tip = f.rev('HEAD');
  f.add('One');
  const cases = [
    [['findings'], /add\|set\|cycle\|batch\|list\|reset/],
    [['findings', 'add', 'minor'], /blocking\|harmless/, 'x'],
    [['findings', 'add', 'blocking'], /needs the finding's text on stdin/, ' \n'],
    [['findings', 'add', 'blocking', 'extra'], /unrecognized argument "extra"/, 'x'],
    [['findings', 'add', 'blocking', '--source', 'a/b'], /slice id/, 'x'],
    [['findings', 'add', 'blocking', '--check', 'unit'], /--check and --sha/, 'x'],
    [['findings', 'add', 'blocking', '--sha', tip], /--check and --sha/, 'x'],
    [['findings', 'add', 'blocking', '--check', 'unit', '--sha', 'abc'], /full commit/, 'x'],
    [['findings', 'add', 'blocking', '--returns', 'F9'], /no finding "F9"/, 'x'],
    [['findings', 'set', 'F9', 'open'], /no finding "F9"/],
    [['findings', 'set', 'F1', 'done'], /open\|fixed\|reported\|taken-back\|accepted/],
    [['findings', 'set', 'F1', 'open', '--grade', 'minor'], /--grade takes blocking\|harmless/],
    [['findings', 'set', 'F1', 'fixed'], /fixed needs --commit/],
    [['findings', 'set', 'F1', 'fixed', '--commit', 'nope'], /does not resolve/],
    [['findings', 'cycle', 'minor'], /blocking\|batch/],
    [['findings', 'cycle', 'batch', '--restart'], /only of findings cycle blocking/],
    [['findings', 'cycle', 'blocking', '--restart', '--after-answer', 'F1'], /exclude each other/],
    [['findings', 'cycle', 'blocking', '--after-answer', 'F1'], /returned finding/],
    [['findings', 'batch', 'closed'], /open\|done\|none/],
    [['findings', 'list', 'all'], /unrecognized argument "all"/],
    [['findings', 'reset'], /not damaged/],
  ];
  for (const [argv, why, input] of cases) f.refused(argv, why, input);
});

test('three cycles of each kind are counted and the fourth is refused, and a restart gives three blocking cycles again', () => {
  const f = fresh();
  for (const kind of ['blocking', 'batch']) {
    for (const n of ['1', '2', '3']) assert.strictEqual(f.ok(['findings', 'cycle', kind]), n);
    f.refused(['findings', 'cycle', kind], /3 cycles/);
  }
  assert.strictEqual(f.ok(['findings', 'cycle', 'blocking', '--restart']), '0');
  for (const n of ['1', '2', '3']) assert.strictEqual(f.ok(['findings', 'cycle', 'blocking']), n);
  assert.match(f.list(), /^cycles blocking 3 batch 3$/m);
});

test('a cycle after an answer spends no normal one, passes the third, and is counted once per finding chain', () => {
  const f = fresh();
  f.add('a');
  f.add('b', 'blocking', '--returns', 'F1');
  f.add('c', 'blocking', '--returns', 'F2');
  f.add('other');
  f.add('other again', 'blocking', '--returns', 'F4');
  f.ok(['findings', 'cycle', 'blocking']);
  assert.strictEqual(f.ok(['findings', 'cycle', 'blocking', '--after-answer', 'F2']), '1');
  f.refused(['findings', 'cycle', 'blocking', '--after-answer', 'F3'], /chain of F1/);
  f.ok(['findings', 'cycle', 'blocking']);
  f.ok(['findings', 'cycle', 'blocking']);
  assert.strictEqual(f.ok(['findings', 'cycle', 'blocking', '--after-answer', 'F5']), '3');
  assert.match(f.list(), /^cycles blocking 3 batch 0 after-answer F1 F4$/m);
});

test('a tip recorded with a finding open is continued from: a delta after a commit, unchanged open before one', () => {
  const f = fresh();
  f.add('Loses a write');
  f.set();
  const tip = f.rev('HEAD');
  assert.strictEqual(f.check(), `unchanged ${tip} open`);
  f.commit('4');
  assert.strictEqual(f.check(), `delta ${tip} ${f.rev('main')}`);
});

test('reviewed set derives open from the blocking findings, the batch, and the harmless ones no batch has settled', () => {
  const f = fresh();
  const verdict = () => { f.set(); return f.check().split(' ').slice(2).join(' '); };
  assert.strictEqual(verdict(), '', 'no log');
  f.add('small', 'harmless');
  assert.strictEqual(verdict(), 'open', 'a harmless finding before the batch');
  f.ok(['findings', 'batch', 'open', '--base', 'HEAD']);
  f.ok(['findings', 'set', 'F1', 'reported']);
  assert.strictEqual(verdict(), 'open', 'an open batch alone');
  f.ok(['findings', 'set', 'F1', 'open']);
  f.ok(['findings', 'batch', 'none']);
  assert.strictEqual(verdict(), 'open', 'a harmless finding a later review added where no batch ran');
  f.ok(['findings', 'batch', 'done']);
  assert.strictEqual(verdict(), '', 'a harmless finding after the batch');
  f.add('bad');
  assert.strictEqual(verdict(), 'open', 'a blocking finding after the batch');
});

test('a missing log gives whole log-missing with findings open and a delta with none', () => {
  const f = fresh();
  f.add('bad');
  f.set('--tip', 'HEAD~1');
  fs.rmSync(f.log);
  assert.strictEqual(f.check(), 'whole log-missing');
  f.refused(['findings', 'add', 'blocking'], /findings\.json .*missing.*findings reset/, 'next');
  assert.strictEqual(f.check(), 'whole log-missing', 'a writing verb changes nothing about it');

  const g = fresh();
  g.add('bad');
  g.ok(['findings', 'set', 'F1', 'accepted']);
  g.set('--tip', 'HEAD~1');
  fs.rmSync(g.log);
  assert.strictEqual(g.check(), `delta ${g.rev('HEAD~1')} ${g.rev('main')}`);
});

for (const [how, damage] of [
  ['edited', (log) => fs.writeFileSync(log, fs.readFileSync(log, 'utf8').replace('"open"', '"accepted"'))],
  ['cut off', (log) => fs.truncateSync(log, 20)],
  ['made unreadable', (log) => { fs.rmSync(log); fs.mkdirSync(log); }],
]) {
  test(`a log ${how} outside the verb gives whole log-damaged through other writes until the reset, and a reset never turns it into a delta`, () => {
    const f = fresh();
    f.add('bad');
    f.set('--tip', 'HEAD~1');
    damage(f.log);
    assert.strictEqual(f.check(), 'whole log-damaged');
    const warned = f.sc(['degraded', 'add', 'a note']);
    assert.match(warned.stderr, /findings\.json in .* was changed outside scope\.js/);
    assert.strictEqual(f.sc(['degraded', 'add', 'another note']).stderr, '', 'one warning per edit');
    assert.strictEqual(f.check(), 'whole log-damaged');
    for (const argv of [['findings', 'list'], ['findings', 'add', 'blocking'], ['findings', 'set', 'F1', 'open'], ['findings', 'cycle', 'batch'], ['findings', 'batch', 'none']]) {
      const r = f.sc(argv, 'x');
      assert.strictEqual(r.status, 1, argv.join(' '));
      assert.match(r.stderr, /findings\.json .*findings reset/, argv.join(' '));
    }
    f.set();
    assert.strictEqual(f.check(), 'whole log-damaged', 'a tip recorded over a damaged log counts as open');
    f.ok(['findings', 'reset']);
    assert.strictEqual(fs.readdirSync(f.root).filter((e) => /^findings-damaged-.*\.json$/.test(e)).length, 1, 'the damaged log is kept');
    assert.strictEqual(f.list(), 'cycles blocking 0 batch 0\nbatch absent');
    assert.strictEqual(f.check(), 'whole log-missing', 'the new log does not hold what was open');
    assert.strictEqual(f.add('new'), 'F1');
    f.set();
    assert.strictEqual(f.check(), `unchanged ${f.rev('HEAD')} open`);
  });
}

test('a changed criterion is said on delta and on unchanged, and a tick is not', () => {
  const f = fresh();
  const dod = path.join(f.root, 'dod.md');
  f.set();
  fs.writeFileSync(dod, '- [x] The first thing holds — #1 — met: seen\n');
  assert.strictEqual(f.check(), `unchanged ${f.rev('HEAD')}`);
  fs.appendFileSync(dod, '- [ ] A second — #2\n');
  assert.strictEqual(f.check(), `unchanged ${f.rev('HEAD')} criteria-changed`);
  f.add('bad');
  f.set();
  fs.appendFileSync(dod, '- [ ] A third — #2\n');
  assert.strictEqual(f.check(), `unchanged ${f.rev('HEAD')} open criteria-changed`);
});

test('a new run under a reused name starts with an empty log, and the old one stands aside under the ledger\'s stem', () => {
  const f = fresh();
  f.add('old');
  fs.appendFileSync(f.log, ' ');
  const notes = { 'follow-ups.md': '- an old follow-up\n', 'sweep.md': 'an old sweep\n', 'doc-notes.md': '- an old note\n', 'reports/01/progress.md': 'Open Minors: old\n' };
  fs.mkdirSync(path.join(f.root, 'reports', '01'), { recursive: true });
  for (const [name, text] of Object.entries(notes)) fs.writeFileSync(path.join(f.root, name), text);
  settleDod(f.root);
  for (const s of ['shipped', 'closed']) f.ok(['stage', 'set', s]);
  const r = spawnDecided(process.execPath, [scopePath, 'init', 'feat/demo', 'implementing'], { cwd: f.repo, input: sliceJson, encoding: 'utf8' }, 'init');
  assert.strictEqual(r.status, 0, r.stderr);
  const stem = fs.readdirSync(f.root).find((e) => /^ledger-closed-/.test(e)).slice('ledger-'.length, -'.md'.length);
  assert.ok(fs.existsSync(path.join(f.root, `findings-${stem}.json`)), 'the old log moved aside');
  assert.strictEqual(f.add('new'), 'F1', 'no mark and no finding of the old run');
  const aside = { 'follow-ups.md': `follow-ups-${stem}.md`, 'sweep.md': `sweep-${stem}.md`, 'doc-notes.md': `doc-notes-${stem}.md`, 'reports/01/progress.md': `reports-${stem}/01/progress.md` };
  for (const [name, kept] of Object.entries(aside)) {
    assert.ok(!fs.existsSync(path.join(f.root, name)), `the new run starts without the old run's ${name}`);
    assert.strictEqual(fs.readFileSync(path.join(f.root, kept), 'utf8'), notes[name], `${name} stands aside`);
  }
});

test('an adopted ledger carries the open record and starts without a log', () => {
  const f = fresh();
  f.add('bad');
  f.set();
  const body = f.ok(['publish']);
  assert.ok(!body.includes('bad'), 'the publish carries no finding');
  fs.rmSync(path.join(f.root, 'ledger.md'));
  const lists = ['follow-ups', 'sweep'];
  for (const n of lists) fs.writeFileSync(path.join(f.root, `${n}.md`), `old ${n}\n`);
  f.ok(['adopt'], body);
  for (const n of lists) {
    const kept = fs.readdirSync(f.root).filter((e) => e.startsWith(n));
    assert.match(kept.join(' '), new RegExp(`^${n}-adopted-\\S+\\.md$`), `${n}.md moved aside`);
    assert.strictEqual(fs.readFileSync(path.join(f.root, kept[0]), 'utf8'), `old ${n}\n`);
  }
  assert.strictEqual(f.check(), 'whole log-missing');
  assert.strictEqual(f.list(), 'cycles blocking 0 batch 0\nbatch absent');
  f.add('fresh start');
  assert.strictEqual(f.check(), 'whole log-missing', 'a later log is not the one the record names');
});

test('two writers at once lose no finding', async () => {
  const f = fresh();
  const N = 8;
  const ends = await Promise.all(Array.from({ length: N }, (_, i) => new Promise((res) => {
    const c = spawn(process.execPath, [scopePath, 'findings', 'add', 'harmless', '--root', f.root], { cwd: f.repo, stdio: ['pipe', 'ignore', 'pipe'] });
    let err = '';
    c.stderr.on('data', (d) => (err += d));
    c.on('close', (status) => res({ status, err }));
    c.stdin.end(`finding ${i}`);
  })));
  for (const e of ends) assert.deepStrictEqual(e, { status: 0, err: '' });
  const out = f.list();
  for (let i = 0; i < N; i++) assert.match(out, new RegExp(`text: finding ${i}$`, 'm'));
  assert.strictEqual(new Set(out.match(/^F\d+/gm)).size, N);
});
