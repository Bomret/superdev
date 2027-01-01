---
name: review
description: Review a change — a commit range, a branch, a path, or the working tree — for correctness, architecture, security, and over-engineering. Read-only on an ad-hoc range, except an inline fix of small findings on the operator's yes; on a live superdev scope it reviews against the DoD and can drive the fix loop.
argument-hint: "[BASE..HEAD | branch | path | anchor reference | scope-slug | (empty, or the top-level path = changes, else a scope run, else the whole repo)]  [--unattended | --conducted]  [--chained]  [-- what it should do]"
---

# superdev review

Review a change end to end. §1 decides the mode before any dispatch.

- **Ad-hoc**: a spot-check, a pre-PR pass, a second opinion on someone else's branch, or `/superdev:sweep`'s code leg under `--chained`. No plan stands behind it, and §3 keeps it read-only, except the inline fix the operator agrees to.
- **Scope**: the range is a live superdev scope branch, the whole-scope review gate of the implement chain. It reviews against that run's Definition of Done, the whole scope range or, on a repeat invocation, the delta since the reviewed tip with the findings still open, drives the fix loop over every finding, and names `/superdev:document` as its successor, or the step after it where a documented scope owes no doc pass. It runs in the `superdev:review-step` agent, which the main loop dispatches per `${CLAUDE_PLUGIN_ROOT}/references/step-dispatch.md`. `${CLAUDE_PLUGIN_ROOT}/references/review-scope-mode.md` owns everything that differs, and only that agent reads it.

**Cited store rules.** Applies to every store rule cited by its bold name. Resolve it as `${CLAUDE_PLUGIN_ROOT}/references/plan-contract.md`'s `## Cited store rules` states.

**Cited sections.** Applies to every cited `## <heading>` section of a document. Read it with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" section <path>` and the heading on stdin through a quoted heredoc. A repository document an older seed wrote can lack a cited heading, and `section` then refuses: find the cited call by its bold name in that document, and name `/superdev:setup` in the run's report, whose re-run offers the missing section.

**The closing message.** Applies to every message this command ends on. Close it per `${CLAUDE_PLUGIN_ROOT}/references/response-shapes.md`'s `## The Next block` and `## The chain start`.

- A scope review's agent ends its reply per `review-scope-mode.md`'s closing message and integration bar, and the main loop acts on its marker per `step-dispatch.md`.
- A run under `--chained` prints no Next block, and an ad-hoc review starts nothing.
- An ad-hoc review's block names `/superdev:plan` where a Critical or Important finding or a failed file run stands.
- An ad-hoc review's block after an inline fix follows `review-inline-fix.md`'s **The next command**.
- Any other ad-hoc review's block says no command follows: a clean review, or a Minor-only remainder declined, unoffered, or left under `--unattended` or `--conducted`.

## 0. Config (optional)

**The config reads.** Applies to every run. Every file below is optional. A missing file costs the command only its hint.

- `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" config base` → the **base branch** to diff against; `absent` reads as `main`. In every git command, `base` is `refs/heads/<name>`, so a tag of the base branch's name never stands for it. A `<name>` with a remote's prefix takes `${CLAUDE_PLUGIN_ROOT}/references/scope-branch.md`'s **A remote's prefix** instead.
- `docs/agents/verification.md`'s `## Verify skill` → the **verify skill**'s path a live scope's fix loop hands (`${CLAUDE_PLUGIN_ROOT}/references/review-scope-mode.md`'s `## 0. Config`).
- `docs/agents/verification.md` → the **test command**. The controller runs it and hands `final-reviewer` the result and never the command: §2's file run states the ad-hoc run.

## 1. Range

**The flags.** Applies to `$ARGUMENTS` before any parsing. Neither flag is ever part of the range or the trailing description.

- **`--unattended`** comes out first, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s **Unattended** section.
- **`--conducted`** comes out beside it, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s **Conducted** section, and is refused together with `--unattended` before any write, naming both. Every `--unattended` rule applies under it, and each block is a relayed stop. The session id is `${CLAUDE_SESSION_ID}`.
- **`--chained`** comes out the same way. It marks a run `/superdev:sweep` dispatched as its code leg, in the **chained posture**. The concepts below state what it changes.

