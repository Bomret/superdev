# 0360: A draft pull request opens before the review

**Status:** Accepted

**Amends:** [ADR 0255](0255-ship-owns-the-full-suite-evidence-and-ci-can-carry-it.md) and
[ADR 0313](0313-superdev-knows-two-test-commands-a-file-run-and-the-full-command.md), under which a red check that names no
test file closed by one local full run.

## Context

The pull request opened after the review and the documentation pass, so the named checks ran for the first time when the
run was about to merge. A failure then sent the run back into review.

CI is a decision of the team. Its tests can depend on external systems or on the setup of the CI server, and then cannot
run on a developer's machine.

## Decision

1. Where `## CI` of `docs/agents/verification.md` names a check, the submit-pr step opens the pull request as a draft
   after the last slice and before the review. The stage stays `merged`, and nothing merges before `submitted`. A host
   that refuses drafts, the posture `push-only`, and a failed push or open leave the run without one, and it goes on.
2. The review reads the named checks of the pushed commit at entry and once more before the closing batch. It never waits.
   A failed check blocks. A missing, pending, skipped, or cancelled one is unknown and holds nothing.
3. Such a repository gets no local full run at any step. The fixer reads the failed check through its link and closes the
   finding with file runs. A failure it cannot locate goes to the operator. Ship's green check on the exact commit is the
   proof.
4. The submit-pr step takes over the open pull request. It brings title and body to the run's final state and applies
   the configured posture.

## Considered options

- **Run the full suite locally where CI is configured.** Rejected: CI is the team's decision, and its tests can need
  systems a developer's machine lacks.

## Consequences

A fix made in the review is proven by CI only at ship. A repository that names no check keeps its one local full run after
the last slice.
