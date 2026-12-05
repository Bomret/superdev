# 0306: afk drives each anchor through its close

**Status:** Accepted

**Amends:** [ADR 0096](0096-opening-the-pull-request-and-merging-it-are-separate-commands.md), whose unattended chain
ends at the open pull request; [ADR 0108](0108-afk-is-removed.md), which removed afk;
[ADR 0268](0268-the-repair-loop-after-a-ship-refusal-chains-to-ship.md), whose carried consent an afk refusal never
leaves.

**Context.** Operators plan features in the evening and hand them to `/superdev:implement`. Every unattended chain
ends at `submitted`, so each scope waits for an operator to type `/superdev:ship`. An anchor dependency is satisfied
only by a closed anchor, which `/superdev:wrap-up` closes, so one night finishes at most one layer of dependent work.
The removed `/superdev:afk` went unused because it stopped at the same point. Pull requests are now rarely reviewed in
detail before the merge, so the stop rarely adds assurance.

**Decision.** The operator-typed `/superdev:afk [<label filter>]` returns, with `disable-model-invocation: true`. It
freezes and prints the **Afk set**, and typing the command is the merge consent for exactly that set. It takes the set's
anchors one at a time, in dependency order and then oldest first, each in a fresh headless `claude -p` session started
with `/superdev:implement <label> --unattended` and the one permission mode the operator picked for the run. It surveys
again after each anchor, skips the dependents of an anchor that blocked or failed, and ends with a report.

The consent is machine-checked and bound to one child. afk records a generated session id as the anchor's child
session before it starts the child with `claude -p --session-id`. `scope.js afk consent <scope> --session <id>` reads the
**Afk record** outside every run root, and prints `consent` only where the record is `running`, the scope's anchor is
the one in state `running`, and the id is that anchor's child session. Under `--unattended`, submit-pr starts ship,
and ship, verify-ship, and wrap-up run, only when it prints `consent`. An interrupted anchor is never restarted: a
resume settles it from its ledger. Every write to the record names the run id `afk init` generated, and a resume
replaces that id with a fresh one. A write naming another run refuses, and so does an anchor write to a record no longer
`running`, so a driver whose run was discarded, replaced, or resumed by another session stops.
Without it every command behaves as before. Ship's standing answers refuse the merge on any doubt, block the anchor in
the store, and close the step with `step clear`, so no carried consent remains. Under posture `auto` an afk ship runs
the deploy targets only where `docs/agents/deployment.md` opts in with `Unattended deploy: allowed`, read at the merge commit's first parent and at the merge-base of the tested head and the merge commit, both reads carrying the line, so a scope branch cannot grant itself the opt-in. The post-merge asks
take standing answers that leave the anchor open, except a `not met:` line, which blocks it.

**Considered options.**

- *A loop inside one session, as the first afk had.* Rejected: context grows across anchors, and one anchor's failure
  carries into the next.
- *A backlog mode of `/superdev:conduct`.* Rejected: the conductor is built around one shared anchor and an attended
  operator, and a second role would carve exceptions into every rule it has (ADR 0303).
- *A new `--afk` token on every chain command.* Not chosen: it adds a posture to every skill, and its consent would rest
  on prose alone.
- *Consent per anchor, recorded by `/superdev:plan`.* Not chosen: the run-level consent covers the case, and the release
  signal already gates each anchor.
- *A trace marker that `consent.js` skips.* Not chosen: closing the refused step with `step clear` keeps the trace
  parser unchanged.
- *A posture value `auto-unattended`.* Not chosen: every reader that checks for `auto` would have to learn it.

**Consequences.** An afk ship merges a pull request nobody reviewed, under consent the operator gave when the run
started. A ship typed by hand, an external loop, or a session started after a crash reads no consent, because none
is the recorded child session. A deploy under posture `auto` waits for the operator unless the repository opts in.
The children depend on `claude -p --session-id` naming the session, and on a background Bash call re-invoking a
headless session when it exits, which ship's CI wait needs (probed 2026-12-05 on Claude Code 2.1.327).
