# 0294: Behaviour the test runner cannot reach is a fourth unclosable case

**Status:** Superseded

**Superseded by:** [ADR 0314](0314-test-strength-is-a-review-judgment-and-fail-to-pass-is-removed.md)

**Amends:** [ADR 0193](0193-an-unclosable-pass-to-pass-finding-takes-the-escape-at-once.md) and
[ADR 0196](0196-a-behaviour-preserving-change-is-a-third-unclosable-case.md).

**Context.** Some behaviour lies outside what a repository's test runner can exercise, such as a hook its framework
cannot drive. A fail-to-pass run over such a change reads `pass-to-pass` whatever the tests do, no fix closes the
finding, and none of the three closed cases covers it, so the reviewer raises it again every cycle (#538).

**Decision.** The closed list gains case **(d)**: the range's behaviour change lies where the repository's test runner
cannot exercise it. The mark names why the runner cannot reach it and the verification made in its place. Every rule
ADR 0193 and ADR 0196 state for cases (a) to (c) holds for (d): the reviewer judges the mark, re-judges it at every
dispatch, and keeps the finding Important, and the finding takes the escape at once.
