# Review in scope mode: the closing batch

Applies to a scope-mode `/superdev:review`. `${CLAUDE_PLUGIN_ROOT}/references/review-scope-mode.md` sends it here at entry when an earlier step left harmless findings, and once no blocking finding is open. `<run-root>`, `<branch>`, and `<range-base>` are the values `review-scope-mode.md` names, and a `§` number names that file's step. ADR 0361, INV-0094, and INV-0171 hold the decision.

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

- **The log's `batch` line reads `done`** → the run had its one batch. Set each open harmless finding `reported`, and name it once in the report.
- **No open harmless finding, and the line does not read `open`** → run `scope.js findings batch none --root <run-root>`, `minors clear`, and go to §4.10.
- **The line reads `open`** → **A batch that was interrupted**.
- **Otherwise** → **The batch's fix**.

**The batch's base.** Applies while the batch is open. It is the reviewed tip (`scope.js get reviewed`), which §2's **The record after a verdict** wrote for the verdict before the batch. That record's third write waits for **The batch's end**, so the base stands through an interruption.

**The batch's fix.** Applies to a batch that starts, and to an interrupted one whose fix is unfinished. Run `scope.js findings batch open --root <run-root>`, then `findings cycle batch`, which counts this fix as the batch's first cycle. Dispatch **one** `superdev:implementer` with every open harmless finding of the log, warranted cuts included, each quoted under its id with its remedy. It is the closing batch dispatch of the implementer's own contract, sized and wrapped as §4.7's **The fix dispatch** states, with the id `batch-<n>`.

- **Its values**: the scope checkout; the batch's base as a full commit; the `<run-root>/dod.md` path with no listed line; `<base>` as `<base-branch>`; §4.7's commit values; and the verify skill's path, or `none`.
- **Tell it** to change no behavior a criterion fixes and to report such a finding unedited, and to work its sibling surfaces and same-defect instances as §4.7 states.
- **Its report** takes §4.7's **The report check**.
- **A finding it reports unedited** → set it `reported`, and name it in the report with the reason.
- **A finding it closed with evidence** → set it `fixed` with the commit the evidence names.

**The batch's read.** Applies once the fix is in. Dispatch one fresh `superdev:final-reviewer` whose subject is the batch's commits, from the batch's base to the tip, both as full commits (`final-reviewer`'s **Batch subject**). It is the batch's only read of its whole range. Record its verdict in the log:

- **A finding the batch fixed** → `findings set <id> fixed --commit <full sha>`.
- **A break**, a defect the batch's own change caused → `findings add blocking --source batch`. Take **A break**.
- **A blocking defect the batch did not cause** → `findings add blocking`. Take **Another blocking defect** once the batch has ended.
- **A harmless remark** → `findings add harmless`, then `findings set <id> reported`. Name it once in the report. It starts no fix.

**A break.** Applies while a finding with `source: batch` is open. Run at most two more cycles, each counted by `findings cycle batch` before its dispatch. Continue the batch's implementer (`${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Warm cycles`) with the open breaks: it fixes each one, or takes the change back. Then continue the batch's reviewer with the cycle's range as its subject, for that spot alone.

- **A change taken back** → set the break and the harmless finding behind the change `taken-back`, and name the harmless one in the report.
- **A break still open once `cycles batch` reads 3** → **The take-back**.

**The take-back.** Applies to each break left after the third cycle's read, or whose repair cannot run. Make it yourself with git, in the scope checkout.

1. Revert the change that caused the break: `git revert --no-edit <commit>` where a commit holds nothing else, and otherwise the change alone, as a commit of its own. Run the affected cases once, per `${CLAUDE_PLUGIN_ROOT}/references/test-selection.md`'s `## The build loop`. Then continue the batch's reviewer once more, for that spot alone.
2. A break that read still finds → take every file it names, with the test files the batch changed for them, back to the batch's base: `git checkout <batch base> -- <file>...`, and `git rm` for one the batch added. Commit. No further read follows.
3. Set each break and each harmless finding whose change is gone `taken-back`, and name the harmless ones in the report.

**A dispatch that fails.** Applies to a denied or failed implementer or reviewer of the batch, attended, `--unattended`, and `--conducted` alike. Dispatch it once more, fresh, with the same values. A second failure ends the batch and blocks nothing. A denial also writes the `**Degraded:**` entry of `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Degraded passes`, and asks for no verdict.

- **The implementer is missing** → keep what the reviewer has read. Commits of the batch no reader has judged go to **The batch's read**. An open break goes to **The take-back**.
- **The reviewer is missing** → revert the batch's commits nobody read, the newest first, and set their findings `taken-back`. Read no revert.
- Then set each harmless finding still open `reported`, name it in the report, and take **The batch's end**.

**A batch that was interrupted.** Applies to a log whose `batch` line reads `open`. The batch goes on in place of an entry review, whatever §4.1's **The reviewed-tip check** printed, except `whole`, which reviews the whole range first, and `criteria-changed`, whose judgment of the criteria comes first. Read the commits since the batch's base, and take the first case that fits.

- **An open break** → **A break**, with the cycles `cycles batch` leaves.
- **Open harmless findings, and no recorded finding of the batch's read** → make the dispatch of **The batch's fix** again, and count a cycle only where `cycles batch` reads 0. The implementer closes what the commits already fixed.
- **Otherwise** → **The batch's read**.

**The batch's end.** Applies once no break is open. Make these writes in this order, then go to §4.10.

1. `scope.js findings batch done --root <run-root>`.
2. `scope.js minors clear --root <run-root>`.
3. §4.10's **The reviewed tip** and **The covered tip**, with the last commit of the batch as `<judged tip>`, a revert included.

**Another blocking defect.** Applies to a blocking defect the batch did not cause. It takes a blocking cycle of §4.7 where `cycles blocking` leaves one, whose re-review continues the batch's reviewer, and otherwise `review-scope-holds.md`'s `## At the cap`. A harmless finding met there is `reported`.

**After the documentation step.** Applies to a batch that landed commits. §4.10 reads them as a fix cycle's commits: the doc-pass record is cleared and each met `docs` line is unticked, which leads to one documentation pass. The batch starts no further review.
