# 0313: superdev knows two test commands, a file run and the full command

**Status:** Accepted

**Amended by:** [ADR 0364](0364-a-markdown-only-scope-needs-no-full-run.md), under which the run
handoff makes no full run for a scope that changed only Markdown.

**Amended by:** [ADR 0360](0360-a-draft-pull-request-opens-before-the-review.md), under which decision 3's one full run applies only where `## CI` names no check.

**Amended by:** [ADR 0358](0358-a-build-loop-runs-single-cases.md), whose build loop runs single cases, and whose carry
of a test-file delta needs a `--listed` run.

**Supersedes:** [ADR 0232](0232-the-loop-runs-test-files-and-the-focused-command-once.md), whose focused run once
per work unit is withdrawn.

**Amends:** [ADR 0255](0255-ship-owns-the-full-suite-evidence-and-ci-can-carry-it.md), whose full-suite evidence
ship no longer makes alone, [ADR 0175](0175-a-green-suite-record-carries-across-a-delta-a-complete-focused-selector-covered.md),
whose selector names its own command, [ADR 0172](0172-a-suite-that-fails-once-passes-the-gate-on-one-recorded-rerun.md),
whose recorded rerun needs no focused run, and
[ADR 0179](0179-an-ad-hoc-review-hands-its-reviewer-a-focused-run.md), whose focused run becomes a file run.

## Context

Run traces from 47 scopes (2026-11-15 to 2026-12-07) show tests taking 24% of active scope time. Focused runs cost
the most: 643 min over 186 runs. In a repository whose shared code most suites reach, a focused run selects nearly
the whole suite, and one such run took 926 s where the full run takes 90 s. A focused run per slice also found about
one cross-suite break per scope, so dropping every wide run before ship moves those breaks to ship's red exit.

## Decision

1. superdev runs two kinds of test command. A **file run** (`scope.js test path`) runs named test files, and every
   run inside a scope's build and fix loops is one. The **full command**, the first fence of
   `docs/agents/verification.md`, runs whatever the repository calls its full suite, an affected form included.
2. `verification.md` holds no focused command, no `{paths}` token in a fence, no `## Affected form`, and no
   `## Whole-repo command`.
3. Where `## CI` names no check, `/superdev:implement`'s run handoff runs the full command once, after the last slice
   lands, and writes the suite record. Review reads a red record as red evidence. A fix cycle closes it by a file run
   of each failed test file it names, or, where it names none, by one full run at the cycle's tip. Ship reuses a
   green record and carries it across a later delta.
4. Where `## CI` names checks, no full run happens locally in a scope. `## CI` admits a check that runs the
   repository's full command on every pull request, an affected form included. A cross-suite break then surfaces at
   ship and goes to review's fix loop.
5. A carry past a green record reaches a delta only where the delta is attributable. A delta of test files and
   Markdown takes a file run of its changed test files, where each is a file the run trace already ran by name. Other
   deltas carry only where `## Complete selector` names a `{paths}` command that selects every test a changed path
   can affect. A change to the run configuration, and every other delta, runs the full command.
6. Ship's recorded rerun accepts a tip once the one failing file passes alone there. The full run's other results
   stand.

## Considered options

- *Drop every wide run before ship.* Lost: 13 of 34 scopes had a cross-suite break, and ship's red exit costs the
  operator a round trip.
- *One focused run per scope before review.* Lost: the full command costs about the same there and lets ship reuse
  its record.
- *Open a draft pull request at the run handoff, so named checks run during review.* Lost: it moves pull-request
  creation across the code-host seam for about one saved round trip in a third of scopes.
- *Detect CI from the code host's required checks.* Lost: new per-backend calls, and a required check does not say
  whether it runs the suite.
