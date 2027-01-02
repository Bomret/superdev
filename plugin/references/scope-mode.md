# Scope mode

Applies to every command that works on a scope run. Read the section your command cites at runtime, and keep only
what is specific to your command: the stage it reads or writes, and what it prints next.

## Section map

**Where each section lives.** Applies to a citation of a scope-run section written against this file. Each list item
names the file that holds the sections it maps. Read a mapped section from the file its item names.

- **`scope-mode.md`** — `## The scope slug`, `## The change type`, `## A live scope run`, `## Resolving an empty
  argument`, `## What a reference names`, `## Resolving an anchor reference`, `## The scope branch`, `## The scope checkout`, `## The run lock`, `## The scope's range base`,
  `## Unattended`, `## Conducted`, `## Verification ceiling`, and `## The stage never moves backwards`.
- **`scope-branch.md`** — `## Containment`, `## Cutting the scope branch`, `## Preparing a worktree`,
  `## Pushing the scope branch`, `## The handover`, `## Unfinished work at a stop`, `## Merged slices the branch lacks`, and `## Bringing the scope branch to base`.
- **`run-state.md`** — `## The ledger`, `## Following a run another machine moved on`, and `## Publishing run state`.
- **`scope-findings.md`** — `## Degraded passes`, `## Unresolved defects`, `## Deferred findings`,
  `## Warm cycles`, `## A returned finding`, and `## Observations`.
- **`shipped-run.md`** — `## Reading the posture at the merge commit`, `## Routing a shipped run`,
  `## Adopting a shipped original`, and `## Staged pages at close`.

**Who reads what.** Applies to a command deciding which scope-run sections it reads. `/superdev:review`,
`/superdev:document`, and `/superdev:submit-pr` read the whole rule. The other readers are these:

| Reader | Sections |
|---|---|
| `/superdev:implement` and both execution playbooks | `scope-mode.md`'s `## Unattended`, `## The run lock`, `## The scope checkout`, `## The scope's range base`, and `## The scope slug` with `## The change type`; `scope-findings.md`'s `## Degraded passes`; `scope-branch.md`'s `## Merged slices the branch lacks` and `## Bringing the scope branch to base` |
| `/superdev:review` | also `scope-branch.md`'s `## Bringing the scope branch to base` |
| `/superdev:implement`, `/superdev:status`, `/superdev:submit-pr`, `/superdev:review` | `run-state.md`'s `## The ledger` |
| `/superdev:implement`, and the main loop of each step `step-dispatch.md` starts | `run-state.md`'s `## Following a run another machine moved on` |
| `/superdev:implement`, `/superdev:review`, `/superdev:submit-pr`, on an empty argument | `scope-mode.md`'s `## Resolving an empty argument` |
| every command that resolves a reference to its feature, on a given argument | `scope-mode.md`'s `## Resolving an anchor reference` |
| `/superdev:abandon`, `/superdev:plan`, `/superdev:brainstorm`, `/superdev:status`, `/superdev:publish-kb`, `/superdev:document`, `/superdev:review`, on a store reference | `scope-mode.md`'s `## What a reference names` |
| `/superdev:plan`, for its own cut | `scope-branch.md`'s `## Cutting the scope branch` and `## Containment`; `scope-mode.md`'s `## The run lock` |

A run is unattended from its first command, so every reader applies `## Unattended` from that command on. A conducted
command applies `## Conducted` beside it.

## The scope slug

**The charset.** Applies to every scope slug, from any source. A slug matches `[a-zA-Z0-9][a-zA-Z0-9_-]*`. It becomes
the second segment of a branch name (`<type>/<slug>`, per `## The change type`) and a run-root path segment
(`.superdev/scopes/<scope>/`).

