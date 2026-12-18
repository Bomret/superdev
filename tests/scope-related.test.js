'use strict';

// Suite for plugin/scripts/scope.js's `related` record (ADR 0325, INV-0249): `related add` and `related resolve` on the
// ledger's `**Related:**` line, its reads through `get related`, `state`, and `status`, the stage hold it puts on
// `stage set`, and its round trip through `publish` and `adopt`. The shared directory, `call`, and the init payload come
// from tests/scope-setup.js.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { tmp, call, sliceJson, writeDod, settleDod, scopeRoot } = require('./scope-setup');

// A fresh run at `implementing` under its own slug, returning the `--root` arguments.
const freshRun = (slug) => {
  writeDod(scopeRoot(slug));
  const r = call(['init', `feat/${slug}`, 'implementing'], sliceJson);
  assert.ok(r.ok, 'init should pass: ' + (r.err || ''));
  return ['--root', scopeRoot(slug)];
};
const ledgerText = (R) => fs.readFileSync(path.join(R[1], 'ledger.md'), 'utf8');

test('related add - writes one bullet under **Related:**, beside **Stage:**, and a second add appends.', () => {
  const R = freshRun('rel-add');
  assert.ok(call(['related', 'add', '-', ...R], 'a `$(x)` "quoted" defect — #859\n').ok, 'related add - writes');
  assert.ok(call(['related', 'add', '-', ...R], 'a second defect — #884\n').ok, 'related add - appends');
  const text = ledgerText(R);
  assert.match(text, /\*\*Stage:\*\* implementing\n\*\*Related:\*\*\n- a `\$\(x\)` "quoted" defect — #859\n- a second defect — #884\n/);
});

test('related add: text holding a newline is refused, and the ledger is unchanged.', () => {
  const R = freshRun('rel-newline');
  const before = ledgerText(R);
  const r = call(['related', 'add', 'line one\nline two', ...R]);
  assert.ok(!r.ok && /newline/.test(r.err), 'refused: ' + r.err);
  assert.strictEqual(ledgerText(R), before, 'no write');
});

test('related resolve removes every identical bullet, and the line once none remain; text no bullet matches is refused.', () => {
  const R = freshRun('rel-resolve');
  for (const t of ['defect A — #1', 'defect B — #2', 'defect A — #1']) assert.ok(call(['related', 'add', '-', ...R], t + '\n').ok);
  const before = ledgerText(R);
  const miss = call(['related', 'resolve', '-', ...R], 'defect A\n');
  assert.ok(!miss.ok && /no related bullet reads exactly "defect A"/.test(miss.err), 'a partial match is refused: ' + miss.err);
  assert.strictEqual(ledgerText(R), before, 'a refused resolve writes nothing');
  assert.ok(call(['related', 'resolve', '-', ...R], 'defect A — #1\n').ok, 'resolve by exact text');
  assert.match(ledgerText(R), /\*\*Related:\*\*\n- defect B — #2\n/, 'both identical bullets removed, the other stays');
  assert.ok(call(['related', 'resolve', 'defect B — #2', ...R]).ok, 'resolve takes positional text too');
  assert.ok(!ledgerText(R).includes('**Related:**'), 'the line goes once empty');
  const gone = call(['related', 'resolve', 'defect B — #2', ...R]);
  assert.ok(!gone.ok && /no related bullet/.test(gone.err), 'resolve with no line is refused');
});

test('get related, state, and status print the standing bullets; a ledger with no **Related:** line prints none.', () => {
  const R = freshRun('rel-read');
  assert.strictEqual(call(['get', 'related', ...R]).out, '', 'get related: none');
  assert.deepStrictEqual(JSON.parse(call(['state', '--json', ...R]).out).related, [], 'state --json: empty list');
  assert.match(call(['state', ...R]).out, /\nrelated:\n/, 'state text: an empty related list');
  assert.ok(!/related/.test(call(['status'], undefined, tmp).out.split('\n').filter((l) => l.includes('rel-read')).join('\n')), 'status: no related line');
  for (const t of ['defect, with a comma — #1', 'defect B — #2']) assert.ok(call(['related', 'add', '-', ...R], t + '\n').ok);
  assert.strictEqual(call(['get', 'related', ...R]).out, 'defect, with a comma — #1\ndefect B — #2', 'get related: one per line');
  assert.deepStrictEqual(JSON.parse(call(['state', '--json', ...R]).out).related, ['defect, with a comma — #1', 'defect B — #2']);
  assert.match(call(['state', ...R]).out, /\nrelated:\n {2}defect, with a comma — #1\n {2}defect B — #2\n/);
  const status = call(['status'], undefined, tmp).out;
  assert.match(status, /rel-read.*related.*defect, with a comma — #1, defect B — #2/, 'status shows the bullets: ' + status);
});

test('stage set refuses reviewed, documented-unreviewed, documented, and submitted while a bullet stands, naming /superdev:review; it passes once the line is empty.', () => {
  const R = freshRun('rel-hold');
  assert.ok(call(['stage', 'set', 'merged', ...R]).ok, 'merged is an earlier stage and passes');
  assert.ok(call(['related', 'add', '-', ...R], 'defect A — #1\n').ok);
  assert.ok(call(['stage', 'set', 'merged', ...R]).ok, 'a same-stage write passes');
  for (const stage of ['reviewed', 'documented-unreviewed', 'documented', 'submitted']) {
    const before = ledgerText(R);
    const r = call(['stage', 'set', stage, ...R]);
    assert.ok(!r.ok, `${stage} refused`);
    assert.match(r.err, /\/superdev:review/, `${stage}: names /superdev:review: ${r.err}`);
    assert.match(r.err, /defect A — #1/, `${stage}: names the standing bullet`);
    assert.strictEqual(ledgerText(R), before, `${stage}: no write`);
  }
  assert.ok(call(['related', 'resolve', '-', ...R], 'defect A — #1\n').ok);
  assert.ok(call(['stage', 'set', 'reviewed', ...R]).ok, 'reviewed passes once no bullet stands');
});

test('stage set shipped and closed pass while a bullet stands: a merged pull request cannot be held.', () => {
  const R = freshRun('rel-hold-post');
  for (const s of ['merged', 'reviewed', 'documented', 'submitted']) assert.ok(call(['stage', 'set', s, ...R]).ok, s);
  assert.ok(call(['related', 'add', '-', ...R], 'defect met after submission — #3\n').ok);
  assert.ok(call(['stage', 'set', 'submitted', ...R]).ok, 'a same-stage write at submitted passes');
  assert.ok(call(['stage', 'set', 'shipped', ...R]).ok, 'shipped passes');
  settleDod(R[1]);
  assert.ok(call(['stage', 'set', 'closed', ...R]).ok, 'closed passes');
});

test('publish and adopt carry the **Related:** bullets to another checkout; a payload with two **Related:** lines is refused.', () => {
  const R = freshRun('rel-adopt');
  for (const t of ['defect A — #1', 'defect B — no triage record — create denied']) assert.ok(call(['related', 'add', '-', ...R], t + '\n').ok);
  const published = 'Anchor text above.\n\n' + call(['publish', ...R]).out + '\n';
  const other = path.join(tmp, 'other-checkout', 'rel-adopt');
  writeDod(other);
  const a = call(['adopt', '--root', other], published);
  assert.ok(a.ok, 'adopt passes: ' + a.err);
  assert.strictEqual(call(['get', 'related', '--root', other]).out, 'defect A — #1\ndefect B — no triage record — create denied');
  const doubled = published.replace('**Related:**', '**Related:**\n- smuggled\n**Related:**');
  const twin = path.join(tmp, 'twin-checkout', 'rel-adopt');
  writeDod(twin);
  const d = call(['adopt', '--root', twin], doubled);
  assert.ok(!d.ok && /more than one \*\*Related:\*\* line/.test(d.err), 'a doubled line is refused: ' + d.err);
  assert.ok(!fs.existsSync(path.join(twin, 'ledger.md')), 'the refusal writes no ledger');
});

test('related --help names both subcommands, and get --help names the related field.', () => {
  const cli = path.join(__dirname, '..', 'plugin', 'scripts', 'scope.js');
  const help = (args) => spawnSync(process.execPath, [cli, ...args], { cwd: tmp, encoding: 'utf8' }).stdout;
  const rel = help(['related', '--help']);
  assert.match(rel, /related add <text>\|-/);
  assert.match(rel, /related resolve <text>\|-/);
  assert.match(help(['get', '--help']), /\|related\|/);
});

test('related: `-h` as text is data through the CLI, never a help request.', () => {
  const R = freshRun('rel-help');
  const cli = path.join(__dirname, '..', 'plugin', 'scripts', 'scope.js');
  const runCli = (args) => spawnSync(process.execPath, [cli, ...args], { cwd: tmp, encoding: 'utf8' });
  let r = runCli(['related', 'resolve', '-h', ...R]);
  assert.notStrictEqual(r.status, 0, 'resolve -h with no such bullet refuses');
  assert.match(r.stderr, /no related bullet reads exactly "-h"/);
  assert.ok(!r.stdout.includes('usage:'), 'no usage printed');
  r = runCli(['related', 'add', '-h', ...R]);
  assert.strictEqual(r.status, 0, 'add -h writes: ' + r.stderr);
  assert.match(ledgerText(R), /\*\*Related:\*\*\n- -h\n/, 'the bullet is `-h`');
  r = runCli(['related', 'resolve', '-h', ...R]);
  assert.strictEqual(r.status, 0, 'resolve -h matches the bullet: ' + r.stderr);
  assert.ok(!ledgerText(R).includes('**Related:**'));
});
