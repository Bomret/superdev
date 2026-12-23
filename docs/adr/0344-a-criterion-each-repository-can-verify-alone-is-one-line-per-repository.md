# 0344: A criterion each repository can verify alone is one line per repository

**Status:** Accepted

**Amends:** [ADR 0311](0311-a-cross-repository-criterion-belongs-to-its-integrating-repository.md), whose rule covers a
criterion that holds only when several repositories work together.

**Context.** ADR 0311 keeps every criterion naming slices of several repositories whole, under its integrating
repository. A plan over four repositories wrote "the suites of all four repositories are green" as one line owned by one
of them. That repository's run could verify its own suite alone, so the operator accepted the line by hand.

**Decision.** `/superdev:plan` asks of each such criterion whether each repository's run can verify its part from its own
checkout, with no other repository's work present. Where it can, the criterion is written once per participating
repository it applies to, each line worded about that repository and owned by it. A repository with no slice on the
anchor gets no line, and a sibling repository gets one only while every slice it holds there reads `todo`: a run
started later reads the anchor again, and one further on may never read a new line. A slice the plan drafts counts as
on the anchor and as `todo`. Plan names each repository left without a line to the operator. Where a repository cannot
verify its part alone, ADR 0311 holds. A criterion holding both kinds is split into both.

**Considered options.**

- *An anchor-level line no participant owns.* Deferred: it needs a new line kind and an actor that verifies after every
  repository shipped, and a criterion of this kind splits without loss.

**Consequences.** No end-to-end check is lost, because a criterion that needs the repositories together stays whole. The
test is a judgment about the criterion's meaning, so plan's prose holds it, and `scope.js dod-check` accepts either form. An
append leaves a sibling repository's existing line as it stands and names it to the operator, because a live run there
pairs its own copy with the anchor by text and tag.
