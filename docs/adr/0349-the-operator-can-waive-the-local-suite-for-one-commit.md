# 0349: The operator can waive the local suite result for one commit

**Status:** Accepted

**Amends:** [ADR 0255](0255-ship-owns-the-full-suite-evidence-and-ci-can-carry-it.md), whose local path merged only on
green evidence and whose review took every red local record as a Critical finding.

## Context

Where `docs/agents/verification.md` names no CI check, ship takes its full-suite evidence from a local run. A run that
ends red, denied, or without a verdict merges nothing. The cause can lie outside the scope: a package feed that limits
requests, a missing `docker`, a suite the machine cannot finish. The operator's only way past it was a merge by hand on
the code host.

A red run at implement's run handoff also stopped the scope before ship. The scope review took it as a Critical finding, used its
three fix cycles on a failure no code change could repair, and never reached ship.

## Decision

1. **A Suite waiver is the operator's answer, for one commit.** Ship and the scope review each ask for one, and neither
   answer stands for the other.
2. **Ship asks after a run, never before one.** It asks after its local run or failing carry run at a tip ended red,
   denied, or without a verdict. A one-file failure gets its recorded rerun first. A yes lets that exact commit merge.
   Any new commit voids it, a Markdown-only one included.
3. **The scope review asks before its first reviewer dispatch.** A yes sets the red local record at the named commit
   aside, so it raises no finding. It approves no merge, and ship still takes its own evidence.
4. **Only an attended or a conducted run asks.** An unattended run asks nothing and takes the exit it has without a
   waiver. It honors a waiver the operator already gave. No merge consent counts as a waiver.
5. **`scope.js` holds the record the gates read.** The ledger carries a waiver line of its own, and the verbs that judge
   the suite record read it. The suite record keeps `red`, `denied`, or nothing. A run adopted from its anchor takes no
   waiver over, because anyone who can edit the issue can edit the anchor.
6. **A `**Degraded:**` bullet tells people.** It names the commit, how the run ended, the failed test files where known,
   and the operator's own words where they gave any. The question says those words are published. No gate reads the bullet.
7. **Named CI checks and an invalidated suite record take no waiver.** The review writes that invalidation for an
   unresolved defect, which is a fault in the code.

## Considered options

- **A waiver offered before the run.** Rejected: every ship without reusable evidence would ask one more question, and a
  waiver could hide a real failure nobody saw. Stopping a slow run reaches the same question.
- **A waiver at ship alone.** Rejected: a red result at the run handoff stops the scope in review, before ship starts.
- **The `**Degraded:**` bullet as the record the gates read.** Rejected: adopting a run restores those bullets from the
  issue text, so an issue edit could open the merge of a red commit.

## Consequences

- A squash commit on base can carry a red, denied, or unfinished local suite. The published run state says so.
- One ship can ask the waiver question more than once, when a base merge makes a new commit whose run also fails.
- The operator's words reach the issue. Those of a review waiver given before the pull request opens reach the pull request's
  text too. ADR 0345 keeps such words out of the consent record, because a yes needs no reason and a waiver's reader does.
