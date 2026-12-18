# 0336: A headless child session runs under a wall-clock deadline

**Status:** Accepted

## Context

`/superdev:afk` and `/superdev:conduct` each start a chain as a headless `claude -p` session in a background Bash call,
and continue only when that call exits. `claude -p` documents no wall-clock limit on a run, and every start sets
`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0` (INV-0232), so a session also waits without limit on its own background work.
A wedged child therefore holds its driver indefinitely: an afk run nobody watches starts no further anchor, and a
conductor waits on a participant that never ends.

## Decision

Every start and resume of a headless child runs under a `scope.js` supervisor verb built on `lib/run-supervision.js`.
The verb starts the command in a process group of its own and, once the run's **Child deadline** passes, ends that group
and every descendant of the command, including one that left the group (SIGTERM, then SIGKILL after a grace for a bounded
time, with any survivor named on stderr; `taskkill /t /f` on Windows). It then exits with status 124, the status GNU
`timeout` uses. A driver that dies closes the supervisor's channel, and the
watcher ends the child too.

The operator sets the deadline once, beside the permission mode, when the afk record or the conduct record is created;
4 hours is the offered default. It counts per process: each start and each resume gets the full deadline.

An afk child that times out takes the existing end rules: its ledger stage and store status decide, and an anchor that
reached neither `shipped` nor `closed` is `failed`, its reason naming the timeout. A conducted session that times out
ends `failed`, and a rerun offers to resume or restart it.

This is the one process signal a conductor's side sends a participant. INV-0239 carves it out: an operator's stop still
travels only through the steering file, and a hung session reaches no tool call a steering stop could deny.

A record that carries no deadline still reads, so an afk or conduct record written before this decision can be
discarded or resumed. An afk child start from such a record is refused. A conductor rerun over such a record asks the
deadline once and records it, since a conduct record outlives one invocation.

## Considered options

- *A spend cap through `claude -p --max-budget-usd`.* Deferred: it bounds spend directly, but it stops on a client-side
  estimate that can overshoot, and the docs name no exit status or result shape for the stop. Revisit if a runaway
  child under the deadline still costs too much.
- *A turn cap through `--max-turns`.* Rejected: a whole chain legitimately takes many turns, and no turn count separates
  a long chain from a loop.
- *A `timeout <n>` prefix on the start line.* Rejected: it assumes the `timeout` command on every adopter machine, and it
  signals only its direct child, leaving the processes `claude` started.
- *A fixed deadline with no question.* Rejected: a repository whose CI makes a chain legitimately longer would have
  every child cut.
- *A deadline cumulative across a conducted session's resumes.* Rejected: time a session spends ended, waiting on the
  operator or a gate, is no sign of a hang.

## Consequences

A hung child costs its driver at most the deadline. A chain that legitimately outlasts it is cut and reported as a
timeout, and the operator resumes it by hand. Closing the driver's session now also ends its running child.
