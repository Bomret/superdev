# 0330: An outside native blocker is a wait

**Status:** Accepted

**Amends:** [ADR 0011](0011-github-uses-native-relations.md), whose native relations count only the feature's own
slices as blockers.

## Context

A slice store's native blocker relation can name any issue. The GitHub and Forgejo seeds kept a blocker only when it
was a slice beneath the feature's anchor, and discarded and reported every other one. The Jira seed kept sibling
blockers on a shared anchor and left every other blocker unread. Anyone with Issues write can add a native blocker,
and the discard rule existed so that a stranger's relation could not stall a run on an issue that never closes.

The cost was that an operator who marked a slice as blocked by a bug to fix first, or by another feature's issue, saw
the relation ignored, and the slice ran anyway. A native blocker on a scope anchor was not read at all. Feature
ordering existed only as the anchor's `**Blocked by feature:**` line, which `/superdev:status` and `/superdev:afk`
read and `/superdev:implement` did not check.

## Decision

A native blocker that names an issue outside the feature is an **outside blocker**, and it is a wait on every slice
store seed: GitHub, Forgejo, and Jira.

- **On a slice** it holds that slice, read again each time implement weighs the slice, as a sibling blocker is.
- **On a scope anchor** it holds the whole feature. Each seed's **Read an anchor's dependencies** call returns it
  beside the `**Blocked by feature:**` line, which stays its own relation. The anchor waits while either is
  unsatisfied. `/superdev:status` groups the anchor as `waiting`, `/superdev:afk` leaves it out of its set, and
  `/superdev:implement` stops before any run root, names each wait, and asks whether to implement anyway, on every start. The
  conductor asks once for a shared anchor. The yes overrides anchor waits only, for that start, and records nothing; every slice still waits on its own outside
  blockers. On a single-slice feature the lone slice is the anchor, so its native blockers are read once, as anchor
  waits, and the yes covers them.
- **Satisfied** only when the issue is closed for a reason other than abandonment, as ADR 0326 reads an anchor
  dependency, or the store reports it deleted. A pull request satisfies it only once merged. A blocker the caller
  cannot read keeps the wait.
- **Never the feature itself.** The feature's own anchor named on a slice, and a slice of the feature named on its
  anchor, are no outside blockers: each is discarded and reported, since honouring it would wait forever.
- **Named, never silent.** Every place that holds work on an outside blocker names it by repository and number
  (INV-0242). The operator removes the relation on the host to proceed.

## Why

The operator who adds the relation means it. Visibility answers the stranger case: a wait that is always named
stalls nothing silently, and the operator who disagrees removes one relation on the host.

## Considered options

- **Keep discarding outside blockers.** No store reads and no new waits. Rejected: the relation the operator wrote is
  ignored, and the slice runs before the issue it waits on.
- **Ask the operator at run start before honouring each one.** Saves a wait the operator rejects. Not chosen: an
  unattended run cannot ask, and the answer has no home in the slice store.
- **A native epic blocker replaces the `**Blocked by feature:**` line.** One notation on GitHub and Forgejo. Not
  chosen: the anchor dependency stays a separate relation from a native blocker (`plan-contract.md`), existing lines
  would need a migration, and the Jira seed keeps its line.
- **Status reads slice-level outside blockers too.** A ready anchor whose every startable slice waits would show
  `waiting`. Not chosen: it costs one blocker read per open slice on the REST seeds, and implement's stop names the
  wait.

## Consequences

A store document an earlier seed wrote keeps discarding outside blockers until its owner runs `/superdev:setup`
again, which offers the new rule as a seed gap. `/superdev:plan` writes no native outside blocker: the operator adds
one on the host.
