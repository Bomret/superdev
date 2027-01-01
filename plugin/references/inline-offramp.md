# Inline off-ramp

**The off-ramp.** Applies to `/superdev:brainstorm` and `/superdev:plan`, at each point the skill names for an offer. Follow the sections in order, from the criterion to one of the two exits. A yes at the successful exit turns the work into an **Inline run**, a single-slice run whose slice is already built. The calling skill owns when it offers the question.

**The values.** Applies to every section.

- `<slug>`: a short kebab-case name for the work, in the form `scope-mode.md`'s scope-slug rule admits.
- `<main>`: the main working tree, resolved as `review-inline-fix.md`'s **The values** resolves it.
- `<tree>`: `<main>/.superdev/inline/<slug>`.
- `<branch>`: `inline/<slug>`.
- `<cut>`: the commit `<branch>` was cut from, `git -C <tree> rev-parse HEAD` right after the cut.
- `<sources>`: the **Triage record**s and **Plain issue**s the work started from. They are the record the argument or a picked intent's source line names, each record of `## 2. The question`'s **A record named in passing**, and every record the operator picked to absorb before the offer.
- `<claimed>`: each of `<sources>`, and each open **Intent record** the work started from. Such an intent record is one the plan was seeded from, one the whole argument names, or one **A record named in passing** adds.

**The writes outside the worktree.** Applies to every section. Without a yes to `## 7. The successful exit`'s **The handover question**, the off-ramp writes to the slice store only the claim of `## 3. The worktree` and what **The disposal** lists, and it writes nothing to the code host. That yes opens the writes `${CLAUDE_PLUGIN_ROOT}/references/inline-run.md` states.

## 1. The criterion

**The four conditions.** Applies to every judgment of whether work is **Small work**. Work is small only when all four hold. Its kind never decides.

- **Clear.** What to do is clear, with no design decision open.
- **One review.** It fits one session and one diff the operator can review in one go.
- **No new rule.** It needs no new ADR, no new invariant, and no target-architecture change.
- **One revert.** One revert undoes everything it did. A data migration, a deploy, and any other write outside the repository each fail this condition.

**A condition in doubt.** Applies to a condition you cannot settle. Count it as failed.

**The look.** Applies before an offer. Judge the conditions from the request, the conversation so far, and a short read-only look at the code the work touches. An unclear look counts as a failed condition.

## 2. The question

**A record named in passing.** Applies before each offer, to each store reference inside a longer argument whose record the request asks to work on. A record mentioned only for comparison or context is none, and a bare number is no reference. Tell each record's kind per `scope-mode.md`'s `## What a reference names`. An open triage record or plain issue joins `<sources>`, and an open intent record joins `<claimed>`. Make each read once per run.

- **An open anchor absorbs it**, read as `${CLAUDE_PLUGIN_ROOT}/skills/plan/SKILL.md` §1's **Absorbed records** reads it → ask nothing about the off-ramp, and name the anchor in one line.
- **A read of the record or of the anchors fails** → ask nothing about the off-ramp.

**One question.** Applies once all four conditions hold, on an attended run. Ask one question per `question-form.md` with two options, "inline here" and "continue superdev". Its text names the expected change, the concrete reason the work is small, and each record of `<claimed>` that "inline here" assigns to the operator.

- **A failed condition, or no concrete reason** → ask nothing and say nothing about the off-ramp. The calling skill goes on as without it.
- **"continue superdev"** → the calling skill goes on as without the off-ramp, and offers it no second time in this run.
- **"inline here"** → go to `## 3. The worktree`.

## 3. The worktree

**Read the claim.** Applies first, to each of `<claimed>`. Resolve the operator and read the record's assignees with a fresh read, per `assignee.md`'s `## Claim`.

- **Claimed by someone else** → name the record and its assignees, and ask one question for all such records per `question-form.md`: do the work inline anyway? Its text says that a no goes on with the normal brainstorm or plan. Only an unambiguous yes takes them over (its **An acting question**). On any other answer the calling skill goes on as after "continue superdev".

**Ignore `.superdev/`.** Applies once the claim is read. Run the ignore check of `review-inline-fix.md`'s `## 1. The ignore check`, with its three outcomes.

**Read the claim again.** Applies once the ignore check passed, right before the cut, to each of `<claimed>`. Read its assignees with another fresh read.

- **Someone else, in a set the operator did not judge** → ask the question of **Read the claim** again, with the same outcomes. After a yes, read every record of `<claimed>` again, until no read shows such a set.

**Cut the worktree.** Applies once the claim is read again. Run `git -C <main> worktree add -b <branch> <tree> HEAD`, never `-B`.

