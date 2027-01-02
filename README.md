# superdev

An agent left alone will ship with confidence — whether or not anyone agreed what "done" means, whether
or not its own tests prove anything, whether or not the diff ever got a second look.

superdev makes it stop and check first.

superdev is a Claude Code plugin that takes a feature from a rough idea to a verified deploy: brainstorm,
plan, implement, review, document, pull request, ship, verify, and wrap-up. Alongside that chain it
audits your tests, sweeps a whole repository for problems, reports the state of every run, and publishes
docs to a knowledge base. It needs no other plugin.

- `/superdev:plan` interviews you until the **Definition of Done** is checkable. Then it cuts the work into
  small **vertical slices**, each one green on its own. Every plan states whether the feature is structural:
  whether it adds or removes a module, moves a seam, or changes a dependency direction. A structural feature
  gets the repository's **target architecture** amended in `docs/architecture.md`. A repository has no marked target
  when `docs/architecture.md` is absent or lacks the `document: target-architecture` frontmatter. A new plan there writes the
  target for a structural feature, and offers to write it for any other. Implement builds
  toward that file, and review judges the code against it.
- A new plan too large for one pull request review can be cut into a **chain** at its breakdown. Plan files the
  first link as an ordinary feature and hands each later link on as an intent record whose `**Predecessor:**` line
  names the link before it. A plan seeded from such a record says whether its predecessor is still open, and
  recommends waiting until it is.
- You can change the plan of a feature until you submit it, also while it is being built. Run `/superdev:plan` and pick
  **Revise**. You can edit slices that are not merged, add slices, drop slices that never started, and change the
  Definition of Done. Plan shows every difference before it writes. Merged slices and the branch stay as they are, and each
  earlier merge approval ends.
- Every chain command after plan names a feature by its **scope anchor**'s store reference, such as `#12` on
  GitHub or `PROJ-12` on Jira, and plan's last line prints it: `/superdev:implement #12`. The anchor carries the
  feature's **Scope name**, such as `fix/lite-perf`, on a `**Scope:**` line. The Scope name names the scope branch
  and the local run, and a command also accepts its slug, `lite-perf`, where a local run holds it. On GitHub and Jira
  the slices are the anchor's children, and the anchor carries one type label, such as `type:fix`, in place of a
  label per feature.
- `/superdev:implement` builds the slices. It first judges how to build them, from their size and risk, and tells you
  its choice with the reason. The number of slices decides nothing. Where every slice is small and carries little risk,
  it builds them itself, test-first and one after another (the `lite` tier). Where a slice is large or risky, the run
  builds in parallel, one isolated git worktree per slice (the `full` tier). A separate reviewer subagent then checks
  each `behavior` slice before it merges. A `lite` run can move to `full` after a finished slice. The plan recommends a tier,
  and implement can depart from it.
