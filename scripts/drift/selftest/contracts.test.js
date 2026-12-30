'use strict';

// Selftest suite: the table-driven checks, which run through `lib.js`'s scanContract() over the tables in
// `contracts.js` — change-type, source-sections, and unread-line. Run by ./index.js.

const { scanContract } = require('../lib');
const {
  CHANGE_TYPE_CONTRACTS,
  SOURCE_SECTION_CONTRACTS,
  SPECIALISING_SECTIONS,
  UNREAD_LINE_CONTRACTS,
  specialisingGenericRows,
} = require('../contracts');

module.exports = ({ assert, path, fixture, found }) => {
  // --- change-type: the change-type set the prose lists, the glossary restates, and
  // lib/ledger.js validates is one set ---

  const changeType = (files) => found(scanContract(fixture(files), CHANGE_TYPE_CONTRACTS));
  for (const [rel, body, label] of [
    ['references/scope-mode.md', 'one of `feat`, `fix`, `refactor`, `docs`, `perf`, `test`.\n', 'a prose list that dropped types from the stated set'],
    ['lib/ledger.js', "const CHANGE_TYPES = ['feat', 'fix'];\n", 'lib/ledger.js narrowing CHANGE_TYPES away from the stated set'],
    ['CONTEXT.md', '**Change type** — one of `feat`, `fix`, or `docs`.\n', 'a glossary entry that drifted from the owned set'],
  ]) {
    const gaps = changeType({ [rel]: body });
    assert.equal(gaps.length, 1, `flags ${label}`);
    assert.equal(gaps[0].source, path.join(...rel.split('/')), `names ${rel}`);
  }
  // Each copy in its own frame: an extra type at either end, or a missing one, fails; a re-wrap at every comma passes.
  const q = (t) => `\`${t}\``;
  const sq = (t) => `'${t}'`;
  const copies = [
    ['references/scope-mode.md', (ts) => `one of ${ts.map(q).join(', ')}.\n`],
    ['CONTEXT.md', (ts) => `the codebase: ${ts.slice(0, -1).map(q).join(', ')}, or ${q(ts[ts.length - 1])}.\n`],
    ['lib/ledger.js', (ts) => `const CHANGE_TYPES = [${ts.map(sq).join(', ')}];\n`],
  ];
  const types = ['feat', 'fix', 'refactor', 'docs', 'perf', 'test', 'build', 'ci', 'chore', 'style', 'revert'];
  for (const [rel, frame] of copies) {
    assert.equal(changeType({ [rel]: frame(types) }).length, 0, `${rel}: the exact set passes`);
    assert.equal(changeType({ [rel]: frame(types).replace(/, /g, ',\n') }).length, 0, `${rel}: a re-wrap after every comma passes`);
    assert.equal(changeType({ [rel]: frame(types).replace(/ /g, '\n') }).length, 0, `${rel}: a re-wrap at every space, after \`of\` and around \`=\` included, passes`);
    assert.equal(changeType({ [rel]: frame([...types, 'wip']) }).length, 1, `${rel}: a type appended after revert fails`);
    assert.equal(changeType({ [rel]: frame(['wip', ...types]) }).length, 1, `${rel}: a type inserted before feat fails`);
    assert.equal(changeType({ [rel]: frame(types.filter((t) => t !== 'perf')) }).length, 1, `${rel}: a removed type fails`);
  }

  // --- source-sections: each canonical reference still carries the sections its readers are sent to ---

  // every `##` heading of controlled-prose.md, in its order: one list feeds the fixture and its removal rows
  const controlledProseHeadings = [
    'Scope',
    'Modes',
    'Words',
    'Verbs',
    'Sentences',
    'Definitions',
    'Procedures (strict mode)',
    'Descriptive text (relaxed mode)',
    'Safety and error text (strict mode)',
    'Headings, lists, tables, and references',
    'Punctuation',
    'How to count words',
    'Declare per language',
    'Self-check',
  ];
  const sourceSectionBodies = {
    'references/plan-contract.md':
      '# Plan contract\n\n## Fields\n\n' +
      '## Slice lifecycle & status\n\n## Scope anchor\n\n## Release\n\n' +
      '## Run state\n\n## Definition of Done ticks\n\n## Scope name\n\n## Feature label\n',
    'references/assignee.md': '# Assignee\n\n## Assignee\n',
    'references/plan-authoring.md': '# Plan authoring\n\n## Epic visuals (optional, epic-only)\n\n## Append mode\n',
    'references/store-records.md': '# Store records\n\n## Triage record\n\n## Intent record\n',
    'references/test-selection.md': '# Test selection\n\n## The two commands\n\n## Fallback to the full command\n',
    'references/content-types.md': '# Content types\n\n## The four types\n\n## The conceptual layer\n',
    'references/controlled-prose.md': `# Controlled prose\n\n${controlledProseHeadings.map((h) => `## ${h}\n`).join('\n')}`,
    'references/review-checklist.md': '# Review checklist\n\n## Anti-patterns\n\n## Vulnerability classes\n',
    'references/review-design-lenses.md': '# Review design lenses\n\n## Reuse audit\n\n## Consistency\n',
    'references/prompt-concept-overlap.md': '# Prompt-concept overlap\n\n## Prompt-concept overlap\n',
    'references/prompt-prose-form.md': '# Prompt-prose form\n\n## Prompt-prose form\n',
    'references/scope-branch.md': '# Scope branch work\n\n## Pushing the scope branch\n',
    'references/commit-messages.md':
      '# Commit messages\n\n## Reading the rule\n\n## Composing a message\n\n## The message file\n\n' +
      '## A refused commit or merge\n',
    'references/code-management-github.md': '# Code management (GitHub)\n\n## Commit messages\n',
    'references/code-management-forgejo.md': '# Code management (Forgejo)\n\n## Commit messages\n',
    // the real body carries the output sections inside its fenced template
    'agents/final-reviewer.md':
      '## Scope dispatch\n\n### Judge every criterion\n\n```\n### Criteria\n\n### Ceiling\n\n```\n',
    'agents/slice-reviewer.md': '## Inherited failures\n',
    'agents/implementer.md': '## Documentation\n',
    'agents/doc-reader.md': '## Pass 1: cold read\n',
  };
  assert.equal(scanContract(fixture(sourceSectionBodies), SOURCE_SECTION_CONTRACTS).length, 0, 'every canonical reference and every cited agent body intact yields zero gaps');

  const pinnedHeadings = [
    ['references/plan-contract.md', '## Fields\n\n'],
    ['references/plan-authoring.md', '## Epic visuals (optional, epic-only)\n\n'],
    ['references/plan-contract.md', '## Slice lifecycle & status\n\n'],
    ['references/plan-authoring.md', '## Append mode\n'],
    ['references/plan-contract.md', '## Scope anchor\n\n'],
    ['references/plan-contract.md', '## Release\n\n'],
    ['references/plan-contract.md', '## Run state\n\n'],
    ['references/plan-contract.md', '## Definition of Done ticks\n\n'],
    ['references/store-records.md', '## Triage record\n\n'],
    ['references/store-records.md', '## Intent record\n'],
    ['references/assignee.md', '## Assignee\n'],
    ['references/plan-contract.md', '## Scope name\n\n'],
    ['references/plan-contract.md', '## Feature label\n'],
    ['references/test-selection.md', '## The two commands\n\n'],
    ['references/test-selection.md', '## Fallback to the full command\n'],
    ['references/content-types.md', '## The four types\n\n'],
    ['references/content-types.md', '## The conceptual layer\n'],
    ...controlledProseHeadings.map((h) => ['references/controlled-prose.md', `## ${h}\n`]),
    ['references/review-checklist.md', '## Anti-patterns\n\n'],
    ['references/review-checklist.md', '## Vulnerability classes\n'],
    ['references/review-design-lenses.md', '## Reuse audit\n\n'],
    ['references/review-design-lenses.md', '## Consistency\n'],
    ['references/prompt-concept-overlap.md', '## Prompt-concept overlap\n'],
    ['references/prompt-prose-form.md', '## Prompt-prose form\n'],
    ['references/scope-branch.md', '## Pushing the scope branch\n'],
    ['references/commit-messages.md', '## Reading the rule\n\n'],
    ['references/commit-messages.md', '## Composing a message\n\n'],
    ['references/commit-messages.md', '## The message file\n\n'],
    ['references/commit-messages.md', '## A refused commit or merge\n'],
    ['references/code-management-github.md', '## Commit messages\n'],
    ['references/code-management-forgejo.md', '## Commit messages\n'],
    ['agents/final-reviewer.md', '### Judge every criterion\n\n'],
    ['agents/final-reviewer.md', '### Criteria\n\n'],
    ['agents/final-reviewer.md', '### Ceiling\n\n'],
    ['agents/slice-reviewer.md', '## Inherited failures\n'],
    ['agents/implementer.md', '## Documentation\n'],
    ['agents/doc-reader.md', '## Pass 1: cold read\n'],
  ];
  // the exact-set row of controlled-prose.md fails on an added heading, never on a dropped one
  const addedHeadings = [['references/controlled-prose.md', '## Foo\n']];
  assert.equal(pinnedHeadings.length + addedHeadings.length, SOURCE_SECTION_CONTRACTS.length, 'every row in the table has a negative fixture');
  for (const [rel, heading] of pinnedHeadings) {
    const gaps = scanContract(fixture({ ...sourceSectionBodies, [rel]: sourceSectionBodies[rel].replace(heading, '') }), SOURCE_SECTION_CONTRACTS);
    assert.equal(gaps.length, 1, `dropping \`${heading.trim()}\` flags exactly one gap`);
    assert.equal(gaps[0].source, rel, `the gap names ${rel}`);
  }
  for (const [rel, heading] of addedHeadings) {
    const gaps = scanContract(fixture({ ...sourceSectionBodies, [rel]: `${sourceSectionBodies[rel]}\n${heading}` }), SOURCE_SECTION_CONTRACTS);
    assert.equal(gaps.length, 1, `adding \`${heading.trim()}\` flags exactly one gap`);
    assert.equal(gaps[0].source, rel, `the gap names ${rel}`);
  }
  assert.equal(
    scanContract(fixture({ ...sourceSectionBodies, 'references/controlled-prose.md': `${sourceSectionBodies['references/controlled-prose.md']}\n### Foo\n` }), SOURCE_SECTION_CONTRACTS).length,
    0,
    'an added `###` heading under a pinned section stays clean',
  );
  assert.equal(
    scanContract(fixture({ ...sourceSectionBodies, 'references/controlled-prose.md': sourceSectionBodies['references/controlled-prose.md'].replace(/\n/g, '\r\n') }), SOURCE_SECTION_CONTRACTS).length,
    0,
    'a CRLF controlled-prose.md with every pinned heading stays clean',
  );
  assert.equal(
    scanContract(fixture({ ...sourceSectionBodies, 'references/test-selection.md': '# Test selection\n' }), SOURCE_SECTION_CONTRACTS).length,
    2,
    'a reference gutted to its title alone fails every row pinned to it',
  );

  // the generic-side rows are derived from SPECIALISING_SECTIONS: one name added yields its row
  const derivedForNewMember = specialisingGenericRows([...SPECIALISING_SECTIONS, 'Provisional shape']);
  assert.equal(derivedForNewMember.length, SPECIALISING_SECTIONS.length + 1, 'one name added to the list yields exactly one more row');
  const newMemberRow = derivedForNewMember[derivedForNewMember.length - 1];
  assert.equal(newMemberRow[0], path.join('references', 'plan-contract.md'), 'the derived row pins the generic document');
  assert.match('# c\n\n## Provisional shape\n', newMemberRow[1], "the derived row matches the new member's own heading");
  assert.match(newMemberRow[2], /Provisional shape/, 'the derived row names the new member in its expectation');

  // --- unread-line: each variable-size reader carries its report's `Unread:` line in line form ---

  const unreadFormat = '`Unread: none` or `Unread: <path>, <path>, …`\n';
  const unreadMention = 'End every report with exactly one `Unread:` line, its last line.\n\n';
  const unreadBodies = {
    'agents/final-reviewer.md': `### Output and verdict\n\n${unreadMention}\`\`\`\n### Assessment\nReasoning: [1–2 sentences]\nUnread: [none | <path>, <path>, …]\n\`\`\`\n`,
    'agents/test-reviewer.md': `## Report\n\n${unreadMention}\`\`\`\nUnread: [none | <path>, <path>, …]\n\`\`\`\n`,
    'agents/doc-reader.md': `### The Unread line\n\n${unreadMention}${unreadFormat}`,
    'agents/test-auditor.md': `## Format\n\n${unreadMention}${unreadFormat}`,
    'agents/test-gap-auditor.md': `## Format\n\n${unreadMention}${unreadFormat}`,
  };
  const unreadLines = {
    'agents/final-reviewer.md': 'Unread: [none | <path>, <path>, …]\n',
    'agents/test-reviewer.md': 'Unread: [none | <path>, <path>, …]\n',
    'agents/doc-reader.md': unreadFormat,
    'agents/test-auditor.md': unreadFormat,
    'agents/test-gap-auditor.md': unreadFormat,
  };
  assert.equal(scanContract(fixture(unreadBodies), UNREAD_LINE_CONTRACTS).length, 0, 'every reader carrying its Unread line yields zero gaps');
  assert.equal(Object.keys(unreadLines).length, UNREAD_LINE_CONTRACTS.length, 'every row in the table has a negative fixture');
  for (const [rel, line] of Object.entries(unreadLines)) {
    const gaps = scanContract(fixture({ ...unreadBodies, [rel]: unreadBodies[rel].replace(line, '') }), UNREAD_LINE_CONTRACTS);
    assert.equal(gaps.length, 1, `dropping ${rel}'s Unread line, its prose mention left in place, flags exactly one gap`);
    assert.equal(gaps[0].source, rel, `the gap names ${rel}`);
    assert.match(gaps[0].expectation, /\/superdev:(review|document|review-tests)\b/, `the gap for ${rel} names the surface that relays the line`);
  }
  assert.equal(
    scanContract(fixture({ ...unreadBodies, 'agents/doc-reader.md': 'End every report with exactly one\n`Unread:` line, its last line.\n' }), UNREAD_LINE_CONTRACTS).length,
    1,
    'a prose mention wrapped to the start of a line is no Unread line',
  );
  assert.equal(
    scanContract(fixture({ ...unreadBodies, 'agents/test-auditor.md': `## Format\n\n${unreadMention}\`\`\`\n${unreadFormat}\`\`\`\n` }), UNREAD_LINE_CONTRACTS).length,
    1,
    'a format line shown only inside a fenced example does not satisfy an unfenced row',
  );

  // --- scanContract(): a clause the table spells with single spaces is met across a line break, and a
  // document the table names that is not there is a missing-document gap ---

  const wrapTable = [['skills/x/SKILL.md', /the clause this table pins/, 'state the clause']];
  assert.equal(scanContract(fixture({ 'skills/x/SKILL.md': 'the clause this table pins\n' }), wrapTable).length, 0, 'a clause on one line is met');
  assert.equal(scanContract(fixture({ 'skills/x/SKILL.md': 'the clause this\ntable pins\n' }), wrapTable).length, 0, 'the same clause wrapped across a line break is still met');
  assert.equal(scanContract(fixture({ 'skills/x/SKILL.md': 'the clause this table drops\n' }), wrapTable).length, 1, 'a document that does not state the clause is still a gap');
  assert.deepEqual(scanContract(fixture({ 'README.md': 'x\n' }), wrapTable), [{ source: 'skills/x/SKILL.md', missing: true }], 'an absent document is a missing-document gap');
};
