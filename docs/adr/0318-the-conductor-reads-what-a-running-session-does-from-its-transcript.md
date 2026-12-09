# 0318: The conductor reads what a running session does from its transcript

**Status:** Accepted

**Amends:** [ADR 0303](0303-a-conductor-drives-one-native-run-per-repository.md), whose conductor learns a session's id only
when the session ends.

## Context

The operator's interface to a conducted feature is the conductor. `conduct status` reports each participant's stage,
open dispatches, last progress line, and trace tail. Between trace lines the conductor cannot tell what a session is
doing: a 25-minute fix dispatch shows as one open dispatch. A headless `claude -p` session writes its transcript JSONL
while it runs, and its subagents write their own transcripts beside it (probed 2026-12-09 on Claude Code 2.1.327).
The conductor learned a session's id only from the end-of-run JSON, so it could not find the transcript of a session
still running, nor tell after its own restart whether a session it had started was still running (triage #819).

## Decision

1. The conductor chooses each fresh session's id and passes it with `claude -p --session-id <uuid>`. The conduct record
   keeps that id as the participant's **live** session from before the start until the end, beside the resumable
   `session` id, which keeps its meaning.
2. `conduct status` prints one bounded **Now line** per participant, read from the session's transcript and its
   subagent transcripts. Each file is read in bounded tails, and the line is capped in length (INV-0241). The
   conductor reads no transcript itself.
3. A rerun that finds a live session asks Claude Code's session list (`claude agents --json`) whether it still runs. A
   running session is left alone. A session that is gone is recorded as a failed end, so the rerun offers a resume
   or a fresh start.

## Considered options

- *Background sessions (`claude --bg`, `claude attach`).* Rejected: the operator's interface is the conductor, so the
  one thing a background session adds, typing into it, is unwanted. Typed text would also bypass the relay and the
  conduct record (ADR 0304).
- *`--output-format stream-json` into the out file.* Deferred: the transcript holds the same events without changing
  the start or the end's classification.
- *Agent teams.* Deferred: experimental, not available in `-p`, and no working directory per teammate is documented.
- *Keep status free of Claude Code's transcript format*, as ADR 0103 chose for `/superdev:status`. Not chosen:
  the Now line is the gap the operator named. A format the verb cannot read degrades to `now: unknown`, and every
  other status line still prints.
- *Recording the process id (triage #819).* Not chosen: a process id can be reused (triage #829). The session id
  matches `claude agents --json` rows without that risk.

## Consequences

The Now line depends on Claude Code's transcript location and entry format. The docs state that the entry format is
internal and may change between versions, so `docs/known-issues.md` records the facts relied on, with dated
verification. A transcript the verb cannot find or parse prints `now: unknown`, and `conduct status` still prints
every other line.
