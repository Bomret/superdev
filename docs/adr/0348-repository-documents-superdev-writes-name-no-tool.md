# 0348: Repository documents superdev writes name no tool

**Status:** Accepted

**Amends:** [ADR 0343](0343-store-and-pull-request-text-names-no-tool.md), whose rule covers the slice store and pull
requests only.

**Amends:** [ADR 0323](0323-a-repository-holds-its-target-architecture-in-one-file-plan-writes.md), whose marker names
superdev.

**Amends:** [ADR 0107](0107-setup-reconciles-a-config-document-with-its-seed.md), whose re-run offers each seed gap on
its own.

**Amends:** [ADR 0339](0339-generic-contracts-own-store-generic-rules-and-seeds-leave-rule-stubs.md), whose seeds leave
rule stubs that cite plugin files.

**Context.** Some members of a team run superdev and others do not. A coding agent without superdev follows
`AGENTS.md` into `docs/agents/`. There the project's rules stand between commands, scripts, and plugin paths it cannot
run. The `## Agent skills` block that leads there holds one-line summaries, so the agent cannot work from it alone.

**Decision.** A repository document superdev writes in a consumer repository serves a reader without superdev.

- **The rule.** The tool-neutral rule of ADR 0343 also covers `docs/agents/`, the `AGENTS.md` hierarchy, `CONTEXT.md`,
  ADRs, the invariant register, and the target architecture. Text whose subject is superdev itself names it, and
  superdev's own repository is that case. An accepted ADR is not rewritten.
- **Where the calls go.** A step that runs a superdev script or reads a plugin file stands in the skill or reference
  that performs it. `docs/agents/` keeps the project's facts, the backend's own calls, and every heading, bullet, and
  fence superdev's code reads. A section only the automated workflow uses says so in one line.
- **No rule stub.** A seed holds no stub for a rule a generic contract states. The contract heading names the rule, and a
  command looks a cited name up there when the store document states no such rule.
- **The block.** The `## Agent skills` block states each project rule in full, one section per topic, and links the
  document that owns it. `docs/agents/` owns every rule, and the block is a derived copy. The heading keeps its text,
  because an older superdev version looks for it.
- **The marker.** The target architecture's frontmatter marker is `document: target-architecture`.
- **The re-run.** `/superdev:setup` offers the changes that only remove a tool name as one diff per file. It offers a
  rule the operator changed, and a rule whose content changed, on its own.

**Consequences.** A configured repository takes the wording through one setup re-run. A document that still carries a
moved call keeps working, because the skill states the same call. A teammate on an older superdev version reads a
reworded document without the calls that version expects there, and has to upgrade. A target architecture with the old
marker reads as an unmarked file until the re-run renames the marker. Each project rule stands in two places, so setup
and the documentation pass correct the block from `docs/agents/`.
