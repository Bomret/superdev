# 0372: A removal needs proof

**Status:** Accepted

**Amends:** [ADR 0118](0118-review-and-fix-model-tiers-follow-measured-evidence.md), whose condition for a recommended
cut is the documented rules alone.
[ADR 0138](0138-the-per-slice-simplicity-pass-runs-beside-the-first-slice-review.md), whose controller judges a cut
against those rules and names a declined cut with the rule it would break.
[ADR 0219](0219-every-doc-pass-gets-a-reader-test.md), whose reader test always gets the docs the doc-writer judged
current. Its empty file list
covers only a pass that judged no doc relevant.
[ADR 0228](0228-an-ad-hoc-review-fixes-a-minor-only-remainder-inline.md), whose decision 5 warrants a cut by the
documented rules alone.

## Context

A review can recommend a cut because nothing uses the code. A documentation pass can find a claim that it has no way to
check. Judged by the documented rules alone, a cut can remove code that a requirement names or that something still
reaches. A failed read of a knowledge-base page looks the same as a missing page. A doc-writer that ends without its
report leaves nobody to say which docs it judged current.

## Decision

A pass removes nothing on a claim it could not prove, and it reports that claim. This is the shared reason behind the
rules below. It adds no rule for any other removal.

1. **A cut is warranted only when it meets every condition:**
   - It honors the rules the repository documents for itself. A repository that documents none meets this condition.
   - It removes nothing the work is required to have. The Definition of Done and each slice's `spec` and `acceptance`
     state that. On an ad-hoc review, the review's `acceptance` text states it. That text comes from the description the
     request ends with, or from the tracker items the commits reference. An ad-hoc review with neither meets this
     condition.
   - It rests on no unconfirmed claim of no use. This condition covers only a cut with one of two kinds of claim. One
     claims that code has no caller, no use, or no setter. The other counts the callers or implementations of code. The
     reviewer names the terms it searched for.
     The controller repeats that search and adds each way to reach the code that it left out. The condition holds when
     the search confirms the claim and no caller outside the repository is possible. A published API allows one.
2. **A declined cut is named.** The report gives the condition the cut fails and the rule, requirement, or use behind it.
   This holds for a slice's first review, a scope review, an ad-hoc review, and a **One-reader review** alike.
3. **An unproven documentation claim stays.** A claim marked `unverified:` stays as it stands, and the report lists it,
   unless the code contradicts it. The report names a knowledge-base page whose live read failed as not checked, never
   as missing.
4. **A doc-writer without a report is asked once more.** A reply is no report when it lacks the docs the writer changed,
   or lacks the docs it judged current and a reason for judging none. What the writer left settles a second such reply,
   or none. Its uncommitted edits come first. The run commits a correct one, which counts as the writer's commit, and
   reverts a wrong one. An edit that stood before the dispatch, or one that nobody can attribute to the writer, stays,
   and the report names it. The main pass is a writer dispatch that is no fix round. The outcome then follows from what
   the writer left:
   - **A commit or a staged page, in the main pass** → the reader tests each doc the writer changed and did not delete.
     The report says that the writer gave no report and that the docs it judged current are unknown.
   - **Neither, in the main pass** → the run reconciles the docs inline, in every posture. The reader tests the docs that
     reconcile changed or judged current.
   - **The fix round after the reader's findings** → the report lists each finding that stays open as unresolved.
   - **The fix round for an open `docs` criterion** → the run judges its criteria again.
   - **Either fix round that left neither** → the run reconciles inline what that round was handed.

   No reader follows a fix round.
5. **A pass that left only deletions has an empty file list** when the list holds no doc and no staged page. It dispatches
   no reader. The report relays the writer's reason, or names the deletions where there is none.

ADR 0228, ADR 0361, and ADR 0370 state when a warranted cut is fixed. This record does not change that.

## Consequences

A cut that claims no use costs a second search. Code whose use nobody could rule out stays, and the report names it.
Where a doc-writer in the main pass left a commit or a staged page but no report, the docs it judged current go
untested. The report says that they are unknown.