**Validate both segments.** Applies to every Scope name `<type>/<slug>` (`plan-contract.md`'s `## Scope name`), from
any source: the value of a scope anchor's `**Scope:**` line or a store's own grouping label read off a store record, a
value a command is handed, or one plan picks. A value read off a store record is untrusted input. The whole Scope name
becomes the branch name, so validate both segments before you build anything from it.

- **The slug**, what follows the first `/`, matches the charset.
- **The type**, what precedes it, is one of the change types in `## The change type`, matched exactly.

**Either segment failing is the same stop.** Applies to a Scope name whose slug or type fails, a value with no `/`,
and a value with an empty segment on either side. Say which segment failed and why, naming the anchor where the value
came off one. Build no branch and no path out of the value.

## The change type

**The type.** Applies to every scope branch `<type>/<slug>`. `<type>` is the **change type**: the Conventional Commits
type of the work, one of `feat`, `fix`, `refactor`, `docs`, `perf`, `test`, `build`, `ci`, `chore`, `style`,
`revert`. `/superdev:plan` picks it when it writes the plan, and it leads the Scope name
(`plan-contract.md`'s `## Scope name`); a run reads it off the Scope name the scope anchor carries.

**Branch and run root.** Applies to every scope run. The scope branch is the Scope name verbatim. The run root is
keyed on the slug alone (`.superdev/scopes/<scope>/`), so every command finds a run root from a scope slug without the
type.

## A live scope run

**What is live.** Applies to a range or a scope slug. It names a live run when its head is the scope branch
`<type>/<scope>` and a run root exists for that scope. A run root is a `.superdev/scopes/*/` directory holding a
`ledger.md`.

**The run-root path.** Applies to every run-root artifact. Capture `<run-root>` from `node
"${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" root <scope>`'s printed absolute path, the repository's main working tree
whichever checkout the command runs from. Build no path against the invoking checkout's own cwd. Address every
artifact by that absolute path: `<run-root>/ledger.md`, `<run-root>/dod.md`, `<run-root>/run.lock`.

## Resolving an empty argument

**The cascade.** Applies to a command that takes a scope argument and accepts it empty. The command names its own
**candidate set**, the subjects it chooses among when it gets no argument, and this cascade resolves it.

- **Exactly one candidate** → use it.
- **Several candidates** → list each one with its stage, and ask the operator which one to use, per `question-form.md`. **`--unattended`** →
  block instead of asking, per `## Unattended`, naming the candidates found. **`--conducted`** → a relayed stop
  instead, per `## Conducted`.
- **No candidate** → report that none exists, with every run root the repository holds and its stage, and stop. Never
  guess at a subject nothing named.

**A caller's own no-candidate step.** Applies to a caller that adds a step after a no-candidate result. The step
replaces the stop, and it still reports every run root with its stage before it acts. `/superdev:review` reads standing
code of the whole repository there.

**Run-root enumeration.** Applies to a caller whose candidate set is run roots at named stages. The calling command
names the qualifying stages: `/superdev:submit-pr` names every stage but `shipped` and `closed`, and `/superdev:review`
names `merged` and `documented-unreviewed`. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" candidates --stage
<stage>[,<stage>]`, which scans the main working tree's run roots from any checkout, writes nothing, and prints one
verdict:

- **`one <slug> <stage>`** → exactly one candidate. Use it.
- **`several`** → one `<slug> <stage>` line per candidate follows. List them and ask the operator per `question-form.md`, or block under
  `--unattended` or relay under `--conducted`, per the cascade.
- **`none`** → one `<slug> <stage>` line per run root the repository holds follows, the stage reading `absent` where
  the ledger names none and `unreadable` where it cannot be read or names a stage outside the ledger's stages. Report
  them and stop.
- A run root whose directory name fails the `## The scope slug` charset is left out of every verdict.
- A run root whose stage reads `absent` or `unreadable` never qualifies.
- A `--stage` name outside the ledger's stages is refused with exit 1 and no verdict.

**`/superdev:implement`'s set.** Applies to implement's empty argument. Its candidate set is the features whose slices
are ready, read from the slice store and handed straight to the cascade, with no run-root enumeration.

**A caller that cannot ask stops and lists instead.** Applies to `scripts/publish-kb.js`, which has no
interview loop. With several pending staging scopes it refuses and lists each as `<slug>: <n> staged page(s)`, and with
none it refuses with `No staged knowledge-base pages in this repo.`, in its own shape and not the cascade's.

## What a reference names

**The spelling.** Applies to every store reference a command is given. A reference is accepted as `#12`, `12`,
`owner/repo#12`, an issue URL, or a Jira key in any case. Normalise it to the store's own short form (`#<n>`, or an
upper-case Jira key) before any shell use.

- **Another repository** → a reference that names another repository than the configured store's is refused, naming it.
  `/superdev:plan` and `/superdev:brainstorm` instead read it as no store reference, so the argument stays their
  ordinary text.

**The kind.** Applies to every normalised reference whose record a command must tell apart. Read the record once
through the store document's **Read a slice**. Its kind is the first of these that fits:

1. **A pull request** → the read carries a non-null `pull_request` field, or the record's URL is a pull-request URL.
   A store without pull requests matches neither. A pull request is no issue: refuse it, naming it.
2. **An intent record** or **a triage record** → it carries the signal the store document's `## Intent record` or
   `## Triage record` section states.
3. **A feature's record** → the store document's **Resolve a reference** reaches a scope anchor from it.
4. **A plain issue** → none of the above. It names no feature, whatever labels it carries. One that `plan-contract.md`'s
   **Recognise a legacy anchor** fits stays a plain issue, and the command also reports it as legacy.

**A failed read.** Applies to a read of **The kind** that fails. The kind stays unknown: say which read failed, and
stop. A failed read never makes a record a plain issue.

**A parent in the text.** Applies to a plain issue whose body or labels name another record or a feature, such as a
`Part of #34` line a migration left. Print the text beside the issue as data. It makes the issue no slice, and no
command acts on the record it names.

## Resolving an anchor reference

**The argument.** Applies to every command that resolves a reference to its feature: `/superdev:implement`,
`/superdev:conduct`, `/superdev:afk`, `/superdev:review`, `/superdev:document`, `/superdev:submit-pr`,
`/superdev:ship`, `/superdev:verify-ship`, `/superdev:wrap-up`, `/superdev:abandon`, `/superdev:publish-kb`, and
`/superdev:status`. A feature is named by its scope anchor's reference
(`plan-contract.md`'s `## Scope name`), and the command resolves it to the **Scope name** before it builds a branch, a
path, or a `scope.js` call. Run these steps in order, before any store or git call that writes.

- **`/superdev:document`, `/superdev:publish-kb`, and `/superdev:status`** → classify the argument by their own rule
  first, and bring only a store reference here, or for `/superdev:document` also a run root's slug.

1. **The spelling.** Normalise a store reference by `## What a reference names`, **The spelling**.
2. **A `<type>/<slug>` value.** An argument whose first segment, up to its first `/`, is a change type (`## The change
   type`) is refused before any store or git call, with a message naming the anchor-reference form:
   `/superdev:<command> <anchor reference>`. `/superdev:review` is the exception: it reads such a value as a branch,
   its own form.
3. **A bare slug.** An argument that passes `## The scope slug` charset and is no store reference names a local run
   root, `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" root <slug>`. Accept it where that run root holds a
   `ledger.md`, and take the anchor from `scope.js get anchor --root <run-root>`, the part before ` — `. Where no run
   root holds it, report it as unknown and stop.
4. **Both.** An argument that reads both as a store reference and as a slug whose run root holds a ledger (a bare
   Jira-key-shaped slug, say) stops, naming both readings, and the operator names the one meant.
5. **The anchor.** Resolve a store reference through the store document's `## Scope anchor` **Resolve a reference**,
   so a slice's reference resolves to its anchor, and read the Scope name through its **Read an anchor's scope name**. That call validates the value per `## The scope slug`, and a value that fails stops the
   command, naming the anchor. A reference that reaches no anchor stops the command: name its kind per `## What a
   reference names`, and name `/superdev:plan <reference>` for an open intent record, triage record, or plain issue. A
   command that states its own act for that kind takes it instead.
6. **The Scope name.** The Scope name's slug names the run root, `.superdev/scopes/<slug>/`, and the Scope name
   itself is what the command hands `scope.js` wherever a verb takes `<type>/<slug>`. A local ledger whose
   `**Branch:**` line differs from the Scope name stops the command, naming both.

## The scope branch

**The verb.** Applies to every command that needs a run's scope branch. Run `node
"${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" branch --root <run-root>`; compute nothing yourself. It reads the ledger and
git, writes nothing, and prints one line:

- **`ledger <branch>`** → the ledger's `**Branch:**` line names a local branch. This is the answer. A tag, a SHA, or a
  name run init wrote and never cut does not count, and falls through to the scan.
- **`guess <branch>`** → no such branch, and exactly one local branch has the run root's slug as its last segment and
  a change type as its leading segment. **Say which route you took.**
- **`guess-remote <branch>`** → the one match exists only as a remote-tracking ref. Say so with the guess.
- **`ambiguous <branch> <branch>…`** → several branches match. Stop and name every branch to the operator.
- **`none`** → nothing matches. Say so and stop.
- **`git-failed <reason>`** → git could not list the branches. Stop and name the reason; this is no `none`.

**The shared shape rule.** Applies to the Stop hook's prune. It applies the rule this verb applies
(`lib/scope-branch.js`). Where two branches match, the hook prunes, reaps, and deletes nothing for that scope.

## The scope checkout

**The scopetree.** Applies to every git command that writes to the scope branch, at both tiers. Run it in the scope
checkout, `<run-root>/scopetree`, as `git -C <run-root>/scopetree ...`. The invoking checkout stays wherever it was.

**A sibling checkout.** Applies to a path naming another repository's checkout, such as a sibling of a shared anchor
(`plan-contract.md` → *A shared anchor*). A relative path resolves against the scopetree, `<run-root>/scopetree`,
and so reaches no sibling checkout beside the invoking one. Name a sibling checkout by its absolute path.

**A release tool.** Applies to every agent doing a run's work, attended, unattended, or conducted, before it runs a
tool that computes or publishes a version and fetches or pushes release branches or tags, such as semantic-release,
also when a script or task runner starts that tool. Run it, a dry run included, only in a separate clone, never in a
worktree linked to the operator's repository.

- **The clone.** Put it outside every working tree of the repository, with its remote set to the real host's URL and
  never to the local checkout. Remove it afterwards.
- **An unpushed commit** → fetch its branch into the clone from the local checkout by path, `git -C <clone> fetch
  <checkout path> <branch>`, then `git -C <clone> switch -C <branch> FETCH_HEAD`. The clone's remote stays the real
  host.
- **No clone possible**, or a commit under test that cannot reach the clone → report the check as not run. No
  worktree stands in for the clone.
- **A real release** → this rule permits none, in a clone too. Publishing stays an outward-facing change for the
  operator.
- **A deploy target's recorded command** → outside this rule. Ship alone runs it, where `agents/ship-step.md`'s **The
  deploy posture** states.
- **The reason.** Linked worktrees share their branches, so a fetch in one can move the base branch the operator's
  checkout has checked out, and that checkout then shows staged changes that reverse a shipped commit. Observed
  2026-12-14 with semantic-release 26.0.2: a dry run in a scopetree on a feature branch ran `git fetch --tags
  --update-head-ok -- <url> +refs/heads/main:refs/heads/main`, whose `--update-head-ok` lifts git's refusal to move a
  branch another worktree has checked out. Reproduced 2026-12-23 with git 2.54.0 by that fetch alone: from a linked
  worktree it staged the reversal, and from a separate clone the main checkout stayed unchanged.

**The call.** Applies to every command that needs the scope checkout. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js"
checkout --root <run-root>`. It resolves the scope branch itself (`## The scope branch`), reads `git worktree list`
and the ledger's `**Stage:**`, writes nothing, and prints one verdict. A `guess` or `guess-remote` branch is the branch
it checks, and its verdict does not name the route, so a command that reports the guess runs `branch` as well.

- **`present <path>`** → git registers the scopetree on the scope branch. Work there.
- **`absent`** → the scopetree is missing before `shipped`. Recreate it with `git worktree add <run-root>/scopetree
  <branch>`, leaving the run's lock as it is, and prepare it per `scope-branch.md`'s `## Preparing a worktree`.
- **`absent-terminal <stage>`** (`shipped` or `closed`) → wrap-up's cleanup or an operator removed it. A read-only
  command (`/superdev:review`, `/superdev:document`, `/superdev:verify-ship`, `/superdev:wrap-up`) says so, reviews
  or reconciles read-only, and recreates no checkout. A writing command has nothing left to write to a shipped scope.
  No command recreates it at `closed`.
- **`held-elsewhere <path>`** → another working tree holds the branch. Say so, naming the path, and stop, writing
  nothing. A holder whose path holds a line break prints `held-elsewhere a working tree whose path holds a line break`
  with no path: say so, and name no path.
- **`unregistered <reason>`** → the scopetree path is a leftover directory, a detached or other-branch tree, a
  registration whose directory is gone, or a registered scopetree whose path holds a line break. Say so with the reason
  and stop, writing nothing. The operator removes it.
- **`none`, `ambiguous <b> <b>…`, or `git-failed <reason>`** → the scope branch itself is unresolved. Act as
  `## The scope branch` states for that verdict.

**Ship's exception.** Applies to `/superdev:ship` reading a `shipped` ledger with an `absent-terminal` verdict. Its
§3 reads the posture with `git show` from the invoking checkout, with no scope checkout. Ship recreates the checkout
as an `absent` verdict does in one case only: a ledger whose `auto` deploy stopped mid-way, which its §5 detaches. A
`shipped` ledger with nothing left to deploy, or a posture other than `auto`, is "already shipped", and ship
recreates no checkout for it.

## The run lock

**Implement's liveness check.** Applies to `/superdev:implement`'s own entry into an existing run root. Before
`dod.md` is written or the ledger's stage moves, `run-init.md`'s entry step runs `node
"${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" lock --root <run-root>`. The verb reads the ledger's stage and the lock,
writes nothing, leaves the lock's mtime as it was, and prints one verdict line, the age in whole minutes rounded to the
nearest and written `<n>m`:

- **`proceed planned`** → stage `planned`, any lock age: `/superdev:plan` cut this and nobody has implemented a slice
  yet. Proceed.
- **`proceed absent`** and **`proceed stale <age>`** → no lock, a lock an hour old or older, or a lock whose holder session
  `claude agents --json` no longer lists, at any other stage.
  Proceed.
- **`live <age> <stage> <lock content>`** → a lock under an hour old at any other stage, a lock dated in the future
  included, or a lock whose holder session `claude agents --json` lists: a live implement run. Attended: name the lock's age and content and the ledger's stage, and
  ask whether to continue, per `question-form.md`: only an unambiguous yes continues (its **An acting question**). Unattended: block, per `## Unattended`. Conducted: a relayed stop, per `## Conducted`.
- **A lock that is no regular file, or cannot be read**, at any stage, `planned` included → the verb refuses with one
  line naming it. Surface that line and stop.

The verb applies the one-hour bound and the future-date reading `scope.js open` applies.

**Only implement checks.** Applies to `/superdev:review`, `/superdev:document`, `/superdev:submit-pr`, and
`/superdev:ship`. Each skips the liveness check. Each enters at the chain's designed hand-off.

**What the check does not cover.** Applies to a reader judging a `live` or `stale` verdict.

- A lock without a holder whose run writes no trace record for over an hour, such as a long read-only reviewer dispatch:
  it goes stale while it works. A step verb and a `scope.js test` run write records; no other ledger write does. A lock
  with a holder reads live while its session is listed, however old, so the dispatch leaves it live.
- A session end: a lock without a holder stays fresh for an hour after the run's last trace record, however the session
  ended. A lock with a holder reads dead as soon as its session is no longer listed, at any age.
- Another session's `scope.js` calls on the run: their trace records keep the run's lock fresh too.
- An identity scheme: this check reads the lock's mtime and its holder lines and never its first line, which a human reads to judge self from another session. Only a conducted session's resume reads that first line as identity (`## Conducted`, **Resuming**).
- The `planned`-stage window: two implement invocations that both enter while the stage reads `planned` both proceed.
  Only the stage's advance to `implementing` in `run-init.md` closes it.

**Plan's check.** Applies to `/superdev:plan` and to the setup of an inline run (`inline-run.md`). Each checks through
`scope.js open` and not through the liveness check.
Each plan run writes a nonce of its own into the lock, `plan <nonce>`, and passes it back on its later calls. `open`
stops with `locked` on a live lock (under an hour old, or held by a listed session) that names another nonce: with no live ledger, on any such lock; on a
`planned` ledger, only while the ledger's step stands.

**The lock before the step.** Applies to every command that writes or refreshes the lock and records a step, except
`/superdev:plan`, whose `scope.js open` does both. Write or refresh the lock first, then run `step set`. A content write
replaces the whole file, and `step set` adds the lines that name the session, so a content write after it leaves the
running step without a holder.

**Writing the lock.** Applies to `/superdev:implement` and `/superdev:plan`. Implement writes `<run-root>/run.lock` at
run init's last step (`run-init.md`'s `### 10. Write the lock and record the implement step`), at both tiers, using the
absolute run-init `<run-root>` path in the invoking checkout. Plan writes it once its own cut has cut or reused the
scopetree. Refresh the file if it already exists, the case a `resumed` run finds, once implement's liveness check has passed. Implement writes the
lock's content on every write, a refresh of an existing lock included: a conducted implement writes `conducted
<session id>` (`## Conducted`'s **The run lock**), and any other implement writes `implement <nonce>`, a text of its own
that never begins with `conducted`. A takeover of a conducted run's lock then always changes what **Resuming** step 1
reads.

- Plan's `scope.js open` writes the lock, refreshes it on plan's §6 call, and checks it itself.
- On a `resumed` run, the liveness check at run init is the one lock read. The playbook's own **Resume** step makes
  no lock read of its own and only reconciles the ledger against the slices git holds.

**Leave the lock in place.** Applies to an execution playbook at its end. Leave `<run-root>/run.lock` standing when
the run finishes. The lock spans the whole chain, and `/superdev:wrap-up` removes it once the run is closed.

**Every other caller only refreshes.** Applies to `/superdev:review`, `/superdev:document`, `/superdev:submit-pr`,
`/superdev:ship`, `/superdev:verify-ship`, and `/superdev:wrap-up`. Each refreshes the lock's mtime at its own step.
Never create the lock: a missing lock there means no live run to refresh. A conducted caller's refresh also writes the
lock's content (`## Conducted`'s **The run lock**).

