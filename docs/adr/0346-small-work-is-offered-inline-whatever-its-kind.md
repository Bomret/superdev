# 0346: Small work is offered inline, whatever its kind

**Status:** Accepted

**Amended by:** [ADR 0362](0362-inline-work-claims-the-record-it-started-from.md).

**Amended by:** [ADR 0369](0369-finished-inline-work-can-become-an-ordinary-run.md), whose successful exit can hand the
work to the chain.

**Amends:** [ADR 0228](0228-an-ad-hoc-review-fixes-a-minor-only-remainder-inline.md), whose inline fix takes a Minor-only
remainder.

**Context.** The inline off-ramp was offered at the end of the interview, and only for a scope with no `behavior` slice.
Plan never offered it on a `fix` or on work absorbed from a triage record. An ad-hoc review sent every Critical and
Important finding to `/superdev:plan`. A small bug fix then cost an interview, slices, a scope branch, a pull request,
ship, and wrap-up, more than the fix itself.

**Decision.** Four conditions decide whether work is small, and its kind does not. What to do is clear, with no design
decision open. It fits one session and one diff the operator can review in one go. It needs no new ADR, no new
invariant, and no target-architecture change. One revert undoes it.

- **The offer.** `/superdev:brainstorm` and a new `/superdev:plan` offer inline before the interview when a short look
  at the code shows that all four hold. They offer it at the later point when only the interview shows it. A declined
  offer is not repeated in that run.
- **The proof.** Inline work that repairs a defect or changes behavior starts with a test that fails without the
  change. It ends with one run of the repository's complete selector. The changed test files run instead where the
  repository has no usable selector. A repository with no test command records that no test ran.
- **The second look.** The four conditions are judged again against the real diff before the exit report. Work that
  breaks one stops, keeps its branch, and offers `/superdev:plan` with that branch as input. The seeded intent and the
  drafts are settled at the exit report, so a stop loses neither.
- **The review.** An ad-hoc review's inline fix takes Critical and Important findings too, when they all meet the four
  conditions. It keeps its one cycle and its reviewed tip as the base. Its closing run follows **The proof**, and the
  second look runs before the re-review. A kept fix branch names `/superdev:plan` while the re-review still lists any
  item, a Minor included.
- **A triage record.** Inline work that started from one leaves a comment naming the branch. The record stays open,
  because the work is not merged yet.

**Considered options.**

- *A threshold of files or lines.* Deferred: nobody knows those numbers before the work.
- *An offer on every scope.* Deferred: on large work the question is noise.
- *The off-ramp instead of the inline fix after a review.* Deferred: it cuts from the main working tree's `HEAD`. That
  commit can differ from the reviewed code.

**Consequences.** The early offer rests on a forecast, so a wrong one surfaces at the second look, after work was
spent. Inline work gets no scope review. The failing test and the selector run stand in for it, and the exit report
offers an ad-hoc review.
