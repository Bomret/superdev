# 0365: A live-system criterion stays in the Definition of Done

**Status:** Accepted

**Amends:** [ADR 0084](0084-verifying-a-definition-of-done-criterion-observes-only.md) and
[ADR 0133](0133-every-plan-carries-release-risk-criteria.md), whose planning side has `/superdev:plan` offer to keep a
criterion verifiable only on a live system out of the Definition of Done.

## Context

ADR 0084 gave `/superdev:plan` that offer when no chain step ran after the merge. ADR 0133 exempted the `Release risk:`
criteria from it. `/superdev:verify-ship` observes a shipped scope's open criteria on the deployed system (ADR 0106), so
a live-system criterion has a step that settles it. A criterion the plan keeps out is on no checklist, and no step looks
for it (#1027, #1028).

## Decision

1. A criterion true only after a deploy, a migration, or another outward-facing change stays in the Definition of Done
   and names the deploy it needs. `/superdev:plan` makes no offer to keep it out.
2. The scope review notes it `ceiling:`, and `/superdev:verify-ship` observes it after the deploy.
3. The outcome of a post-merge runbook is such a criterion. The runbook's steps go in the delivering slice's `spec`.
4. One rule covers every live-system criterion, a `Release risk:` criterion included. The rest of ADR 0084 and ADR 0133
   stands.

## Consequences

A shipped scope with a live-system criterion stays open until `/superdev:verify-ship` settles that line.
