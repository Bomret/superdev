'use strict';

// Suite for plugin/scripts/scope.js's `denial` verb (INV-0196): the verdict for a denied dispatch the caller already recorded,
// read from the ledger's tier record, slice rows, and `**Degraded:**` bullets. The verb only reads, so every case writes its own ledger in one
// temporary directory.

const { test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { call } = require('./scope-setup');

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-denial-')));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const TABLE = ['| id | issue | title | type | depends-on | status | range |', '|----|-------|-------|------|------------|--------|-------|'];
const denied = (pass) => `- denied: ${pass} dispatch denied by the permission classifier`;
const DENIED = denied('final-reviewer');
const RESET = '- denials reset: cause addressed';
const B = 'behavior';
const RECORD = '**Tier:** full — one large slice';
// A run as its tier records, its slice types, and its slice statuses (`todo` where none is given). `LITE` holds more slices than `FULL`, because the number of slices decides no tier.
const FULL = { tiers: [RECORD], types: [B, B] };
const LITE = { tiers: ['**Tier:** lite — small slices'], types: [B, B, B, B] };
const DOCS = { tiers: [RECORD], types: [B, 'docs'] };
const MECHANICAL = { tiers: [RECORD], types: [B, 'mechanical'] };
const UNRECORDED = { tiers: [], types: [B, B] };
let n = 0;
// A run root whose ledger holds the given tier records, slice types, and `**Degraded:**` bullets (none writes no line).
const rootWith = ({ tiers, types, statuses = [] }, bullets = []) => {
  const root = path.join(dir, 'run' + n++);
  fs.mkdirSync(root);
  const rows = types.map((t, i) => `| ${String(i + 1).padStart(2, '0')} | #${i + 1} | t${i + 1} | ${t} | — | ${statuses[i] || 'todo'} | — |`);
  const lines = ['# Run state', '', '**Stage:** implement', ...tiers];
  if (bullets.length) lines.push('**Degraded:**', ...bullets);
  lines.push('', ...TABLE, ...rows);
  fs.writeFileSync(path.join(root, 'ledger.md'), lines.concat('').join('\n'));
  return root;
};
const verdict = (pass, root, unattended) => {
  const r = call(['denial', pass, ...(unattended ? ['--unattended'] : []), '--root', root]);
  assert.ok(r.ok, `denial ${pass} should not refuse: ${r.err}`);
  return r.out;
};
const refused = (argv) => {
  const r = call(argv);
  assert.ok(!r.ok, `${argv.join(' ')} should refuse`);
  return r.err;
};
const lots = (k) => Array(k).fill(DENIED);
const tests = (k) => Array(k).fill(denied('test-reviewer'));

test('Attended, every denial is inline with no cap, whatever the tier.', () => {
  assert.strictEqual(verdict('final-reviewer', rootWith(FULL, lots(3)), false), 'inline', 'a third attended denial is inline');
  assert.strictEqual(verdict('implementer', rootWith(FULL), false), 'inline', 'an attended denied implementer is inline');
  assert.strictEqual(verdict('slice-reviewer', rootWith(UNRECORDED, lots(1)), false), 'inline', 'an attended unknown tier is inline');
});

test('Unattended, a denied implementer or fix blocks at once, recorded or not.', () => {
  assert.strictEqual(verdict('implementer', rootWith(FULL), true), 'block implementer');
  assert.strictEqual(verdict('fix', rootWith(LITE), true), 'block implementer');
});

test('Unattended verification: an unknown tier blocks, then authored work blocks, then the second denial.', () => {
  assert.strictEqual(verdict('final-reviewer', rootWith(UNRECORDED, lots(2)), true), 'block unknown-tier');
  assert.strictEqual(verdict('final-reviewer', rootWith(LITE, lots(2)), true), 'block authored', 'a lite run is authored');
  assert.strictEqual(verdict('doc-reader', rootWith(DOCS, lots(1)), true), 'block authored', 'a docs row is authored');
  assert.strictEqual(verdict('final-reviewer', rootWith(MECHANICAL, lots(2)), true), 'block authored', 'a mechanical row is authored');
  // With no slice built at lite, a slice review verifies a behavior slice a dispatched implementer built, so it is not authored work.
  assert.strictEqual(verdict('slice-reviewer', rootWith(DOCS, lots(1)), true), 'inline', 'a first slice-review denial with a docs row is inline');
  assert.strictEqual(verdict('slice-reviewer', rootWith(MECHANICAL, lots(2)), true), 'block second-denial', 'a second slice-review denial blocks');
  assert.strictEqual(verdict('final-reviewer', rootWith(FULL, lots(2)), true), 'block second-denial');
  assert.strictEqual(verdict('final-reviewer', rootWith(FULL, lots(3)), true), 'block second-denial', 'a later denial still blocks');
});

test('A full run that holds a slice built at lite is authored by the controller.', () => {
  const MIXED = { tiers: [RECORD, '**Built at lite:** 01'], types: [B, B] };
  for (const [pass, bullets] of [['final-reviewer', lots(2)], ['test-reviewer', tests(2)]]) {
    assert.strictEqual(verdict(pass, rootWith(MIXED, bullets), true), 'block authored', pass);
    assert.strictEqual(call(['denial', pass, '--conducted', '--root', rootWith(MIXED, bullets)]).out, 'relay', pass);
    assert.strictEqual(verdict(pass, rootWith(MIXED, bullets), false), 'inline', pass);
  }
  assert.strictEqual(verdict('doc-reader', rootWith(MIXED, lots(1)), true), 'block authored');
});

test('A slice review is authored while a slice built at lite is not merged.', () => {
  const OPEN = { tiers: [RECORD, '**Built at lite:** 01, 02'], types: [B, B, B], statuses: ['merged', 'in-progress', 'todo'] };
  assert.strictEqual(verdict('slice-reviewer', rootWith(OPEN, lots(1)), true), 'block authored');
  assert.strictEqual(call(['denial', 'slice-reviewer', '--conducted', '--root', rootWith(OPEN, lots(1))]).out, 'relay');
  assert.strictEqual(verdict('slice-reviewer', rootWith(OPEN, lots(1)), false), 'inline', 'attended');
});

test('A slice review keeps its own verdict once every slice built at lite is merged.', () => {
  const CLOSED = { tiers: [RECORD, '**Built at lite:** 01'], types: [B, B], statuses: ['merged', 'in-progress'] };
  assert.strictEqual(verdict('slice-reviewer', rootWith(CLOSED, lots(1)), true), 'inline');
  assert.strictEqual(verdict('slice-reviewer', rootWith(CLOSED, lots(2)), true), 'block second-denial');
  assert.strictEqual(verdict('final-reviewer', rootWith(CLOSED, lots(2)), true), 'block authored', 'the scope reviewers still read the run as authored');
});

test('Unattended, no tier record, a malformed one, and two block as unknown-tier: from the second denial of a scope reviewer, at the first of every other pass.', () => {
  for (const tiers of [[], ['**Tier:** full'], [RECORD, RECORD]]) {
    const run = { tiers, types: [B, B] };
    assert.strictEqual(verdict('final-reviewer', rootWith(run, lots(2)), true), 'block unknown-tier', tiers.join());
    assert.strictEqual(verdict('test-reviewer', rootWith(run, tests(2)), true), 'block unknown-tier', tiers.join());
    for (const pass of ['slice-reviewer', 'doc-reader']) assert.strictEqual(verdict(pass, rootWith(run, [denied(pass)]), true), 'block unknown-tier', `${pass} ${tiers}`);
  }
});

test('final-reviewer and test-reviewer each count their own denials: the first asks for a fresh dispatch at every tier and posture.', () => {
  for (const types of [FULL, LITE, DOCS, UNRECORDED]) {
    for (const flags of [[], ['--unattended'], ['--conducted']]) {
      for (const pass of ['final-reviewer', 'test-reviewer']) {
        const r = call(['denial', pass, ...flags, '--root', rootWith(types, [...lots(1), ...tests(1)])]);
        assert.strictEqual(r.out, 'dispatch-again', `${pass} ${flags} after one denial of each kind: ${r.err}`);
      }
    }
  }
  assert.strictEqual(verdict('test-reviewer', rootWith(LITE, [...tests(2), ...lots(1)]), false), 'inline', 'attended');
  assert.strictEqual(verdict('test-reviewer', rootWith(LITE, tests(2)), true), 'block authored', 'unattended on a lite run');
  assert.strictEqual(verdict('test-reviewer', rootWith(FULL, tests(2)), true), 'block second-denial', 'unattended on an all-behavior full run');
  assert.strictEqual(call(['denial', 'test-reviewer', '--conducted', '--root', rootWith(FULL, tests(2))]).out, 'relay', 'conducted');
  assert.strictEqual(verdict('final-reviewer', rootWith(FULL, [...lots(1), ...tests(2)]), true), 'dispatch-again', 'the other kind counts for nothing');
});

test('A denial recorded without its reviewer opening the text is no denial of that reviewer.', () => {
  const root = rootWith(FULL, ['- denied: the pass ran inline, final-reviewer dispatch denied']);
  assert.match(refused(['denial', 'final-reviewer', '--root', root]), /no final-reviewer denial recorded/);
  assert.strictEqual(verdict('doc-reader', root, true), 'inline', 'every other pass counts every recorded denial');
});

test('The count runs from the last reset marker.', () => {
  assert.strictEqual(verdict('final-reviewer', rootWith(FULL, [...lots(2), RESET, DENIED]), true), 'dispatch-again', 'denials before a reset do not count');
  assert.strictEqual(verdict('final-reviewer', rootWith(FULL, [...lots(2), RESET, DENIED, DENIED]), true), 'block second-denial');
});

test('A plain degraded entry is no denial.', () => {
  assert.ok(refused(['denial', 'final-reviewer', '--root', rootWith(FULL, ['- ran inline — kb writer could not stage'])]).includes('denial'));
});

test('Refusals: an unknown pass, an unrecorded verification denial (also behind a reset), a missing pass, a stray argument, a bad root.', () => {
  assert.ok(refused(['denial', 'simplicity-reviewer', '--root', rootWith(FULL, lots(1))]).includes('simplicity-reviewer'));
  // A plan-time or brainstorm-time reader is no verification pass.
  for (const reader of ['slice-readiness-reviewer', 'intent-challenger']) {
    assert.ok(refused(['denial', reader, '--root', rootWith(FULL, lots(1))]).includes(`"${reader}" is no known pass`), `${reader} is no pass`);
  }
  assert.ok(refused(['denial', 'final-reviewer', '--root', rootWith(FULL)]).includes('record'));
  assert.ok(refused(['denial', 'final-reviewer', '--unattended', '--root', rootWith(FULL, [...lots(2), RESET])]).includes('record'));
  refused(['denial', '--root', rootWith(FULL)]);
  refused(['denial', 'final-reviewer', 'extra', '--root', rootWith(FULL, lots(1))]);
  refused(['denial', 'final-reviewer', '--root', path.join(dir, 'absent')]);
});

test('The verb writes nothing.', () => {
  const root = rootWith(FULL, lots(1));
  const before = fs.readdirSync(root).sort().join() + fs.readFileSync(path.join(root, 'ledger.md'), 'utf8');
  verdict('final-reviewer', root, true);
  assert.strictEqual(fs.readdirSync(root).sort().join() + fs.readFileSync(path.join(root, 'ledger.md'), 'utf8'), before);
});

test('Conducted, a verdict that blocks unattended prints relay, an inline verdict stays inline, and both tokens together refuse.', () => {
  const conducted = (pass, root) => {
    const r = call(['denial', pass, '--conducted', '--root', root]);
    assert.ok(r.ok, `denial ${pass} --conducted should not refuse: ${r.err}`);
    return r.out;
  };
  assert.strictEqual(conducted('implementer', rootWith(FULL)), 'relay');
  assert.strictEqual(conducted('fix', rootWith(LITE)), 'relay');
  assert.strictEqual(conducted('final-reviewer', rootWith(UNRECORDED, lots(2))), 'relay', 'an unknown tier relays');
  assert.strictEqual(conducted('final-reviewer', rootWith(LITE, lots(2))), 'relay', 'authored work relays');
  assert.strictEqual(conducted('final-reviewer', rootWith(FULL, lots(2))), 'relay', 'the second denial relays');
  assert.ok(refused(['denial', 'final-reviewer', '--conducted', '--unattended', '--root', rootWith(FULL, lots(2))]).includes('--conducted'));
  assert.ok(refused(['denial', 'final-reviewer', '--unattended', '--conducted', '--root', rootWith(FULL, lots(2))]).includes('--conducted'));
  assert.ok(refused(['denial', 'implementer', '--unattended', '--conducted', '--root', rootWith(FULL)]).includes('--conducted'));
  assert.strictEqual(conducted('slice-reviewer', rootWith(LITE, lots(1))), 'inline', 'a first slice-review denial on a lite run is inline');
  assert.strictEqual(conducted('slice-reviewer', rootWith(LITE, lots(2))), 'relay', 'a second slice-review denial relays');
  assert.strictEqual(conducted('doc-reader', rootWith(FULL, lots(2))), 'relay', 'a second doc-reader denial relays');
});

