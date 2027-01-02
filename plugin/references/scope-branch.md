# Scope branch work

Applies to every step that cites a section of this file: the content test for whether a base holds a branch's work,
cutting or reusing the branch, preparing a worktree, pushing the branch, handing the run over, committing unfinished
work at a stop, and bringing the remote base into it. Read the cited section. `scope-mode.md` names the branch and its checkout.

## Containment

**The question.** Applies to every caller that asks whether `<base>` already holds a scope branch's work. The answer
is about content: a branch has reached base when merging it into base would change nothing, that is when `git
merge-tree --write-tree <base> <branch>` yields base's own tree. `scope-mode.md`'s `## The scope branch` finds the
branch.

**`scope.js contained` carries the test.** Applies to every containment question. Run `node
"${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" contained <base> <branch>`. It runs the tree comparison, then asks whether
base's history took the branch's patch and whether a commit base gained holds the branch. A
not-contained answer against a local base refetches `<base>` from the remote and retests against the commit the
remote's branch of that name names, the second pass. `<base>` names a branch here and on the remote, or a
commit, such as an id or `HEAD`, which takes no second pass: a tag of the branch's name answers for nothing.

- `--remote <remote>` names the remote. Without it the verb reads the `Remote:` value of
  `docs/agents/code-management.md` at the repository's top level, from any directory of it.
- **No remote** → with no `--remote` and no `Remote:` value, the verb judges against the local `<base>` alone, fetches from no remote, and prints
  `remote none` and `judged local`. That verdict is authoritative: `contained` is positive local evidence, and
  `not-contained` is the local answer with no second pass to run.

**A remote's prefix.** Applies to a `<base>` that opens with a configured remote's name and a slash, in every verb and
command that names base. Its bullets override a step's ref and remote. A local branch named `<base>` answers for
nothing.

- **A `scope.js` verb handed `<base>`** → it takes the value unchanged.
- **A `git` command that reads base**, a cut and a re-point included → `refs/remotes/<base>`, in place of
  `refs/heads/<base>`, `refs/remotes/<remote>/<base>`, or the bare `<base>`. `<base-ref>` is spelled the same.
- **A fetch or a listing of base** → `git fetch <owner> refs/heads/<rest>` or `git ls-remote <owner>
  refs/heads/<rest>`. `<owner>` is the remote of the prefix, and `<rest>` is `<base>` past its slash.
- **A fast-forward of the local base branch** → none runs. The fetch moves `refs/remotes/<base>` and counts as that
  fast-forward.
- **The second pass** of `scope.js contained` and `scope.js open` → run only where `<owner>` is their `<remote>`.
- **A code-host call that names base**, such as `gh pr create --base <base>` → `<rest>` in place of `<base>`. The code host
  knows a branch by its own name alone.

**The verdict.** Applies to reading the verb's output. The first line is the verdict, and its exit status tells it
apart in a script:

- **`contained`** (exit 0) → base holds every byte of the branch's work, whether it arrived by squash-merge, merge
  commit, or fast-forward, and whether or not base has moved on since.
- **`not-contained`** (exit 3) → the branch carries content base does not hold, or no step could answer. Every path
  that cannot answer reads not contained, never contained.
- **`could-not-resolve`** (exit 4) → `<branch>` names no ref this repository can find. The caller tells a branch that
  never existed from one that has not landed.

**The trust lines.** Applies to the lines after the verdict, three always and three optional:

- **`base <full sha>`** names the commit judged against: the commit the refetch brought where it ran, `<base>`
  resolved otherwise.
- **`remote <name>`** names the remote of the second pass, a remote given as a URL reading `<remote>`, and
  **`remote none`** that no remote was named, so no refetch ran.
- **`judged local`** or **`judged refetched`**. `refetched` means the verdict came from the retest against the fetched
  base. `local` means the refetch did not run, brought no base, or had no remote to fetch from.
- **`fallback ancestor`** appears where git lacks `merge-tree --write-tree` (git 2.38 or later has it) and the verb
  judged by ancestry alone. The caller says the fallback route was taken.
- **`refetch timed-out`** or **`refetch failed`** appears beside a `not-contained` verdict whose refetch ran out of
  time or failed (the bound is `code-host.pushTimeoutMs` of `.superdev/info.json`). The verdict is the local one and
  says nothing about the branch. The caller says the second pass did not run and acts on an answer named as
  local.
