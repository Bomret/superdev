'use strict';

// Suite for the Definition-of-Done gate: every entry to the `implementing` stage (`init … implementing`,
// `stage set implementing` on a `planned` run, `adopt` of an `implementing`-or-later snapshot) refuses while
// `<run-root>/dod.md` is missing, empty, not a regular file, or holds no criterion line, and writes nothing. The close gate
// (INV-0265): `stage set closed` refuses while dod.md holds a line not settled as met or accepted, and writes nothing.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { call, sliceJson } = require('./scope-setup');

after(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});

const made = [];
const fresh = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-dod-gate-'));
  made.push(d);
  return d;
};
const rootOf = (cwd, slug) => path.join(cwd, '.superdev', 'scopes', slug);

// The dod.md states the gate refuses, and the one it passes.
const BAD = {
  missing: (root) => {},
  empty: (root) => fs.writeFileSync(path.join(root, 'dod.md'), ''),
  'not a regular file': (root) => fs.mkdirSync(path.join(root, 'dod.md')),
  'no criterion line': (root) => fs.writeFileSync(path.join(root, 'dod.md'), '## Definition of Done\n\nProse, no checklist.\n- a bullet\n'),
  'only a fenced criterion line': (root) => fs.writeFileSync(path.join(root, 'dod.md'), '```\n- [ ] example\n```\n'),
  'an unterminated fence': (root) => fs.writeFileSync(path.join(root, 'dod.md'), '## Definition of Done\n\n- [ ] a — 07\n```\nopen\n'),
  'a criterion outside the Definition of Done section': (root) =>
    fs.writeFileSync(path.join(root, 'dod.md'), '## Notes\n\n- [ ] stray\n\n## Definition of Done\n\nnone yet\n'),
};
const GOOD = '- [ ] The gate refuses — 07\n';

// The digest sidecar is sealed by the run check before the gate (it digests dod.md), so it stays out of every comparison.
const snapshot = (dir) => {
  const out = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.name === 'digest.json') continue;
      if (e.isDirectory()) { out[p + '/'] = ''; walk(p); } else out[p] = fs.readFileSync(p, 'utf8');
    }
  };
  walk(dir);
  return out;
};

for (const [state, setup] of Object.entries(BAD)) {
  test(`A bad dod.md refuses every entry to implementing and writes nothing (${state})`, () => {
    // init … implementing
    {
      const cwd = fresh();
      const root = rootOf(cwd, 'gate');
      fs.mkdirSync(root, { recursive: true });
      setup(root);
      const before = snapshot(cwd);
      const r = call(['init', 'feat/gate', 'implementing'], sliceJson, cwd);
      assert.ok(!r.ok, `init implementing refuses on dod.md ${state}`);
      assert.match(r.err, /dod\.md/, `the refusal names dod.md (${state})`);
      assert.ok(r.err.includes(path.join(root, 'dod.md')), `the refusal names the run root's dod.md path (${state})`);
      assert.deepStrictEqual(snapshot(cwd), before, `init writes nothing on dod.md ${state}`);
      assert.ok(!fs.existsSync(path.join(cwd, '.gitignore')), `no .gitignore edit (${state})`);
    }
    // init over a closed ledger rotates only after the gate
    {
      const cwd = fresh();
      const root = rootOf(cwd, 'gate');
      fs.mkdirSync(root, { recursive: true });
      fs.writeFileSync(path.join(root, 'ledger.md'), '# Ledger — gate\n\n**Stage:** closed\n**Branch:** feat/gate\n');
      setup(root);
      const before = snapshot(cwd);
      const r = call(['init', 'feat/gate', 'implementing'], sliceJson, cwd);
      assert.ok(!r.ok && /dod\.md/.test(r.err), `rotation case refuses (${state})`);
      assert.deepStrictEqual(snapshot(cwd), before, `no rotation on dod.md ${state}`);
    }
    // stage set implementing on a planned run
    {
      const cwd = fresh();
      assert.ok(call(['init', 'feat/gate', 'planned'], sliceJson, cwd).ok);
      const root = rootOf(cwd, 'gate');
      setup(root);
      const before = snapshot(cwd);
      const r = call(['stage', 'set', 'implementing', '--root', root], '', cwd);
      assert.ok(!r.ok, `stage set implementing refuses on dod.md ${state}`);
      assert.ok(r.err.includes(path.join(root, 'dod.md')), `the stage refusal names dod.md (${state})`);
      assert.deepStrictEqual(snapshot(cwd), before, `stage set writes nothing (ledger, trace) on dod.md ${state}`);
    }
    // adopt of an implementing snapshot
    {
      const cwd = fresh();
      const root = path.join(cwd, 'elsewhere', 'gate');
      fs.mkdirSync(root, { recursive: true });
      setup(root);
      const before = snapshot(cwd);
      const r = call(['adopt', '--root', root], ADOPT('implementing'), cwd);
      assert.ok(!r.ok && r.err.includes(path.join(root, 'dod.md')), `adopt implementing refuses on dod.md ${state}: ${r.err}`);
      assert.deepStrictEqual(snapshot(cwd), before, `adopt writes nothing on dod.md ${state}`);
    }
  });
}

