'use strict';

// Selftest suite: the shipped-citations scanner (`scanners/shipped-citations.js`). It reports a pointer to superdev's own
// glossary, a number or file of superdev's own ADRs and invariants, and the known-issues path in every shipped Markdown
// file of the skills, agents, and references trees, `AGENTS.md` excepted. A tree without one is reported missing. It
// passes a mention of the consumer repository's own documents, and an id-format example in its own document and place.
// Run by ./index.js.

const { scanShippedCitations } = require('../scanners');

module.exports = ({ assert, fixture, realRoot }) => {
  const DOC = 'references/x.md';
  const CLEAN = { 'plugin/skills/a/SKILL.md': '# A\n', 'plugin/agents/a.md': '# A\n', 'plugin/references/a.md': '# A\n' };
  const scan = (body, doc = DOC) => scanShippedCitations(fixture({ ...CLEAN, [`plugin/${doc}`]: body }));
  const at = (gaps) => gaps.map((g) => `${g.source}:${g.line} ${g.text}`);

  // Each removed form, and the text its gap reports.
  const REMOVED = [
    ['the **step agent** (CONTEXT.md) of it', '(CONTEXT.md)'],
    ['the **run kind** (`CONTEXT.md`)', '(`CONTEXT.md`)'],
    ['one line (`CONTEXT.md` → **Unread line**):', '(`CONTEXT.md` → **Unread line**)'],
    ['the anchor (CONTEXT.md → *Shared anchor*)', '(CONTEXT.md → *Shared anchor*)'],
    ['a question (CONTEXT.md *Composed question*)', '(CONTEXT.md *Composed question*)'],
    ['a line (`CONTEXT.md` → Unread line)', '(`CONTEXT.md` → Unread line)'],
    ['a scope (`plan-contract.md` → *Feature label*, `CONTEXT.md`)', '(`plan-contract.md` → *Feature label*, `CONTEXT.md`)'],
    ['a label (see `x.md` (part two); CONTEXT.md)', '(see `x.md` (part two); CONTEXT.md)'],
    ['the **Target architecture** (CONTEXT.md, `docs/architecture.md`)', '(CONTEXT.md, `docs/architecture.md`)'],
    ["the driver of `CONTEXT.md`'s **Afk run**", "`CONTEXT.md`'s **Afk run**"],
    ['the poll of `CONTEXT.md` → *Sibling poll*', '`CONTEXT.md` → *Sibling poll*'],
    ['a **Sibling poll** in `CONTEXT.md`', '**Sibling poll** in `CONTEXT.md`'],
    ['- **Shared anchor**, **Child deadline**: `CONTEXT.md`.', '**Child deadline**: `CONTEXT.md`'],
    ['See CONTEXT.md for the term.', 'See CONTEXT.md'],
    ['a scope, as `CONTEXT.md` defines it', 'as `CONTEXT.md` defines'],
    ['the [run kind](../../CONTEXT.md)', '(../../CONTEXT.md)'],
    ["a term of superdev's glossary", "superdev's glossary"],
    ["superdev's glossary (`CONTEXT.md`)", "superdev's glossary", '(`CONTEXT.md`)'],
    ['no ask (ADR 0341).', 'ADR 0341'],
    ['no ask (INV-0093, ADR 0306).', 'INV-0093', 'ADR 0306'],
    ['ADR 0249 states the rule.', 'ADR 0249'],
    ['ADRs 0299 and 0300 hold it', 'ADRs 0299'],
    ['`INV-0093` and INV 0094 hold it', 'INV-0093', 'INV 0094'],
    ['ADR `0107` and invariant 0093', 'ADR `0107', 'invariant 0093'],
    ['[the decision](../../docs/adr/0333-steps.md)', 'docs/adr/0333-steps.md'],
    ['the file `0333-steps.md`', '0333-steps.md'],
    ['a stop (`docs/known-issues.md`, the entry)', 'docs/known-issues.md'],
  ];
  for (const [body, ...texts] of REMOVED) {
    assert.deepEqual(
      at(scan(`# X\n\n${body}\n`)),
      texts.map((t) => `plugin/${DOC}:3 ${t}`),
      `shipped-citations: a removed form fails, naming the file, the line, and the text: ${body}`,
    );
  }

  // A wrapped form is read as one line, and the gap names the line it starts on.
  const WRAPPED = [
    ['It holds (ADR\n0341).', 'ADR 0341'],
    ['> It holds (INV-\n> 0093).', 'INV- 0093'],
    ['The one line (`CONTEXT.md` →\n  **Unread line**) ends it.', '(`CONTEXT.md` → **Unread line**)'],
    ['A **Child\n  deadline**: `CONTEXT.md`.', '**Child deadline**: `CONTEXT.md`'],
    ['It holds (ADR\r\n0341).', 'ADR 0341'],
  ];
  for (const [body, text] of WRAPPED) {
    assert.deepEqual(at(scan(`# X\n\n${body}\n`)), [`plugin/${DOC}:3 ${text}`], `shipped-citations: a wrapped form fails: ${body}`);
  }
  assert.deepEqual(
    at(scan('# X\n\n```\nthe **Afk set** (CONTEXT.md)\nper INV-0225\n```\n')),
    [`plugin/${DOC}:4 (CONTEXT.md)`, `plugin/${DOC}:5 INV-0225`],
    'shipped-citations: a form inside a fence fails',
  );

  // Each kind of mention that means the consumer repository's own documents. The first six stand in the agent bodies.
  const ACCEPTED = [
    "Where the repository's `CONTEXT.md` defines **Prompt concept** (`grep -n '^\\*\\*Prompt concept\\*\\*' CONTEXT.md` prints a line), also read on.",
    '- **Propose `CONTEXT.md` candidates only.** Read `x.md` (``### Glossary → `CONTEXT.md` ``) and apply its filter. Commit no `CONTEXT.md`: `## Report` carries them.',
    '- on a bootstrap dispatch, the `CONTEXT.md` candidates;',
    '- A shape whose term `CONTEXT.md` lacks keeps its name. Leave `CONTEXT.md` unedited: the maintainer confirms it.',
    '- Read `CONTEXT.md`, or the project glossary, and use its vocabulary in names and tests.',
    '- Respect every ADR in the area you touch, and each cited invariant id. Renumber the colliding ADR number.',
    "A name that departs from the repository's glossary (`CONTEXT.md`).",
    'A review in a repository whose glossary\n(`CONTEXT.md`) defines **Prompt concept**.',
    'Write every capture (`CONTEXT.md`, every `docs/adr/` file, `docs/invariants.md`, `docs/architecture.md`).',
    '**The files**: `CONTEXT.md`, `docs/adr/`, and `docs/invariants.md`.',
    "The label is in `CONTEXT.md`'s vocabulary.",
    'A conflict with `CONTEXT.md` → call it out.',
    'Write `docs/adr/NNNN-<slug>.md` and `INV-NNNN`. The known issues of 2026-12-31 stay.',
  ];
  for (const body of ACCEPTED) {
    assert.deepEqual(scan(`# X\n\n${body}\n`), [], `shipped-citations: a consumer mention passes: ${body}`);
  }

  // An id-format example passes in its own document and place alone.
  const MODEL = 'references/domain-modeling.md';
  const TARGET = 'references/target-architecture.md';
  const template = '```\n### INV-0001\n\nClass: architecture\n```\n';
  const cited = 'by its id alone, such as `INV-0042`.\n';
  assert.deepEqual(scan(template, MODEL), [], 'shipped-citations: the register template example passes');
  assert.deepEqual(scan(cited, TARGET), [], 'shipped-citations: the citation example passes');
  assert.deepEqual(at(scan(`${template}\nNo commit (INV-0001).\n`, MODEL)), [`plugin/${MODEL}:7 INV-0001`], 'shipped-citations: an example id cited elsewhere in its document fails');
  assert.deepEqual(at(scan(template)), [`plugin/${DOC}:2 INV-0001`], 'shipped-citations: an example in another document fails');

  // Every tree is read whole, so a new file at any depth needs no entry anywhere.
  for (const doc of ['skills/new/deep/notes.md', 'agents/new/x.md', 'references/new/x.md']) {
    assert.deepEqual(at(scan('# X\n\nno ask (ADR 0341).\n', doc)), [`plugin/${doc}:3 ADR 0341`], `shipped-citations: a removed form in a nested new file fails: ${doc}`);
  }
  for (const doc of ['references/AGENTS.md', 'skills/new/AGENTS.md', 'references/x.js']) {
    assert.deepEqual(scan('no ask (ADR 0341).\n', doc), [], `shipped-citations: a maintainer document and a code file are not read: ${doc}`);
  }

  for (const [tree, file] of [['skills', 'plugin/skills/a/SKILL.md'], ['agents', 'plugin/agents/a.md'], ['references', 'plugin/references/a.md']]) {
    const { [file]: _, ...rest } = CLEAN;
    assert.deepEqual(scanShippedCitations(fixture(rest)), [{ source: tree, missing: true }], `shipped-citations: a missing tree is reported: ${tree}`);
    const unread = fixture({ ...rest, [`plugin/${tree}/AGENTS.md`]: '# A\n' });
    assert.deepEqual(scanShippedCitations(unread), [{ source: tree, missing: true }], `shipped-citations: a tree without a readable file is reported: ${tree}`);
  }

  assert.deepEqual(at(scanShippedCitations(realRoot)), [], 'shipped-citations: the installed instructions of this repository hold no removed form');

  console.log('drift-check selftest (shipped-citations) ok');
};
