# 0306: afk drives each anchor through its close

**Status:** Accepted

**Amends:** [ADR 0096](0096-opening-the-pull-request-and-merging-it-are-separate-commands.md), whose unattended chain
ends at the open pull request; [ADR 0101](0101-ship-applies-the-deploy-posture-after-the-merge.md), whose deploy
posture an afk ship applies under `auto` only with the unattended-deploy opt-in; [ADR 0108](0108-afk-is-removed.md), which removed afk;
[ADR 0268](0268-the-repair-loop-after-a-ship-refusal-chains-to-ship.md), whose carried consent an afk refusal never
leaves.

**Context.** Operators plan features in the evening and hand them to `/superdev:implement`. Every unattended chain
ends at `submitted`, so each scope waits for an operator to type `/superdev:ship`. An anchor dependency is satisfied
only by a closed anchor, which `/superdev:wrap-up` closes, so one night finishes at most one layer of dependent work.
The removed `/superdev:afk` went unused because it stopped at the same point. Pull requests are now rarely reviewed in
detail before the merge, so the stop rarely adds assurance.

**Decision.** The operator-typed `/superdev:afk [<label filter>]` returns, with `disable-model-invocation: true`. It
freezes and prints the **Afk set**, and typing the command is the merge consent for exactly that set. It takes the set's anchors one at a time, in dependency order and then oldest first. Each runs in a fresh headless `claude -p` session. The session starts with `/superdev:implement <label> --unattended`. It runs under the one permission mode the operator picked for the run. The afk driver surveys again after each anchor. It skips the dependents of an anchor that blocked or failed, and it ends with a report.

The consent is machine-checked and bound to one child. afk records a generated session id as the anchor's child session. It then starts the child with `claude -p --session-id`.

`scope.js afk consent <scope> --session <id>` reads the **Afk record** outside every run root. It prints `consent` only where the record is `running`. The scope's anchor must be the one in state `running`, and the id must be that anchor's child session.

Under `--unattended`, submit-pr starts ship, and ship, verify-ship, and wrap-up run, only when it prints `consent`. An interrupted anchor is never restarted: a resume settles it from its ledger.

Every write to the record names the run id `afk init` generated, and a resume replaces that id with a fresh one. A write naming another run refuses. So does an anchor write to a record no longer `running`. A driver whose run was discarded, replaced, or resumed by another session therefore stops. Without afk consent, every command behaves as before.

Ship's standing answers refuse the merge on any doubt, block the anchor in the store, and close the step with `step clear`. No carried consent remains.

Under posture `auto`, an afk ship runs the deploy targets only where `docs/agents/deployment.md` opts in with `Unattended deploy: allowed`. Ship reads that line at the merge commit's first parent. It reads it again at the merge-base of the tested head and the merge commit. Both reads must carry the line, so a scope branch cannot grant itself the opt-in.

The post-merge asks take standing answers that leave the anchor open. A `not met:` line is the exception, and it blocks the anchor.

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
started. Three starts read no consent: a ship typed by hand, a ship from an external loop, and a session started after a crash. None of them is the recorded child session. A deploy under posture `auto` waits for the operator unless the repository opts in.
The children depend on two platform behaviours. `claude -p --session-id` names the session, and a background Bash call
re-invokes a headless session when it exits. Ship's CI wait needs the second. Both were probed on 2026-12-05 on Claude
Code 2.1.327.
