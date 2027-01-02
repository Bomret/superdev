# Glossary: superdev domain language

## Core concepts

**Epic**: the slice-store container for a multi-slice feature. A single issue that groups all the feature's slices and holds the source text for the global DoD. An epic is optional. A single-slice feature has no epic, and that slice's `acceptance` becomes the DoD directly.
_Avoid: "feature issue", "parent issue", "the DoD" (the epic holds and sources the DoD's text, while `.superdev/scopes/<scope>/dod.md` is the concrete DoD itself)_

**Slice**: a vertical tracer bullet, a narrow but complete path through every layer (specification, then implementation, then test), independently green, and demoable or verifiable on its own. Each slice carries test-applicability (behavior, mechanical, or docs), a specification, acceptance criteria, and explicit dependencies on other slices.
_Avoid: "story", "task", "sub-issue", "chunk". GitHub's **sub-issue** is a different sense: the tracker's parent-child relation, which the GitHub slice store uses to link a slice to its epic (ADR 0011), not a synonym for the slice itself_

**Expand–contract**: the slicing sequence for a wide refactor, one mechanical change whose blast radius fans across the codebase. An expand slice adds the new form beside the old, migrate slices move call sites over in batches, and a contract slice deletes the old form once no caller remains. Each slice stays independently green. Only when even the batches cannot does the epic name an **Integration branch** (ADR 0033).
_Avoid: "big-bang refactor" (the thing this sequence replaces), "parallel change" (Fowler's synonym, and one name is enough)_

**Integration branch**: the `integration/<scope>` branch a wide refactor's slices merge into when its batches cannot stay green alone, named by the epic's `## Integration branch` section. Green is promised at one node. The branch keeps the scope branch green while batches that cannot stay green alone are in flight. The final integrate-and-verify slice merges it into the scope branch, and the full-suite evidence `/superdev:ship` takes verifies that merge (ADR 0033, ADR 0155, ADR 0175, ADR 0255).
_Avoid: "staging branch" (a deploy-pipeline term), "scope branch" (the branch the integration branch merges into)_

**Tier** (execution): the routing decision for a run, `lite` or `full`. The controller judges it from the size and the risk of all the run's slices. The ledger records it with its reason (ADR 0375). In a `lite` run the controller builds every slice itself. In a `full` run the controller builds each **Tiny slice** itself and dispatches every other slice. A tier that is missing or cannot be read is `unknown`. A **Plan revision** that added, edited, or dropped a slice marks the record `unjudged`, which reads as `unknown`. The next implement start then judges the tier again. Each tier's linear procedure is read from its **execution playbook** (see _Separation of concerns_).
_Avoid: "mode", "strategy", "level", "route", "path"_

**Recommended tier**: the tier `slice-readiness-reviewer` advises for a plan, with its reason, which the plan saves on the scope anchor. The controller can depart from it in either direction (ADR 0375).
_Avoid: "expected tier", "planned tier" (the run's tier is judged later)_

**Move up**: a `lite` run's change to the `full` tier between two slices, recorded before the first slicetree (ADR 0375).
_Avoid: "escalation" (a stop that goes to a human), "upgrade" (the plugin's update)_

**Scope**: a feature's scope branch and all its run artifacts (the `.superdev/scopes/<scope>/` directory, holding the DoD, the ledger, progress logs, and the scopetree or slicetrees). Scope is the namespace that lets multiple features' runs execute in parallel without colliding. `.superdev/` also holds non-scope areas nested outside `scopes/`, for example `.superdev/brainstorm/`. `/superdev:status` takes run roots from `.superdev/scopes/*/` alone, so a sibling area can never be mistaken for one. It also reads the pre-run locks in `.superdev/locks/`, which belong to no run root.
_Avoid: "run", "branch", "feature branch" (too generic)_

**Scope branch**: the `<type>/<scope>` branch a feature's work lands on, named by its **Scope name**. `/superdev:plan`, or the setup of an **Inline run**, cuts it into the scopetree, and every slice merges into it (ADR 0079, ADR 0369). The ledger's `**Branch:**` line records it, and a reader resolves it from there rather than rebuilding the name. No superdev command commits to the base branch in its place (INV-0001).
_Avoid: "feature branch", "work branch"_

**Base branch**: the branch a scope branch is cut from and its pull request targets, named in `docs/agents/code-management.md`. Containment is tested against it, except by `hooks/scope-prune.js`, which tests against `HEAD`.
_Avoid: "default branch" (git's own term, which the configuration may differ from), "trunk", "main" (one repository's value)_

**Range base**: the commit a scope's own range starts from: the newer of `merge-base(<base branch>, <scope branch>)` and the remote base tip the base step recorded in the ledger, when that tip is an ancestor of the scope branch. `scope.js base resolve` computes it, and `references/scope-mode.md`'s `## The scope's range base` states the rule.
_Avoid: "merge base" (git's own term for one of the two candidates), "base commit"_

**Numbering collision**: an ADR number in one ADR directory, or an invariant id, that a scope branch adds and the base branch already holds. It is found by comparing numbers, whether or not git reports a conflict. The base step moves the scope's number, and `/superdev:ship` stops on one (ADR 0126).
_Avoid: "duplicate ADR" (what a collision becomes once it lands), "number conflict" (a git conflict is neither required nor sufficient)_

**Scope anchor**: a feature's root, the single record — the epic issue, or that feature's lone slice issue — that carries its scope-level status signal for a run. How a given store expresses this is stated in that store's own `## Scope anchor` section, which specialises `plan-contract.md` → *Scope anchor*, never assumed by a command (ADR 0017). Its store reference is the feature's identity: the name every chain command takes (ADR 0332).
_Avoid: "epic" (only an epic-bearing feature has one, and the anchor role also falls to a lone slice)_

**Release**: the human agreement that a written plan may be built, carried as a durable signal on the scope anchor. Its consumers are `/plan`, which asks which one it is doing, `/implement`, which asks for confirmation before building an unreleased feature, and `/status`, whose backlog survey groups an anchor carrying no release signal as `unreleased`. How a given store expresses it is stated in that store's own `## Release` section, which specialises `plan-contract.md` → *Release* (ADR 0034).
_Avoid: "ready" (that is the `todo` lifecycle state, consumed the moment work starts), "approved" (unused elsewhere)_

**Run root**: the part of `.superdev/scopes/<scope>/` that stays in the repository's main working tree, at both tiers. It holds `dod.md`, `ledger.md`, `run.lock`, and, on the full tier and on a resumed run of either tier, `interfaces.md` (the cross-slice interface record). It holds `findings.json`, the **Review log**, once a `scope.js findings` verb wrote it. It holds `pushed-tips.json` once a handover, a push, or a fetch recorded a tip of a run branch in it. `doc-notes.md` exists only when a run left notes, and `follow-ups.md` only when it met a harmless finding after its closing batch. `scope.js root <scope>` resolves its absolute path from any cwd — the invoking checkout, a scopetree, or a slicetree of the same repository (ADR 0080). Never moves into a scopetree or slicetree, so it survives their removal as the post-mortem trail and lets `/status` enumerate runs without touching either.
_Avoid: "run directory", "scope dir" (too generic, because this is the main-worktree-resident subset, not the whole `.superdev/scopes/<scope>/` namespace)_

**Definition of Done (DoD)**: the checkable acceptance criteria for the whole feature, sourced from the epic if one exists, or from the lone slice's `acceptance` if not. `.superdev/scopes/<scope>/dod.md` is the concrete verification plan that gates the final-reviewer and PR. A controller ticks it while the run works, from an implementer's report (`references/dod-ticks.md`, ADR 0091).
_Avoid: "requirements", "specification", "checklist" (DoD is the integrated checklist)_

**Verification ceiling**: the bound on what a chain surface may do to verify a Definition-of-Done criterion. Verification observes, and changes no system outside the repository. `references/scope-mode.md` states it once, and every surface that verifies a criterion carries it, each taking the action its own role allows: `implementer` gets no increment for a criterion needing a deploy, a migration, or any other outward-facing change, and reports it as needing verification after merge; `final-reviewer` reports such a criterion as unverifiable on the branch, needing verification after merge. The prose that dispatches `implementer` and `final-reviewer` carries the same clause (ADR 0084, INV-0006). `/superdev:submit-pr` verifies nothing: it copies a criterion review or document already left unticked with a `ceiling:` note into the pull request as a post-merge checklist (ADR 0091). `/superdev:verify-ship` verifies after the merge: it observes the deployed system read-only, and runs no deploy target's command (ADR 0106).
_Avoid: "ceiling note" (that is `final-reviewer`'s advisory observation about shallow work, an unrelated term), "read-only" (a verification may write inside the repository), "dry run" (that names a mode of the outward-facing action this bound forbids outright)_

**Append mode**: re-running `/superdev:plan` on a feature that already has slices, which creates only the new records and never edits, closes, or renumbers a merged one (ADR 0004). It amends the epic's Definition of Done in place, so it is available only at `planned`, before any slice has run. A run root from `implementing` through `documented`, and a feature whose anchor has shipped, both refuse. Amending in place there would mix criteria verified against a merged pull request with criteria nobody has verified (ADR 0083, INV-0004). A run root from `implementing` through `documented` takes a **Plan revision** or a new feature instead, and a shipped feature takes a new feature alone. The new feature is tied back through the anchor dependency.

**Plan revision**: a change to the plan of a feature that is not submitted yet, a started run included. It edits, adds, and drops slices and changes Definition-of-Done criteria, and leaves every merged slice's record as it is (ADR 0356). One that adds, edits, or drops a slice marks a recorded **Tier** `unjudged` (ADR 0375). Append mode adds records to a `planned` feature.
_Avoid: "re-plan" (names planning a feature again from nothing), "re-slice" (names the slices alone, and a revision also changes criteria), "amend" (the epic's edit in append mode)_

**Ledger**: the per-scope recovery map. It tracks the run's stage, the **Step** a command has started, the scope branch, each slice's status (todo, then in-progress, then in-review, then merged), its commit range when merged, and the mapping between slice id and issue key. Run init writes the branch as the ledger's `**Branch:**` line once, because a slug alone never names the branch. `.superdev/scopes/<scope>/ledger.md` is the authoritative state during a run, and after a compaction or a resume.
_Avoid: "log", "status file", "tracker"_

**Published snapshot**: the copy of a run's ledger that the scope anchor carries as a `## Run state` section. On a Jira anchor a repository with a **Repository component** carries it under `Run state (<component>)`, so each repository on a **Shared anchor** has its own (ADR 0368). A command that wrote the ledger writes the copy at its end, and `/superdev:implement` also writes it at its entry and at a **Move up** (ADR 0375). The ledger stays authoritative and the snapshot is a mirror, so a run whose publish fails is unaffected. A **Plan revision** is the exception: it writes to the store only once its publish has landed. Where it creates the epic of a single-slice feature, the epic and the former lone slice both carry the copy until it has ended (ADR 0356). One case reads it over a local ledger: a machine whose run is older than the remote takes the snapshot, and only where it holds no work of its own (ADR 0354). It is what lets a run's record outlive `scope-prune`'s reap, a run resume on another machine, and a run's progress be read without a terminal (ADR 0042). Where it lives on a given backend is stated in that store's own `## Run state` section, which specialises `plan-contract.md` → *Run state*.
_Avoid: "remote ledger" (it carries no authority over control flow), "sync", "backup"_

**Adopt**: rebuilding a run root from the anchor's published snapshot, where no local ledger exists. Run init adopts a snapshot whose stage is neither `shipped` nor `closed`, writes `dod.md` from the anchor as it does for any run, and reports the run kind `resumed`. A command that needs a `shipped` original's run root adopts a `shipped` snapshot through `scope.js adopt --shipped`, which refuses every other stage (`shipped-run.md`'s `## Adopting a shipped original`, ADR 0124). A machine with an older local ledger takes the snapshot through `scope.js follow --apply`, which keeps the old ledger beside the new one (ADR 0354). `scope.js adopt` reads a whole anchor body and extracts the section itself (ADR 0042). An adopted run root records the adopt: its doc pass restart reads as spent, and no pass recorded before the adopt counts as test evidence (ADR 0353).
_Avoid: "restore", "pull", "import", "clone"_

**Abandon**: dropping a target before it ships, through `/superdev:abandon`. A target is a local intent file, an intent record, a triage record or **Plain issue**, or a run from `planned` through `submitted`. Abandoning a triage record or a plain issue closes that record alone (ADR 0351). Abandoning a run closes its pull request and its records as abandoned. It also deletes its branches, local and remote, its worktrees, and its run root. The deletion waits for the operator's one confirm of the inventory (ADR 0288).
_Avoid: "discard" (that removes only a `planned` run's run files), "cancel", "archive" (nothing is kept)_

**Stage**: how far a scope has moved through the chain (`/implement`, then `/review`, then `/document`, then `/submit-pr`) and past it, recorded as the ledger's `**Stage:**` line and naming the last completed step: `planned`, `implementing`, `merged`, `reviewed`, `documented` (or `documented-unreviewed` when `/document` ran before `/review` did), `submitted`, `shipped`, `closed`. `planned` is the one stage that precedes the chain rather than naming a step within it: `/superdev:plan` or an **Inline run**'s setup wrote the ledger and cut the scope branch and scopetree, and no slice has run in the chain yet (ADR 0079) — `/superdev:implement`'s run init moves the stage forward out of it, and no later write ever moves it back to `planned`. At an inline run's `planned` its one slice is already built (ADR 0369). A **Plan revision** makes the one backward move: it sets a run past `implementing` back to `implementing` (ADR 0356). `submitted` means `/superdev:submit-pr` finished. It opened the pull request, or left that to the operator under the `push-only` posture or with a compare URL. The chain goes on to `/superdev:ship` only on a merge consent. `shipped` means the pull request is merged: `/superdev:ship` merged it, or adopted a merge someone made by hand (ADR 0096). The anchor stays open at `shipped` until `/superdev:wrap-up`, and `/superdev:verify-ship` first settles any criterion only a deployed system can show (ADR 0116). `closed` is terminal: `/superdev:wrap-up` closed the anchor and removed the run's scaffolding (ADR 0106). A ledger an older version left at `shipped` records only an opened pull request, and `/superdev:ship` reads such a run from the host. Distinct from a slice's status, which tracks one slice through the DAG (ADR 0013), and from the **Step**, which names a step started and not yet completed.
_Avoid: "phase" (that names a step within a playbook's procedure, as in run init or run handoff), "state", "step"_

**Step**: the chain step a scope has started and not yet completed, recorded as the ledger's `**Step:**` line: `plan`, `implement`, `review`, `document`, `submit`, `ship`, `verify-ship`, or `wrap-up`. The command writes it as the step starts, and each write is traced, also when the step already stands (ADR 0147). A stage write clears it, and a step that completes with no stage write clears it itself, so a step that stops keeps it and records the stop with `step block`, a trace line that leaves the ledger unchanged (ADR 0147). A slice's own step is its status. Every invocation of a chain command writes its step, so each `/superdev:review` invocation writes one, which marks the start of its **3-strike fix loop** (ADR 0140). _Avoid_: phase, current stage.

**Degraded pass**: a step of the chain that did not get the assurance the chain promises: a dispatch the permission classifier denied, or a pass that could not reach what it needed. What each command does about one, attended and unattended, and the `**Degraded:**` ledger entry that carries it to `/superdev:submit-pr` and `/superdev:status`, live in `references/scope-findings.md`'s `## Degraded passes` section (ADR 0018). A denied **verification dispatch** stops an unattended run only where the controller authored what that pass verifies, and the entry quotes the classifier's refusal (ADR 0039). An unattended run also stops at the cap `references/scope-findings.md`'s `## Degraded passes` section states, whoever authored the work. The count comes from its own ledger's `denied: ` bullets, so the stop stays inside superdev rather than reaching the platform's own three-denial kill (ADR 0041). A **denial reset** returns that budget once a human has addressed the cause: it counts from the last reset marker, so every recorded denial survives and the pull request shows the reset and its reason (ADR 0044).
_Avoid: "failure" (the code under review did not fail. The chain's own assurance came up short, and an **Unresolved defect** is that other thing), "warning" (too generic)_

**Unresolved defect**: a defect the run found in the code and left standing, recorded as the ledger's `**Unresolved:**` line and written only where the run gives up. A defect found and then fixed leaves no trace. `references/scope-findings.md`'s `## Unresolved defects` section owns the record and what `/superdev:submit-pr` and `/superdev:status` do with it (ADR 0026). Distinct from a **Degraded pass**, which says how much of the chain ran rather than whether the branch is sound.
_Avoid: "degraded pass" (that names the chain's shortfall, not the code's), "blocked" (a blocked slice carries its own status in the ledger's slice table)_

**Scope checkout**: the working tree holding the scope branch, which every command after `/implement` finds from disk. It is the scopetree, `.superdev/scopes/<scope>/scopetree`, at both tiers (ADR 0045); the invoking checkout is never switched onto the scope branch. Where a chained command's fix commits and documentation commits land.
_Avoid: "the checkout" unqualified (the invoking checkout is a different thing)_

**Containment**: the property that base already holds a scope branch's work, so merging that branch into base would change nothing. It is what every surface asking "has this branch reached base" actually means, and it is tested on content — `git merge-tree --write-tree <base> <branch>` yielding base's own tree — never on ancestry, which a squash-merge destroys by rewriting the branch's commits (ADR 0053). A not-contained verdict against a local base is provisional. The test fetches the base branch from the remote and retests against the commit the remote's branch names. A squash-merge the clone has not pulled therefore reads contained (ADR 0065). Where that comparison conflicts — a base that edits the branch's files after taking its work — a second tier asks the neighbouring question, whether base's history took the patch: the patch id of the branch's cumulative diff from the fork point, looked for among the commits base gained since (ADR 0082). Where no patch id matches, a third tier runs the tree comparison against each commit base gained since the fork point that touches the branch's paths, which reads a squash-merge onto a moved base contained (ADR 0248). Every path that cannot answer answers not contained (INV-0003). `references/scope-branch.md`'s `## Containment` states the test once, and `plugin/lib/containment.js` implements it behind `scope.js contained`. `hooks/scope-prune.js` mirrors the tree comparison and takes the two history tiers from that module, with `HEAD` as its base and no fetch. Contained and **gone** are the two ways a scope's work is finished with.
_Avoid: "merged" (the host's action, which containment is the local evidence for), "ancestry", "reachable" (the proxy this replaces)_

**Run kind**: which of two things a `/superdev:implement` run is, computed by run init and read by both execution playbooks to decide what the branch step does. **`fresh`** means a ledger this run wrote, including one written after rotating a closed ledger aside for a new feature reusing a retired label: cut the scope branch from base, or, where the name is taken because a squash-merging host left the branch standing, reuse it when base already contains it and stop when it does not (ADR 0072, ADR 0083). **`resumed`** means a live ledger, held locally or adopted from the anchor's published snapshot, a `planned` one included. It cuts nothing: on a machine that adopted the run, `scope.js fetch-run` first brings the scope branch, the integration branch, and each slice branch from the remote (ADR 0354). It then reattaches the scopetree to it, recreating that scopetree where it is absent (ADR 0042, ADR 0045). One determination, made once, read in three places (ADR 0028).
_Avoid: "re-run" (covers a fresh run over a retired label and a resumed run alike, and they take opposite branch actions), "re-cut" (a run reusing a contained branch re-points it rather than cutting a new one)_

**Push mode**: how `scope.js push` (run by `/superdev:plan`, for the scope branch alone) or a **Handover push** puts a scope or integration branch on the remote, decided from the remote tip (ADR 0167, INV-0169). A plain push runs when the remote holds no such branch, or when its tip is an ancestor of the local tip. A lease push names that exact remote tip, and runs when base has the tip in its history. It also runs when the run's record says this machine pushed or built on the tip and the containment test proves base holds its content. No push runs otherwise, and none puts back a branch the remote held and holds no more, unless this machine deleted it. A refused or failed push is reported in the output of the command that made it and changes neither the ledger nor the published snapshot.
_Avoid: "force push" (a push mode never uses a bare force)._

**Handover push**: the push the main session makes at a point where another machine could take the run over. Such a point is an implementer's return, a landed slice, or an attended question of a review or document step. The end or stop of implement, or of such a step, is one too. The push covers the scope branch, every open slice branch, and the integration branch of one run (ADR 0354).
_Avoid: "sync" (it moves commits one way), "backup" (the pushed branches are the ones a resume continues), "run handoff" (implement's closing act)_

**Scope mode**: the shared rule `/superdev:review`, `/superdev:document`, `/superdev:submit-pr`, and `/superdev:ship` each read from `references/scope-mode.md` at runtime: what makes a range or scope slug a live run, how to find the scope checkout from disk for either tier, the refresh-not-create rule for the run lock, and the never-moves-backwards rule for the ledger's stage (ADR 0013). Each command keeps only what is specific to it beyond the shared rule.
_Avoid: "chain mode" (the chain runs from brainstorm through wrap-up. Scope mode is the rule that review, document, submit-pr, and ship read), "review mode" (that names `/superdev:review`'s own split between an ad-hoc range and a scope, one level down)_

**Candidate set**: what a command invoked with no argument chooses among, named by that command and resolved through the one cascade `references/scope-mode.md`'s `## Resolving an empty argument` section states — exactly one candidate is used, several are listed with their stage and put to the operator, and none is reported with what exists instead (ADR 0078). Each command's own document names its set. `/superdev:review` puts two local rules ahead of the cascade, because a dirty working tree and a branch ahead of base are each a subject of their own, and one step after it: where the cascade finds no candidate, review reads standing code of the whole repository and lists every run root with its stage (ADR 0165). It resolves a path argument that names the checkout's top level exactly as no argument. A command whose empty-argument resolution lives in a script refuses and lists rather than asking, since a script cannot put a question — `plugin/scripts/publish-kb.js` is the one.
_Avoid: "default" (the cascade picks nothing when the set is not a singleton, where a default would), "the only run" (names the singleton branch, not the set every branch reads)_

**Slicetree**: an isolated filesystem checkout used to keep one slice's branch work off every other slice and off the invoking checkout. The full tier gives each slice its own (`.superdev/scopes/<scope>/slicetrees/<id>/`, plural), merged into the shared **Scopetree** (defined below) once the slice is reviewed and green. The lite tier has none: it implements every slice inline in the single scopetree instead. Both nest under the git-ignored `.superdev/scopes/<scope>/`.
_Avoid: "worktree" unqualified (ambiguous with git's own generic term and with a scopetree), "branch", "workspace", "checkout"_

**Invoking checkout**: the working tree the user runs superdev from (their clone, usually on main). Neither tier's execution playbook switches it onto the scope branch (ADR 0045): each cuts or reuses the scope branch into the scopetree instead, running the `git worktree add`/`remove` calls themselves from here, exactly as any such call does.
_Avoid: "main checkout", "user branch", "current tree"_

**Scopetree**: the dedicated checkout a run cuts its scope branch into, at both tiers (`.superdev/scopes/<scope>/scopetree/`, ADR 0045) — a lite run implements inline there directly, a full run merges each slice into it from that slice's own slicetree. Isolates the run from the invoking checkout and from other sessions. The run root (the DoD and the ledger) stays in the repository's main working tree, not here, so it survives scopetree removal (ADR 0080).
_Avoid: "worktree" unqualified, "scratch checkout", "session workspace"_

**Run lock**: the `.superdev/scopes/<scope>/run.lock` file that `/superdev:plan` and `/superdev:implement` each read to keep a second session out of one run, at both tiers (ADR 0045, ADR 0227). A lock that names a **Lock holder** (below) is live exactly while that holder's session is listed, whatever its mtime. Otherwise its mtime marks the run as live, so every command in the chain touches it and the lock spans the whole run rather than one invocation. Every record `scope.js` writes to the run's trace refreshes the mtime too. Every chain step's `step set` names its session as the lock's holder, so a step whose session runs stays live. A step writes or refreshes the lock before its `step set`, so the write never removes the holder lines. A run with no holder that stops reads as crashed an hour after its last trace record (ADR 0220, ADR 0329). That refresh never creates a lock, never changes its content, and never follows a symlink. A stale lock is reclaimable as a crash resume. `/superdev:implement` entering a run root it did not itself create in this invocation reads the ledger's stage alongside the lock's liveness before its first write into that run: any stage other than `planned`, with a live lock, is a **live implement run** (below), which stops that one caller rather than letting it join silently (INV-0013, ADR 0090). `/superdev:review`, `/superdev:document`, `/superdev:submit-pr`, and `/superdev:ship`'s own ordinary hand-off is not tested this way — each is the chain's single designed entry right after the previous command's own exit, not a case a second, independent invocation reaches — and `/superdev:plan` checks through `scope.js open`, which writes `plan <nonce>` into the lock and stops on a live lock naming another nonce (ADR 0185). Outside `/superdev:plan`, the liveness check reads the lock's mtime and its holder lines, never its first line, and a human reads the content to judge self from another session where the check asks. A conducted implement writes `conducted <session id>` and any other implement writes `implement <nonce>`, which never begins with `conducted`; a conducted session resuming reads the first line as identity, and a first line other than exactly `conducted <own session id>` means the run was taken over (`scope-mode.md`, `## Conducted`).
_Avoid: "lockfile" (that names a dependency-manifest file elsewhere), "mutex" (too implementation-generic), "heartbeat" (names the refresh mechanic, not the file), "session lock" (the lock marks the run as live, not any one session's claim to it)_

**Lock holder**: the session a lock names after its first line, in `key=value` lines: the command, its step, the store record it works on, and the session id. A lock with a holder is live exactly while `claude agents --json` lists that session id. A listing that fails, cannot be read, or lists no session leaves the lock to its mtime and never reads it as gone (ADR 0322, INV-0244). `/superdev:brainstorm` and `/superdev:plan` write a holder from their start, and every chain step's `step set` writes one into the run lock (ADR 0329). `step clear`, `step block`, and a write of a new stage strip it from the run lock, so an ended or blocked step falls back to the mtime. `step clear` and a write of a new stage leave the line `last=<session id>` in its place, which names no holder (ADR 0374). The lock's first line stays as it was, and every nonce match, printed lock text, and confirmation hash reads it alone (INV-0245).
_Avoid: "owner" (the store's assignee is the claim, see **Claim**), "pid" (a holder is a session, never a process)_

**Pre-run lock**: `.superdev/locks/<session>.lock` in the main checkout, a lock with a **Lock holder** that a brainstorm or a plan writes from its start, before any run root exists. One per session, so a session's next brainstorm or plan replaces it. Brainstorm and plan each remove it at every exit. Every `scope.js open` call copies plan's holder and records into the run lock. `/superdev:status` puts the record of a pre-run lock whose holder is listed in `running` (ADR 0322).
_Avoid: "hold", "claim" (a claim is the store's assignee)_

**Live implement run**: a run root whose ledger stage reads past `planned` and whose `run.lock` is live by the rule of **Run lock** above. The term is scoped to `/superdev:implement`'s own entry check alone (INV-0013) and never to `scope-mode.md`'s own `## A live scope run` (the range-resolution sense `/superdev:review` and `/superdev:document` use) or to any other sense of "live" already in this glossary. A `planned` stage with a fresh lock is not a live implement run: `/superdev:plan` writes that lock at its own cut, before any slice has been implemented, and a caller entering it proceeds as the ordinary hand-off to `/superdev:implement`. A run with no lock holder that writes no trace record for over an hour lets its lock go stale while it works, and then falls outside this definition: staleness alone never re-admits a run to liveness, whatever its actual progress (ADR 0220).
_Avoid: "live run" bare, unqualified (this glossary already uses it for `scope-mode.md`'s `## A live scope run`, the range-resolution sense `/superdev:review` and `/superdev:document` read — a different question, asked of different evidence), "active scope" (conflates with the ledger's own `**Stage:**` value, which this term reads alongside the lock rather than replaces), "locked" (the lock exists at every stage past cut; only a live one past `planned` makes the run live)_

**Progress log**: the per-slice running record of what happened: agent dispatches, reviews, fixes, and merge results. `.superdev/scopes/<scope>/reports/<id>/progress.md` is append-only, oldest-first, git-ignored. Exists so a human or a resumed controller can see what unfolded without re-reading slicetree state. It is also `slice-reviewer`'s after-blind-pass input and a re-review's record of earlier findings.
_Avoid: "log", "report", "transcript" (logs are broader, and this is slice-specific narrative)_

**Self-check**: the implementer's walk of its own diff against its slice's `spec` before it reports: each acceptance item, each named edge case, each cited invariant, and on a `behavior` slice the failing test before each change. Each item is `covered` only where the entry quotes what the item or its cited reference demands beside what the work does, `not covered`, or `not observable` where the implementer has no tool to observe it. Its result goes to the progress log, so the slice reviewer reads it only after its blind pass (ADR 0205, ADR 0231).
_Avoid: "self-review" (a review is an independent reader's act)_

**Verify skill**: a repository's own Claude Code skill holding the procedure to start, drive, inspect, and stop its running app, conventionally `.claude/skills/verify/SKILL.md`. `docs/agents/verification.md` names its path or `none`. On a `behavior` slice the implementer reads it by that path and follows it against its own change, and its **Self-check** quotes what it observed. A scope-review fix and the **Closing batch** follow it too when a fix changes behavior, and every follower runs its Stop before its Start. It also serves the operator as `/verify`, replacing the bundled skill of that name (ADR 0277, ADR 0279).
_Avoid: "smoke test" (a test runs under the runner; this drives the app itself), "exerciser" (names the rejected second-grader agent)_

**Run configuration**: the parts of `docs/agents/verification.md` that decide what a test run executes and what a carry trusts: the full command, the `## Prepare command`, the `## Test paths` entries, and the `## Complete selector` command and files, each as `plugin/lib/verification.js` reads it. A **Suite record** carries across a change to `verification.md` only where the run configuration at the recorded commit and at the tip is the same. `## Timing command` and the file's prose are outside it (ADR 0230).

**Run trace**: the run's record of what `scope.js` observed, `<run-root>/trace.jsonl`, one JSON object per line, each naming the slice it belongs to or `scope`. Only `scope.js` writes it, and no hook or agent does. A test run's record holds its outcome, its commit, the directory the command ran in (relative to the tree root, `.` at the root), and the tree hash of the worktree it ran against. The trace also records each run's start, each **Step** write, each merge-consent event, and each start of a **Plan revision**. It records the doc pass's restart claim and the claim of a review ship started. Reviewers read its runs as evidence of what ran, where the **Progress log** is the agents' own account (ADR 0328).
_Avoid: "TDD log", "increment trace", "run log", "transcript" (the transcript is Claude Code's own record, not superdev's)_

**Review cycle**: the position of one slice review among the slice's reviews: 0 for the first, and one more after each fix cycle of the slice, as the controller counts them. A review that was interrupted and retried keeps its number. Cycle n > 0 is the re-review after the n-th fix of the **3-strike fix loop**. Cycle 0 reads the whole slice, and cycle n > 0 reads the n-th fix cycle's range (ADR 0137).

**Observed run**: a test run that `scope.js test` executes itself, so the **Run trace** records the command's own exit status as its outcome, whatever pipe, background, or wrapper the caller puts around the call. A test command run any other way is not one (ADR 0127).
_Avoid: "wrapped run", "recorded run" (every run record is recorded), "traced run"_

**File run**: an **Observed run** of named test files through `scope.js test path`. It is the kind of run a scope's build and fix loops make. The one exception is the full run a fix cycle makes for red evidence that names no failed test file. A **case run** is a file run whose command picks single cases by the runner's own filter, and it backs no whole file (ADR 0358). The other kind is the full command, the first fence of `docs/agents/verification.md` (ADR 0313). A file run over the test files changed since a ref lists them first with `scope.js test files --since <ref>`, and the caller names them in its own runner's form through `scope.js test path --listed <ref> <file>… -- <command>`. The **`--listed` mark** records the run's `since` field, so the carry reads it as naming no file, and a helper on its list never counts as a file a file run named (ADR 0335).
_Avoid: "focused run" (the focused command is gone), "path run", "single-file run"_

**Prepare command**: the one shell command that makes a new worktree of the repository ready to run its tests, such as an install of its dependencies. `docs/agents/verification.md`'s `## Prepare command` section states it, or states `none` when a new worktree needs no preparation. It runs at the root of every worktree superdev creates for a test run: the **Scopetree** at implement start and again at review start, each **Slicetree**, the **Fix worktree**, the **Inline off-ramp**'s worktree, and setup's probe worktree (ADR 0218). `scope.js prepare`
skips it on a tree it already prepared whose every tracked change since is Markdown (ADR 0238).
_Avoid: "setup command" (`/superdev:setup` owns "setup"), "install step" (the command can do more than install)_

**Warrant**: the justification a piece of work carries. It scales rigor (which review gates run), and a dispatcher may weigh it in its **Dispatch sizing**. Derived from a slice's test-applicability and complexity, never a plan field. A `behavior` slice warrants more than a `mechanical` one.
_Avoid: "priority", "estimate", "weight"_

**Warranted cut**: a cut the simplicity lens recommends that the controller accepts. The recommendation comes from `simplicity-reviewer`, the reader of a **One-reader review**, or a slice's first review. The controller accepts a cut only when it meets every condition of `/superdev:review`'s warranted-cut concept. The controller names each declined cut with the condition it fails.

A warranted cut is a **Harmless finding**. A scope run fixes it in the **Closing batch**, and an ad-hoc review fixes it in its **Inline fix**. A **One-reader review** only names its cuts in the report and fixes none of them (ADR 0228, ADR 0361, ADR 0370). Distinct from **Warrant**, the justification that scales a piece of work's cost and rigor.

**Inline fix**: an ad-hoc `/superdev:review`'s fix of its remaining findings, warranted cuts included. It needs one attended yes, and every Critical and Important finding must be **Small work**. It runs only where the subject ends at a commit. One dispatched implementer fixes the whole list on a fresh `review-fix/<short SHA>` branch, cut from the reviewed tip into a **Fix worktree**, and one cycle closes it: one closing run there (INV-0173) and a warm re-review of the fix range. Review merges, pushes, and opens nothing; the operator brings the branch in. `--chained` and `--unattended` make none (ADR 0228, ADR 0346, INV-0031).
_Avoid: "quick fix", "auto-fix"_

**Small work**: work that meets four conditions, whatever its kind. What to do is clear, with no design decision open. It fits one session and one diff the operator can review in one go. It needs no new ADR, invariant, or target-architecture change. One revert undoes it (ADR 0346, INV-0272).
_Avoid: "trivial change" (a small fix can need care), "tiny scope" (a **Tiny slice** is a different rule)_

**Inline off-ramp**: the attended exit `/superdev:brainstorm` and `/superdev:plan` offer when the work is **Small work**: it leaves the superdev chain and runs in the current session, in its own worktree on its own branch. Its work has no slice store record, scope branch, or pull request unless the operator makes it an **Inline run**.
_Avoid: "express path", "quick mode", "skip superdev", "inline tier" (the lite tier still runs the whole chain)_

**Inline run**: the run the **Inline off-ramp**'s successful exit sets up on the operator's yes. It is a single-slice run, and its slice is already built when `/superdev:implement` starts on it (ADR 0369, INV-0206).
_Avoid: "inline handover" (a **Handover push** is a push between machines), "adopted branch" (adopt reads a run from its anchor)_

**Fix worktree**: the worktree an **Inline fix** works in, `.superdev/review-fixes/<short SHA>/` under the main working tree. Review removes it at its end when it is clean, keeps and names it when it is dirty, and keeps the branch either way. A stop before any commit deletes a clean worktree and its branch, and keeps both when the worktree is dirty. It is no run root: no ledger, no run lock, and no run trace (ADR 0228).

**Write probe**: one `Write` of a probe file under the main working tree's `.superdev/`, removed again with Bash, that a command whose run edits under the main working tree makes at its start, before any write to the slice store and any write there other than the **Pre-run lock** and the after-step baseline. A refused probe means the session cannot write there, as in a Claude desktop session isolated in its own worktree: the command stops before any further write, and a command that writes there only on a branch, such as an ad-hoc review's **Inline fix**, drops that branch (ADR 0342).

**Intent**: a rough idea sharpened into something plan-ready: the problem, the **Run goal**, a few candidate directions, the smallest version that reaches the goal, the open questions, the dropped directions, and the load-bearing commitments. Output of `/brainstorm`, input to `/plan`. A brainstorm intent is a draft (`status: draft`) while its interview runs and ready (`status: ready`) after the handoff; `/plan` never seeds from a draft (ADR 0112). A ready intent lives in the slice store as an **Intent record**, and stays a local file only when the store write fails (ADR 0199).
_Avoid: "idea", "requirements", "specification"_

**Intent record**: the slice-store record a ready **Intent** becomes at the handoff of `/brainstorm`,
`/sweep`, or `/review-tests`, or that `/plan` writes for a later **Chain link** — an ordinary issue carrying the store's `intent` label, created unassigned.
It is neither a slice, a scope anchor, nor a **Triage record**: `/plan` seeds from it and closes it, or
keeps it open while part of the intent is still unplanned. How a given store expresses it is stated in that
store's own `## Intent record` section (ADR 0199).
_Avoid: "intent issue", "brainstorm issue" (sweep and review-tests write them too)_

**Finding id**: the stable label `F1`, `F2`, … that `/sweep` and `/review-tests` give each finding they
write into an **Intent**, one sequence per intent, set when the intent is written and never renumbered.
A scope cites it with the **Intent record**'s reference, as `#<record> F<n>`. The comment `/plan` writes
when it settles a record, whether it closes the record or keeps it open, names the finding ids that
scope planned.
_Avoid: "sweep #28", a finding's list position_

**Intent line**: the scope-anchor line `**Intent:** #<n>[, #<n>]` naming the **Intent record**s a plan
seeded the feature from, so a reader reaches the intent from the anchor (ADR 0200).
_Avoid: "source line", "origin link"_

**Run goal**: the milestone one brainstorm and the plan it seeds aim at, one line in the `Intent`. The run builds the smallest end-to-end version that reaches it, a complete if narrow path a user could use. A run goal is not the product's final shape. What the run leaves out, it leaves out for this goal. A later run with another goal may build it. Every cut a run makes carries a **Horizon** relative to its goal.
_Avoid: "MLP", "MVP", "Minimal Lovable Product" (each reads as the product's final shape, and the abbreviations are opaque to an operator), "skateboard"_

**Load-bearing decision**: a decision the plan cannot ship without. Leaving it unresolved means the plan is not decided, not just thin on detail. It triggers `Parked questions` when the interview cannot resolve it, on a multi-slice plan only. On a single-slice plan, an unresolved one signals the plan is not single-slice-simple yet, rather than something to park.
_Avoid: "blocker", "important question" (any open question can be unimportant, and load-bearing means the plan cannot ship without it resolved)_

**Load-bearing commitment**: a principle a discovery or an interview settled that constrains later decisions, carried as a pair — the principle, then the rule it implies. Distinct from a `Load-bearing decision`, which is a question the plan must answer; a commitment is already answered and its risk is being outranked rather than left open. `/brainstorm` names them in the `Intent`; `/plan` converts each into an `Invariant register` entry. Otherwise it names out loud that the commitment constrains nothing, or is an authoring rule this repository has no home for (ADR 0081). A rule that constrains only the build, test, documentation, or release setup goes to that setup's working rules.
_Avoid: "principle" (that is half of one, and the half that loses), "rationale", "guiding principle", "value"_

**Parked questions**: a load-bearing decision that survived `/plan`'s interview still unresolved, written to the epic's `## Parked questions` section. Advisory only: `/implement` never reads it, and nothing gates on it.
_Avoid: "open questions" (that is Intent's pre-interview concept), "blocker", "TODO"_

**Slice graph**: the epic's `## Slice graph` section, a mermaid rendering of the plan's depends-on DAG, written only when the graph's shape defeats a numbered list. For human readers of the epic. Advisory, like `Parked questions`.
_Avoid: "the DAG" (that is the dependency structure itself, which exists whether or not it is drawn), "diagram"_

**Touch map**: the epic's `## Touch map` section, a plain-text file tree marking which slices touch which files, and where slices that run in parallel collide. Evidence for the dependency order, not an instruction: no slice `spec` names file paths, except a **Reference artifact**'s, and no reviewer gates on it.
_Avoid: "file map" (too generic, because the collisions are the point), "impact analysis"_

**Design sketch**: the throwaway HTML page that shows the design `/superdev:brainstorm` and `/superdev:plan` hold while they discuss it. Each asks once whether to keep one, naming it as the picture of what the work adds, changes, or removes in the system, and the agent recommends no only when no module, interface, data flow, data model, or screen is added, changed, or removed. On a yes the page appears before the first option. It is re-rendered when a decision settles or options that differ in shape are on the table. It states the problem, the solution, and its wins. It draws the affected components before and after as static diagrams, marks parts not yet checked against the code as unverified, and draws each option under discussion as the after diagram with that option's changes overlaid. Screens appear as wireframes. Each settled decision and each component the design adds, changes, or deletes gets a card. The agent writes its source as one fragment per fact in `.superdev/design/src/<name>/` of the main working tree. The renderer owns the stylesheet and the page skeleton and writes the page at `.superdev/design/<name>.html`, which opens with no script and no network and reloads itself while forming. The page starts as `draft-<slug>` and takes the feature slug when plan opens the run under the picked label. Plan §3 waits for the operator's approval of its final render, so a design the operator did not expect is corrected while correcting it is still free. It never reaches the epic or the pull request, `/superdev:document` never reconciles it, and abandon and scope-prune remove it with its scope (ADR 0324).
_Avoid: "plan preview" (it shows the design, not the plan, which is what the §5 quiz presents), "architecture diagram" (it is per-plan and throwaway, where that names a standing picture of the whole system), "slice graph" (that draws the dependency DAG, and this draws the components), "design page" (a page reads as a wiki or Confluence page, where the sketch pictures the system's design, not only its screens)_

**Prototype detour**: a throwaway artifact built during an interview. The interview of `/superdev:plan` or `/superdev:brainstorm` builds it to answer one design question that conversation cannot settle, because the answer turns on seeing or running something. It is built and committed in its own worktree on a `prototype/<slug>` branch, and only its validated decision reaches the intent or the plan (ADR 0286). `/superdev:plan` pushes that branch as `prototype/<scope>/<slug>` only on the operator's yes, and `/superdev:wrap-up` deletes it with the run (ADR 0287). Distinct from a **Design sketch**, the running picture of the whole held design that the interview keeps.
_Avoid: "spike" (that names exploratory work that may land in the codebase), "mock-up" (a prototype may test logic as well as a screen)_

**Component**: a unit of a repository that acts — a class, a package, a command file, a hook, a service — named in the implementation language's own terms rather than a superdev word. What a **Design sketch** inventories. Distinct from a **Domain shape**, which is data the code declares rather than a unit that does something; a component's sketch card may name the shapes it introduces, and omits that line in a repository whose language has none.
_Avoid: "module" (that names a **Module**, the interface boundary a **Target architecture** lists, not a code-level actor), "service" (a deployment unit), "domain shape" (that is the data a component moves, not the actor)_

**Unattended run**: one chain-command invocation carrying the unattended token. Nobody watches it, so it takes its standing answers and blocks where none is written. It ends at `/superdev:submit-pr` at the latest. **Afk consent** is the exception. Where it covers the scope, submit-pr starts `/superdev:ship`. Ship, `/superdev:verify-ship`, and `/superdev:wrap-up` then run unattended through the anchor's close (ADR 0096, ADR 0306). An **Afk run** starts one per anchor, and an operator or an external loop may pass the token too (ADR 0108). The **Conductor** starts **Conducted run**s instead, which relay their questions (ADR 0303).
_Avoid: "unattended mode" (there is no mode, only an argument on one invocation), "batch", "autopilot"_

**Unattended token**: the `--unattended` argument a chain-command invocation carries, which tells that command to take its standing answers instead of asking. An invocation property, never written to the run root, so it cannot outlive the run that passed it (ADR 0016).
_Avoid: "unattended flag" (it is an argument token, not a config setting)_

**Afk run**: one `/superdev:afk` invocation, typed by the operator. It freezes the **Afk set**, then takes each anchor in it through the whole chain. It takes one anchor at a time, each in its own headless `claude -p` session carrying the unattended token. It builds no slice, and it ends with a report of what closed, what blocked, and what waits (ADR 0306).
_Avoid: "driver" (the glossary avoids it for the **Conductor**), "batch", "autopilot", "nightly run"_

**Afk set**: the set of scope anchors an **Afk run** may take, frozen and printed at its start. Each member is open, unshared, released, and not `blocked`. Each has no run past `planned` and matches the run's filter, a change type or an anchor reference, where one is given. Its **Anchor dependency** and every **Outside blocker** on it are satisfied or wait on another member. Typing `/superdev:afk` is the merge consent for exactly this set (ADR 0306).
_Avoid: "queue" (the order is computed afresh after each anchor), "backlog" (the backlog holds anchors the set leaves out)_

**Afk record**: the local record of one **Afk run**. It is `.superdev/afk/record.json` in the main working tree, outside every run root, and is written only through `scope.js afk`. It holds the run's id, which is fresh at each resume so only the newest driver can write. It also holds the start time, the **Afk set**, the permission mode, the **Child deadline**, and the plugin version. Last, it holds the run's status (`running` or `ended`) and each anchor's state and child session (ADR 0306).
_Avoid: "afk ledger" (a ledger is one run's), "manifest"_

**Afk consent**: the merge consent an unattended chain command reads from a `running` **Afk record**. The scope's anchor is the one in state `running`, and the command's own session is that anchor's recorded child session. It is the one thing that moves an **Unattended run** past its open pull request. An afk ship that refuses the merge blocks the anchor in the store and closes its ledger step with `step clear`. It never leaves **Carried consent** (ADR 0306). The start of a **Plan revision** ends it for that scope, because the consent was given for another plan (INV-0281).
_Avoid: "carried consent" (that is read from the run trace and needs an attended ship first), "auto-merge"_

**Standing answer**: what a command does at a stop where it would otherwise ask the maintainer, when the unattended token is present. Each is written at the stop it governs. A stop with none written blocks the scope anchor, which is the catch-all that keeps an unwritten question from stalling a run until morning.
_Avoid: "default" (a default applies always, and a standing answer applies only unattended), "policy", "auto-answer"_

**Anchor dependency**: a recorded relation between two scope anchors, saying the second feature cannot be built until the first's anchor is closed. It is satisfied once the anchor it names is closed, unless it was closed as abandoned, or once no such anchor exists — no ledger stage satisfies it (ADR 0106, ADR 0326). `/plan` records one when its interview named a prerequisite feature; `/status`'s backlog survey reads it, and groups an anchor whose dependency is unsatisfied as `waiting`, naming the anchor it waits on, and one whose recorded value names no anchor as `blocked`, naming the value. It is the `**Blocked by feature:**` line alone: a native **Outside blocker** on the anchor is a separate wait beside it, and the anchor waits while either is unsatisfied (ADR 0330). How a given store records it is stated in that store's own `## Scope anchor` section, which specialises `plan-contract.md` → *Scope anchor* (ADR 0040, ADR 0108).
_Avoid: "depends-on" (that is the slice-level edge inside one plan, which `/implement` reads), "blocked anchor" (`blocked` is a label a human clears, where a waiting anchor clears itself)_

**Chain**: large work one `/plan` interview cut into several features, each reaching `main` through its own pull request. The plan writes a scope for the first **Chain link** only, and every later link as an **Intent record** carrying a **Predecessor line** (ADR 0340, INV-0264). A chain is no relation `/implement`, `/ship`, or `/wrap-up` reads: each link is an ordinary feature once planned.
_Avoid: "tranche" (several pull requests under one anchor, a rejected shape), "stack" (stacked pull requests target each other's branches, where every link targets `main`)_

**Chain link**: one feature of a **Chain**. The first link is planned as an ordinary scope by the plan that cut the chain. A later link is an intent record until a plan seeded from it files its own scope, against the code its predecessor left on `main`.
_Avoid: "sub-feature", "phase"_

**Predecessor line**: the `**Predecessor:** <reference>` line at the top of a later **Chain link**'s intent record, naming the link before it in the store's own reference form: the first link's scope anchor, or the previous link's intent record, or its local intent file where the store holds no intent records, until that one is planned. It is advisory: a plan seeded from the record checks it and recommends waiting while the predecessor is open, and never refuses (ADR 0340).
_Avoid: "Blocked by feature" (that is the **Anchor dependency**, a wait between two anchors)_

**Repair**: a `fix` feature planned through `/superdev:plan`'s repair choice for a `shipped` scope whose Definition of Done holds a line `/superdev:verify-ship` observed false (a `not met:` note carrying its repair citation). It has its own scope anchor, label, branch, and run, and its own Definition of Done. Its anchor carries a **Repairs line**, `**Repairs:** #<original anchor>`, the only record linking it to the original. Only the original's `/superdev:verify-ship` settles the original's line (ADR 0124).
_Avoid: "repair run" (a repair is a whole feature, not a second run under the original anchor), "fix-up", "follow-up" (that is a feature carrying an **Anchor dependency**)_

**Amendment** (of an ADR): the treatment for a recorded decision that stands with a narrow qualification, where supersession is the treatment for one that was overturned. The amending ADR carries the qualification and names what it amends; the amended one keeps its `**Status:**` at `Accepted`, keeps its text, and gains an `**Amended by:**` pointer on its own line. Nothing is edited into an ADR's body, so the dated record stays intact and every document citing it stays current (ADR 0043).
_Avoid: "supersede" (that replaces a decision rather than qualifying it), "revise" (that is the glossary's treatment, where one entry is rewritten in place)_

**Dropped direction**: a direction a brainstorm explored and dropped, carried in the `Intent` with its **Horizon** and the reason it lost. `/plan` routes it by kind and horizon: a rejected approach the operator confirmed goes to an ADR's `Considered options`, and a rejected scope or any deferral goes to the epic's non-goals, led by its horizon. A deferral never reaches an ADR (ADR 0289).
_Avoid: "rejected direction" (it names one horizon for every drop), "non-goal" (that is the epic's destination for a cut, not the record of why), "alternative"_

**Horizon**: how far a cut reaches, written as the bold lead word of its line, `- **Deferred:** <what> — <why outside this goal>` or `- **Rejected:** <what> — <durable reason>`. **Deferred**: outside this **Run goal**, open to any later run. **Rejected**: wrong whatever the goal, for a durable reason the operator confirmed. The agent proposes each horizon, and a cut that carries none or whose horizon is uncertain reads as deferred. An ADR holds no deferred cut. A past reject a session meets is no failed check. The option stays live and goes to the operator with its horizon, and an `.out-of-scope/` entry carries **Rejected** (ADR 0289).
_Avoid: "permanent non-goal", "later scope"_

**Domain shape**: a named structure a slice's code gives a domain concept, in whatever the repository's language provides: a TypeScript interface or type, a class, a DTO, a Python dataclass or `TypedDict`, a zod schema. A slice `spec` names the shapes the slice needs, by name and in this glossary's vocabulary, and the implementer declares them before its first RED test. Names only. The fields are the implementer's, because a `spec` is a contract of outcomes (ADR 0030).
_Avoid: "type" (too narrow, because a shape is not a static-typing claim, and an untyped language still has shapes), "model", "DTO" (one rendering of a shape, not the concept), "entity"_

**Invariant register**: `docs/invariants.md`, the one place a repository states the rules its system may never break. An entry states a rule that constrains a production asset, the code, configuration, or content the repository ships or deploys, whatever prompted the rule. A rule that constrains only the build, test, documentation, or release setup is a working rule of that setup, never an entry. Each entry carries an id, a `Class`, the `Concepts` it governs, its `Statement`, and how it `Breaks`, and optionally the `Symbols` and `Paths` it governs and the `Check` that proves it. `Concepts` is mandatory and draws on this glossary, because a concept survives a move that unbinds a path. `/plan` reads the register whole, and for each entry a feature touches, routes the entry's id into the touching slice's `spec` and `acceptance` and states the epic's own criterion as the behaviour the entry protects, and records a new invariant the interview settles; `final-reviewer` reads the register itself too, judging an entry covered by either half of that routing (ADR 0077, ADR 0091).
_Avoid: "rule" (that named the `.claude/rules/` file this register replaces), "constraint" (too generic, and a slice `spec` already carries slice-level ones), "business rule" (an architectural and a lifecycle invariant are neither)_

**Target architecture**: the shape a repository is meant to have, held in `docs/architecture.md` under the frontmatter marker `document: target-architecture`: its modules with their responsibilities and interfaces, the direction their dependencies point, its seams, and its divergences. A rule the shape may never break lives in the **Invariant register**, and the target cites its id. `/superdev:plan` writes and amends it, the doc pass corrects its Divergences table and dead paths, the implementer builds toward it, and `final-reviewer` judges against it. A file at that path without the marker is no target (ADR 0323).
_Avoid: "architecture doc" (names the file, not what it holds), "design sketch" (one feature's before and after, discarded with the feature), "current architecture" (the target states where the code is going, and only its divergences state where the code is)_

**Module**: a unit of a repository with an interface and an implementation, at any scale: a function, a package, a tier-spanning slice of the system. What a **Target architecture** lists, and what the deep-module vocabulary measures: a module is deep when much behaviour sits behind a small interface. Distinct from a **Component**, the code-level actor a **Design sketch** inventories in the implementation language's own terms.
_Avoid: "component" (that is the design sketch's actor), "service" (a deployment unit), "unit" (collides with unit test)_

**Divergence**: a place where a repository's code differs from its **Target architecture**, recorded in the target's Divergences table with what the target says and what the code does. Code a slice adds or changes there follows the target. The existing code changes only in a slice planned for its migration, which removes the row. The doc pass corrects a row that misstates the code (ADR 0347).
_Avoid: "tech debt" (broader, and unrecorded), "violation" (a divergence is known and accepted until a migration slice takes it)_

**Structural feature**: a feature that adds or removes a module, adds or moves a seam, or changes a dependency direction of the **Target architecture**. Its plan amends the target where one exists. Where none exists, a new plan writes it for a structural feature, and a structural append, plan revision, or repair writes no first target. A feature that changes none of these leaves an existing target untouched (ADR 0323, ADR 0331, INV-0252).
_Avoid: "architectural change" (vaguer, and names no test a plan can apply), "refactor" (a change type; a refactor need not be structural, and a structural feature need not be a refactor)_

**Structural line**: the scope-anchor line `**Structural:** yes — <reason>` or `**Structural:** no — <reason>`, the plan's verdict whether the feature is a **Structural feature**. Every plan writes exactly one, outside the Definition-of-Done checklist, and `scope.js dod-check --plan` refuses an anchor without it. A plan document with no Record call writes no line, and the anchor lands without one. An anchor planned before the line existed lacks it, and that absence reads as unjudged, never as `no` (ADR 0331).
_Avoid: "architecture flag", "structural tag" (a tag is a criterion's slice reference)_

## Acceptance and verification

**Acceptance** (per-slice): the checkable criteria for **one** slice. The slice-reviewer verifies against this, and the implementer treats it as the TDD loop's termination condition, one increment per criterion. Different from the global DoD (acceptance is per-slice, DoD is whole-feature). On a `behavior` slice it names the **domain-level** failure and boundary cases too, stated as observable behaviour: those derivable from the interview without seeing the implementation (empty input, absent config, duplicate, auth failure, concurrent arrival). Implementation-level edges (off-by-one, parser boundary, encoding) belong to the implementer's TDD loop and the reviewers, who read the code the planner never sees.
_Avoid: "specification", "requirements" (acceptance is the test oracle)_

**Reference artifact**: a source that an intent, a `spec`, or a dispatch names, and that a builder or a reviewer compares a result with. Examples are a design, a mockup, a specification, a design-system component, and an interface record. For a design, a mockup, or a specification that an intent names, `/superdev:plan` asks once. The question is whether the result must match it or only takes inspiration from it. An intent that already says which skips the question. A match becomes one Definition-of-Done criterion that covers everything the artifact shows, with each agreed difference named as an exception.
_Avoid: "golden master" (that also names a recorded expected test output), "exemplar" (a comparison piece that ADR 0020 considered for every epic)_

**Reachability criterion**: the Definition-of-Done criterion, led by the word `Reachable:`, that names the entrance through which a user reaches a feature — an endpoint, a command, a screen — in the same interface vocabulary a slice `spec` uses, or `none` with the reason — no in-repo consumer, or an unchanged entrance on a behaviour-preserving
refactor. Every feature carries at least one, on every change type, and a single-slice feature carries it through the lone slice's `acceptance`. It is what makes the tracer-bullet rule an artifact a second reader can check rather than an adjective an agent grades itself against, and it rides `dod.md` to the final-reviewer and to a controller's own tick like any other criterion (ADR 0062).
_Avoid: "entrance" alone (that names the thing the criterion points at, not the criterion), "wiring" (one language's rendering, and a cross-process entrance is not wiring), "integration criterion" (integration names the seam between slices, which `final-reviewer` already covers separately)_

**Release-risk criterion**: a Definition-of-Done criterion led by `Release risk:` that answers one of the release-risk categories for a feature — rollback path, deploy-window data compatibility, consumer compatibility, production visibility — as a requirement the feature meets, or one `Release risk: none` line naming each category that does not apply, with its reason. Every plan carries them, on every change type, and `/superdev:plan` writes them after the deploy question; they ride `dod.md` to the final-reviewer like any other criterion (ADR 0133).
_Avoid: "risk assessment" (a document, where this is a checklist line), "launch checklist" (a gate superdev does not run), "rollback criterion" alone (one category, not the term)_

**Criterion tag**: the suffix on an epic's Definition-of-Done line naming the slice ids that deliver the criterion, `scope` when no single slice does, or `docs` when its deliverable is `AGENTS.md`-hierarchy text the doc pass reconciles (ADR 0161). On a **Shared anchor** a `scope` or `docs` tag names its owner's **Repository component**, `scope (<component>)` or `docs (<component>)`: the qualified form (ADR 0285). It decides which criteria a slice implementer's report can tick; the report decides whether they are ticked. A single-slice feature carries none (ADR 0091).
_Avoid: "mapping" alone (the tag is the written form), "owner" (a slice delivers a criterion, it does not own it)_

**Tick**: a controller's judgment on one Definition-of-Done line, in `dod.md` and on the scope anchor: checked with its evidence as the note, an attended operator's own observation included (`met: <observation> (operator, <date>)`), or unchecked with the reason it is not met, that only a deploy can verify it, or that an attended operator accepted it as unmet (ADR 0095). A line nobody has judged yet carries no note; a bare tick is invalid (INV-0014), and a reader treats it as an **Open line** (ADR 0247). Only a controller writes one (INV-0015). Implement's and run handoff's ticks land in `dod.md` alone until an anchor sync copies them. Implement runs its sync when the run ends or stops (ADR 0353).
_Avoid: "check off", "verify" (verification is what earns a tick, not the tick itself)_

**Settled line**: a Definition-of-Done line whose verdict note is `met:` or `accepted:`. The note decides, never the checkbox, so a `[x]` line noted `ceiling:` or `not met:` is not settled. Every command that judges a line's state uses this one definition (ADR 0247, INV-0190).
_Avoid: "ticked line" (the box is not the verdict), "done line", "settled" for a `ceiling:` line before merge (that line holds no stage, and stays open)_

**Open line**: a Definition-of-Done line that is not a **Settled line**: its note is `not met:` or `ceiling:`, or it carries no note at all. A bare `[x]` with no note is open, because a bare tick is invalid (INV-0014) and states no verdict (ADR 0247).
_Avoid: "unticked line" (an `accepted:` line is unticked and settled), "pending line"_

**Suite record**: the ledger's record of the last full-suite run — its result and the commit it ran on, for a run of the full command. A record an earlier release wrote with the kind `whole` backs nothing. A later step reuses a green record whose commit is the scope branch's current tip instead of running the suite again (INV-0017). It also carries a green record to a later tip by the carry ladder, judged from the record's own commit alone (INV-0017 states the full rule, ADR 0313): a delta of Markdown files that are no test path, with no full, path, or selector run at the tip failed and the latest run there not reading `unknown`, needs no test run (ADR 0128, ADR 0189); a delta of Markdown and test files a file run named (a helper is none, and a `test path --listed` line names no file) needs a passing file run of the changed test files at the tip; any other delta needs a passing `test selector --since` run over its paths under a **Complete-selector declaration** (ADR 0175); a change to the **Run configuration** takes none of these. It counts one failed test file green once its recorded rerun passed, with no declaration needed (ADR 0172), at the failed run's commit and at a later tip reached from it by Markdown-only commits (ADR 0189). A result of `none` is never reusable: it records no test command configured, or a review's invalidation of a submitted tip for a standing unresolved defect. `/superdev:ship` refuses on that invalidation where its evidence is a suite record or a local run.
_Avoid: "suite status", "last run" (the record names its commit, which is what makes it reusable)_

**Markdown-only scope**: a scope whose range, from its range base to its tip, changes at least one file and only `.md` files that are no test path. The **Run configuration** and the **Named check** list are the same at both ends. Where no check is named, it needs no full test run (ADR 0364). A red, denied, or invalidated **Suite record** stands against that. So does a run at the tip that failed or reads `unknown`.
_Avoid: "docs-only scope" (a file under `docs/` can be of another type), "green" (no test ran)_

**Suite waiver**: the operator's recorded answer that one commit goes on without a green local full-suite result. A **ship waiver** lets exactly that commit merge. A **review waiver** stops a red **Suite record** from counting as a review finding, and opens no merge. It never covers a **Named check** (ADR 0349, INV-0274).
_Avoid: "override", "skip" (a waiver follows a run and never replaces one), "accepted" (a Definition-of-Done note's word)_

**Complete-selector declaration**: a section of `docs/agents/verification.md` stating that its selector command, given the **Changed-path set**, selects every test any changed path can affect. It may list the selector's own files. It takes effect only where the selector command carries `{paths}`, and it is read from the tip commit. Under it, a **Suite record** carries to a later tip on a passing `test selector --since` run over everything changed since the record, unless a changed path is a listed file, or a `docs/agents/verification.md` whose **Run configuration** changed. `/superdev:setup` asks for it and writes it only on an explicit yes (ADR 0175).
_Avoid: "trusted selector" (superdev trusts nothing here; the repository states it), "fast gate"_

**Pinned merge**: `/superdev:ship`'s merge of a scope's pull request through `scope.js merge`, bound to one head. Any full-suite evidence ship reads is for that head. Where `docs/agents/verification.md` names checks, that evidence is every **Named check** green on that SHA (INV-0191). Otherwise a **Suite record** that `scope.js suite reusable` accepts is that evidence (INV-0017). Ship's own green local run on that head is it too (ADR 0255), and so is a ship **Suite waiver** for that head (ADR 0349). So is that verb's answer that the scope is a **Markdown-only scope** and needs no run (ADR 0364). Where `docs/agents/verification.md` names no check and records no full test command, ship runs nothing and merges with no full-suite evidence. The merge verb refuses a head that is no **Covered tip** (ADR 0354). The host refuses it when the pull request's head has moved since. When the host refuses it while a check reported on that SHA is still pending, ship waits for the reported checks. It then retries the same pinned merge once (ADR 0296). It is the one write superdev makes to the base branch besides `/superdev:setup`'s configuration push on the operator's choice (INV-0001, ADR 0282), and it never forces past branch protection or a required approval (INV-0092, ADR 0096).
_Avoid: "auto-merge" (that names a host feature that merges once checks pass, with no pinned head), "fast-forward" (a pinned merge squashes)_

**Test-applicability**: the class of changes a slice carries. `behavior` is new functionality, and needs TDD plus a per-slice reviewer whose first review also applies the simplicity lens. `mechanical` is a move, a rename, or a format change, uses the existing suite as the net, and skips per-slice reviews. `docs` is documentation-only, and skips reviews.
_Avoid: "slice type", "category"_

**Tiny slice**: in a `full` run, a `docs` slice or a `mechanical` slice whose `spec` names a single file. The controller builds it itself in the slice's own slicetree, with no implementer dispatch, and merges, records, and ticks it as it does a dispatched slice. No hook fences its edits there (ADR 0243).
_Avoid: "trivial slice" (a judgment, where this is a rule on type and file count), "inline slice" (names the lite tier's arrangement)_

**Changed-path set**: the paths a caller substitutes for `{paths}` in the command of `docs/agents/verification.md`'s `## Complete selector`: every path changed since the ref that `scope.js test selector --since <ref>` names. `references/test-selection.md`'s ``## The `{paths}` token`` owns the substitution (ADR 0175, ADR 0313).
_Avoid: "diff" (that names the content, not the path list), "touched files" (`Touch map` already claims that phrasing for a different artifact)_

**Affected form**: a full command that runs the whole suite of every project the change against the base branch reaches, the changed projects and every project depending on them, as the repository's own dependency-graph tool computes it using nx, turborepo, pnpm, or dotnet-affected. It exits green when the change reaches no project. It selects projects, never tests: a **self-detecting runner flag** selects tests by changed file, so it forms no affected form (ADR 0105, INV-0105).
_Avoid: "changed suites" (the dependents are what make it safe), "partial full command" (every selected project runs its whole suite), "path-scoped full command" (a path prefix misses a shared library's consumers)_

**Named check**: a check name that the optional `## CI` section of `docs/agents/verification.md` lists as part of the full suite. The code host reports a check for a commit as a check run's name or a commit status's context. The named checks together run the whole suite. Every one green on a pull request's head SHA is `/superdev:ship`'s evidence in place of a local run. A section reading `none` names no check (ADR 0255).
_Avoid: "required check" (the host's branch-protection term, which superdev neither reads nor sets), "CI status" for the whole set (a check not named counts for nothing)_

**CI verdict**: the one judgement `scope.js ci` makes of a commit's check status against the **Named check**s listed at that commit. It is one of four verdicts:

- `green` (exit 0): every named check reads green.
- `not-green` (exit 3): a named check is pending, missing, or finished not green.
- `failed` (exit 4): a named check failed.
- `cannot-judge` (exit 2): the SHA resolves to no commit, the commit has no named checks, or the `## CI` section holds both `none` and a name.

A CI verdict writes no **Suite record**. Ship reads it fresh for the head it merges (ADR 0255).
_Avoid: "CI result" (reads as a recorded result, and the verdict is never recorded), "pass" or "fail" for `not-green` (a pending check has neither passed nor failed)_

**Timing command**: the optional `## Timing command` section of `docs/agents/verification.md`, whose command reports what the suite's tests cost — per-test durations where the runner gives them, total wall clock otherwise. It holds its command in a backtick span, never a fenced block: `lib/verification.js`'s `verificationCommands` takes the first fenced block outside the `## Prepare command`, `## CI`, `## Complete selector`, and `## Test runners` sections as the full command, so a fenced timing command could run as the full command. A **test audit** runs it through the `test` verb's `timing` kind, and an operator can run that kind directly. The run holds a **Test slot** like every other run (ADR 0291). An absent section makes the audit `unmeasured` rather than failing it (ADR 0066).
_Avoid: "benchmark command" (it prices an existing suite, it does not measure throughput), "profiling command" (that names a per-line attribution nothing here asks for), "second block" (it is not a fenced block, which is the whole point)_

**No verdict**: what a spawn whose own bound expired carries, whether or not its kill succeeded. `spawnSync` reports it as a `status` of `null` beside a `signal`, and the distinction is the whole of it: a process that reached its timeout decided nothing. Neither a gate nor an assertion about behaviour may stand on it, whether the kill that followed succeeded or not. A test harness reads it on every bounded spawn of its own. It is also the discriminator a duration assertion states instead of a clock — `signal` naming the kill is the evidence a bound held, where an elapsed value only ever reports the scheduler too (ADR 0086, INV-0009).
_Avoid: "timeout" (that names the bound, not the result of hitting it), "failure" (a verdict of fail is a decision this is the absence of), "hang" (the process may have been perfectly healthy and merely slow), "spawn failure" (that is the separate term below, and the two carry different answers)_

**Spawn failure**: what a process that never started carries. `spawnSync` and `child_process.spawn` report it as an error with no `signal`, and a code such as `ENOENT` (a missing binary or a wrong path) or `EMFILE` (a system out of file descriptors). It is not a **No verdict**: the gate never ran, so there is nothing it declined to decide, and the absence is evidence about the machine rather than about the code under the gate. INV-0009 therefore does not govern it, and each surface that spawns answers it with its own stated reason (ADR 0087).
_Avoid: "no verdict" (the entry above, and the distinction is the whole point), "crash" (the process never ran to crash), "error" alone (too generic to carry the boundary)_

## Controller discipline

**Controller**: the agent driving a plan's slices to merge (you). You dispatch implementers and reviewers, you merge, and you integrate serially. You never implement or merge inside a subagent.
_Avoid: "orchestrator", "manager"_

**Depends-on**: the set of slice IDs that must merge before a slice can start (a DAG edge). A slice depends on another only if it cannot be green without it. The one exception is in a `fix` feature: a `behavior` slice that repairs a defect depends on the slice that reproduces the same defect (`plugin/references/plan-authoring.md`'s `### A fix feature's reproduction`). Too-eager dependencies serialize work that could run in parallel.
_Avoid: "blocked by", "dependency" (too generic, where "depends-on" is the explicit, load-bearing relationship). GitHub's **`blocked_by`** is the literal name of the native relation the GitHub slice store uses to record this same edge (ADR 0011), not a looser competing term_

## Review discipline

**Final-reviewer**: the whole-scope review gate after all slices are merged. It checks the integrated diff against the global DoD. It is read-only (`Read`, `Grep`, `Bash`, and `Agent`, with no `Edit`) and runs no test, reviewing against the suite result the dispatching command hands it, so its findings drive the dispatching command's 3-strike fix loop. It never applies a fix itself. `/superdev:plan` also dispatches it in derive mode, before slicing, to write **Derived criteria** that the plan's controller compares against the drafted DoD (ADR 0158).
_Avoid: "final review", "scope review" (the role and the agent, not just the step)_

**3-strike fix loop**: the fix cycles a scope review or a per-slice review drives over its **Blocking findings**. Each cycle dispatches one fix carrying every blocking finding listed, and repeats until none is left. A fix for a finding that names failing behaviour opens with a RED test. The cap is 3 cycles. At the cap, a blocking finding still open means a wrong cut (hidden dependency, boundary too big), not a buggy slice: move it to blocked and escalate. A blocking finding can return in another form after its fix. The loop then stops with a question about the rule behind it. One more fix follows the answer. **Harmless findings** wait for the **Closing batch** (ADR 0361, INV-0084, INV-0094).
_Avoid: "retry limit", "attempt count" (the 3 strikes are cycles, not attempts)_

**Minor queue**: the run's ledger record of **Harmless findings** that wait for the **Closing batch**. Each entry names by id one slice merged with open ones. A harmless related defect goes to the **Review log** instead. The controller writes and clears it through `scope.js` (ADR 0174, ADR 0361, INV-0171).
_Avoid: "backlog", "deferred Minors" (a deferred finding states an **Enhancement**, and no run fixes it)_

**Blocking finding**: a review finding whose reviewer names a concrete case with one of these effects: it loses work, merges something wrongly, breaks a Definition-of-Done criterion, stops a user in normal use, exposes a secret, or lets someone do what they may not. Red test evidence is one too. Reviewers grade it Critical or Important (ADR 0361, INV-0284).
_Avoid: "serious finding", "must-fix" (neither names the test)_

**Harmless finding**: a review finding that is no **Blocking finding**. Reviewers grade it Minor. It starts no review round and becomes no **Triage record**. The run fixes it in the **Closing batch** or names it in the report. A **One-reader review** names the ones it raises in the report and fixes none of them (ADR 0361, ADR 0370, INV-0094).
_Avoid: "nit", "nice to have"_

**Closing batch**: the one fix a run makes of its **Harmless findings**, after the blocking ones and inside the scope review. It takes none that a **One-reader review** raises itself. One reviewer reads it once and raises what it broke. A break is fixed or the change is taken back, in at most three cycles (ADR 0361).
_Avoid: "Minor sweep", "cleanup pass"_

**Warm cycle**: a fix cycle of the **Closing batch** after its first, run by continuing the batch's fix implementer through SendMessage instead of dispatching a fresh one (ADR 0174, ADR 0361).
_Avoid: "resume" (a resumed run is a run kind)_

**Warm re-review**: a scope review's re-review after any fix cycle, or after a conflict-resolving base merge, made by continuing the `final-reviewer` whose verdict it follows. Its subject is the cycle's range, or the merge's remerge-diff, plus its **Reach** (ADR 0273).
_Avoid: "incremental review", "partial review"_

**Reach**: the code and prose a changed range bears on: every tracked file that names a changed file's path, a changed `## ` heading or bold concept label, or a changed exported or defined symbol, read at the enclosing concept or function. A warm re-review and a delta review read it beside their range (ADR 0273).
_Avoid: "blast radius", "impact set"_

**Reviewed tip**: the ledger's record of the scope tip the last scope review judged, beside a digest of `dod.md`'s criterion texts and tags. Where that review left work open, it also names the **Review log** that holds it. It is the start of a later **Delta review** (ADR 0273, ADR 0359, INV-0201).
_Avoid: "last reviewed commit", "review checkpoint"_

**Review log**: the run root's record of the findings that the scope review weighs. It holds each finding's grade and state, the spent fix cycles, and the state of the **Closing batch**. `/superdev:implement` also writes a harmless **Related defect** to it. It stays on its machine and belongs to one run (ADR 0359, INV-0201).
_Avoid: "findings file", "review report" (the report is what the operator reads)_

**Delta review**: a scope review that reads only what changed since the **Reviewed tip** and its **Reach**. It reads a base merge as its conflict resolution plus the reach of the base's own changes inside the scope's files. Every other criterion keeps its recorded verdict. When the Definition of Done changes, the review judges every criterion again and opens only the code each one needs (ADR 0273, ADR 0359, INV-0201).
_Avoid: "incremental review", "diff review"_

**One-reader review**: the scope review of a change that is **Small work**. One **Final-reviewer** reads its code and its tests and applies the over-engineering lens. Its **Harmless findings** are named in the report and not fixed. A reader that reports the change as not small turns it into the normal review (ADR 0370, INV-0288).
_Avoid: "light review", "quick review" (the reader is as strong as in any review)_

**Covered tip**: the ledger's record of the scope tip the chain's gates last covered. It is the tip a scope review judged, a finding standing or not, or the tip a doc pass ended at after it started from a covered tip. `/superdev:ship` merges a tip only when it equals the covered tip or every first-parent commit past the record is a clean merge of base. `scope.js merge` refuses every other tip (ADR 0354). ADR 0299 and INV-0215 state the rule.
_Avoid: "reviewed head", "approved tip", "gated tip"_

**Sibling surface**: another place in a checkout that states the same rule or behaviour as the text a fix changes, such as a reference, a glossary entry, an ADR, a code comment, or a test. A fix that leaves one stating the old rule is incomplete. The `AGENTS.md` hierarchy and the knowledge base are exceptions: a fix reports them and the doc pass edits them. `CHANGELOG.md` is release history and is no sibling surface.
_Avoid: "sweep" (that names `/superdev:sweep`'s whole-tree pass), "duplicate" (a sibling surface can be a deliberate restatement)_

**Mechanical finding**: a review finding, or a failure in a red suite's output, whose fix changes no stated rule or behaviour, such as a rename, a rewrap, or a typo. A fix that changes a rule or behaviour any surface states needs the sibling-surface search, so its finding is not mechanical. A dispatcher weighs which findings of a fix list are mechanical when it sizes that dispatch (**Dispatch sizing**, ADR 0357). A mechanical *slice* is a different term: a move, a rename, or a format change (see **Test-applicability**).
_Avoid: "trivial" (a one-line fix can change a rule), "small" (size is not the test)_

**Judge discipline**: the verification principle every review agent carries, adapted to the subject it judges. Verify the artifact and the behaviour yourself, and never defer to the implementer's or controller's narrative of what was done. Length or an elaborate structure is not its own evidence of correctness or of warranted complexity. A reviewer that judges a completion claim also rejects one resting only on proxy counts (coverage percentage, line count, lint score), and confirms the observable behaviour instead (ADR 0002).
_Avoid: "verification discipline" (too generic, because this means not trusting the builder's account of its own work)_

**Derived criteria**: the acceptance criteria `final-reviewer` writes itself, from the feature's intent alone, before it reads the Definition of Done or the diff. Diffing them against the DoD surfaces criteria the plan never wrote. It needs a DoD written by someone else to diff against. `/superdev:review` in scope mode hands over the DoD's **path** rather than its text, and the reviewer opens it after its own list exists (ADR 0020). `/superdev:plan` dispatches derive mode in the background before the DoD is final and hands over no DoD at all; its controller diffs the returned list against the final DoD, and every gap becomes a DoD criterion, a fold into an existing criterion, or a named non-goal (INV-0096, INV-0158, ADR 0158).
_Avoid: "independent criteria", "own criteria" (the point is where they come from, not whose they are)_

**Slice readiness check**: the read `slice-readiness-reviewer` makes of a plan's drafted slices and Definition of Done, as the implementer who must build them, after `/superdev:plan` drafts every slice and before it shows the breakdown. It opens with a **Paraphrase**. It reports an open decision only where the decision changes what a slice's `acceptance` observes or what another slice or a consumer relies on, and leaves how to build to the implementer (the **Negotiable** rule). It also reports a named interface or file the code contradicts. It reports an `acceptance` line two readers would verify differently, and a criterion that breaks **A criterion destructive to observe** in `plugin/references/plan-authoring.md`. It reports a slice three or more others depend on, as a split candidate. On a `fix` feature it also checks the reproduction of each defect (ADR 0371). There, the split-candidate count leaves out each slice that repairs a defect the candidate reproduces. The plan's controller settles every finding before the breakdown. The check also recommends a tier for building the plan, the **Recommended tier** (ADR 0375). It differs from **Derived criteria**, which read the intent before any Definition of Done exists. A dispatch with no result after one retry reads `not run` (INV-0197, ADR 0265).

**Intent challenge**: the read `intent-challenger` makes of the direction a brainstorm leans toward, at `/superdev:brainstorm` §4. It opens with a **Paraphrase**, then applies two lenses: a **False compromise**, and migration and rollback safety. Each lens that finds nothing says so in its own words. A dispatch with no result after one retry reads `not run` (INV-0197, ADR 0265).

**False compromise**: a trade-off a design accepts as unavoidable, such as durability against throughput, where a known pattern removes the conflict. A finding names the two parameters in conflict, the pattern that removes it, and the operational cost the pattern adds. A fundamental limit of the system is never a false compromise.

**Paraphrase**: a fresh-context reviewer's opening restatement, in its own words, of what a text proposes and how the existing system works according to that text. The author compares it with the intent: a wrong paraphrase is a finding, and a section the reviewer cannot paraphrase is a finding. It catches a text whose terms are all defined but whose parts do not connect, which a check for undefined terms misses.

**Failure-mode class**: a family of inputs or states in the code a feature changes that fail the same
way, named once instead of case by case: every shell-word spelling that `eval` and `sh -c` accept, every
way a path can be spelled, every listing that can return less than every record. `/superdev:plan`'s derive
pass reads the changed code and names each class it finds, and the plan settles it as a criterion stated
as the class, a fold into an existing criterion, or a named non-goal. A later instance of a class the
Definition of Done names is in scope for the fix loop, never a **Deferred finding** (ADR 0146).
_Avoid: "edge case" (that names one instance, and the class is the point)_

**Blind pass**: the part of a full-tier slice review that settles a verdict from the slice's specification, its acceptance criteria, and its diff, before `slice-reviewer` opens the slice's **Progress log**. The log carries the implementer's account of its own work, so the dispatch hands over the log's **path** and never the implementer's report text. Reading the log afterwards can add a finding or raise one's severity, and never withdraws or downgrades one.
_Avoid: "first pass", "independent review" (the point is what the reviewer has not yet read, not how many passes it makes)_

**Ceiling note**: the single advisory observation `final-reviewer` may add when a scope met a Definition of Done criterion **shallowly**. The review found the criterion satisfied and the code correct, but the work stopped at the first thing that passed. It is admissible only against four gates: it names the criterion this review found satisfied, it names a concrete consequence, there is exactly one, and the review found nothing Critical or Important. It never gates a merge and never triggers the fix loop, exactly like an over-engineering finding (ADR 0020).
_Avoid: "quality note", "improvement suggestion", "nit" (a ceiling note describes correct code, so it is not a defect at any severity)_

**Standing code**: the subject of an ad-hoc `/superdev:review` when the path it was given exists on disk inside the checkout and its scoped diff is empty, or when no argument resolves to a change or a run — the files under that path, or the whole repository, at `HEAD`, reviewed as they are rather than as a change (ADR 0165). It is the fourth range shape, beside `BASE..HEAD`, a working-tree scope, and a path scope with a non-empty diff. `simplicity-reviewer` is skipped on it: its rubric reads a diff (ADR 0063).
_Avoid: "audit mode" (no flag selects it; an empty scoped diff is what resolves to it), "file review" (names the input, not what makes it a distinct shape)_

**Deferred finding**: a fix-loop finding that states an **Enhancement** the Definition of Done never
named. A finding that states a **Defect** never defers, whatever its remedy adds (ADR 0325). It starts no fix loop, holds no run stage, and is not an **Unresolved defect**. The scope review's
fix loop, or the full tier's per-slice loop, defers it. The scope review records it under its report's
`### Deferred to a plan` heading and hands it to `/superdev:plan`. The slice loop hands it to the controller,
which records it as a ledger bullet without a report heading.
It reaches two homes: a `**Deferred:**` bullet in the run's ledger, and the pull-request body
`/superdev:submit-pr` copies the bullet into. It gets no **Triage record** (ADR 0035, ADR 0361). A deferred finding re-enters the fix loop only at the scope
review, when `final-reviewer` names a **Guard-rail remedy** for it (ADR 0211), or when its bullet states a
**Defect** (ADR 0325). Once a re-review confirms that fix, the run resolves it: the
ledger bullet goes, a triage record an earlier version filed closes only when its own body names this run's scope anchor and no
open scope anchor absorbs it (on any other record, and when a read of the record or of an Absorbs line fails or
is denied, the run comments with the fixing commit and leaves it open), and an open pull request's
deferred section is rebuilt (ADR 0121, ADR 0145).
_Avoid: "scope growth", "out-of-scope finding" (the point is the DoD boundary, not that the finding is
unwelcome or off-topic)_

**Guard-rail remedy**: a fix-loop remedy that extends what exists and adds no behaviour: a case in an
existing test suite, a case or row for an existing drift check, or a prose fix that makes shipped text
agree with a rule the repository already states. It stays in the fix loop and is never a **Deferred
finding**. A new scanner, check family, hook, or script verb is not one (ADR 0097, ADR 0153).
_Avoid: "small fix", "trivial remedy" (the line is the kind of change, not its size)_

**Plan-coverage gap**: a criterion `final-reviewer` derives from the intent that the code already
satisfies and the Definition of Done never named. It is reported as Minor. Its remedy is the
**Guard-rail remedy** that proves the behaviour, never a new `dod.md` line (ADR 0097).
_Avoid: "missing criterion" (the code is not missing anything; the plan is)_

**Defect**: code that breaks a rule the repository, the intent, or the feature's contract already states: a
wrong result, a crash, a broken guard, a stale contract (ADR 0325).
_Avoid: "bug" in prose that decides a route (it carries no test for what counts)_

**Enhancement**: a capability no stated rule demands. A fix loop defers it as a **Deferred finding** (ADR 0035,
ADR 0325).
_Avoid: "scope growth" (it names the effect on a run, not what the finding states)_

**Related defect**: a **Defect** a run meets that no slice of it covers and that the relation test ties to the
scope: it sits in code the scope's diff changes, on a path the feature's changed code calls or is called by, is
another instance of a defect or **Failure-mode class** the scope fixes or a criterion names in a parallel place,
or breaks the feature's contract in a parallel implementation. A defect whose relation is unclear is one. It is
graded by its effect. A **Blocking finding** gets a **Triage record** and a `**Related:**` ledger bullet, and the scope
review fixes it. One still standing at the cap is an **Unresolved defect**. A harmless one joins the **Closing batch**,
or stays in the report of a **One-reader review** that raised it, and gets neither (ADR 0325, ADR 0361).
_Avoid: "in-scope bug" (the scope did not plan it), "regression" (the scope need not have caused it)_

**Observation**: a real **Defect** a run meets that no slice of it covers and that the relation test finds
unrelated to the scope (not a **Related defect**) — a flaky test in untouched code, a defect an implementer
reports alongside its own slice in code the feature never reaches, an unrelated defect a `/superdev:plan`
interview finds and places later. The
controller — or the plan, for that last one — writes it a **Triage record** the moment it meets one, and
that record is its only artifact: no ledger line, no pull-request heading. It is recorded, never judged,
so it carries no severity, holds no stage, and enters no fix loop (ADR 0088, INV-0010). Distinct from a
**Deferred finding**, which the scope review judged inside its own range and handed to `/superdev:plan`;
an observation was never in range to judge.
_Avoid: "out-of-range finding" (it is not a finding — nothing judged it)_

**Tool-neutral text**: text superdev writes to the **Slice store** (a record's title, body, or comment, the published run state included) or to a pull request (its title, body, or a comment on it). It is also text superdev writes to a repository document in a consumer repository. Such documents are `docs/agents/`, the `AGENTS.md` hierarchy, `CONTEXT.md`, an ADR, the invariant register, and the target architecture. Tool-neutral text describes the behavior and the step. It names neither superdev nor its commands, scripts, or paths, unless superdev is the subject of the work. A literal value that holds the name, such as a repository name, stays as the repository holds it. `references/neutral-text.md` states the rule (ADR 0343, ADR 0348, INV-0269).

**Triage record**: the slice-store record a blocking **Related defect** or an **Observation** gets (ADR 0361) — created
by the controller at the moment it meets one, and by `/superdev:plan` at the moment its interview places a found
defect later. It is neither a slice nor a scope anchor, which is what keeps every run and every sweep from
selecting it as work to build. How a given store expresses it is stated in that store's own
`## Triage record` section, which specialises `store-records.md` → *Triage record* (ADR 0046). Every
writer reads the open records before it creates one: a record that plainly states the same defect gets a
comment carrying the new finding, and no second record is created (ADR 0145).
_Avoid: "draft issue" (no backend the plugin supports has a draft issue state outside GitHub's project
boards), "triage slice" (it has no spec, no acceptance, and no place in a DAG)_

**Absorbed record**: an open **Triage record** or **Plain issue** that `/superdev:plan`'s prior-art audit offered
and the operator chose to build in this scope. It is also an open one that the plan's argument or its picked intent's
source line names. The plan absorbs it without asking (ADR 0337, ADR 0352). An **Inline run**, one from
`/superdev:brainstorm` included, absorbs each open triage record the work started from, and each such plain issue the
work delivers whole, on the operator's yes to the handover (ADR 0369). A Definition-of-Done criterion cites an absorbed record by its
reference, written `(triage <reference>)`, and one criterion may cite several records of one class. The scope anchor's
**Absorbs line**, `**Absorbs:** #<n>[, #<n>]`, names every record the scope absorbed. The backlog survey shows it in its own
`absorbed` bucket while that anchor is open, and `/superdev:wrap-up` closes it once its citing criterion is
met, or once the operator chooses to close it when that criterion is accepted unmet (ADR 0144).
_Avoid: "folded record" ("fold" is the derive pass's word, the plan controller's judgment, for merging a derived
criterion into an existing one), "planned record" (it stays a triage record or a plain issue, not a slice)_

**Plain issue**: a store record that is no pull request, **Intent record**, **Triage record**, or record of a feature, whatever labels it carries and whether it is open or closed. A slice whose parent link is lost is one. `scope-mode.md`'s `## What a reference names` tells it apart (ADR 0351). An **Untriaged item** is the open one that carries none of superdev's marks.
_Avoid: "unknown issue", "orphan issue"_

**Untriaged item**: an open record in the slice store that superdev never wrote — it carries none of
the store's planned-work, triage, or intent signals, so it is neither a **Scope anchor**,
nor a slice, nor a **Triage record**, nor an **Intent record**. It is work a human filed and no `/superdev:plan` interview has yet reached. How a given
store recognises and lists one is stated in that store's own `## Untriaged item` section. Only a human
decides on it: a plan absorbs one its argument names or the operator picks, and `/superdev:wrap-up` then closes it (ADR 0352).
_Avoid: "unlabeled issue" (a human's own labels do not make an item triaged), "new issue" (age is not what defines it), "backlog item" (every row in a
**Backlog survey** is one of those)_

**Backlog survey**: the store half of the read-only report `/superdev:status` prints, after the runs' ledger report, grouping every open **Scope anchor**,
every open **Intent record**, every **Triage record**, every **stranded run root**, and every **Untriaged item** in the slice store by the
action each one needs, and ending with one recommended move. A run is live when its run lock names a listed
**Lock holder**. With no holder, it is live when its ledger carries a standing step and its run lock is under an hour old. It is
live between two steps while the session that ended the last one still works. That
session must hold no other lock and must not run the survey itself (ADR 0374). A live run takes the `running`
bucket, whatever its stage or anchor match, and is never the recommended move. An open anchor with no local
run root whose published snapshot stage is past `planned` and short of `shipped` takes the `elsewhere`
bucket: a run on another machine, never the recommended move, because the survey cannot tell whether it is
live. A stranded run root is a
run whose stage is short of `shipped`, that matches no open anchor, and that is not live in another
session. It ranks as the most expensive item in the table, where an
untriaged item ranks last, because it is the furthest from finishing. The survey prints every untriaged
item, oldest first. It reads the store where the ledger report above it
reads the runs, and it shows an unreleased plan, an anchor nobody
decomposed, a triage record, and an untriaged item. A survey resolves an ambiguity toward showing the
row (ADR 0049). It writes nothing and sits outside the implement
chain.
_Avoid: "backlog sweep" (a **Sweep** reads a whole tree; the backlog survey reads the slice store
instead), "backlog command" (the survey is part of `/superdev:status`, ADR 0163)_

**Test audit**: the read-only whole-tree sweep `/superdev:review-tests` runs, made of two audits on every run: the **cost audit**, which prices a suite many scopes have grown, and the **gap audit**, which finds the code a suite does not test. The cost audit measures where a **timing command** is configured, dispatches `test-auditor` over every test file in one pass, and ranks its findings by cost. The gap audit dispatches `test-gap-auditor` over the source outside the test paths, and ranks its findings by risk. Survivors of both reach `/superdev:plan` as an intent, except under **Chained posture**. It reaches what a review cannot: a duration is invisible to reading, a redundant pair has a second half outside any range, and standing code outside any scope has no Definition of Done to judge its tests against. A dead or ignored test reports as a fact, and every remaining finding is a judgment the operator may reject before it survives. Unchained, its only writes are the intent, an observation's triage record, the one-line `.gitignore` entry that keeps `.superdev/` ignored when
absent. Where `scope.js test timing` records a run record for its timing run, that record is a write too. Chained, it writes nothing at all. It sits outside the implement chain (ADR 0066, ADR 0162).
_Avoid: "test review" (review is the code-review family, and this one neither resolves a range nor gates a merge), "suite audit" (`Audit` already names the doc loop's reader-first mode), "coverage audit" (the gap audit reads statically and measures no line coverage)_

## Separation of concerns

**Execution playbook**: the linear, tier-specific procedure that runs a scope's whole `/implement` execution, start to finish. It is `references/implement-full.md` (full tier) or `references/implement-lite.md` (lite tier), `Read` by the controller once the tier is recorded. The full playbook keeps its rare branches (a resumed run, a slice's fix cycles and deferred findings, a denied dispatch) in their own `references/implement-full-*.md` files, each read only when its branch fires (ADR 0244). The controller runs `references/run-init.md` (run init) before it judges the tier, and each playbook closes by reading `references/run-handoff.md` (run handoff). The `/implement` command body keeps config and input, run init, the tier judgment, and the rules both playbooks share.
_Avoid: "command" (the playbook is the file the command delegates to, not the command itself)_

**Review checklist**: the shared file (`references/review-checklist.md`) naming the binding rules, concrete anti-patterns, and vulnerability classes, read at dispatch time, beside the lens files that only some reviewers read. The lens files are `references/review-design-lenses.md` (design smells, a reuse-audit lens, a consistency lens with convention drift, cross-slice divergence, and glossary drift), `references/test-cost.md`, `references/test-gaps.md`, `references/dependency-verification.md`, `references/simplicity-lens.md`, `references/prompt-concept-overlap.md`, and `references/prompt-prose-form.md`. `final-reviewer` applies the checklist and the design lenses, `slice-reviewer` applies anti-patterns and vulnerability classes, and `test-auditor` applies the test lenses plus `test-cost.md`'s `## Test cost`, which only it reads because those two need a measured duration (ADR 0066). A reviewer reads `prompt-concept-overlap.md` and `prompt-prose-form.md` only where the reviewed repository's `CONTEXT.md` defines **Prompt concept**. It follows the same shared-file-read-at-dispatch pattern as `Execution playbook`, one level down: a checklist of things to look for, not a procedure to follow.
_Avoid: "checklist" alone (ambiguous with the DoD's own checklist), "linter rules" (it is read and reasoned about, not mechanically run)_

**Sweep**: a read-only pass over a whole tree, where a review resolves a range. It is what finds a property of a pair — a redundant implementation, a fact stated twice — because the covering half lives wherever it lives and no range is guaranteed to contain it. `/superdev:sweep` is the chain-runner over four legs (code, docs, tests, config); `/superdev:review-tests` sweeps the test tree alone (ADR 0066, ADR 0068).
_Avoid: "audit" (that names the reader-first mode of `/superdev:document`), "scan" (a sweep reasons, it does not pattern-match)_

**Chain start**: a chain command's start of the next chain command, with no operator step between them: from `/superdev:implement`'s clean exit the main loop dispatches `/superdev:review`'s **Step agent**, and after each step it dispatches the successor the finished step's **Step marker** names, with the arguments that marker carries. `/superdev:implement`, `/superdev:review`, and `/superdev:document` make one at a clean exit; document also makes one to `/superdev:review` once per run, on its untick exit, when a doc commit of its own broke a line a scope review had met or it recorded a related defect (INV-0229, INV-0249); the main loop dispatches `/superdev:ship`'s **Step agent** on the operator's yes to a ship question that `/superdev:submit-pr`, a document pass at `submitted`, or a conducted review ended its turn on, or on an approval recorded as the answer; submit-pr, and a document pass at `submitted`, also start ship with no question where **Quoted consent** stands on an attended run (ADR 0345); ship makes one on its verify-ship and wrap-up routes, and on an attended run one to review where its tip holds uncovered commits, once per **Recorded consent** (INV-0289); and `/superdev:verify-ship` makes one to `/superdev:wrap-up` at its settled exit. On a scope at `documented`, a clean review makes one to document when a doc pass is owed or a `docs` line is open. Otherwise it makes one to submit-pr. On a scope at `submitted`, it makes one to document in the same cases, and otherwise to ship; document's review start on its untick exit takes precedence there, and document makes one to ship when the pass unticked no line and left no unresolved entry; each start of ship there needs a **Recorded consent** that `scope.js consent` reads, on an attended run. A `Blocked:` line, a `First:` wait, a refusal, or a failed start ends the chain on the stopping command's Next block. An unattended run carries `--unattended` to each start and ends at submit-pr, unless **Afk consent** covers its scope. `/superdev:brainstorm` and `/superdev:plan` make one only at the end of an **Inline run**'s setup, to `/superdev:implement` (ADR 0224, ADR 0253, ADR 0268, ADR 0333, ADR 0369, INV-0066).

**Carried consent**: the operator's merge consent for a scope, read from its run trace: the latest `/superdev:ship` step after the scope's last submit step ended blocked. A ship refusal leaves it. A declined question whether to merge with unresolved entries (a defect) standing, a declined deploy-gate ask, or a later ship step that ended any other way, withdraws it. So does a withdrawal in the operator's own words (ADR 0345), and the start of a **Plan revision** (ADR 0356). It lets a repair at `submitted` start ship without a new yes (ADR 0268). A typed consent and a yes also read as carried once ship has started a review under them (ADR 0370).
_Avoid: "standing consent", "remembered yes"._

**Chained posture**: the mode a surface runs in when `/superdev:sweep` invokes it as a leg — it returns its findings and writes nothing. The doc leg dispatches no `doc-writer` and commits nothing; the test leg runs no agreement round and writes no intent. The test leg still labels each finding fact or judgment, returning that split directly to the caller instead of running the round. The code leg reads the same `--chained` signal: it runs no `git add -N :/` and never enters scope mode, whatever the invoking checkout's `HEAD` is, which keeps the leg's path resolving to ad-hoc standing code or an ad-hoc diff, never a live run's own. The config leg needs no signal either — `/superdev:setup check` already writes nothing, so the mode is already the chained posture. The sweep's own intent is the run's only write. Each leg's return carries its **Unread line**, chained or not. Each surface's unchained behaviour is unchanged (ADR 0068).
_Avoid: "dry run" (the leg does its real work, it just does not act on it), "read-only mode" (every leg's reviewers are already read-only; this is about the surface's own writes)_

**Unread line**: the `Unread:` line that ends every report of a reader handed a set of variable size — `final-reviewer`, `doc-reader`, `test-auditor`, and `test-gap-auditor` — on every dispatch. It reads `none`, or names each path of the handed set the reader did not apply its pass to as a whole, repository-relative, a subtree where the whole subtree went unread. A file read at an offset and limit under the reader's economy rules still counts as read once the pass covered all of it. The line stays the report's last, and a clean verdict prints only beside `none`. `final-reviewer` is the exception: it keeps its `Ready to merge?` verdict beside unread paths, and its Reasoning line says the verdict covers what it read. A report with no such line has **not reported** what it read, which is never read as `none`. A surface whose reader did not run states `not run` with its reason. A line from a scope re-review names the range it covers. The surface that dispatched the reader relays the line, and a reader's work done inline after a denied dispatch states its own. It gates nothing. `/superdev:sweep` reconciles each leg's line against its size caution, a forecast made before any leg ran.
_Avoid: "coverage" (that names test coverage and review coverage), "truncation" (a reader can leave a path unread by choice as well as by running out of context)_

## Doc loop

**Audit**: the reader-first mode of `/superdev:document` (invoked as `/superdev:document audit`). The doc-reader reads the whole audit set cold and grounds every claim against the repo before any doc-writer involvement. Findings get one doc-writer fix round, except under **Chained posture**. Where that round made a **clarity edit**, a second reader run looks for missing facts, and one more writer run restores them (ADR 0373).
_Avoid: "full reader-test" (the mechanism, not the mode), "doc review" (review is the code-review family)_

**Audit set**: the file set an audit reads: the documentation convention's own tree (`AGENTS.md` hierarchy, `README.md`, `CONTEXT.md`, the invariant register, a marked target architecture, local KB pages) by default, extended per repo by an `## Audit set` section in `docs/agents/documentation.md`. On a remote knowledge base it also holds each live page the outline names. Of those live pages it leaves out a placeholder entry, an **aggregate page**, and a page that another scope has staged (ADR 0373).
_Avoid: "doc tree" (that is only the default, and the set may include other prose surfaces)_

**Drift assertion**: a deterministic check in the repo's test chain that a mechanical fact holds (a link or section target resolves, a number is unique, a file or command exists, a property of code or configuration holds) or that shipped prose carries no forbidden form. It never asserts how a positive clause is worded (ADR 0153).
_Avoid: "drift test" (it is an assertion inside the existing chain, not a suite), "consistency check" (too generic, because that names a review lens)_

**Bootstrap** (mode): the brownfield-seed mode of `/superdev:document` (empty args, `AGENTS.md`-hierarchy convention, root `AGENTS.md` absent). The doc-writer seeds the root and child `AGENTS.md` files from the existing code and proposes `CONTEXT.md` candidate terms, which the controller confirms or prunes with the user before committing. A range or area invocation never bootstraps.
_Avoid: "init", "scaffold" (bootstrap seeds from what already exists, and it does not scaffold empty structure)_

**Writing standard**: the prose style the doc agents apply, recorded as a pointer in a `## Writing standard` section of `docs/agents/documentation.md`. The value is `controlled` (the language-neutral rule set shipped as `references/controlled-prose.md`, merged from ASD-STE100, the tekom rule catalogue, and the *Handbook of Technical Writing*), a repo-relative path to the project's own style guide, or `none`. It binds only the prose an agent writes or rewrites in that dispatch, a **clarity edit** included, never untouched text (ADR 0012).
_Avoid: "style guide" (that names one possible value, a repo's own file, not the config), "STE" (one of the three sources, not the standard), "tone" (a voice property, where the standard governs form), "linter" (there is no deterministic check, and the doc-reader is the verifier)_

**Clarity edit**: a rewording of accurate documentation text that removes a named defect and loses no fact. The defect is a fact stated twice, words that carry no information, a sentence with two readings, or structure that hides the point. Length is never a defect (ADR 0373, INV-0290).
_Avoid: "shortening", "tightening" (each names length, which is never the reason), "correction" (that changes text that is wrong)_

**Content type**: the kind of information a passage of documentation carries: `interface` (what a part is called), `reference` (data the reader looks up), `conceptual` (why the thing exists and when to reach for it), `procedural` (the steps to perform a task). Shipped as `references/content-types.md`, a lens both doc agents read at dispatch. The doc-writer applies it, and the doc-reader flags an absent conceptual layer as `conceptual:` in its cold read (ADR 0014). Unlike the **Writing standard** it is never configurable and never `none`: coverage is a completeness property, not a style one.
_Avoid: "doc type" (the type classifies a passage, not a whole file, and one `AGENTS.md` carries several), "information type" (the DITA term for a stricter topic-level schema superdev does not adopt), "section"_

**Staged page**: one knowledge-base page `/superdev:document` writes as a `.md` file to `.superdev/kb-pending/<scope>/` in the repository's main working tree, instead of sending to a remote backend. `scope.js staging <scope>` resolves that directory from any checkout, so a page staged from a scopetree survives the scopetree's removal (ADR 0119). It carries YAML frontmatter with the page `title` and an `action` of `upsert`, `patch`, or `delete`, and a markdown page body below it; a `.md` file there without both, such as an operator's note, is no staged page and counts as none (INV-0217). An optional `parent` names the title of the page it is created under (ADR 0109). On a knowledge base whose hierarchy is body links, a page that names a `parent` also carries `parent-section` and `parent-link`, the **parent link** publish-kb writes into that parent (ADR 0168). A `patch`'s body is one section of an **aggregate page** (ADR 0027). The filename and path rules live with the staging commands. The page waits until `/superdev:publish-kb` applies it, which is the only path by which superdev writes to a remote backend. A local `docs/kb/` backend produces none, because its pages are repository files (ADR 0023). A staged `upsert` records the hash of the live body it was built from, and `/superdev:publish-kb` refuses it when that body has changed, or when it records none and the page exists (ADR 0094). The reader test reads every staged page whose action is not `delete` against the scope's code before publish (ADR 0219).
_Avoid: "draft" (a draft is unfinished, and a staged page is final and merely held), "pending page" (that names the state, not the artifact)_

**Merge stamp**: the record in a scope's staging directory of the commit its squash merge landed as on the base, written by `/superdev:ship`. `/superdev:publish-kb` measures from it whether the base has moved past the code the scope's staged pages describe (ADR 0302).
_Avoid: "staged-at" (the pages are staged before the merge, and the stamp names the merge)_

**Parent link**: the list-item line in a parent page's body that links one child page, on a knowledge base whose configuration declares `- **Hierarchy:** links` because its backend cannot nest pages (a Forgejo wiki). A staged page carries it as `parent-link`, written whole in the link form the configuration states, together with `parent-section`, the ATX heading in the parent it belongs under. A `{sub_url}` placeholder in its link target is filled by `/superdev:publish-kb` from the child's own `find` answer. `/superdev:publish-kb` adds it to the live parent after the child lands, and removes it when the child is deleted. A parent links a child when one of its list items has link text equal to the child's title, whatever the link's target spelling (ADR 0168, INV-0170, INV-0164).
_Avoid: "nesting" (that is the Confluence model `parentId` serves), "index entry"_

**Topic page**: a knowledge-base page the outline names explicitly, holding one subject a reader looks up, such as tests or review. Every scope whose change touches the subject extends that page, so the page outlives the feature that first wrote it. A subject no outline entry covers gets a new outline entry first, never a page of its own.
_Avoid: "feature page", "mechanism page", "feature specification" (each names the per-feature page this replaces), "hub page" (a page of links over other pages)_

**Aggregate page**: a knowledge-base page many scopes each contribute one section to, rather than one a single scope owns end to end: an index, a changelog, a glossary. The knowledge-base outline marks which pages aggregate, and `/superdev:setup` asks. A marked page is staged one section at a time (`action: patch`) and merged into the live page by that section's heading. The doc-writer reads no aggregate page's live body, so it cannot see the sections other scopes already wrote. Replacing the page wholesale drops those sections (ADR 0027).
_Avoid: "shared page" (every page is shared with its readers, and what distinguishes this one is many writers), "index page" (an index is one instance, not the class)_

**Positive absence**: the verdict that a knowledge-base page genuinely does not exist, as against a backend that could not answer. A **Backend command contract**'s `find` template asserts it with a distinct exit code, so every accidental path — a transport error, a filter that matches nothing on an authorization failure — falls through to "could not answer" and leaves the page staged. It is the one verdict that lets `scripts/publish-kb.js` create a page, which is why creating on anything weaker is what drops an **Aggregate page**'s other sections (ADR 0027, ADR 0069).
_Avoid: "not found" (that is what a 404 says, and a 404 from `read` for a title `find` listed is a read failure), "missing" (implies something went wrong, where this is a settled fact), "empty result"_

**Inline doc pass**: the documentation pass a `lite` run performs in the controller's own context, as its playbook's last step, instead of through a dispatched doc-writer. It follows `references/doc-pass.md` and is recorded as the ledger's `**Docs:**` line. The pass writes the docs it changed or judged current to the run root's `docs-current` list, then records `**Docs:** inline@<sha>` at the scope tip. The pass is fresh while every commit after `<sha>` is a conflict-free base merge and no `docs` criterion is open. A fresh pass means `/superdev:document` dispatches no doc-writer and the doc-reader tests the list. Otherwise `/superdev:document` dispatches the doc-writer as on any run. On every live run `/superdev:document` hands the doc-reader the scope's own commits as its commit range. The reader then judges the doc lines the inline pass added against the writing standard (ADR 0031, ADR 0219, ADR 0301). A `full` run never performs one, because its parallel slicetrees collide on shared doc files.
_Avoid: "inline documentation" (that names code comments), "doc step" (names one step of any pass, not this tier's arrangement)_

## Backends

superdev is tool-agnostic: its backends are pluggable, each chosen by `/setup` and recorded under `docs/agents/`. The commands and agents never hardcode one.

**Agent skills block**: the `## Agent skills` section of a repository's root instruction file, holding the project's rules in full. It has one section per topic and serves any agent that works there. It is a derived copy of the `docs/agents/` documents, which own the rules (ADR 0348, INV-0273).
_Avoid_: root block, skills index

**Seed** (seed template): a backend-config template file under `references/` (for example `issue-tracker-jira.md` or `code-management-github.md`) that `/setup` reads and fills in with repo-specific specifics to produce the matching `docs/agents/*.md`. Adding a backend means a new seed plus the setup step that consumes it.
_Avoid: "template" alone (too generic), "backend file" (that names the `docs/agents/*.md` output, not the `references/` input)_

**Seed gap**: a seed section with no matching section in the configured `docs/agents/*.md` document, or a seed rule that a matching section lacks or contradicts. Sections match by concept, not by exact heading. A fill-in value, setup-facing instruction text, and a section only the document carries are not gaps. A rule that differs by tool names alone is no gap either: a `/superdev:setup` re-run offers it in the file's one diff of tool-name removals. A **Store-generic rule** can be a gap too. Setup finds it with `scope.js moved-rules`. The document still carries the rule in full under a **Moved rule name**. Applying the gap removes the rule. `/superdev:setup check` reports seed gaps, and a `/superdev:setup` re-run offers each one (ADR 0107, ADR 0339).
_Avoid: "seed drift" (drift names a fact the repository no longer supports), "missing section" (a gap can be a stale rule inside a present section)_

**Extra section**: a `##` section of a configured `docs/agents/*.md` document that matches no section of its **Seed** by concept. A match in doubt counts as matched. A section that `/superdev:setup` writes or a command reads is no extra section. It is no **Seed gap** either. A `/superdev:setup` re-run offers to delete it or keep it. One whose end is unknown, or whose heading stands twice, gets no offer (ADR 0350).
_Avoid: "outdated section", "leftover section" (the comparison does not show who wrote it)_

**Seed deviation**: a seed gap, or another offer of a `/superdev:setup` re-run, that the operator declined on purpose. The document's own `## Seed deviations` section records it with the operator's reason. A `Kept section:` bullet takes no reason from the operator. `/superdev:setup` lists it as recorded and never offers or reports it as a gap again. A deviation naming a moved rule keeps that rule in full in the document, whose own statement then overrides the contract's. Some bullets are never stale. They name a **Moved rule name**, the tool-name removal, or the target-architecture marker. They can also name a topic or the opening paragraph of the **Agent skills block**. A `Kept section:` bullet records an **Extra section** the operator kept. A backend switch drops every deviation except a `Kept section:` bullet, which moves with its section. The switch writes no such bullet for a section that the new document already covers (ADR 0107, ADR 0350, INV-0107).
_Avoid: "override", "exception"_

**Stale deviation**: a `## Seed deviations` bullet that names no rule in the current seed, for example after a plugin release renames the rule. A `Kept section:` bullet is one only once the document lacks the section. `/superdev:setup check` lists it and never reports it as a gap. A `/superdev:setup` re-run offers to drop it or keep it, and offers a kept one again until it is dropped (ADR 0107).
_Avoid: "orphaned deviation", "dead deviation"_

**Store-generic rule**: a slice-store rule whose meaning holds on every backend: a verdict, a guard, a read rule, or a failure rule. The generic contract that owns its concept states it once, and a store seed states only its backend's calls, field mapping, and quirks (ADR 0339).
_Avoid: "shared rule", "common rule"_

**Moved rule name**: the bold name a **Store-generic rule** carried in a store document before its generic contract took it over. The contract heading that states the rule names it, so a citation of the name resolves there when the store document states no such rule. A store document that still carries the rule under that name holds a moved rule `/superdev:setup` offers to remove (ADR 0339, ADR 0348).
_Avoid: "pointer", "placeholder", "redirect"_

**Slice store**: the backend where a feature's plan and slices live: an issue tracker. Configured in two documents: `docs/agents/issue-tracker.md`, the **store document**, holds the calls every command makes, and `docs/agents/issue-tracker-plan.md`, the **plan document**, holds the calls that file planned work (issue creation, the anchor-line writes, the assignee, the tag rewrite, append mode, and the plan revision). Each has its own seed: `issue-tracker-<backend>.md` and `issue-tracker-<backend>-plan.md`.
_Avoid: "issue tracker" as the concept name (that is one backend), "database"_

**Repository component**: the slice-store value that marks an issue as this repository's, for a store several repositories share — a Jira component, set on every issue superdev creates and required by every query it runs. Optional: a store one repository owns names none. Recorded in `docs/agents/issue-tracker.md`.
_Avoid: "component" alone (that names a unit of code, **Component** above), "project" (the shared store itself)_

**Shared anchor**: a scope anchor with slices from more than one repository, each slice under its own repository's **Repository component**. Each repository runs its own scope against it. A run owns only its repository's slices and the Definition-of-Done lines they deliver. The anchor closes once every repository's slices are closed and every line on it is settled. An anchor counts as shared only for a repository that has a Repository component.
_Avoid: "multi-repo epic" (an anchor need not be an epic), "cross-repo scope" (each repository still runs its own scope)_

**Integrating repository**: the repository that owns a Definition-of-Done criterion that holds only when several repositories on a **Shared anchor** work together. Its tagged slice waits on the criterion's slices in every other repository, over its own repository's blockers and **Gate**s. The criterion stays whole and carries only the integrating repository's slices, so its run verifies that the pieces work together (ADR 0311).
_Avoid: "E2E owner", "lead repository" (no repository leads the anchor)_

**Sibling repository**: another repository in this repository's Jira project that a feature can spread across, recorded by `/superdev:setup` as this repository's sibling: its **Repository component** in the tracked store document, its checkout path, where the machine has a checkout, in the **Operator configuration**. Each repository records its own siblings and writes into none of them. A shared anchor's lookup from a sibling covers its own component and every recorded sibling's, so a checkout owning no slice of the anchor finds it too. Distinct from a participant of one anchor, a repository holding slices of it, and from a **Sibling surface**, which is text in one checkout (ADR 0310).
_Avoid: "home repo" (any sibling can start the work), "satellite"_

**Conductor**: the session running `/superdev:conduct` for a feature on a **Shared anchor**, from any **Sibling repository**'s checkout, one owning no slice of the anchor included. It starts every participating repository's chain as a headless `claude -p` session inside that repository's checkout, relays each session's questions to the operator, and clears **Gate**s. It builds no slice and writes no run root (ADR 0303, ADR 0310).
_Avoid: "orchestrator" (the glossary avoids it for the **Controller**), "driver"_

**Conduct record**: the conductor's local state for one feature, kept git-ignored in the conductor's checkout and written only through a `scope.js` verb. Per repository it holds the checkout path, the Repository component, the running command, the resumable session id, the live session id of a session running now, a pending relayed question, and the last end. It holds the **Child deadline** for every session it starts or resumes. Per gate it holds the released version. Each repository's ledger and the slice store win over it (ADR 0303).
_Avoid: "conductor ledger" (the ledger is one run's), "manifest"_

**Live session**: the participant's session the conductor started and has not yet seen end. The conductor chooses its id before the start and keeps it in the **Conduct record** until the end, so a status read can find its transcript and a rerun can ask Claude Code whether it still runs (ADR 0318).
_Avoid: "active session" (Claude Code's own session list says active for every session it lists)_

**Sibling poll**: the conductor's timed re-weighing of every participant that waits on a sibling blocker no gate marks, repeated while another participant's session runs, so a sibling slice that turns Done mid-session starts its waiting participant.
_Avoid: "gate poll" (a gate clears by its own read, never by Done), "heartbeat"_

**Child deadline**: the wall-clock limit on one headless `claude -p` process that the afk driver or the conductor starts or resumes. The operator sets it once, when the **Afk record** or **Conduct record** is created, and every start and resume of that run takes it. It counts per process, so time a conducted session spends ended, waiting on a relayed answer or a **Gate**, never counts. A child that outlives it is stopped with every process it started, and its end reads as a timeout (ADR 0336).
_Avoid: "timeout" alone (a Bash call and a test run each have their own), "budget" (that names spend, which the deadline does not bound)_

**Now line**: the one line `conduct status` prints per participant naming the newest tool call in that participant's session, who made it, its age, and whether it is still running, read from the session's transcript. The conductor relays it to the operator as data from that repository (ADR 0318).
_Avoid: "live view", "activity feed"_

**Conducted run**: one chain-command invocation carrying `--conducted`. It runs as an **Unattended run** does, standing answers included, except that where an unattended run would block it makes a **Relayed stop** (ADR 0304).
_Avoid: "headless run" (that names the process, not the posture)_

**Relayed stop**: the end of a conducted session at a question: one line naming the question, no blocked status or block comment in the slice store, and the ledger step closed as a block closes it. The conductor shows the question to the operator and resumes the same session with the answer verbatim (ADR 0304).
_Avoid: "block" (a block writes the store), "pause"_

**Limited end**: the end of a conducted session that Claude Code stopped at a usage, session, weekly, or spend limit. It is no failure. Every participant shares one quota, so the conductor starts no further session and closes the run, naming the reset the limit message states. A rerun resumes the recorded session.
_Avoid: "failed" (a limit is not a crash), "timeout" (a **Child deadline** ends a session by wall clock)_

**Steering entry**: one numbered instruction the operator gives a participant's running **Conducted run** through the conductor: a hint or a stop. A hint is text an agent takes once as attributed data. A stop denies every later subagent call and the controller's dispatches, edits, and test runs until the conductor next starts or resumes that participant. The entry lives in a steering file beside the **Conduct record**. The participant's own hooks read it (ADR 0316).
_Avoid: "message" (a cross-session message is no steering entry), "interrupt", "kill"_

**Output tail**: the capped last lines of one test run's output. `scope.js test` keeps it in the run root, and nothing sends it off the machine (INV-0276). The run's **Run trace** record points at it. It is the generic record of why a run failed, and superdev reads no runner's output format.
_Avoid: "test log" (the runner's own report), "failure parse"_

**Gate**: a cross-repository blocker `/superdev:plan` marks with a kind on the gated slice. A `base` gate clears once the producer's pull request merged into the producer's own base branch. The conductor then fast-forwards that checkout's local base. A `release` gate clears once the `Version` command of the producer's deploy target prints a version other than the one it printed before the producer's merge. An unmarked cross-repository blocker is no gate (ADR 0305).
_Avoid: "release gate" for every kind, "hard dependency"_

**Gate-cleared line**: the `**Gate cleared:** <kind> <producer component> [<version>]` line the conductor writes on a gated slice when its **Gate** clears, the version only for `release`. It is the one thing that satisfies a gate (ADR 0305).
_Avoid: "Released line" (a `base` gate releases nothing)_

**Outside blocker**: a native blocker relation on a slice or a scope anchor that names an issue outside the feature: no slice beneath the feature's anchor, and on a shared anchor no slice of another participating repository. It holds the slice, or for an anchor the whole feature, until the issue it names is closed for a reason other than abandonment. A blocker the store cannot read holds too. Every place that holds work on one names it by repository and number, and the operator removes the relation on the host to proceed. It sits beside the **Anchor dependency**, a separate relation (ADR 0330).
_Avoid: "external dependency", "foreign blocker", "sibling blocker" (a slice of another repository under the same shared anchor, with its own rules)_

**Issue-type role**: what an issue does for superdev in a slice store with typed issues — scope anchor, slice, or triage record. Each role names the issue types it allows, each with a one-line "use for", the first being the role's default; superdev creates an issue only in a type its role allows and counts an issue of any other type as none of its own (ADR 0195).
_Avoid: "issue type" for the role (one role allows several types), "kind"_

**Assignee**: the slice-store account every issue a run creates is assigned to. It is a single store-native identifier (a login for Forgejo or GitHub, an `accountId` for Jira), read from **Operator configuration**, resolving to the API token's own identity when unconfigured and disabled by `none`. Configuration rather than a slice field, applied at creation to the epic and every slice. The one later write over the epic and slices is the **Claim** `/superdev:implement` makes. How a given store applies it is stated in that store's own `## Assignee` section, which specialises `assignee.md` → *Assignee* (ADR 0010, ADR 0073).
_Avoid: "owner" (too generic), "creator" or "reporter" (the store already records who filed the issue, and assignee is who owns it), "reviewer" (a pull-request role, owned by the code host)_

**Claim**: the **Assignee** a scope anchor, a **Triage record**, a **Plain issue**, or an **Intent record** carries, read as who does the work. Such an issue is claimed by someone else when it has at least one assignee and the operator's own identity, resolved as the **Assignee** resolves, is none of them. An unassigned one is unclaimed. `/superdev:implement` writes the claim on an anchor when it creates or adopts a run. It first reads the anchor's assignees a second time, just before the ledger write. It replaces the assignees of the anchor and every open slice beneath it with the operator. The **Inline off-ramp** writes the claim on each record its work started from, once its worktree is cut (ADR 0362). `/superdev:status` reads the claim to keep another person's work out of the recommended move (ADR 0281).
_Avoid: "lock" (the **Run lock** is a local file, and a claim lives in the slice store), "reservation", "ownership" (the store's own word for who filed or holds an issue varies by backend)_

**Operator configuration**: `.superdev/info.json`, the untracked, repository-local file holding what belongs to the person running superdev rather than to the repository. It holds the **Assignee**, with the name the slice store holds for that account as its display-only `displayName`. It also holds the operator's tea login for a Forgejo knowledge base and the sibling checkout paths (`issue-tracker.siblings`). The time bounds superdev applies (`code-host.pushTimeoutMs`, `knowledge-base.timeoutMs`) and the **Test slot** count (`verification.testSlots`) stand there too. It is the only place superdev reads a setting from, since superdev defines no environment variable as a setting (ADR 0207). `SUPERDEV_STEER_FILE`, which the conductor sets for a child session, is no setting. Keyed by role (`issue-tracker`, `code-host`, `verification`, `knowledge-base`), and untracked by construction, because `.superdev/` is git-ignored. Distinct from the tracked `docs/agents/*.md` configuration, which states what the whole team shares (ADR 0073).
_Avoid: "user config" (superdev's user is the repository, not the person), "settings", "profile", "credentials" (tokens stay in an environment variable or the host CLI's login, and never enter this file)_

**Deploy posture**: what `/superdev:ship` does with a feature's deploy targets once the pull request has merged, stated once for the whole repository in `docs/agents/deployment.md`. `none` deploys nothing. `manual` prints each target's command and records the target as pending, because the operator deploys outside superdev. `auto` runs each target's command in a tree checked out at the merge commit. `/superdev:setup` defaults to `manual` and never to `auto`. A repository with no `docs/agents/deployment.md` reads as `none` (ADR 0101, INV-0098).
_Avoid: "deploy mode" (a second name for the same thing), "CI" (superdev asks the host nothing about a deploy), "release" (a release batches every merged feature, and a deploy belongs to one feature)_

**Deploy target**: one named row of `docs/agents/deployment.md`'s targets table. It gives the command that deploys it and how to reach it read-only for verification. A feature's scope anchor lists the targets it deploys to on its `**Deploy:**` line, in deploy order, or carries `**Deploy:** none`. `/superdev:plan` or an **Inline run**'s setup writes that line, and `/superdev:ship` reads it from the anchor when it runs (ADR 0101).
_Avoid: "environment" (a target is one deployable unit, and one environment may hold several), "host" (a target need not be one machine)_

## Plugin surface

**Model-invocable surface**: a skill the model can start on its own through the Skill tool, as against one only the operator can, by typing its slash command. Every skill is one unless its frontmatter carries `disable-model-invocation: true`. Each chain step, `/superdev:setup`, `/superdev:plan`, `/superdev:verify-ship`, `/superdev:wrap-up`, and `/superdev:publish-kb` stay model-invocable (INV-0066, ADR 0253). `/superdev:plan` and `/superdev:implement` start `/superdev:setup` and `/superdev:plan` through the Skill tool. `/superdev:brainstorm` and `/superdev:plan` start `/superdev:implement` through it on an **Inline run** alone. The main loop dispatches a chain step that runs as a **Step agent**, with no Skill tool.
_Avoid: "auto-invoked" (that names implicit activation by description match, a different property), "callable", "public"_

**Shipped tree**: the `plugin/` subdirectory, which is everything an install of `superdev` copies and nothing else. The marketplace manifest's `source` names `plugin` as its `path`, at the release tag its `ref` pins (ADR 0131). The optional `superdev-view` install copies `mods/superdev-view/` the same way (ADR 0276). Everything else, such as `tests/`, `scripts/`, and `docs/`, is maintainer-only and reaches no user.
_Avoid: "the plugin" (that names the product, not the tree), "dist", "build output" (there is no build step)_

**Test slot**: one place in a repository's pool of concurrent test runs, kept in the git common dir and shared by the main checkout and every worktree. The `test` and `prepare` verbs each hold one while their command runs and wait while none is free. The count is the **Operator configuration**'s `verification.testSlots`, 1 when absent. A slot whose holder died is free again, and so is a slot whose holder's pid now runs another process (ADR 0291, ADR 0317, INV-0212).
_Avoid: "lock" (a lock has one holder, and a pool has a count), "semaphore" (the mechanism, not the domain term)_

**Test seam**: code in the **Shipped tree** that exists only so superdev's own suites in `tests/` can drive it: an environment variable only a test sets, a parameter or default value only a test passes or relies on, an option only a test uses, an export nothing requires, or a comment that names a suite. The shipped tree carries none (ADR 0154). The exports a suite requires and the `require.main` guards are the module interface ADR 0059 chose, not test seams. A test reaches a branch a seam used to expose by substituting on its own side.
_Avoid: "test hook" (a hook is a Claude Code event handler), "test mode", "debug flag"_

**Guardrail**: one of the deterministic Node hooks in `plugin/hooks/`, wired by `hooks/hooks.json`, that decides a tool call or a session event with no model judgment involved.
_Avoid: "hook" alone (Claude Code's word for the wiring point, which also covers hooks superdev does not ship), "check" (that names a `Check:` proof or a drift assertion)_

**Step agent**: the plugin agent one chain step after implement runs as, in a fresh context: review in scope mode, document, submit-pr, ship, verify-ship, or wrap-up. The main loop dispatches it, relays its questions to the operator, and returns each answer to it, except the answer to a ship question from a step other than ship, which the main loop acts on itself; per step the main loop gains only its result, and it acts on one **Step marker** per return (ADR 0333).
_Avoid: "step skill" (the skill is the thin entry that dispatches it), "chain subagent"_

**Step marker**: the one `step:` line a **Step agent** ends its reply on: `next <step> <args>`, `question <line>`, `ship-question <line>`, `stopped`, `done <stage>`, or, from submit-pr's draft open before the review, `draft open` or `draft none <reason>`. It names the successor or the stop, and it is never a consent (ADR 0333).
_Avoid: "conducted marker" (the `conducted:` line a conducted session prints, onto which the main loop maps a step marker)_

**Recorded consent**: the merge consent `scope.js merge` reads for a scope before it merges: a typed `/superdev:ship` or a yes to the ship question, each written by `scope.js` from what a hook received from Claude Code, or **Quoted consent**, or **Carried consent**, or **Afk consent** (ADR 0334, ADR 0345).
_Avoid: "ship yes" (one source of it), "merge permission" (a platform permission prompt)_

**Quoted consent**: the merge consent an operator gives in their own words at any point of an attended run. `scope.js` records it only where the session transcript shows that the operator typed the whole message the main loop quotes. It outlives the submit step, and it covers the deploy posture, deploy targets, the anchor's deploy line, and named CI checks standing when it was given (ADR 0345).
_Avoid: "free-text consent" (names the form, not the proof), "pre-approval" (it also counts after the ship question), "advance consent"_

**Card**: a question asked through Claude Code's `AskUserQuestion` tool, answered with a click. It carries only a **Required question** whose question fits one line and whose labels are one to five words (ADR 0338).
_Avoid: "popup", "dialog", "click question"_

**Required question**: a question a skill requires by name, with a fixed option set it keeps every time: the ship question, a release question, a setup choice. It goes on a **Card** where it fits one and the tool is present, and in prose otherwise (ADR 0338).
_Avoid: "fixed ask", "mandatory question"_

**Composed question**: a question the agent words itself during an interview, stating its recommended answer and why. It is always asked in prose (ADR 0122, ADR 0338).
_Avoid: "interview card", "option question"_

**After-step check**: the `scope.js` comparison of the main checkout with a baseline taken before a dispatch. It runs after each step-agent dispatch the main loop makes and after each implementer dispatch of a live run, at either tier. It covers the checkout's HEAD and status, its git configuration and hooks, its refs, and its worktree list. It leaves out each difference a live run's own work explains. A finding becomes a `**Degraded:**` bullet, and the chain continues (ADR 0334). The check observes a change during the dispatch and cannot attribute it to the dispatch. Each finding therefore names every other live Claude Code session working in a worktree of the repository at the baseline or at the check, or with no working directory in its listing row, or says that none was live, or that the sessions could not be read. A name that holds `superdev` reads `another session` in the bullet (INV-0269).
_Avoid: "tree guard", "fence" (both prevent a call; this check reports)_

**Feature label**: a store's own per-feature grouping label, carrying the feature's **Scope name**, on a store with no native parent link (Forgejo). The store document alone defines it and maps a scope anchor's reference to it. GitHub and Jira carry none: they group a feature's slices by parent (ADR 0332). It lives only while the feature has open work (ADR 0321).
_Avoid: "epic label" (`epic` is a different label on one backend, marking which issue is the anchor), "tag", "component"_

**Scope name**: a feature's **change type** and scope slug, `<type>/<slug>`. It names the scope branch, it is the value of the scope anchor's `**Scope:**` line, and every local record (the ledger's `**Branch:**` line, the conduct and afk records) is keyed on it. It is a local name: the feature's identity in the store is its scope anchor's reference (ADR 0332).
_Avoid: "feature label" (a store's grouping label, which GitHub and Jira do not carry), "branch name" (the scope name names the branch; the branch is a git object)_

**Type label**: the fixed label naming a change type, `<type-prefix><type>` (default `type:feat`), that a scope anchor carries on a store with a native parent link. One exists per change type, created once and never deleted, and it marks its issue as planned work (ADR 0332).
_Avoid: "feature label" (per feature, where the type label is per change type), "test-applicability label" (`docs` there is a slice class, not a change type)_

**Change type**: the Conventional Commits type of what a feature does to the codebase: `feat`, `fix`, `refactor`, `docs`, `perf`, `test`, `build`, `ci`, `chore`, `style`, or `revert`. `/superdev:plan` picks it, it leads the **Scope name**, and it is the scope branch's first segment (`<type>/<scope>`), so the branch and the **Type label** name the kind of work the feature does. It names branches and labels only; the text of a commit or a pull-request title follows the **Commit convention**. `references/scope-mode.md` owns the set. `hooks/scope-prune.js` matches it only on its pre-CLI fallback path, when a scope's ledger carries no `**Branch:**` line to read the branch from directly (ADR 0007).
_Avoid: "commit type" (it labels the feature, not one commit), "category", "kind"_

**Status map**: the agreed mapping from superdev's canonical slice lifecycle (`todo`, then `in-progress`, then `in-review`, then `merged` or done, plus `blocked`) to an issue tracker's real statuses, and how each move reaches its status. Jira's map holds status names only, and each move resolves its transition from the target status when it runs (ADR 0327). Captured by `/setup` for issue-backed slice stores, recorded in `issue-tracker.md`, walked by `/implement` at each lifecycle point.
_Avoid: "status mapping", "workflow" (too generic)_

**Code host**: the backend the scope branch pushes to and where the pull request or merge request opens. Configured in `docs/agents/code-management.md`.
_Avoid: "code-management" (that is the doc slug), "GitHub" (that is one host)_

**Commit convention**: a repository's rule for the messages superdev writes there: commits, merge commits, and pull-request titles. It is the prose rule, with one example per kind, in `docs/agents/code-management.md`'s `## Commit messages` section; a repository without that section follows Conventional Commits (ADR 0284).
_Avoid: "commit format", "commit standard", "commit style"_

**PR posture**: the three-state config value controlling how `/superdev:submit-pr` opens the PR: `draft` (open as draft), `ready` (open ready-for-review), or `push-only` (push the branch, skip opening a PR). Set per code host during `/setup`, recorded in `code-management.md`. Where the repository names a CI check, the run opens a draft before the scope review, except under `push-only`. `/superdev:submit-pr` applies the posture when it takes that draft over (ADR 0360).
_Avoid: "PR mode", "draft mode" (only one of the three states)_

**Knowledge base**: the optional human-first record, organized as **topic pages**, distinct from the agent-first `AGENTS.md` docs. It may be `none`. The doc-writer reconciles it, and writes a remote backend's pages as **staged pages** rather than sending them. `/superdev:publish-kb` is the only command that writes to a remote backend (ADR 0023).
_Avoid: "docs" (too broad, because the AGENTS.md tree is separate), "wiki" (that is one KB)_

**Backend command contract**: the five named shell command templates — `find`, `read`, `create`, `update`, `delete` — a remote knowledge base declares under the `## Commands` section of `docs/agents/knowledge-base.md`, one `### <verb>` subsection each. `/superdev:setup` writes them and `scripts/publish-kb.js` is the only runtime reader: it resolves a verb by heading name, never by position, runs it under `sh -c` with `sh` resolved from PATH (ADR 0150), and passes every value in one JSON file, the template's `$1`, rather than interpolating it (ADR 0207). Every one of the five runs under a time bound, and a call that exhausts it stops the batch rather than costing that bound once per staged page (ADR 0130). A backend declaring no `read` template can carry no **Aggregate page**, because nothing can fetch a live body to merge into (ADR 0069).
_Avoid: "backend config" (that is the whole `docs/agents/knowledge-base.md`, of which this is one section), "hook" (a hook is a shipped guardrail the harness fires)_

**Response shape**: a fixed layout for a message a command shows the operator, defined once in `references/response-shapes.md`. A skill cites the shape it uses and restates none of it (ADR 0113).
_Avoid: "template" alone (a knowledge base's **Backend command contract** templates are shell commands), "output style" (a Claude Code setting that changes every session, not one command's message)_

**Next block**: the `### Next` section that closes a covered command's last message, holding the next command and one line on what it does, defined once in `references/response-shapes.md` (ADR 0113, INV-0111).
_Avoid: "handoff" (run handoff is the closing procedure of an execution playbook), "call to action"_

## Roles

The subagents the controller dispatches. Each runs in isolated context and only its result returns. **Controller** and **Final-reviewer** carry discipline beyond their name, defined under _Controller discipline_ and _Review discipline_ above.

**Implementer**: builds **one** slice test-first (TDD), the laziest version that works. Never merges.
_Avoid: "developer", "coder"_

**Test-reviewer**: the second reviewer of a scope's first full review, absent from a **One-reader review**. It reads the changed test files beside **Final-reviewer**, which reads the code, and judges whether each test proves what its name claims. It is read-only and runs no test (ADR 0359).

**Slice-reviewer**: per-slice correctness gate (full tier, `behavior` slices). It verifies against the slice's acceptance, reads the slice's recorded runs in the run trace, and reads the produced artifact, hunting uncovered input. It runs no test.
_Avoid: "reviewer" (unqualified, so say which)_

**Simplicity-reviewer**: the over-engineering reviewer. It names what to delete and what a standard-library or native feature replaces; its findings are advisory and gate nothing. Read-only. `/superdev:review` alone dispatches it. In a `full` run the first `slice-reviewer` pass over each `behavior` slice applies the same lens itself. The warranted cuts join that review's findings as harmless ones (ADR 0138, ADR 0361). A **One-reader review** has none, because its reader applies the lens (ADR 0370). `/superdev:review` also skips the dispatch on a full-tier scope whose every slice is `behavior` and that holds no slice built at `lite`. `final-reviewer`'s Brevity axis covers the cross-slice case there. A full-tier scope with a `mechanical` or `docs` slice, or with a slice built at `lite`, gets the whole-scope dispatch a `lite` scope gets (ADR 0210, ADR 0375). `lite` has no per-slice review, so `/superdev:review`'s whole-scope dispatch is the only pass it gets (ADR 0037).
_Avoid: "the simplicity review" unqualified (name the tier, because which site runs is what differs); "linter", "critic"_

**Doc-writer**: reconciles the in-repo docs (the AGENTS.md tree) and the knowledge base with the merged code, removing stale text. Run by `/document`.
_Avoid: "documenter", "technical writer"_

**Doc-reader**: the reader test, a fresh-context, read-only verifier that reads docs cold and checks their claims against the repo (paths, commands, described behavior). Its file list holds the docs the doc pass changed and each code file whose comments it rewrote. It also holds the docs the doc-writer judged current and a marked target architecture. Where the run reconciled the docs inline in place of the writer, that reconcile's docs take the place of the writer's. The main pass is a writer dispatch that is no fix round. There, a doc-writer can give no report when asked again and still leave a commit or a staged page. The docs it judged current are then unknown, and the report says so (ADR 0372). Every **staged page** under the run's staging path whose action is not `delete` is on the list too. It compares both sides of each **clarity edit** and reports a missing fact as `lost:` (ADR 0373). Run by `/document` after every doc pass (ADR 0219). Findings trigger one doc-writer fix round, and an **Audit** that made clarity edits is the one exception.
_Avoid: "doc-reviewer" (it tests grounding, first-read clarity, the writing standard, and named defects, not prose quality at large)_

**Gap audit**: the half of a **test audit** that finds untested code: a symbol no test reaches (`untested`), and a symbol whose tests leave a named argument class or scenario untested (`missing case`). It reads every tracked code file outside the test paths, statically, with no coverage tool, so every finding is a judgment labelled `static`. A gap belongs to one symbol, so the gap audit may split its source set into parallel batches, where the cost audit stays one pass (ADR 0162).
_Avoid: "coverage audit" (it measures no line coverage)_

**Test-auditor**: read-only. Prices a whole test tree in one pass against a duration table, naming what each test costs against what it proves. Dispatched once, over the whole swept set, by `/superdev:review-tests` (ADR 0066).

**Test-gap-auditor**: read-only. Reads a batch of source files with the list of test files, and reports each `untested` symbol or `missing case`, naming the symbol and the case. Dispatched by `/superdev:review-tests`, one per batch, in parallel (ADR 0162).
_Avoid: "test reviewer" (review is the code-review family; this prices cost, not correctness)_

**Slice-readiness-reviewer**: read-only, fresh context. Reads a plan's drafted slices and Definition of Done as the implementer who must build them. Dispatched by `/superdev:plan` before it shows the breakdown. What it reports is the **Slice readiness check** (ADR 0265), with the **Recommended tier** (ADR 0375).

**Intent-challenger**: read-only, fresh context. Reads the direction a brainstorm leans toward. Dispatched by `/superdev:brainstorm` at §4. What it reports is the **Intent challenge** (ADR 0265).

**Child agent**: a subagent that a dispatched superdev agent spawns itself, its **parent**. A child works in its parent's checkout, and an implementer's child sits at most one layer below it (INV-0257). The parent owns the child's work: its own report and self-check cover what the child did (ADR 0307).
_Avoid: "sub-subagent", "helper" (unqualified), "worker"_

**Dispatch prose**: the text a command sends to a subagent, as distinct from that subagent's own body. Both reach the model in one prompt, and the dispatch is the later, more specific instruction, so it wins a conflict between them. A behaviour contract stated in an agent body therefore also has to hold in every dispatch that reaches it (ADR 0035).
_Avoid: "the prompt" (ambiguous between the two halves)_

**Dispatch sizing**: the dispatcher's choice of the model and the effort one dispatch runs at, judged from the work it hands over. A value the operator names for a dispatch holds over that judgment. A choice left out takes the default the agent's definition states. `final-reviewer` and `test-reviewer` are never sized below their default (ADR 0357, INV-0282, INV-0283).
_Avoid: "tier" (the execution tier is `lite` or `full`), "model selection" (effort is half of it)_

**Prompt prose**: the text a model loads as instructions: a skill, an agent body, a reference either one reads, a `docs/agents/` file, a `CLAUDE.md` or `AGENTS.md`. A README, an ADR, this glossary, and a knowledge-base page are human-facing docs. `/superdev:review`'s skip rules count prompt prose as code, so `simplicity-reviewer` reads a diff that changes it (ADR 0267). A repository whose glossary defines **Prompt concept** adds a form check. `final-reviewer` and `slice-reviewer` judge the form of governed prompt prose by the controlled-prose sections `references/prompt-prose-form.md` names. That is the **Prompt-prose form** lens (ADR 0269).

**Prompt concept**: the unit of prompt prose in a **governed body**: an agent body, or a file this entry lists (ADR 0190, ADR 0270, ADR 0271).

The listed files are:

- `plugin/skills/review/SKILL.md`
- `plugin/references/review-scope-mode.md`
- `plugin/references/review-scope-holds.md`
- `plugin/references/review-scope-batch.md`
- `plugin/references/review-scope-denials.md`
- `plugin/references/review-scope-base.md`
- `plugin/references/review-scope-deferrals.md`
- `plugin/references/implement-lite.md`
- `plugin/references/implement-full-fix-cycle.md`
- `plugin/references/implement-full.md`
- `plugin/references/implement-full-resume.md`
- `plugin/references/implement-full-denied.md`
- `plugin/references/run-init.md`
- `plugin/references/run-handoff.md`
- `plugin/references/run-state.md`
- `plugin/references/scope-findings.md`
- `plugin/references/shipped-run.md`
- `plugin/references/scope-mode.md`
- `plugin/references/scope-branch.md`
- `plugin/references/merge-conflicts.md`
- `plugin/references/dod-ticks.md`
- `plugin/references/test-selection.md`
- `plugin/skills/ship/SKILL.md`
- `plugin/skills/submit-pr/SKILL.md`
- `plugin/skills/document/SKILL.md`
- `plugin/references/document-procedure.md`
- `plugin/skills/verify-ship/SKILL.md`
- `plugin/skills/wrap-up/SKILL.md`
- `plugin/skills/implement/SKILL.md`
- `plugin/skills/plan/SKILL.md`
- `plugin/skills/setup/SKILL.md`
- `plugin/skills/status/SKILL.md`
- `plugin/skills/brainstorm/SKILL.md`
- `plugin/skills/upgrade/SKILL.md`
- `plugin/skills/publish-kb/SKILL.md`
- `plugin/skills/review-tests/SKILL.md`
- `plugin/skills/sweep/SKILL.md`
- `plugin/skills/conduct/SKILL.md`
- `plugin/skills/afk/SKILL.md`
- `plugin/references/plan-contract.md`
- `plugin/references/store-records.md`
- `plugin/references/neutral-text.md`
- `plugin/references/assignee.md`
- `plugin/references/plan-authoring.md`
- `plugin/references/plan-extend.md`
- `plugin/references/plan-repair.md`
- `plugin/references/plan-revise.md`
- `plugin/references/plan-chain.md`
- `plugin/references/diagnosis.md`
- `plugin/references/design-sketch.md`
- `plugin/references/prototype.md`
- `plugin/references/cross-exam.md`
- `plugin/references/question-form.md`
- `plugin/references/prior-art.md`
- `plugin/references/domain-modeling.md`
- `plugin/references/doc-verification.md`
- `plugin/references/intent-handoff.md`
- `plugin/references/inline-offramp.md`
- `plugin/references/inline-run.md`
- `plugin/references/review-checklist.md`
- `plugin/references/review-design-lenses.md`
- `plugin/references/target-architecture.md`
- `plugin/references/simplicity-lens.md`
- `plugin/references/dependency-verification.md`
- `plugin/references/review-inline-fix.md`
- `plugin/references/write-probe.md`
- `plugin/references/prompt-concept-overlap.md`
- `plugin/references/prompt-prose-form.md`
- `plugin/references/test-cost.md`
- `plugin/references/test-gaps.md`
- `plugin/references/doc-pass.md`
- `plugin/references/response-shapes.md`
- `plugin/references/commit-messages.md`
- `plugin/references/delegation.md`
- `plugin/references/dispatch-sizing.md`
- `plugin/references/merge-approval.md`
- `plugin/references/agent-skills-block.md`
- `plugin/references/step-dispatch.md`

A prompt concept is a rule set with a clear boundary. Each one holds seven invariants:

- **Boundary.** It has a name, and its content clearly belongs to it.
- **Encapsulation.** It reads without any sibling. A pointer to another concept is a reference, not content.
- **No overlap.** No two sentences apply under the same condition and give the same instruction, in the body or in a reference section the body directs its reader to read. `prompt-concept-overlap.md`'s `## Prompt-concept overlap` states the test and how a reviewer grades a pair (ADR 0170).
- **Effect.** It changes what the agent does or outputs. Rationale and history are not prompt concepts.
- **Condition at the head.** When it applies is stated once, at its head.
- **No conflict.** No two concepts instruct differently for one situation without a stated precedence.
- **One term per thing.** One name stands for one thing, and it is this glossary's name where one exists.

A prompt concept is stated in at most three **main sentences**. Tables, lists, output templates, and code spans carry data, so the cap does not count them. The cap does not count the condition head either, the "Applies to …" sentence that states when the prompt concept applies. A heading may hold several prompt concepts. In a listed file, the numbered steps keep their order and hold the prompt concepts. A listed reference holds its prompt concepts under its headings, and inside its numbered steps where it has them. A prompt concept whose condition is its heading's condition or its step's trigger takes that condition as its condition head (ADR 0270).
_Avoid: "concept" unqualified (the invariant register's `Concepts` field names glossary terms), "section" (a heading may hold several), "rule" (one prompt concept may carry several rules)_

**Main sentence**: one simple main clause, with no comma, no subordinate clause, and no other inner punctuation. It is the unit a **Prompt concept**'s three-sentence cap counts. The cap counts main clauses, so a written sentence that joins main clauses counts once for each main clause it joins.
_Avoid: "sentence" unqualified (the controlled-prose limit counts words, not clauses)_

**Prompt-prose form**: a review lens that judges the sentences of prompt prose by named sections of the controlled writing standard. It reports a Minor finding. `references/prompt-prose-form.md` names the applied sections and the exempt ones. Its gate and subject are those of the Prompt-concept overlap lens. The gate is a repository whose glossary defines **Prompt concept**. The subject is the governed bodies, with the reference sections they direct their reader to read. On a change it judges the lines the change adds or edits. `final-reviewer` and `slice-reviewer` read it (ADR 0269).
_Avoid: "style finding", "prose check" (the removed `/superdev:prose-check` command, ADR 0171)_
