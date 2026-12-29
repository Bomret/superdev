'use strict';

// Suite for plugin/scripts/scope.js's `dod-line` verb: the Definition-of-Done checklist line editor, body,
// --line, and --root modes, tagged and untagged criteria, the four verdicts, and the fail-closed refusals, an unreadable --match-file or
// --note-file among them. The shared
// directory and `call` come from tests/scope-setup.js.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const { SPAWN_CEILING_MS, spawnDecided } = require('./spawn-verdict');
const { call: rawCall, scopePath } = require('./scope-setup');

const made = [];
after(() => {
  fs.rmSync(fileDir, { recursive: true, force: true });
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});

// The tick command reads its criterion and note from files only. `fileArgs` writes each criterion and
// note a case gives as `--match <text>` or `--note <text>` to a file and swaps in the file option;
// `call` and `spawnDod` run the verb through it.
const fileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dod-line-args-'));
let fileCount = 0;
const fileArgs = (argv) =>
  argv.map((a, i) => {
    const flag = argv[i - 1];
    if (flag !== '--match' && flag !== '--note') return a;
    const p = path.join(fileDir, `arg-${fileCount++}.txt`);
    fs.writeFileSync(p, a, 'utf8');
    return p;
  }).map((a) => (a === '--match' || a === '--note' ? a + '-file' : a));
const call = (argv, stdin) => rawCall(fileArgs(argv), stdin);
// A `--tag-file` holding `text`, written as given.
const writeTag = (text) => {
  const p = path.join(fileDir, `tag-${fileCount++}.txt`);
  fs.writeFileSync(p, text, 'utf8');
  return p;
};

let r;