for (const dod of [GOOD, `# Anchor\n\n## Definition of Done\n\n${GOOD}\n## Next\n`]) {
  test(`The gate passes with a criterion line, bare or under the heading (${JSON.stringify(dod)})`, () => {
    const cwd = fresh();
    const root = rootOf(cwd, 'gate');
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(path.join(root, 'dod.md'), dod);
    assert.ok(call(['init', 'feat/gate', 'implementing'], sliceJson, cwd).ok, 'init implementing passes with a criterion line');
    assert.ok(fs.existsSync(path.join(root, 'ledger.md')), 'init wrote the ledger');
  });
}

test('init planned passes with no dod.md, and stage set implementing is gated on a criterion line; other stage writes carry no gate', () => {
  const cwd = fresh();
  assert.ok(call(['init', 'feat/gate', 'planned'], sliceJson, cwd).ok, 'init planned passes with no dod.md');
  const root = rootOf(cwd, 'gate');
  assert.ok(call(['stage', 'set', 'implementing', '--root', root], '', cwd).ok === false);
  fs.writeFileSync(path.join(root, 'dod.md'), GOOD);
  assert.ok(call(['stage', 'set', 'implementing', '--root', root], '', cwd).ok, 'stage set implementing passes with a criterion line');
  // Other stage writes carry no gate: a later move needs no dod.md.
  fs.rmSync(path.join(root, 'dod.md'));
  assert.ok(call(['stage', 'set', 'merged', '--root', root], '', cwd).ok, 'implementing to merged needs no dod.md');
  assert.ok(call(['stage', 'set', 'merged', '--root', root], '', cwd).ok, 'a same-stage write needs no dod.md');
});

test('A planned same-stage write needs no dod.md', () => {
  const cwd = fresh();
  assert.ok(call(['init', 'feat/gate', 'planned'], sliceJson, cwd).ok);
  const root = rootOf(cwd, 'gate');
  assert.ok(call(['stage', 'set', 'planned', '--root', root], '', cwd).ok, 'a planned same-stage write needs no dod.md');
});

test('The re-init run-init.md names: `init … implementing` over a `planned` ledger with no dod.md refuses and leaves the run as it was', () => {
  const cwd = fresh();
  assert.ok(call(['init', 'feat/gate', 'planned'], sliceJson, cwd).ok);
  const root = rootOf(cwd, 'gate');
  const before = snapshot(cwd);
  const r = call(['init', 'feat/gate', 'implementing'], sliceJson, cwd);
  assert.ok(!r.ok && r.err.includes(path.join(root, 'dod.md')), `re-init implementing refuses over a planned ledger: ${r.err}`);
  assert.deepStrictEqual(snapshot(cwd), before, 'the planned ledger, its standing step, and the run root stay unchanged');
  assert.match(fs.readFileSync(path.join(root, 'ledger.md'), 'utf8'), /\*\*Stage:\*\* planned/, 'the ledger still reads planned');
});