**The last session.** Applies to the lock of a run between two steps. `step clear`, and a stage write that changes the
stage, leave one line `last=<session id>` after the lock's first line. The id is the calling process's
`CLAUDE_CODE_SESSION_ID`. A closer with no session id there leaves no such line.

- `step block` and every successful `step set` remove the line.
- The line names no holder and changes no liveness verdict. Writing or removing it keeps the lock's mtime.
- `scope.js prerun list` alone reads it. It prints the run as `between` only while all of these hold:
  - the session list shows that session as `busy` or `waiting`;
  - that session is not the caller's own;
  - that session holds no other run lock and no pre-run lock;
  - of the locks whose `last=` line names that session, this one has the newest mtime.

**Liveness by mtime.** Applies to every reader of the lock. The lock's mtime marks the run as live across the whole
chain, and a lock older than an hour is dead. A lock naming a holder (`session=<id>` after its first line) is the exception: it is live exactly while a readable `claude agents --json` lists that id, however old, and dead once its holder is no longer listed, however young. A listing that fails, hangs past its bound, or cannot be read leaves the lock to its mtime. Every record `appendTrace` writes to the run's `trace.jsonl` refreshes it too; that refresh creates no lock and
leaves its content as it is.

## The scope's range base

**The range base.** Applies to every range of a scope's own work: review's range, the doc pass, run handoff's `BASE`,
resume's cross-check, and ship's `deployment.md` diff, each `<range-base>..<branch>`. The range base is the newer of
two candidates: `merge-base(<base>, <branch>)`, and the tip the base step recorded in the `**Base:**` header
(`run-state.md`'s `## The ledger`) where that record resolves to a commit and is an ancestor of `<branch>`. The newer
candidate is the one the other is an ancestor of.

- **No usable record, or two candidates where neither holds the other** → the range base is `merge-base(<base>,
  <branch>)`.
- **The known limit:** when the local `<base>` holds commits never pushed and a merge brought it into `<branch>` (ship
  §4 or the degraded path) while a tip is on record, the candidates are incomparable, and the recorded tip's remote
  commits can enter the range.

**Compute it with the verb, never by hand.** Applies to a live scope run. Run `node
"${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" base resolve --branch <branch> --base <base> --root <run-root>`. An ad-hoc
range with no run root has no record, so `merge-base(<base>, <branch>)` is its base.

**The base ref.** Applies to every `<base>` of this section. It is the branch `refs/heads/<base>` and never a tag of
that name. A `<base>` with a remote's prefix takes `scope-branch.md`'s **A remote's prefix** instead.

**Containment is another question.** Applies to a caller asking whether the branch's work is in `<base>`. Ask
`scope.js contained`, per `scope-branch.md`'s `## Containment`.

## Unattended

**The token.** Applies to `--unattended` in a command's arguments. It means nobody is watching this invocation.
An **Unattended run** is one chain-command invocation that carries it. Whoever invokes a chain command
passes it, and it is an argument, never a run-root field. The next command a maintainer types after an interrupted
unattended run asks its questions as usual.

**Where it ends.** Applies to an unattended run. It ends at `/superdev:submit-pr` unless `scope.js afk consent <scope> --session <session id>` prints `consent` for its scope: submit-pr then starts `/superdev:ship <scope> --unattended`, and ship, verify-ship, and wrap-up run unattended. Every other unattended start, a typed one, one from an external loop, or one after an afk crash, ends at submit-pr.

**Take it out before parsing anything else.** Applies to every command that accepts the token. The token is never part
of the range, the area path, or the scope slug a command resolves from its remaining arguments.

**No question and no interview.** Applies to a command carrying the token, at each stop where it would ask a question
or start an interview command (such as `/superdev:setup` or `/superdev:plan`).

- **A standing answer is written at that stop** → take it. Each stop states its own, next to the question it replaces.
- **No standing answer is written** → **block**, and stop.

**Blocking.** Applies to every block.

1. Move the slice, where one is in play, and the scope anchor to `blocked`, per the status map in
   `docs/agents/issue-tracker.md`.
2. Comment on the anchor, worded as `neutral-text.md`'s `## The rule` states: the stop reached, why the run stopped,
   and what the operator does next. A store with no comment concept records the same text in the anchor's body. **A
   block at the denial cap** quotes the refusal in that comment and says that the operator resets the count of refused
   dispatches once the cause is fixed. The run's report names the call, `scope.js degraded reset-denials`
   (`scope-findings.md`'s `## Degraded passes`).
3. A command whose step stands runs `scope.js step block` before the stop, per `run-state.md`'s `## The ledger`. A ship that afk consent started runs `scope.js step clear` instead, so carried consent never stands after its refusal.
4. Hand the run over and publish its run state, where `scope-branch.md`'s `## The handover` names the step, in its **The
   order at a step's end**. A step agent leaves both to the main loop.
5. Stop, leaving the scope branch standing and unshipped.

Both store writes are best-effort: a failed write is logged, and the block still holds.

**Without the token nothing changes.** Applies to every command run without `--unattended` or `--conducted`. It asks exactly what it
asks attended, in the same words.

## Conducted

**The token.** Applies to `--conducted` in a command's arguments, which the conductor passes to every chain command
it starts. A **Conducted run** is one chain-command invocation that carries it. Take it out of `$ARGUMENTS`
before parsing anything else, as `## Unattended` does for its token, and keep it out of the range, the area path, and
the scope slug. `--conducted` together with `--unattended` is refused before any write, naming both tokens.
`/superdev:setup` and `/superdev:plan` take no `--conducted`.

**A conducted command runs every rule of `## Unattended`.** Applies to a command carrying the token. It takes each
standing answer that section's stops write, and it makes a relayed stop at each point where that section blocks.

**The relayed stop.** Applies to every point where a conducted command would block. A **Relayed stop** ends the session
at a question, which the conductor puts to the operator before it resumes that session with the answer. Run these steps
instead of `## Unattended`'s **Blocking**, in this order:

1. A command whose step stands runs `scope.js step block` before the stop, per `run-state.md`'s `## The ledger`.
2. Write no blocked status and no block comment to the slice store. The slice and the scope anchor keep
   their status.
3. Hand the run over and publish its run state, as `## Unattended`'s **Blocking** step 4 states.
4. Print `conducted: question <one-line question>` as the session's last line, naming what the operator must decide,
   and stop. The scope branch stays standing and unshipped.

**An outside wait.** Applies to a conducted command that waits on anything outside the run: a lock, another session, or a
test bed. It makes a relayed stop whose question names what it waits on. A bounded wait through `scope.js ci --wait` is no
outside wait: the command completes it inside its own step and asks nothing.

**Every question relays.** Applies to every question or confirmation a conducted command would put to the operator, in
prose, through a card, or in any other form, an `**Unresolved:**` item that needs the operator's decision included. Put
it as a relayed stop, its `conducted: question …` line naming it, and end a `conducted: completed <stage>` session with no
question in its result.

**A hook-changed call.** Applies to a conducted command's call that auto mode denies with a reason saying "a hook
changed this call's input". Follow `delegation.md`'s **A hook-changed call**. A second denial of the same call is a
relayed stop whose question names the hook.

**The marker lines.** Applies to the last line a conducted session prints, which the conductor's `scope.js conduct
classify` reads:

- `conducted: question <one-line question>` ends a relayed stop.
- `conducted: ship-question <question>` ends submit-pr's relayed ship question, naming the scope, the repository's
  component, and the pull request. Only the operator's yes to it, typed in the conductor for that repository, starts
  `/superdev:ship <scope> --conducted`, and submit-pr's resume starts it. The same holds for the ship question a review or
  document pass at `submitted` or the ship step itself raises. A conducted submit-pr's ship question
  replaces the attended one and the unattended **No ship question**. It is the one relayed stop that offers a merge, and
  carried consent starts no conducted ship.
- `conducted: waiting` ends a wait on a sibling repository's blocker or on a gate.
- `conducted: completed <stage>` ends the last conducted command of a chain, `<stage>` being the ledger stage the
  command leaves. A resumed submit-pr whose ship answer is not a yes prints `conducted: completed submitted`.
- `conducted: stopped` ends a stop the operator ordered (**A stop**).

**A stop.** Applies to a conducted controller whose Agent, SendMessage, Edit, Write, or NotebookEdit call is denied
with the operator's stop reason, which the conductor's `scope.js conduct steer … stop` set in force.
The stop denies every call of a step agent and of every worker beneath it at once, and lets the main loop's Bash calls
pass whatever their text. Close the step as a relayed stop closes it, in its steps 1 and 2, and print
`conducted: stopped` as the session's last line. Write no blocked status and no store comment. A review's
reviewed tip and review log stay as they stand. Tick no criterion and record no review from the partial report
of a subagent the stop denied. Run no `wip commit`, `push`, `handover`, `abandon`, `discard`, or `publish`: the stop closes
the step and does nothing else. Print the line `scope-branch.md`'s **No handover** states above the last line. No
process signal, stdin write, or cross-session message carries a stop: the hook's denials are all of it. The anchor's `## Run state` stays as it was until the resumed session's exit publishes.

**The run lock.** Applies to every conducted command, at its lock write or its lock refresh alike. It writes the
content as `conducted <session id>`, the session id its command's `--conducted` concept names. A refresh that finds no
lock creates none.

**Resuming.** Applies to a conducted session the conductor resumes, with the operator's answer, `conducted: resync`, or `conducted: continue` as the prompt.

1. Read `<run-root>/run.lock`. A first line other than exactly `conducted <own session id>`, an absent lock included,
   means the run was taken over: make a relayed stop without its steps 1 and 3 saying so, and write nothing.
2. The prompt `conducted: resync` asks for the anchor sync alone: run it per `dod-ticks.md`'s `## Pairing dod.md with
   the anchor`, then print `conducted: completed <stage>`.
3. The prompt `conducted: continue` follows a `conducted: waiting` end, a `conducted: stopped` end the operator
   chose to resume, or a `failed` or `limited` end of the session. It is no operator answer and never counts as an
   attended operator decision: after a wait, re-weigh what the command waited on, continue where it can, and otherwise
   end `conducted: waiting` again. After a stop, a `failed` end, or a `limited` end, reopen the step the ledger records
   and continue from the ledger's state.
4. Any other prompt is the operator's answer: continue from it, taken verbatim, reopen the step the stop blocked, and
   run no run-lock entry check (`## The run lock`'s **Implement's liveness check**). The answer counts as the
   operator's own attended decision (`dod-ticks.md`'s `## The note rule`).

**An interview command.** Applies to a conducted command that would start `/superdev:setup` or `/superdev:plan`, ship's
repair route included. Make a relayed stop whose question names the command to run in that checkout, and start
nothing.

**A relay wait.** Applies to the operator reading a conducted run. A relay wait longer than an hour leaves the run lock
stale, so an implement typed in that checkout can take the run over. `/superdev:status` shows a run at a relayed stop
as in flight, because the stop writes no blocked status to the store.

**Denials.** Applies to a denied dispatch. `scope.js denial <pass> --conducted --root <run-root>` prints `relay`
wherever `--unattended` prints a `block …` verdict, and a reader turns `relay` into a relayed stop.

## Verification ceiling

**Verifying a Definition-of-Done criterion observes.** Applies to every criterion. Verifying it changes no system
outside the repository. An app instance a verify skill starts for one checkout, with the state that instance alone
owns, counts as inside; state shared with the main checkout or with a third-party service counts as outside
(`verify-skill.md`). A criterion that needs a deploy, a migration, or any other outward-facing change to
verify stays in the Definition of Done, unticked, with a note naming what it needs, for `/superdev:verify-ship` to
observe after the deploy.

## The stage never moves backwards

**The rank rule.** Applies to every write of the ledger's `**Stage:**` line: run init (`stage set implementing`, on a
`planned` ledger), `/superdev:review`, `/superdev:document`, run handoff (`merged`), `/superdev:submit-pr` (`submitted`), `/superdev:ship` (`shipped`), and `/superdev:wrap-up`
(`closed`), each through `scope.js stage set`. **A stage write never undoes completed work.** `stage set` enforces every
rule of this section in code and refuses a write that breaks one.

