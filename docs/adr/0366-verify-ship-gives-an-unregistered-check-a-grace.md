# 0366: Verify-ship gives an unregistered check a grace of five minutes

**Status:** Accepted

**Amends:** [ADR 0363](0363-verify-ship-waits-for-a-pending-check.md), under which a commit no check reports on starts
no wait.

**Context.** Verify-ship starts right after the merge. The code host can register the merge commit's checks a moment
later, and one after another. An empty check status reads the same for a check that is not registered yet and for one
that never comes. Only a time limit tells them apart (#1232).

**Decision.** Verify-ship also waits when the check status is empty or lacks the check an open criterion rests on. A
criterion that rests on every check of the commit takes this wait too, because a status read cannot show that all checks
have registered. For such a wait, verify-ship passes `scope.js ci --every --wait` the option `--grace 300`.

For the first 300 s of the wait, a read with no pending check does not end it. After that, the `--every` wait ends as it
does without the option, and the 60-minute deadline bounds the whole wait. A check that is still missing at the end
never counts as passed. Its line takes the answers it takes without a wait.

**Considered options.**

- **Measure the grace from the commit's date.** Rejected: a fast-forward merge keeps the old date, so it would get no
  grace.
- **Cover the empty read alone.** Rejected: a fast unrelated check would end the wait before the needed one registers.

**Consequences.** A wait with the grace that ends with a verdict lasts at least five minutes, also when the check turns
green earlier. The five minutes are an assumption, not a measured registration time.
