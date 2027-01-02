# 0322: A lock names its holder session

**Status:** Accepted

**Amended by:** [ADR 0329](0329-every-chain-step-names-its-holder-session.md), under which every chain step records its
holder, not plan alone, and by [ADR 0374](0374-a-run-lock-names-the-session-of-the-last-ended-step.md),
under which an ended step leaves its session's id in the lock.

**Amends:** [ADR 0220](0220-every-trace-line-refreshes-the-run-lock.md), whose mtime rule stays the reading of a lock
that names no holder, and [ADR 0163](0163-status-carries-the-backlog-survey.md), whose `running` bucket gains the
sessions no run root records.

## Context

A run lock's liveness is its mtime: under an hour old is live. `/superdev:brainstorm` writes no lock at all, and
`/superdev:plan` writes one only when its first capture opens the run. An interview waiting on the operator writes no
trace line, so its lock goes stale after an hour. `/superdev:status` then routes the work as free: a record a brainstorm
or an early plan works on reads `needs planning` or `intent`, and an idle plan's run reads `stranded` with delete advice
or `ready`. A second `scope.js open` on the idle plan's feature takes the run over with a new nonce instead of stopping
`locked`.

`claude agents --json` lists every interactive and headless session on the machine by `sessionId`, an idle one waiting
on the operator included, and a skill reads its own id as `${CLAUDE_SESSION_ID}`. ADR 0318 already judges a conducted
participant's liveness from that listing, and rejected a process id because a pid can be reused.

## Decision

1. A lock keeps its first line as it is and may carry **holder** lines after it, each `key=value`. They name the
   command, its step, the store record it works on, and the holder's session id. The first line stays the lock's
   compatibility surface. Every nonce match, printed lock text, and confirmation hash reads it alone.
2. A lock with a holder is live exactly while `claude agents --json` lists the holder's session id. A lock with no
   holder is judged by its mtime, as ADR 0220 states. The shared lock reader runs the listing itself, bounded, and only
   for a lock with a holder. A listing that fails, times out, cannot be read, or lists no session reads the lock by
   its mtime. It never reads the lock as gone. A `claude` that is missing reads the same way.
3. A writer records a holder only after a readable listing names its own session id. Otherwise it writes the lock
   without one.
3a. A lock whose holder session is the caller's own is no other session's lock. `scope.js open` and `abandon`, each
   given `--session`, treat it as they treat a matching nonce. An interrupted plan re-run in the same window then
   opens again and abandons its own run.
4. `/superdev:brainstorm` and `/superdev:plan` each write a **pre-run lock**, `.superdev/locks/<session>.lock` in the
   main checkout, from their start, and remove it at every exit. Every `scope.js open` call copies plan's holder and
   records into `run.lock`, a re-open under a revised label included. Status counts a record both locks name once.
   Ending a step strips the holder from `run.lock`. A step ends by `step clear`, `step block`, or a stage write. An
   ended or blocked plan then falls back to the mtime rule.
5. `/superdev:status` puts the record of every lock with a live holder in `running`, naming the holder's command,
   session name, and the lock's age. It writes nothing. The verb that writes pre-run locks removes those whose session
   a readable listing no longer names.

## Considered options

- **The holder as a pid plus process start time (ADR 0317's reading).** Not chosen: the session's own pid is not the
  Bash child's, a pid can be reused, and Windows reads no start time. The session id has none of these gaps.
- **Live when the mtime is fresh or the holder is listed.** Not chosen: a session that is gone would still read live
  for up to an hour.
- **Each calling skill pipes the listing into the verb, as the conductor does.** Not chosen: four skills would change,
  and a caller that forgot would degrade without a word.
- **Every reader checks for a standing step instead of the writer stripping the holder.** Not chosen: `step block`
  leaves the step standing, so a blocked plan in an open window would read live for as long as the window stays open.
- **An age ceiling on pre-run locks.** Rejected: any fixed threshold is wrong for some session (ADR 0220). A pre-run
  lock left by an interview dropped in a window that stays open shows as a `running` row naming its session and age,
  and that session's next brainstorm or plan replaces it.
- **Status only hedges: it lists brainstorm drafts and softens stale `planned` runs.** Not chosen: it cannot see a plan
  before its first capture working on an existing record.
- **An assignee claim on the store record.** Not chosen: brainstorm writes nothing to the store, and a claim by the
  operator never reads as claimed.

## Consequences

- An idle plan whose window is open reads live to status, `abandon`, the `lock` verb, and `open`, however long it
  waits.
- A lock reader that meets a holder spends one `claude agents --json` spawn. A lock without one costs nothing new.
- The superdev-view mod and an older plugin version read the first line and the mtime, so they show an idle live plan
  as stale. `docs/known-issues.md` records the listing facts this rule relies on, with dated verification.
- A brainstorm or plan dropped mid-interview, in a window that stays open, keeps its record in `running` until that
  session ends or starts another brainstorm or plan.