- **`local <verb> no verdict`** appears beside a `not-contained` verdict where a signal ended a local git read of the
  test, its own bound's kill included. `<verb>` names that read, such as `merge-tree` or `rev-parse`. The
  test makes no git call after it, so the answer is no verdict on the branch. The caller says the
  answer is no verdict, names the read that was ended, and offers to run the step again.

**The caller keeps the judgment.** Applies to every caller of the verb. Which `<base>` to hand, what each verdict and
marker means for the step, and whether a missing branch counts as finished stay with the caller's own step. A branch
that is gone is finished with just as a contained one is, and each caller states which of the two it reads and what
it does with each.

**`<base>` is the caller's.** Applies to choosing `<base>`. `hooks/scope-prune.js` uses `HEAD`, the current branch,
which is safe only because the invoking checkout stays off the scope branch at every tier. `## Cutting the scope
branch` uses the base branch `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" config base` prints, `absent` reading as `main`. A ref that
already holds the branch's content reads contained.

**A reverted base.** Applies to a base that took the branch's work and then reverted it.

- A revert that also conflicts with base's own later edits reads contained: the work stays reachable from base's
  history. Retracting a knowledge-base page published for the reverted feature is the operator's own act.
- A revert that does not conflict is settled by the tree comparison alone. Reverting a true merge commit reads
  contained. Reverting a squash-merge reads not contained.

**The Stop hook's containment.** Applies to `hooks/scope-prune.js`. It runs the local test alone and never fetches. It
says nothing on any path, the `fallback ancestor` route included, and its own fallback is `git branch --merged`. It
mirrors the test in JavaScript and reaches it only for a scope it would otherwise act on, behind its cheaper filters. A
read a signal ended, its `--write-tree` probe or any read of a tier, leaves the scope and its branch standing.

**What the test writes.** Applies to every run of the verb. The test writes tree objects into the object database. The
verb changes no ref, index, working tree, ledger, or trace. The refetch of a base commit this repository lacks writes
`FETCH_HEAD` and fetched objects, and moves no remote-tracking ref.

## Cutting the scope branch

**The run kind.** Applies to every cut. Run init computes this run's **run kind**, `fresh` or `resumed`, and hands it
to the execution playbook. `/superdev:plan`'s `scope.js open` computes the same value for its own cut: no live ledger is
`fresh`, a `planned` ledger is `resumed`. Act on that value, never on a second reading of git state.

**One scopetree.** Applies to every run kind and tier. One call cuts or reuses the branch into the same
**scopetree**, `<run-root>/scopetree`. The invoking checkout is never switched.

**The base of a cut.** Applies to a `<base>` of this section with a remote's prefix. It takes
`## Containment`'s **A remote's prefix**.

**`fresh`.** Applies to a run with no ledger. Cut the branch from `<base>`: `git worktree add <run-root>/scopetree -b
<type>/<scope> refs/heads/<base>`, the full ref, so a tag of that name is never taken for the branch. Where the name already exists, `-b` fails, and the branch is decided by the cases below.

- **Gone** → `<branch>` does not verify. The `-b` cut is the whole step.
- **Present and contained** (`## Containment`) → work in the scopetree, per `scope-mode.md`'s `## The scope checkout`:
  create it with `git worktree add <run-root>/scopetree <branch>` when absent, and stop first when a different
  worktree holds the branch, the same stop `resumed` takes. Then check the scopetree is clean: `git -C
  <run-root>/scopetree status --porcelain` returns nothing.
  - **Dirty** → name what `status --porcelain` reported and stop, cutting nothing. **`--unattended` → block**, per
    `scope-mode.md`'s `## Unattended`; **`--conducted` → relayed stop**, per its `## Conducted`.
  - **Clean** → re-point it to `<base>` with `git reset --hard refs/heads/<base>` inside it. `git merge --ff-only <base>` exits
    128 on a squash-merged branch.
- **Present and not contained** → print `git log refs/heads/<base>..<branch> --oneline` for the operator, ask, and print `git
  branch -m <branch> <branch>-<date>` as the remedy. **`--unattended` → block**, per `scope-mode.md`'s `## Unattended`; **`--conducted` → relayed stop**, per its
  `## Conducted`.

