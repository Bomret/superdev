# 0311: A cross-repository criterion belongs to its integrating repository

**Status:** Accepted

**Amends:** [ADR 0285](0285-several-repositories-share-one-scope-anchor.md), whose run init alone stopped on a line
naming slices of two repositories.

**Amended by:** [ADR 0344](0344-a-criterion-each-repository-can-verify-alone-is-one-line-per-repository.md), under which
a criterion each repository can verify alone is written once per repository.

**Context.** On a shared anchor each Definition-of-Done line belongs to one repository's run (ADR 0285). An
end-to-end criterion, such as a module author declaring a slot in one repository and a host delivering through it in
another, names slices of several repositories by nature. `/superdev:plan` wrote such a line and its checks let it
through. Run init then refused it in every participant at once, mid-conduct. The conducted sessions then edited the
anchor concurrently. Splitting the line per repository satisfies run init. It leaves no run verifying that the
pieces work together.

**Decision.** A criterion naming slices of several repositories belongs to its **integrating repository**. That is
the participant whose tagged slice waits on the criterion's slices in every other repository. The wait runs over the
participant's own blockers and over gates (ADR 0305). A gate reaches every slice of the producer's repository. An
unmarked blocker in another repository reaches nothing.

`/superdev:plan` keeps the criterion whole and tags it with the integrating repository's slices alone. Its anchor
check is `scope.js dod-check` with the plan's slice-to-component map and its gates. The check:

- refuses every line whose owner cannot be told, before any store write;
- names the derived owner of each cross-repository line;
- holds each repository's own `Reachable:` and `Release risk:` lines.

No owner, or a tie, asks the operator once for that line: mark a gate, or name the owner. `/superdev:conduct` runs
`scope.js dod-own` for every participant before it
starts any session, so a refusal reaches the operator once and no session edits the anchor for it. Run init's
refusal stays the backstop.

**Considered options.**

- *One line per repository.* Not chosen: it passes run init and drops the end-to-end check.
- *An anchor-level integration line no participant owns.* Deferred: exact, but it needs a new line kind and an actor
  that verifies after every repository shipped, and the conductor builds and verifies nothing.
- *An owner-qualified slice tag (`A-1, B-2 (web)`).* Not chosen: it keeps the producer slices on the line, at the cost
  of a tag form every DoD verb parses and `dod.md` trims. The owner's slices alone already tell the owner.
- *Derive the owner over every `depends-on` edge.* Not chosen: an unmarked sibling blocker clears at Done, when the
  producer merged into its own scope branch, so the owner would verify against code its checkout cannot see.
- *Conduct merges identical relayed refusals.* Not chosen: refusals carry component-specific lines, so comparing text
  is fragile, and a check before any start meets the refusal once by construction.

**Consequences.** The integrating repository's run verifies the whole criterion after its gates cleared, against
producer work on base or released. A plan asks one more question per cross-repository line without a gated owner.
`dod-own`'s fix for such a line points to the integrating repository's slices. A later append keeps the owner the plan
picked for a line, because the line's tag names only the owner's slices.
