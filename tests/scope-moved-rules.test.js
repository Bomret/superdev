'use strict';

// Suite for plugin/scripts/scope.js's `moved-rules` verb: the rules a store document still carries in full under the name of a
// seed's rule stub, listed, and replaced by the producer form (ADR 0339, INV-0262, INV-0263). The verb only reads, so every
// case writes its own fixture files into one shared temporary directory under a name of its own.

const { test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { call } = require('./scope-setup');

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-moved-rules-')));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const put = (name, lines) => {
  const file = path.join(dir, name);
  fs.writeFileSync(file, Array.isArray(lines) ? lines.join('\n') : lines);
  return file;
};
const moved = (seed, doc, ...rest) => call(['moved-rules', seed, doc, ...rest], '', dir);

// A seed holding stubs under two sections that share a name, a nested stub, a pair stub, a paragraph-lead stub, and a rule
// that keeps its backend text.
const SEED = [
  '# Slice store: Fixture',
  '',
  '## Scope anchor',
  '',
  "- **Recognise one.** `plan-contract.md`'s `### Recognise a scope anchor`.",
  '- **Read a slice:** `gh issue view <n> --json body`.',
  '- **Edit an issue\'s body:** read the body into a file, build the new one, and edit by path.',
  "  **The read-back.** `plan-contract.md`'s `### The body-edit read-back`.",
  "- **Comment on it** and **Close it:** `store-records.md`'s `### Comment and close`.",
  '',
  '## Triage record',
  '',
  "- **Create it:** `store-records.md`'s `### Create a triage record`.",
  '',
  '## Intent record',
  '',
  "- **Create it:** `store-records.md`'s `### Create an intent record`.",
  '',
  '## Status workflow (labels only)',
  '',
  "**Lite execution tier** `plan-contract.md`'s `### The lite tier's status`.",
  '',
];
const seed = put('seed.md', SEED);

// A store document carrying every one of those rules in full.
const DOC = [
  '# Slice store: GitHub Issues',
  '',
  '## Scope anchor',
  '',
  "- **Recognise one.** An issue's parent is the `parent` field, and a `null` `parent` marks a root.",
  '  A root that carries a type label is a scope anchor.',
  '- **Read a slice:** `gh issue view <n> --repo o/r --json body`.',
  "- **Edit an issue's body:** read the body into a file, build the new one, and edit by path.",
  '  **The read-back.** Once the edit returned, read the issue again',
  '  and judge the edit landed.',
  '  - a nested bullet of the read-back',
  '- **Comment on it** and **Close it:** comment, then close, as the triage calls do.',
  '',
  '## Triage record',
  '',
  '- **Create it:** `gh issue create --label triage`, unassigned.',
  '',
  '## Intent record',
  '',
  '- **Create it:** `gh issue create --label intent`, unassigned.',
  '',
  '## Status workflow (GitHub has open/closed + labels)',
  '',
  '**Lite execution tier** (`scope.js tier` prints `tier: lite`) skips `in-review` for every slice.',
  '',
];
const doc = put('doc.md', DOC);