test('adopt implementing passes with a criterion line', () => {
  const cwd = fresh();
  const root = path.join(cwd, 'elsewhere', 'gate');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), GOOD);
  assert.ok(call(['adopt', '--root', root], ADOPT('implementing'), cwd).ok, 'adopt implementing passes with a criterion line');
});

test('adopt planned needs no dod.md', () => {
  const cwd = fresh();
  const root = path.join(cwd, 'elsewhere', 'gate');
  assert.ok(call(['adopt', '--root', root], ADOPT('planned'), cwd).ok, 'adopt planned needs no dod.md');
});

test('shipped-run.md writes dod.md after `adopt --shipped`, so that path carries no gate', () => {
  // shipped-run.md writes dod.md after `adopt --shipped`, so that path carries no gate.
  const cwd = fresh();
  const root = path.join(cwd, 'elsewhere', 'gate');
  assert.ok(call(['adopt', '--shipped', '--root', root], ADOPT('shipped'), cwd).ok, 'adopt --shipped needs no dod.md');
});

for (const stage of ['merged', 'reviewed', 'documented', 'submitted']) {
  test(`adopt of a later stage refuses with no dod.md (${stage})`, () => {
    const cwd = fresh();
    const root = path.join(cwd, 'elsewhere', 'gate');
    const r = call(['adopt', '--root', root], ADOPT(stage), cwd);
    assert.ok(!r.ok && /dod\.md/.test(r.err), `adopt ${stage} refuses with no dod.md`);
  });
}

for (const [where, line] of [['criterion', '- [ ] The gate\u2028counts — 07\n'], ['note', '- [ ] The gate counts — 07 — not met: n\u2028m\n']]) {
  test(`A criterion line holding U+2028 in its criterion, or in its note, is a criterion line the gate counts (${where})`, () => {
    const cwd = fresh();
    const root = rootOf(cwd, 'gate');
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(path.join(root, 'dod.md'), '## Definition of Done\n\n' + line);
    const r = call(['init', 'feat/gate', 'implementing'], sliceJson, cwd);
    assert.ok(r.ok, `init implementing counts a line with U+2028 in its ${where}: ${r.err}`);
  });
}

function ADOPT(stage) {
  return (
    `## Run state\n\n<!-- scope-run-state -->\n\n**Stage:** ${stage}\n**Branch:** feat/gate\n**Anchor:** #1 — anchor\n\n` +
    '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n' +
    '<!-- /scope-run-state -->\n'
  );
}

// The close gate (INV-0265): `stage set closed` refuses while dod.md holds a line not settled as `met:` or `accepted:`, whatever
// its tag, and passes over a settled or absent dod.md. A refusal writes nothing.

// A run at `shipped`, its dod.md holding `dod` (null: no dod.md once the run stands).
const shippedRun = (dod) => {
  const cwd = fresh();
  const root = rootOf(cwd, 'gate');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'dod.md'), GOOD);
  assert.ok(call(['init', 'feat/gate', 'implementing'], sliceJson, cwd).ok);
  for (const s of ['merged', 'reviewed', 'documented', 'submitted', 'shipped']) {
    const r = call(['stage', 'set', s, '--root', root], '', cwd);
    assert.ok(r.ok, `stage ${s}: ${r.err}`);
  }
  if (dod === null) fs.rmSync(path.join(root, 'dod.md'));
  else fs.writeFileSync(path.join(root, 'dod.md'), dod);
  return { cwd, root };
};
const ledgerOf = (root) => fs.readFileSync(path.join(root, 'ledger.md'), 'utf8');
const close = ({ cwd, root }) => call(['stage', 'set', 'closed', '--root', root], '', cwd);

