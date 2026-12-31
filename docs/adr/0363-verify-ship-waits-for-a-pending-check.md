# 0363: Verify-ship waits for a check that is still pending

**Status:** Accepted

**Amended by:** [ADR 0366](0366-verify-ship-gives-an-unregistered-check-a-grace.md), under which an empty
check status, or one without the needed check, starts a wait too.

**Amends:** [ADR 0280](0280-ship-waits-for-the-named-checks-through-one-bounded-verb.md) and
[ADR 0296](0296-ship-waits-on-pending-checks-after-a-refused-merge.md), under which ship alone waits on CI.

**Context.** A Definition-of-Done criterion can name a CI run of the merge commit as its evidence. That run is often
still in flight when `/superdev:verify-ship` starts. Verify-ship offered the operator *verified*, *false*, *accept as
unverifiable*, or *later*, and agents improvised polling loops instead (#533).

**Decision.** Verify-ship first settles every open line it can observe at once. Where a line's evidence is a check still
pending on a known commit, it says so and asks nothing. It then waits through `scope.js ci --every --wait` for at most
60 minutes, in the background, once per commit and per invocation. After the wait it observes the line again, and only that
observation writes a verdict. A commit no check reports on starts no wait. A wait that ends without an answer leaves the
line with the answers it takes without a wait. The same holds on an attended, an unattended, and a conducted run.

**Considered options.**

- **Ask the operator before the wait.** Rejected: the wait is bounded and changes nothing, and an unattended run has
  nobody to ask.
- **Take a green wait as the verdict.** Rejected: the verb reads green for a commit no check reports on, and a green
  commit does not prove the criterion.

**Consequences.** A run of verify-ship can last an hour per commit it waits on. The wait covers every check on the
commit, so an unrelated slow check lengthens it.
