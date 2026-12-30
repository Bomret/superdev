# 0358: A build loop runs single cases

**Status:** Accepted

**Amends:** [ADR 0313](0313-superdev-knows-two-test-commands-a-file-run-and-the-full-command.md), whose build loop ran
whole test files, and whose carry of a test-file delta took any passing file run.

## Context

The build loop ran the increment's whole test file at each increment, and every changed test file at the end. In the run
of `feat/branch-handover` (2026-12-29) a test was running for 219 minutes. Of its 243 recorded runs, 219 took whole files, and
a run of one file took 49 s on average. The 23 runs that picked named cases took 8 s on average.

The run trace records the files of a `scope.js test path` run and its command as typed. No reader can tell for every
runner whether the command ran the whole file or some of its cases.

## Decision

1. An increment runs its new test alone, picked by the runner's own filter. The final run covers the affected cases:
   those the work added or changed, and the existing cases that check a behavior it changed. A runner with no filter
   runs the whole test file.
2. A run of single cases carries no `--listed` mark. That mark stands for a run of whole test files.
3. `scope.js suite reusable` carries a green record across a delta of test files only on a passing `--listed` run at the
   tip.
4. A red-evidence finding that names a failed test file closes on a run of that whole file.

## Considered options

- *A new flag that marks a run of single cases.* Lost: a run that omits the flag would count as proof of a whole file.
- *Keep the final run on whole changed files.* Lost: it is the most expensive run of the loop, and the full command
  covers the same files after the last slice or in CI.

## Consequences

An increment that breaks an earlier case of its file shows that at the final run where the case is affected, and
otherwise at the full command. Ship makes one `--listed` run for a test-file delta that a loop's own run covered before.
The `red-evidence` read takes any passing file run of a failed file at a later commit, so a run of single cases can print
`covered` there. The closer in point 4 is what holds that finding to the whole file.