- `/superdev:review` reviews the whole scope against the Definition of Done. It starts from a red suite record
  or a failed CI check as a finding. It asks you first whether to set a red suite record aside. Its fix cycles run
  the test cases a fix affects. For a failed CI check, the fixer reads the check's own output to find the failing test. Where it
  finds none, the review asks you. A repository without a named CI check runs the full suite once in a cycle when a
  red record names no failed test file. The cycles carry only findings that change the merge decision. One
  closing batch then fixes the harmless ones, and one reviewer reads it once. A change that is small work, by the four
  conditions [Commands](#commands) states, gets one reviewer. The harmless findings that reviewer raises stay in the
  report. Further reviewers join when it answers that the change is not small, or leaves files unread.
- The chain continues through docs, pull request, merge, deploy, and verification. Each chain command starts
  the next one in the same turn at its clean exit. Implement runs on through review and document to
  submit-pr. On an attended run, submit-pr asks once whether to ship, unless you approved the merge ahead of
  time. A yes runs on through ship,
  verify-ship, and wrap-up. Where CI checks are named, a yes merges once every named check is green. Where
  `docs/agents/code-management.md` carries the check-status read script, ship waits up to 60 minutes for them.
  Without that script, ship refuses while a check is pending, and you run `/superdev:ship <slug>` again once
  the checks are green.
  `/superdev:ship` takes the full-suite evidence for the head it merges.
  The evidence is every named CI check green. Where no checks are named, it is a local run of the full suite.
  A scope that changed only Markdown needs no local run, unless a failed result stands against it.
  When that local run ends red, denied, or unfinished, ship asks whether to merge exactly that commit anyway.
  On such a result, an unattended ship asks nothing and merges nothing.
  Where no checks are named and no test command is configured, no suite runs before the merge. The pull request
  then names each changed test file.
  A second wait covers a merge the host refuses while a reported check is still pending. With the same read
  script, ship then waits up to 60 minutes for the reported checks, separate from the named-check wait above,
  and retries the same merge once.
  `/superdev:verify-ship` waits the same way where a criterion's evidence is a check that is still pending. It also
  waits where that check is not reported yet, or where the criterion rests on every check of the commit. That wait
  gives a late check five minutes to register, inside the same 60 minutes. Verify-ship then
  observes the criterion again, because the wait itself settles nothing. A check still missing never counts as passed.
  Document also starts the review again, once, when its pass breaks a criterion the review had met.
  Every other exit prints the next command for you to type.
- Few rules sit in code, because a prompt alone cannot hold them. A scope's pull request reaches the base
  branch only through `scope.js merge`, which refuses without a recorded consent: your typed `/superdev:ship`,
  your yes to the ship question, your approval in your own words, carried consent, or afk consent. A hook on your
  answers and typed commands hands them to `scope.js consent record`. The main loop hands an approval in your own
  words to `scope.js consent quote`. That verb records it only where the session transcript shows that you typed it.
  The main loop compares your main checkout's HEAD, status, git
  configuration, refs, and worktree list before and after each step agent, and the pull request lists every
  difference as degraded. `scope.js` warns when a run's ledger, trace, or Definition-of-Done checklist was edited outside it. An agent that
  calls the code host's merge directly is not stopped, so branch protection on the host is the backstop.
- Backends are pluggable. Slices live in GitHub Issues, Jira, Forgejo or Codeberg Issues, or a tracker you
  describe. Docs can go to a knowledge base such as a GitHub Wiki or Confluence.

Full documentation: the [superdev wiki](https://github.com/Bomret/superdev/wiki).

## Commands

```
/superdev:setup        → configure backends in docs/agents/*.md (once per repo)
/superdev:brainstorm   → (optional) turn a vague idea into a plan-ready intent
/superdev:plan         → interview + slice a feature into the slice store, or revise its plan until it is submitted
/superdev:implement    → drive the slices to merge onto the scope branch
/superdev:review       → whole-scope review against the Definition of Done, with a fix loop
/superdev:document     → reconcile in-repo docs + knowledge base with the code
/superdev:submit-pr    → push the scope branch and open the PR, or finish the draft the run opened for a named CI check
/superdev:ship         → merge the reviewed PR and deploy per the repo's posture
/superdev:verify-ship  → check the Definition of Done on the deployed system
/superdev:wrap-up      → close the scope and take the run down
/superdev:conduct      → drive a feature shared by several repositories, one headless chain per repository
/superdev:afk          → while you are away, take each eligible scope anchor through merge and close, one headless session each
/superdev:abandon      → drop an issue, an intent, or a run before it ships
/superdev:status       → read-only: every run's progress and what to do next
/superdev:publish-kb   → send staged knowledge-base pages to the configured backend
/superdev:review-tests → read-only audit of test cost and test gaps
/superdev:sweep        → read-only review of code, docs, tests, and config in one report
/superdev:upgrade      → install the latest release
```

```mermaid
flowchart LR
  brainstorm["brainstorm (optional)"] --> plan --> implement --> review --> document --> submit["submit-pr"]
  submit --> ship
  ship --> verify["verify-ship"] --> wrapup["wrap-up"]
  ship --> wrapup
```

`/superdev:ship`, `/superdev:verify-ship`, and `/superdev:wrap-up` start only when you type the command,
ask for it, or the command before them starts them. Ship also starts on your yes to a ship question. Submit-pr asks one once on an attended run, and a document pass on a submitted scope with no consent recorded asks one too. Neither asks when you approved the merge ahead of time ([Approving a merge](#approving-a-merge)). Ship also starts on carried consent: after a ship refusal you typed, a clean review or document pass on the submitted scope starts ship again. On an attended run, where ship finds commits no review covered, it starts that review itself, once for each consent you gave.
Ship also starts when you type `/superdev:afk`. Submit-pr starts it for each anchor in the set the afk run printed,
under the consent you gave for that set.
When verify-ship settles every Definition-of-Done line, it starts `/superdev:wrap-up` itself in the same
turn. A fully verified scope then closes without another prompt.
Wrap-up still runs every check and asks every question it asks when you type it.

`/superdev:conduct <anchor reference>` starts only when you type it. It serves a feature whose scope anchor several
repositories share, named by that anchor's key. The conductor starts each repository's chain as a headless `claude -p` session in that
repository's checkout, passing `--conducted`. A conducted session runs as an unattended one does. Where it would
block, it ends on one line naming its question. The conductor shows you that question and resumes the same session
with your answer. A conducted submit-pr relays its ship question the same way, and only your yes starts that
repository's ship. Ask the conductor how the participants stand, and it shows each repository's stage and a Now line:
the tool call its session or one of its agents runs now, read from the session's transcript.

When it creates its record, the conductor asks for the permission mode and the child deadline, with 4 hours offered
first. Each session start and each resume gets the whole deadline. A session that is still running at its deadline is
stopped, together with every process it started. The conductor reports it as failed, and a rerun offers to resume it
or to start it fresh. The deadline is the only way the conductor ends a session's process: a stop you ask for still
reaches the session through its steering file.

While any session runs, the conductor asks its questions in prose, so it keeps handling the other sessions' ends while
your answer is open. With several questions open, each names its repository. A participant waiting on another
repository's slice is weighed again every 10 minutes while another session runs, and after every session end. Ask the
conductor to change the permission mode mid-run, and the next start or resume takes it. Ask it for other work, and it
does that work outside every participant's run files, holding a git change in a checkout until that participant's
session has ended.

A session that Claude Code stops at a usage, session, weekly, or spend limit ends as a limited end, no failure. The
conductor starts nothing further, because every participant shares one quota, and it closes the run naming the reset
time the limit message states. A rerun after the reset offers to resume the session. The conductor starts each
repository's command by the run's stage: `/superdev:implement` short of `submitted`, `/superdev:ship` at `submitted` or
`shipped`. A conducted wrap-up closes the run unaided and stops at `/superdev:verify-ship` while a Definition-of-Done
line is open.

A **gate** is a cross-repository blocker that `/superdev:plan` marks as `base` or `release`. A `base` gate clears when
the producer's pull request merges into its base. A `release` gate clears when the producer's deploy target prints a
new version from its optional `Version` command. The conductor then writes a `Gate cleared:` line on the gated slice,
and only that line satisfies the gate. Only a Jira store is supported. The conductor keeps its state in a git-ignored
conduct record and writes no repository's run root.

`/superdev:abandon` starts only when you type it. It lists everything a target owns, including what would lose work, asks one question,
then closes the pull request and records as abandoned and deletes the branches, worktrees, and run root. It covers a run from `planned`
through `submitted`, and a merged pull request goes to `/superdev:wrap-up` instead. An issue outside any planned feature is closed as abandoned, and nothing else changes.

A command that takes an issue accepts `#12`, `12`, `owner/repo#12`, an issue URL, or a Jira key in any case. Give
`/superdev:plan` or `/superdev:brainstorm` an ordinary issue to start from its text. `/superdev:wrap-up` closes that issue once the feature has shipped.

Small work of any kind, a bug fix included, can leave the chain. Work is small when nothing about it is undecided and one
review covers it. It also needs no new ADR, invariant, or target-architecture change, and one revert undoes it. Brainstorm
and a new plan offer to do such work inline before the interview starts, or later when only the interview shows it. The
work runs in its own worktree on an `inline/<slug>` branch. superdev asks how to
close the work once it is done, its checks pass, and the chain can take it. The question shows the criteria the work will
be judged by. You can keep the branch and commit and merge
it yourself. Or you can close the work through the chain. superdev files a ticket, commits the work, and starts
`/superdev:implement`. That command goes on to the review and a pull request. A repository with the `push-only` posture
gets its branch pushed and no pull request. A repository with no remote gets neither. Before that yes, the work has no
ticket, scope branch, or pull request.
Work that starts from an existing issue assigns that issue to you, and asks first when somebody else holds it.
An ad-hoc review offers to fix its findings inline, on a `review-fix/` branch, when the fix of each Critical and
Important one is small work.

Over a commit range, `/superdev:document` corrects stale docs and code comments anywhere in the repository. It lists the
corrections your scope did not cause apart. It gives them their own commit, unless their file also holds a correction the
scope caused.

In the sections it corrects, adds to, or deletes from, a document run also rewords accurate text that has a defect it
can name: a fact stated twice, words that carry no information, a sentence with two readings, or structure that hides
the point. Length alone is never a reason. These clarity edits get a commit of their own, and a second agent checks
that no fact was lost. They happen with any writing standard and with none.

`/superdev:document audit` looks for the same defects in whole docs, and in the live pages your knowledge-base outline
names. Of those live pages it leaves out a placeholder entry, a page marked `(aggregate)`, and a page that another
scope has staged. It corrects wrong claims first, then the clarity defects. Changed wiki or Confluence pages are staged
for `/superdev:publish-kb`, never published. A sweep asks you about each
clarity defect. It treats a sentence with two readings as a fact and does not ask about it.

### Questions in prose

superdev asks its interview questions in prose. Each one states the recommended answer and its reason, and you
answer in your own words. superdev keeps the click card for short questions with fixed options, such as the release
question or the permission mode. A question whose options name findings, drafts, or records rarely fits a card, so it usually goes in prose.

To have superdev ask every question in prose, add a deny rule that names `AskUserQuestion` alone:

```json
{
  "permissions": {
    "deny": ["AskUserQuestion"]
  }
}
```

Put the rule in `~/.claude/settings.json` for every project, or in a project's `.claude/settings.local.json` for that
project alone. The rule removes the card from all of Claude Code: from superdev, from every other plugin, and from
Claude Code's own questions.

In prose, the ship question names `Yes, ship it` as the reply to type. A typed `/superdev:ship <slug>` also
merges. The typed yes option counts in the session that asked the question. A sentence of your own that approves the merge
counts too ([Approving a merge](#approving-a-merge)). In a conductor session, type the participant's yes
option exactly as the question shows it.

### Approving a merge

A scope's pull request merges only after you approve it. On an attended run you can approve in each of these ways:

- Answer the ship question with `Yes, ship it`, on its card or typed.
- Type `/superdev:ship <slug>` once the pull request is open.
- Say it in your own words, from `/superdev:implement` on. For example, type `/superdev:implement #12 and ship it once CI is
  green`, or `yes, ship it when the review is clean` while a step runs.

superdev records an approval in your own words at once. An approval in the message that starts
`/superdev:implement` is recorded once the run exists. superdev shows you the message it recorded, the run, the
deploy posture, the deploy targets, the anchor's deploy line, and the named CI checks. The run then asks no ship
question. An approval given before the pull request opens lets `/superdev:submit-pr` start ship. An approval that
answers a ship question, or asks for ship in plain words, starts it then. The pull request merges after its gates.
Ship asks once more when one of those terms has changed, and when an unresolved defect stands.

An approval counts only when it is clear. A question, a plan for later, pasted text, or a condition that superdev does not
check records nothing. superdev says so when it is in doubt, and the ship question then comes. The conditions superdev checks
are a green review, a named CI check, and the full test suite where ship takes it. One message approves one run
once.

A plan revision ends every approval of that run, the one `/superdev:afk` gives included.

To withdraw an approval, say so in your own words, for example `wait, do not merge yet`. The withdrawal ends every
approval of that run, and a new approval counts again. The consent `/superdev:afk` gives stays, and superdev tells
you so. A run under a conductor is stopped in the conductor. While a step runs in the foreground, your message can
reach superdev only after the step returns. Interrupt the run to stop a merge at that moment. superdev tells you
when the merge may already have landed.

An unattended run and a conducted run do not read an approval in your own words. A superdev release without this feature
ignores a withdrawal, so do not continue a run on such a release after you withdrew an approval.

### What a run pushes

A run pushes its unfinished work to the remote that `docs/agents/code-management.md` names. The push covers the scope
branch, each slice branch in progress, and the integration branch where the run has one. superdev pushes at these points:

- An implementer returns.
- A slice lands.
- Implement, a scope review, or a documentation pass ends or stops.
- A scope review or a documentation pass asks you a question.

A stop that you order in a conductor session pushes nothing. Plan, submit-pr, and ship also push the scope branch.

Know these effects before you start a run:

- **Readers.** Everyone who can read the remote can read the unfinished work. On a public repository, that is everyone.
- **Continuous integration.** Each push can start the jobs that the host runs on a branch or a pull request.
- **Approvals.** superdev also pushes the scope branch while its pull request is open. A host that is set to dismiss
  approvals on a new commit then drops the approvals the pull request has.
- **A merge on the host.** The scope branch can hold commits that no review has covered. `scope.js merge` refuses such a
  commit, but superdev does not guard a merge that a person or an auto-merge makes on the host. Only the host's
  branch protection can prevent that merge.

A host can keep the branch of an earlier feature after a squash merge. superdev keeps a record of the branch commits
that it pushed or fetched on this machine. The record goes when a finished run's local files are removed.

When you reuse the feature's name, superdev looks for the last commit of that branch on the record. If the commit is not
there, superdev refuses the push and lists the branch's commits. If you need none of them, delete or rename the branch on
the host. Then run the printed `git push` command.

A push that fails stops nothing. The step's report names the branch, the reason, and the `git push` command to run by
hand. After a timeout or an unreachable remote, superdev waits until the step ends, and then tries once more. The key
`code-host.pushTimeoutMs` in `.superdev/info.json` sets the time that all pushes at one point share, 60 seconds by
default.

superdev does not put back a branch that was deleted on the remote by another machine or by hand. The report names it
as `remote-gone`. To restore it, run the `git push` command of the report.

**To continue a run on another machine:**

1. Stop the run on the first machine. Let the step end. The stop commits the unfinished changes, pushes the branches,
   and publishes the run state on the scope anchor.
2. On the other machine, open a clone of the repository.
3. Run `/superdev:implement <anchor reference>`.

superdev then reads the run state from the anchor and fetches the scope branch, the integration branch, and each slice
branch of the run. A slice whose merge the branch holds counts as merged, also when the published state is older. An
unfinished slice continues on its branch.

The other machine can already have this run in an older state, for example when you go back to the first machine. Each
step of the run then checks the remote at its start. If the machine has no work of its own, superdev moves its branches
and worktrees to the newer state. It keeps the old record in the run root as `ledger-<stage>-<time>.md`. A merge
approval, a review result for the merge, and a passed test from before the move do not count after it.

superdev stops before it changes or starts a slice in these cases:

- The remote does not answer, or a fetch fails. This case applies to a machine that is new to the run, or whose move to
  the newer state was interrupted. Run the command again when the remote is available. In all other cases, a machine that
  already has the run reports the failure and continues with its own state.
- The remote has newer work, and this machine has commits that the remote does not have, or uncommitted changes. superdev
  names both sides. Decide which work to keep. Then run the command again.
- Another machine closed the run.

A crash loses the work since the last push: the changes that were not committed, and the commits that were not pushed.

GitHub, Forgejo, Codeberg, and Jira issues carry the run state. In a Jira project that several repositories share, each
repository keeps its own section in the description of the anchor. With a tracker that cannot carry it, superdev still
pushes the branches, but you cannot resume the run on another machine. A `docs/agents/issue-tracker.md` that an earlier
version wrote can still say that Jira carries no run state. Run `/superdev:setup` again, and take the section it offers.

The remote can already have a slice branch or an integration branch with the name of a new run's scope. The run then
stops before its first slice. superdev names each branch and the command that deletes it. Such a branch is left from an earlier run, or
it belongs to a run on another machine. Delete it only if nobody needs its commits.

### Running afk

`/superdev:afk` starts only when you type it. It takes each eligible scope anchor through merge and close while
you are away. It accepts at most one filter: a change type such as `fix`, or an anchor reference such as `#12`. Each anchor
runs its chain in its own headless `claude -p` session, and only one session runs at a time. The session starts
`/superdev:implement <anchor reference> --unattended` and runs on through merge and close. The run ends with a
report: a table of every anchor in the set, with its key, Scope name, state, and detail.

The afk run refuses to start without a configured slice store, and names `/superdev:setup`. It picks an anchor only
when all of these conditions hold:

- The anchor is open and released.
- The anchor carries no blocked status.
- The anchor is not shared with another repository.
- No run of the anchor has gone past the `planned` stage.
- The anchor matches the filter, where you give one: its Scope name leads with that change type, or it is the anchor the
  reference names.
- The anchor's dependency is closed, or is another anchor that stays in the set.
- Each outside blocker on the anchor is satisfied, or is another anchor that stays in the set. An outside blocker
  is a native blocker relation that names an issue outside the feature, such as a bug to fix first.

The afk run leaves out every anchor in a dependency cycle. Two anchors that block each other natively form a cycle too. It names each anchor it leaves out, with the reason.

Before the first session starts, `/superdev:afk` prints the set in run order: by dependency, then oldest first.
Typing the command is your merge consent for exactly that set. An anchor outside the printed set never joins the run.
A set member whose dependency closes during the run starts later in the same run. At the start, `/superdev:afk` asks
for two settings: the permission mode, `auto`, `acceptEdits`, or `default`, and the child deadline, with 4 hours
offered first. Every session it starts runs under that mode. A session that is still running at its deadline is
stopped, together with every process it started, and its anchor ends as failed.

Each anchor the run starts ends as closed, blocked, failed, or waiting:

- **Closed.** The chain merged the pull request and closed the anchor.
- **Blocked.** The chain stopped and blocked the anchor. It tries to add a comment that names the reason.
- **Failed.** The session ended before the anchor reached one of the other states. The afk run tries to block the anchor
  in the slice store, with a comment that names the failure and the session. A session that the deadline stopped is
  failed, and its reason names the timeout and the deadline.
- **Waiting.** The anchor merged but stays open for you. An example is an `auto` deploy posture without the
  unattended-deploy opt-in in `docs/agents/deployment.md`: ship merges, runs no deploy target, and leaves the anchor
  open.

An anchor's documentation pass can break a Definition-of-Done criterion that the anchor's scope review had already
met. `/superdev:document` then starts that scope review again itself, in the same session. It does so at most once for
that anchor's scope run. The chain continues from that review, whose fix loop repairs the criterion. A second such
break for that anchor starts no review. Before the pull request merges, that break blocks the anchor, and so does every
other unattended documentation stop that starts no next command. The anchor's block comment names the stop and its
reason, where that comment's write succeeds. The afk report then lists the anchor as blocked with that reason. A
documentation stop after the pull request merged leaves the anchor as it is.

A blocked, failed, or waiting anchor holds back every anchor that depends on it, directly or through another anchor.
Anchors that do not depend on it still run.

An anchor the run never starts stays pending. A blocked, failed, or waiting dependency, a failed re-read of its
status, or a version stop leaves it there. The report names the anchor it waits on, the read that failed, or where
the version stop came.

Before each session starts, the afk run reads the installed superdev version. When that version changed since the run
started, the run stops and names the anchor it would have started next. A resume under the new version stops again,
so only a discard lets a fresh run start under the new version.

When you type `/superdev:afk` while an earlier run is still recorded as running, it offers to resume or discard that
run. The question asks you to stop first any afk run still live in another session. Either answer makes that run's
next write refuse. A resume also settles that run's running anchor by the stage it reached, and that anchor's session may
still work until its deadline. A run recorded by a superdev release without the child deadline resumes and settles its
interrupted anchors, and starts no child: discard it and start a fresh run.

A resume keeps the set, the permission mode, and the deadline, and restarts no anchor. It settles each anchor that was running by the
stage it reached. A closed anchor stays closed, and an anchor blocked in the store becomes blocked. An anchor that
shipped but stays open becomes waiting. An anchor at any earlier stage was mid-chain, so the resume marks it failed
and blocks it.

#### When an anchor blocks

This subsection applies to an anchor the report lists as blocked, and to one it lists as failed. A blocked anchor
carries the blocked status in the slice store. A failed anchor carries it only where the afk run's status write
succeeded.

The reason sits on the anchor in the slice store. It is the comment that the Blocked and Failed outcomes above
describe. Where the store has no comments, the command that blocks the anchor records the reason in the anchor's body
instead. Both store writes are best effort, so the status or the comment can be missing. A blocked anchor's report
detail comes from its latest block comment, so it then shows an older reason or none. A failed anchor's detail comes
from the run itself.

The afk run can also find an anchor blocked before its session starts. That anchor never had a session, and its run
may still be `planned`. The next two paragraphs apply to an anchor whose session ran.

The session of a blocked anchor can leave a run lock that names no session. `/superdev:status` then still shows the
run as running for up to an hour after the session ends. With any other lock, and after that hour, it
lists an anchor that carries the blocked status in the blocked row. That row's act is for a human and names no
command. Above that table, status also reports each run with the stage it reached and, where one stands, its step.

You continue the anchor by typing the chain command for that step, or the chain command the stage has not reached yet.
For the `submit` step, that command is `/superdev:submit-pr`. That command runs attended from there and asks its
questions as usual. The afk run removes the headless session's output, so no next command that session printed
waits for you.

The blocked status does not stop that command, so you can continue before you clear the status. At its start,
`/superdev:implement` tries to move the anchor from blocked to in progress. The later chain commands do not clear
the status. When you continue with one of them, the anchor stays in the blocked row until you clear the status or
`/superdev:wrap-up` closes the anchor.

A later `/superdev:afk` leaves the anchor out while it carries the blocked status. Once its run has gone past the
`planned` stage, afk leaves it out even after you clear the status. An anchor blocked while its run was still
`planned` becomes eligible again once you clear the status.

#### Example

The example below is illustrative. Its keys and titles are invented, and the exact wording and layout may differ.
You type the command with the change type `docs`. Typing the command is your merge consent for the set the command
prints. You answer the permission question with `auto`. Anchor `#9002` depends on `#9001`, so the set lists `#9002`
second, and the session for `#9002` starts only after `#9001` closes.

```text
> /superdev:afk docs

#9001  docs/install-guide  "Write the install guide"
#9002  docs/upgrade-guide  "Write the upgrade guide"

Permission mode? auto

| key   | scope name         | state  | detail |
|-------|--------------------|--------|--------|
| #9001 | docs/install-guide | closed |        |
| #9002 | docs/upgrade-guide | closed |        |

Next: /superdev:afk
```

## Install

superdev runs on macOS, Linux, WSL, and native Windows with Git Bash. Install these prerequisites first:

- [Claude Code](https://code.claude.com/docs/en/setup). From version 2.1.292 on, superdev can also set the effort level of
  each agent it starts, to fit the work. On an older version superdev works without that.
- [Node.js](https://nodejs.org/en/download), with `node` on PATH. Claude Code does not install it, and superdev's
  hooks and scripts run on it. Use a current LTS release.
- [Git](https://git-scm.com/install/), with `git` on PATH. On native Windows, install
  [Git for Windows](https://git-scm.com/downloads/win), which also provides Git Bash.

Some backends also need `jq`, `gh`, `tea`, or an API token.

```
/plugin marketplace add https://github.com/Bomret/superdev.git
/plugin install superdev@superdev
```

The install pins the latest release tag. Both commands write to your **user** settings, so run them once
per machine. A repository cannot enable the plugin for you: Claude Code declines a network marketplace
declared at project scope, so a clone never enables a plugin nobody asked for.

Then, in each repo, run `/superdev:setup` once, then `/superdev:plan` and `/superdev:implement`.

Optionally, install the superdev-view pane, a live view of the repository's `.superdev/` folder: its scopes and
each scope run's event log. It needs Claude Code 2.1.287 or later, and installing it installs superdev too.

```
/plugin install superdev-view@superdev
```

To update, run `/superdev:upgrade`, then `/reload-plugins`. Finish or abandon an in-flight scope before an upgrade
whose release notes list a breaking change: a release that removes a verb or a configuration section carries no shim
for it.

To hack on superdev itself, load a clone's working tree:

```
git clone https://github.com/Bomret/superdev.git
cd superdev
claude --plugin-dir ./plugin
```

A checkout loaded this way runs its working tree, not the release, so a half-edited guardrail hook fires on
the very run that edits it.

A session started in a superdev checkout without `--plugin-dir ./plugin` runs the installed release. When
that release's version differs from the checkout's, the session opens with a notice naming both versions.
The notice offers three remedies: load the working tree, bring the install up to date, or update the checkout. An installed
release older than the first release carrying this check gives no notice.

## Learn more

- [Install and configure](https://github.com/Bomret/superdev/wiki/Guide:-Install-and-configure)
- [Plan a feature](https://github.com/Bomret/superdev/wiki/Guide:-Plan-a-feature)
- [Ship and wrap up](https://github.com/Bomret/superdev/wiki/Guide:-Ship-and-wrap-up)
- [The command chain](https://github.com/Bomret/superdev/wiki/The-command-chain)
- [Concepts](https://github.com/Bomret/superdev/wiki/Concepts)
- Every guide and topic page: the [wiki home](https://github.com/Bomret/superdev/wiki)
- Why it is built this way: [`docs/adr/`](docs/adr/)
- Contributing: [`CONTRIBUTING.md`](CONTRIBUTING.md). Releases: [`RELEASING.md`](RELEASING.md)

## Attribution

Distills MIT-licensed material from [superpowers](https://github.com/obra/superpowers) (© Jesse
Vincent) and ponytail (© Dietrich Gebert), plus engineering-skill patterns. The writing standard draws on
ASD-STE100 (© ASD) and cites the tekom Praxisleitfaden as prior art. See `NOTICE`.

## License

MIT. See `LICENSE`.