**Plan's cut.** Applies to `/superdev:plan` and to the setup of an inline run (`inline-run.md`). Its cut is
`scope.js open`, which applies the `fresh` rule in
`lib/plan-open.js` and prints `not-contained`, `dirty`, or `held` where the rule stops. Plan acts on the printed
outcome. Its containment refetch takes the remote as `scope.js contained` does: `--remote` where given, else the
`Remote:` value of `docs/agents/code-management.md`, else none, which refetches nothing and judges against the local
base. A `not-contained` stop whose refetch ended without a base ends on the same `refetch timed-out` or `refetch
failed` line `## Containment` names, and one whose local read a signal ended ends on its `local <verb> no verdict` line.

**`resumed`.** Applies to a run whose ledger exists, a `planned` ledger included. Cut nothing and run no containment
test. A `planned` ledger's branch was already cut, and where the name was taken, decided and re-pointed by
`/superdev:plan`, so run init re-points nothing either and moves the stage past `planned`.

1. Read `<branch>` from the ledger, `scope.js get branch --root <run-root>`, and verify it with `git rev-parse
   --verify <branch>`. Never rebuild `<type>/<scope>`, and never take a `guess` or `guess-remote` verdict of
   `scope.js branch`.
2. A name that does not verify locally is fetched before anything else: `git fetch <remote> <branch>` (`<remote>` the value
   `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" config remote` prints). Then verify the fetch's own ref, `git rev-parse --verify <remote>/<branch>`,
   never the bare name a second time. `absent` → fetch nothing and take step 3's stop.
3. A remote-tracking ref that still does not verify is a stop, naming the branch it looked for. **`--unattended` →
   block**, per `scope-mode.md`'s `## Unattended`; **`--conducted` → relayed stop**, per its `## Conducted`.
4. Create or reattach the scopetree with `git worktree add <run-root>/scopetree <branch>`, naming the bare branch, at
   both tiers, whenever it is absent. Otherwise work in the one already there. The run's own lock stays as it is.

**Prepare the scopetree.** Applies once the cut leaves the scopetree in place, at every run kind and tier. Prepare it
per `## Preparing a worktree`.

**No forcing flag, at any run kind.** Applies to every move of the scope branch. Never use `git switch -C` or `git
worktree add -B`. Two re-pointings are permitted, and no third: fast-forwarding to `<base>`, and `git reset --hard
<base>` on a branch `## Containment` has just proved contained in this run.

**Every stop writes nothing.** Applies to every stop in this section. No run starts and no ledger entry is written.
None is a degraded pass.

## Preparing a worktree

