# 0364: A Markdown-only scope needs no full test run

**Status:** Accepted

**Amends:** [ADR 0128](0128-a-green-suite-record-carries-across-markdown-only-commits.md), whose Markdown-only rule
needs a green record to carry. [ADR 0255](0255-ship-owns-the-full-suite-evidence-and-ci-can-carry-it.md), whose ship
takes a full-suite result on the local path for every scope.
[ADR 0313](0313-superdev-knows-two-test-commands-a-file-run-and-the-full-command.md), whose run handoff runs the full
command once for every scope where `## CI` names no check.

**Context.** Where `## CI` names no check, a scope that changed only Markdown still paid for a full run at implement's
run handoff. It paid for a second one at ship when no green record stood. Such runs went red for reasons outside the
scope, such as a tool missing from PATH (#540). A Markdown-only delta already needs no run once a green record exists.

**Decision.** A **Markdown-only scope** needs no full run, at the run handoff or at ship. `scope.js suite reusable`
judges it over the whole range from the scope's range base to the tip. It prints an answer of its own, so no step
reads it as a green suite. The range holds at least one changed path. Every path is a `.md` file and no test path, and
the run configuration and the named checks are the same at both ends. A red, denied, or invalidated suite record, a
failed or unknown run at the tip, and anything git cannot answer refuse it. A repository that names CI checks waits for
them as before.

**Considered options.**

- **Keep the handoff's one run and skip only ship's.** Rejected: the handoff's run is the one that went red without a
  cause in the scope.
- **Skip the run for every file under `docs/`.** Rejected: ADR 0194 keeps the rule to Markdown, because other file types
  can be built or tested.

**Consequences.** A repository whose tests read its Markdown meets a break in the next scope that changes another file.
ADR 0189 accepts the same risk for a carry.