const OPEN_LINES = {
  'a ceiling line': '- [ ] It holds live — scope — ceiling: needs the deploy',
  'a line with no note': '- [ ] It holds — 01',
  'a not met line': '- [ ] It holds — 01 — not met: one gap',
  'an unsettled docs line': '- [ ] The guide says so — docs',
  'a bare ticked line': '- [x] It holds — 01',
};
for (const [label, line] of Object.entries(OPEN_LINES)) {
  test(`#close-open: stage set closed refuses over ${label}, naming it and /superdev:verify-ship, and leaves the ledger as it was`, () => {
    const run = shippedRun(`## Definition of Done\n\n- [x] Settled — 01 — met: shown\n${line}\n`);
    const before = ledgerOf(run.root);
    const r = close(run);
    assert.ok(!r.ok, `closed refuses over ${label}`);
    const [criterion] = line.replace(/^- \[[ x]\] /, '').split(' — ');
    assert.ok(r.err.includes(criterion), `the refusal names the open line: ${r.err}`);
    assert.ok(!r.err.includes('Settled'), `the refusal names no settled line: ${r.err}`);
    assert.match(r.err, /\/superdev:verify-ship/, 'the refusal names /superdev:verify-ship');
    assert.strictEqual(ledgerOf(run.root), before, 'the ledger is unchanged, its Stage and Step lines included');
  });
}

test('#close-printable: the refusal lists an open criterion with no escape sequence, control character, or invisible character, and the criterion stays open as written', () => {
  const run = shippedRun('## Definition of Done\n\n- [ ] It \u001b[31mholds\u001b[0m\u009b\u200b red — 01\n');
  const before = ledgerOf(run.root);
  const r = close(run);
  assert.ok(!r.ok, 'closed refuses over the open line');
  assert.ok(r.err.includes('Open: It holds red'), JSON.stringify(r.err));
  assert.ok(!/[\u0000-\u001f\u007f-\u009f\u200b]/.test(r.err), JSON.stringify(r.err));
  assert.strictEqual(ledgerOf(run.root), before, 'the ledger is unchanged');
});

test('#close-settled: every line noted met: or accepted:, a docs line included, closes', () => {
  const run = shippedRun('## Definition of Done\n\n- [x] It holds — 01 — met: shown\n- [ ] It stays unmet — 02 — accepted: operator, 2026-12-19\n- [x] The guide says so — docs — met: written\n');
  const r = close(run);
  assert.ok(r.ok, 'a settled dod.md closes: ' + r.err);
  assert.match(ledgerOf(run.root), /\*\*Stage:\*\* closed/);
});

test('#close-absent: a run with no dod.md closes', () => {
  const run = shippedRun(null);
  const r = close(run);
  assert.ok(r.ok, 'no dod.md closes: ' + r.err);
  assert.match(ledgerOf(run.root), /\*\*Stage:\*\* closed/);
});

for (const [label, make] of [['unreadable', (root) => fs.mkdirSync(path.join(root, 'dod.md'))], ['criterion-less', (root) => fs.writeFileSync(path.join(root, 'dod.md'), '## Definition of Done\n\nProse.\n')],
  ['unterminated-fence', (root) => fs.writeFileSync(path.join(root, 'dod.md'), '## Definition of Done\n\n- [x] a — 01 — met: x\n```\nopen\n')]]) {
  test(`#close-bad: an ${label} dod.md refuses closed, a gate-read file naming the gate and /superdev:verify-ship, and writes nothing`, () => {
    const run = shippedRun(null);
    make(run.root);
    const before = ledgerOf(run.root);
    const r = close(run);
    assert.ok(!r.ok, `closed refuses over an ${label} dod.md`);
    assert.match(r.err, /dod\.md|no criteria/, r.err);
    // An unreadable dod.md is refused by the run check before the gate, so only the files the gate reads carry its context.
    if (label !== 'unreadable') assert.match(r.err, /stage "closed"[^]*\/superdev:verify-ship/, `the refusal names the close gate and /superdev:verify-ship: ${r.err}`);
    assert.strictEqual(ledgerOf(run.root), before, 'the ledger is unchanged');
  });
}

test('#close-again: a closed → closed write passes whatever dod.md holds', () => {
  const run = shippedRun('- [x] It holds — 01 — met: shown\n');
  assert.ok(close(run).ok);
  fs.writeFileSync(path.join(run.root, 'dod.md'), '- [ ] It holds — 01\n');
  const r = close(run);
  assert.ok(r.ok, 'closed → closed passes: ' + r.err);
});