**Which trees.** Applies to every worktree superdev creates or reuses for a test run: the scopetree at implement
start, fresh or resumed, at both tiers; each slicetree, a reused one included; a scopetree `scope-mode.md`'s `## The
scope checkout` recreates; and the scopetree again at review start. Prepare each before its first test run. Reviewer
worktrees under `/tmp` and ship's deploy tree run no test and are not prepared.

**The call.** Applies to every tree to prepare. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" prepare <tree>` in
the background and wait for its end, per `test-selection.md`'s `## The two commands`: it may first wait for a test slot.
The verb runs the **Prepare command** (`test-selection.md`'s `## Prepare command`) that `<tree>`'s own
`docs/agents/verification.md` states, at `<tree>`'s root, and is no test run.

- **Exit 0** → continue. With no `## Prepare command` section the verb prints one note naming `/superdev:setup`;
  repeat it once in the run's report. A `prepare: skipped` note means the tree was already prepared.
- **Exit 3** → the command failed, was ended by a signal, could not start, or changed a tracked file; a tracked edit
  the tree held before the command is no such change. Stop the step, naming the command and the reason the verb
  printed, and dispatch nothing into that tree. **`--unattended` → block**, per `scope-mode.md`'s `## Unattended`; **`--conducted` →
  relayed stop**, per its `## Conducted`.
- **Exit 1** → the verb refused the path. Stop the same way, naming its message.

## Pushing the scope branch

**Who pushes.** Applies to every push of a run's branches. The bullets name every pusher, and every other step agent
and every worker agent leaves its commits local.

- `/superdev:plan` pushes the scope branch at the end of every plan run, before any slice runs (**The push** below).
- The main session pushes at each point `## The handover` names.
- `/superdev:submit-pr` and `/superdev:ship` push the scope branch themselves. A tip a handover already pushed leaves
  them nothing to push, which is no failure.

**The push.** Applies to plan's push. Run it in the controller's own Bash call, from the invoking checkout:

```sh
node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" push --root <run-root> --remote <remote> --base <base>
```

`<remote>` is the value `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" config remote` prints, and `<base>` the value `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" config base` prints, `absent` reading as
`main`. **`<remote>` `absent`** → skip the push, say once that the branch stays local, and name no default remote.

**The push mode.** Applies to the verb's decision. It reads the branch from the ledger's `**Branch:**` line, reads
the remote branch live, and decides the **push mode**, a plain push, a leased push, or none, from the remote tip it
read. `<base>` is judged as the branch of that name, never a tag:

- **A branch the remote held and holds no more**, one this machine did not delete → no push. It prints `remote-gone`.
- **No remote branch, or a remote tip that is an ancestor of the local tip** → a plain push with an upstream set. It
  prints `pushed`.
- **A remote tip on this machine's record as pushed or built on, whose content `<base>` holds by `## Containment`** → a
  push through `--force-with-lease` naming that exact tip. It prints `overwritten`. A tip an earlier run of the same scope
  name pushed from here counts while that run's root still stands: the record is in the run root and goes with it.
- **A remote tip in the history of the remote's `<base>`** → the same leased push. It prints `overwritten`.
- **Any other remote tip** → no push. It prints `refused` and the remote tip's commits that the remote's `<base>` does
  not have. A branch the host kept after a squash merge reads so where its last commit is not on this machine's record.
  A push by hand, by ship, or by submit-pr is not on record. The output says how a person resolves it: look at the listed
  commits, and once none is needed, delete or rename the remote branch and run the printed command. A `refused` that also
  prints `local <verb> no verdict` had no verdict: a signal ended that local read of the containment test
  (`## Containment`). Report it as no verdict, name the read, and say the push can run again.

**Undecided outcomes.** Applies to every case the verb cannot decide. It pushes nothing and prints one of:
`unreachable` and `credential-rejected` (a failed fetch, the read of the remote's `<base>` included, taken under the
C locale), `timed-out` (a git call its own bound ended; the line names the bound in milliseconds
and its key, `code-host.pushTimeoutMs`), `push-failed` (the remote rejected the push, a moved lease included, a remote
branch moved while it was read, or the remote has no branch `<base>` to judge its tip against, which a `<base>` with
another configured remote's prefix never names), or `refused` with
`local <verb> no verdict` (a signal ended a local read).

- The verb exits 0 on `pushed` and `overwritten`, 3 on every outcome that pushed nothing, and 1 on a usage refusal.
- A `**Branch:**` line naming `<base>`, in any spelling and letter case, is a usage refusal, so the verb never pushes base.
- It writes nothing to the ledger.

**The push is best-effort.** Applies to an outcome that pushed nothing. Report it once in the command's output: the
outcome word, the `git push -u <remote> <branch>` line the verb printed for the operator, and the consequence that
`/superdev:implement` on another machine stops at `run-init.md`'s **The fetch** until the branch is on the remote. On
`refused`, also list the commits the verb printed and the way it names to resolve them, and name no command that would
overwrite them. Then continue as if the push
had succeeded: no ledger stage, step, or published snapshot changes because of it.

## The handover

**The call.** Applies to every **Handover push**, the push of a run's branches at a point where another machine could
take the run over (**The points** below). The main session runs it in a Bash call of its own from the invoking checkout,
with `<base>` as `## Pushing the scope branch` reads it. The call's `timeout` stays above `code-host.pushTimeoutMs`.

```sh
node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" handover --root <run-root> --base <base> [--final]
```

- The verb finds the remote and the branches itself: the scope branch, the integration branch, and every open slice
  branch. It prints one outcome line per branch, or one `nothing` or `skipped` line.
- A branch the remote held and holds no more reads `remote-gone` and is not pushed, unless this machine deleted it:
  another machine may have landed or deleted it.
- After the pushes, the verb deletes the remote branch of each landed slice whose merge a tip it pushed holds.
  It prints `deleted`, `kept`, or `delete-failed` for each.
- After a timeout or an unreachable remote, the verb answers each later call of the step with `skipped`, until the
  `--final` call tries once more. A new step starts without that record.

**The points.** Applies to implement, a review step, and a document step on a live run. A **plain** handover takes no
`--final`, and a **final** handover takes it.

- **Plain** → after each return of an implementer the main session dispatched, after each slice lands, and after a
  step's return that asks an attended operator a question, because that step goes on.
- **Final** → at every exit of the step: done, blocked, a wait, a relayed stop, a failed return, and a stop the operator
  orders in the session.
- **An interrupted turn** → a plain handover is the first act once the session acts again on the step. A message that
  ends the step takes the final one instead.

**No handover.** Applies to the exits below, each of which leaves its commits on this machine.

- **A submit-pr, ship, verify-ship, or wrap-up step**, whatever its return. Ship's own evidence gate decides what ship
  pushes.
- **A stop ordered through the conductor** (`scope-mode.md`'s `## Conducted` **A stop**). Say in one line that this stop
  pushed nothing.
- **A run another session took over** (its **Resuming** step 1), because that session hands the run over.
- **A start that stopped on another machine's newer run** (`run-state.md`'s **A stopped start**).
- **An implement start's refused write probe** (`write-probe.md`'s **The stop**), because implement probes before any
  other write. A review or document step's refused probe ends in the final handover (`step-dispatch.md`'s **The step's
  handover**).

