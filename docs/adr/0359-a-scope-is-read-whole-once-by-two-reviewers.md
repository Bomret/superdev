# 0359: A scope is read whole once, by two reviewers

**Status:** Accepted

**Amended by:** [ADR 0370](0370-a-small-change-gets-one-reader.md), which gives a small change one reviewer.

**Amends:** [ADR 0273](0273-every-scope-re-review-continues-warm-and-a-repeat-review-reads-the-delta.md), whose reviewed
tip was recorded on a clean exit alone and whose fresh reviewer after a failed resume read the whole range.

## Context

A stop with a finding open cleared the reviewed tip, and so did a stop at the cap. A changed Definition of Done voided it.
Each led to another read of the whole branch. One reviewer also read the whole change alone, and named files it had not
read (#1194).

## Decision

1. The first full review of a scope dispatches two reviewers side by side. `final-reviewer` reads the changed code files
   and judges the Definition of Done. `test-reviewer` reads the changed test files and judges whether each test proves
   what its name claims. The test paths of `docs/agents/verification.md` split the files. Every changed file belongs to
   exactly one of them, a deleted or renamed file included. A scope whose changed files are all of one kind gets one
   reviewer, `final-reviewer`.
2. A file a reviewer names as unread goes back to a reviewer until none is left or nobody could read it. A failed or
   denied reviewer is replaced for its own files alone. The review is recorded once every part has returned.
3. Every tip a review judged is recorded, findings open or not. The record holds the open findings, the fix cycles
   spent, and the state of the closing batch. A later review continues from it and reads only the later commits with their
   **Reach**. A fresh reviewer that takes over from a failed one gets that same subject.
4. A changed Definition of Done voids no record. The reviewer judges every criterion again and opens only the code each
   one needs.
5. The whole range is read again only when the record or its findings are missing or damaged, or when git cannot show
   what changed. The findings stay on their machine, so a review on another machine with findings open reads the whole
   range.

## Consequences

Two later whole reads of #1140 missed the same defect, so a second whole read is no safety net this decision removes. A
defect the first review misses is found only where a later commit reaches it.
