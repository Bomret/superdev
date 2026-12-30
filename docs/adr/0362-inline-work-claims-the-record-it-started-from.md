# 0362: Inline work claims the record it started from

**Status:** Accepted

**Amends:** [ADR 0281](0281-implement-claims-the-anchor-and-status-skips-another-persons-claim.md), whose claim covers a
scope anchor alone. [ADR 0346](0346-small-work-is-offered-inline-whatever-its-kind.md), whose inline work leaves only a
comment on its source record.

**Context.** Only `/superdev:implement` wrote a claim. Inline work ends before that command, so the triage record or plain
issue it started from stayed unassigned until a comment at the successful exit. `/superdev:status` recommended the
record to everyone in the meantime. Inline work also never read whether somebody else held the record.

**Decision.** The claim covers a triage record and a plain issue too. After "inline here", the off-ramp reads the
assignees of each record the work started from. It asks before it cuts a worktree for one claimed by someone else. Once
the worktree is cut, it reads the assignees again and replaces them with the operator. A stopped exit keeps the claim,
because the branch and its work stay. `/superdev:status` puts a triage record claimed by someone else in its `claimed`
bucket. An untriaged item claimed by someone else keeps its bucket, names its assignees, and is never the recommended
move.

**Considered options.**

- *Claim without asking or reading in status.* Rejected: it replaces another person's assignment silently, and status
  keeps recommending the record.
- *A comment at the start of the work.* Rejected: no command reads a comment as a claim.
- *A `claimed` row for every untriaged item somebody holds.* Rejected: the untriaged list is capped, and a store whose
  listing carries no assignees would need one read per open issue.

**Consequences.** Status makes one more read per unabsorbed triage record on a store whose listing carries no
assignees. An operator who discards inline work removes the assignment by hand. Two operators can still both claim one
record in the moment between the second read and the write, as ADR 0281 states for an anchor.
