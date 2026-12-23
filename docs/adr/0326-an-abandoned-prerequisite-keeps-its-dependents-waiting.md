# 0326: An abandoned prerequisite keeps its dependents waiting

**Status:** Accepted

**Amends:** [ADR 0106](0106-verifying-and-closing-a-shipped-scope-are-separate-human-only-commands.md), whose anchor
dependency was satisfied by any close of the anchor it names.

**Amended by:** [ADR 0343](0343-store-and-pull-request-text-names-no-tool.md), which makes Forgejo's abandoned signal
the comment `Closed as abandoned.`.

## Context

An anchor dependency (`**Blocked by feature:**`) records that a feature cannot be built until another one has
landed. `plan-contract.md` counted it satisfied once the named anchor was closed, whatever closed it, and every
slice-store seed read a closed blocker that carries no feature label as a finished feature. `/superdev:abandon`
closes the anchor and removes the feature label, so a dependent read as unblocked right after its prerequisite was
abandoned. The abandon skill told the operator the opposite: a waiting feature keeps waiting on a closed blocker the
operator resolves by hand. A sibling blocker inside a shared anchor already followed that second reading: a slice
closed as abandoned never satisfies it.

## Decision

An anchor dependency on a feature whose anchor was **closed as abandoned** stays unsatisfied. Each slice-store seed
reads the abandoned close from what its **Close as abandoned** call leaves on the record: GitHub's `state_reason`
`not_planned`, Forgejo's `Abandoned via /superdev:abandon` comment, and Jira's *Abandoned resolution*. A blocker the
store reports as not existing still satisfies the dependency, as the contract states, and any other failed read stays
a failed read.

## Why

The dependency is recorded only when the second feature cannot be built until the first has landed. An abandoned
feature never landed, so the reason for the wait still holds. The operator decides what the dependent does next:
drop the line, plan the prerequisite again, or abandon the dependent too.

## Considered options

- **Any close satisfies the dependency.** One reworded line in the abandon skill and no new store read. Rejected: a
  dependent then starts on work that never landed.

## Consequences

Each seed's **Read an anchor's dependencies** reads the blocker's close reason, and on Forgejo its comments. A
blocker closed by hand without superdev's abandoned marker reads as a finished feature. `/superdev:status` keeps
grouping such a dependent as `waiting`, naming the abandoned blocker.
