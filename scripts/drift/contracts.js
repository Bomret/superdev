'use strict';

// drift-check contract data: the tables and patterns every check asserts against, and nothing else.
// A `[document, pattern, expectation]` row, or one carrying a fourth element `{ fenced: true }`, is read by
// `lib.js`’s scanContract(); the element lists and lone patterns are read by the bespoke scanners in `scanners/`.

const path = require('node:path');

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The `controlled-prose.md` headings `prompt-prose-form.md` cites as applied or exempt, beside `## Modes` and
// `## Self-check`, which carry rows of their own (ADR 0269).
const PROMPT_PROSE_FORM_CITED = [
  'Scope',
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
];

const REFERENCE_PATTERN = /(?:\$\{CLAUDE_PLUGIN_ROOT\}\/)?references\/([a-zA-Z0-9_-]+\.md)/g;

// The execution/controller docs whose instructions are followed with a scopetree or slicetree as cwd (or
// handed to a subagent whose cwd is a slicetree). Run-root artifacts referenced here must use the absolute
// <run-root>/… path the controller captures at run init — a checkout-relative .superdev/scopes/<scope>/…
// path resolves one level too deep from a scopetree or slicetree cwd. Descriptive docs (status.md, plan-contract.md,
// brainstorm.md) run only from the invoking checkout and are deliberately absent.
const RUN_ROOT_DOCS = [
  'skills/implement/SKILL.md',
  'skills/review/SKILL.md',
  'skills/document/SKILL.md',
  'references/document-procedure.md',
  'agents/submit-pr-step.md',
  'skills/publish-kb/SKILL.md',
  'references/implement-lite.md',
  'references/implement-full.md',
  'references/implement-full-resume.md',
  'references/implement-full-fix-cycle.md',
  'references/implement-full-denied.md',
  'references/run-init.md',
  'references/run-handoff.md',
  'references/scope-mode.md',
  'references/scope-branch.md',
  'references/run-state.md',
  'references/scope-findings.md',
  'references/shipped-run.md',
  'references/review-scope-mode.md',
  'references/review-scope-holds.md',
  'references/review-scope-batch.md',
  'references/review-scope-denials.md',
  'references/review-scope-base.md',
  'references/review-scope-deferrals.md',
  'agents/implementer.md',
  'agents/slice-reviewer.md',
  'agents/simplicity-reviewer.md',
  'agents/final-reviewer.md',
];

// A checkout-relative run-root ARTIFACT path: .superdev/scopes/<seg>/<artifact>. Scopetree/slicetree
// *directory* paths (…/scopetree, …/slicetrees/<id>) are git-created from the invoking checkout — not the
// bug class — so `scopetree`/`slicetrees` are deliberately outside the artifact alternation and never match.
const RUN_ROOT_ARTIFACT_PATTERN =
  /\.superdev\/scopes\/[^\s/]+\/(?:ledger\.md|dod\.md|run\.lock|interfaces\.md|reports)/g;

