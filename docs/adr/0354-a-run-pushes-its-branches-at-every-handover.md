# 0354: A run pushes its branches at every handover

**Status:** Accepted

**Amends:** [ADR 0167](0167-plan-pushes-the-scope-branch.md), under which implement, review, and the documentation pass
push nothing. [ADR 0353](0353-a-run-hands-over-through-its-anchor-and-its-branch.md), whose one branch becomes every
branch the run has open. [ADR 0299](0299-ship-merges-only-a-covered-tip.md), whose covered-tip gate the merge verb
judges too. [ADR 0288](0288-abandon-is-an-operator-command-over-a-local-teardown-verb.md), whose inventory lists the
remote slice and integration branches. [ADR 0065](0065-containment-refetches-the-base-before-it-answers-not-contained.md),
whose retest reads the commit the remote's base branch names instead of `FETCH_HEAD`, which a parallel fetch can replace.
[ADR 0274](0274-wrap-up-offers-to-delete-the-scope-branch.md), whose delete of a branch this machine holds no local
branch of takes point 8's test too.

**Context.** The scope branch reaches the remote when a plan ends and when the pull request opens. Every commit in
between exists on one machine. A run adopted elsewhere reads slices as merged whose commits the remote does not hold,
and stops.

**Decision.**

1. The main session makes a **Handover push** when an implementer returns, after each slice lands, and when implement or
   a review or document step ends or stops. It covers the scope branch, every open slice branch, and the integration branch. Submit-pr and ship keep
   their own pushes, and no other agent pushes.
2. The push goes to the scope branch also while its pull request is open. `scope.js merge` refuses an uncovered tip.
3. A slice branch is pushed under a lease on a tip this machine pushed or set out to push, or fetched and then built
   on, a record superdev keeps itself. The local tip is recorded before the first network call, so a tip the operator
   pushes by hand after a failed handover stays this machine's own. A fetch alone makes no tip known. A fetch the operator or a tool runs moves the remote-tracking ref, so that ref proves nothing about what this
   machine has seen.
4. All branches of one handover share one time bound. After a timeout or an unreachable remote, the step pushes once
   more at its end and not before.
5. A stop commits the run's uncommitted changes as work in progress and pushes them. A stop ordered through the
   conductor commits and pushes nothing.
6. A resume takes the merged slices from the branch where the published rows are older. A machine with an older local
   record follows the remote when it holds no work of its own, and stops otherwise.
   On a run shipped elsewhere, a local tip the remote base holds by content counts as no work of its own, because a
   push by hand or by ship records nothing. The base must hold it as point 8 states, a tip confirmed on record included,
   so an unpushed commit that takes part of the branch's work back still stops the run.
   A branch the remote held and holds no more is not put back unless this
   machine deleted it.
7. A slice's remote branch is deleted once the remote holds its merge. Abandon deletes an unmerged one under its one
   confirm, because a later run of the same scope name would take it for its own started work.
8. Content alone does not let a push replace a remote scope or integration tip this machine neither pushed nor fetched,
   because a tip that takes the branch's work back equals an earlier state of it. A tip past base is replaced only where
   it changes something since the fork point, and where the newest base commit that holds it also holds the change from
   each first-parent commit of the branch to it. That test needs git 2.40 for a branch with more than one commit past
   base. A branch base took and then edited again where the branch had merged base can read as not held, and the push
   is refused.

**Considered options.**

- *Push to a separate branch while a pull request is open.* It keeps unreviewed commits off the pull request, also for a
  merge a person makes on the host. It lost because the operator prefers one branch over a second one to fetch and
  delete.
- *Push in the background.* The run never waits. It lost because the result arrives late, and a session that dies first
  loses the push when it matters most.
- *Leave the coverage check to the ship step.* It saves a change to the merge verb. It lost because uncovered commits
  sit on the pull request, so only a check in the verb keeps them out when a step is skipped.
- *Always stop on a machine with an older record.* It saves code. It lost because moving between two machines would need
  hand work each time.
- *Name an unmerged slice branch at abandon and keep it.* The dropped work stays recoverable. It lost to the reuse
  danger of decision 7.

**Consequences.** Unfinished work is readable by everyone who can read the remote, and each push can start continuous
integration. A person or an auto-merge on the host can merge an unreviewed commit, and only the host's branch protection
prevents that. A crash loses what was committed or edited since the last handover.
