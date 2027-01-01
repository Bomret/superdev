# Review in scope mode: the closing batch

Applies to a scope-mode `/superdev:review`. `${CLAUDE_PLUGIN_ROOT}/references/review-scope-mode.md` sends it here at entry when an earlier step left harmless findings, and once no blocking finding is open. `<run-root>`, `<branch>`, and `<range-base>` are the values `review-scope-mode.md` names, and a `§` number names that file's step.

## The slices' findings

**The copy.** Applies at entry, before the first reviewer dispatch, when `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" get minors --root <run-root>` names a slice. For each named slice, read the last `Open Minors` entry of `<run-root>/reports/<id>/progress.md`, as the later entries of that log leave it. Add each finding with `scope.js findings add harmless --source <id> --root <run-root>`, its text with its `file:line` and remedy on stdin through a quoted heredoc (`<<'SUPERDEV_TEXT_EOF'`). The verb returns the id of a finding the log already holds, so a second copy adds none twice.

- **A slice whose log or entry is missing** → name the slice in the report as one whose harmless findings are lost. It gets no new review.
- **`unchanged <sha>` with no `open`** → a finding this copy left open makes the verdict read as `unchanged <sha> open`.
- **The queue stays** until **The batch's end** clears it.

**An earlier version's sweep.** Applies to a run root that holds `sweep.md`, once, in place of the copy for each slice that log collected. It is the log of a fix pass an earlier version ran over the same queue. Read the findings its last re-review lists open, or the collected ones where none ran.

- Add each Critical and Important one with `findings add blocking`, and every other one with `findings add harmless`, `--source` naming its slice.
- Rename the file to `sweep-taken-over.md` once every one is in the log.

## The closing batch

**When it runs.** Applies once per invocation, when no blocking finding is open, no criterion stands broken outside an accepted one or a ceiling, no related item stands, and §4.2's **The second read** raised nothing.

- **A one-reader review's own harmless findings** read `reported` already (§2's **The one reader's harmless findings**), so none of them counts as open below.
- **The log's `batch` line reads `done`** → the run had its one batch. Set each open harmless finding `reported`, and name it once in the report.
- **No open harmless finding, and the line does not read `open`** → run `scope.js findings batch none --root <run-root>`, `minors clear`, and go to §4.10.
- **The line reads `open`** → **A batch that was interrupted**.
- **Otherwise** → **The batch's fix**.

**The batch's base.** Applies while the batch is open. It is the scope tip right before the batch's first commit. `scope.js findings batch open --base <full sha> --root <run-root>` records it at the first call and keeps it at a later one. `findings list` prints it as the `base:` line under `batch open`, in a later session as well.

**The batch's own commits.** Applies to every step below that undoes or judges the batch's work. They are the commits after the batch's base that the batch's implementer or your take-back made. Read them from this session's reports, and after an interruption from each commit's change held against the log's findings. A base merge is none of them, and neither is a commit you cannot place.

- **Work the implementer left uncommitted** → commit it as one of them before a read or an undo.

**The batch's fix.** Applies to a batch that starts, and to an interrupted one whose fix is unfinished. Run `findings batch open` with the scope tip as `--base`, then `findings cycle batch`, which counts this fix as the batch's first cycle. Dispatch **one** `superdev:implementer` with every open harmless finding of the log, warranted cuts included, each quoted under its id with its remedy. It is the closing batch dispatch of the implementer's own contract, sized and wrapped as §4.7's **The fix dispatch** states, with the id `batch-<n>`.

- **Its values**: the scope checkout; the batch's base as a full commit; the `<run-root>/dod.md` path with no listed line; `<base>` as `<base-branch>`; §4.7's commit values; and the verify skill's path, or `none`.
- **Tell it** to change no behavior a criterion fixes and to report such a finding unedited, and to work its sibling surfaces and same-defect instances as §4.7 states.
- **Its report** takes §4.7's **The report check**.
- **A finding it reports unedited** → set it `reported`, and name it in the report with the reason.
- **A finding it closed with evidence** → set it `fixed` with the commit the evidence names.

