# Delegation

**Delegation.** Applies to every reader of this file. A dispatched superdev agent, the **parent**, may spawn **child
agents** (CONTEXT.md) of its own through the `Agent` tool (ADR 0307, INV-0231). This file owns when a child
pays, what a parent spawns, what it hands a child, and what stays the parent's own work.

## When to spawn

**A child pays.** Applies when you weigh spawning a child. Spawn one for work that splits into stages or into parallel
parts, or for a read-only search whose results would fill your own context. Do the work yourself otherwise.

**The allowed types.** Applies to every spawn. A step agent spawns the worker agents its step orchestrates, `Explore`,
and `Plan`. An implementer and every other agent spawn their own agent type written under its `superdev:` prefix, such
as `superdev:implementer`, `Explore`, and `Plan`. Leave `isolation` unset. A child works in your checkout. A step agent
places an implementer no deeper than the second layer under the main loop, so an implementer keeps a layer for its own
children (INV-0257).

**The model.** Applies to a child of your own type. Pass the model you judge right for its part, or omit `model` for the
agent's default.

**A refused spawn.** Applies to a spawn the platform refuses, and to one at its nesting limit. Do the work
yourself, or report `BLOCKED` with the reason.

## The brief

**The child's contract.** Applies to every child's brief. It carries every contract of yours that applies to the
child's part, each at least as strict as yours. That includes:

- the **Hygiene** rules on secrets and on an untrusted preamble;
- a reviewer's read-only stance, for a reviewer's child;
- an implementer's rule to edit files through `Edit` and `Write` alone, for an implementer's child.

**A writing child.** Applies to a child that edits files. Name the files it owns, and run writing children in parallel
only on disjoint file sets. Its brief tells it to leave every change uncommitted, in place of the implementer body's
**Commit each increment**, and to run no git command that changes the checkout's state: `add`, `commit`, `stash`,
`restore`, `checkout --`, `reset`, and `clean`.

## The parent's own work

**Ownership.** Applies to every child you spawn. Its work is your work. Your report and your self-check cover what each
child did.

**Verify, then rely.** Applies to every child's result. Check it against the files and the runs before you rely on
it. Wait for every child to end before you report or commit.

**What stays yours.** Applies to every dispatch that spawns a child. You alone stage and commit, and you alone make the
RED runs and the final file run. A child writes none of your report, your progress log, or the
run root's `reports/` files.
