# 0301: A fresh inline doc pass spares the doc-writer

**Status:** Accepted

**Amends:** [ADR 0219](0219-every-doc-pass-gets-a-reader-test.md), which dispatches the doc-writer after every
inline doc pass, and through it [ADR 0031](0031-the-lite-tier-writes-its-own-documentation.md).

## Context

ADR 0219 made `/superdev:document` dispatch the doc-writer after every lite-tier inline doc pass, so the writer
names the docs it judged current and the doc-reader tests them. It rejected recording that list from the inline
pass, because the ledger's `**Docs:**` record holds one token and a file list needed a new record format.

A transcript sweep on 2026-12-04 read four chain scopes (#686, #709, #329, `sweep-prose-minors`). In all four the
doc-writer dispatched after the inline pass changed nothing, at about 220k to 570k input tokens each. Every doc
edit the writer made in those runs came from the fix round after a reader finding. Issue #547 reports the same
from adopter sessions.

The `**Docs:**` record also binds to no commit. A review fix cycle clears it, but an operator commit or a
conflict-resolving base merge leaves it standing over commits no doc pass saw.

## Decision

The inline doc pass writes to `<run-root>/docs-current` every doc it changed, every doc the scope's own commits
changed, every doc it judged current, and every non-Markdown file whose comments it rewrote, the same docs the
writer's report names, one repository-relative path per line, each a file the scope tip still holds. It writes one
`none: <reason>` line instead when it judged no doc relevant and the scope's commits changed none the tip still holds.
It writes that file
first, then records `**Docs:** inline@<sha>`, `<sha>` being the scope tip after its doc commit.

`scope.js docs fresh` judges the record read-only. It prints `fresh` when every first-parent commit after `<sha>`
is a conflict-free merge of the base branch, the walk `covered check` already makes (ADR 0299), and the list is
present, readable, well-formed, and names only paths the scope tip holds. It prints `stale <reason>` for every
other state, a git call that fails or outlasts its bound included (INV-0009).

On a live run that is no test-only scope, `/superdev:document` dispatches no doc-writer when `docs fresh` prints
`fresh` and no `docs`-tagged Definition-of-Done line is open. The doc-reader then tests the listed files and every
staged page whose action is not `delete`, over the scope's own commits. `/superdev:document` hands `docs fresh` the
base ref its covered advance uses. A reader finding gets the one writer fix round ADR 0219
states. Every other run dispatches the writer as ADR 0219 states.

## Considered options

- **A ledger bullet list for the judged-current docs.** Rejected: the published snapshot would carry it across
  `adopt`, but `adopt` would then validate paths from an anchor body anyone with issue access can edit. A run-root
  file with a fail-safe read costs an adopted run one writer dispatch instead.
- **Tip equality: `<sha>` must be the scope tip.** Rejected: review merges a moved base routinely, and every such
  merge would bring the writer back.
- **Skip the writer only when every changed path is a human doc.** Rejected for this decision: it would have fired
  once in the sampled history (#686).
- **Skip `/superdev:review` on an all-`docs` scope.** Rejected: review's final-reviewer found prose defects the
  doc-reader missed (#709, #329), and a scope review runs no full suite, so the skip saves only that one dispatch.

## Consequences

A lite-tier run whose review lands no commit after the inline pass, apart from clean base merges, pays no writer
dispatch. A run whose review fix cycle landed commits, a run started under an earlier release (a bare `inline`
record and no list), and a run adopted on another machine dispatch the writer as before. An open `docs` line
still reaches a writer, since the reader cannot detect a doc that was never written (ADR 0031). The
`**Docs:**` record now decides whether `/superdev:document` dispatches the writer.
