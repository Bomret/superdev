'use strict';

// Suite for plugin/scripts/scope.js's `moved-rules` verb: the rules a store document still carries under a
// moved rule name a generic contract claims, listed, and removed by the producer form (ADR 0339, ADR 0348, INV-0262,
// INV-0263). The verb only reads, so every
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
  ["Read an anchor's Repairs line", 'plan-contract.md', 'Reading the Repairs line'],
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

// A seed that states one claimed name itself and holds a second one as a citation of its contract heading.
const seed = put('seed.md', [
  '# Slice store: Fixture',
  '',
  '## Scope anchor',
  '',
  "- **Recognise an orphaned slice.** `plan-contract.md`'s `### An orphaned slice`.",
  '- **Resolve a reference.** `gh issue view <n> --json parent`, this store\'s own way.',
  '- **Read a slice:** `gh issue view <n> --json body`.',
  '',
]);

// A store document that carries claimed rules in full, beside rules no contract claims.
const DOC = [
  '# Slice store: GitHub Issues',
  '',
  '## Scope anchor',
  '',
  "- **Recognise a legacy anchor.** An open root with a `<type>/<slug>` label is legacy.",
  '- **Recognise an orphaned slice.** A slice with no parent belongs to no feature.',
  '- **Resolve a reference.** Follow the parent once.',
  '- **Read a slice:** `gh issue view <n> --repo o/r --json body`.',
  "- **Edit an issue's body:** read the body into a file, build the new one, and edit by path.",
  '  **The read-back.** Once the edit returned, read the issue again',
  '  and judge the edit landed:',
  '  - a nested bullet of the read-back',
  '',
  '  ```sh',
  '  gh issue view <n> --json body',
  '  ```',
  '- **Comment on it:** comment, then close.',
  '',
  '## Status workflow (GitHub has open/closed + labels)',
  '',
  '**Lite execution tier** (`scope.js tier` prints `tier: lite`) skips `in-review` for every slice.',
  '',
  '## Append mode',
  '',
  '- **Create only new records; never edit, close, or delete a merged slice.** Create the new slices alone.',
  '',
];
const doc = put('doc.md', DOC);

test('The list form names every claimed rule the document carries and the seed does not state, keyed by the document\'s section.', () => {
  const r = moved(seed, doc);
  assert.equal(r.ok, true, r.err);
  assert.equal(
    r.out,
    [
      'moved Scope anchor :: Recognise a legacy anchor',
      'moved Scope anchor :: Recognise an orphaned slice',
      'moved Scope anchor :: The read-back',
      'moved Status workflow :: Lite execution tier',
      'moved Append mode :: Create only new records; never edit, close, or delete a merged slice',
    ].join('\n'),
  );
  const renamed = put('renamed.md', DOC.map((l) => (l === '## Scope anchor' ? '## The anchor' : l)));
  assert.ok(moved(seed, renamed).out.split('\n').includes('moved The anchor :: The read-back'));
});

test('The list form reaches every name the contracts claim.', () => {
  const none = put('empty-seed.md', '');
  const d = put('all-names.md', ['## All', '', ...CLAIMS.map(([name]) => `- **${name}.** The rule in full.`), '']);
  assert.equal(moved(none, d).out, CLAIMS.map(([name]) => `moved All :: ${name}`).join('\n'));
});

test('A one-line stub an earlier setup run wrote is listed, with CRLF line ends or wrapped over two lines.', () => {
  const d = put('stubbed.md', [
    '## Scope anchor',
    '',
    "- **Recognise an orphaned slice.** `plan-contract.md`'s `### An orphaned slice`.",
    "- **Recognise a legacy anchor.** `plan-contract.md`'s",
    '  `### A legacy anchor`.',
    '',
  ].join('\r\n'));
  const r = moved(seed, d);
  assert.equal(r.ok, true, r.err);
  assert.equal(r.out, 'moved Scope anchor :: Recognise an orphaned slice\nmoved Scope anchor :: Recognise a legacy anchor');
});

test('A backend\'s own Resolve a reference stays under the Forgejo and Jira seeds and is moved under the GitHub seed.', () => {
  const d = put('resolve.md', ['## Scope anchor', '', '- **Resolve a reference.** Follow the parent once.', '']);
  const real = (backend) => moved(path.join(references, `issue-tracker-${backend}.md`), d);
  for (const backend of ['forgejo', 'jira']) assert.equal(real(backend).out, 'none', backend);
  assert.equal(real('github').out, 'moved Scope anchor :: Resolve a reference');
});

test('A document holding no claimed rule prints none, a mid-line or wrapped citation and a fenced name included.', () => {
  const d = put('no-rule.md', [
    '## Scope anchor',
    '',
    '- **Read a slice:** the body. **The read-back.** follows each edit.',
    '  It reads the body through',
    '  **The read-back**, which the store names.',
    '',
    '```md',
    '- **Recognise an orphaned slice.** a shown example.',
    '```',
    '',
  ]);
  assert.equal(moved(seed, d).out, 'none');
  assert.equal(moved(seed, put('empty.md', '')).out, 'none');
});