**The parse.** Applies after the flags. Parse `$ARGUMENTS` into a **range** and an optional trailing description of what the change should do.

- **Trailing description** → everything after a ` -- ` separator, or with no `--` a clear trailing natural-language sentence. It is `final-reviewer`'s `acceptance`.
- **`--chained` wins over scope mode** → skip the next bullet and resolve the range ad-hoc, whatever the invoking checkout's `HEAD` is.
- **Scope mode wins over both, otherwise.** Read `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md` for what makes the resolved range a live superdev run. When it is, capture `<run-root>` and dispatch the scope review through `${CLAUDE_PLUGIN_ROOT}/references/step-dispatch.md`, with `step` `review`, `start:` `typed`, the resolved range as `arguments:`, and the run root and scopetree of that run. Read no part of `review-scope-mode.md` here, and run no §0, §2, or §3 step in the main loop: the dispatch ends this invocation, and the agent's marker decides what follows.
- **No trailing description** → run issue-ref discovery, as the next concept states.

**Issue-ref discovery.** Applies when no trailing description is given and `docs/agents/issue-tracker.md` is configured. An explicit description always wins.

1. Grep the resolved range's `git log` for issue references. Take the keyword-qualified form (`Close[sd]?`, `Fix(e[sd])?`, `Resolve[sd]?` followed by `#<n>`, case-insensitive) and fall back to a bare `#<n>`.
2. Dedupe the numbers. Fetch each through the tracker's configured read-issue step.
3. Concatenate the titles and bodies into `acceptance`.

- **No tracker configured, or no reference found** → `acceptance` is "no formal specification — general correctness, security, and quality".

**Untracked files.** Applies before the range resolves. Run `git add -N :/` with the repo-root pathspec. A plain `.` covers only the current directory.

- **Files cannot be included** → check `git status --porcelain` and say so in the range announcement.
- **`--chained`** → run no `git add -N :/`. Untracked files are then outside the range: say so in the range announcement.

**The ref shape test.** Applies to every ref candidate: a branch name, or each non-empty half of a range. The argument is user input and never command text.

- **Admit** a candidate that matches `[A-Za-z0-9._/~^@{}:+-]+` and does not start with `-` (`HEAD~3`, `main^`, `@{u}`, a branch name with `+`). Never pass a failing candidate to git as a ref.
- **Quote** an admitted candidate in single quotes wherever it reaches git or `scope.js`.
- **Resolve** every admitted candidate through `git rev-parse --verify --quiet '<name>^{commit}'`. A candidate that does not peel to a commit does not resolve (`HEAD:README.md` passes the shape test and names a blob).

**A path argument.** Applies to a path, which may hold a space or a quote and takes no shape test. Quote it the same way. Write each `'` inside it as `'\''`. Pass it after `--` as git's pathspec.

- A scope slug reaches `scope.js` only after the slug charset of the scope-slug concept below admits it.

**The range shapes.** Applies once the flags are out and each ref candidate has its shape test. Resolve whatever remains to a concrete git range.

- **`BASE..HEAD`** or **`BASE...HEAD`**: the argument contains `..` and is no path on disk. An existing path such as `../x` takes the path shapes below.
  - Split it once at `...` or `..`. An empty half stands for `HEAD`, as git reads it, and takes no shape test (`main..`, `..main`, `HEAD~3..`, `main...`).
  - Each non-empty half passes the ref shape test and resolves through the quoted commit peel. Use the range as given, assembled and single-quoted (`git diff '<BASE>..<HEAD>'`).
  - A non-empty half fails the test or does not resolve → refuse, naming the argument and the half that failed, and dispatch nobody.
  - Both halves are empty (`...` alone) → no range: refuse, naming the argument, and dispatch nobody.