// Every moved rule name the contracts claim, each with the one heading that claims it (INV-0262).
const CLAIMS = [
  ["No file, no `issue-tracker` key, or no `assignee`", 'assignee.md', 'Resolving the assignee'],
  ['Create only new records; never edit, close, or delete a merged slice', 'plan-authoring.md', 'Merged slices are immutable'],
  ["Amend the epic's own body, the one sanctioned edit", 'plan-authoring.md', 'The one sanctioned amend'],
  ["Amend the Epic's own description, the one sanctioned edit", 'plan-authoring.md', 'The one sanctioned amend'],
  ['Recognise a legacy anchor', 'plan-contract.md', 'A legacy anchor'],
  ['Ambiguous', 'plan-contract.md', 'Ambiguous anchors'],
  ['Tell an anchor that is itself a slice', 'plan-contract.md', 'An anchor that is itself a slice'],
  ['Recognise an orphaned slice', 'plan-contract.md', 'An orphaned slice'],
  ["Read an anchor's scope name", 'plan-contract.md', "Reading an anchor's scope name"],
  ["Read an anchor's Absorbs line", 'plan-contract.md', 'Reading the Absorbs line'],
  ["Read an anchor's Intent line", 'plan-contract.md', 'Reading the Intent line'],
  ["Read an anchor's deploy line", 'plan-contract.md', 'Reading the deploy line'],
  ['Resolve a reference', 'plan-contract.md', 'Resolving a reference'],
  ['The read-back', 'plan-contract.md', 'The body-edit read-back'],
  ['Lite execution tier', 'plan-contract.md', 'The execution tier'],
  ["The feature's own anchor", 'plan-contract.md', "The feature's own anchor as a blocker"],
  ['The section is machine-owned', 'plan-contract.md', 'The machine-owned section'],
  ['List the slices beneath it', 'plan-contract.md', 'The slices beneath an anchor'],
  ['The Scope line', 'plan-contract.md', 'Writing anchor lines'],
];

const references = path.join(__dirname, '..', 'plugin', 'references');
const claimedInContracts = () => fs.readdirSync(references).filter((f) => f.endsWith('.md')).flatMap((file) => {
  let heading = null;
  return fs.readFileSync(path.join(references, file), 'utf8').split(/\r?\n/).flatMap((line) => {
    if (line.startsWith('### ')) heading = line.slice(4);
    const m = /^\*\*Moved rule name:\*\* (.+)$/.exec(line);
    return m ? [[m[1], file, heading]] : [];
  });
});

test('Every moved rule name is claimed by exactly one contract heading.', () => {
  assert.deepStrictEqual(claimedInContracts().sort(), [...CLAIMS].sort());
});

test('The list form prints one moved line per rule the document carries in full under a stub\'s name, keyed by section and name.', () => {
  const r = moved(seed, doc);
  assert.equal(r.ok, true, r.err);
  assert.equal(
    r.out,
    [
      'moved Scope anchor :: Recognise one',
      'moved Scope anchor :: The read-back',
      'moved Scope anchor :: Comment on it and Close it',
      'moved Triage record :: Create it',
      'moved Intent record :: Create it',
      'moved Status workflow :: Lite execution tier',
    ].join('\n'),
  );
});

test('A rule a Seed deviations bullet names prints as recorded, also when the bullet wraps the name in backticks.', () => {
  const d = put('deviated.md', [
    ...DOC,
    '## Seed deviations',
    '',
    '- Seed deviation: `Recognise one` — this repository reads the parent its own way (2026-12-18)',
    '- Seed deviation: "The read-back" — this repository compares bytes',
    '  on purpose (2026-12-18)',
    '',
  ]);
  const r = moved(seed, d);
  assert.equal(r.ok, true, r.err);
  const lines = r.out.split('\n');
  assert.ok(lines.includes('recorded Scope anchor :: Recognise one'), r.out);
  assert.ok(lines.includes('recorded Scope anchor :: The read-back'), r.out);
  assert.ok(lines.includes('moved Triage record :: Create it'), r.out);
});

test('A Seed deviations bullet naming a rule in emphasis, or as one item of a comma or parenthesis list, records it.', () => {
  const d = put('deviated-forms.md', [
    ...DOC,
    '## Seed deviations',
    '',
    '- Seed deviation: *Recognise one* — this repository reads the parent its own way (2026-12-18)',
    '- Seed deviation: the read rules (_The read-back_, **Read a slice**, `Create it`) — kept in full (2026-12-18)',
    '- Seed deviation: Comment on it and Close it — kept in full (2026-12-18)',
    '',
  ]);
  const r = moved(seed, d);
  assert.equal(r.ok, true, r.err);
  const lines = r.out.split('\n');
  assert.ok(lines.includes('recorded Scope anchor :: Recognise one'), r.out);
  assert.ok(lines.includes('recorded Scope anchor :: The read-back'), r.out);
  assert.ok(lines.includes('recorded Triage record :: Create it'), r.out);
  assert.ok(lines.includes('recorded Scope anchor :: Comment on it and Close it'), r.out);
});

