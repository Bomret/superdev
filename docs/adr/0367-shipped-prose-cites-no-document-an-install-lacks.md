# 0367: Shipped prose cites no document an install lacks

**Status:** Accepted

**Amends:** [ADR 0246](0246-a-scope-review-loads-its-rare-branches-on-demand.md), whose rule covers sentence-level ADR
and invariant citations only and names no check. It also amends
[ADR 0190](0190-listed-skill-files-are-written-as-prompt-concepts.md) and
[ADR 0270](0270-listed-reference-files-are-written-as-prompt-concepts.md), which keep an ADR or invariant id in a
governed file as a citation.

**Context.** An install copies `plugin/` alone. Shipped prose marks superdev terms with `(CONTEXT.md)` and cites ADR and
`INV-` numbers. In a consumer repository, `CONTEXT.md` is that repository's own glossary, and a number resolves to
nothing or to an unrelated decision. ADR 0235 and ADR 0246 removed the ADR and invariant citations. ADR 0190 and ADR 0270
let them stand in governed files, no check held the rule, and several hundred came back.

**Decision.** The Markdown under `plugin/skills/`, `plugin/agents/`, and `plugin/references/` names no document of
superdev's own repository that an install lacks: the glossary, the ADRs, the invariant register, and
`docs/known-issues.md`.

- **A term is defined where it is used.** The sentence states what the reader needs, or names the shipped file and section
  that owns the term.
- **A rule a store document cannot override carries the marker `(binding)`.** The presence of an invariant number marks
  nothing.
- **What stays.** A mention of the consumer repository's own glossary, ADRs, or register stays, and so does an example that
  shows an id's format. `AGENTS.md` files and comments in code keep their citations, because maintainers read them.
- **A drift check refuses the removed forms.**

**Considered options.**

- **A shipped glossary under `plugin/references/`.** Rejected: every reader would load one more file, and each definition
  would stand in two places.
- **Keep the ADR and invariant citations.** Rejected: a model running a command cannot follow one, and in a consumer
  repository the number can name a different decision.

**Consequences.** A maintainer tracing a shipped rule to its decision searches `docs/adr/` and `docs/invariants.md` for the
rule's subject. A definition can stand both in the glossary and at a shipped site, so a changed term needs both edited.
