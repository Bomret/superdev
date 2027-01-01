# 0371: Each defect of a fix feature has its own reproduction

**Status:** Accepted

**Amends:** [ADR 0271](0271-plan-review-and-doc-pass-references-are-written-as-prompt-concepts.md), whose reproduction
rule makes every other `behavior` slice of a `fix` feature depend on one reproduction slice.

## Context

A `fix` feature can repair several independent defects, as one planned from a repository sweep does. One such plan had
14 slices in unrelated areas. Each `behavior` slice waited for the one reproduction slice, so no two could run in
parallel (issue #535).

## Decision

1. Each defect that a `behavior` slice of a `fix` feature repairs has its own red-capable command. The command is a
   leading acceptance criterion of exactly one `behavior` slice. A slice that reproduces several defects leads with one
   command for each.
2. Another `behavior` slice that repairs the same defect depends on that slice, directly or through other slices. This
   stays the one exception to the rule that a slice depends on another only if it cannot be green without it.
3. Two symptoms are one defect only when the `spec` of the slice that reproduces it names the cause they
   share. Otherwise they are separate defects.
4. Each slice of a `fix` feature names in its `spec` each defect it repairs, or says that it repairs none. The reviewer
   of a plan gets no interview text, only the drafts and the code, so the drafts are its one source for this. A
   `behavior` slice that repairs none skips the diagnosis loop.
5. A defect that no `behavior` slice repairs has the reason why no command reproduces it in the `spec` of the first slice
   that repairs it. A ticket for finished inline work gives this reason for each defect that had no failed command,
   whatever the type of its slice.
6. `slice-readiness-reviewer` checks the rule for each defect. It also reports a slice that depends on the reproduction
   of a defect it does not repair, when its `spec` gives no ordinary reason. Its Split candidate finding leaves out only
   the dependents that repair a defect the slice reproduces.

## Considered options

- *One reproduction for each feature, with only the slices of its defect behind it.* Rejected: the plan then holds no
  evidence that the other defects exist.
