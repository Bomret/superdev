# 0369: Finished inline work can become an ordinary run

**Status:** Accepted

**Amends:** [ADR 0346](0346-small-work-is-offered-inline-whatever-its-kind.md), whose successful exit leaves the commit,
the merge, and the cleanup to the operator. [ADR 0253](0253-the-chain-starts-its-successor-and-the-offer-is-removed.md),
whose plan starts nothing.

**Context.** Inline work ends on its own branch in its own worktree. `/superdev:submit-pr`, `/superdev:ship`, and
`/superdev:wrap-up` accept only a scope with a run root. The operator therefore committed, pushed, opened the pull
request, merged, and cleaned up by hand.

**Decision.** The successful exit asks one question that shows the Definition of Done: close the work through the chain,
or keep the branch. A yes sets up an **Inline run**, and nothing is committed, filed, or pushed before it.

- **The setup.** `scope.js open` cuts a scope branch from base, and only the inline changes go onto it. The session files
  a single-slice scope anchor, which absorbs the source tickets. It commits the work with the `Completed slice:` line and
  writes the `planned` ledger.
- **The entry.** The session starts `/superdev:implement` on the anchor. Implement reads the slice as landed from that
  line, builds nothing, and runs its usual tail. No command after the setup holds a rule for work that began inline.
- **The no.** The exit leaves what it left before: the worktree, the branch, and the operator's steps.

**Consequences.** An inline run costs one scope review and one doc pass, which the no avoids. A failure before the anchor
exists undoes the run and leaves the inline worktree. After the commit, `/superdev:implement` resumes it. Abandoning an
inline run deletes its branch.