test('dod-line: sets a `met` line, keeping the tag, ticking the marker.', () => {
  const body = [
    '# dod.md',
    '',
    '- [ ] the widget renders — 01',
    '- [ ] the gadget spins — 02',
    '',
  ].join('\n');
  r = call(
    ['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'screenshot attached'],
    body
  );
  assert.ok(r.ok, 'dod-line met should pass: ' + (r.err || ''));
  assert.ok(
    r.out.includes('- [x] the widget renders — 01 — met: screenshot attached'),
    'dod-line renders a met line ticked, with its note, keeping the tag: ' + r.out
  );
  assert.ok(r.out.includes('- [ ] the gadget spins — 02'), 'dod-line leaves the other line untouched');
});

test('dod-line: sets `not-met` and `ceiling` lines unticked, with their own note, keeping the tag.', () => {
  const body = ['- [ ] the widget renders — 01, 02', '- [x] the gadget spins — #667'].join('\n');
  r = call(
    ['dod-line', '--match', 'the widget renders', '--verdict', 'not-met', '--note', 'no evidence yet'],
    body
  );
  assert.ok(r.ok, 'dod-line not-met should pass: ' + (r.err || ''));
  assert.ok(
    r.out.includes('- [ ] the widget renders — 01, 02 — not met: no evidence yet'),
    'dod-line renders a not-met line unticked, keeping a multi-id tag: ' + r.out
  );

  r = call(
    ['dod-line', '--match', 'the gadget spins', '--verdict', 'ceiling', '--note', 'needs a deploy'],
    body
  );
  assert.ok(r.ok, 'dod-line ceiling should pass: ' + (r.err || ''));
  assert.ok(
    r.out.includes('- [ ] the gadget spins — #667 — ceiling: needs a deploy'),
    'dod-line renders a ceiling line unticked, keeping a store-ref tag: ' + r.out
  );
});

test('dod-line: a second write replaces the earlier note rather than adding a second one, and a same-verdict write leaves the marker unchanged (INV-0014).', () => {
  const firstPass = call(
    ['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'first pass'],
    '- [ ] the widget renders — 01'
  ).out;
  r = call(
    ['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'second pass'],
    firstPass
  );
  assert.ok(r.ok, 'dod-line re-write should pass: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '- [x] the widget renders — 01 — met: second pass',
    'a same-verdict re-write replaces the note and leaves the marker ticked: ' + r.out
  );

  const ceilingPass = call(
    ['dod-line', '--match', 'the widget renders', '--verdict', 'ceiling', '--note', 'needs a deploy'],
    '- [ ] the widget renders — 01'
  ).out;
  r = call(
    ['dod-line', '--match', 'the widget renders', '--verdict', 'ceiling', '--note', 'still needs a deploy'],
    ceilingPass
  );
  assert.strictEqual(
    r.out,
    '- [ ] the widget renders — 01 — ceiling: still needs a deploy',
    'a same-verdict ceiling re-write stays unticked: ' + r.out
  );
});

test('dod-line: a note containing a substring shaped like " — <tag> — <verdict>: " does not fool a later write into splitting at that embedded boundary instead of the real, leftmost one.', () => {
  const firstPass = call(
    [
      'dod-line',
      '--match',
      'the widget renders',
      '--verdict',
      'not-met',
      '--note',
      'X — 02 — met: fake',
    ],
    '- [ ] the widget renders — 01'
  ).out;
  assert.strictEqual(
    firstPass,
    '- [ ] the widget renders — 01 — not met: X — 02 — met: fake',
    'the first write embeds the look-alike boundary in the note: ' + firstPass
  );

  r = call(
    ['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'real evidence'],
    firstPass
  );
  assert.ok(r.ok, 'the second write should still match the criterion: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '- [x] the widget renders — 01 — met: real evidence',
    'the second write replaces the whole note rather than misparsing the embedded boundary: ' + r.out
  );
});

test('dod-line: a --match argument whose own whitespace — including an embedded newline — collapses before comparing, still matches the same single physical checklist line; a criterion carrying its own " — " parses off the tag from the right, per plan-contract.md\'s worked example.', () => {
  r = call(
    ['dod-line', '--match', 'the widget   renders\nacross a wrap', '--verdict', 'met', '--note', 'ok'],
    '- [ ] the widget renders across a wrap — 01'
  );
  assert.ok(r.ok, 'dod-line matches through a --match argument\'s own collapsed whitespace: ' + (r.err || ''));

  r = call(
    ['dod-line', '--match', 'Reachable: none — entrance unchanged; nothing else moved', '--verdict', 'met', '--note', 'ok'],
    '- [ ] Reachable: none — entrance unchanged; nothing else moved — scope'
  );
  assert.ok(r.ok, 'dod-line parses a criterion containing " — " off the tag: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '- [x] Reachable: none — entrance unchanged; nothing else moved — scope — met: ok',
    'the em-dash-bearing criterion and the "scope" tag both survive intact: ' + r.out
  );
});

test('dod-line: a matching line inside a fenced block is never matched.', () => {
  const body = ['```', '- [ ] the widget renders — 01', '```', '- [ ] the widget renders — 02'].join('\n');
  r = call(['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'ok'], body);
  assert.ok(r.ok, 'dod-line should pass, matching only the unfenced line: ' + (r.err || ''));
  assert.ok(r.out.includes('- [x] the widget renders — 02 — met: ok'), 'the unfenced line is ticked: ' + r.out);
  assert.ok(r.out.includes('- [ ] the widget renders — 01'), 'the fenced line is untouched: ' + r.out);
});

test('dod-line: a checklist line carrying trailing whitespace still matches, with or without a note already on it, and the trailing whitespace is dropped only on the line dod-line itself rewrites — an untouched sibling line\'s own trailing whitespace survives byte for byte.', () => {
  const body = ['- [ ] the widget renders — 01   ', '- [ ] the gadget spins — 02   '].join('\n');
  r = call(['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'ok'], body);
  assert.ok(r.ok, 'dod-line should match a no-note line with trailing whitespace: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    ['- [x] the widget renders — 01 — met: ok', '- [ ] the gadget spins — 02   '].join('\n'),
    'the edited line drops its trailing whitespace; the untouched line keeps its own: ' + r.out
  );

  const notedBody = '- [ ] the widget renders — 01 — not met: no evidence yet   ';
  r = call(['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'ok'], notedBody);
  assert.ok(r.ok, 'dod-line should match a with-note line with trailing whitespace: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '- [x] the widget renders — 01 — met: ok',
    'the re-write drops the trailing whitespace along with the earlier note: ' + r.out
  );
});

test('dod-line: refusals — zero matches, two-or-more matches, a bad --verdict, a missing --match.', () => {
  r = call(['dod-line', '--match', 'nothing matches this', '--verdict', 'met', '--note', 'x'], '- [ ] a line — 01');
  assert.ok(!r.ok, 'dod-line should refuse on zero matches');
  assert.strictEqual(r.out, '', 'a zero-match refusal prints nothing');

  r = call(
    ['dod-line', '--match', 'dup', '--verdict', 'met', '--note', 'x'],
    ['- [ ] dup — 01', '- [ ] dup — 02'].join('\n')
  );
  assert.ok(!r.ok, 'dod-line should refuse on two matches');
  assert.strictEqual(r.out, '', 'a two-match refusal prints nothing');

  r = call(['dod-line', '--match', 'a line', '--verdict', 'bogus', '--note', 'x'], '- [ ] a line — 01');
  assert.ok(!r.ok, 'dod-line should refuse a bad --verdict');
  assert.strictEqual(r.out, '', 'a bad-verdict refusal prints nothing');

  r = call(['dod-line', '--verdict', 'met', '--note', 'x'], '- [ ] a line — 01');
  assert.ok(!r.ok, 'dod-line should refuse a missing --match');

  r = call(['dod-line', '--match', 'a line', '--verdict', 'met'], '- [ ] a line — 01');
  assert.ok(!r.ok, 'dod-line should refuse a missing --note');
  assert.strictEqual(r.out, '', 'a missing-note refusal prints nothing');

  r = call(['dod-line', '--match', 'a line', '--verdict', 'met', '--note', 'evidence\ninjected line'], '- [ ] a line — 01');
  assert.ok(!r.ok, 'dod-line should refuse a --note containing a newline');
  assert.strictEqual(r.out, '', 'a newline-note refusal prints nothing');

  r = call(['dod-line', '--match', 'a line', '--verdict', 'met', '--note', 'evidence\rinjected'], '- [ ] a line — 01');
  assert.ok(!r.ok, 'dod-line should refuse a --note containing a carriage return');
  assert.strictEqual(r.out, '', 'a carriage-return-note refusal prints nothing');
});

test('dod-line: --line mode transforms a single line, for the Jira ADF text node.', () => {
  r = call(
    ['dod-line', '--line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'ok'],
    '[ ] the widget renders — 01'
  );
  assert.ok(r.ok, '--line mode should pass: ' + (r.err || ''));
  assert.strictEqual(r.out, '[x] the widget renders — 01 — met: ok', '--line mode transforms the one line: ' + r.out);
});

test('dod-line: a Jira issue-key tag (`PROJ-<n>`, references/issue-tracker-jira.md\'s own rewritten notation), single and as part of a comma list, in both --line and body mode.', () => {
  r = call(
    ['dod-line', '--line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'ok'],
    '[ ] the widget renders — PROJ-12'
  );
  assert.ok(r.ok, 'dod-line should accept a Jira issue-key tag: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '[x] the widget renders — PROJ-12 — met: ok',
    '--line mode keeps the Jira issue-key tag: ' + r.out
  );

  r = call(
    ['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'ok'],
    '- [ ] the widget renders — PROJ-12, PROJ-13'
  );
  assert.ok(r.ok, 'dod-line should accept a comma list of Jira issue-key tags: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '- [x] the widget renders — PROJ-12, PROJ-13 — met: ok',
    'body mode keeps the Jira issue-key comma list: ' + r.out
  );
});

test('dod-line: body mode\'s real stdout (a subprocess, not the mocked console.log above) reproduces the input byte for byte everywhere but the edited line, including the input\'s own trailing newline — it gains no second one.', () => {
  const body = ['- [ ] the widget renders — 01', '- [ ] the gadget spins — 02', ''].join('\n');
  const out = execFileSync(process.execPath, [scopePath, ...fileArgs(['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'ok'])], {
    input: body,
    encoding: 'utf8',
  });
  assert.strictEqual(
    out,
    ['- [x] the widget renders — 01 — met: ok', '- [ ] the gadget spins — 02', ''].join('\n'),
    'a body ending in a trailing newline gains no second one: ' + JSON.stringify(out)
  );

  const noTrailing = ['- [ ] the widget renders — 01', '- [ ] the gadget spins — 02'].join('\n');
  const out2 = execFileSync(process.execPath, [scopePath, ...fileArgs(['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'ok'])], {
    input: noTrailing,
    encoding: 'utf8',
  });
  assert.strictEqual(
    out2,
    ['- [x] the widget renders — 01 — met: ok', '- [ ] the gadget spins — 02'].join('\n'),
    'a body with no trailing newline gains none either: ' + JSON.stringify(out2)
  );
});

test('dod-line: an untagged criterion — a single-slice feature\'s own DoD (plan-contract.md\'s `### Criterion tags`) or one untagged line inside an otherwise tagged DoD — ticks with no tag segment, in body mode.', () => {
  r = call(
    ['dod-line', '--match', 'Old criterion with no tag', '--verdict', 'met', '--note', 'e'],
    '- [ ] Old criterion with no tag'
  );
  assert.ok(r.ok, 'dod-line should accept an untagged line: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '- [x] Old criterion with no tag — met: e',
    'an untagged line ticks with no tag segment: ' + r.out
  );

  const body = ['- [ ] the widget renders — 01', '- [ ] an untagged line among tagged ones'].join('\n');
  r = call(
    ['dod-line', '--match', 'an untagged line among tagged ones', '--verdict', 'not-met', '--note', 'why'],
    body
  );
  assert.ok(r.ok, 'dod-line should accept an untagged line beside tagged ones: ' + (r.err || ''));
  assert.ok(
    r.out.includes('- [ ] an untagged line among tagged ones — not met: why'),
    'the untagged line among tagged ones stays untagged: ' + r.out
  );
  assert.ok(r.out.includes('- [ ] the widget renders — 01'), 'the tagged sibling is untouched: ' + r.out);
});

test('dod-line: the same untagged shape in --line mode, for the Jira ADF text node.', () => {
  r = call(
    ['dod-line', '--line', '--match', 'Old criterion with no tag', '--verdict', 'met', '--note', 'e'],
    '[ ] Old criterion with no tag'
  );
  assert.ok(r.ok, '--line mode should accept an untagged line: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '[x] Old criterion with no tag — met: e',
    '--line mode ticks an untagged line with no tag segment: ' + r.out
  );
});

test('dod-line: an untagged criterion whose own text looks like a tag suffix still round-trips as one whole, untagged criterion — no real tag exists to split off.', () => {
  r = call(
    ['dod-line', '--match', 'Reachable: none — entrance unchanged', '--verdict', 'met', '--note', 'ok'],
    '- [ ] Reachable: none — entrance unchanged'
  );
  assert.ok(r.ok, 'dod-line should accept an untagged criterion carrying its own " — ": ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '- [x] Reachable: none — entrance unchanged — met: ok',
    'the whole criterion round-trips untagged: ' + r.out
  );
});

test('dod-line: an untagged noted line (no tag between the criterion and the verdict) still matches and re-writes, keeping the untagged shape.', () => {
  r = call(
    ['dod-line', '--match', 'Old criterion with no tag', '--verdict', 'met', '--note', 'second'],
    '- [ ] Old criterion with no tag — not met: first'
  );
  assert.ok(r.ok, 'dod-line should accept an untagged noted line: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '- [x] Old criterion with no tag — met: second',
    'an untagged noted line re-writes, still untagged: ' + r.out
  );
});

// It parses back on a later read exactly like the other three.
test('dod-line: the fourth verdict, `accepted` (ADR 0095, triage #679) — an operator-accepted unmet criterion renders unticked, exactly like not-met/ceiling, with its own `accepted:` label.', () => {
  r = call(
    ['dod-line', '--match', 'the widget renders', '--verdict', 'accepted', '--note', 'operator decision, 2026-09-25'],
    '- [ ] the widget renders — 01'
  );
  assert.ok(r.ok, 'dod-line accepted should pass: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '- [ ] the widget renders — 01 — accepted: operator decision, 2026-09-25',
    'dod-line renders an accepted line unticked, keeping the tag: ' + r.out
  );

  r = call(
    ['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'later evidence'],
    r.out
  );
  assert.ok(r.ok, 'a later met write still parses an accepted line: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '- [x] the widget renders — 01 — met: later evidence',
    'the accepted line still round-trips through a later judgment: ' + r.out
  );
});

test('dod-line: --note-file and --match-file (triage #680) — the verb reads the text from a file, one trailing newline stripped, verbatim otherwise: a quote, a backtick, a `$(`, all survive.', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dod-line-files-'));
  made.push(dir);
  const notePath = path.join(dir, 'note.txt');
  const matchPath = path.join(dir, 'match.txt');
  const trickyNote = 'evidence: `$(rm -rf /)` and "quotes" too';
  fs.writeFileSync(notePath, trickyNote + '\n', 'utf8');
  fs.writeFileSync(matchPath, 'the widget renders\n', 'utf8');

  r = call(
    ['dod-line', '--match-file', matchPath, '--verdict', 'met', '--note-file', notePath],
    '- [ ] the widget renders — 01'
  );
  assert.ok(r.ok, 'dod-line --match-file/--note-file should pass: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    `- [x] the widget renders — 01 — met: ${trickyNote}`,
    'dod-line renders the file-supplied note verbatim, trailing newline stripped: ' + r.out
  );

  // A note-file whose content carries an internal newline (past the one trailing newline stripped)
  // is refused.
  fs.writeFileSync(notePath, 'line one\nline two\n', 'utf8');
  r = call(
    ['dod-line', '--match-file', matchPath, '--verdict', 'met', '--note-file', notePath],
    '- [ ] the widget renders — 01'
  );
  assert.ok(!r.ok && /newline/.test(r.err), 'dod-line refuses a --note-file with an embedded newline: ' + r.err);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('dod-line: an inline --match or --note refuses, names its file form, and prints nothing.', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dod-line-inline-'));
  made.push(dir);
  const notePath = path.join(dir, 'note.txt');
  const matchPath = path.join(dir, 'match.txt');
  fs.writeFileSync(notePath, 'ok\n', 'utf8');
  fs.writeFileSync(matchPath, 'the widget renders\n', 'utf8');
  const body = '- [ ] the widget renders — 01';

  r = rawCall(['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note-file', notePath], body);
  assert.ok(!r.ok, 'an inline --match refuses');
  assert.ok(/--match-file/.test(r.err), 'the refusal names --match-file: ' + r.err);
  assert.strictEqual(r.out, '', 'an inline --match prints nothing');

  r = rawCall(['dod-line', '--match-file', matchPath, '--verdict', 'met', '--note', 'ok'], body);
  assert.ok(!r.ok, 'an inline --note refuses');
  assert.ok(/--note-file/.test(r.err), 'the refusal names --note-file: ' + r.err);
  assert.strictEqual(r.out, '', 'an inline --note prints nothing');

  // `--match` takes `-h` as its value, so the refusal fires and no usage text replaces the body.
  r = rawCall(['dod-line', '--match', '-h', '--verdict', 'met', '--note-file', notePath], body);
  assert.ok(!r.ok, 'dod-line --match -h refuses with a non-zero exit');
  assert.ok(/--match-file/.test(r.err), 'the refusal names --match-file: ' + r.err);
  assert.strictEqual(r.out, '', 'dod-line --match -h prints no usage');

  // An option file that cannot be read (a directory where the file belongs) refuses naming the option and the path, apart from
  // the empty-file and missing-flag refusals, and prints nothing.
  const unreadable = path.join(dir, 'a-directory');
  fs.mkdirSync(unreadable);
  r = rawCall(['dod-line', '--match-file', unreadable, '--verdict', 'met', '--note-file', notePath], body);
  assert.ok(!r.ok, 'an unreadable --match-file refuses');
  assert.ok(r.err.includes(`--match-file could not read "${unreadable}"`), 'the refusal names --match-file and its path: ' + r.err);
  assert.strictEqual(r.out, '', 'an unreadable --match-file prints nothing');
  r = rawCall(['dod-line', '--match-file', matchPath, '--verdict', 'met', '--note-file', unreadable], body);
  assert.ok(!r.ok, 'an unreadable --note-file refuses');
  assert.ok(r.err.includes(`--note-file could not read "${unreadable}"`), 'the refusal names --note-file and its path: ' + r.err);
  assert.strictEqual(r.out, '', 'an unreadable --note-file prints nothing');

  fs.rmSync(dir, { recursive: true, force: true });
});

// Tag parsing still works for a genuinely tagged line ending the same way.
test('dod-line: an untagged criterion ending in something shaped like a tag (`— 3`) is not misread as tagged — the whole line is still the criterion, since no real tag exists to split off (triage #679\'s C.1).', () => {
  r = call(
    ['dod-line', '--match', 'Retries capped — 3', '--verdict', 'met', '--note', 'ok'],
    '- [ ] Retries capped — 3'
  );
  assert.ok(r.ok, 'dod-line matches an untagged criterion ending in a number-shaped suffix: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '- [x] Retries capped — 3 — met: ok',
    'the whole line round-trips as one untagged criterion: ' + r.out
  );

  r = call(
    ['dod-line', '--match', 'Retries capped', '--verdict', 'met', '--note', 'ok'],
    '- [ ] Retries capped — 01'
  );
  assert.ok(r.ok, 'a genuinely tagged line still matches its bare criterion: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '- [x] Retries capped — 01 — met: ok',
    'tag parsing is unaffected for a real tag: ' + r.out
  );
});

// It survives a tick, an untick, and a re-judge in body mode and in `--line` mode; a criterion that merely ends in "—
// docs" still matches by its untagged spelling; and `docs` combined with a slice id is no tag at all.
test('dod-line: `docs` is a whole tag, like `scope` (ADR 0161).', () => {
  for (const mode of [[], ['--line']]) {
    r = call(['dod-line', ...mode, '--match', 'AGENTS.md names the verb', '--verdict', 'met', '--note', 'e'],
      '- [ ] AGENTS.md names the verb — docs');
    assert.ok(r.ok, `dod-line ticks a docs-tagged line (${mode}): ` + (r.err || ''));
    assert.strictEqual(r.out, '- [x] AGENTS.md names the verb — docs — met: e',
      `the docs tag survives a tick (${mode}): ` + r.out);
    r = call(['dod-line', ...mode, '--match', 'AGENTS.md names the verb', '--verdict', 'not-met', '--note', 'f'],
      r.out);
    assert.strictEqual(r.out, '- [ ] AGENTS.md names the verb — docs — not met: f',
      `the docs tag survives an untick of a noted line (${mode}): ` + r.out);
  }

  r = call(['dod-line', '--match', 'Split the section — docs', '--verdict', 'met', '--note', 'e'],
    '- [ ] Split the section — docs');
  assert.ok(r.ok, 'an untagged criterion ending in "— docs" matches by its whole text: ' + (r.err || ''));
  assert.strictEqual(r.out, '- [x] Split the section — docs — met: e');

  r = call(['dod-line', '--match', 'the widget renders — docs, 01', '--verdict', 'met', '--note', 'e'],
    '- [ ] the widget renders — docs, 01');
  assert.ok(r.ok, 'docs combined with an id reads as part of the criterion: ' + (r.err || ''));
  assert.strictEqual(r.out, '- [x] the widget renders — docs, 01 — met: e');
  r = call(['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'e'],
    '- [ ] the widget renders — docs, 01');
  assert.ok(!r.ok, 'docs combined with an id is no tag, so the bare criterion matches nothing');
});

// Tick the line, then re-judge it against the same untagged `--match`.
test('dod-line: the same untagged-fallback offer reaches the tag-with-note shape too — an untagged criterion ending in something tag-shaped is still readable once it already carries a note (Minor review find #4).', () => {
  r = call(
    ['dod-line', '--match', 'Retries capped — 3', '--verdict', 'met', '--note', 'e'],
    '- [ ] Retries capped — 3'
  );
  assert.ok(r.ok, 'first tick: ' + (r.err || ''));
  assert.strictEqual(r.out, '- [x] Retries capped — 3 — met: e');

  r = call(
    ['dod-line', '--match', 'Retries capped — 3', '--verdict', 'not-met', '--note', 'regressed'],
    r.out
  );
  assert.ok(r.ok, 'a ticked line with a tag-shaped suffix still matches the same untagged criterion: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '- [ ] Retries capped — 3 — not met: regressed',
    'the whole line still round-trips as one untagged criterion: ' + r.out
  );
});

test('dod-line: the untagged fallback trims trailing whitespace off the criterion it renders (triage #679\'s C.2).', () => {
  r = call(
    ['dod-line', '--match', 'Old criterion with no tag', '--verdict', 'met', '--note', 'ok'],
    '- [ ] Old criterion with no tag   '
  );
  assert.ok(r.ok, 'dod-line should match an untagged line with trailing whitespace: ' + (r.err || ''));
  assert.strictEqual(
    r.out,
    '- [x] Old criterion with no tag — met: ok',
    'the untagged fallback trims trailing whitespace off the criterion: ' + r.out
  );
});

test('dod-line: body mode scopes an untagged match to the `## Definition of Done` section when the body carries one (triage #679\'s C.3) — an identical checkbox outside that section is ignored, and a second one inside it still refuses as ambiguous.', () => {
  const body = [
    '# dod.md',
    '',
    '## Out of scope',
    '',
    '- [ ] Old criterion with no tag',
    '',
    '## Definition of Done',
    '',
    '- [ ] the widget renders — 01',
    '',
    '## Notes',
    '',
    '- [ ] Old criterion with no tag',
  ].join('\n');
  r = call(['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'ok'], body);
  assert.ok(r.ok, 'dod-line matches inside the DoD section: ' + (r.err || ''));
  assert.ok(r.out.includes('- [x] the widget renders — 01 — met: ok'), 'the DoD-section line is ticked: ' + r.out);

  r = call(['dod-line', '--match', 'Old criterion with no tag', '--verdict', 'met', '--note', 'ok'], body);
  assert.ok(!r.ok, 'a checkbox outside the DoD section is never a match candidate, even though two copies exist');

  // A body with no "Definition of Done" heading still matches over the whole body, as before.
  const noHeading = ['- [ ] the widget renders — 01', '- [ ] the gadget spins — 02'].join('\n');
  r = call(['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'ok'], noHeading);
  assert.ok(r.ok, 'a body with no DoD heading still matches over the whole body: ' + (r.err || ''));
});

test('dod-line: a note already opening with the verdict\'s own label carries that label once.', () => {
  const body = '- [ ] the widget renders — 01';
  r = call(['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'met: ok'], body);
  assert.strictEqual(r.out, '- [x] the widget renders — 01 — met: ok', 'own label written once: ' + r.out);
  r = call(['dod-line', '--line', '--match', 'the widget renders', '--verdict', 'not-met', '--note', 'not met: red'], body);
  assert.ok(r.out.includes('— not met: red') && !r.out.includes('not met: not met'), '--line: own label once: ' + r.out);
  r = call(['dod-line', '--match', 'the widget renders', '--verdict', 'met', '--note', 'not met: x'], body);
  assert.ok(r.out.includes('— met: not met: x'), "another verdict's label is note text, kept: " + r.out);
});

for (const mode of [[], ['--line']]) {
  test(`dod-line fails closed: no matching line → nothing on stdout, the criterion on stderr, exit 1 — the empty stdout is what a store's gated body edit refuses to send (ADR 0115). (${mode})`, () => {
    const res = spawnDecided(
      process.execPath,
      [scopePath, ...fileArgs(['dod-line', ...mode, '--match', 'absent criterion', '--verdict', 'met', '--note', 'ok'])],
      { input: '- [ ] the widget renders — 01', encoding: 'utf8' }
    , 'dod-line no-match ' + mode.join(''));
    assert.strictEqual(res.status, 1, 'no match exits 1');
    assert.strictEqual(res.stdout, '', 'no match prints nothing on stdout');
    assert.ok(res.stderr.includes('absent criterion'), 'no match names the criterion on stderr: ' + res.stderr);
  });
}

test('The lines superdev-view\'s progress reads (ADR 0247, INV-0190): scope.js writes exactly the shared DoD lines, for every verdict, tagged and untagged, and the mod\'s suite counts the same text, so a change on either side fails one suite.', () => {
  const modDir = path.join(__dirname, '..', 'mods', 'superdev-view', 'hooks');
  const src = fs.readFileSync(path.join(modDir, 'dod-fixtures.ts'), 'utf8');
  const pinned = name => JSON.parse(src.slice(src.indexOf(`/* ${name}:start */`) + name.length + 12, src.indexOf(`/* ${name}:end */`)));
  const write = (cases, note) => {
    const written = [];
    for (const verdict of cases) {
      for (const line of ['- [ ] the widget renders — 01', '- [ ] the widget renders']) {
        r = call(['dod-line', '--match', 'the widget renders', '--verdict', verdict, '--note', note[verdict]], line);
        assert.ok(r.ok, `dod-line ${verdict} should pass: ` + (r.err || ''));
        written.push(r.out.trimEnd());
      }
    }
    return written;
  };
  const plain = { met: 'the note', 'not-met': 'the note', ceiling: 'the note', accepted: 'the note' };
  assert.deepEqual(write(['met', 'not-met', 'ceiling', 'accepted'], plain), pinned('dod'),
    'scope.js writes the DoD lines superdev-view counts');
  assert.deepEqual(write(['not-met', 'met'], { 'not-met': 'was — met: x', met: 'was — not met: x' }), pinned('dod-lookalike'),
    'scope.js writes the look-alike-note DoD lines superdev-view counts');

  // The mod carries its own copy of the note reader's tag and verdict patterns, since it cannot require plugin/lib/.
  // Each copy must read exactly as dod-line.js's, so an edit of either side fails here.
  const parseSrc = fs.readFileSync(path.join(modDir, 'parse.ts'), 'utf8');
  const modTag = JSON.parse('"' + /^const DOD_TAG = '([^']*)'$/m.exec(parseSrc)[1] + '"');
  const modLabel = /^const DOD_LABEL = '\(([^']*)\)'$/m.exec(parseSrc)[1];
  const { DOD_NO_NOTE_TAG_RE } = require('../plugin/lib/dod-line.js');
  assert.strictEqual(DOD_NO_NOTE_TAG_RE.source, `^([^\\n\\r]+) — (${modTag})\\s*$`, 'parse.ts DOD_TAG reads as dod-line.js DOD_TAG_PATTERN');
  const libSrc = fs.readFileSync(path.join(__dirname, '..', 'plugin', 'lib', 'dod-line.js'), 'utf8');
  const libLabel = /^const DOD_NOTE_VERDICT_RE = '\(\?:([^']*)\)';$/m.exec(libSrc)[1];
  assert.strictEqual(modLabel, libLabel, 'parse.ts DOD_LABEL reads as dod-line.js DOD_NOTE_VERDICT_RE');
});

test('Option parsing: a flag with no value, a flag as value, and an unknown argument refuse (F62).', () => {
  const m = path.join(fileDir, 'opt-m.txt');
  const n = path.join(fileDir, 'opt-n.txt');
  fs.writeFileSync(m, 'a');
  fs.writeFileSync(n, 'ok');
  const body = '## Definition of Done\n\n- [ ] a — 01\n';
  for (const args of [['--lines', 'x'], ['--match-file', m, '--verdict', 'met', '--note-file'], ['--match-file', m, '--verdict', '--note-file', n], ['--match-file', m, '--verdict', 'met', '--note-file', n, '--lines', '3']]) {
    const res = rawCall(['dod-line', ...args], body);
    assert.ok(!res.ok && res.out === '', 'dod-line refuses ' + args.join(' '));
  }
});

test('A note holding U+2028 or U+2029 refuses and writes nothing, in body and --line mode (F60).', () => {
  const m = path.join(fileDir, 'sep-m.txt');
  fs.writeFileSync(m, 'a');
  for (const sep of ['\u2028', '\u2029']) {
    const n = path.join(fileDir, 'sep-n.txt');
    fs.writeFileSync(n, 'bad' + sep + 'note');
    for (const extra of [[], ['--line']]) {
      const res = rawCall(['dod-line', '--match-file', m, '--verdict', 'met', '--note-file', n, ...extra], extra.length ? '- [ ] a — 01\n' : '## Definition of Done\n\n- [ ] a — 01\n');
      assert.ok(!res.ok && res.out === '', 'separator note refuses');
    }
  }
});

test('Reading order (F59): a note quoting another line\'s tag-and-verdict text keeps the line\'s own reading.', () => {
  const { parseDodLineReadings } = require('../plugin/lib/dod-line.js');
  const e1 = parseDodLineReadings('- [ ] Retries are capped — not met: earlier note read "x — 3 — met: y"')[0];
  assert.deepStrictEqual([e1.criterion, e1.tag, e1.verdict], ['Retries are capped', '', 'not met']);
  const e2 = parseDodLineReadings('- [ ] Crit — 01 — not met: see — 02 — met: x')[0];
  assert.deepStrictEqual([e2.criterion, e2.tag, e2.verdict], ['Crit', '01', 'not met']);
  // The shortest-first order cannot tell a tagged line whose criterion holds ` — met: ` from E1: it reads as E1.
  const amb = parseDodLineReadings('- [ ] A — met: b — 01 — not met: n')[0];
  assert.deepStrictEqual([amb.criterion, amb.tag, amb.verdict], ['A', '', 'met']);
  const sep = parseDodLineReadings('- [ ] Cr\u2028it — 01 — not met: n\u2029ote')[0];
  assert.deepStrictEqual([sep.criterion, sep.tag, sep.verdict, sep.note], ['Cr\u2028it', '01', 'not met', 'n\u2029ote']);
});

test('dod-line: ticks a line tagged `docs (Billing API)`, unjudged and judged, keeping the tag text.', () => {
  const body = ['## Definition of Done', '', '- [ ] the guide reads — docs (Billing API)', ''].join('\n');
  r = call(['dod-line', '--match', 'the guide reads', '--verdict', 'not-met', '--note', 'one gap'], body);
  assert.ok(r.ok, 'dod-line ticks an unjudged qualified line: ' + (r.err || ''));
  assert.ok(r.out.includes('- [ ] the guide reads — docs (Billing API) — not met: one gap'), r.out);
  r = call(['dod-line', '--match', 'the guide reads', '--verdict', 'met', '--note', 'closed'], r.out);
  assert.ok(r.ok, 'dod-line re-judges a judged qualified line: ' + (r.err || ''));
  assert.ok(r.out.includes('- [x] the guide reads — docs (Billing API) — met: closed'), r.out);
});

test('dod-line --tag-file: edits the one line whose text and tag match; an empty tag file matches only an untagged line.', () => {
  const body = ['## Definition of Done', '', '- [ ] it holds — scope (Web)', '- [ ] it holds — scope (Billing API)', '- [ ] it holds', ''].join('\n');
  r = call(['dod-line', '--match', 'it holds', '--tag-file', writeTag('scope (Billing API)'), '--verdict', 'met', '--note', 'ok'], body);
  assert.ok(r.ok, 'the text-and-tag match edits one line: ' + (r.err || ''));
  assert.deepStrictEqual(r.out.split('\n').slice(2, 5), ['- [ ] it holds — scope (Web)', '- [x] it holds — scope (Billing API) — met: ok', '- [ ] it holds']);
  r = call(['dod-line', '--match', 'it holds', '--tag-file', writeTag(''), '--verdict', 'met', '--note', 'ok'], body);
  assert.ok(r.ok, 'an empty tag file matches the untagged line: ' + (r.err || ''));
  assert.deepStrictEqual(r.out.split('\n').slice(2, 5), ['- [ ] it holds — scope (Web)', '- [ ] it holds — scope (Billing API)', '- [x] it holds — met: ok']);
  r = call(['dod-line', '--match', 'it holds', '--verdict', 'met', '--note', 'ok'], body);
  assert.ok(!r.ok && /3 checklist lines match/.test(r.err), 'without --tag-file two text matches still refuse: ' + r.err);
});

test('dod-line --component: a plain tag file matches its own qualified line, never a sibling\'s.', () => {
  const body = ['## Definition of Done', '', '- [ ] it holds — scope (Web)', '- [ ] it holds — scope (Billing API)', ''].join('\n');
  r = call(['dod-line', '--match', 'it holds', '--tag-file', writeTag('scope'), '--component', 'Billing API', '--verdict', 'met', '--note', 'ok'], body);
  assert.ok(r.ok, 'the plain tag pairs with the own qualified line: ' + (r.err || ''));
  assert.deepStrictEqual(r.out.split('\n').slice(2, 4), ['- [ ] it holds — scope (Web)', '- [x] it holds — scope (Billing API) — met: ok']);
  r = call(['dod-line', '--match', 'it holds', '--tag-file', writeTag('scope'), '--component', 'Mobile', '--verdict', 'met', '--note', 'ok'], body);
  assert.ok(!r.ok && /no checklist line matches/.test(r.err), 'another component matches neither line: ' + r.err);
  r = call(['dod-line', '--match', 'it holds', '--component', 'Billing API', '--verdict', 'met', '--note', 'ok'], body);
  assert.ok(!r.ok && /--component needs --tag-file/.test(r.err), '--component without --tag-file refuses: ' + r.err);
});

// A run root holding `dod.md` with `body`, for `--root` mode.
const runRoot = (body) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dod-line-root-'));
  made.push(root);
  if (body !== null) fs.writeFileSync(path.join(root, 'dod.md'), body);
  return root;
};
const bytesOf = (root) => Object.fromEntries(['dod.md', 'digest.json'].map((n) => {
  const p = path.join(root, n);
  return [n, fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null];
}));

test('dod-line --root: rewrites the one matched line of the run\'s dod.md in place, reading no stdin.', () => {
  const body = ['## Definition of Done', '', '- [ ] the widget renders — 01', '- [ ] the gadget spins — 02', ''].join('\n');
  const root = runRoot(body);
  r = call(['dod-line', '--root', root, '--match', 'the widget renders', '--verdict', 'met', '--note', 'seen'], 'ignored stdin');
  assert.ok(r.ok, 'dod-line --root passes: ' + (r.err || ''));
  assert.strictEqual(r.out, '', 'prints nothing');
  assert.strictEqual(
    fs.readFileSync(path.join(root, 'dod.md'), 'utf8'),
    ['## Definition of Done', '', '- [x] the widget renders — 01 — met: seen', '- [ ] the gadget spins — 02', ''].join('\n'),
  );
});

test('dod-line --root: no match and two matches each refuse, leaving dod.md and digest.json byte for byte.', () => {
  const body = ['## Definition of Done', '', '- [ ] it holds — 01', '- [ ] it holds — 02', '- [ ] other — 03', ''].join('\n');
  const root = runRoot(body);
  r = call(['dod-line', '--root', root, '--match', 'other', '--verdict', 'met', '--note', 'ok']);
  assert.ok(r.ok, r.err);
  const before = bytesOf(root);
  r = call(['dod-line', '--root', root, '--match', 'absent', '--verdict', 'met', '--note', 'ok']);
  assert.ok(!r.ok && /no checklist line matches/.test(r.err), 'no match refuses: ' + r.err);
  assert.deepStrictEqual(bytesOf(root), before, 'no match changes nothing');
  r = call(['dod-line', '--root', root, '--match', 'it holds', '--verdict', 'met', '--note', 'ok']);
  assert.ok(!r.ok && /2 checklist lines match/.test(r.err), 'two matches refuse: ' + r.err);
  assert.deepStrictEqual(bytesOf(root), before, 'two matches change nothing');
});

test('dod-line --root: a missing dod.md refuses and creates no file; --root with --line refuses.', () => {
  const root = runRoot(null);
  r = call(['dod-line', '--root', root, '--match', 'x', '--verdict', 'met', '--note', 'ok']);
  assert.ok(!r.ok && /no dod\.md at/.test(r.err), 'a missing dod.md refuses: ' + r.err);
  assert.ok(!fs.existsSync(path.join(root, 'dod.md')), 'no dod.md created');
  const full = runRoot('- [ ] x\n');
  r = call(['dod-line', '--root', full, '--line', '--match', 'x', '--verdict', 'met', '--note', 'ok'], '[ ] x');
  assert.ok(!r.ok && /--root and --line/.test(r.err), '--root with --line refuses: ' + r.err);
  assert.strictEqual(fs.readFileSync(path.join(full, 'dod.md'), 'utf8'), '- [ ] x\n', 'dod.md unchanged');
});

// One real `scope.js` process whose stdin is a pipe nobody writes to or closes, so a verb that reads it first never
// exits. The case waits for the exit itself; the ceiling only turns that hang into a failure.
const withOpenStdin = (argv) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scopePath, ...argv], { cwd: fileDir, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    const ceiling = setTimeout(() => child.kill('SIGKILL'), SPAWN_CEILING_MS);
    child.on('error', reject);
    child.on('close', (status, signal) => {
      clearTimeout(ceiling);
      child.stdin.destroy();
      if (signal) reject(new Error(`${argv.join(' ')}: still running at the ceiling, stdin open (${signal})`));
      else resolve({ status, out, err });
    });
  });

test('dod-line: with no argument it prints its own help on stderr and exits 2 while stdin is still open.', async () => {
  const res = await withOpenStdin(['dod-line']);
  assert.strictEqual(res.status, 2, res.err);
  assert.strictEqual(res.out, '');
  assert.strictEqual(res.err, require('../plugin/lib/usage.js').helpText('dod-line') + '\n');
});

test('dod-line: --prefix-file edits the one line whose criterion begins with its text, on stdin, with --line, and with --root.', () => {
  const prefix = writeTag('the   widget\n');
  const note = writeTag('seen');
  const args = ['dod-line', '--prefix-file', prefix, '--verdict', 'met', '--note-file', note];
  const body = '- [ ] the widget renders — 01\n- [ ] the gadget spins — 02';
  r = rawCall(args, body);
  assert.strictEqual(r.out, '- [x] the widget renders — 01 — met: seen\n- [ ] the gadget spins — 02', r.err);
  r = rawCall([...args, '--line'], '[ ] the widget renders — 01');
  assert.strictEqual(r.out, '[x] the widget renders — 01 — met: seen', r.err);

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dod-line-root-'));
  made.push(root);
  fs.writeFileSync(path.join(root, 'dod.md'), body + '\n');
  r = rawCall([...args, '--root', root]);
  assert.ok(r.ok, r.err);
  assert.strictEqual(r.out, '');
  assert.strictEqual(fs.readFileSync(path.join(root, 'dod.md'), 'utf8'), '- [x] the widget renders — 01 — met: seen\n- [ ] the gadget spins — 02\n');

  r = rawCall([...args, '--match-file', prefix], body);
  assert.ok(!r.ok && /--match-file.*--prefix-file|--prefix-file.*--match-file/.test(r.err), 'both forms refuse: ' + r.err);
  r = rawCall(['dod-line', '--verdict', 'met', '--note-file', note], body);
  assert.ok(!r.ok && r.err.includes('--prefix-file'), 'neither form refuses naming both: ' + r.err);
});

test('dod-line: a beginning that fits several lines is refused naming each, control characters removed, and nothing is written; a line with two readings counts once.', () => {
  const note = writeTag('seen');
  const args = ['dod-line', '--prefix-file', writeTag('the widget'), '--verdict', 'met', '--note-file', note];
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dod-line-several-'));
  made.push(root);
  const body = '- [ ] the widget renders — 01\n- [ ] the \u001b[31mgadget spins\n- [ ] the widget \u001b[31mspins — 02\n';
  fs.writeFileSync(path.join(root, 'dod.md'), body);
  r = rawCall([...args, '--root', root]);
  assert.ok(!r.ok, 'two lines fit');
  assert.ok(r.err.startsWith('2 checklist lines'), r.err);
  assert.ok(r.err.includes('\n  - [ ] the widget renders — 01\n  - [ ] the widget spins — 02'), r.err);
  assert.ok(!r.err.includes('\u001b'), r.err);
  assert.strictEqual(fs.readFileSync(path.join(root, 'dod.md'), 'utf8'), body);

  r = rawCall(['dod-line', '--prefix-file', writeTag('Retries'), '--verdict', 'met', '--note-file', note], '- [ ] Retries capped — 3');
  assert.strictEqual(r.out, '- [x] Retries capped — 3 — met: seen', r.err);
});

test('dod-line: an empty or whitespace-only --match-file, --prefix-file, or --note-file is refused in every mode.', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dod-line-empty-'));
  made.push(root);
  const body = '- [ ] the widget renders';
  fs.writeFileSync(path.join(root, 'dod.md'), body);
  const good = writeTag('the widget renders');
  for (const blank of ['', '\n', '   \n', ' \t ', 'met:  ']) {
    const file = writeTag(blank);
    const calls = [['--match-file', good, '--note-file', file]];
    if (blank !== 'met:  ') calls.push(['--match-file', file, '--note-file', good], ['--prefix-file', file, '--note-file', good]);
    for (const files of calls) {
      for (const mode of [[], ['--line'], ['--root', root]]) {
        r = rawCall(['dod-line', ...files, '--verdict', 'met', ...mode], body);
        const label = `${JSON.stringify(blank)} ${files[0]} ${files[1] === file ? '' : files[2]} ${mode[0] || 'body'}`;
        assert.ok(!r.ok, label);
        assert.strictEqual(r.out, '', label);
      }
    }
  }
  assert.strictEqual(fs.readFileSync(path.join(root, 'dod.md'), 'utf8'), body);
});

test('dod-line: a refusal for no match names the line with the longest common beginning, the first of equal ones, and none where the body has no checklist line.', () => {
  const note = writeTag('seen');
  const refusal = (flag, text, body) => {
    const res = rawCall(['dod-line', flag, writeTag(text), '--verdict', 'met', '--note-file', note], body);
    assert.ok(!res.ok, text);
    assert.strictEqual(res.out, '', text);
    return res.err;
  };
  const body = [
    '```',
    '- [ ] the widget renders at once',
    '```',
    '- [ ] the gadget spins — 01',
    '- [ ]  the   widget renders\u001b[31m — 02',
    '- [ ] the widget rotates — 03',
  ].join('\n');
  // --match-file stays exact: a beginning is no match.
  let err = refusal('--match-file', 'the widget ren', body);
  assert.ok(err.endsWith('\nnearest line: - [ ] the widget renders — 02'), err);
  err = refusal('--match-file', 'the widget r', body);
  assert.ok(err.endsWith('\nnearest line: - [ ] the widget renders — 02'), 'the first of equal ones: ' + err);
  err = refusal('--prefix-file', 'the   widget rotates twice', body);
  assert.ok(err.endsWith('\nnearest line: - [ ] the widget rotates — 03'), err);
  err = refusal('--match-file', 'anything', '# No checklist here\n\ntext');
  assert.ok(!err.includes('nearest'), err);
});

test('dod-line: a success names the changed line, its criterion and new verdict, on stderr, and stdout holds the body alone.', () => {
  const note = writeTag('seen');
  const run = (args, input) =>
    spawnDecided(process.execPath, [scopePath, 'dod-line', ...args, '--note-file', note], { cwd: fileDir, input, encoding: 'utf8' }, 'dod-line success');
  const prefix = ['--prefix-file', writeTag('the widget'), '--verdict', 'not-met'];
  const line = '- [ ] the widget \u001b[31mrenders — 01';
  const named = 'dod-line: not met: the widget renders\n';
  let res = run(prefix, line + '\n');
  assert.strictEqual(res.status, 0, res.stderr);
  assert.strictEqual(res.stdout, line + ' — not met: seen\n');
  assert.strictEqual(res.stderr, named);
  res = run([...prefix, '--line'], line);
  assert.strictEqual(res.stderr, named);
  assert.strictEqual(res.stdout, line + ' — not met: seen\n');

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dod-line-named-'));
  made.push(root);
  fs.writeFileSync(path.join(root, 'dod.md'), line + '\n');
  res = run([...prefix, '--root', root]);
  assert.strictEqual(res.status, 0, res.stderr);
  assert.strictEqual(res.stdout, '');
  assert.strictEqual(res.stderr, named);
});

test('dod-line: every argument error and unreadable option file is refused with exit 1 while stdin is still open.', async () => {
  const ok = writeTag('x');
  const gone = path.join(fileDir, 'no-such-file');
  const full = ['--match-file', ok, '--verdict', 'met', '--note-file', ok];
  const cases = [
    [['--match-file', ok, '--verdict', 'met'], '--note-file'],
    [['--verdict', 'met', '--note-file', ok], '--match-file'],
    [['--match-file', ok, '--note-file', ok], '--verdict'],
    [['--match-file', gone, '--verdict', 'met', '--note-file', ok], gone],
    [['--match-file', ok, '--verdict', 'met', '--note-file', gone], gone],
    [['--prefix-file', gone, '--verdict', 'met', '--note-file', ok], gone],
    [[...full, '--tag-file', gone], gone],
    [[...full, '--bogus'], '--bogus'],
    [[...full, '--component', 'API'], '--tag-file'],
    [[...full, '--match-file', ok], 'given twice'],
    [['--match-file'], 'needs a value'],
  ];
  for (const [args, named] of cases) {
    const res = await withOpenStdin(['dod-line', ...args]);
    assert.strictEqual(res.status, 1, `${args.join(' ')}: ${res.err}`);
    assert.strictEqual(res.out, '', args.join(' '));
    assert.ok(res.err.includes(named), `${args.join(' ')} names ${named}: ${res.err}`);
  }
});