test('A Seed deviations bullet records a rule whose name holds an apostrophe, backticks, or a comma.', () => {
  const s = put('seed-names.md', [
    '# Slice store: Fixture',
    '',
    '## Scope anchor',
    '',
    "- **Read an anchor's deploy line:** `plan-contract.md`'s `### Read the deploy line`.",
    "- **No file, no `issue-tracker` key, or no `assignee`:** `assignee.md`'s `### No assignee`.",
    "- **Name one, name two:** `assignee.md`'s `### Two names`.",
    '',
  ]);
  const d = put('doc-names.md', [
    '# Slice store: GitHub Issues',
    '',
    '## Scope anchor',
    '',
    "- **Read an anchor's deploy line:** the `Deploy:` line of the body.",
    '- **No file, no `issue-tracker` key, or no `assignee`:** the claim is skipped.',
    '- **Name one, name two:** both are read.',
    '',
    '## Seed deviations',
    '',
    "- Seed deviation: Read an anchor's deploy line — kept in full (2026-12-18)",
    '- Seed deviation: No file, no `issue-tracker` key, or no `assignee` — kept in full (2026-12-18)',
    '- Seed deviation: Name one, name two — kept in full (2026-12-18)',
    '',
  ]);
  const r = moved(s, d);
  assert.equal(r.ok, true, r.err);
  assert.equal(
    r.out,
    [
      "recorded Scope anchor :: Read an anchor's deploy line",
      'recorded Scope anchor :: No file, no `issue-tracker` key, or no `assignee`',
      'recorded Scope anchor :: Name one, name two',
    ].join('\n'),
  );
});

test('--apply refuses a key that two rules of one section carry, printing nothing.', () => {
  const twice = put('twice.md', DOC.flatMap((l) => (l.startsWith('- **Create it:** `gh issue create --label triage`')
    ? [l, '- **Create it:** a second rule under the same name.'] : [l])));
  const r = moved(seed, twice, '--apply', 'Triage record :: Create it');
  assert.equal(r.ok, false);
  assert.equal(r.out, '');
  assert.match(r.err, /two rules/);
});

test('A document that already carries the stubs prints none, with CRLF line ends or a stub rewrapped over two lines.', () => {
  const stubbed = SEED.map((l) => l.replace('# Slice store: Fixture', '# Slice store: GitHub Issues'));
  stubbed.splice(stubbed.indexOf("- **Recognise one.** `plan-contract.md`'s `### Recognise a scope anchor`."), 1,
    "- **Recognise one.** `plan-contract.md`'s",
    '  `### Recognise a scope anchor`.   ');
  const d = put('stubbed.md', stubbed.join('\r\n'));
  const r = moved(seed, d);
  assert.equal(r.ok, true, r.err);
  assert.equal(r.out, 'none');
});

test('A seed with no stubs, such as a code-management seed, prints none for any document.', () => {
  const plain = put('plain-seed.md', ['# Code host: Fixture', '', '## Push', '', '- **Push the branch:** `git push`.', '']);
  const r = moved(plain, doc);
  assert.equal(r.ok, true, r.err);
  assert.equal(r.out, 'none');
});

test('A name under two sections pairs with its own section\'s stub, and --apply of one key leaves the other section unchanged.', () => {
  const r = moved(seed, doc, '--apply', 'Triage record :: Create it');
  assert.equal(r.ok, true, r.err);
  const expected = DOC.slice();
  expected[expected.indexOf('- **Create it:** `gh issue create --label triage`, unassigned.')] =
    "- **Create it:** `store-records.md`'s `### Create a triage record`.";
  assert.equal(r.out, expected.join('\n'));
});