**The batch's read.** Applies once the fix is in. Dispatch one fresh `superdev:final-reviewer` whose subject is the commits after the reviewed tip (`scope.js get reviewed`), each named as a full commit: the batch's own, read as their own diffs, and a base merge, read as its remerge-diff (`final-reviewer`'s **Batch subject**). Hand it the batch's harmless findings. It is the batch's only read of its whole work. Where no commit stands after the reviewed tip, dispatch none. Record its verdict in the log, and then the reviewed tip, as §2's **The record after a verdict** states:

- **A finding the batch fixed** → `findings set <id> fixed --commit <full sha>`.
- **A break**, a defect the batch's own change caused → `findings add blocking --source batch`. Take **A break**.
- **A blocking defect the batch did not cause** → `findings add blocking`. Take **Another blocking defect** once the batch has ended.
- **A harmless remark** → `findings add harmless`, then `findings set <id> reported`. Name it once in the report. It starts no fix.

**A break.** Applies while a finding with `source: batch` is open. Run at most two more cycles, each counted by `findings cycle batch` before its dispatch. Continue the batch's implementer (`${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Warm cycles`) with the open breaks: it fixes each one, or takes the change back. Then continue the batch's reviewer with the commits after the reviewed tip as its subject, the batch's own for that spot alone, and record the reviewed tip after its verdict.

- **A commit there that is none of the batch's own** is read whole, a base merge as its remerge-diff.
- **A reviewer that cannot be continued**, as in a later session → a fresh one reads every commit of that subject whole and gets the open breaks.
- **A change taken back**, once its read closes the break → set the break and the harmless finding behind the change `taken-back`, and name the harmless one in the report.
- **A break still open once `cycles batch` reads 3** → **The take-back**.

**The take-back.** Applies to each break left after the third cycle's read, or whose repair cannot run. Make it yourself with git, in the scope checkout.

1. Revert the change that caused each break: `git revert --no-edit <commit>` where a commit holds nothing else, and otherwise the change alone, as a commit of its own. A revert git refuses or that conflicts → abort it, and take step 2 for that break. Run the affected cases once, per `${CLAUDE_PLUGIN_ROOT}/references/test-selection.md`'s `## The build loop`. Then make the reviewer's read as **A break** states, once, where a revert of this step stands.
2. A break still open after that read, one it raised included → undo the batch's own work in every file the break names and every file its cause or a repair of it changed, with the test files the batch changed for them. For each of the batch's own commits that changed one of these files, the newest first and a revert included, run `git diff --binary <commit> <commit>^ -- <file>... | git apply --3way`. Settle a refused or conflicting undo by hand, until these files hold every change another commit made there, a base merge's included, and none of the batch's. Commit. No read of this undo follows.
3. Set each break whose cause is gone, and each harmless finding whose change is gone, `taken-back`. Name the harmless ones in the report.

**A dispatch that fails.** Applies to a denied or failed implementer or reviewer of the batch, attended, `--unattended`, and `--conducted` alike. Dispatch it once more, fresh, with the same values. A second failure ends the batch and blocks nothing. A denial also writes the `**Degraded:**` entry of `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Degraded passes`, and asks for no verdict.

- **The implementer is missing** → an open break goes to **The take-back**. With none open, the commits after the reviewed tip go to **The batch's read**, and a break it raises to **The take-back**.
- **The reviewer is missing** → take steps 2 and 3 of **The take-back** for each open break first, whether or not its cause was read. Then undo the batch's other commits after the reviewed tip whole, as step 2 undoes a commit, and set their findings `taken-back`. Leave every take-back commit standing, and read no undo.
- Then take **Commits the batch did not make** where it applies, and last **The batch's end**.

**A batch that was interrupted.** Applies to a log whose `batch` line reads `open`. The batch goes on in place of an entry review, whatever §4.1's **The reviewed-tip check** printed, except `whole`, which reviews the whole range first, and `criteria-changed`, whose judgment of the criteria comes first. Note first whether the log records a finding of the batch's read. Then take **Commits the batch did not make**, and after it the first case that fits.

- **An open break** → **A break**, with the cycles `cycles batch` leaves.
- **Open harmless findings, and no finding of the batch's read noted** → make the dispatch of **The batch's fix** again, and count a cycle only where `cycles batch` reads 0. The implementer closes what the commits already fixed.
- **Otherwise** → **The batch's read**.

**Commits the batch did not make.** Applies to an interrupted batch, and to one about to take **The batch's end**, when a commit after the reviewed tip is unread and none of the batch's own: a base merge, a commit the operator made, or one you cannot place. Make the entry dispatch of §4.1's **Delta review** over `<sha>..<branch>` first, a conflict-resolving merge read as its remerge-diff plus its **Reach**, with no `simplicity-reviewer`. Name the batch's own commits in it, the harmless findings they serve, and the open breaks, so its verdict also judges them as **The batch's read** does.

- **Its verdict** is recorded as **The batch's read** states, the reviewed tip included. That reviewer is the batch's reviewer from here, and a break it raises goes to **A break**.
- **A denied or failed dispatch of it** is no dispatch of the batch: §2's **The warm re-review** and **A denied dispatch** state what replaces it. The batch goes on once that read is recorded.

**The batch's end.** Applies once no break is open and each commit after the reviewed tip is an undo the text above leaves unread, or a commit such an undo took back. Make these writes in this order, then go to §4.10. The batch starts no further review.

1. `findings set <id> reported` for each harmless finding still open, named in the report.
2. `scope.js findings batch done --root <run-root>`.
3. `scope.js minors clear --root <run-root>`.
4. §2's **The owed doc pass**, for batch commits no read judged.
5. §4.10's **The reviewed tip** and **The covered tip**, with the scope tip as `<judged tip>`, an unread undo included.

**Another blocking defect.** Applies to a blocking defect the batch did not cause. It takes a blocking cycle of §4.7 where `cycles blocking` leaves one, whose re-review continues the batch's reviewer, and otherwise `review-scope-holds.md`'s `## At the cap`. A harmless finding met there is `reported`.
