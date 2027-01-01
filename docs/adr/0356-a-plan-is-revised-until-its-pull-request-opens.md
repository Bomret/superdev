# 0356: A plan is revised until its feature is submitted

**Status:** Accepted

**Amended by:** [ADR 0368](0368-jira-anchors-carry-one-run-state-section-per-repository.md),
under which the comparison of plan revisions also holds on an Atlassian Document Format body.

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
   record stays as it is, except a lone slice's whose feature gains an epic. That slice's anchor lines and labels move
   there, it gets its parent link, and its issue is closed. A started slice is edited and never dropped, because at the
   `lite` tier its commits already sit on the scope branch.
2. A revision moves a run past `implementing` back to `implementing`. It is the one backward stage move.
3. The slice store is written first. One `scope.js` verb then rewrites the slice table and `dod.md` from the store. A
   revision that broke off is finished by a second one, and implement builds nothing until then.
4. An existing record is edited by section. Everything outside the named sections stays as it was, in Markdown and in
   Atlassian Document Format.
5. A revision withdraws every standing merge consent, because the operator approved different content.
6. The ledger holds the history of the run's plan revisions: one entry for each begin, replacement, abort, and finish. Each
   begin and each replacement has a random id. The published run state carries the history.

   Of two states of one run, the one whose history goes on from the other's is the newer one. An aborted revision counts on
   neither side, unless another machine replaced it. A standing revision that wrote nothing to the store does not make its
   machine the newer one. The machine takes the news of the others, and the revision stays unfinished there. The revision
   ends where the feature was submitted.
7. Only the machine that holds the local record of a standing revision finishes or aborts it. Every other machine refuses,
   says when the revision began, and changes nothing.

   Where the machine or its record is lost, an operator replaces the revision from another machine, on an explicit yes. The
   replacement is written onto the anchor first, before the interview. It is written only while the anchor shows no other
   revision and no other plan than the ledger. The ledger takes it from the body read back. A replacement that does not land
   is dropped, and nothing changes.

   After the replacement, the plan is made again from the issues as they stand. The record of the replaced revision
   counts no more once its machine follows the anchor at its next start.
8. `scope.js publish` reads the anchor body and prints the new one. It refuses where the anchor's history holds an entry
   the ledger lacks, because the step that publishes then began before the revision. A machine without the record also
   refuses where the anchor shows another plan of the standing revision.
9. A finished revision's entry names each criterion the revision opened again, as a digest of its text. A machine that
   follows opens those criteria and keeps every other verdict. The entry of a standing revision names the criteria its
   stored plan opens again. A switch takes the anchor's text of that entry, so a start stores its plan again before the
   publish. Two entries are the same where event and id agree, so a changed plan stays one revision.
10. No store write of a revision starts until its publish has landed. The anchor, read back, must show the ledger's newest
    history entry as its own newest one. `revise published` checks this, and `revise writing` refuses until it has passed.

    Every second start needs a new check, because another machine can have replaced the revision since the last one. The
    procedure takes that check before `revise apply` too where every write has landed, and no verb refuses there. A start that
    held the interview follows the run once more before its publish. Another machine can have moved the run on during the
    interview.

    A failed publish leaves the revision unfinished, and a second start publishes first. A changed plan that opens other
    criteria again publishes again before its next write. A store that carries no run state is exempt. The writes land in
    the plan's order.
11. A run writes no verdict onto the anchor while the anchor's history holds an entry its ledger lacks. It also writes
    none while a revision stands in that run. `dod-sync`, and `dod-line` on an anchor body, refuse. The verdicts stay in
    `dod.md` and reach the anchor once the machine has followed the revision. `dod-line` finds the run by the branch the
    anchor publishes, because the store documents' tick call names no run.

    An Atlassian Document Format body is an exception, because no verb reads the history in it: `dod-sync --adf` refuses
    only while a revision stands in the run, and `dod-line --adf` makes no check.
12. When a machine merges the anchor's criteria into `dod.md`, a criterion that the anchor gives to another slice takes
    no verdict of its old owner. The exception is a criterion whose new owner the ledger there reads as merged. A
    machine that follows a revision also counts a slice the published run state reads as merged. A tag rewritten from a
    slice id to its store reference names the same slice.
13. A machine that replaced a revision lists criteria in `reopened`. The list holds each criterion that an earlier plan
    of that revision opened again and that stands open on the anchor. `revise check` and `revise apply` refuse
    otherwise.
14. The epic of a single-slice feature that gains a slice is created with the run state in its body. The former lone slice
    keeps its own copy, and every publish of the revision reaches both. No other write starts before the epic, read back,
    shows the revision. Its body takes the history the lone slice shows, aborted revisions included. At the end the copy on the lone slice names the epic, and `follow` sends a machine that still reads
    the lone slice there.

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
  store. The next step then passed over a half-revised plan.
- *A sync that writes every verdict but those of a reopened criterion.* The other verdicts then reach the anchor at once.
  It lost because the anchor names the reopened criteria only when the revision has finished.

- *Moving the run state from the lone slice to the epic.* One record then carries it at any time. It lost because the
  ledgers of the other machines name the lone slice, so a machine that reads it there would find no revision.
- *An automatic takeover by any machine that starts a revision again.* It needs no question and no lost machine. It lost
  because no store offers a lock. Two machines that act on one revision could each create the same issue, and each end the
  verdicts the other had kept.
- *A replacement that opens every criterion its own copy alone notes.* It needs no digest in a standing entry. It lost because
  it ends verdicts of criteria the revision never touched.

**Consequences.** The stage of a run can fall. A reader therefore takes a stage as the current state, and never as proof
that a later step has not run before. From `submitted` on, a new feature that waits on this one stays the remedy.

A revision stops while the git remote does not answer, unlike every other step, which goes on with the local run. The
step cannot tell then whether another machine replaced the revision or merged a slice.

A revision depends on the anchor write. Where it fails, the revision waits until it succeeds, and the run waits with it.

A replacement opens a criterion that an earlier published plan of the same revision opened again, also where the new plan
leaves it alone. That plan was approved, and whether its anchor write landed is unknown to the machine that replaces it.

A former lone slice keeps a `## Run state` section for good. A reader takes its `**Anchor:**` line as the way to the epic.

A replaced machine that is still writing goes on until its next start, because nothing in a store stops it. The question
before a replacement names that risk, and the operator answers for it.

Two machines can still revise one plan at once, because no store offers a conditional write. The one that publishes first
goes on. The other gives way while it wrote nothing to the store, and an operator decides where it did.