// The documents ADR 0080 flags as still building a run-root scopetree path against the invoking
// checkout's own cwd, rather than resolving it through `scope.js root <slug>`: unlike the artifact paths
// `RUN_ROOT_ARTIFACT_PATTERN` guards, a `scopetree` *directory* path is deliberately outside that
// alternation everywhere else, because most of its occurrences are real `git worktree add`-style commands
// run from the invoking checkout on purpose. These instead address another run's scopetree from
// their own cwd, which may not be that checkout, so a reverted cwd-relative literal here is the same bug
// class with no legitimate reading.
const SCOPETREE_RUN_ROOT_DOCS = [
  path.join('agents', 'ship-step.md'),
  path.join('skills', 'document', 'SKILL.md'),
  path.join('references', 'document-procedure.md'),
  path.join('scripts', 'publish-kb.js'),
  path.join('lib', 'kb-staging.js'),
];
const SCOPETREE_RUN_ROOT_PATTERN = /\.superdev\/scopes\/[^\s`/]+\/scopetree\b/g;

// An ADR with no `**Status:**` line reads as accepted whether it is or not. The status is the one field
// that separates a decision the code honours from one still being argued. Capitalization is pinned too —
// a lowercase `accepted` sorts and greps apart from the rest for no reason.
const ADR_DIR = path.join('docs', 'adr');

const ADR_STATUSES = ['Accepted', 'Proposed', 'Superseded', 'Rejected'];

const ADR_STATUS_PATTERN = new RegExp(`^\\*\\*Status:\\*\\* (?:${ADR_STATUSES.join('|')})\\s*$`, 'm');

// A `/superdev:<name>` reference must resolve to `skills/<name>/SKILL.md`. The chain hands the reader from
// one command to the next by printing its name (ADR 0013), so a reference to a command that does not
// exist is a dead end.
const COMMAND_REFERENCE_PATTERN = /\/superdev:([a-z][a-z-]*)/g;

// A heading citation: "`<file>.md`'s `## Heading`", the heading at level two to four. Whitespace, a line
// break included, may sit between the possessive and the heading span and inside it.
const HEADING_CITATION_PATTERN = /`(?:\$\{CLAUDE_PLUGIN_ROOT\}\/)?([A-Za-z0-9_./-]+\.md)`['\u2019]s\s+`(#{2,4})\s+([^`]+)`/g;

// A section map entry: a list item "- **`<file>.md`** \u2014 `## A`, `## B`, and `## C`." that names the headings a
// file holds, its heading spans free to wrap to the next line and the last one free to follow `and` or `or`.
// HEADING_SPAN_PATTERN reads each span out of the entry.
const SECTION_MAP_PATTERN = /^- \*\*`([A-Za-z0-9_./-]+\.md)`\*\* \u2014((?:\s*(?:(?:and|or)\s+)?`#{2,4}\s+[^`]+`[,.]?)+)/gm;
const HEADING_SPAN_PATTERN = /`(#{2,4})\s+([^`]+)`/g;

// A scope branch is `<type>/<scope>`, and `lib/scope-branch.js` reads that type back off a branch from
// `lib/ledger.js`'s set, for the hook that decides whether a run root may be deleted and for the publish
// check. The type set the prose lists and that set are one fact in two syntaxes. A set narrower than the
// prose leaves a run root behind forever on the missing type — silent, because nothing reports a prune that
// never ran. A set wider than the prose prunes a live run's ledger off a branch superdev never cut.
// Each pattern is anchored to its copy's own frame, from the text before the first type to the mark after
// the last, so only the exact set in order passes. Every separator tolerates a line break, so a re-wrap
// at any comma still passes.
const CHANGE_TYPE_CONTRACTS = [
  [
    path.join('references', 'scope-mode.md'),
    /\bone of `feat`,\s*`fix`,\s*`refactor`,\s*`docs`,\s*`perf`,\s*`test`,\s*`build`,\s*`ci`,\s*`chore`,\s*`style`,\s*`revert`\./,
    'list the change types as `feat`, `fix`, `refactor`, `docs`, `perf`, `test`, `build`, `ci`, `chore`, `style`, `revert` — the set `lib/ledger.js` owns and `lib/scope-branch.js` matches',
  ],
  // The glossary restates the set for a reader, which makes it a second copy of one fact.
  [
    'CONTEXT.md',
    /\bcodebase:\s+`feat`,\s*`fix`,\s*`refactor`,\s*`docs`,\s*`perf`,\s*`test`,\s*`build`,\s*`ci`,\s*`chore`,\s*`style`,\s*or\s+`revert`\./,
    'list the same change types the **Change type** glossary entry names — the set `references/scope-mode.md` owns',
  ],
  // `lib/ledger.js` holds the set `scope.js` validates every `init` label against, so it is a third copy —
  // executable, but still one fact that must not fork.
  [
    path.join('lib', 'ledger.js'),
    /\bCHANGE_TYPES = \['feat',\s*'fix',\s*'refactor',\s*'docs',\s*'perf',\s*'test',\s*'build',\s*'ci',\s*'chore',\s*'style',\s*'revert'\];/,
    'keep CHANGE_TYPES equal to the set `references/scope-mode.md` lists',
  ],
];

// Shipped agent prose stays tool-agnostic (root AGENTS.md → "Backends are pluggable"): the test command
// is `references/test-selection.md`'s to select from the consumer repo's own config, so a concrete
// package-manager or test-runner invocation inside `agents/*.md` is this repo's toolchain leaking into
// a brief that executes in consumer repos — `bun run test` shipped exactly that way, as a pipe example
// in three agent briefs. `skills/setup/SKILL.md` and `skills/document/SKILL.md` name such commands legitimately,
// as interview and focused-command examples, so the scan covers `agents/` alone.
//
// simplicity: shape-based, and its ceiling is the package managers and runners named below. A command from
// a toolchain outside them (`cargo test`, `go test`, `mvn verify`) passes silently until a row names it.
// The reviewer's eye covers the rest.
const AGENT_TOOLCHAIN_PATTERNS = [
  /\b(?:bun|npm|pnpm|yarn)\s+(?:run\s+[\w:.-]+|test\b)/i,
  /\b(?:pytest|vitest|jest)\b/i,
];

// ADR 0074: a `{paths}` form belongs to a runner that maps a source file to the tests covering it —
// `vitest related`, `jest --findRelatedTests`. The changed-path set holds source files and prose
// alongside tests, so a runner without that mapping collects nothing from them and reports red: pytest
// exits 5 on an empty collection, and vitest fails on no test files unless `passWithNoTests` is set.
// The documentation step reaches that case on every scope, since its range holds only prose on the ordinary path.
// Shipped prose proposed `pytest {paths}` exactly that way, which is where ADR 0074 came from.
//
// The scan matches a runner token immediately followed by `{paths}` — with optional flags, path
// arguments, or a bare `--` separator between them — whether that shape is a live proposal or a
// backticked anti-example naming the same command (a mention such as `` `pytest {paths}` collects
// nothing `` still fires it). It stays off the prose explaining the rule only because the shipped docs
// never write a non-mapping runner and `{paths}` adjacent like that: they name both in one sentence but
// keep the token separated from the runner, which the pattern does not match.
//
// simplicity: a denylist, and its ceiling is the runners named below. One outside them passes silently
// until a row names it. A mapping runner is rare enough to enumerate; a non-mapping one is the default,
// so the list names the common ecosystems rather than trying to be complete.
const UNMAPPED_PATHS_RUNNERS =
  /\b(?:pytest|go test|cargo test|mvn|gradle|dotnet test|rspec|phpunit)\b(?:\s+-{1,2}[\w-]+(?:=\S+)?|\s+\S*\/\S*)*\s+(?:--\s+)?\{paths\}/i;

// The documents that propose the selector's command to a repository. `skills/setup/SKILL.md` derives it and
// `references/test-selection.md` defines it; no other shipped document writes one.
const UNMAPPED_PATHS_DOCS = [
  path.join('skills', 'setup', 'SKILL.md'),
  path.join('references', 'test-selection.md'),
];

// ADR 0023: a remote knowledge base is a reader-facing surface, and a page sent from an unmerged branch
// claims a feature no reader can reach, so `/superdev:publish-kb` is the only path to a backend. These
// are the documents that must reach no knowledge-base backend. `/superdev:publish-kb` is deliberately
// absent: reaching the backend is its job, and ADR 0069 moved that job into `plugin/scripts/publish-kb.js`.
//
// A marker built from a backend's literal endpoint or credential (`api/v2/pages`,
// `CONFLUENCE_API_TOKEN`) catches almost nothing: AGENTS.md's "Backends are pluggable" rule already
// forbids these documents from naming a backend at all. What a real regression reads like instead is an
// instruction shape — a backend-directed verb aimed at a knowledge-base object — regardless of which
// backend or whether it names one at all. The pre-ADR-0023 doc-writer.md ("Publishing to a **KB/wiki**
// host…", "create pages only for genuinely new outline entries") is the reference case this is built to catch.
const KB_NO_CALL_DOCS = [
  path.join('skills', 'plan', 'SKILL.md'),
  path.join('skills', 'document', 'SKILL.md'),
  path.join('references', 'document-procedure.md'),
  path.join('agents', 'doc-writer.md'),
  path.join('references', 'doc-pass.md'),
];

const KB_OBJECT = 'pages?|wiki|space|backend';

// simplicity: shape-based, and its ceiling is the verb morphology below. A call phrased with a verb no
// row carries ("hand the page to Confluence", "sync the wiki") passes silently.
const KB_BACKEND_CALL_MARKERS = [
  // "publish-kb" is the command name, not the verb — excluded so naming `/superdev:publish-kb` never
  // trips this on its own.
  // Full verb morphology (publishes/published/publishing, creating, updated, …): a regression
  // phrased in the passive or as a gerund ("is published to the wiki", "when updating the wiki
  // page") must not walk past a guard whose whole job is catching the silent false-green.
  [new RegExp(`\\bpublish(?!-kb)(?:es|ed|ing)?\\b[^\\n]{0,25}?\\b(?:${KB_OBJECT})\\b`, 'i'), 'a "publish" instruction aimed at a knowledge-base object'],
  // `upsert` alone carries the backtick exclusion (?<!`)…(?!`), because `upsert` is also the staged
  // page's own `action` value and both writers cite it as a frontmatter literal beside the word "page".
  // The exclusion is scoped to that one verb: applied to the whole alternation it would exempt every
  // verb, and a backticked `create` — this guard's own reference case — would walk straight through.
  [new RegExp(`\\b(?:creat(?:e|es|ed|ing)(?:-or-update)?|updat(?:e|es|ed|ing))\\b[^\\n]{0,25}?\\b(?:${KB_OBJECT})\\b` +
    `|(?<!\`)\\bupsert(?:s|ed|ing)?\\b(?!\`)[^\\n]{0,25}?\\b(?:${KB_OBJECT})\\b`, 'i'), 'a create-or-update instruction aimed at a knowledge-base object'],
  // Case-sensitive: an HTTP verb is uppercase in these docs' code samples, unlike the lowercase
  // `action: delete` frontmatter value staged pages carry.
  [new RegExp(`\\b(?:POST|PUT|DELETE)\\b[^\\n]{0,100}?\\b(?:${KB_OBJECT})\\b`), 'an HTTP call aimed at a knowledge-base object'],
];

// ADR 0022: `lib/ledger.js` owns the ledger's schema, and since it exports `readLedgerHeader` that
// ownership means one implementation rather than one per consumer. A consumer that carries its own
// `**Name:**` regex drifts from the shared reader: each local fix lands in that copy alone, and none
// travels back.
//
// The primary guard against that drift restarting is the orphan test in `tests/scope-prune-guards.test.js`
// (`#reader-unavailable`): it exercises the real
// reader against real input and fails the moment a hook stops using it. This regex is a fast literal-
// shape tripwire only, not a substitute — it looks for the ledger's header marker being *built as a
// pattern* — an escaped `**`, a short run, a colon, then an escaped `**` again — and a self-contained
// reader with no regex and no `require` (or one spelled `[*][*]`, `/\*{2}Stage:\*{2}/`,
// `line.startsWith('**Stage:**')`, `l.indexOf('**Branch:**') === 0`) walks straight past it. `\\+`
// rather than a fixed count because the escaping depends on the quoting: the regex reads `\*\*` inside a
// template literal or a single-quoted string as `\\*\\*` in the file. Do not harden the pattern to catch
// those — the orphan test already covers what it misses, in that hook. A second hook growing a reader
// of its own is covered by neither, and needs its own orphan test.
const HOOK_HEADER_REGEX = /\\+\*\\+\*[^\n]{0,60}:\\+\*\\+\*/;

// A section heading at `##` or `###`, found up to a word boundary rather than end-of-line, so a heading
// may carry a trailing qualifier.
const specialisingHeading = (name) => new RegExp(`^#{2,3}\\s+${name}\\b`, 'm');

// The generic contracts that each slice-store document renders as a section of its own, and cites by
// name. Each lives in `references/plan-contract.md` unless `SPECIALISING_HOMES` names another reference.
const SPECIALISING_SECTIONS = [
  'Scope anchor',
  'Release',
  'Run state',
  'Append mode',
  'Triage record',
  'Intent record',
  'Assignee',
  'Definition of Done ticks',
];

// The generic contracts that live outside `references/plan-contract.md`, by the reference that holds them.
const SPECIALISING_HOMES = {
  'Append mode': 'plan-authoring.md',
  'Triage record': 'store-records.md',
  'Intent record': 'store-records.md',
  Assignee: 'assignee.md',
};

// One row per member, pinned to the reference that holds it. Taking the names as an argument is what lets
// the selftest assert the derivation itself: a name the real list has never held yields a row for it.
const specialisingGenericRows = (names) =>
  names.map((name) => [
    path.join('references', SPECIALISING_HOMES[name] || 'plan-contract.md'),
    specialisingHeading(name),
    `carry the \`## ${name}\` section — the generic contract each store document specialises`,
  ]);

// Every canonical reference, and every agent body another file cites by heading, still carries the
// sections its readers are sent to. Each row pins one
// section by its bare heading: a section still present may say the wrong thing, which is the reviewer's
// job, but a section deleted outright is a link that resolves to nothing.
const SOURCE_SECTION_CONTRACTS = [
  ...specialisingGenericRows(SPECIALISING_SECTIONS),
  [
    path.join('references', 'plan-contract.md'),
    /^#{2,3}\s+Fields\s*$/m,
    'carry the `## Fields` section — the slice schema every store document renders',
  ],
  [
    path.join('references', 'plan-contract.md'),
    /^#{2,3}\s+Slice lifecycle & status\s*$/m,
    'carry the `## Slice lifecycle & status` section, which the chain documents cite by name',
  ],
  [
    path.join('references', 'plan-authoring.md'),
    /^#{2,3}\s+Epic visuals\b/m,
    'carry the `## Epic visuals` section, which holds the epic-visuals gate for `## Slice graph` and ' +
      '`## Touch map`',
  ],
  [
    path.join('references', 'plan-contract.md'),
    /^#{2,3}\s+Feature label\s*$/m,
    'carry the `## Feature label` section — a store\'s own per-feature grouping label (ADR 0019, ADR 0332)',
  ],
  [
    path.join('references', 'plan-contract.md'),
    /^#{2,3}\s+Scope name\s*$/m,
    'carry the `## Scope name` section — the anchor reference as identity, the Scope name, and the Type label ' +
      '(ADR 0332)',
  ],
  [
    path.join('references', 'test-selection.md'),
    /^#{2,3}\s+The two commands\s*$/m,
    'carry the `## The two commands` section — the full command its readers run and the selector\'s command they select with ' +
      '(ADR 0025)',
  ],
  [
    path.join('references', 'test-selection.md'),
    /^#{2,3}\s+Fallback to the full command\s*$/m,
    'carry the `## Fallback to the full command` section — the rule that picks the full command over ' +
      'the focused one (ADR 0025)',
  ],
  [
    path.join('references', 'content-types.md'),
    /^#{2,3}\s+The four types\s*$/m,
    'carry the `## The four types` section — the four kinds of information both doc agents apply (ADR 0014)',
  ],
  [
    path.join('references', 'content-types.md'),
    /^#{2,3}\s+The conceptual layer\s*$/m,
    'carry the `## The conceptual layer` section — the test for reporting an absent conceptual layer ' +
      '(ADR 0014)',
  ],
  [
    path.join('references', 'controlled-prose.md'),
    /^#{2,3}\s+Modes\s*$/m,
    'carry the `## Modes` section — the strict and relaxed modes its own rule sections are written against ' +
      '(ADR 0012)',
  ],
  [
    path.join('references', 'controlled-prose.md'),
    /^#{2,3}\s+Self-check\s*$/m,
    'carry the `## Self-check` section — what `doc-reader` verifies prose against (ADR 0012)',
  ],
  // Every other controlled-prose heading `prompt-prose-form.md` cites as applied or exempt (ADR 0269).
  ...PROMPT_PROSE_FORM_CITED.map((heading) => [
    path.join('references', 'controlled-prose.md'),
    new RegExp(`^#{2,3}\\s+${escapeRegExp(heading)}\\s*$`, 'm'),
    `carry the \`## ${heading}\` section, which \`references/prompt-prose-form.md\` cites by heading (ADR 0269)`,
  ]),
  // No `##` heading outside the set `prompt-prose-form.md` sorts into its applied and exempt lists (ADR 0269).
  // The `\n` lookahead fails on scanContract's whitespace-normalized second try, so only the raw text can pass.
  [
    path.join('references', 'controlled-prose.md'),
    new RegExp(
      `^(?=[\\s\\S]*\\n)(?![\\s\\S]*\\n##[ \\t]+(?!(?:${['Modes', 'Self-check', ...PROMPT_PROSE_FORM_CITED]
        .map(escapeRegExp)
        .join('|')})[ \\t\\r]*(?:\\n|$)))`,
    ),
    'carry no `##` heading beyond the ones `references/prompt-prose-form.md` lists as applied or exempt (ADR 0269)',
  ],
  [
    path.join('references', 'review-checklist.md'),
    /^#{2,3}\s+Anti-patterns\s*$/m,
    'carry the `## Anti-patterns` section, which both `final-reviewer` and `slice-reviewer` read',
  ],
  [
    path.join('references', 'review-checklist.md'),
    /^#{2,3}\s+Vulnerability classes\s*$/m,
    'carry the `## Vulnerability classes` section, which both `final-reviewer` and `slice-reviewer` read',
  ],
  [
    path.join('references', 'review-design-lenses.md'),
    /^#{2,3}\s+Reuse audit\s*$/m,
    'carry the `## Reuse audit` section, which `final-reviewer` reads',
  ],
  [
    path.join('references', 'review-design-lenses.md'),
    /^#{2,3}\s+Consistency\s*$/m,
    'carry the `## Consistency` section, which `final-reviewer` reads',
  ],
  [
    path.join('references', 'prompt-concept-overlap.md'),
    /^#{2,3}\s+Prompt-concept overlap\s*$/m,
    'carry the `## Prompt-concept overlap` section, which `references/review-scope-mode.md`, ' +
      '`references/AGENTS.md`, and `CONTEXT.md` cite',
  ],
  [
    path.join('references', 'prompt-prose-form.md'),
    /^#{2,3}\s+Prompt-prose form\s*$/m,
    'carry the `## Prompt-prose form` section, which `final-reviewer` and `slice-reviewer` read and ' +
      '`references/review-scope-mode.md` cites (ADR 0269)',
  ],
  [
    path.join('references', 'scope-branch.md'),
    /^#{2,3}\s+Pushing the scope branch\s*$/m,
    'carry the `## Pushing the scope branch` section, which `skills/plan/SKILL.md` §6 cites (ADR 0167)',
  ],
  // ADR 0284: every commit writer reads `commit-messages.md` by section, and a code-host seed's `## Commit messages`
  // is the rule `commit-messages.md`'s **No section** falls back to and setup writes into `code-management.md`.
  ...['Reading the rule', 'Composing a message', 'The message file', 'A refused commit or merge'].map((heading) => [
    path.join('references', 'commit-messages.md'),
    new RegExp(`^##\\s+${heading}\\s*$`, 'm'),
    `carry the \`## ${heading}\` section, which the commit writers cite (ADR 0284)`,
  ]),
  ...['code-management-github.md', 'code-management-forgejo.md'].map((seed) => [
    path.join('references', seed),
    /^##\s+Commit messages\s*$/m,
    'carry the `## Commit messages` section — the commit convention setup writes and `commit-messages.md` falls back to (ADR 0284)',
  ]),
  // Agent-body headings another file cites by name. A template heading counts: the review scope-mode
  // reference and `dod-ticks.md` send their reader to the section the agent's output carries under it, so
  // the rows for headings that exist only inside the fenced output template carry `{ fenced: true }`.
  [
    path.join('agents', 'final-reviewer.md'),
    /^#{2,3}\s+Judge every criterion\s*$/m,
    'carry the `### Judge every criterion` section, which `references/review-scope-mode.md` cites',
  ],
  [
    path.join('agents', 'final-reviewer.md'),
    /^#{2,3}\s+Criteria\s*$/m,
    'carry the `### Criteria` output section, which `references/review-scope-mode.md` and `dod-ticks.md` cite',
    { fenced: true },
  ],
  [
    path.join('agents', 'final-reviewer.md'),
    /^#{2,3}\s+Ceiling\s*$/m,
    'carry the `### Ceiling` output section, which `references/review-scope-mode.md` cites',
    { fenced: true },
  ],
  [
    path.join('agents', 'slice-reviewer.md'),
    /^#{2,3}\s+Inherited failures\b/m,
    'carry the `### Inherited failures` section, which `implement-full.md` cites',
  ],
  [
    path.join('agents', 'implementer.md'),
    /^#{2,3}\s+Documentation\s*$/m,
    'carry the `## Documentation` section, which `implement-full.md` cites',
  ],
  [
    path.join('agents', 'doc-reader.md'),
    /^#{2,3}\s+Pass 1\b/m,
    'carry the `## Pass 1` section, which `content-types.md` cites',
  ],
];

// Each reader handed a set of variable size ends every report with its `Unread:` line (CONTEXT.md → **Unread
// line**), and the surface that dispatched it relays the line. A row needs the line in line form, a line that
// opens with `Unread:` and its `none` form, so prose that only mentions the line meets none. The lines of
// final-reviewer and test-reviewer sit in a fenced output template, so their rows carry `{ fenced: true }`; the others state it as
// a format line outside any fence.
const UNREAD_LINE_FORM = /^`?Unread:\s*\[?none\b/m;
const UNREAD_LINE_CONTRACTS = [
  [
    path.join('agents', 'final-reviewer.md'),
    UNREAD_LINE_FORM,
    'end its output template with the `Unread:` line, which `/superdev:review` relays and `/superdev:sweep` reconciles',
    { fenced: true },
  ],
  [
    path.join('agents', 'test-reviewer.md'),
    UNREAD_LINE_FORM,
    'end its output template with the `Unread:` line, which `/superdev:review` reads to dispatch the files left',
    { fenced: true },
  ],
  [
    path.join('agents', 'doc-reader.md'),
    UNREAD_LINE_FORM,
    'state its report\'s `Unread:` line, which `/superdev:document` relays and `/superdev:sweep` reconciles',
  ],
  ...['test-auditor.md', 'test-gap-auditor.md'].map((body) => [
    path.join('agents', body),
    UNREAD_LINE_FORM,
    'state its report\'s `Unread:` line in `## Format`, which `/superdev:review-tests` relays and `/superdev:sweep` reconciles',
  ]),
];

// ADR 0123: no shipped prose concludes a resolved merge conflict with `git commit`.
// simplicity: shape-based, and its ceiling is the spellings below: `commit --no-edit`, the form that
// concludes a merge without an editor; a `conclude … \`git commit\`` sentence with no backtick or full
// stop between the verb and the command; and "commit the merge with `git commit`". A paraphrase ("finish
// the merge by committing") walks past. The shape was chosen over a bare `git commit` because other
// shipped prose may name a commit legitimately.
const CONFLICT_COMMIT_CONCLUSION_PATTERNS = [
  /commit\s+--no-edit\b/,
  /conclud\w*[^.`]{0,160}`git\s+(?:-C\s+\S+\s+)?commit\b/,
  /commit\s+(?:the\s+merge|it)\s+with\s+`git\s+(?:-C\s+\S+\s+)?commit\b/,
];

// ADR 0247, INV-0190: a Definition-of-Done line's state is read from its note, never its checkbox, so no shipped prose
// judges a line by its box or calls a `ceiling:` line settled. Every word is joined by `\s+`, so a form broken across a
// line end matches. Each pattern needs a settledness context (`accepted`, "neither … nor", "settled", or a judgment
// drawn from the box alone, "already-ticked line changes nothing"), never the word "ticked" alone, so prose describing
// the act of ticking passes. simplicity: shape-based, and its ceiling is the
// spellings below; a paraphrase ("a line with its box checked") walks past.
const DOD_BOX_RULE_PATTERNS = [
  /\bneither\s+ticked\s+nor\s+`?accepted\b/gi,
  /\bticked\s+or\s+(?:noted\s+)?`?accepted\b/gi,
  /\ba\s+ticked\s+line\s+or\s+an\s+`?accepted\b/gi,
  /\bticked\s+with\s+no\s+`?ceiling\b/gi,
  /\bticked,\s+`?ceiling:?`?,\s+or\s+`?accepted\b/gi,
  /\bsettled\s+the\s+same\s+way\s+a\s+`?ceiling\b/gi,
  /`?\bceiling:?`?\s+line\s+(?:is|stays|counts\s+as)\s+settled\b/gi,
  /`?\bceiling:?`?\.\s+It\s+is\s+settled\b/gi,
  /\balready-ticked\s+line\s+changes\s+nothing\b/gi,
];

// A shipped interpreter call keeps the plugin-root path one argument, so an install path holding a space still reaches
// one file: `node "${CLAUDE_PLUGIN_ROOT}/…"`. The form refused is one of the interpreters the pattern names, then any
// options that start with `-`, then an unquoted `${CLAUDE_PLUGIN_ROOT}` or `$CLAUDE_PLUGIN_ROOT`, with whitespace and
// backticks alone between them, a line break included. simplicity: the ceiling is that adjacency; a call that puts any
// other word before the path, such as an option's separate value (`node -r <module>`), walks past.
const PLUGIN_ROOT_UNQUOTED_PATTERN =
  /\b(?:node|bash|sh|zsh|bun|python3?)(?:[\s`]+-[^\s`"'$]+)*[\s`]+\$\{?CLAUDE_PLUGIN_ROOT\b/g;

// ADR 0284: the repository's commit convention (`references/commit-messages.md`) decides the format of a commit or
// title superdev writes, so shipped prose refuses two forms that fix Conventional Commits as that format. They are the parenthetical
// `(Conventional Commits)` and `Conventional Commits` directly before `header`, `title`, `message`, or `format`, a line
// break allowed between the words. `Conventional Commits type` (the change type's definition) and a seed's
// `**Rule**: Conventional Commits.` pass. simplicity: the ceiling is that adjacency.
const COMMIT_FORMAT_OWNER_PATTERN = /\(\s*Conventional\s+Commits\s*\)|\bConventional\s+Commits\s+(?:header|title|message|format)s?\b/g;

// INV-0209: a local merge commit superdev instructs carries a message. The form matched is a `git` invocation, its
// `-C <path>` and `-c <key=value>` options allowed, whose `merge` verb (never `merge-base` or `merge-tree`) heads an
// argument list that runs to the next backtick, `;`, `|`, `&`, or `,`. `scanMergeMessageRequired` judges the list.
// simplicity: the ceiling is that terminator set; an unquoted mention in running prose takes the rest of its clause
// as arguments.
const MERGE_INVOCATION_PATTERN = /\bgit((?:\s+-[cC]\s+[^\s`]+)*)\s+merge(?![-\w])([^`;|&,]*)/g;

// Shipped prose names a shipped file relative to the plugin root, the tree an install copies, so a path written with this
// repository's `plugin/` prefix resolves nowhere in an install. The form refused is `plugin/` before one of the shipped
// directories, with no word character, `.`, `/`, or `-` before it: `.claude-plugin/` and a URL's `/plugin/` path stay
// out. simplicity: the ceiling is the six directory names below.
const PLUGIN_PREFIX_PATH_PATTERN = /(?<![\w./-])plugin\/(?:hooks|references|scripts|skills|agents|lib)\//g;

// ADR 0232, ADR 0291: the background rule names the Bash ceiling (600000 ms, or the higher `BASH_MAX_TIMEOUT_MS`), never
// "the Bash tool's time limit" or "the tool's limit", which read against the 120000 ms default. Whitespace runs
// and line wraps are normalized before the match. simplicity: the two spellings below are the ceiling; a
// paraphrase of the unnamed limit walks past.
const UNNAMED_BASH_LIMIT_PATTERN = /\btool['’]s\s+(?:time\s+)?limit\b/gi;

// #683, INV-0092: none of the three code-management documents may ever *send* a force or bypass option
// on a merge call — `force_merge` (Forgejo) or `--admin` (GitHub's `gh pr merge`) each override branch
// protection and required approvals, which is exactly what a pinned merge must never do. This is a
// shape-based absence check: it catches an actual invocation, not the option's name used to say it is
// forbidden (`this seed never sends it`), so a paraphrased way of setting the same field walks past it.
// Fenced code blocks are read too: a fenced call is an invocation, and a fenced `never` is a caution.
// simplicity: shape-based, and its ceiling is the two spellings below.
const NO_FORCE_MERGE_DOCS = [
  path.join('references', 'code-management-forgejo.md'),
  path.join('references', 'code-management-github.md'),
  path.join('docs', 'agents', 'code-management.md'),
];
const NO_FORCE_MERGE_PATTERNS = [
  [/force_merge['"]?\s*:\s*true/i, () => 'invoke `force_merge: true` on a merge call — that is the branch-protection bypass this contract forbids sending'],
  [/--admin\b/, () => 'invoke `--admin` on a merge command — that is the required-check bypass this contract forbids sending'],
];

// ADR 0284: a code-management document passes the pull-request title as `--title "$title"`, `title` set from a quoted
// heredoc, so the shell expands none of the title's text. The form refused is `--title` followed, after `=` or
// whitespace, by any argument other than a double-quoted `$name` or `${name}`: an inline literal such as
// `--title "<title>"`, and an unquoted `$title`, which the shell splits. Fences are read too. simplicity: the ceiling
// is the `--title` spelling; a title passed by another flag (`-t`) walks past.
const PR_TITLE_HEREDOC_DOCS = NO_FORCE_MERGE_DOCS;
const PR_TITLE_INLINE_PATTERN = /--title(?:=|\s+)(?!"\$(?:\w+|\{\w+\})"(?![^\s`]))[^\s`]+/g;

// ADR 0111, #794: the Forgejo seeds and this repository's Forgejo backend documents reach the host through
// `tea` only — no token env var, no `Authorization` header, no curl call. The documents legitimately carry
// prohibition prose ("a raw HTTP call (curl)", "never fall back to a token"), so the patterns match the
// *shape* of a use: a token env var's name, an `Authorization:` header, and `curl` as a command. Fences
// are scanned too, since a curl example lives in one.
// simplicity: shape-based, and its ceiling is the three shapes below. A token held in another variable name,
// a header built from `Bearer`/`token ` text alone, an HTTP client other than curl (`wget`, `http`), and a
// `curl` written with nothing but a bare word after it walk past.
const TEA_ONLY_DOCS = [
  path.join('references', 'issue-tracker-forgejo.md'),
  path.join('references', 'issue-tracker-forgejo-plan.md'),
  path.join('references', 'code-management-forgejo.md'),
  path.join('references', 'knowledge-base-forgejo.md'),
  path.join('docs', 'agents', 'issue-tracker.md'),
  path.join('docs', 'agents', 'issue-tracker-plan.md'),
  path.join('docs', 'agents', 'code-management.md'),
];
const TEA_ONLY_MARKERS = [
  [/\b(?:GITEA|FORGEJO)_TOKEN\b/, (hit) => `name no token env var — \`${hit[0]}\` belongs to a raw HTTP call, and the host is reached through \`tea\` only (ADR 0111)`],
  [/\bAuthorization\s*:/i, () => 'carry no `Authorization` header — the host is reached through `tea` only (ADR 0111)'],
  [
    /(?:^|[;&|(`]|\$\()[ \t]*curl\s+\S|\bcurl\s+(?:-|https?:|["'$])/m,
    () => 'carry no curl invocation — the host is reached through `tea` only (ADR 0111)',
  ],
];

// The GitHub wiki seed and this repository's knowledge-base document reach the host through `gh` and git
// credentials only: no token env var, no `Authorization` header. Prohibition prose passes because the
// patterns match a variable's name and a header's `Authorization:` shape.
// simplicity: shape-based. A token held in another variable name walks past.
const GITHUB_WIKI_GH_ONLY_DOCS = [
  path.join('references', 'knowledge-base-github-wiki.md'),
  path.join('docs', 'agents', 'knowledge-base.md'),
];
const GITHUB_WIKI_GH_ONLY_MARKERS = [
  [/\b(?:GH_TOKEN|GITHUB_TOKEN|GH_ENTERPRISE_TOKEN)\b/, (hit) => `name no token env var — \`${hit[0]}\`; the wiki is reached through \`gh\` and git credentials only`],
  [/\bAuthorization\s*:/i, () => 'carry no `Authorization` header — the wiki is reached through `gh` and git credentials only'],
];

// ADR 0189, INV-0175: `/superdev:document` and `/superdev:setup` run no test command. These are the two
// skills, the doc-writer and doc-reader agent bodies and `references/doc-pass.md` that carry document's pass,
// and the shapes an instruction to run a test would take: a `scope.js test` call,
// "run(s) the full / focused / whole-repo / affected command", or "run(s) the test command".
// simplicity: shape-based, and its ceiling is those two shapes, read in unfenced prose. A paraphrase
// ("execute the suite", "start the affected form") walks past, and so does an instruction inside a fence.
// A negation excuses a hit only when it negates the run itself; `scanners/prose-avoid.js`'s `RUN_NEGATION` comment
// states the forms that pass and the forms that fire.
const NO_TEST_RUN_DOCS = [
  path.join('skills', 'document', 'SKILL.md'),
  path.join('references', 'document-procedure.md'),
  path.join('skills', 'setup', 'SKILL.md'),
  path.join('agents', 'doc-writer.md'),
  path.join('agents', 'doc-reader.md'),
  path.join('references', 'doc-pass.md'),
];
const NO_TEST_RUN_PATTERNS = [
  /scope\.js["'`]?\s+test\b/gi,
  /\brun(?:s|ning)?\s+(?:the\s+|a\s+|an\s+)?(?:configured\s+)?(?:full|focused|whole-repo|affected)\b[^.\n]{0,25}?\b(?:test\s+)?(?:command|suite|form)\b/gi,
  /\brun(?:s|ning)?\s+(?:the\s+|a\s+|an\s+)?(?:configured\s+)?test\s+(?:command|suite)\b/gi,
];

// ADR 0192, INV-0128: implement's base step, run handoff, and both execution playbooks, the full one with its rare-branch
// files, instruct no full or whole-repo run. Each entry is a document and the one section of it the check reads, or null for the whole document: scope-branch.md
// also holds the review's and ship's rules, so only its base step is read.
const IMPLEMENT_NO_FULL_RUN_DOCS = [
  [path.join('references', 'scope-branch.md'), '## Bringing the scope branch to base'],
  [path.join('references', 'run-handoff.md'), null],
  [path.join('references', 'implement-full.md'), null],
  [path.join('references', 'implement-full-resume.md'), null],
  [path.join('references', 'implement-full-fix-cycle.md'), null],
  [path.join('references', 'implement-full-denied.md'), null],
  [path.join('references', 'implement-lite.md'), null],
];
// A `scope.js test full|whole|timing` call, the bare `test full|whole|timing` verb in a code span, a `test focused` call with no path
// after it, a run, rerun, execution, or invocation of the full or whole-repo command or suite, a gate on one, and the full
// or whole-repo command or suite as the subject of `runs` up to two words later ("the full suite run-handoff runs").
// simplicity: shape-based, and its ceiling is those shapes, read in unfenced prose. A paraphrase ("kick off every
// suite", "start the complete run") walks past, and so does a subject more than two words ahead of `runs`.
const IMPLEMENT_NO_FULL_RUN_PATTERNS = [
  /scope\.js["'`]?\s+test\s+(?:full|whole|timing)\b/gi,
  /`test\s+(?:full|whole|timing)`/gi,
  /scope\.js["'`]?\s+test\s+focused(?=\s*(?:`|$|[.,;:)]))/gim,
  /`test\s+focused`/gi,
  /\b(?:(?:re-?)?run(?:s|ning)?|execut(?:e|es|ing)|invok(?:e|es|ing))\s+(?:the\s+|a\s+|an\s+)?(?:configured\s+)?(?:full|whole-repo)\b[^.\n]{0,25}?\b(?:test\s+)?(?:command|suite)\b/gi,
  /\bgat(?:e|es|ing)\s+on\s+(?:the\s+|a\s+|an\s+)?(?:configured\s+)?(?:full|whole-repo)\b[^.\n]{0,25}?\b(?:test\s+)?(?:command|suite)\b/gi,
  /\b(?:full|whole-repo)\s+(?:test\s+)?(?:command|suite)(?:\s+[\w-]+){0,2}?\s+(?:re-?)?runs\b/gi,
];

// INV-0157: a failing test in red evidence the scope review reads is the red-evidence concept's Critical finding and joins
// the fix list, so the review's observation concept, whose defects never join it, names no suite run as a source. The entry is the
// document and the one section of it the check reads.
const OBSERVATION_NO_SUITE_RUN_DOC = [path.join('references', 'review-scope-mode.md'), '### 4.3 Observations'];
// A suite, test, entry, exit, focused, or full run, a §4.2 citation, and a failing test or run.
// simplicity: shape-based, and its ceiling is those words. A source named another way ("the red evidence", "what CI
// reported") walks past.
const OBSERVATION_NO_SUITE_RUN_PATTERN = /\b(?:suite|test|entry|exit|focused|full)\s+runs?\b|§\s*4\.2\b|\bfailing\s+(?:tests?|runs?)\b/gi;

// ADR 0313: the run handoff's one `scope.js test full` is the only full run an implement document instructs. The entry is the
// document that run lives in.
const IMPLEMENT_NO_FULL_RUN_ADMITTED = path.join('references', 'run-handoff.md');

// ADR 0255, INV-0193, ADR 0313: review prose instructs no full or whole-repo run, by IMPLEMENT_NO_FULL_RUN_PATTERNS, outside the fix
// cycle's closer for a red result that names no failed test file, and outside the ad-hoc clause in which the operator asks
// for the full suite. Each is the list item its marker opens; the closer lives in the one document that owns the fix cycle's runs.
const SCOPE_REVIEW_NO_FULL_RUN_DOCS = [path.join('skills', 'review', 'SKILL.md'), path.join('agents', 'final-reviewer.md'), path.join('agents', 'test-reviewer.md')];
const SCOPE_REVIEW_OPERATOR_ASKED = /^\s*- \*\*The operator asks for the full suite\*\*/;
const SCOPE_REVIEW_NO_FILE_CLOSER = /^\s*- \*\*A result that names no failed test file\*\*/;
const SCOPE_REVIEW_NO_FILE_CLOSER_DOC = path.join('references', 'review-scope-mode.md');

module.exports = {
  OBSERVATION_NO_SUITE_RUN_DOC,
  OBSERVATION_NO_SUITE_RUN_PATTERN,
  SCOPE_REVIEW_NO_FULL_RUN_DOCS,
  SCOPE_REVIEW_OPERATOR_ASKED,
  SCOPE_REVIEW_NO_FILE_CLOSER,
  SCOPE_REVIEW_NO_FILE_CLOSER_DOC,
  IMPLEMENT_NO_FULL_RUN_ADMITTED,
  IMPLEMENT_NO_FULL_RUN_DOCS,
  IMPLEMENT_NO_FULL_RUN_PATTERNS,
  NO_TEST_RUN_DOCS,
  NO_TEST_RUN_PATTERNS,
  REFERENCE_PATTERN,
  RUN_ROOT_DOCS,
  RUN_ROOT_ARTIFACT_PATTERN,
  SCOPETREE_RUN_ROOT_DOCS,
  SCOPETREE_RUN_ROOT_PATTERN,
  ADR_DIR,
  ADR_STATUSES,
  ADR_STATUS_PATTERN,
  COMMAND_REFERENCE_PATTERN,
  HEADING_CITATION_PATTERN,
  SECTION_MAP_PATTERN,
  HEADING_SPAN_PATTERN,
  CHANGE_TYPE_CONTRACTS,
  AGENT_TOOLCHAIN_PATTERNS,
  UNMAPPED_PATHS_RUNNERS,
  UNMAPPED_PATHS_DOCS,
  KB_NO_CALL_DOCS,
  KB_BACKEND_CALL_MARKERS,
  HOOK_HEADER_REGEX,
  SPECIALISING_SECTIONS,
  specialisingGenericRows,
  SOURCE_SECTION_CONTRACTS,
  UNREAD_LINE_CONTRACTS,
  CONFLICT_COMMIT_CONCLUSION_PATTERNS,
  DOD_BOX_RULE_PATTERNS,
  UNNAMED_BASH_LIMIT_PATTERN,
  PLUGIN_ROOT_UNQUOTED_PATTERN,
  PLUGIN_PREFIX_PATH_PATTERN,
  MERGE_INVOCATION_PATTERN,
  COMMIT_FORMAT_OWNER_PATTERN,
  NO_FORCE_MERGE_DOCS,
  NO_FORCE_MERGE_PATTERNS,
  PR_TITLE_HEREDOC_DOCS,
  PR_TITLE_INLINE_PATTERN,
  TEA_ONLY_DOCS,
  TEA_ONLY_MARKERS,
  GITHUB_WIKI_GH_ONLY_DOCS,
  GITHUB_WIKI_GH_ONLY_MARKERS,
};
