# 0304: The conducted posture relays each block

**Status:** Accepted

**Context.** `AskUserQuestion` is not available in a headless `claude -p` session (probed 2026-12-04 on Claude Code
2.1.327). An unattended block writes `blocked` to the store, which on a shared anchor flips the anchor while a sibling
runs, and resuming after it re-enters implement's run-lock check, which reads the lock `live` for an hour. Ship
carries no unattended mode (ADR 0096).

**Decision.** Every chain command accepts `--conducted`. It behaves as `--unattended`, standing answers included, except at
each point where an unattended run would block: there it stops the session with one line naming the question, writes
no blocked status or block comment to the store, and closes the ledger step as a block does. The conductor relays the
question to the operator and resumes the same session with the answer verbatim, and that answer counts as the
operator's own attended decision. A conducted ship deploys under posture `auto` as an attended ship does, because it
starts on the operator's relayed yes. Ship's consent is the operator's relayed yes to that
repository's own submit-pr ship question; ship's conditional questions are relayed the same way, and carried consent
is not used under `--conducted`.

**Considered options.**

- *Reuse `--unattended` and relay only ship.* Not chosen: an unattended block flips the shared anchor, and a fresh
  implement after it meets the live run lock.
- *Relay every question point.* Not chosen: the standing answers were written for a run nobody answers moment to
  moment, and relaying each routine question across parallel repositories buries the real decisions.
- *The operator runs ship in the producer checkout.* Not chosen: it brings back the session hopping the conductor
  removes.

**Consequences.** A conducted stop leaves no trace in the store, so `/superdev:status` shows a run waiting on a relayed
question as in flight. A relay wait longer than an hour leaves the run lock stale, and an implement typed in that
checkout can then take the run over.