- `shipped` stops `/superdev:ship` from merging a second time, and no later command overwrites it with an earlier
  stage. `shipped` is not terminal.
- `closed` is the terminal stage: nothing outranks it, `stage set` refuses any move out of it, and
  `hooks/scope-prune.js` reaps only a run root that reads it.
- `submitted` is an ordinary in-flight stage. `/superdev:submit-pr`'s own stage gate keeps a second run from opening a
  second pull request.
- `documented` is not terminal: `documented → submitted → shipped` is the chain's last move.

**The sanctioned move.** Applies to `/superdev:review` when its fix loop landed commits on a `documented-unreviewed`
run. It writes `reviewed` over `documented-unreviewed`. `reviewed` is the value that gets the doc pass run again.

**The backward move.** Applies to `scope.js revise apply`, the last write of a plan revision. It is the one move
to an earlier stage. A run at `implementing`, `merged`, `reviewed`, `documented-unreviewed`, or `documented` reads
`implementing` afterwards, and a `planned` run stays `planned`. The same write ends the records that judged the old plan:
`**Step:**`, `**Docs:**`, `**Reviewed:**`, `**Covered:**`, `**Suite:**`, `**Rerun:**`, `**Failed:**`, and `**Waived:**`.

**A standing revision.** Applies while the ledger holds `**Revision:**`. Every stage move is refused, and so are `init`,
`open`, `merge`, `step set` for `implement`, `review`, `document`, `submit`, and `ship`, and each write of a verdict onto
the anchor (`dod-ticks.md`'s **An older plan**). Each refusal names `/superdev:plan` and Revise.

- **At the start of a step** → before any write, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" get revision --root
  <run-root>`, after `run-state.md`'s `## Following a run another machine moved on`. `absent` lets the step go on. A
  printed time stops it: say that the plan revision begun at that time is unfinished, and name `/superdev:plan <anchor
  reference>` with **Revise** as what finishes it, on the machine that holds it, or on this one where that machine is
  lost. Nothing is built, reviewed, documented, submitted, or shipped until then.
- **The verb's own refusal**, where a revision began after that read → relay it, and stop the same way.
- **The stop** writes nothing to the run and publishes nothing, because the revision's session holds the run.
  **`--unattended` → block**, per `## Unattended`; **`--conducted` → relayed stop**, per `## Conducted`. Each names that
  command, and starts no revision itself: a revision is an attended operator's.

**A plan that needs a revision.** Applies to every stop that names a wrong cut: a slice whose specification is wrong, too
large, or missing a part. Name `/superdev:plan <anchor reference>` with **Revise** beside the hand-over to the human, on
an attended stop, a block, and a relayed stop alike.
