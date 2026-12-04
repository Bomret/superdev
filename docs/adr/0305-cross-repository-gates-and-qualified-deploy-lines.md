# 0305: Cross-repository gates and qualified Deploy lines

**Status:** Accepted

**Amends:** [ADR 0285](0285-several-repositories-share-one-scope-anchor.md), whose shared anchor carried one Deploy line.

**Context.** A sibling blocker is satisfied by Jira Done, which a slice reaches when it merges into its own scope
branch. A consumer can need more: the producer's pull request merged into its base branch and the local base
fast-forwarded, or the producer's package published on a feed. `/superdev:abandon` also closes a slice as Done.

**Decision.** `/superdev:plan` may mark a cross-repository blocker as a **gate** with a `**Gate:** <kind> <producer
slice>` line on the gated slice, a `release` gate also naming the producer target it reads. Kind `base` clears once the producer's pull request merged into the base branch the
producer's own configuration names and the conductor fast-forwarded that checkout's local base. Kind `release` clears
once a deploy target's read-only `Version:` command in the producer's `docs/agents/deployment.md`, which the conductor
runs before the producer's merge and then on a fixed schedule after it, prints a version other than the one it printed
before the merge; plan refuses a `release` gate where no producer target declares that command. The `base` gate's
fast-forward is the second local-git write to a base branch INV-0001 admits. When a gate clears, the conductor writes `**Gate cleared:** <kind>
<producer component> [<version>]` on each gated slice, and implement counts a marked gate satisfied only by a matching
line. An unmarked cross-repository blocker keeps its Done meaning, and a blocker closed as Abandoned never satisfies
it. A shared anchor carries one `**Deploy (<component>):**` line per repository, each read only by its own repository.

**Considered options.**

- *Every cross-repository blocker is a release gate.* Not chosen: it changes the meaning of blockers already planned,
  and a producer with posture `none` never clears one.
- *Implement verifies each gate kind itself.* Not chosen: it needs cross-repository code-host reads inside a consumer
  run.
- *A Jira label for the gate.* Not chosen: a label cannot name which blocker it gates.
- *verify-ship records the released version.* Not chosen: it gives verify-ship a concept only the conductor needs, and
  the conductor would parse another repository's ledger.
