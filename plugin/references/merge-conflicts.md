# Merge-conflict resolution

**Resolve by intent.** Applies to a controller's conflicted merge: in the DAG loop, and in the base merge of
`scope-branch.md`'s `## Bringing the scope branch to base`. Resolve each hunk by what each side **meant**, read from
that side's primary sources. In the DAG loop those are each slice's `spec`, progress log, and commit messages. In the
base merge the scope side's are its own commit messages and its slices' `spec`s, and the base side's are the base
commits' own messages.

- **Trace both sides to their sources first.** Read what each side was building before you touch the hunk. A
  resolution from the conflict markers alone is a guess.
- **Additive conflicts take the union.** Where each side added something to the same place (list, enum, or `switch`
  entries, attributes, test methods, doc bullets), keep every addition from both sides. Never delete a sibling's test
  to make the merge compile.
- **Compatible intents compose.** Where two sides changed the same lines for different, non-competing reasons, write
  the version that honours both specs, and say so in one line.
- **Never invent new behaviour in a resolution.** The merged result does only what the two sides' sources already
  claim.

**A numbering collision moves this scope's number.** Applies to an ADR file or an invariant register entry this scope
added, whose number another side also took, whether or not git reports a conflict. `scope.js collisions` finds each
collision and prints the next number free on both sides and on every other live plan run (`skills/plan/SKILL.md`'s
shared-identifier check). Move this scope's file or entry to that number, update every citation of the old number on
the scope branch in the same resolution, and name each renumber, old and new, in the report.

- In the base merge, base's number never moves.

**Two targets resolve row by row.** Applies to a conflict in `docs/architecture.md`, add/add or amend/amend, after
the numbering collision above has moved this scope's numbers and their citations. Resolve it three-way against the
merge base into one file with one frontmatter block and one table per part of `references/target-architecture.md`'s
`## The form`. The plain union rule applies to no line of the frontmatter block. Settle each row of each part by the
table below, each line of the dependency diagram counting as a row keyed by the whole line, its edge.

- **An add/add has no merge-base file.** Take as its base the commit a `Target seeded from <commit>` line names in the
  message of either side's commit that added `docs/architecture.md` (`skills/plan/SKILL.md`'s **A target in another
  scope**). Where neither side records one, or a recorded commit is not readable in this checkout, a row only one side of the add/add holds escalates per **A genuine
  winner-picking overlap escalates**, never kept as added.

| A row, keyed by its first cell, on the two sides against the merge base | Result |
|---|---|
| Added on one side, or added on both sides with the same cells | Kept, once |
| Changed on one side and unchanged on the other | The change is kept |
| Removed on one side and unchanged on the other | Stays removed, so a migration's removed divergence row stays gone |
| Changed on both sides, added on both sides with different cells, or changed on one side and removed on the other | Escalated per **A genuine winner-picking overlap escalates**, never resolved by picking a side |

**Conclude a resolved conflict with `git -c commit.cleanup=scissors -C <run-root>/scopetree merge --continue`.**
Applies to every resolved conflict. Stage the resolution first. The merge's own `-F <file>` message waits in
`MERGE_MSG`, and the scissors cleanup keeps every line of it while dropping git's `# Conflicts:` block.

**Correct the interface block before you conclude.** Applies to a slice merge whose resolution changed an interface
the slice decided. Edit the block (`commit-messages.md`'s `## A slice merge's body`) in the file
`git -C <run-root>/scopetree rev-parse --git-path MERGE_MSG` prints, so it names the merged interface.

**A failed merge with no `MERGE_HEAD`.** Applies to a controller's merge in the scopetree that exited non-zero and
left no `MERGE_HEAD` (`git -C <run-root>/scopetree rev-parse -q --verify MERGE_HEAD` finds none). It recorded
nothing. Relay git's output, check that `git -C <run-root>/scopetree status --porcelain` shows the scopetree
unchanged, and stop and escalate. **`--unattended` → block** (`scope-mode.md`'s `## Unattended`); **`--conducted` →
relayed stop** (its `## Conducted`).

**A refusal is no conflict.** Applies to a merge that exited non-zero and left `MERGE_HEAD` set, before any branch
reads it as a conflict. Run `git -C <run-root>/scopetree diff --name-only --diff-filter=U`. An empty listing means a
hook or git refused to record the merge commit, so take **A refused merge**. A listing names a conflict, resolved or
escalated above.

**A refused merge.** Applies to a refusal (`references/commit-messages.md`'s `## A refused commit or merge`). Report
git's own output, stop, and escalate to the operator. **`--unattended` → block** (`scope-mode.md`'s `## Unattended`); **`--conducted` → relayed
stop** (its `## Conducted`).

- **A refused first attempt** → run `git -C <run-root>/scopetree merge --abort` before you stop. The scopetree is clean
  again.
- **A refused `merge --continue`** after a resolution → leave the merge in place with its staged resolution. The next
  base step's **Check the scopetree first** stops on the set `MERGE_HEAD` until the operator concludes it.
- **A refused slice merge** → the slice stays unmerged with its slicetree. Record it `blocked` in the ledger and in the
  store, and append the line `merge refused` to its progress log, `<run-root>/reports/<id>/progress.md`.
  `implement-full-resume.md` reads that line and merges the slicetree again, never re-dispatching an implementer.
- **A refused integration-branch merge** → the scopetree stays on the scope branch. Record the integrate-and-verify
  slice `blocked`, append `merge refused` to its progress log the same way, and `implement-full-resume.md` runs its
  merge again.

**A genuine winner-picking overlap escalates.** Applies to the same decision made two incompatible ways, where
honouring one spec violates the other. Compatible intents on the same lines compose instead.

1. List the conflicting files: `git -C <run-root>/scopetree diff --name-only --diff-filter=U`.
2. Run `git -C <run-root>/scopetree merge --abort`. The scopetree is clean again.
3. Stop, dispatching no slice, and escalate to the operator, who resolves the conflict. **`--unattended` → block**
   (`scope-mode.md`'s `## Unattended`); **`--conducted` → relayed stop** (its `## Conducted`).
