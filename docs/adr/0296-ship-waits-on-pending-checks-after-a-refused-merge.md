# 0296: Ship waits on pending checks after a refused merge

**Status:** Accepted

**Amended by:** [ADR 0363](0363-verify-ship-waits-for-a-pending-check.md), under which verify-ship
waits on a pending check too.

**Amends:** [ADR 0280](0280-ship-waits-for-the-named-checks-through-one-bounded-verb.md): ship also waits after the
host refuses its merge.

**Context.** A code host's branch protection can require status checks that the `## CI` section does not name. A
`## CI` section names only checks that run the full suite (ADR 0255), so a required lint check stays out of it. Ship
then passes its own gate, and the host refuses the pinned merge because a required check is still pending. Ship relayed
the refusal and merged nothing. Operators answered "ship when green", and the agent improvised polling loops, in one
adopter session for about three hours.

**Decision.** When the host refuses ship's pinned merge, ship reads the check status of the merged head once. The
refusal's cause is not read: `gh pr merge` reports no HTTP status, and a refusal with no pending check is relayed
anyway. When a reported check is still pending, ship waits through `scope.js ci --every --wait`, under the merge
consent already given. That verb judges every reported check and ignores the `## CI` section. Ship then retries the
same pinned merge once. When no check is pending, ship relays the refusal as before. Ship reads no branch protection.
The host stays the judge of which checks a merge requires.

**Considered options.**

- **Setup reads the base branch's protection and proposes the required checks for `## CI`.** Rejected: a required
  check can run only part of the suite. Naming it in `## CI` lets it stand in for the full suite (ADR 0255).
- **Ship reads the required checks before the merge and waits on them.** Rejected: GitHub's documentation states no
  permission under which a non-admin caller can read a branch's required checks. Forgejo's required contexts are glob
  patterns, which `scope.js ci` must match. The refused merge shows the same need with neither cost.
- **Ship's pre-merge gate warns when protection requires checks that `## CI` does not list.** Rejected: it needs the
  same protection read, and the wait after a refusal makes the warning redundant.
