# 0323: A repository holds its target architecture in one file that plan writes

**Status:** Accepted

**Amended by:** [ADR 0348](0348-repository-documents-superdev-writes-name-no-tool.md),
which renames the marker.

**Amended by:** [ADR 0331](0331-plan-states-a-checked-structural-verdict-and-offers-the-target-on-a-new-plan.md), which has `/superdev:plan` state the structural verdict at a named step and check its anchor line. It runs the first write of the target on a new plan only.

**Amended by:** [ADR 0347](0347-the-doc-pass-corrects-stale-text-wherever-it-stands.md), which lets the doc pass correct
the Divergences table and paths that resolve to nothing.

## Context

superdev guided structure per module (the implementer's deep-module line), per diff (`final-reviewer`'s design
lenses), and per feature (the design sketch, discarded with the feature). No artifact held the shape a whole
repository is meant to have. Each plan re-mapped the area it touched, each implementer decided structure locally, and
the **Convention drift** lens told review to match the existing code. In a greenfield repository the structure
accreted feature by feature. In a brownfield repository the existing patterns were copied forward, good or bad.

## Decision

A repository's **Target architecture** lives in `docs/architecture.md`, a fixed path, marked by the frontmatter key
`superdev: architecture`. It holds a Modules table with a dependency diagram, a Seams table, and a Divergences table.
Each rule the shape may never break lives in `docs/invariants.md` as a `Class: architecture` entry, which the file
cites by id.

```mermaid
flowchart LR
  plan["/superdev:plan"] -- writes, amends --> target["docs/architecture.md"]
  implementer -- builds toward --> target
  reviewer["final-reviewer"] -- judges against --> target
  docreader["doc-reader"] -- reports stale paths in --> target
```

- **One writer.** `/superdev:plan` writes it in the scopetree and commits it with the other captures. The first plan
  of a **Structural feature** writes it, and so does a plan where the operator asks. A greenfield plan interviews for
  the target. A brownfield plan derives the whole repository's shape once, coarsely, at module granularity, and the
  operator confirms the target and names the divergences. A structural feature amends it. A slice applies an
  amendment plan wrote into its `spec`, as a sibling repository's implementer does, and removes a migrated
  divergence's row. A merge of two targets combines them row by row, escalating a row both sides touched.
- **Readers.** Plan's grounding reads it instead of re-mapping the area's structure. The implementer builds added or
  changed code toward it. `final-reviewer` judges against the file at the scope branch tip, as it does an ADR that
  landed mid-flight.
- **Divergences.** Existing divergent code changes only in a slice planned for its migration. **Convention drift**
  judges against the target where a divergence is listed, and against the existing code elsewhere.
- **The doc pass** edits nothing in the file. `doc-reader` reports a path in it that resolves nothing as stale. Where
  the file exists, an `AGENTS.md` links to it instead of restating module responsibilities or dependency rules.
- **An unmarked file** at the path is no target. Plan offers to convert it, and never overwrites it without a yes.

## Why

One file at one path gives every reader the same target with no configuration. Plan is always interactive, so the
operator confirms every target statement. A coarse whole-repository derivation costs once and leaves no partial
state for readers to handle. A divergence is migrated by choice, so a feature's scope stays its own.

## Considered options

- *Rules only: architecture invariants and ADRs, with no file*. **Deferred:** a later run may take it up. Cheapest and
  checkable, but it gives no picture of the whole system, which is the gap.
- *The first write in `/superdev:setup`*. **Deferred:** setup configures backends, and an adopter who already ran it
  would reach the file only through a re-run.
- *A configurable path, or a section of the documentation convention or the knowledge base*. **Deferred:** every
  reader would need the configuration, and the knowledge base is reader-facing.
- *A skeleton derivation that marks unread areas `unmapped`*. **Deferred:** every reader would handle a partial state,
  and a target would exist only for mapped areas.
- *A feature that touches a divergent area migrates it*. **Deferred:** a feature's scope would grow unpredictably.
- *The first write on its own branch, merged ahead of the feature*. **Deferred:** a second pull request outside the
  scope flow. The file lands in the scope branch, as `CONTEXT.md` does.
- *`slice-reviewer` judging against the target too*. **Deferred:** one slice cannot see a dependency edge another
  slice completes.
- *A maintaining-version and confirmed-date frontmatter*. **Deferred:** every amendment would rewrite those lines, so
  parallel amendments would always conflict.
