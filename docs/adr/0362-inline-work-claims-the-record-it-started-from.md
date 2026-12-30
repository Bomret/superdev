# 0362: Inline work claims the record it started from

**Status:** Accepted

**Amends:** [ADR 0281](0281-implement-claims-the-anchor-and-status-skips-another-persons-claim.md), whose claim covers a
scope anchor alone. [ADR 0346](0346-small-work-is-offered-inline-whatever-its-kind.md), whose inline work leaves only a
comment on its source record.

**Context.** Only `/superdev:implement` wrote a claim. Inline work ends before that command, so the triage record, plain
issue, or intent record it started from stayed unassigned. `/superdev:status` recommended the record to everyone while
the work ran. Inline work also never read whether somebody else held the record.

**Decision.** The claim covers a triage record, a plain issue, and an intent record too. After "inline here", the
off-ramp reads the assignees of each such record the work started from. That covers a record the argument asks to work
on inside longer text, and an intent record brainstorm or plan started from. It asks before it goes on with one
claimed by someone else. It reads the assignees again right before it cuts the worktree, and asks again, until no read
shows a set the operator did not judge. After a successful cut it only writes: it replaces the assignees with the
operator. A successful exit settles the intent record that seeded the plan. It leaves a comment naming the branch on
every other claimed record, which stays open. A stopped exit keeps the claim, because the branch and its work stay.
`/superdev:status` puts a triage record or an intent record claimed by someone else in its `claimed` bucket. An
untriaged item claimed by someone else keeps its bucket, names its assignees, and is never the recommended move.

**Considered options.**

- *Claim without asking or reading in status.* Rejected: it replaces another person's assignment silently, and status
  keeps recommending the record.
- *A comment at the start of the work.* Rejected: no command reads a comment as a claim.
- *A `claimed` row for every untriaged item somebody holds.* Rejected: the untriaged list is capped, and a store whose
  listing carries no assignees would need one read per open issue.

**Consequences.** Status makes one more read per unabsorbed triage record and per open intent record on a store whose
listing carries no assignees. An operator who discards inline work removes the assignment by hand. An assignee set
between the last read and the write, a span that holds the cut, is replaced without a question, so two operators can
still both claim one record. ADR 0281 states the same race for an anchor.
