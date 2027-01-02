# Full tier: resuming a run

Applies to the full playbook's controller on a `resumed` run kind and after a compaction mid-run, read from
`implement-full.md`'s `## Resume` with that playbook still in force.

## Resume (re-running on an existing scope)

**Reconcile, then re-enter.** Applies to every re-entry into an already-started scope: a fresh session, a re-run after
compaction, or an interruption mid-loop. Reconcile state with the steps below, then re-enter the DAG loop at step 1.

1. **Find the scopetree first**, per `scope-mode.md`'s `## The scope checkout`: present, recreated when absent, or a
   named stop when another working tree holds `<branch>`. Make no lock read of your own: `scope-mode.md`'s `## The run
   lock` owns that rule.
2. **Reconcile before dispatching.** Read the ledger through `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" state
   --root <run-root>`, its `slices` and `stage` fields. Rebuild `<run-root>/interfaces.md` as `implement-full.md`'s
   **Rebuild it** states, and read it. Cross-check the ledger against the verb's output and the store's slice statuses.
   - **A merged slice in git** is one the verb prints `merged <id> <base>..<tip>` for. Bring its row to that line first,
     per `scope-branch.md`'s **A landed slice**.
   - `<branch>` is the ledger's `**Branch:**` line, read in `implement-full.md`'s branch step, never rebuilt as
     `<type>/<scope>`.
   - The change type the implementer dispatch hands is that branch's prefix.
   - Read the verify skill's path again from `docs/agents/verification.md`'s `## Verify skill` for a `behavior`
     slice's dispatch or resume, and for a resumed sweep's fix and re-review, never from memory (`skills/implement/SKILL.md`'s **The
     config**).
   - **A `blocked` integrate-and-verify slice whose progress log `<run-root>/reports/<id>/progress.md` holds the line
     `merge refused`** → its integration
     merge was refused: run that merge again as `implement-full.md`'s **An epic carrying `## Integration branch`**
     states, before the runnable set.
   - A `malformed` entry names a slice row the ledger cannot read: resolve it before dispatching.
   - A `merged` row whose commits the branch lacks stopped the run before this step, per `scope-branch.md`'s `## Merged
     slices the branch lacks`. Handle every other `merged` row as its **A landed slice** states.
3. **Reconcile leftover slicetrees.** For each `<run-root>/slicetrees/<id>` still present, check its branch against
   the ledger.
   - **Already merged** → clean it up once its row records its range (step 2's **A merged slice in git**): `git worktree
     remove` and `git branch -D slice/<scope>/<id>`.
   - **Not yet merged, `blocked`, and its progress log `<run-root>/reports/<id>/progress.md` holding the line `merge
     refused` below its last `dispatch:` line, or anywhere in a log that holds no `dispatch:` line** → merge it again by `implement-full.md`'s DAG loop step 4, never
     re-dispatching an implementer (`merge-conflicts.md`'s **A refused merge**).
   - **Not yet merged otherwise** → resume it in place: prepare it per `scope-branch.md`'s `## Preparing a worktree`,
     then dispatch there with its existing commits intact, or continue a tiny slice there yourself.

   **A slicetree that ends on a work-in-progress commit.** Applies to a slicetree whose tip is one
   (`commit-messages.md`'s `## A work-in-progress commit`), before the list above. Take the case that fits:
   - **Its row reads `merged`** → keep the slicetree and its branch, and name both in the run's report, because no other
     branch holds that commit.
   - **Any other row, a `merge refused` one included** → resume it in place on top of the commit, as **Not yet merged
     otherwise** states. `<base>` stays the commit the branch was cut from, so the slice's review and its recorded range
     hold the commit.

   **An unfinished slice with no log.** Applies to a row at `in-progress`, `in-review`, or `blocked` whose progress log
   `<run-root>/reports/<id>/progress.md` is missing, with or without a slicetree.
   - **Its branch `slice/<scope>/<id>` exists** → continue the slice on it, its commits intact: add
     `<run-root>/slicetrees/<id>` with `git worktree add <run-root>/slicetrees/<id> slice/<scope>/<id>` when absent,
     seed the log, and resume it in place. `<base>` is `git merge-base` of the slice branch and the branch it merges
     into.
   - **No such branch, and commits of the slice on `<branch>`** → **A slice the lite tier started** below.
   - **No such branch otherwise** → move the row back with `scope.js slice <id> todo --root <run-root>`, and the store status with
     it, and seed the log.
   - **The fix-cycle count.** The missing log counts as no cycle recorded. Each log seeded here holds the line
     `fix-cycle count lost`, which keeps the loss for the run's report (`run-handoff.md`'s **Report**).
   **A revised slice.** Applies to every unmerged slice `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" get revised --root
   <run-root>` names, before the list above and whatever its row reads, `in-progress` after `scope-branch.md`'s **A started
   slice** included. A plan revision changed its text after its work had started, and its log's
   `dispatch: plan revision <started at>` line ends every entry above it. Resume its slicetree, or the branch **An
   unfinished slice with no log** finds or **A slice the lite tier started** cuts, with its commits intact.
   - **The dispatch** → hand the implementer the slice's current `spec` and `acceptance` from the store. Tell it to
     compare every existing commit with them, criterion by criterion, before any edit, to take out work the text no longer
     asks for, and to build what is missing.
   - **The review** → the slice's per-slice review runs from the start, as a first review of the whole `<base>..<tip>`. An
     earlier verdict, a queued merge, and an earlier fix-cycle count hold for nothing.
   - **The `merged` write** takes the slice off the list.

   **A slice the lite tier started.** Applies to an unmerged slice with commits of its own on `<branch>`
   (`scope-branch.md`'s **A lite slice's commits**), on a run whose ledger records this tier. The commits stay
   where they are and count as the slice's, the one the base step made of its uncommitted work included. Cut the slice's
   branch from `<branch>` where none exists. Take the first parent of the slice's oldest commit as `<base>`, for its
   dispatch, its review, and its recorded range, also where the branch exists already. This `<base>` stands in place of
   the merge base that **An unfinished slice with no log** takes. After the cut, add and prepare the slicetree, seed the
   log where it is missing, and resume the slice in place, as **Its branch `slice/<scope>/<id>` exists** states.
4. **Rebuild the runnable set** from reconciled state (`implement-full.md`'s DAG loop step 1) and continue. Where every slice is
   `merged`, go to run handoff.
