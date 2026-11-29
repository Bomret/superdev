'use strict';

// Fixture repositories commit regardless of the maintainer's global git config (#780).
const { test, after } = require('node:test');
require('./fixture-git');

// Suite for plugin/scripts/scope.js's `fail-to-pass --tests-from` (the overlay run, INV-0138, ADR 0293) and the
// `fail-to-pass-check` verdicts it feeds: a Pass-to-pass finding closes only on an overlay line over its own range.
// Every scenario writes only inside the fixture's own temporary directory.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { f2pFixture, verif, scopePath } = require('./scope-setup');
const { traceField } = require('../plugin/lib/trace-log.js');

const { appendTrace } = require(scopePath);
const { git, probe, CMD, scenario, done } = f2pFixture();
after(() => done());

const baseFiles = { 'src.txt': 'a\n', 'docs/agents/verification.md': verif(CMD, CMD, '\n## Prepare command\n\n`none`\n') };
// Slice A: a test that passes with the change put back (it does not discriminate).
const weak = { base: baseFiles, tip: { 'src.txt': 'b\n', 'tests/t.sh': probe + 'true\n' } };

const write = (s, rel, text) => {
  fs.mkdirSync(path.dirname(path.join(s.tree, rel)), { recursive: true });
  fs.writeFileSync(path.join(s.tree, rel), text);
};
const commit = (s, files) => {
  for (const [rel, text] of Object.entries(files)) write(s, rel, text);
  git(s.tree, ['add', '-A']);
  git(s.tree, ['commit', '-q', '-m', 'c']);
  return git(s.tree, ['rev-parse', 'HEAD']);
};
const check = (s, range, slice = '01') => {
  const r = spawnSync(process.execPath, [scopePath, 'fail-to-pass-check', range, '--slice', slice, '--root', s.root], { cwd: s.tree, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
// `s.run` puts `--` right after the range, so an overlay call spawns the verb itself.
const call = (s, range, fix) => {
  const r = spawnSync(process.execPath, [scopePath, 'fail-to-pass', range, '--tests-from', fix, '--', CMD], { cwd: s.tree, encoding: 'utf8', timeout: 60000, env: { ...process.env, F2P_LOG: s.log, F2P_DIR: s.dir } });
  assert.notEqual(r.status, null, r.stderr);
  return r;
};

test('A later run from the slice base to a newer tip, with another slice\'s test, leaves the check over the slice\'s range at pass-to-pass.', () => {
  const s = scenario(weak);
  assert.match(s.run(s.range).stdout, /pass-to-pass/);
  const later = commit(s, { 'src.txt': 'c\n', 'tests/b.sh': probe + 'grep -q c src.txt\n', 'tests/t.sh': probe + 'grep -q c src.txt\n' });
  assert.match(s.run(`${s.baseSha}..${later}`).stdout, /fail-to-pass/);
  assert.match(check(s, s.range), /^pass-to-pass /);
});

test('An overlay run with a fix range that strengthens the test records fail-to-pass with tests-from, and the check prints closed.', () => {
  const s = scenario(weak);
  s.run(s.range);
  const fix = commit(s, { 'tests/t.sh': probe + 'grep -q b src.txt\n' });
  const fixRange = `${s.tipSha}..${fix}`;
  const r = call(s, s.range, fixRange);
  assert.equal(r.stdout.trim(), `outcome: fail-to-pass (control=0,put-back=1,tests-from=${fixRange})`, r.stderr);
  const lines = s.rawTrace().filter((l) => l.split(' ')[2] === 'fail-to-pass');
  assert.equal(lines.length, 2);
  assert.equal(lines[1].replace(/ \S+$/, ''), `01 main fail-to-pass ${s.range} fail-to-pass control=0,put-back=1,tests-from=${fixRange}`);
  assert.equal(check(s, s.range), `closed ${s.range} ${CMD}`);
  assert.equal(s.runLines().length, 1, 'the earlier plain run wrote the only path run line; the overlay wrote none');
});

test('A conflicting overlay records unknown with overlay=conflict and leaves no worktree.', () => {
  const s = scenario({
    base: { ...baseFiles, 'tests/t.sh': probe + 'exit 3\n' },
    tip: { 'src.txt': 'b\n', 'tests/t.sh': probe + 'exit 0\n' },
  });
  git(s.tree, ['switch', '-q', '--detach', s.baseSha]);
  const fix = commit(s, { 'tests/t.sh': probe + 'exit 4\n' });
  const fixRange = `${s.baseSha}..${fix}`;
  const r = call(s, s.range, fixRange);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), `outcome: unknown (overlay=conflict,tests-from=${fixRange})`);
  assert.deepEqual(fs.readdirSync(s.root).filter((e) => e.startsWith('fail-to-pass-')), []);
  assert.equal(git(s.tree, ['worktree', 'list', '--porcelain']).includes('fail-to-pass-'), false);
  assert.deepEqual(s.ran(), []);
});

test('A fix range that changes no test file, or is unresolved, a ... range, or a non-ancestor base is refused.', () => {
  const s = scenario(weak);
  const impl = commit(s, { 'src.txt': 'z\n' });
  const test = commit(s, { 'tests/t.sh': probe + 'grep -q b src.txt\n' });
  for (const [label, fix, message] of [
    ['no test change', `${s.tipSha}..${impl}`, /changes no test file/],
    ['unresolved', `${s.tipSha}..nonesuch`, /does not resolve/],
    ['three dots', `${s.tipSha}...${test}`, /\.\.\. range/],
    ['non-ancestor', `${test}..${impl}`, /not an ancestor/],
  ]) {
    const r = call(s, s.range, fix);
    assert.equal(r.status, 1, `${label}: ${r.stderr}`);
    assert.match(r.stderr, message, label);
    assert.equal(r.stdout, '', label);
  }
  assert.deepEqual(s.rawTrace(), []);
});

test('An overlay run is never settled from the trace, reuses no control, and writes no path run line.', () => {
  const s = scenario({ base: baseFiles, tip: { 'src.txt': 'b\n', 'tests/t.sh': probe + 'grep -q b src.txt\n' } });
  const T = 'tests/t.sh';
  const lines = [
    ['edit', 'test', T], ['run', 'path', 'fail', s.tipSha, 'clean', T, '40', CMD, '.'],
    ['edit', 'impl', 'src.txt'], ['run', 'path', 'pass', s.tipSha, 'clean', T, '40', CMD, '.'],
  ];
  for (const [kind, ...fields] of lines) appendTrace(s.root, { slice: '01', kind, fields });
  const fix = commit(s, { 'tests/t.sh': probe + 'grep -q b src.txt # fix\n' });
  const before = s.runLines().length;
  const r = call(s, s.range, `${s.tipSha}..${fix}`);
  assert.match(r.stdout, /^outcome: fail-to-pass \(control=0,put-back=1,tests-from=/, r.stderr);
  assert.equal(s.ran().length, 2, 'both the control and the put-back ran');
  assert.equal(s.runLines().length, before, 'no path run line');
  assert.doesNotMatch(r.stderr, /reused/);
});

test('An overlay run over a behind line\'s range lands on that line\'s slice, and the check prints behind closed.', () => {
  const s = scenario(weak);
  const command = traceField(CMD);
  appendTrace(s.root, { slice: '05', kind: 'fail-to-pass', fields: [s.range, 'pass-to-pass', 'control=0,put-back=0', command] });
  const later = commit(s, { 'src.txt': 'c\n' });
  const fix = commit(s, { 'tests/t.sh': probe + 'grep -q b src.txt\n' });
  const range = `${s.baseSha}..${later}`;
  assert.match(check(s, range, '05'), /^behind pass-to-pass /);
  const fixRange = `${later}..${fix}`;
  const r = call(s, s.range, fixRange);
  assert.match(r.stdout, /^outcome: fail-to-pass/, r.stderr);
  const traced = s.rawTrace().at(-1);
  assert.equal(traced.split(' ')[0], '05', 'the line names the slice of the behind line');
  const [verdict, closed, closing, files, ...cmd] = check(s, range, '05').split(' ');
  assert.deepEqual([verdict, closed, closing, cmd.join(' ')], ['behind', 'closed', s.range, CMD]);
  assert.notEqual(files, '-', 'the files after the line are listed');
});

test('An overlay line decides no verdict: alone it leaves the range missing, and an overlay unknown leaves a pass-to-pass line open.', () => {
  const s = scenario(weak);
  const command = traceField(CMD);
  const tail = `,tests-from=${s.baseSha}..${s.tipSha}`;
  appendTrace(s.root, { slice: '01', kind: 'fail-to-pass', fields: [s.range, 'fail-to-pass', `control=0,put-back=1${tail}`, command] });
  assert.equal(check(s, s.range), 'missing');
  appendTrace(s.root, { slice: '01', kind: 'fail-to-pass', fields: [s.range, 'pass-to-pass', 'control=0,put-back=0', command] });
  appendTrace(s.root, { slice: '01', kind: 'fail-to-pass', fields: [s.range, 'unknown', `overlay=conflict${tail}`, command] });
  assert.match(check(s, s.range), /^pass-to-pass /);
});