- **The command fails** (the branch exists, the directory exists, a worktree registration names the path, the ref name is invalid, or `HEAD` names no commit) → the off-ramp ends here. The calling skill removes, deletes, and writes nothing more, so every intent, record, draft, and design sketch stays as it was. Its closing message ends on its Next block with a `Blocked: <what git reported>` line, and the fence holds the calling skill's own command, `/superdev:brainstorm` or `/superdev:plan`.
- **It succeeds** → tell the operator `<tree>` and `<branch>`. Say that uncommitted changes in the invoking checkout are not carried over.

**Write the claim.** Applies right after a successful cut, to each of `<claimed>`. Run **Replace an issue's assignees** with the operator, per `assignee.md`'s `## Claim`.

- **The operator among the assignees last read, or `"assignee": "none"` configured** → write nothing.

## 4. The work

**Work in the worktree.** Applies to every edit, git call, and command of the inline work. The session never switches into `<tree>`. Edit every file by its absolute path under `<tree>`, run every git call as `git -C <tree>`, and run every other command in a subshell, `(cd <tree> && <command>)`, so the session's own working directory stays where it was.

**A repository document you edit.** Applies to each document the inline work edits under `<tree>`. Word it as `${CLAUDE_PLUGIN_ROOT}/references/neutral-text.md`'s `## The rule` states.

**Prepare the worktree.** Applies before the first test run in `<tree>`. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" prepare <tree>`, as `test-selection.md`'s **The background wait** states.

- **A failed preparation** → run no test in `<tree>`. Record `not run: <the command and its reason>` as the closing run's result.