test('A rule a Seed deviations bullet names prints as recorded, whatever form the bullet gives the name.', () => {
  const d = put('deviated.md', [
    '## Scope anchor',
    '',
    "- **Read an anchor's deploy line:** the `Deploy:` line of the body.",
    '- **No file, no `issue-tracker` key, or no `assignee`:** the claim is skipped.',
    '- **Recognise a legacy anchor.** in full.',
    '- **Recognise an orphaned slice.** in full.',
    '- **The read-back.** in full.',
    '- **The Scope line** in full.',
    '',
    '## Append mode',
    '',
    '- **Create only new records; never edit, close, or delete a merged slice.** in full.',
    '',
    '## Seed deviations',
    '',
    "- Seed deviation: Read an anchor's deploy line — kept in full (2026-12-18)",
    '- Seed deviation: No file, no `issue-tracker` key, or no `assignee` — kept in full (2026-12-18)',
    '- Seed deviation: *Recognise a legacy anchor* — this repository reads it its own way (2026-12-18)',
    '- Seed deviation: the read rules (_The read-back_, **Recognise an orphaned slice**) — this repository compares bytes',
    '  on purpose (2026-12-18)',
    '- Seed deviation: Create only new records; never edit, close, or delete a merged slice — kept (2026-12-18)',
    '',
  ]);
  const r = moved(seed, d);
  assert.equal(r.ok, true, r.err);
  assert.equal(
    r.out,
    [
      "recorded Scope anchor :: Read an anchor's deploy line",
      'recorded Scope anchor :: No file, no `issue-tracker` key, or no `assignee`',
      'recorded Scope anchor :: Recognise a legacy anchor',
      'recorded Scope anchor :: Recognise an orphaned slice',
      'recorded Scope anchor :: The read-back',
      'moved Scope anchor :: The Scope line',
      'recorded Append mode :: Create only new records; never edit, close, or delete a merged slice',
    ].join('\n'),
  );
});

// DOC without its lines [from, from + count), the producer's expected output.
const without = (lines, first, count) => {
  const at = lines.indexOf(first);
  assert.notEqual(at, -1, first);
  return [...lines.slice(0, at), ...lines.slice(at + count)];
};
const READ_BACK = '  **The read-back.** Once the edit returned, read the issue again';

test('--apply removes the rule\'s whole extent, nested items and fences included, and leaves every other byte.', () => {
  const r = moved(seed, doc, '--apply', 'Scope anchor :: The read-back');
  assert.equal(r.ok, true, r.err);
  assert.equal(r.out, without(DOC, READ_BACK, 7).join('\n'));
});

test('--apply of several keys keeps CRLF line ends, and its output lists none of them again.', () => {
  const crlf = put('crlf.md', DOC.join('\r\n'));
  const keys = ['Scope anchor :: Recognise a legacy anchor', 'Status workflow :: Lite execution tier'];
  const r = moved(seed, crlf, '--apply', ...keys);
  assert.equal(r.ok, true, r.err);
  const expected = without(without(DOC, "- **Recognise a legacy anchor.** An open root with a `<type>/<slug>` label is legacy.", 1),
    '**Lite execution tier** (`scope.js tier` prints `tier: lite`) skips `in-review` for every slice.', 1);
  assert.equal(r.out, expected.join('\r\n'));
  const again = moved(seed, put('crlf-applied.md', r.out));
  for (const key of keys) assert.equal(again.out.split('\n').includes(`moved ${key}`), false, again.out);
});

test('--apply removes a one-line stub.', () => {
  const lines = ['## Scope anchor', '', "- **Recognise an orphaned slice.** `plan-contract.md`'s `### An orphaned slice`.", '- **Read a slice:** the body.', ''];
  const r = moved(seed, put('stub-apply.md', lines), '--apply', 'Scope anchor :: Recognise an orphaned slice');
  assert.equal(r.ok, true, r.err);
  assert.equal(r.out, ['## Scope anchor', '', '- **Read a slice:** the body.', ''].join('\n'));
});

test('--apply refuses a recorded rule, a rule holding one, an unknown key, a key two rules carry, and a missing file, printing nothing.', () => {
  const recorded = put('deviated-apply.md', [...DOC, '## Seed deviations', '', '- Seed deviation: The read-back — kept (2026-12-18)', '']);
  const holding = put('holding.md', [
    '## Append mode',
    '',
    '- **Create only new records; never edit, close, or delete a merged slice.** Create alone.',
    '  **The read-back.** Read it again.',
    '',
    '## Seed deviations',
    '',
    '- Seed deviation: The read-back — kept (2026-12-18)',
    '',
  ]);
  const twice = put('twice.md', ['## Scope anchor', '', '- **The read-back.** one.', '- **The read-back.** two.', '']);
  for (const [argv, why] of [
    [[seed, recorded, '--apply', 'Scope anchor :: The read-back'], /recorded/],
    [[seed, holding, '--apply', 'Append mode :: Create only new records; never edit, close, or delete a merged slice'], /recorded/],
    [[seed, doc, '--apply', 'Scope anchor :: Read a slice'], /no moved rule/],
    [[seed, doc, '--apply', 'Scope anchor :: Resolve a reference'], /no moved rule/],
    [[seed, twice, '--apply', 'Scope anchor :: The read-back'], /two rules/],
    [[seed, path.join(dir, 'absent.md'), '--apply', 'Scope anchor :: The read-back'], /readable/],
  ]) {
    const r = moved(...argv);
    assert.equal(r.ok, false, argv.join(' '));
    assert.equal(r.out, '');
    assert.match(r.err, why);
    assert.equal(r.err.includes('\n'), false, 'one line: ' + r.err);
  }
});