- **A branch**: no `..`, passes the ref shape test, and resolves through the commit peel.
  - The range is `merge-base(base, branch)..branch`.
  - A branch a live run root names takes its range base instead, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## The scope's range base`: `<range-base>..branch`.
- **A path outside the checkout**: it exists on disk and `git ls-files -- '<path>'` exits non-zero, git reporting the path outside the repository.
  - It resolves to nothing: stop, name the argument, say it lies outside the checkout, and dispatch nobody.
  - Git decides from the quoted input, so the test needs no path normalization.
  - `..` or `../x` at the top level takes this shape. A path through `..` that stays inside the work tree (`../plugin` from a subdirectory) passes the test and takes the path shapes below.
- **A path naming the checkout's top level** → the Empty shape, exactly as if no argument were given.
  - A path names the top level when both git calls succeed: `git -C '<path>' rev-parse --show-toplevel` prints the invoking checkout's own `git rev-parse --show-toplevel`, and `git -C '<path>' rev-parse --show-prefix` prints nothing. Compare the two strings as git prints them, with no path normalization. Any non-zero exit means the path does not name the top level.
  - Taking the Empty shape: `.` and `./` at the top level, the absolute top-level path, and a symlink to it.
  - Keeping the path shape: `.` from a subdirectory, any subdirectory, a submodule root, a nested repository, another linked worktree's root, the git directory, and a file.
- **A path or area**: it exists on disk inside the checkout, is no ref, and does not name the top level.
  - The range is the diff of the current branch against base, scoped to the path: `git diff <merge-base>..HEAD -- '<path>'`, or `git diff HEAD -- '<path>'` when uncommitted changes lie there.
  - When HEAD is a branch a live run root names, `<merge-base>` is the range base per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## The scope's range base`. Any other HEAD keeps the merge-base.
- **Standing code**: that same path where the scoped diff comes back **empty**. The subject is the files under it at `HEAD`, reviewed as they are rather than as a change.
  - A path with a non-empty scoped diff keeps that diff.
  - The path exists and holds no files → say there is nothing to review and dispatch nobody.
- **Empty** → the cascade of the next concept.
- **An anchor reference or a scope slug** → the concepts after the cascade, reached only once every shape above fails. A `<type>/<slug>` value is a branch, the shape above.

**The empty cascade.** Applies to an absent argument and to a path naming the top level. Review the first subject below that exists.

1. **The working tree carries uncommitted changes** (`git diff HEAD` non-empty) → review those. Say in one line which eligible scope this passed over when one exists: the single run root step 3 would have found, named by `scope.js candidates --stage merged,documented-unreviewed`. Several or none → say nothing extra.
2. **`merge-base(base, HEAD)..HEAD` is non-empty** → review that. When HEAD is a branch a live run root names, the range base per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## The scope's range base` replaces the merge-base: `<range-base>..HEAD`. Any other HEAD keeps `merge-base(base, HEAD)`.
3. **Not under `--chained`** → run `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an empty argument` cascade over the run roots at stage `merged` or `documented-unreviewed`, the stages the chain hands to this review.
   - Its resolved candidate is a scope slug. Resolve its range as the scope-branch concept below states.
   - Several candidates still put the question, and block under `--unattended` or relay under `--conducted`, as `## Resolving an empty argument` states.
   - **No candidate** → go on to step 4. This review adds step 3 after the shared cascade, so the cascade's own **No candidate** stop does not apply here.