**The proof.** Applies to inline work that repairs a defect or changes behavior, and to the whole of a work that mixes such a part with another kind. Write the test first and see it fail without the change, as a file run (`test-selection.md`'s `## The two commands`). Then make the change.

- **No test can hold the behavior**, as in prompt prose or a repository with no test command → make the change, and keep the reason for the report.

**A condition that breaks while you work.** Applies the moment the work shows that one of the four conditions fails, such as a design decision that opens. Stop the work and take `## 8. The stopped exit`.

## 5. The closing checks

**The closing run.** Applies once the inline work is done, from `<tree>`'s root by `## 4. The work`'s subshell form. Make one closing run over everything changed since `<cut>`, committed, uncommitted, and untracked. The first row that fits decides it.

| Case | Closing run |
|---|---|
| `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" config commands` prints `absent` or `none` | none: record `not run: no test command` |
| The work repairs a defect or changes behavior | the complete selector, `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" test selector --since <cut>` |
| Docs-only or mechanical work | the changed test files, as `test-selection.md`'s **A run over the changed test files** states, with `<cut>` as the ref |

- **The selector refuses**, because the repository declares no usable one → run the changed test files instead, and keep the refusal's reason for the report.
- **An empty listing of changed test files** → record `not run: no test file`.
- **A refused listing** → record `not run: <its stderr>`.
- Run every test run in the background and wait for its end, as `test-selection.md`'s **The background wait** states.

**The result.** Applies to a closing run that started. It is green only when it ran to its end and every failing test it names is inherited (**An inherited failure**).

- **A failure the work caused** → repair it within the four conditions and make the closing run again.
- **A failure you cannot repair**, or a run that was killed, stopped before its end, or gave no verdict → take `## 8. The stopped exit`. Never report such a run as done.
- **A `not run: <reason>` record** → no failure. Go on to `## 6. The second look`.

**An inherited failure.** Applies to a failing test you hold to be older than the work. Run its file in a scratch checkout of `<cut>`: `git -C <main> worktree add --detach <tree>-cut <cut>`, prepared as `## 4. The work` states. Remove that checkout afterwards with `git -C <main> worktree remove --force <tree>-cut`.

- **It fails there too** → name it in the report as inherited and leave it. It does not count against the closing run.
- **It passes there, or the scratch run gives no verdict** → it counts as a failure the work caused.

## 6. The second look

**The second look.** Applies once the closing run is green or recorded as `not run`, before any exit report. Judge the four conditions of `## 1. The criterion` again, against the real diff: `git -C <tree> diff <cut>` and every untracked file `git -C <tree> -c core.quotePath=false ls-files --others --exclude-standard` lists.

- **All four hold** → `## 7. The successful exit`.
- **One fails** → `## 8. The stopped exit`.

## 7. The successful exit

**The order.** Applies once the second look passed. Take the concepts of this section in order. Everything before **The disposal** writes no record, no commit, and no branch.

**The listing.** Applies first. `<index>` is a new path in a directory `mktemp -d` made, so the worktree's own index stays as it is. Run these commands, and keep what each one prints.

```sh
GIT_INDEX_FILE=<index> git -C <tree> read-tree HEAD
GIT_INDEX_FILE=<index> git -C <tree> add -u
GIT_INDEX_FILE=<index> git -C <tree> -c core.quotePath=false ls-files --others --exclude-standard
git -C <tree> -c core.quotePath=false diff --cached --name-only --no-renames --diff-filter=A HEAD
git -C <tree> -c core.quotePath=false ls-files --others --ignored --exclude-standard --directory
```

- **The third and the fourth command** → the new files that no commit holds. Read each one. Take it when you find it to be source, a test, or documentation of the work.
- **`<left-out>`** → each new file you do not take: a file `scope-branch.md`'s **A credential or key file** lists, generated output, and a file you are unsure of.
- **`<ignored>`** → what the last command prints, without an entry that lies under another printed entry.

**The content.** Applies after the listing. Name every new file you take in the first command below, and leave that command out when you take none. `<content>` is the tree id the second command prints, and it holds every change since `<cut>` except `<left-out>` and `<ignored>`.

```sh
GIT_INDEX_FILE=<index> git -C <tree> add -f -- <file>...
GIT_INDEX_FILE=<index> git -C <tree> write-tree
```

- **A command of The listing or The content fails** → run none after it, and keep the branch. Tell the operator git's output in one line as the reason, ask none of the questions below, and go on to **The disposal**.

**What keeps the branch.** Applies once `<content>` is known. Take the rows in order. The first one that holds is the reason: tell it to the operator in one line, ask none of the questions below, and go on to **The disposal**.

| Case | Reason |
|---|---|
| `docs/agents/issue-tracker.md`, `docs/agents/issue-tracker-plan.md`, or `docs/agents/code-management.md` is missing | the repository has no configured slice store or code host: name the missing document |
| `<content>` equals `git -C <tree> rev-parse <cut>^{tree}` | the work changed nothing |
| A fresh read of `<claimed>` fails, or a fresh read of the open anchors' Absorbs lines (`${CLAUDE_PLUGIN_ROOT}/skills/plan/SKILL.md` §1's **Absorbed records**) fails | name the read that failed |
| A record of `<claimed>` names someone else, in a set the operator did not judge (`assignee.md`'s `## Claim`) | name the record and its assignees |
| An open anchor absorbs a record of `<sources>` | name the record and the anchor |

- **A record of `<claimed>` that is closed** → it is no reason. Name it on no anchor line, cite it in no criterion, and say so in the question.

**What each record gets.** Applies to each open record of `<claimed>`, and to a local intent file the plan was seeded from. Judge it against the real diff, and keep the verdict for the question.

- **A triage record, and a plain issue the work delivers whole** → absorbed, so wrap-up closes it.
- **A plain issue that asks for more** → stays open and off the Absorbs line. Name what is left.
- **An intent record, or that local intent file** → closes when the work covers it whole, which for the file means its deletion, and stays otherwise. Name what is left.
- **A dropped direction or a `Load-bearing commitment` a seeded intent carries** → resolve it out loud, with its horizon.

**The run's questions.** Applies once each record has its verdict. Ask the deploy question and the production question under the conditions and in the form of plan §1's **The deploy question** and **The release-risk criteria**.

**The draft of the ticket.** Applies once those questions are answered. Draft one slice that is its own anchor, as plan §6 writes a single slice, by the rules the list names. Then run plan §6's **The anchor check** over the draft and fix each refusal.

- **The Scope name** → by plan §1's **The Scope name** and **A Scope name in use**. No local branch and no branch on the remote has the name either.
- **The criteria** → derived from the request and the real diff, by plan §1's **Criterion wording**, **The reachability criterion**, and **The release-risk criteria**. Exactly one criterion cites each absorbed record as `(triage <reference>)`.
- **A `fix` Scope name** → the ticket leads with the command that failed in **The proof** for each defect the work repaired. A defect that had no such command follows **Finished inline work** under `${CLAUDE_PLUGIN_ROOT}/references/plan-authoring.md`'s `### A fix feature's reproduction`.
- **The slice's type** → `behavior` where the work repairs a defect or changes behavior, and otherwise `docs` or `mechanical`.
- **The `spec`** → what the work changed and why, the proof, and the closing run's result with `<content>` as the tree id it ran on, or the `not run: <reason>` record. Name each file of `<left-out>` that lay beside that tree during the run. Where `docs/agents/verification.md` names a verify skill, say that no live observation was made. On a `fix` Scope name, it also follows **The defects of a slice** under `${CLAUDE_PLUGIN_ROOT}/references/plan-authoring.md`'s `### A fix feature's reproduction`.

**What the question shows.** Applies to **The handover question**. Its text holds each item below.

- Every criterion of the draft.
- Each record wrap-up closes, each intent record or local intent file that closes now, each record or file that stays with what is left, and each record already closed.
- That a yes files a ticket, commits the work, releases it, and starts implement. Where `docs/agents/code-management.md` names a remote, implement pushes the scope branch.
- When the pull request opens, as the one case that holds in this repository. Where `docs/agents/code-management.md` names no remote or sets the posture `push-only`, the run opens none. Otherwise, where the `## CI` section of `docs/agents/verification.md` names a check, a draft opens before the review. Otherwise, where it names none, the pull request opens after the review and the documentation pass.
- That abandoning the run deletes its branch.
- Each file of `<left-out>` by name as left out, and that the inline worktree stays while it holds one.
- Each entry of `<ignored>` as ignored, and that it goes with the worktree.

**The handover question.** Applies once the draft passes the anchor check. Ask one composed question in prose per `question-form.md`, with two options: "close through the chain" and "keep the branch". It is an acting question: only an unambiguous yes to "close through the chain" acts.

- **The yes** → read `${CLAUDE_PLUGIN_ROOT}/references/inline-run.md` and follow it. It replaces **The disposal** and **The report** except where it names them.
- **Every other answer** → **The disposal**.

**The disposal.** Applies once the branch is kept. Take each item that exists, in this order.

1. **An intent `/superdev:plan` was seeded from** → that skill's **Settling the seeded intent**, as its **The inline settle** changes it.
2. **`/superdev:brainstorm`'s intent file**, one this session created or a resumed draft → delete it.
3. **`/superdev:plan`'s draft and slice draft** → delete them.
4. **A kept design sketch** → remove its `<page>` and `<src>` (`design-sketch.md`'s `## The values`).
5. **Each of `<claimed>` that item 1 did not settle** → post one comment through the store document's `## Triage record` **Comment on it** call. It says that the work was done directly on `<branch>` and is not merged yet, worded as `neutral-text.md`'s `## The rule` states. The record stays open and otherwise unchanged.

- **A comment that fails, or a store document that describes no Comment on it call** → report it once and go on.

**The report.** Applies after the disposal, and to a setup that stopped before the ticket (`inline-run.md`'s `## 4. A stop before the ticket`). Close per `response-shapes.md`'s `## The inline exit` with these items.

- `<tree>` and `<branch>`.
- `<cut>`.
- The reason the chain could not take the work, when there is one.
- The proof: the test seen failing, or the reason no test can hold the behavior. Docs-only and mechanical work has no such item.
- The closing run and its result, the reason a selector run was replaced, or the `not run: <reason>` record.
- Each inherited failure.
- What the disposal settled and deleted, and each record it commented on.
- Each record the work claimed, and each assignee the claim displaced.
- That committing, merging, `git -C <main> worktree remove <tree>`, and `git -C <main> branch -D <branch>` stay the operator's.
- The offered review: after committing, run an ad-hoc `/superdev:review <cut>..<branch>`. A working-tree review from the main checkout sees the ignored worktree as empty.

## 8. The stopped exit

**Keep everything.** Applies to every stop after the cut. `<tree>`, `<branch>`, the intent, the drafts, the design sketch, and each claim stay as they are. Post no comment to any record.

- **A stop that began at `/superdev:brainstorm` §6** → set the intent file to `status: ready`, so `/superdev:plan` offers it.

**The next command.** Applies to every stop after the cut. Name `/superdev:plan "<what the work is> (inline branch <branch> from <cut>)"`, with `<what the work is>` as one line that holds no double quote. `/superdev:plan` reads the branch, the worktree, and the commit the branch was cut from in that form.

- **The run's whole argument named a record of `<sources>`** → `<what the work is>` is that record's reference alone, which `/superdev:plan`'s **The named triage record** reads.

**The report.** Applies to every stop after the cut. Close per `response-shapes.md`'s `## The stopped inline exit` with these items.

- What stopped the work: the condition that failed and why, or the closing run and its result. State that the work is not done.
- `<tree>` and `<branch>`, both always, and whether `<tree>` holds uncommitted changes.
- `<cut>`.
- Each inherited failure.
- Each of `<claimed>`, by reference, with whether the work claimed it and each assignee the claim displaced.
- The intent, the drafts, and the design sketch that stay.
