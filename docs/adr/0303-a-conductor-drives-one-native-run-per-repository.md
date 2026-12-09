# 0303: A conductor drives one native run per repository

**Status:** Accepted

**Amends:** [ADR 0108](0108-afk-is-removed.md), whose consequence that superdev ships no command driving the chain no
longer holds for a shared anchor.

**Amended by:** [ADR 0310](0310-a-repository-records-its-sibling-repositories.md), under which the conductor also
runs from a sibling checkout that holds no slice of the anchor.

**Amended by:** [ADR 0318](0318-the-conductor-reads-what-a-running-session-does-from-its-transcript.md), under which the
conductor chooses each session's id before the start and reads what a running session does from its transcript.

**Context.** A feature on a shared anchor (ADR 0285) is planned from one checkout, but each repository runs its own
`/superdev:implement`, so the operator opens a session per checkout and sequences cross-repository blockers by hand.
A Claude Code subagent starts in the main conversation's working directory and has no per-subagent directory field,
while superdev reads its configuration, run roots, and hook inputs from the session's own directory (sub-agents docs,
checked 2026-12-04).

**Decision.** The operator-only `/superdev:conduct <feature-label>` makes its session the **conductor**. It starts every
participating repository's chain, its own included, as a headless `claude -p` session inside that repository's
checkout, and builds no slice itself. It keeps a local **conduct record** written only through a `scope.js` verb, and
each repository's ledger and the store win over the record. The operator picks one permission mode per conduct run
from `auto`, `acceptEdits`, and `default`.

**Considered options.**

- *One run spanning every checkout.* One session and one live view. Not chosen: it breaks ADR 0285's per-repository
  Definition-of-Done ownership, and `run-trace` and `scope-prune` read the session's own directory.
- *A subagent per repository.* Not chosen: a subagent reads the planning repository's configuration and hooks.
- *A mode of `/superdev:implement`.* Not chosen: the conductor never acts as a controller, and a second role would
  carve exceptions into every implement rule.

**Consequences.** ADR 0108 removed an unattended driver nobody used. The conductor is attended: the operator answers
every relayed question and gives every ship consent (ADR 0304). The headless sessions depend on `claude -p` returning
a `session_id` and on `--resume` continuing it from any directory (headless docs, checked 2026-12-04), and on a nested
`claude -p` starting inside a Claude Code session (probed 2026-12-04 on Claude Code 2.1.327).
