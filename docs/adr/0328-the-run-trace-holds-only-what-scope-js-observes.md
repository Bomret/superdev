# 0328: The run trace holds only what scope.js observes

**Status:** Accepted

**Supersedes:** [ADR 0117](0117-the-run-trace-is-hook-written-evidence.md),
[ADR 0297](0297-a-bash-calls-writes-in-a-run-tree-are-detected-by-effect-and-reported-to-the-agent.md),
[ADR 0298](0298-the-shell-write-snapshot-holds-a-file-it-cannot-hash-as-unhashed.md).

**Amends:** [ADR 0140](0140-the-run-files-record-each-step-start-and-each-dispatch-end.md), whose dispatch ends are no
longer recorded, and [ADR 0220](0220-every-trace-line-refreshes-the-run-lock.md), whose refresh comes from `scope.js`
records alone.

## Context

ADR 0117 made the run trace hook-written evidence that a slice was built test-first. That purpose is gone: the RED-first
audit left the register, and ADR 0314 removed fail-to-pass runs. What remained of the hook's half was an `edit` line per
file-tool edit and a `dispatch` lifecycle rebuilt from Claude Code's subagent events, five of whose gaps
`docs/known-issues.md` recorded. On 2026-12-14, the local transcripts held 1,525 `slice-reviewer` and `final-reviewer`
reports. Seventeen raised an untraced-write finding, and nearly all of those were graded no defect. Three graded the
Implementer suite run Minor, and about five touched INV-0119. `edit` lines were the largest share of every trace in this repository. A hook process spawned on
every edit and dispatch event to write them. ADR 0297's shell-write note existed only to keep those `edit` lines complete.

## Decision

1. The run trace is `<run-root>/trace.jsonl`, one JSON object per line, written by `scope.js` alone. No hook writes it.
   It holds four kinds. `run` and `start` come from `scope.js test`, `step` from the step verbs, and `docs-restart`
   from the doc pass's restart claim.
2. Edits, dispatches, the untraced-write listing, implementer windows, the `tamper` line, and every ledger echo other
   than `step` are no longer recorded. INV-0119's review-after-implement check is retired.
   Review order is `implement-full.md`'s step order alone.
3. The shell-write note and its tree snapshot are removed. The spawn guard is the only hook left on `Agent`.
4. `scope.js test` judges a run's tree by its start and end state only.
5. An old `trace.log` is ignored, with no shim (the pre-1.0 rule).

## Considered options

- *Read Claude Code's session and subagent transcripts for edits and dispatches.* Rejected: evidence rests on a
  format Claude Code does not document, and transcripts expire.
- *Keep a hook that records dispatches for superdev-view alone.* Rejected: the view drops its agent lines instead, and
  INV-0177 forbids a kind only the view reads.
- *Keep the `tamper` kind, so an outside edit stays visible to consent after a reseal.* Not chosen: no session in the
  local transcripts shows it preventing anything. The digest check and its stderr warning stay.
- *Restate INV-0119 with a `review` record that `slice merged` checks.* Not chosen: it adds a kind and a gate for a check
  that fired about five times, and ADR 0197 removed review verdicts from the trace.
- *Mark a run dirty by file mtimes at its end.* Not chosen: a stat walk per run, and mtime resolution reads clean runs
  dirty on some filesystems.

## Consequences

An edit made and undone during a test run is invisible to the run's tree state. A hand-edited `step` record that a later
writing verb sealed again reads as declared. `docs restart` is the exception. The check that finds a trace differing
from its present digest also sets `traceEdited` in the digest sidecar. The reseal leaves that flag standing until the
trace moves aside. `docs restart` then reads the restart as spent, so deleting the claim record grants no second
restart. superdev-view shows command headers, slice groups, and run counts, and no agent lines.