**The order at a step's end.** Applies to every final handover. Write the stage or the `step block` first and run the
after-step check where the step has one. Then make the handover, after the commits of `## Unfinished work at a stop`
where that section applies. Publish the run state last (`run-state.md`'s `## Publishing run state`).

**The report of a handover.** Applies to every branch whose line reads anything but `pushed`, `overwritten`, or
`deleted`. Name it once in the step's report, from the final handover's output. Then go on as if the call had succeeded:
no stage, step, or slice row changes because of it.

- The report gives the outcome word, the detail lines, and any `run by hand` command the verb printed.
- On `refused`, the `run by hand` command fails until a person resolved the remote branch as the detail lines say. Name
  no command that would overwrite the remote's commits.
- A plain handover's failure waits for that report, and so does a `skipped` line.

## Unfinished work at a stop

**The commit.** Applies to every final handover of a step that ends before it is done, and, for the scopetree alone, to
the base step's **The unfinished lite slice of a full run**. The main session
lists the run's worktrees with the first call below. It then commits each `ready` one with the second call.

```sh
node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" wip --root <run-root>
printf '%s\0' '<path>' '<path>' | node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" wip commit --root <run-root> --tree <tree> --message-file <file>
```

- `<file>` holds the message `commit-messages.md`'s `## A work-in-progress commit` states. Set the second call's
  `timeout` to 600000, because a hook can take minutes.
- **`blocked`** → commit nothing in that worktree: it is detached, on another branch than the run's, or in an unfinished
  merge, rebase, cherry-pick, or revert.
- **A worktree a dispatched agent still works in** → commit nothing in it, and report it as in use.
- **`refused`** → git recorded no commit, and the files and the index are as they were. Go on to the handover, which
  pushes the earlier commits. `commit-messages.md`'s **Never bypass** holds.

**The paths.** Applies to each `ready` worktree. Name every `modified`, `added`, and `deleted` path. Name an `untracked`
file only once you read it and found it to be source, a test, or documentation of the run's work. Leave out generated
output and every file you are unsure of.

- A path the listing shows in double quotes is a JSON string: name the path it stands for.

**A credential or key file.** Applies to a path the branch does not hold yet. The listing marks one whose name is on
the list below as `credential`, in any letter case, and the verb refuses a call that names it. Leave each one out.

- `.env`, `.env.*`, `*.env`, and `.envrc`, but not `.env.example`, `.env.sample`, `.env.template`, or `.env.dist`;
- `.npmrc`, `.pypirc`, `.netrc`, `_netrc`, `.pgpass`, `.htpasswd`, `.git-credentials`, `.dockercfg`,
  `.dockerconfigjson`, and `kubeconfig`;
- `id_rsa`, `id_dsa`, `id_ecdsa`, and `id_ed25519`, with or without `_sk`;
- `*.pem`, `*.key`, `*.p8`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore`, `*.ppk`, `*.kdbx`, `*.tfvars`, and `*.tfstate`;
- `credential`, `credentials`, `secret`, and `secrets`, alone or after `-`, `_`, or `.`, with no extension or with
  `.json`, `.yaml`, `.yml`, `.toml`, `.ini`, `.properties`, `.xml`, or `.txt`;
- `client_secret*.json`, `client-secret*.json`, `service_account*.json`, and `service-account*.json`;
- every file under a directory named `.ssh`, `.aws`, `.gnupg`, or `.kube`.

**The report of unfinished work.** Applies to every changed path no commit took. Name each one in the step's report,
with its worktree and why it was left out: generated, unclear, a credential file, or the reason the verb printed.

- On `refused`, the report also quotes git's own output.

## Merged slices the branch lacks

**When it runs.** Applies to a resumed run of either execution playbook, after its branch model and before `## Bringing the
scope branch to base`, so no dispatch and no commit comes before it. Take **A landed slice**, **A started slice**, and
**The check** in this order, with git run in `<run-root>/scopetree`.

**A landed slice.** Applies to every line `merged <id> <base>..<tip>` that `node
"${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" interfaces --root <run-root> --base <range-base>` prints for a slice of the
ledger, at both tiers. The slice is done and is never dispatched again, whatever its published row says and whatever
slice branch or slicetree is left. Where its row is not `merged` or records no range, move the store status first, and
then run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" slice <id> merged --range <base>..<tip> --root <run-root>`.

- **`<range-base>`** → per `scope-mode.md`'s `## The scope's range base`, judged against the remote's base. Run
  `GIT_TERMINAL_PROMPT=0 git ls-remote <remote> refs/heads/<base>`, then `GIT_TERMINAL_PROMPT=0 git fetch <remote>
  refs/heads/<base>`, and hand the commit the first call printed as `--base`. A local `<base>` older than this run can
  put an earlier run of the same scope name into the range. With no `<remote>`, no printed commit, or a failed call,
  hand `refs/heads/<base>`. A `<base>` with a remote's prefix takes `## Containment`'s **A remote's prefix**.
- **A refusal of the verb** → stop as `implement-full.md`'s **Rebuild it** states.

**A started slice.** Applies to a row at `todo` whose slice did not land and that the run started, by the test of its
tier below. The run started it after its last publish, so move the row to `in-progress` with `scope.js slice <id>
in-progress --root <run-root>`, and the store status with it. Then the playbook's own resume continues it.

- **At the full tier** a slice was started where the local branch `slice/<scope>/<id>` exists and
  `<run-root>/pushed-tips.json` names it, the record of the slice branches this run pushed, set out to push, or fetched.
  `implement-full-resume.md`'s **An unfinished slice with no log** continues it.
- **At the lite tier** a slice was started where `<range-base>..<branch>` holds a commit of the slice.
  `implement-lite.md`'s `## Resume` continues it.

**A lite slice's commits.** Applies to every reader that looks for the commits of an unfinished lite slice in
`<range-base>..<branch>`. They are the commits, merge commits excluded, that name the slice's store reference, its
`issue` column. Where that reference is also the scope anchor's, as in a single-slice feature, leave out each commit
that changes only the design documents: `CONTEXT.md`, `docs/adr/`, `docs/invariants.md`, and `docs/architecture.md`. The
plan, run init, and a renumber commit those under the anchor's reference. A commit with the marker line of
`commit-messages.md`'s `## A work-in-progress commit` stays the slice's, whatever it changes. A commit a slice merge
brought belongs to the merged slice alone, whatever other reference it names.

**The check.** Applies to every `merged` row of `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" state --root <run-root>`.
A ledger can record a slice as `merged` while the branch here lacks its commits. Take the first case that fits the row.

- **The verb printed `merged <id>` for it** → present.
- **A row with recorded commits**, a `range` `<base>..<tip>` → present when `git merge-base --is-ancestor <tip>
  <branch>` exits 0, or the same test against a local `integration/<scope>` does. Every other exit, a commit this
  repository does not hold included, reads as lacking.
- **Any other row** → lacking.

**The stop.** Applies to any slice that reads as lacking. Stop the resume, name each such slice, and say to push
`<branch>` from the machine that holds it: `git push <remote> <branch>` there, `integration/<scope>` beside it where the
epic has one. Then say to run here, for each pushed branch, `git fetch <remote> <pushed>:<pushed>`, which creates or
fast-forwards the local branch. Git refuses that fetch while a worktree has the branch checked out, and there the
command is `git -C <that worktree> pull --ff-only <remote> <pushed>`. Run `scope.js step block --root <run-root>`.
**`--unattended` → block**, per `scope-mode.md`'s `## Unattended`; **`--conducted` → relayed stop**, per its
`## Conducted`.

## Bringing the scope branch to base

**Who runs it.** Applies to both execution playbooks and `/superdev:review`. Each playbook runs this step right after
its branch model and before its first slice, on every `/superdev:implement`
invocation and at every run kind. `/superdev:review` runs it on a live scope run at every stage before `shipped`,
`submitted` included: after its scope checkout and before its preparation and first dispatch; again
itself, never through a fix implementer, before its stage write or its leave-alone; and at a fix cycle's end when the
scope branch no longer holds the base tip (`review-scope-mode.md`'s **The moved base** concept).

- A resumed `/superdev:implement` run takes `## Merged slices the branch lacks` before this step.
- The step runs no test suite. The full-suite evidence `/superdev:ship` takes verifies every merge it makes.
- This step pushes nothing. The next handover carries a tip implement or review merged (`## The handover`), and ship's
  own push carries the one ship merged.
- `/superdev:plan`'s own cut never reads this step.
- `<remote>` is the value `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" config remote` prints, and `<base>` the value `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" config base` prints, `absent` reading as
  `main`. `<branch>` is the scope branch the playbook's
  branch step left you on.
- A `<base>` with a remote's prefix takes `## Containment`'s **A remote's prefix** in every command below.
- Every commit this step makes, a renumber, a citation fix, or a merge, takes its message per `commit-messages.md`, with
  the change type and the scope anchor's store reference. A renumber or citation commit git refuses is reported with
  git's own output and stops the step, dispatching no slice. **`--unattended` → block**, per `scope-mode.md`'s
  `## Unattended`; **`--conducted` → relayed stop**, per its `## Conducted`.

1. **Check the scopetree first.** `git -C <run-root>/scopetree status --porcelain` returns nothing, and `git -C
   <run-root>/scopetree rev-parse -q --verify MERGE_HEAD` finds no unfinished merge.
   - **Anything else** → name what you found and stop, discarding nothing and dispatching no slice. **`--unattended`
     → block**, per `scope-mode.md`'s `## Unattended`; **`--conducted` → relayed stop**, per its `## Conducted`.
   - **The lite exception** (`scope.js tier --root <run-root>` prints `tier: lite`): the scopetree is dirty, no merge
     is unfinished, and a slice is `in-progress` → skip the whole base step, name the skip in the report, and leave
     the work to the playbook's `## Resume`. The next invocation brings the base in.
   - **The unfinished lite slice of a full run** (that verb prints `tier: full`): the scopetree is dirty, no merge is
     unfinished, and an unmerged slice that `scope.js get built-at-lite --root <run-root>` names is `in-progress`, or
     `scope.js get revised --root <run-root>` names it too → the changes are that slice's work, the `in-progress` one's
     where several fit. Commit them in the scopetree as `## Unfinished work at a stop` states, and then make this check
     again. What that commit leaves out stops here as anything else does.
2. **Fetch the remote base.** Run `GIT_TERMINAL_PROMPT=0 git ls-remote <remote> refs/heads/<base>`, whose printed
   commit is `<tip>`, then `GIT_TERMINAL_PROMPT=0 git fetch <remote> refs/heads/<base>`, each through the Bash tool with
   its `timeout` set to 120000 ms. A call the timeout killed carries no verdict and counts as failed, as does a listing
   that prints no commit. `<remote>` `absent` → take **A base that cannot be fetched is a degraded pass**.
3. **Fast-forward the local `<base>` ref, and nothing more.** Run `git fetch . <tip>:refs/heads/<base>`. This is the
   only local-git write to `<base>` superdev makes: it moves a ref, writes no commit, and touches no working tree.
   - Git refuses it when `<base>` is checked out in any worktree, or when the update is not a fast-forward (verified
     2026-10-05, git 2.54.0: exit 128, `fatal: refusing to fetch into branch 'refs/heads/<base>' checked out at …`).
     A refusal is no failure: leave the local `<base>` where it was, and name the refusal in the run's report.
   - A local `<base>` already at `<tip>` needs no word. Step 4 runs either way.
4. **Bring `<tip>` in, and record it.**
   1. **Find the numbering collisions.** Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" collisions --base <tip>
      --branch <branch> --range-base <range-base>`, with `<range-base>` per `scope-mode.md`'s `## The scope's range
      base`. Add one `--also <ref>` for each other run's scope branch that `scope.js candidates --stage
      planned,implementing,merged,reviewed,documented-unreviewed,documented,submitted,shipped,closed` names (per
      `scope-mode.md`'s `## Resolving an empty argument` → *Run-root enumeration*, this run's own slug left out, each
      branch read with `scope.js get branch --root <run-root>`) whose ref resolves with `git rev-parse --verify
      <ref>`.
      - Exit 0 → nothing collides.
      - Exit 1 → renumber each printed line per `merge-conflicts.md`'s numbering-collision rule, and commit it in the
        scopetree. A renumber asks nothing, so an unattended or conducted run renumbers the same way.
      - Exit 2 → the check could not run. Name its message and stop, dispatching no slice; never read it as no
        collision. **`--unattended` → block**, per `scope-mode.md`'s `## Unattended`; **`--conducted` → relayed stop**, per
        its `## Conducted`.
   2. **Find the citations the renumber missed.** Only after a renumber commit, and before the merge, run `node
      "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" citations --range-base <range-base> --branch <branch> <id>…` with every
      old id the renumber moved, each as `collisions` printed it. It prints one `<path>:<line> <id>` line per line the
      scope branch added that still cites an old number.
      - Exit 0 → none.
      - Exit 1 → fix each named line to the new number, commit, and run it again, until it exits 0 or prints only kept
        lines. A line you judge a legitimate citation of the old number goes to the attended operator, who fixes or
        keeps it. **`--unattended` → block**, per `scope-mode.md`'s `## Unattended`; **`--conducted` → relayed stop**, per its
        `## Conducted`.
      - Exit 2 → the check could not run. Name its message and stop, dispatching no slice. **`--unattended` →
        block**, per `scope-mode.md`'s `## Unattended`; **`--conducted` → relayed stop**, per its `## Conducted`.
   3. **Merge.** `git -C <run-root>/scopetree merge-base --is-ancestor <tip> <branch>` succeeds → nothing to merge.
      Otherwise compose the merge commit's message and write its file per `commit-messages.md`, its body naming
      `<tip>`, and run `git -C <run-root>/scopetree merge --cleanup=scissors -F <file> <tip>`, `<run-root>` spelled
      out as the real absolute path. Read its outcome in this order:
      - **No `MERGE_HEAD` set** after a non-zero exit → follow `merge-conflicts.md`'s **A failed merge with no
        `MERGE_HEAD`**, dispatching no slice.
      - **`MERGE_HEAD` still set** → apply `merge-conflicts.md`'s **A refusal is no conflict** test first. A refusal
        is handled by its **A refused merge**, and a conflict is resolved, concluded, or escalated per that file.
      - **A clean merge** → the merge exited 0. Go on to step 4.
   4. **Record the tip.** Once `<tip>` is in the scope branch, merged now or already there, run `node
      "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" base set <tip> --root <run-root>`. `scope-mode.md`'s `## The scope's
      range base` reads the record.
   5. **Go on.** Go to the first slice, or, for `/superdev:review`, to its preparation and then its first dispatch,
      whatever the suite record reads. A red, denied, or absent suite record asks nothing, stops nothing, and blocks no
      unattended or conducted run.

**A base that cannot be fetched is a degraded pass.** Applies to no `<remote>` configured, a failed or killed fetch, or
a remote that does not carry `<base>`. Skip steps 2 and 3, and run step 4 with the local `<base>` in place of `<tip>`,
resolved to a full sha with `git rev-parse refs/heads/<base>` first, so the merge commit's body names a commit. Record no
`**Base:**` line. Record the reason with `scope.js degraded add` after `scope.js get degraded --root
<run-root>` shows no entry for the same reason, the second shape in `scope-findings.md`'s `## Degraded passes`.

- Record and continue, attended, unattended, or conducted alike.
- `/superdev:submit-pr` carries the entry into the pull request body.
