# 0356: A plan is revised until its feature is submitted

**Status:** Accepted

**Amends:** [ADR 0004](0004-plan-append-semantics.md), whose append refuses every feature past `planned` and creates
new records alone. [ADR 0042](0042-run-state-is-mirrored-to-the-scope-anchor.md), whose `publish` prints the run-state
section alone and leaves the merge into the anchor body to `kb-patch.js`, and whose publish is always best-effort.
[ADR 0206](0206-the-anchor-receives-ticks-from-the-review-on.md), whose anchor sync writes every differing verdict.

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
6. The ledger holds the history of the run's plan revisions: one entry for each begin, takeover, abort, and finish. Each
   begin and each takeover has a random id. The published run state carries the history. Of two states of one run, the one
   whose history goes on from the other's is the newer one. An aborted revision counts on neither side, unless another
   machine took it over.
7. A machine without the local record of a standing revision takes it over before it writes to the store. The record of the
   machine that began it then counts no more.
8. `scope.js publish` reads the anchor body and prints the new one. It refuses where the anchor's history holds an entry
   the ledger lacks, because the step that publishes then began before the revision.
9. A finished revision's entry names each criterion the revision opened again, as a digest of its text. A machine that
   follows opens those criteria and keeps every other verdict.
10. No store write of a revision starts until its publish has landed. The anchor, read back, must show the ledger's newest
    history entry as its own newest one. `revise published` checks this, and `revise writing` refuses until it has passed. A
    failed publish leaves the revision unfinished, and a second start publishes first. A store that carries no run state is
    exempt.
11. A run writes no verdict onto the anchor while the anchor's history holds an entry its ledger lacks, or while a
    revision stands in that run. `dod-sync`, and `dod-line` on an anchor body, refuse. The verdicts stay in `dod.md` and
    reach the anchor once the machine has followed the revision. `dod-line` finds the run by the branch the anchor
    publishes, because the store documents' tick call names no run.
12. A criterion that the anchor gives to another slice takes no verdict of its old owner when a machine merges the
    anchor's criteria into `dod.md`, unless the ledger there reads the new owner as merged. A tag rewritten from a slice
    id to its store reference names the same slice.
13. A machine that took a revision over lists in `reopened` each criterion that stands open on the anchor, is noted in
    its `dod.md`, and belongs to a slice that is not merged. `revise check` and `revise apply` refuse otherwise.

**Considered options.**

- *A revision only while the stage reads `implementing`.* It needs no backward stage move. It lost because a review
  that finds a slice missing would then need a second feature.
- *Editing the text of unstarted slices alone.* It needs no write to the slice table. It lost because a blocked slice
  with a wrong specification would stay stuck, and re-slicing is what such a run needs.
- *Rewriting the whole body of a record.* It needs no section edit. It lost because it drops the mentions and the
  attachments a person added, which ADR 0355 forbids.
- *Keeping a merge consent through a revision.* It saves the operator a second approval. It lost because the recorded
  terms hold no feature content, so nothing would notice the change.
- *A count of revisions, or the start time, to order two states.* It needs no history. A count lost because two machines
  that act on one revision at once reach the same count. The time lost because the clocks of two machines differ.
- *A best-effort publish before the store writes, as every other publish is.* A revision then needs no working anchor
  write. It lost because the machine that began the revision could abort it after another machine had written to the
  store, and the next step passed over a half-revised plan.
- *A sync that writes every verdict but those of a reopened criterion.* The other verdicts then reach the anchor at once.
  It lost because the anchor names the reopened criteria only when the revision has finished.

**Consequences.** The stage of a run can fall, so a reader takes a stage as the current state and never as proof that a
later step has not run before. From `submitted` on, a new feature that waits on this one stays the remedy.

A revision depends on the anchor write. Where it fails, the revision waits until it succeeds, and the run waits with it.

A takeover can end a verdict that the revision left alone: one of an unmerged slice that only the machine taking over
holds. The criterion is then judged again. The same holds for such a verdict of a criterion handed to a slice whose merge
that machine does not know of yet.

Two machines can still revise one plan at once, because no store offers a conditional write. The one that publishes first
goes on. The other gives way while it wrote nothing to the store, and an operator decides where it did.
