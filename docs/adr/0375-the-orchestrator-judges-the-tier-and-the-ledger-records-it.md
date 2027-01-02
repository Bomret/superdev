# 0375: The orchestrator judges the tier, and the ledger records it

**Status:** Accepted

**Amends:** [ADR 0243](0243-the-tier-counts-behavior-slices-and-the-controller-builds-tiny-slices.md), whose Decision 1
derives the tier from the number of `behavior` slices. Its tiny slice and its authorship rule for a `full` run stand,
except for the denied slice review that Decision 6 names.
[ADR 0039](0039-the-unattended-block-keys-on-authorship-not-on-denial.md), whose authorship proxy reads the tier alone.
[ADR 0210](0210-the-full-tier-skips-the-whole-scope-simplicity-pass-only-for-an-all-behavior-scope.md), whose skip reads
the tier and the slice types alone.
[ADR 0029](0029-the-controller-routes-the-playbook-runs-the-whole-tier.md), under which the tier is known before run init
and each playbook opens with run init.

## Context

The tier followed the number of `behavior` slices. The number says nothing about the size or the risk of a slice. Several
small slices paid for slicetrees, dispatches, and slice reviews they did not need. Two or three large or risky slices were
built inline with no slice review. The orchestrator already judges the size and the risk of each dispatch (ADR 0357).

A count can be derived again by every reader. A judgment cannot, so every reader after a resume, on another machine, or in
the scope review needs the recorded one.

## Decision

1. The controller judges one tier for the whole run from the size and the risk of all its slices. It asks the operator
   nothing for it. It judges once run init has left a ledger, before it reads a playbook. An epic that carries an
   integration branch is always `full`.
2. The ledger records the tier and its reason. Every reader takes the recorded tier. A tier that is missing or cannot be
   read is `unknown`, and each reader takes its strictest answer. Implement judges and records where no tier stands.
3. `slice-readiness-reviewer` recommends a tier with its reason, and the plan saves it on the scope anchor. It is advice. The
   controller can depart from it in either direction, and the recorded reason then says why.
4. A `lite` run can move up to `full` after a finished slice while slices remain. The record comes first, then a publish,
   then the first slicetree. A failed publish stops nothing. Where the plan itself is cut wrongly, the run stops and names a
   plan revision.
5. A run goes from `full` to `lite` only after a plan revision that added, edited, or dropped a slice. Such a revision marks
   the record `unjudged`, which reads as `unknown`, and the next implement start judges again.
6. The ledger names every slice that was built or started at `lite`. It also names every slice started before any
   readable record, because nothing tells how that slice was built. A run that holds one counts as written by the
   controller for a denied verification dispatch, and its scope review runs the over-engineering pass. Such a slice gets no
   slice review after a move up, because the scope review reads the whole range. While a named slice is not merged, a
   denied slice review counts as written by the controller too. Its review range can hold the controller's commits.

## Consequences

- An unattended run can choose `lite` against the recommendation. The recorded reason shows it, and nothing blocks it.
- One risky slice among small ones puts the whole run on `full`.
- A plugin version without this rule ignores the record and counts slices. A run that changes versions can change its tier.
- The slice graph and the touch map follow the number and the shape of the slices, because a plan knows no certain tier.
