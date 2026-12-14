# 0298: The shell-write snapshot holds a file it cannot hash as unhashed

**Status:** Superseded

**Superseded by:** [ADR 0328](0328-the-run-trace-holds-only-what-scope-js-observes.md)

**Amends:** [ADR 0297](0297-a-bash-calls-writes-in-a-run-tree-are-detected-by-effect-and-reported-to-the-agent.md):
a Bash call in a run tree hashes each dirty or untracked path only within a per-file cap and a per-snapshot budget.

**Context.** The shell-write snapshot hashed each dirty or untracked path with one whole-file read. An untracked file
over 2 GiB, or a file the agent cannot read, threw before the snapshot was stored. Every later Bash call in that tree
threw the same way, so the note stayed silent for the rest of the run, and nothing showed it.

**Decision.**

- **A file the snapshot cannot hash gets an unhashed entry.** The entry is distinct from a hashed file and from a
  deleted path. A file is unhashed when it passes the per-file cap of 32 MiB, passes what remains of the per-snapshot
  budget of 256 MiB, or cannot be opened or read for any reason other than an absent path. A FIFO,
  socket, or device is unhashed too, and the snapshot never opens it. A symlink is hashed by its link text, and a
  directory gets no entry.
- **An unhashed entry is never compared by content.** A path unhashed in either snapshot is never named as changed. A
  Bash call that deletes an unhashed file draws the note naming it, because the deletion is observed without its
  content.
- **No path's state stops the snapshot from being stored.** A path the status lists as present that is absent when it
  is read still gives no note for that call alone.

**Considered options.**

- **A per-file cap alone.** It ends the 2 GiB throw. A tree with many files just under the cap can still run the hook
  past its own time bound on every call, which is the same lasting silence.
- **Leave an unhashed file out of the snapshot.** A file that later becomes hashable would read as newly listed and be
  named falsely.
- **Never name an unhashed file, deleted or not.** It saves one rule, and a removal of a large or unreadable file then
  draws no note.

**Consequences.** A change to an unhashed file draws no note. A file hashed on one call and unhashed on the next, as
the budget is spent in a different order, is not named, so the note can miss a change and never names one falsely.
Each Bash call in a run tree reads at most 256 MiB of file content.
