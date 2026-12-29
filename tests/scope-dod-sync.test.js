'use strict';

// Suite for plugin/scripts/scope.js's `dod-sync` verb: an anchor body on stdin brought in line with a run's dod.md in one pass,
// and the pairing it shares with `dod compare` and `route`. Each case runs the CLI, so stdout, stderr, and the exit status are
// read as a caller reads them.

const { test } = require('node:test');
const assert = require('node:assert');
const cp = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const scope = require.resolve('../plugin/scripts/scope.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-dod-sync-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));

let n = 0;
const body = (...lines) => ['# Epic', '', '## Definition of Done', '', ...lines, '', '## Non-goals', '', '- none', ''].join('\n');
// A run root whose dod.md holds `lines`; null writes none.
const runRoot = (lines) => {
  const root = path.join(dir, `run-${n++}`);
  fs.mkdirSync(root);
  if (lines) fs.writeFileSync(path.join(root, 'dod.md'), body(...lines));
  return root;
};
const cli = (args, stdin) => cp.spawnSync(process.execPath, [scope, ...args], { input: stdin, encoding: 'utf8', cwd: dir });
const sync = (anchor, dodLines, ...flags) => cli(['dod-sync', '--root', runRoot(dodLines), ...flags], anchor);

test('Several differing lines are rewritten in one call, each with the verdict and note of dod.md.', () => {
  const r = sync(
    body('- [ ] one — 01', '- [x] two — 02 — met: old', '- [ ] three — 03 — met: kept'),
    ['- [x] one — 01 — met: tests pass', '- [ ] two — 02 — not met: red', '- [x] three — 03 — met: other words']
  );
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, body('- [x] one — 01 — met: tests pass', '- [ ] two — 02 — not met: red', '- [ ] three — 03 — met: kept'));
});

test('Backticks, emphasis, dash kinds, and a criterion holding a dash pair, and the anchor keeps its own text.', () => {
  const anchor = body('- [ ] the `code marks` hold – **always** — 01', '- [ ] Reachable: none — entrance unchanged — scope');
  const r = sync(anchor, ['- [x] the code marks hold - always — 01 — met: a', '- [x] Reachable: none -- entrance unchanged — scope — met: b']);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, body('- [x] the `code marks` hold – **always** — 01 — met: a', '- [x] Reachable: none — entrance unchanged — scope — met: b'));
});

test('A Definition of Done without tags pairs line by line, and a unique text pairs across different tags.', () => {
  const r = sync(body('- [ ] one', '- [ ] two', '- [ ] three — #5'), ['- [x] one — met: a', '- [ ] two — not met: b', '- [x] three — 05 — met: c']);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, body('- [x] one — met: a', '- [ ] two — not met: b', '- [x] three — #5 — met: c'));
});

test('A dod.md line with no anchor line, an ambiguous pair, and a line judged on the anchor alone are named and unchanged; the rest is written.', () => {
  const anchor = body(
    '- [ ] written — 01',
    '- [ ] twice — 02',
    '- [ ] twice — 03',
    '- [x] judged here — 04 — met: anchor',
    '- [x] only on the anchor — 05 — met: anchor',
    '- [ ] unjudged extra — 06'
  );
  const r = sync(anchor, ['- [x] written — 01 — met: a', '- [x] twice — 07 — met: b', '- [ ] judged here — 04', '- [x] nowhere — 08 — met: c']);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, anchor.replace('- [ ] written — 01', '- [x] written — 01 — met: a'));
  assert.deepStrictEqual(r.stderr.trimEnd().split('\n').sort(), [
    'dod-sync: ambiguous\t07\ttwice',
    'dod-sync: judged on the anchor alone\t04\tjudged here',
    'dod-sync: judged on the anchor alone\t05\tonly on the anchor',
    'dod-sync: no anchor line\t08\tnowhere',
  ]);
});

test('A second call on the first call\'s output, and a box that differs over one verdict, exit 3 with nothing on stdout.', () => {
  const dod = ['- [x] one — 01 — met: a', '- [ ] two — 02'];
  const first = sync(body('- [ ] one — 01', '- [ ] two — 02'), dod);
  assert.strictEqual(first.status, 0, first.stderr);
  for (const anchor of [first.stdout, body('- [ ] one — 01 — met: other', '- [x] two — 02')]) {
    const r = sync(anchor, dod);
    assert.strictEqual(r.status, 3, r.stderr);
    assert.strictEqual(r.stdout, '');
    assert.strictEqual(r.stderr, 'dod-sync: nothing to write\n');
  }
});

test('With a component, lines of another component are byte-identical, unreported, and never a refusal, and the tag must match.', () => {
  const anchor = body(
    '- [ ] Reachable: it answers — scope (web)',
    '- [ ] Reachable: it answers — scope (api)',
    '- [x] theirs — scope (api) — met: api',
    '- [x]   their slice — #9 — met: api  ',
    '- [ ] moved tag — #7'
  );
  const r = sync(anchor, ['- [x] Reachable: it answers — scope — met: a', '- [x] moved tag — #5 — met: b'], '--component', 'web');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, anchor.replace('- [ ] Reachable: it answers — scope (web)', '- [x] Reachable: it answers — scope (web) — met: a'));
  assert.strictEqual(r.stderr, 'dod-sync: no anchor line\t#5\tmoved tag\n');
  // A judged line of this component that dod.md does not hold is named.
  const own = sync(body('- [x] extra — scope (web) — met: x', '- [x] more — #5 — met: y'), ['- [ ] kept — #5'], '--component', 'web');
  assert.strictEqual(own.status, 3, own.stderr);
  assert.match(own.stderr, /judged on the anchor alone\tscope\textra\n.*judged on the anchor alone\t#5\tmore\n/);
});
