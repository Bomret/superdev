# 0293: A Pass-to-pass finding closes on an overlay run over its own range

**Status:** Superseded

**Superseded by:** [ADR 0310](0310-test-strength-is-a-review-judgment-and-fail-to-pass-is-removed.md)

**Amends:** [ADR 0134](0134-a-fail-to-pass-run-shows-a-change-s-tests-discriminate.md), whose closing rule this
replaces.

**Context.** ADR 0134 closes a Pass-to-pass finding on a `fail-to-pass` outcome over a range from the original
change's base to any later tip. That run puts back every non-test file the later commits changed too. On a lite scope,
a discriminating test from slice 02 closes slice 01's finding although slice 01's own tests never changed, and a
finding from one fix cycle closes on any later cycle's test (triage #25).

**Decision.** A Pass-to-pass finding closes only on an **overlay run**: the fail-to-pass verb over the finding's own
range, `<base>..<tip>`, with the fix's test-path changes, `<fix-base>..<fix-tip>`, applied over `<tip>` as a 3-way
patch before the usual two runs. Its `fail-to-pass` outcome closes the finding. A patch git cannot merge records
`unknown`, a fix range that changes no test-path file is refused, and the overlay run neither reuses a control from the
run trace nor settles from it, because both read the bare tip. A later run from the same base to a newer tip closes
nothing.

**Considered options.**

- Revert the original range's non-test changes at the current tip: a later slice that calls code the original slice
  added fails to build, every test fails, and the run reads a false `fail-to-pass`.
- Lay whole test files from a later commit over the tip: a test file the slices share carries later slices' tests,
  which fail at the original tip and make the run read `unknown`.
