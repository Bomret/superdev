# 0374: A run lock names the session of the last ended step

**Status:** Accepted

**Amends:** [ADR 0322](0322-a-lock-names-its-holder-session.md) and
[ADR 0329](0329-every-chain-step-names-its-holder-session.md), under which a run lock names no session once a step ends.

## Context

Between two chain steps a run carries no step and no lock holder, although its session still works on it. The gap lasts
about a minute at every step change, and often longer. `/superdev:status` then reads the run as free and recommends its
next command, which starts a second session on work that is already running (#1280).

## Decision

1. `step clear`, and a stage write that changes the stage, leave the line `last=<session id>` after the lock's first line. The id is the calling
   process's `CLAUDE_CODE_SESSION_ID`, because a lock can name no holder, as when the session list could not be read at
   the step's start. A step agent's Bash call carries the main session's id. `step block` leaves no such line, because a
   block records a stop.
2. Every `step set` removes the line.
3. The line is no holder line. The mtime still decides every liveness verdict on a lock without a holder, and writing or
   removing the line keeps that mtime. A conducted session that resumes compares the lock's first line alone.
4. `scope.js prerun list` prints such a lock with the word `between` only while `claude agents --json` lists the session
   as `busy` or `waiting`. It prints nothing when that session is the caller's own, or holds another run lock or a pre-run
   lock. Where several such locks name one session, the verb prints only the newest by mtime. `/superdev:status` puts a
   `between` run in `running`.

## Consequences

- A session busy with other work that holds no lock still makes its earlier run read as `running`.
- A session that runs an older plugin version writes no line, so its runs keep the gap.
- A session that runs a step of another run, implement included, is the holder that run's lock names, so its earlier run
  does not read as `running`. Where the session list could not be read at that step's start, the lock names no holder, and
  the earlier run can still read as `running`.
- Applying a plan revision deletes the lock, so a step it ends leaves no line.
- No chain command reads the line.
