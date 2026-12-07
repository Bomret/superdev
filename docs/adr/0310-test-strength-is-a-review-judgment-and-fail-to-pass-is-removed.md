# 0310: Test strength is a review judgment, and fail-to-pass is removed

**Status:** Accepted

**Supersedes:** [ADR 0134](0134-a-fail-to-pass-run-shows-a-change-s-tests-discriminate.md),
[ADR 0193](0193-an-unclosable-pass-to-pass-finding-takes-the-escape-at-once.md),
[ADR 0196](0196-a-behaviour-preserving-change-is-a-third-unclosable-case.md),
[ADR 0294](0294-behaviour-the-test-runner-cannot-reach-is-a-fourth-unclosable-case.md),
[ADR 0215](0215-fail-to-pass-reuses-a-traced-control.md),
[ADR 0251](0251-fail-to-pass-settles-from-the-run-trace.md), and
[ADR 0293](0293-a-pass-to-pass-finding-closes-on-an-overlay-run-over-its-own-range.md).

**Amends:** [ADR 0182](0182-the-implementer-proves-its-change-and-the-controller-runs-only-suite-gates.md), whose
implementer no longer proves its change with a fail-to-pass run.

## Context

A fail-to-pass run reran a range's tests with its non-test changes put back to show the tests detect the change.
Across 47 scopes it cost 1.31 control runs per slice, 90 of 189 controls reran tests already green at a clean tip,
and it found about three weak tests in five weeks. The review checklist's **Tautological test** smell already judges
test strength by reading the assertions, and a `fail-to-pass` outcome never cleared it.

## Decision

1. `scope.js fail-to-pass` and `scope.js fail-to-pass-check` are removed, with their put-back run, their trace
   lines, and the Pass-to-pass and Missing fail-to-pass findings.
2. Green tests show the product works. Whether a test detects its change is the reviewer's judgment through the
   checklist's existing smells.
3. A scope a release before this one left with an open finding of a removed kind takes no migration (the pre-1.0
   rule in `AGENTS.md`): the operator finishes or abandons it before upgrading.

## Considered options

- *Settle fail-to-pass from the trace only, and run it only in fix cycles.* Lost: its finds do not pay for the
  settlement code and the RED-first runs the lite tier would have to record.
- *Reuse the focused run as fail-to-pass's control.* Lost: the focused run goes too (ADR 0309).
