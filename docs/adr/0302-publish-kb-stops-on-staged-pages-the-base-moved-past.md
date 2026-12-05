# 0302: publish-kb stops on staged pages the base moved past

**Status:** Accepted

**Context.** A scope's doc pass stages its knowledge-base pages against the scope's own code. `/superdev:wrap-up`
keeps them, and they can wait for `/superdev:publish-kb` while later scopes merge into the base. A later doc pass
reads the live page, which lacks the waiting text, so nothing corrects a claim a later merge made false, and the
publish sends it as is. After a squash merge the scope branch's commits are not ancestors of the base, so only the
merge commit marks where the pages' code ends.

**Decision.** `/superdev:ship` writes a **merge stamp**, the merge commit, into the scope's staging directory when
that directory holds a staged page. `publish-kb.js` counts the base commits past the stamp before any backend call.
Any such commit, or a comparison it cannot make (an unreadable or malformed stamp, a stamp or base ref the checkout cannot resolve), stops the run with nothing published and every page kept,
naming the commits or the unresolved stamp. `/superdev:publish-kb` then dispatches the doc-reader over the staged
pages against the current base, relays each finding with its page and line, and asks the operator once: publish
anyway, through an override flag, or keep the pages staged for a hand correction and a re-run. A staging directory
with no stamp (an `_adhoc` pass, a scope published with `--allow-unmerged`, a scope shipped before this decision) gets
no staleness check. The stamp is no staged page and no stray, so no page count and no stray report includes it. The publish gate stays a ledger-stage check that runs no git command (ADR 0278); the staleness
count is a separate step after it.

## Considered options

- *A `stale:` warning line after a normal publish.* Rejected: the false text goes live, and the operator learns of it
  only afterward.
- *The skill dispatches the doc-writer to correct the staged pages on a yes.* Rejected: publish-kb sends what a doc
  pass staged and writes no page prose itself; the operator corrects the staged files by hand.