4. **Otherwise** → **standing code of the whole repository**: the files at `HEAD`, the standing-code shape applied to the top level.
   - Before any reviewer starts, the range announcement lists every run root with its stage (the `none` lines of `scope.js candidates --stage merged,documented-unreviewed`, which step 3 already printed when it ran, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an empty argument`, *Run-root enumeration*) and adds a `/superdev:review <scope-slug>` line for the operator who meant a run. A repository with no run root says so.
   - The review is ad-hoc, attended, unattended, or conducted: no ledger write, no run lock, no fix loop.
   - No files at `HEAD` → say there is nothing to review and dispatch nobody.

**An anchor reference.** Applies to an argument that fails every shape above and reads as a store reference in any spelling `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an anchor reference` accepts. Resolve it by that section: its Scope name's slug names the run root, whose range the scope-branch concept below states. An argument that reads both as a store reference and as a slug whose run root holds a ledger stops, naming both readings, and dispatches nobody.

**A scope slug.** Applies to an argument that fails every shape above: no `..`, no ref (the ref shape test or the quoted commit peel fails), no path on disk, and no anchor reference. Validate it against `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## The scope slug` charset (`[a-zA-Z0-9][a-zA-Z0-9_-]*`, the test `lib/ledger.js`'s `SLUG_RE` applies) first. Address `.superdev/scopes/<arg>/` only after the slug passes.

- **The slug fails** (a `../`-shaped argument among them) → stop, name the argument and each shape it failed (the ref shape test or `git rev-parse`, no path on disk, the slug charset), and dispatch nobody.
- **It passes and a run root exists for it** (a `<run-root>/ledger.md` per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## A live scope run`) → resolve its range as the scope-branch concept below states.
- **No run root names the argument** → it resolves to nothing: no ref, no path on disk, no run root. Stop, name the argument and each shape it failed, and dispatch nobody. Only an absent argument and a path naming the top level reach the Empty shape.

**The scope branch's range.** Applies to a scope slug that names a run root, from the empty cascade or from a scope-slug argument. Read the run state with one `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" state --root <run-root>` call, and take `<branch>` from its `branch` field, the scope's `**Branch:**` line. `review-scope-mode.md` reads the `anchor`, `slices`, `stage`, and `suite` fields of that same output. Verify it with `git rev-parse --verify --quiet '<branch>^{commit}'`. The range is `<range-base>..branch`.

- The range base comes from `scope.js base resolve --branch <branch> --base <base> --root <run-root>` per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## The scope's range base`.
- No such line, or the named branch does not verify → run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" branch --root <run-root>` and act on its verdict per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## The scope branch`; name a `guess` or `guess-remote` route.
- The scope-mode bullet of the parse concept then recognizes a live run.
- **The early draft.** A live run at stage `merged` with no recorded pull request takes `${CLAUDE_PLUGIN_ROOT}/references/step-dispatch.md`'s **The early draft** before the `review-step` dispatch.

**The range announcement.** Applies after the range resolves and before any dispatch. State the concrete range or target (`Reviewing a1b2c3..d4e5f6`, or `Reviewing working tree changes incl. untracked`).

**The reviewed tip.** Applies to an ad-hoc subject that ends at a commit, at the range announcement. Resolve that commit to a full commit with `git rev-parse --verify '<ref>^{commit}'` and keep it as the reviewed tip §3's inline fix cuts from.

- **Ends at a commit**: a `BASE..HEAD` or `BASE...HEAD` range (its right half, `HEAD` when empty), a branch, a path diff over committed changes (`HEAD`), standing code (`HEAD`), and the empty cascade's committed range (`HEAD`).
- **Ends at no commit**: the working tree's uncommitted changes, and a path diff resolved as `git diff HEAD -- '<path>'`.

**The size caution** (qualitative, non-blocking). Applies to the range announcement. Glance at `git diff --stat`, or on a standing-code target at the file count under it (`git ls-files -- '<path>'`, the whole tree for the top level). Never block on it.

- **The change spans enough files or churn that one review pass would likely miss things** (a judgment call and no line count) → say so beside the announcement (`large, multi-concern diff; consider splitting it via /superdev:plan`) and proceed.

## 2. Review (parallel, read-only)

**The dispatch.** Applies to every review. Dispatch both reviewers in parallel. Scale the dispatch by the skip rules below. A scope review of a small change has one reader, per `${CLAUDE_PLUGIN_ROOT}/references/review-scope-mode.md`'s **The one-reader review**. Any other first full review of a scope adds `superdev:test-reviewer`, per `${CLAUDE_PLUGIN_ROOT}/references/review-scope-mode.md`'s **The first full review**.

**The size of a dispatch.** Applies before every reviewer and implementer dispatch of an ad-hoc review, the inline fix's and its fresh re-reviewer included. Read `${CLAUDE_PLUGIN_ROOT}/references/dispatch-sizing.md` once per run, and again after a compaction or a resume, and size the dispatch by it.

**The `final-reviewer` dispatch.** Applies to every dispatch of `superdev:final-reviewer`. Its `### What the dispatch hands you` owns each input's handling. This dispatch restates none of it. A scope review's inputs take the shapes of `## 2. Review` in `${CLAUDE_PLUGIN_ROOT}/references/review-scope-mode.md`.

- **Summary**: one line of what changed, derived from the diff unless the trailing description supplied one.
- **Acceptance**: §1's `acceptance`.
- **Subject**: the git range. On a standing-code target (§1's standing-code shape) hand the path and its file set at `HEAD` in place of a range, and derive the summary from that file set.
- **Suite result**: the file-run concept below hands it.

**The file run**. Applies to every ad-hoc dispatch of `final-reviewer`. A scope review runs no file run of its own and no full-suite run: `${CLAUDE_PLUGIN_ROOT}/references/review-scope-mode.md`'s `### 4.2 Red evidence` reads a recorded red result instead. The bullets below decide which run an ad-hoc dispatch gets.

- **A test command is configured in `docs/agents/verification.md` and the subject's tip is the checked-out tree** → from the tree root of the invoking checkout, list the changed test files with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" test files --since <ref>` in the foreground before the dispatch, and run the listed files once from the same directory as `test-selection.md`'s **A run over the changed test files** states. Hand the reviewer that result, or `not run: <its stderr>` for a refusal. `<ref>` is the range's base for a range, and `HEAD` for the working tree's uncommitted changes. A path subject keeps its own file list in place of the listing, so the run stays inside the path: `test path --listed <base> <changed test files> -- <command>`, `<base>` being the ref its scoped diff is taken against.
- **Every test run** runs in the background, its exit status written into its output file, and you wait for its end with Bash calls that each end within 170 s (`test-selection.md`'s `## The two commands`).
- **The changed test files** are the test-path files (`docs/agents/verification.md`'s `## Test paths`) changed since `<ref>` that exist at the tip, as `test files --since <ref>` lists them from git. On a path subject they are the test files the subject's diff changes that exist, each passed as its own argument. A subject with none runs no test: hand the reviewer `not run: no test file`.
- **The operator asks for the full suite** in this invocation's arguments or in the conversation → run `test full` in place of the file run, under the same tip condition, and hand it labelled full. `--chained` never runs it.
- **The subject's tip is the checked-out tree** when the subject is the working tree's uncommitted changes, or when its range ends at the commit `git rev-parse HEAD` names and `git status --porcelain` prints nothing.
- **Any other subject runs no test**: a range that ends elsewhere, another branch, and a standing-code target. Hand the reviewer `not run: <reason>` (the tip is not checked out, the working tree is dirty, standing code has no change, or no test command) and name the reason in your report.

**The `simplicity-reviewer` dispatch.** Applies to every dispatch of `superdev:simplicity-reviewer`. Hand it the same git range. `${CLAUDE_PLUGIN_ROOT}/references/simplicity-lens.md` owns the lens.

**The warranted cut**. Applies to every cut the simplicity lens recommends, through `simplicity-reviewer` in both modes, the one reader of a scope's small change, or a slice's first review in the implement chain. Warrant a cut only when every condition below holds. This is the rule `${CLAUDE_PLUGIN_ROOT}/references/implement-full.md` applies per slice.

- **The documented rules.** The cut honours the rules the repository documents for itself: its `AGENTS.md` or `CLAUDE.md` files, its `docs/agents/` configuration, and its invariant register. A repository that documents none meets this condition.
- **The requirements.** The cut removes nothing the work is required to have. On a slice review and a scope review, the Definition of Done and each slice's `spec` and `acceptance` state that. On an ad-hoc review, §1's `acceptance` states it, and a review without one meets this condition.
- **A claim of no use.** Applies to a finding `${CLAUDE_PLUGIN_ROOT}/references/simplicity-lens.md`'s `## A claim of no use` covers. Repeat its named search yourself, and add each way to reach the code that it left out. The condition holds when the search confirms the claim and no caller outside the repository is possible, as one is for a published API.

What follows from the verdict:

- **A warranted cut** joins the findings as a Minor finding. It blocks nothing on its own, and is settled where the review's other Minor findings are.
- **A declined cut** is named in §3's report with the condition it fails and the rule, requirement, or use behind it, and is not fixed.

**The skip rules.** Applies to every review. Evaluate them in this order.

- **A scope review** → `${CLAUDE_PLUGIN_ROOT}/references/review-scope-mode.md`'s `## 2. Review` decides first, by the size of the change and then by the `simplicity:` line. The rules below decide every other subject.
- **A standing-code target** (§1's standing-code shape) → `final-reviewer` alone, reporting `` not dispatched — standing code, no diff to review ``.
- **A tiny diff** (a handful of lines) outside a scope review → `final-reviewer` alone.
- **Prompt prose** is the text a model loads as instructions: a skill, an agent body, a reference either one reads, a `docs/agents/` file, a `CLAUDE.md` or `AGENTS.md`. It counts as code for these rules, so a diff that changes it is never docs-only.
- **Nothing plausible to cut** (a diff that changes only human-facing docs, such as a README, an ADR, or a glossary, or a diff already lean) → skip `simplicity-reviewer`.
- **`final-reviewer`** is never skipped.

**The reviewers' integration limit.** Applies to every reviewer dispatch. Ask no reviewer to integrate: the base branch changes only through `scope.js merge`, and each command below is the controller's.

- `git merge`, `git push`, `git rebase`, `git pull`, or `git subtree push`;
- `scope.js push` or `scope.js handover`;
- any code-host call that writes to a pull request.

**The slice reviewer.** Applies to every review. Dispatch no `superdev:slice-reviewer`.

**A denied `final-reviewer` dispatch.** Applies when the permission classifier denies the dispatch. The denial is a degraded pass. Follow `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Degraded passes` section.

- **An ad-hoc run** → attended, unattended, or conducted, review inline yourself and say so in §3's report. An ad-hoc run has no run root, records no denial, and asks no verdict.
- **A live scope run** → take the writes of `${CLAUDE_PLUGIN_ROOT}/references/review-scope-denials.md`'s `## A denied final-reviewer or test-reviewer dispatch`, then ask `scope.js denial final-reviewer [--unattended | --conducted] --root <run-root>` for the verdict, passing `--unattended` on an unattended run and `--conducted` on a conducted run: `dispatch-again` → dispatch a fresh one, `inline` → review inline yourself and say so in §3's report, a `block …` verdict blocks, and `relay` makes a relayed stop.

## 3. Report

**The consolidated report.** Applies to every review. Consolidate every reviewer's verdict into **one** report. Never relay them side by side.

```
### Strengths
[merged from the reviewers, deduped]

### Issues
#### Critical (blocking)
#### Important (blocking)
#### Minor (harmless)
file:line · what's wrong · for a blocking one, its concrete case · how to fix (if not obvious)

### Over-engineering cuts
[the simplicity lens's findings, from simplicity-reviewer or a scope's one reader, each marked warranted or declined — a declined cut with the condition it fails; omit this section if neither applied the lens]
net: -<N> lines possible   (zero included; "net: +<N> lines possible" when a clearer shrink: makes the cuts add more lines than they remove; "Lean already" if nothing to cut)

### Assessment
Test run: [pass | fail | not run | denied — degraded pass]
Correctness: [ready | not ready]. Simplicity: [N cuts warranted, M declined | Lean already | not dispatched — <reason>].
Ready to merge? [Yes | No | With fixes]
Reasoning: [1–2 sentences]
[each size note of `dispatch-sizing.md`'s `## The note`, one per line; omit when there is none]
Unread: [none | <path>, … | not reported | not run — <reason>]
```

**The grades.** Applies to every finding of the report, a review you make inline included. `${CLAUDE_PLUGIN_ROOT}/references/review-checklist.md`'s `## The effect rule` alone grades it. Relay a reviewer's grade as it gave it.

**The Unread line.** Applies to §3's consolidated report, ad-hoc, `--chained`, and scope mode alike. The inline fix's report relays no Unread line (`review-inline-fix.md`). End it with one merged `Unread:` line, whatever the finding list holds.

- **The merge.** The line names the unread paths of `final-reviewer`, and of `test-reviewer` where one ran, then the paths you left unread yourself: the untracked files a `--chained` run keeps outside its range. It reads `none` only when every part is empty.
- **An inline review** after a denied dispatch states its own line over the subject's changed files, the same way.
- **A reviewer report with no `Unread:` line** → `Unread: not reported`, never `none`.
- **A route that dispatches no `final-reviewer`** → `Unread: not run — <reason>`.
- **A scope review** carries the range `review-scope-mode.md`'s `## 3. Report` names.

**The per-axis line.** Applies to the Assessment's `Correctness` and `Simplicity` entries. They add to the combined `Ready to merge?` verdict. They never replace it.

- A warranted cut is a Minor finding, and gates merge no more than any other Minor (§2's warranted-cut concept).
- **Correctness**: `final-reviewer`'s `Ready to merge?` line.
- **Simplicity**: `simplicity-reviewer`'s `net: -N lines possible`, `net: +N lines possible`, or `Lean already`. A reviewer not dispatched reads `not dispatched — <reason>`, naming the skip rule that applied (for example `not dispatched — standing code, no diff to review`).
- **A scope review's** combined verdict also follows `${CLAUDE_PLUGIN_ROOT}/references/review-scope-mode.md`'s `## 3. Report`.

**The inline-fix gate**. Applies to an ad-hoc review once its report is out. Offer the inline fix only when every condition below holds.

- The run is attended, with none of `--chained`, `--unattended`, and `--conducted`.
- At least one finding of any severity or one warranted cut stands (§2's warranted-cut concept).
- The fix of each Critical and each Important finding is **Small work** by `${CLAUDE_PLUGIN_ROOT}/references/inline-offramp.md`'s `## 1. The criterion`, read where such a finding stands.
- The file run did not come back `fail`. A `not run` passes.
- The subject has a reviewed tip (§1's reviewed-tip concept).
- No branch `review-fix/<git rev-parse --short=12 <tip>>` exists yet. An existing one is named in the report, and no second fix is offered. Where it still points at the tip, the report names the `git branch -D review-fix/<short>` that brings the offer back. Where `git worktree list` shows that branch checked out, the report first names `git worktree remove --force <path>`, with the worktree's path as that list shows it, because git deletes no branch a worktree has checked out. Where it carries commits beyond the tip, the report names those commits and leaves the choice of keeping or deleting them to the operator.
- The write probe passes (`${CLAUDE_PLUGIN_ROOT}/references/write-probe.md`, command `review`), taken last, once every condition above holds. A refused probe drops the question as that file's **A dropped branch** states: the report stands as delivered, and one line names the refusal and that an inline fix runs from a session on `<main>`.

**The inline-fix question.** Applies when the gate holds. Ask one question per `${CLAUDE_PLUGIN_ROOT}/references/question-form.md`: fix every finding inline, or leave them. Its text names the concrete reason the fix is small. On yes, read `${CLAUDE_PLUGIN_ROOT}/references/review-inline-fix.md` and follow it to its report.

**Apply nothing otherwise.** Applies to an ad-hoc review outside the inline fix. Apply no change to the reviewed tree. Never edit, commit, or merge yourself, however small the fix looks.

- A Critical or Important finding goes to `/superdev:plan`, the command this run's Next block names, and then `/superdev:implement`.
