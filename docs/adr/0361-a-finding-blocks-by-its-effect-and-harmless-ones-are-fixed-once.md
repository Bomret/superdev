# 0361: A finding blocks by its effect, and harmless ones are fixed once

**Status:** Accepted

**Amended by:** [ADR 0370](0370-a-small-change-gets-one-reader.md), which lists the harmless findings of a small change and fixes none.

**Amends:** [ADR 0098](0098-the-fix-loop-fixes-every-finding-and-only-correctness-holds-the-stage.md) and
[ADR 0256](0256-an-attended-scope-review-fixes-every-finding-without-asking.md), whose cycles carry every finding.
[ADR 0174](0174-minor-only-verdicts-batch-their-fixes-and-continue-warm.md), whose Minor sweep gives way to the closing
batch. [ADR 0325](0325-a-defect-related-to-the-scope-is-fixed-in-the-run.md), whose related defects were all graded
Important or above. [ADR 0046](0046-a-deferred-finding-becomes-a-triage-record.md), whose record for a deferred finding is
withdrawn. [ADR 0170](0170-prompt-concept-overlap-is-judged-by-rule-equivalence.md) and
[ADR 0269](0269-reviewers-judge-prompt-prose-by-controlled-prose-sections.md), whose own grades and own end of the fix loop
give way to the one rule. [ADR 0138](0138-the-per-slice-simplicity-pass-runs-beside-the-first-slice-review.md) and
[ADR 0228](0228-an-ad-hoc-review-fixes-a-minor-only-remainder-inline.md), whose warranted cuts joined a scope's fix cycles.

## Context

The scope review of #1140 took 4 h 31 min after a build of 2 h 47 min. It gave 14 whole-branch reports and 15 Important
findings, 7 of them in older code and 3 caused by the review's own fixes (#1194). Each fix added code, the new code
brought findings, and every finding had to be fixed. Harmless remarks filed as records were each handled alone, and that
work produced further records.

A review serves the merge decision. Only a finding that would change that decision justifies another round.

## Decision

1. One rule grades every finding of a slice review, a scope review, and an ad-hoc review. A finding is **blocking** when
   the reviewer names a concrete case in which it loses work, merges something wrongly, breaks a Definition-of-Done
   criterion, stops a user in normal use, or exposes a secret or lets someone do what they may not. Red test evidence
   blocks too, unless the operator set it aside. Every other finding is **harmless**. A related defect in older code is
   graded the same way. Critical and Important name blocking findings, and Minor names harmless ones.
2. Fix cycles carry blocking findings alone, at most three. An operator who starts a review again after a stop at the cap gives
   it three new ones.
3. The run fixes its harmless findings in one **closing batch** after the blocking ones, at both tiers. It covers the
   slice reviews, the full review, warranted cuts, and related older code. One reviewer reads the batch once. It raises
   what the batch broke, and a blocking defect it meets there whatever its cause. A break is fixed or the change is taken
   back, and only that spot is read again, in at most three cycles of the batch's own. A break still open then is taken
   back, so the batch never blocks. New harmless remarks are listed once in the report.
4. A fix in the batch changes no behavior a criterion fixes. The implementer reports such a change and leaves it out.
5. A harmless finding of the scope never becomes a triage record. A deferred finding, a suggestion for a capability no
   criterion names, goes to the pull request and the report alone. A blocking related defect keeps its record and its
   ledger bullet, and an unrelated defect keeps its record.
6. A blocking finding that returns in another form after its fix stops the cycles. The run names the finding, its earlier
   fixes, and the rule behind it, and asks the operator with two ways to change that rule. One more fix follows the
   answer, also after the third cycle, and changes the recorded rule together with the code. Where the rule is a
   criterion, one of the two ways accepts that criterion as unmet. An unattended run stops there.

## Consequences

A defect whose harm no reviewer can name is treated as harmless, so a merge can carry one that nobody recognized. A
harmless finding met after the batch is dropped once the report has listed it.
