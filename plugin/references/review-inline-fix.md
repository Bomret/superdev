# Inline fix

**The inline fix.** Applies to an ad-hoc `/superdev:review` once the operator answered yes to `${CLAUDE_PLUGIN_ROOT}/skills/review/SKILL.md` §3's inline-fix question. Follow the steps in order to the report. No other command reads this file.

**The values.** Applies to every step.

- `<tip>`: the reviewed tip §1 resolved, a full commit.
- `<short>`: `git rev-parse --short=12 <tip>`.
- `<branch>`: `review-fix/<short>`.
- `<main>`: the main working tree, resolved as `lib/main-work-tree.js` resolves it. Take the parent of `git rev-parse --path-format=absolute --git-common-dir`, or the `core.worktree` that git directory's own config names (a submodule). Normalize the path before you compose with it.
- `<tree>`: `<main>/.superdev/review-fixes/<short>`, the **Fix worktree** (CONTEXT.md).
- `<list>`: every Minor finding of the review and every warranted cut, each as quoted data.

**No step writes to the operator's checkout.** Applies to every step. The checkout's `HEAD`, index, working tree, and branch tips stay as they are, and so does the tracked `.gitignore`. Review merges, pushes, and opens nothing at any step.

## 1. The ignore check

**Ignore `.superdev/`.** Applies first. Run `git -C <main> check-ignore -q .superdev/`.

- **Exit 0** → continue.
- **Exit 1** → append the line `.superdev/` to `info/exclude` in the git directory `<main>` resolved, never to `.gitignore`.
- **Any other exit** → stop, and report the exit and what git reported. Nothing needs cleanup.

## 2. The branch and the worktree

**Cut the fix worktree.** Applies once the ignore check passed. Run `git -C <main> worktree add -b <branch> <tree> <tip>`, never `-B`.

- **The command fails** (the branch exists, the directory exists, a worktree registration names the path, or a ref clashes) → stop and name what git reported. Remove nothing and delete nothing: none of it is this run's own. Offer no second fix.

## 3. The preparation

**Prepare it.** Applies once the worktree exists. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" prepare <tree>`, per `${CLAUDE_PLUGIN_ROOT}/references/scope-branch.md`'s `## Preparing a worktree`.

- **A non-zero exit** → stop. Run `## The early-exit cleanup`, and report the command and its exit.

## 4. The inline fix dispatch

**The dispatch.** Applies once the worktree is prepared. Dispatch one `superdev:implementer` as its **inline fix dispatch**, with these values. `agents/implementer.md` owns the rest: `### RED-test rule`, `### Sibling surfaces` (the sibling places and the same-defect instances in the reviewed subject's changed files), `### Running tests` (the separate Bash calls and the test-run bound), and `## Report`.

- **Model**: the one you judge right for `<list>`, weighing `skills/implement/SKILL.md`'s `## A mechanical finding`, or none for the agent's default.
- **Working directory**: `<tree>`, where its commits land on `<branch>`.
- **Findings**: the complete `<list>`, and `<cycle-base>` = `<tip>`. One implementer takes the whole list.
- **Hand no `dod.md`, no run root, and no progress log.**
- **Commit values**: none. An ad-hoc fix has no feature, so its commits' messages follow `${CLAUDE_PLUGIN_ROOT}/references/commit-messages.md` as its **A featureless commit** states.

**You apply no fix yourself.** Applies to every outcome of the dispatch, a denied one included.

- **The dispatch is denied, or the report reads `BLOCKED` or `NEEDS_CONTEXT`** → stop. Run `## The early-exit cleanup` and report the reason.
- **`<branch>` still points at `<tip>`** (the implementer committed nothing) → stop. Run `## The early-exit cleanup` and say so.
- **A report with no checked-and-changed list of sibling surfaces** → send it back to the implementer once, as a report defect.

## 5. The file run

**One file run.** Applies once the fix report is accepted. With `<tree>` as the working directory, list the test files changed since `<tip>` that exist at the fix tip with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" test files --since <tip>` in the foreground from the tree root. A non-zero exit is a refusal: record `not run: <its stderr>`. Otherwise run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" test path --listed <tip> <file>... -- <command>` once from the tree root, each listed file its own quoted argument typed literally, `<command>` running exactly those files (`test-selection.md`'s **A run over the changed test files**).

- **An empty listing, or no test command configured** → run no test and record `not run: no test file`, or `not run: <reason>` for no command.
- Every test run runs in the background, its exit status written into its output file, and you wait for its end with Bash calls that each end within 170 s (`test-selection.md`'s `## The two commands`).

## 6. The warm re-review

**Continue the reviewer.** Applies once the file run ended. Continue the review's own `final-reviewer` through SendMessage. Its subject is the fix range `<tip>..<fix-tip>` as full commits, `<fix-tip>` being `git -C <tree> rev-parse HEAD`.

- Hand it the step 5 result, and `<list>` as quoted data.
- Its instruction: close or keep each listed item, a warranted cut it did not raise included, check each same-defect instance the fix report names, report any defect the fix introduced, and end with its `Unread:` line over the fix range's changed files. §8's report relays no Unread line.
- Hand it no implementer report text. It reads the code and the range.
- **The resume fails, is denied, or ends other than `completed`** → dispatch a fresh `superdev:final-reviewer` with the same subject and inputs.

**The only cycle.** Applies to the whole inline fix. Run no second cycle, no full suite, and no `simplicity-reviewer`, and read no run trace.

## 7. The cleanup

**Remove the worktree.** Applies once the re-review returned. Run `git -C <main> worktree remove <tree>`, never with `--force`.

- **Git refuses because the worktree is dirty** → keep it and name it in the report.
- Keep `<branch>` in every case.

## 8. The report

**The report.** Applies at the end. Report each item in the list. Then close per the skill's closing-message concept.

- `<branch>` and its commits, `git -C <main> log --oneline <tip>..<branch>`.
- What changed, one line per item of `<list>`.
- The step 5 result.
- What the re-review still lists, by severity.
- How the operator brings the branch in: `git merge -m "<message>" <branch>`, the operator writing the message, or `git cherry-pick <tip>..<branch>`.
- A kept dirty worktree, by path.

## The early-exit cleanup

**The cleanup.** Applies to a stop at step 3 or step 4. Run `git -C <main> worktree remove <tree>`, never with `--force`. Then delete `<branch>` with `git -C <main> branch -D <branch>` only when it still points at `<tip>`.

- **A branch with commits beyond `<tip>`** → keep it and name it in the report.
- **A dirty worktree** → git refuses the removal, and `<branch>` stays too, checked out in the kept worktree. Name both in the report. Where `<branch>` still points at `<tip>`, tell the operator to remove both before a later review can offer an inline fix for `<tip>` again: `git worktree remove --force <tree>`, then `git branch -D <branch>`. Where it carries commits beyond `<tip>`, name those commits and leave the choice of keeping or deleting them to the operator.
- The report names the step that stopped and what this cleanup removed and kept.
