# 0370: A small change gets one reader

**Status:** Accepted

**Amends:** [ADR 0359](0359-a-scope-is-read-whole-once-by-two-reviewers.md), whose first full review dispatches two
reviewers whatever the size of the change.
[ADR 0361](0361-a-finding-blocks-by-its-effect-and-harmless-ones-are-fixed-once.md), whose closing batch fixes every
harmless finding of a scope.
[ADR 0299](0299-ship-merges-only-a-covered-tip.md), whose ship refusal leaves the review of a late commit to the operator.

## Context

The review of a change does not depend on its size. A scope of a few lines gets two or three reviewers, and one harmless
remark adds a fix and another reviewer. A commit made on an open pull request stops ship until the operator starts a
review by hand. A doc pass follows a review before submission whatever the commit changed, and follows none after
submission even where a document became wrong.

## Decision

1. The review step judges whether the change it is about to read is **Small work** (ADR 0346). It judges the whole range on
   a first full review and the new commits on a later one. A condition in doubt fails. The whole range of a `full` tier scope is never small.
2. A small change gets a **One-reader review**. One `final-reviewer`, at its usual model and effort, reads code and tests and
   applies the over-engineering lens. No other reviewer starts, except for files the reader names as unread.
3. The reader can report that the change is not small. The review then adds the reviewers the normal review has.
4. A one-reader review lists its own harmless findings and cuts in the report and fixes none of them. They count as settled.
   A harmless finding an earlier review or a slice review left open still goes to the closing batch. Blocking findings take the
   usual fix cycles.
5. On an attended run with merge consent, ship answers uncovered commits by starting the scope review, whatever their size. It does so
   once per recorded consent. A clean review starts ship again, and ship asks once where the pull request changes
   the deployment terms or the named checks, because the stop came before ship had shown them. An unattended run, a conducted run, and every other
   uncovered reason keep the refusal.
6. On a review after a doc pass, the reader names the documents the commits made wrong. A named document, or a reader that
   cannot tell, starts the doc pass, at an open pull request too. The run records an owed doc pass until one has run, so an interrupted
   session loses none. The record travels with the run.
   Submit-pr and ship refuse while one is owed.
   The chain goes on without a doc pass only when none is owed.

Rejected: a limit on files or lines, or the count of `behavior` slices, because a one-line change can break a contract and a long rename can be harmless.
Rejected: a weaker model for small changes, because the recorded verdict is not read again.

## Consequences

A harmless remark on a small change stays in the code unless someone acts on the report. The smallness of a change is a
judgment, so two reviews can judge the same change differently. A document that describes the changed behavior in words the
reader does not connect with it can stay wrong.
