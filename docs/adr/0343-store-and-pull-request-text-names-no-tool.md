# 0343: Store and pull request text names no tool

**Status:** Accepted

**Amended by:** [ADR 0348](0348-repository-documents-superdev-writes-name-no-tool.md),
whose rule also covers the repository documents superdev writes.

**Amends:** [ADR 0042](0042-run-state-is-mirrored-to-the-scope-anchor.md), whose snapshot sits between
`<!-- superdev:run-state -->` markers.

**Amends:** [ADR 0044](0044-a-denial-reset-returns-the-budget-and-keeps-the-record.md), whose block comment names the
reset command.

**Amends:** [ADR 0046](0046-a-deferred-finding-becomes-a-triage-record.md), whose record body carries a plan command line.

**Amends:** [ADR 0326](0326-an-abandoned-prerequisite-keeps-its-dependents-waiting.md), whose Forgejo abandoned signal
is the comment `Abandoned via /superdev:abandon`.

**Amends:** [ADR 0337](0337-plan-absorbs-the-triage-record-its-argument-names.md), whose argument also matches the plan
line of a record's body.

**Context.** A team shares one slice store, and only some of its members run superdev. The issues and pull request
bodies superdev writes named the tool: the run-state markers `<!-- superdev:run-state -->` …
`<!-- /superdev:run-state -->` in the scope anchor body (ADR 0042), Forgejo's abandoned signal comment
`Abandoned via /superdev:abandon`, the shared-anchor note `accepted: abandoned in <component> via /superdev:abandon`,
the copy-pasteable `/superdev:plan "<the finding>"` line of every triage record (ADR 0046, ADR 0337), and command
names agents put into block comments, settle comments, and intent bodies. Teammates without superdev read text that
points at a tool they do not use.

**Decision.** Text superdev writes to the slice store or to a pull request names neither superdev nor its commands.

- **The rule.** `references/neutral-text.md` states it once, as INV-0269. Every prose file that composes a store
  record's title, body, or comment, or a pull request's title or body, cites it where it composes. Text whose subject
  is superdev itself, such as an issue in superdev's own repository, names it.
- **The fixed texts.** The run-state markers become `<!-- scope-run-state -->` … `<!-- /scope-run-state -->`. The
  Forgejo abandoned signal becomes the comment `Closed as abandoned.`. The shared-anchor note becomes
  `accepted: abandoned in <component>`. A triage record carries no plan line, and plan matches a named triage record
  by its reference and its title.
- **No shim.** Readers match only the new forms. superdev is below 1.0.0, so no rename counts as breaking.
- **Every repository.** The rule takes no setup question and no configuration key.
- **A drift check** forbids the removed fixed forms in shipped prose and code.

**Considered options.**

- *A code filter that refuses every store write containing `superdev`.* It lost because it cannot tell the product's
  own name from a tool trace, so it blocks superdev's own repository, and no single code path carries every store
  write. Rejected.
- *A setup toggle that applies the rule only to teams that work mixed.* It lost because it adds a setup question, a
  configuration key, and a branch in every prose file that writes, and no reader needs the command names in an
  issue. Rejected.
- *Read both the old and the new fixed forms.* It would keep a run started before the change adoptable, and keep a
  Forgejo blocker abandoned before the change reading as abandoned. It lost to the pre-1.0 rule that a rename ships
  without a compatibility shim. Rejected.
- *A neutral `**Plan as:**` key line in place of the plan line.* It would keep a match when a human edits a triage
  record's title. It lost because the title already carries the same finding text. Rejected.
- *State the rule in `plan-contract.md`.* It would save a file. It lost because the pull request writer reads no store
  reference. Rejected.

**Consequences.** A teammate without superdev reads issues and pull requests that name the behaviour and the step,
never the tool. An anchor published before the change carries the old markers, so a clean checkout cannot adopt it
until a run on the new release publishes again. On Forgejo, a blocker closed as abandoned before the change reads as
satisfied. A human-edited triage record title no longer matches its plan argument. Text an agent composes holds the
rule through prose and review only, since no code path sees every write.