test('A renamed document section pairs with the seed section sharing the most rule names, and a tie pairs nothing.', () => {
  const renamed = put('renamed.md', DOC.map((l) => (l === '## Scope anchor' ? '## The anchor' : l)));
  assert.ok(moved(seed, renamed).out.split('\n').includes('moved Scope anchor :: Recognise one'));
  const tieSeed = put('tie-seed.md', [
    '## One', '', "- **Shared:** `a.md`'s `### A`.", '', '## Two', '', "- **Shared:** `b.md`'s `### B`.", '',
  ]);
  const tieDoc = put('tie-doc.md', ['## Other', '', '- **Shared:** the full rule.', '']);
  assert.equal(moved(tieSeed, tieDoc).out, 'none');
});

test('A mid-line bold lead and a wrapped inline citation are no rule, and a pair lists as one key.', () => {
  const s = put('mid-seed.md', [
    '## Run state', '', "- **Best-effort:** `plan-contract.md`'s `### Best-effort run state`.",
    "- **Read a slice:** `plan-contract.md`'s `### Read a slice`.", '',
  ]);
  const d = put('mid-doc.md', [
    '## Run state', '',
    '- **Write:** the anchor body, through a fold. **Best-effort:** a failed write is reported once.',
    '  It reads the body through',
    '  **Read a slice**, which the store names.',
    '',
  ]);
  assert.equal(moved(s, d).out, 'none');
  assert.ok(moved(seed, doc).out.split('\n').includes('moved Scope anchor :: Comment on it and Close it'));
});

test('A bold name inside a fenced block is no rule and pairs nothing.', () => {
  const d = put('fenced.md', ['## Triage record', '', '```md', '- **Create it:** a shown example.', '```', '']);
  assert.equal(moved(seed, d).out, 'none');
});

test('A moved nested rule is replaced in place, its parent bullet and siblings unchanged.', () => {
  const r = moved(seed, doc, '--apply', 'Scope anchor :: The read-back');
  assert.equal(r.ok, true, r.err);
  const expected = DOC.slice();
  const at = expected.indexOf('  **The read-back.** Once the edit returned, read the issue again');
  expected.splice(at, 3, "  **The read-back.** `plan-contract.md`'s `### The body-edit read-back`.");
  assert.equal(r.out, expected.join('\n'));
});

test('The producer keeps every other byte, CRLF included, and its output lists none of the replaced rules again.', () => {
  const crlf = put('crlf.md', DOC.join('\r\n'));
  const keys = ['Scope anchor :: Recognise one', 'Status workflow :: Lite execution tier'];
  const r = moved(seed, crlf, '--apply', ...keys);
  assert.equal(r.ok, true, r.err);
  const expected = DOC.slice();
  const at = expected.indexOf("- **Recognise one.** An issue's parent is the `parent` field, and a `null` `parent` marks a root.");
  expected.splice(at, 2, "- **Recognise one.** `plan-contract.md`'s `### Recognise a scope anchor`.");
  expected[expected.length - 2] = "**Lite execution tier** `plan-contract.md`'s `### The lite tier's status`.";
  assert.equal(r.out, expected.join('\r\n'));
  const again = moved(seed, put('crlf-applied.md', r.out));
  for (const key of keys) assert.equal(again.out.split('\n').includes(`moved ${key}`), false, again.out);
});

test('The producer refuses a recorded rule, a key that is no moved rule, and a missing file, printing nothing.', () => {
  const d = put('deviated-apply.md', [...DOC, '## Seed deviations', '', '- Seed deviation: Create it — kept (2026-12-18)', '']);
  for (const argv of [
    [seed, d, '--apply', 'Triage record :: Create it'],
    [seed, doc, '--apply', 'Scope anchor :: Read a slice'],
    [seed, path.join(dir, 'absent.md'), '--apply', 'Triage record :: Create it'],
  ]) {
    const r = moved(...argv);
    assert.equal(r.ok, false, argv.join(' '));
    assert.equal(r.out, '');
    assert.equal(r.err.includes('\n'), false, 'one line: ' + r.err);
  }
});

test('An empty document, and one with no Seed deviations section, are read without error.', () => {
  assert.equal(moved(seed, put('empty.md', '')).out, 'none');
  assert.equal(moved(seed, doc).ok, true);
});
