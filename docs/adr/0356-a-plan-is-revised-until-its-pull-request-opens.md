# 0356: A plan is revised until its feature is submitted

**Status:** Accepted

**Amends:** [ADR 0004](0004-plan-append-semantics.md), whose append refuses every feature past `planned` and creates
new records alone.

**Context.** A run meets evidence that contradicts its plan, such as a wrong specification or a missing slice. No step
can change the plan of a started run, on any slice store. Operators therefore edited issues by hand, and the store and
the run disagreed while the run went on building.

**Decision.** `/superdev:plan` has a fourth plan kind, the **plan revision**. An attended operator starts it from
`planned` until the feature is submitted. A draft pull request that opened before the review ends nothing (ADR 0360).

1. A revision edits every slice that is not merged, adds slices, and drops slices that never started. A merged slice's
   record stays as it is. A started slice is edited and never dropped, because at the `lite` tier its commits already
   sit on the scope branch.
2. A revision moves a run past `implementing` back to `implementing`. It is the one backward stage move.
3. The slice store is written first. One `scope.js` verb then rewrites the slice table and `dod.md` from the store. A
   revision that broke off is finished by a second one, and implement builds nothing until then.
4. An existing record is edited by section. Everything outside the named sections stays as it was, in Markdown and in
   Atlassian Document Format.
5. A revision withdraws every standing merge consent, because the operator approved different content.

**Considered options.**

- *A revision only while the stage reads `implementing`.* It needs no backward stage move. It lost because a review
  that finds a slice missing would then need a second feature.
- *Editing the text of unstarted slices alone.* It needs no write to the slice table. It lost because a blocked slice
  with a wrong specification would stay stuck, and re-slicing is what such a run needs.
- *Rewriting the whole body of a record.* It needs no section edit. It lost because it drops the mentions and the
  attachments a person added, which ADR 0355 forbids.
- *Keeping a merge consent through a revision.* It saves the operator a second approval. It lost because the recorded
  terms hold no feature content, so nothing would notice the change.

**Consequences.** The stage of a run can fall, so a reader takes a stage as the current state and never as proof that a
later step has not run before. From `submitted` on, a new feature that waits on this one stays the remedy.
