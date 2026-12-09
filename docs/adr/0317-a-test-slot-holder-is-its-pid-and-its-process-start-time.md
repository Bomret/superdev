# 0317: A test slot holder is its pid and its process start time

**Status:** Accepted

**Amends:** [ADR 0291](0291-test-runs-share-per-repository-slots-and-wait-in-the-background.md), whose considered
option *Pid plus process start time* this decision takes, at a cost of one `ps` spawn per record instead of one per
poll.

## Context

A slot record names the verb's pid, and a waiter reads the slot as held while that pid is alive on the same boot. A
verb killed by SIGKILL leaves its record behind. When the operating system later gives that pid to an unrelated
process, every later run waits for a slot that no run holds, until that process ends or the machine reboots. ADR 0291
rejected the process start time as a fix, because reading it needs a `ps` spawn, and a waiter judges every occupied
slot on every 200 ms poll. The run-start reader already compares a recorded process start time for the same weakness
(ADR 0316).

## Decision

1. A slot record also names the process start time of the verb that holds it, read once when the verb takes the slot.
   Where the start time cannot be read (Windows, or `ps` fails), the record carries none.
2. A waiter reads a record of this boot whose pid is alive but whose process started at another time, outside the
   shared boot margin, as stale, and reclaims the slot as it reclaims a dead holder's slot.
3. A waiter compares the start time once for each holder, named by the record's pid and start time, and reuses that
   verdict while the pid stays alive, so the holder's own record rewrites reuse it too. A poll that finds the pid dead drops the verdict, so a pid that comes
   back is compared again. A start time `ps` could not read is never kept as a verdict. The pid's liveness is still
   read on every poll, so a holder that dies during the wait frees the slot at the next poll.
4. A record with no start time, as an older plugin version writes it, is judged by its pid and group alone.
5. A process start time is read in UTC, whatever time zone the reader runs in. `ps` prints the start as wall-clock
   text in the reader's own time zone, so two readers with different time zones, or one reading across a
   daylight-saving change, would otherwise see starts an hour or more apart, and a live holder would read as stale.

## Considered options

- *Compare on every poll.* Lost: about 5 `ps` spawns per second per occupied slot, the cost ADR 0291 rejected. It
  would also catch a pid reused within one poll interval, which needs the pid space to wrap in 200 ms.
- *A tolerance tighter than the boot margin.* Lost: a wall-clock step could then make a live holder read as stale, so
  two runs overlap at one slot without a word. A pid reused within the boot margin of the holder's start keeps the
  slot held, and the waiting line names the record the operator can remove.

## Consequences

- A verb spends one `ps` spawn when it takes a slot, and a waiter one per record it judges.
- A command's process group is judged by its group id alone, so a reused group id still keeps a slot held.
- The run-start reader shares the UTC reading, so a running test run no longer reads as ended when its reader runs in
  another time zone.
