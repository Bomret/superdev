# Invariant register

Rules this repository's system may never break. `plugin/references/domain-modeling.md` owns the entry
format; `/superdev:plan` adds an entry when one crystallises.

On a `Check:` line, backtick only drift check ids after `scripts/drift-check.js`, and write other words
there unquoted. The `invariant-register-join` drift check reads every backticked token of lowercase words
joined by hyphens there as a check id, and fails an id that the registry does not carry.

### INV-0001

Class: architecture
Statement: No superdev command commits to the base branch, with two exceptions: the ship step's merge of the pull request through `scope.js merge`, pinned to the tested head (ADR 0096, ADR 0334), and `/superdev:setup`'s push offer, which commits and pushes only the configuration files that run wrote, and only when the operator chooses the current branch (ADR 0282). Every other write a run makes lands on that run's own scope branch, in its own scopetree, except a prototype detour's commit, which lands on its own `prototype/<slug>` branch (INV-0210). No other command merges or pushes to the base branch with local git. The only local-git writes to the base branch are the ref-only fast-forward of the local base ref to the fetched remote tip by `scope-branch.md`'s base step, which implement, review, and ship run, `git fetch . <tip>:refs/heads/<base>`, which git refuses when the base is checked out in any worktree or the update is not a fast-forward (ADR 0120), and the conductor's clearing of a `base` gate, `git merge --ff-only 'refs/remotes/<remote>/<base>'` in a producer checkout that is on that base branch with a clean working tree and no running session of its own (ADR 0305).
Concepts: Base branch, Scope branch, Scopetree, Run root
Breaks: silently
Check: scripts/drift-check.js `no-base-branch-commit` — no shipped prose instructs a commit to the base branch, other than the two admitted sites: `plugin/agents/ship-step.md`'s `scope.js merge` and setup's push offer. Conduct's base-gate fast-forward names its target `refs/remotes/<remote>/<base>`, which the check does not read as the base branch
Paths: plugin/skills/**, plugin/agents/**, plugin/references/**

### INV-0002

Class: process
Statement: A load-bearing commitment that reaches /superdev:plan leaves the run either as an invariant register entry or as a reason, named out loud, that it implies no entry. A dropped direction a seeded intent carries leaves it in an ADR's Considered options when it is a rejected approach the operator confirmed, in the epic's non-goals led by its horizon when it is a rejected scope or any deferral, or with a reason, named out loud, that it is filtered. No ADR receives a deferral. None of either is dropped in silence.
Concepts: Load-bearing commitment, Dropped direction, Horizon, Invariant register, Intent
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/brainstorm/**, plugin/skills/plan/**, plugin/references/domain-modeling.md

### INV-0003

Class: architecture
Concepts: Containment, Scope branch, Base branch
Statement: A containment test answers contained only on positive evidence that base holds the branch's work — an equal tree against base or against a commit in base's history, or a patch id base's history carries. Every path that cannot answer, whether a failed git call, an exhausted bound, or an unresolved ref, answers not contained.
Breaks: silently
Check: tests/scope-containment.test.js, tests/scope-prune-containment.test.js, tests/scope-prune-guards.test.js — each failure path asserted to answer not contained
Symbols: testContainment, judgeContainment, baseHistoryHasPatch, baseCommitHoldsBranch, patchInBaseHistory, commitInBaseHistory, containedInBase
Paths: plugin/lib/containment.js, plugin/lib/git-spawn.js, plugin/hooks/scope-prune.js, plugin/references/scope-mode.md, plugin/references/scope-branch.md

### INV-0004

Class: architecture
Concepts: Definition of Done (DoD), Append mode, Scope anchor
Statement: A Definition of Done is a claim verified at one moment against one change. A ticked criterion is always readable against the change it was verified against, and is never pooled in one record with criteria from another run. A plan revision opens a reworded criterion, and one whose new owner is not merged, without its verdict and note. A machine that follows the revision opens the same criteria and keeps every other verdict it holds. A machine that replaces the revision opens each criterion that an earlier plan of that revision opened again and that stands open on the anchor, whatever note its own copy holds, and keeps every other verdict it holds. No run writes a verdict onto the anchor while it lacks the anchor's newest revision or holds an unfinished one (ADR 0356). That holds on a Markdown and on an Atlassian Document Format body (ADR 0368).
Breaks: silently
Check: tests/scope-revise-apply.test.js — the verdicts a revision and a replacement keep and end; tests/scope-follow.test.js — the verdicts a machine that follows it keeps and ends, and each refused write onto the anchor; tests/scope-dod-merge.test.js — a criterion with a new owner; final-reviewer's invariant compliance judges the rest
Paths: plugin/lib/revise-apply.js, plugin/lib/revision-history.js, plugin/lib/follow.js, plugin/lib/dod-merge.js, plugin/lib/dod-sync.js, plugin/lib/dod-line.js, plugin/lib/run-state.js, plugin/references/dod-ticks.md, plugin/skills/plan/**, plugin/references/run-init.md, plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/references/plan-extend.md

### INV-0005

Class: process
Concepts: Release, Append mode, Scope anchor
Statement: A release decision covers the work that existed when it was made. Work added to a feature after its release does not inherit that release.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/plan/**, plugin/references/plan-contract.md, plugin/references/plan-authoring.md

### INV-0006

Class: architecture
Concepts: Definition of Done (DoD), Verification ceiling, Scope branch
Statement: Verifying a Definition-of-Done criterion observes. It changes no system outside the repository. An app instance a verify skill starts for one checkout, with the state that instance alone owns, counts as inside; state shared with the main checkout or with a third-party service counts as outside (ADR 0277). An item that needs an outward-facing change to verify stays unticked, with a note, for the operator to verify after merge. After the merge, `/superdev:verify-ship` observes the deployed system read-only and runs no deploy target's command (ADR 0106).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/scope-mode.md, plugin/agents/final-reviewer.md, plugin/agents/implementer.md, plugin/skills/review/**, plugin/references/review-scope-*.md, plugin/skills/implement/**, plugin/skills/document/**, plugin/references/document-procedure.md, plugin/references/run-handoff.md, plugin/references/dod-ticks.md, plugin/skills/verify-ship/**

### INV-0007

Class: process
Concepts: Run configuration
Statement: A configuration a repository cannot supply is recorded with its reason, never inferred from an absent setting.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/setup/**, plugin/references/test-selection.md, plugin/skills/plan/**, plugin/skills/implement/**

### INV-0008

Class: process
Concepts: Definition of Done (DoD), Reachability criterion
Statement: A Definition-of-Done criterion states a requirement the feature meets, never a procedure superdev executes to verify it. A Reachable: criterion names an entrance, which is not a procedure.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/plan/**, plugin/references/plan-authoring.md

### INV-0009

Class: architecture
Concepts: No verdict, Containment
Statement: A spawn whose own bound expired, whether or not its kill succeeded, carries no verdict, on `plugin/scripts/scope.js`, `plugin/lib/containment.js`, `plugin/lib/push.js`, `plugin/lib/handover.js`, the shared local git reads in `plugin/lib/git-spawn.js`, `plugin/lib/main-work-tree.js`, and `plugin/lib/branch-delete.js`, which carry a bound by default (ADR 0290), and the `plugin/agents/ship-step.md` and `plugin/agents/submit-pr-step.md` agents. No gate reads its absence as a pass, and no assertion about behaviour stands on it. Such a spawn is reported as killed, never as a decision it never made. The network calls of one `scope.js handover` share one bound, and a branch the spent bound never reached reads `not-attempted`. A spawn that never started carries a Spawn failure instead, which this rule does not govern (ADR 0087).
Breaks: silently
Check: tests/spawn-verdict.test.js — the helper's throw-or-not and message for the killed, never-started, EPIPE-but-decided, and genuinely-decided result shapes; tests/scope-containment.test.js — the refetch asserts the kill signal rather than the clock; tests/scope-push.test.js — a refetch of base its bound ended prints `timed-out`, never `refused`; tests/scope-handover.test.js — the one bound the network calls share, and a killed local read answers `no-verdict` for its branch alone; tests/git-spawn.test.js — a killed `rev-parse` refuses as no verdict from `resolveCommit` and `refResolves`, and a killed `ls-tree` or `show` answers `null` with no second spawn; tests/main-work-tree.test.js — a killed `mainWorkTree` read refuses, a caller's own `timeout` replaces the bound, and a read hung past the 60 s bound refuses with its signal named; tests/scope-branch-delete.test.js — a killed ref or `git remote` read prints one no-verdict line and exits nonzero, never `nothing-to-judge`; tests/scope-contained.test.js — a killed local read answers `not-contained` with the `local <verb> no verdict` mark; tests/scope-prune-containment.test.js and tests/slicetree-sweep.test.js — a hook that meets a killed read exits 0, writes nothing to stderr, and keeps its fallback
Paths: plugin/scripts/scope.js, plugin/lib/containment.js, plugin/lib/push.js, plugin/lib/handover.js, plugin/lib/git-spawn.js, plugin/lib/main-work-tree.js, plugin/lib/branch-delete.js, plugin/skills/ship/SKILL.md, plugin/skills/submit-pr/SKILL.md, plugin/agents/ship-step.md, plugin/agents/submit-pr-step.md, tests/**

### INV-0010

Class: process
Concepts: Observation, Related defect, Triage record
Statement: An observation a run meets, a defect the relation test finds unrelated to the scope, is recorded, never judged. It carries no severity, holds no stage, enters no fix loop, and blocks no run. A defect whose relation is unclear is a related defect, never an observation (ADR 0325).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/**, plugin/skills/**, plugin/agents/**

### INV-0011

Class: process
Concepts: Definition of Done (DoD), Ledger, Verification ceiling
Statement: A run's record never claims more than the run earned. A cap reads as held only where it held, a criterion as verified only where it was verified, a release as decided only where somebody decided it.
Breaks: silently
Check: none — a general rule with no single test. Its instances carry their own: INV-0004 (criteria are never pooled), INV-0009 (a process that did not finish carries no verdict), ADR 0084 (verifying observes only).
Paths: plugin/skills/**, plugin/references/**
### INV-0012

Class: architecture
Concepts: Slicetree, Scope branch, Scopetree
Statement: A sweep removes a working tree only on positive evidence that it holds work of its own — a commit unreachable from the default branch, and a tip off its scope branch's first-parent chain. Every path that cannot answer, whether an unreadable ledger, a ledger naming no branch, or a branch that does not resolve, leaves that scope's directories alone. The first-parent half distinguishes a worked slice from a fresh one only because `plugin/references/implement-full.md`'s merge step folds each slice with `--no-ff`; a fast-forward merge would land a worked slice's tip back on that chain and the sweep would stop reaping it.
Breaks: silently
Check: tests/slicetree-sweep.test.js — a slice cut from a scope branch ahead of base survives; an unreadable ledger and an unresolvable branch each sweep nothing for their own scope while siblings sweep normally; its `fold()` helper merges with `--no-ff`, matching the merge step's own flag
Paths: plugin/hooks/slicetree-sweep.js, plugin/references/implement-full.md, tests/slicetree-sweep.test.js

### INV-0013

Class: process
Concepts: Run lock, Live implement run
Statement: `/superdev:implement` entering a run root it did not itself create in this invocation reads the ledger's stage and the lock's liveness before its first write into that run. Any stage other than `planned`, with a lock that INV-0244's rule reads as live, is a live implement run: attended, the caller asks before writing; unattended, it blocks. A `planned` stage, or a stale or absent lock, imposes no such stop. This governs `/superdev:implement`'s own entry alone — `/superdev:review`, `/superdev:document`, `/superdev:submit-pr`, and `/superdev:ship`'s ordinary hand-off is each the chain's own single designed entry, not a case this rule tests, and `/superdev:plan` keeps its own separate, narrower check (triage #510).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/scope-mode.md, plugin/references/run-init.md, plugin/references/implement-full.md, plugin/references/implement-lite.md, plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/skills/submit-pr/SKILL.md, plugin/references/implement-full-resume.md, plugin/agents/submit-pr-step.md

### INV-0014

Class: process
Concepts: Definition of Done (DoD), Tick
Statement: Every judged Definition-of-Done line carries a note. A ticked criterion names its evidence; an unticked one names why it is not met, that only a deploy can verify it, or that an attended operator accepted it as unmet, with any partial evidence. A bare tick is invalid, and a line nobody has judged yet carries no note. A criterion a plan revision opens again carries none either.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/lib/revise-apply.js, plugin/references/**, plugin/references/review-scope-*.md, plugin/skills/implement/**, plugin/skills/review/**, plugin/skills/document/**

### INV-0015

Class: process
Concepts: Definition of Done (DoD), Tick, Criterion tag, Controller
Statement: Only a controller writes a Definition-of-Done tick. The controller is the main loop, or the step agent that runs review, document, or verify-ship. It ticks a criterion from an implementer's report only where the criterion's tag names that implementer's slice, and settles every other criterion only in run handoff's own pass, in review, or in document's own untick of a criterion its commits broke. Review's controller may also tick a criterion straight from `final-reviewer`'s own `holds` verdict, with the verdict's evidence as the note. Before the merge, a criterion tagged `docs` is settled only by review's `holds` tick, by review's untick after a fix cycle that landed commits, and by document's own judgment of it after its pass, which ticks it or unticks it (ADR 0161); run handoff leaves it unjudged. After the merge, `/superdev:verify-ship`'s controller ticks an open criterion, from its own read-only observation or from the operator's answer (ADR 0106). No worker agent writes a tick, and neither `/superdev:submit-pr`, `/superdev:ship`, nor `/superdev:wrap-up` writes one.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/**, plugin/references/review-scope-*.md, plugin/agents/**, plugin/skills/implement/**, plugin/skills/review/**, plugin/skills/document/**, plugin/skills/submit-pr/**, plugin/skills/ship/**, plugin/skills/verify-ship/**

### INV-0016

Class: process
Concepts: Stage, Definition of Done (DoD), Verification ceiling
Statement: A scope's stage never advances past review while a Definition-of-Done criterion stands unmet, except one only a deploy can verify, one an attended operator accepted as unmet (`accepted:`), or one tagged `docs`, which the doc pass settles (ADR 0161). The stage never advances past the doc pass while a `docs` criterion stands unmet and not `accepted:`. Every scope passes review, whatever its slice types.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/review/**, plugin/references/review-scope-*.md, plugin/references/run-handoff.md, plugin/skills/document/**, plugin/references/document-procedure.md

### INV-0017

Class: process
Concepts: File run, Suite record, Run trace
Statement: A slice implementer, a lite controller, and a fix cycle run only file runs (`scope.js test path`), and each picks the cases it needs: the new test alone per increment, and one final run of the cases their work affects at their tip (ADR 0358). No run of theirs is wide, except the one full run INV-0193 allows a fix cycle. Where `docs/agents/verification.md`'s `## CI` names no check, `/superdev:implement`'s run handoff runs the full command once, after the last slice lands, and records its result, except where `scope.js suite reusable` already accepts the tip on standing evidence, or on a **Markdown-only scope**, which that verb accepts with no run and no record at the handoff and at ship (ADR 0364); where `## CI` names checks, no full run happens locally in the scope, and the named checks are ship's evidence (INV-0191); where that document names no check and records no full command, no full run happens at all (INV-0092). `/superdev:ship` reuses a green record at the head it merges, and carries it to a later head only across a delta it can attribute: a delta of test files and Markdown, each changed test file one the run trace already ran by name, takes a passing `--listed` run of its changed test files at that head; any other delta needs a passing run of the `## Complete selector` command over the delta's paths at that head, where that section names one; a delta that changes the run configuration, and any delta with neither, has ship run the full command. No verb writes a carried record. A full run at a head that failed in exactly one test file counts green once that file alone passes at that head. A failed run whose commit reads `unknown` refuses every reuse and carry it could stand against (INV-0009, ADR 0255, ADR 0313). On a run whose ledger an adopt wrote, no pass recorded before the adopt backs a reuse, a carry, or a test run's reused pass (ADR 0353).
Breaks: silently
Check: tests/scope-suite-record.test.js, tests/scope-suite-carry.test.js, tests/scope-suite-complete.test.js, tests/scope-suite-rerun.test.js, tests/scope-suite-config.test.js, tests/scope-suite-markdown-only.test.js — the suite record's read and write, and `suite reusable`'s tip-match, carry, selector, rerun, and Markdown-only scope cases; tests/scope-suite-adopt.test.js — the passes from before an adopt
Paths: plugin/references/run-handoff.md, plugin/references/scope-mode.md, plugin/references/run-state.md, plugin/references/test-selection.md, plugin/lib/suite-base-get.js, plugin/lib/test-verb.js, plugin/skills/review/**, plugin/references/review-scope-*.md, plugin/skills/submit-pr/**, plugin/skills/ship/**, plugin/agents/implementer.md, plugin/references/implement-lite.md, plugin/scripts/scope.js, plugin/agents/submit-pr-step.md, plugin/agents/ship-step.md

### INV-0018

Class: process
Concepts: Slice-reviewer, Implementer
Statement: The slice-reviewer runs no test and never passes a slice on the implementer's reported result. It reviews against the slice's runs the run trace records: the implementer's own file runs. The controller hands it no test result and runs no test for it (ADR 0178, ADR 0182, ADR 0314).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/agents/slice-reviewer.md, plugin/references/implement-full.md, plugin/skills/review/**, plugin/references/review-scope-*.md

### INV-0019

Class: process
Concepts: Definition of Done (DoD), Acceptance
Statement: A Definition-of-Done criterion names observable, user-facing behaviour. A proxy count (coverage, line count, lint score) may appear as a reviewer signal, never as a gate.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/references/plan-authoring.md, plugin/skills/plan/**

### INV-0020

Class: process
Concepts: Judge discipline, Final-reviewer, Slice-reviewer, Simplicity-reviewer, Test-auditor
Statement: Every review agent verifies the artifact itself and never defers to a narrative about it, and treats length or an elaborate structure as no evidence on its own, adapted to the subject it judges.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/agents/**, plugin/skills/plan/SKILL.md, plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/skills/review-tests/SKILL.md, plugin/references/implement-full.md

### INV-0021

Class: process
Concepts: Final-reviewer, Doc-writer, Scope checkout
Statement: The doc reconcile runs after the final review and its fix loop, never concurrently with them, so it describes the final state.
Breaks: silently
Check: none — enforced by chain structure only
Paths: plugin/skills/review/**, plugin/references/review-scope-*.md, plugin/skills/document/**, plugin/references/document-procedure.md

### INV-0022

Class: process
Concepts: Parked questions, Slice graph, Touch map, Epic
Statement: The epic's `## Parked questions`, `## Slice graph` and `## Touch map` are advisory. `/superdev:implement` and its references never read them or gate on them.
Breaks: silently
Check: none — no absence scan exists
Paths: plugin/skills/implement/**, plugin/references/run-init.md, plugin/references/implement-*.md

### INV-0023

Class: process
Concepts: Load-bearing decision, Parked questions, Epic
Statement: An unresolved load-bearing decision is parked on the epic only on a multi-slice plan. A single-slice plan has no epic to park it on.
Breaks: silently
Check: none — a judgment
Paths: plugin/skills/plan/**, plugin/references/plan-extend.md

### INV-0024

Class: architecture
Concepts: Run root, Scope
Statement: Every run-root scan reads `.superdev/scopes/*/` only. A directory beside `scopes/` under `.superdev/` is never treated as a run root.
Breaks: silently
Check: none — no test covers a sibling area
Paths: plugin/hooks/scope-prune.js, plugin/hooks/slicetree-sweep.js, plugin/scripts/scope.js, plugin/lib/main-work-tree.js, plugin/lib/run-roots.js, plugin/skills/status/SKILL.md

### INV-0025

Class: process
Concepts: Stage, Ledger
Statement: Only `/superdev:submit-pr` writes the `submitted` stage, and only after opening the pull request. Only `/superdev:ship` writes the `shipped` stage, and only once the pull request has merged — through its own pinned merge, or by adopting a merge someone made by hand. `scope.js adopt --shipped`, run by `/superdev:plan`'s repair choice, `/superdev:verify-ship`, and `/superdev:wrap-up`, writes a ledger reading `shipped` only as a copy of the stage the anchor's own `## Run state` snapshot already records, so it moves no stage (INV-0132). `scope.js follow --apply` likewise writes a ledger at either stage only as a copy of the stage that snapshot records.
Breaks: silently
Check: none — no single-writer pin
Paths: plugin/skills/submit-pr/SKILL.md, plugin/skills/ship/SKILL.md, plugin/agents/submit-pr-step.md, plugin/agents/ship-step.md, plugin/lib/follow.js

### INV-0026

Class: process
Concepts: Implementer, Slice, Acceptance
Statement: No agent writes a slice's tests ahead of its implementation. The loop writes one failing test, the minimal code that passes it, and repeats.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/agents/implementer.md, plugin/references/implement-lite.md

### INV-0027

Class: architecture
Concepts: Scope anchor, Slice store, Epic, Depends-on
Statement: On the GitHub and Jira stores, a feature's slices are listed by parent: every child of the scope anchor, or the anchor alone when it is itself a slice. Dependency relations never decide which issues are slices.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/references/issue-tracker-github.md, plugin/references/issue-tracker-jira.md, plugin/references/plan-contract.md

### INV-0028

Class: process
Concepts: Depends-on, Slice store
Statement: A failed dependency write stops the run, because it would corrupt the execution order. A failed sub-issue link stops the plan too, because the anchor rule reads the parent relation: a slice with no parent is a second root.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/references/issue-tracker-github-plan.md, plugin/references/plan-contract.md, plugin/references/plan-authoring.md, plugin/references/issue-tracker-jira-plan.md

### INV-0029

Class: process
Concepts: Writing standard, Doc-writer, Doc-reader
Statement: The writing standard binds only prose a doc agent writes or rewrites in that dispatch. It never governs untouched text, and a breach of it alone is no reason to rewrite accurate text. A doc agent rewrites accurate text only as a **clarity edit** (INV-0290).
Breaks: silently
Check: none — no pin exists today
Paths: plugin/references/controlled-prose.md, plugin/agents/doc-reader.md, plugin/agents/doc-writer.md

### INV-0030

Class: architecture
Concepts: Writing standard, Seed
Statement: The doc agents read which writing standard applies from the `## Writing standard` pointer in `docs/agents/documentation.md`. None carries a standard of its own.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/documentation.md

### INV-0031

Class: process
Concepts: Scope mode, Final-reviewer
Statement: `/superdev:review` writes nothing to the operator's checkout on an ad-hoc range. Its one ad-hoc write is the inline fix, which runs only after an attended yes and lands on a fresh `review-fix/` branch in a worktree under the main working tree's `.superdev/`; review merges, pushes, and opens nothing there. Its one transient ad-hoc write before the yes is the write probe, a file directly under the main working tree's `.superdev/` that it removes again (ADR 0342). `--chained` and `--unattended` write nothing (ADR 0228). It writes elsewhere only when it reviews a live scope.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/references/review-inline-fix.md, plugin/references/write-probe.md

### INV-0032

Class: process
Concepts: Run lock, Scope mode
Statement: `/superdev:review`, `/superdev:document`, `/superdev:submit-pr` and `/superdev:ship` refresh an existing `run.lock`'s mtime and never create one.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/references/scope-mode.md, plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/skills/submit-pr/SKILL.md, plugin/skills/ship/SKILL.md, plugin/agents/submit-pr-step.md, plugin/agents/ship-step.md

### INV-0033

Class: architecture
Concepts: Stage, Ledger
Statement: A chain command reads where a scope stands from the ledger's recorded stage, never from git history or report files.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/skills/**

### INV-0034

Class: process
Concepts: Stage
Statement: When the ledger shows a skipped review or doc pass, an attended `/superdev:submit-pr` names what is missing and asks once whether to submit anyway. Under `--unattended` or `--conducted` it refuses and opens no pull request.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/skills/submit-pr/SKILL.md, plugin/agents/submit-pr-step.md

### INV-0035

Class: process
Concepts: Content type, Doc-writer, Doc-reader, Writing standard
Statement: Both doc agents read `references/content-types.md` at every dispatch, independent of the writing standard. The reader checks coverage in its whole-file cold pass, audit included. The lens is never configurable and never `none`.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/content-types.md, plugin/agents/doc-writer.md, plugin/agents/doc-reader.md

### INV-0037

Class: architecture
Concepts: Unattended token, Run root
Statement: `--unattended` is an argument of one invocation and is never written to a run root. After an interrupted unattended run, the next command a maintainer types asks its questions as usual.
Breaks: silently
Check: none — an absence with no scan
Paths: plugin/references/scope-mode.md

### INV-0038

Class: process
Concepts: Unattended token, Standing answer, Unattended run, Scope anchor
Statement: A command carrying the unattended token never asks a question and never starts an interview command. At each stop it takes the standing answer written there, or blocks the scope anchor where none is written.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/scope-mode.md, plugin/skills/**, plugin/references/implement-full.md, plugin/references/implement-lite.md, plugin/references/run-init.md, plugin/references/run-handoff.md, plugin/references/implement-full-denied.md, plugin/references/review-scope-batch.md

### INV-0039

Class: architecture
Concepts: Scope anchor, Slice store, Seed, Release, Published snapshot, Triage record, Untriaged item, Assignee, Anchor dependency
Statement: No command or agent names a slice store's own mechanics. Each reads them from the matching section of the active store document, which specialises `references/plan-contract.md`, `references/plan-authoring.md`, `references/store-records.md`, or `references/assignee.md`.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/**, plugin/agents/**, plugin/references/plan-contract.md, plugin/references/plan-authoring.md, plugin/references/store-records.md, plugin/references/assignee.md, plugin/references/issue-tracker-*.md

### INV-0041

Class: architecture
Concepts: Scope anchor, Feature label, Slice store
Statement: Every chain command names a feature by its scope anchor's reference. No skill, agent, or shared reference names a per-feature label: only a store document defines one, and it maps the anchor reference to it. Every caller can still name its target.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/*/SKILL.md, plugin/references/plan-contract.md

### INV-0042

Class: process
Concepts: Ceiling note, Final-reviewer, 3-strike fix loop
Statement: final-reviewer writes at most one ceiling note, only on a review with no Critical or Important finding. It names a satisfied criterion and a concrete consequence, never gates a merge, and never triggers the fix loop.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/agents/final-reviewer.md

### INV-0043

Class: architecture
Concepts: Scope name, Change type, Run root, Ledger, Scope branch
Statement: The scope branch is the scope name verbatim, `<type>/<slug>`, and the run root is keyed on the slug alone. The store carries the scope name only on the scope anchor's `**Scope:**` line, and in a store's own feature label where it has one. A command reads the branch from the ledger's `**Branch:**` line and never computes it from the slug.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/scope-mode.md, plugin/references/run-state.md

### INV-0045

Class: architecture
Concepts: Staged page, Invoking checkout, Scopetree, Run root
Statement: A staged page is written to an absolute path under `.superdev/kb-pending/<scope>/`, never inside a run root or a scopetree, so no cleanup of either removes it.
Breaks: silently
Check: none — the absolute-path half is unpinned
Paths: plugin/references/doc-pass.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md

### INV-0046

Class: architecture
Concepts: Aggregate page, Backend command contract, Staged page, Knowledge base
Statement: A backend declaring no `read` template carries no aggregate page. `publish-kb.js` leaves every `action: patch` page staged with that reason.
Breaks: silently
Check: `tests/publish-kb-patch.test.js` ("a configuration declaring no read template leaves every patch page staged with that reason")
Paths: plugin/lib/kb-backend.js, plugin/skills/setup/SKILL.md

### INV-0047

Class: architecture
Concepts: Run kind, Execution playbook, Ledger, Stage
Statement: Run init computes a run's kind once, from its ledger alone, as `fresh` or `resumed`. Both execution playbooks read that value and derive none of their own.
Breaks: silently
Check: none — no single-site pin
Paths: plugin/references/run-init.md, plugin/references/implement-full.md, plugin/references/implement-lite.md, plugin/references/scope-mode.md, plugin/references/scope-branch.md

### INV-0048

Class: process
Concepts: Run kind, Degraded pass, Ledger
Statement: A stop at the scope-branch step writes nothing: no run starts, no ledger entry is written, and no degraded pass is recorded.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/references/scope-mode.md, plugin/references/scope-branch.md

### INV-0049

Class: process
Concepts: Domain shape, Implementer, Slice
Statement: A slice `spec` names its domain shapes by name, never their fields. The implementer declares those shapes before its first RED test, on both tiers.
Breaks: silently
Check: none — ordering is invisible in a finished diff (the ADR's own reason)
Paths: plugin/agents/implementer.md, plugin/references/plan-contract.md

### INV-0050

Class: process
Concepts: Inline doc pass, Ledger, Tier
Statement: A `**Docs:**` record stands only for the commits its pass saw. On a live run that is no test-only scope, `/superdev:document` dispatches no doc-writer only when the record reads `inline@<sha>`, every commit after `<sha>` on the scope branch's first-parent chain is a conflict-free merge of the base branch, the inline pass's list of docs it changed or judged current is present and well-formed, and no `docs`-tagged Definition-of-Done line is open. Every other live run dispatches the doc-writer, a run whose every changed path is a test-path file and whose Definition of Done holds no line the doc pass settles excepted, which gets no doc pass (ADR 0252). An owed doc pass dispatches the doc-writer in every case (ADR 0370). A failed or unbounded read of that state dispatches the writer. A review fix loop that lands commits clears the record. A full-tier run never writes one (ADR 0301).
Breaks: silently
Check: tests/scope-docs-fresh.test.js judges the freshness verdict; tests/scope-docs-owed.test.js judges the owed doc pass's record; final-reviewer's invariant compliance judges the dispatch
Paths: plugin/references/implement-lite.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/references/run-handoff.md, plugin/references/doc-pass.md, plugin/scripts/scope.js, plugin/lib/ledger-records.js, plugin/lib/covered-tip.js, plugin/lib/docs-fresh.js

### INV-0051

Class: architecture
Concepts: Shipped tree
Statement: An install of superdev carries `plugin/` alone. Every file the runtime reads lives under `plugin/`, nothing under `plugin/` requires or reads a repo-root path, and `plugin/` carries no test code.
Breaks: silently
Check: `scripts/drift-check.js` `marketplace-source` (the source's path resolves to a directory carrying `plugin/.claude-plugin/plugin.json`). Nothing checks that shipped files never reference a path outside `plugin/`, or that `plugin/` holds no test code.
Paths: .claude-plugin/marketplace.json, plugin/**, tests/**

### INV-0052

Class: process
Concepts: Expand–contract, Integration branch, Epic
Statement: A plan names an integration branch only when its expand–contract batches cannot each stay green on their own.
Breaks: silently
Check: none — a judgment
Paths: plugin/skills/plan/**

### INV-0053

Class: process
Concepts: Release, Scope anchor, Unattended run
Statement: A feature is built only once released, or on a human's explicit confirmation. `/superdev:implement` stops on an unreleased feature before its first write and blocks under `--unattended`. A confirmation leaves the release signal unapplied.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/plan-contract.md, plugin/skills/implement/SKILL.md, plugin/skills/plan/SKILL.md

### INV-0054

Class: process
Concepts: Design sketch, Component, Epic
Statement: A design sketch exists only when the operator said yes to brainstorm's or plan's one question, or asked for one later, and plan decomposes only after the operator approved its final render. The operator approves only a rendered page: one HTML file with an inline stylesheet and every diagram as inline SVG, carrying no script and making no network request; only a page still forming carries a refresh tag. The renderer needs only `node` and the plugin tree. A final render refuses a source it cannot draw, an unverified mark, or an open question, and leaves no page. The source and the page live in the main working tree's `.superdev/design/`, stay git-ignored and unreconciled, and never reach the epic or the pull request.
Breaks: silently
Check: tests/sketch-render.test.js — a rendered page holds no `<script>` and no external URL, only a forming page carries the refresh tag, and a refused final render leaves no page
Paths: plugin/skills/plan/SKILL.md, plugin/skills/brainstorm/SKILL.md, plugin/references/design-sketch.md, plugin/scripts/sketch-render.js

### INV-0055

Class: process
Concepts: Tier, Simplicity-reviewer, Final-reviewer, Execution playbook
Statement: Every scope gets an over-engineering pass. A full-tier scope whose every slice is `behavior` and none was built at lite gets it per slice in `implement-full.md`, from each slice's first `slice-reviewer` review, so `/superdev:review` skips simplicity-reviewer there. Every other scope gets it whole-scope from `/superdev:review`, under the skip rules a lite scope takes. In a one-reader review `final-reviewer` applies the lens itself, also where that skip holds (ADR 0370). Its findings gate nothing on their own, and each cut the controller warrants joins the review's findings as a harmless one, which a one-reader review names in the report alone; only the entry review gets the pass, and on a delta review it reads only the scope's own delta, the delta's non-merge first-parent commits each as its own diff, never a change a base merge brought in (ADR 0228, ADR 0273, ADR 0361).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/references/implement-full.md, plugin/agents/simplicity-reviewer.md

### INV-0056

Class: architecture
Concepts: Tier, Ledger, Execution playbook
Statement: The tier has one source, the ledger's record of the tier the controller judged, with its reason. Every reader takes that record, and none derives the tier from the slices. A record that is missing or cannot be read is `unknown`, and each reader then takes its strictest answer. Only an implement start or resume writes the first record. A run moves from lite to full on the controller's judgment between two slices, and from full to lite only after a plan revision that added, edited, or dropped a slice. The ledger names every slice built or started at lite. No resume and no takeover loses that record, and a plan revision removes only the slices it drops from it (ADR 0375).
Breaks: silently
Check: tests/scope-tier.test.js — the record, its refusals, `unknown`, and the slices built at lite; tests/scope-revise-apply.test.js — the record and the list through a plan revision; tests/scope-follow.test.js — both through a switch to another machine's state; tests/scope-publish-adopt.test.js — both through an adopt; final-reviewer's invariant compliance judges the prose readers
Paths: plugin/lib/tier.js, plugin/lib/ledger-lifecycle.js, plugin/lib/revise-apply.js, plugin/lib/revision-history.js, plugin/lib/follow.js, plugin/lib/run-state.js, plugin/lib/denial.js, plugin/references/run-state.md, plugin/skills/implement/SKILL.md, plugin/references/implement-lite.md, plugin/references/implement-full-resume.md, plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/references/scope-mode.md, plugin/references/scope-findings.md, plugin/scripts/scope.js, plugin/lib/suite-base-get.js

### INV-0058

Class: process
Concepts: Published snapshot, Adopt, Ledger, Scope anchor, Run kind
Statement: The ledger drives control flow, and the anchor's snapshot only mirrors it. A command that makes a ledger write the snapshot shows publishes once, at the end of the exit that ends it, and a failed publish changes nothing in the run. Implement also publishes at its entry and at a move up to the full tier, before the first slicetree (ADR 0375). A plan revision is the exception: on a store that carries the run state, none of its store writes starts until its publish has landed and the anchor read back shows the ledger's newest history entry. An epic that a revision creates carries the snapshot from its creation, and until the revision has ended the former lone slice carries it too. Run init adopts only where no local ledger exists and the snapshot's stage is not `shipped`, and reports that run as `resumed`. A local ledger gives way to the snapshot through `scope.js follow --apply` alone. That verb replaces it only where all of these conditions hold: the remote or the snapshot is newer, the machine has no work of its own, and no other live session holds the run lock. The operator's yes, passed as `--takeover`, lifts the last condition alone. The verb keeps the old ledger (ADR 0354). Between two states of a run that differ in their history of plan revisions, that history alone decides which is newer. A plan revision ends on a machine only through an entry of that history, or, where it wrote nothing to the store, through a snapshot whose feature was submitted. A publish refuses over a snapshot whose history holds an entry the ledger lacks, an aborted revision aside (ADR 0356). An answer git or the remote did not give replaces nothing. A store that declares itself snapshot-less publishes and adopts nothing.
Breaks: silently
Check: tests/scope-follow.test.js — the verdicts, a held lock, the kept ledger, the evidence that ends with the switch, a switch cut off, and a revision begun, replaced, aborted, and finished elsewhere with the publish each one refuses; tests/scope-revise.test.js — no store write before the publish has landed; final-reviewer's invariant compliance judges the rest
Paths: plugin/lib/follow.js, plugin/lib/run-state.js, plugin/lib/revision-history.js, plugin/lib/revision-record.js, plugin/lib/revision.js, plugin/references/scope-mode.md, plugin/references/run-state.md, plugin/references/run-init.md, plugin/skills/**, plugin/references/implement-full.md, plugin/references/run-handoff.md, plugin/references/step-dispatch.md

### INV-0059

Class: architecture
Concepts: Slicetree, Scopetree, Tier
Statement: While its tier is lite, a run implements every slice inline in its scopetree and creates no slicetree. A run that moved up creates slicetrees only after the ledger records the full tier (ADR 0375).
Breaks: silently
Check: none — no pin exists today
Paths: plugin/references/implement-lite.md

### INV-0060

Class: process
Concepts: Triage record, Ledger, Slice store
Statement: A triage-record create that fails or is denied is reported once per run. The ledger bullet is still written, naming the failure where the reference would be, and the review carries on.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md

### INV-0061

Class: process
Concepts: Triage record, Deferred finding, Ledger
Statement: Within one run, a deferred finding gets one ledger bullet and no triage record. A bullet an earlier version wrote with a record's reference keeps it, and the run that fixes the finding settles that record (ADR 0361). Across runs, a blocking related defect or an observation that an open triage record plainly states gets a comment on that record and no second record (ADR 0145).
Breaks: silently
Check: none — no pin exists today
Paths: plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/references/implement-full.md, plugin/references/scope-mode.md, plugin/references/scope-findings.md, plugin/references/implement-full-fix-cycle.md

### INV-0062

Class: process
Concepts: Triage record, Scope anchor
Statement: A triage record's provenance names the scope branch and the scope anchor's reference, and never a pull-request URL.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/references/store-records.md

### INV-0063

Class: process
Concepts: Backlog survey, Slice store, Scope anchor, Triage record, Untriaged item
Statement: A backlog survey writes nothing: no record, label, comment or file. It reads anchors, triage records and untriaged items through the store document's sections, never through a backend's own call. It reads a stage through the ledger (`scope.js state`) for an anchor with a local run root, and from the anchor's published snapshot for an anchor without one.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/status/SKILL.md

### INV-0065

Class: process
Concepts: Untriaged item, Backlog survey
Statement: No superdev surface acts on an untriaged item a human did not choose. The backlog survey lists it. `/superdev:plan` absorbs one only as INV-0151 states, and `/superdev:abandon` closes one only when the operator names it.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/skills/status/SKILL.md, plugin/skills/plan/SKILL.md, plugin/skills/abandon/SKILL.md

### INV-0066

Class: architecture
Concepts: Model-invocable surface, Unattended run
Statement: Every chain step (`/superdev:implement`, `/superdev:review`, `/superdev:document`, `/superdev:submit-pr`, `/superdev:ship`) stays model-invocable, carrying no `disable-model-invocation: true` key, and so do `/superdev:setup`, `/superdev:plan`, `/superdev:verify-ship`, `/superdev:wrap-up`, and `/superdev:publish-kb`. `/superdev:plan` and `/superdev:implement` start setup and plan through the Skill tool. `/superdev:brainstorm` and `/superdev:plan` start implement through it on an **Inline run** alone (ADR 0369). A chain step that runs as a step agent starts by the main loop's foreground dispatch of `superdev:<step>-step` through `references/step-dispatch.md`, with no Skill tool: at its clean exit `/superdev:implement` dispatches `review-step`, and each step agent names its successor on its step marker, which the main loop dispatches. Review names document, and ship at `submitted` only where `scope.js consent` reads `carried`, `typed`, `yes`, or `quoted` on an attended run. Document names submit-pr, and review at its untick exit, once per run (INV-0229). Review names submit-pr at `documented` where no doc pass is owed and no `docs` line is open (ADR 0370). The main loop dispatches `ship-step` itself on the operator's yes to an attended ship question from any step but ship-step (`step-dispatch.md`'s **The answer**), and submit-pr names ship under afk consent (INV-0225), or on an attended run where `scope.js consent` reads `quoted` (ADR 0345). Ship names verify-ship on its verify-ship route and wrap-up on its wrap-up route. On an attended run whose covered-tip gate names uncovered commits, ship names review, once per recorded consent (INV-0289). Verify-ship names wrap-up at its exit where every line is settled, no line waits for a hand-sync, and the anchor's lines were read. A step that ends on no well-formed marker, or whose dispatch fails, ends the chain on the stopping step's Next block, a block, or a relayed question per the run mode. A start the Skill tool refuses or fails ends on the starting command's Next block, which prints the command it could not start (ADR 0132, ADR 0157, ADR 0224, ADR 0253, ADR 0333).
Breaks: silently
Check: scripts/drift-check.js `past-pr-skills` (review, document, submit-pr, ship, verify-ship, wrap-up, publish-kb, and every ship start in an agent body naming `scope.js consent`); final-reviewer's invariant compliance judges the other skills and the dispatch
Paths: plugin/references/step-dispatch.md, plugin/agents/*-step.md, plugin/skills/ship/SKILL.md, plugin/skills/setup/SKILL.md, plugin/skills/plan/SKILL.md, plugin/skills/implement/SKILL.md, plugin/skills/review/SKILL.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/skills/submit-pr/SKILL.md, plugin/skills/verify-ship/**, plugin/skills/wrap-up/**, plugin/skills/publish-kb/SKILL.md, plugin/references/inline-offramp.md, plugin/references/inline-run.md

### INV-0068

Class: architecture
Concepts: Guardrail
Statement: Each shipped hook runs its dispatch when spawned and does nothing when `require`d. Each module in `plugin/lib/` prints nothing, spawns nothing, and runs nothing when `require`d.
Breaks: silently
Check: `tests/plugin-layout.test.js` — one child process requires every file of `plugin/lib/` and `plugin/hooks/` and asserts that none prints, spawns, or exits, and that no lib module requires an entry point; its DIRECT table runs each hook as a process and asserts it decides on its payload
Paths: plugin/hooks/*.js, plugin/lib/*.js

### INV-0069

Class: architecture
Concepts: Timing command, Run configuration, Test audit
Statement: `docs/agents/verification.md` holds the timing command in a backtick span, never a fenced block, because the full command's reader takes the first fence outside the sections it cuts out (`lib/verification.js`'s `verificationCommands`), so it never runs the timing command as the full command. An absent timing command makes a test audit `unmeasured` and never fails it.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/lib/verification.js, plugin/skills/review-tests/SKILL.md, plugin/skills/setup/SKILL.md

### INV-0070

Class: process
Concepts: Test audit, Unattended run
Statement: A test audit runs only on operator invocation. Unchained, its only writes are its intent — an intent record in the slice store, or the local intent file when that write fails (ADR 0199) — the `.gitignore` entry, an observation's triage record, and, run inside a run tree, the timing run's own run line, which the test verb writes. Chained, it writes nothing, and returns an observation to its caller.
Breaks: silently
Check: none — no absence scan exists
Paths: plugin/skills/review-tests/**

### INV-0071

Class: process
Concepts: Test audit, Intent
Statement: A test audit reports a dead or ignored test as a fact, straight to the intent. Every other finding is a judgment the operator can reject before it reaches the intent. Findings past the round's fixed arity reach the intent labelled `unconfirmed`.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/review-tests/SKILL.md

### INV-0072

Class: process
Concepts: Positive absence, Backend command contract
Statement: `/superdev:setup` writes a `## Commands` section only after its `find` template, probed once against a title that cannot exist, exits 3.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/skills/setup/SKILL.md

### INV-0073

Class: architecture
Concepts: Backend command contract, Staged page, Knowledge base
Statement: Every backend command a publish runs is bounded at its spawn. The bound comes from the operator configuration, and a `find` result reaches later commands only under `found` in the values file, so no `find` field can rewrite it. A timeout stops the batch and leaves every untried page staged.
Breaks: silently
Check: `tests/publish-kb-timeout.test.js` (per-verb timeout cases; "a timeout stops the batch: the rest are named untried, staged, and never spawned")
Symbols: DEFAULT_TIMEOUT_MS, timeoutMs, timedOut, runVerb
Paths: plugin/lib/kb-backend.js, plugin/skills/setup/SKILL.md

### INV-0074

Class: architecture
Concepts: Assignee, Operator configuration, Slice store
Statement: The assignee lives only in the untracked `.superdev/info.json`, resolved against the main working tree from any checkout: that file, else the API token's own identity, with `"none"` opting out of assigning. `/superdev:plan`, `/superdev:status`, `/superdev:implement`, and the inline off-ramp resolve the operator's identity from it alike. No tracked store document carries an assignee bullet, and the plan-contract slice schema carries no assignee field. Tokens never enter the file. The file's `displayName` is display-only: no issue-tracker call reads it, so it never changes who is assigned.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/assignee.md, plugin/references/issue-tracker-*.md, plugin/skills/setup/SKILL.md, plugin/skills/status/SKILL.md, plugin/skills/implement/SKILL.md, plugin/references/run-init.md, plugin/references/inline-offramp.md

### INV-0075

Class: process
Concepts: Assignee, Operator configuration
Statement: A malformed `.superdev/info.json`, or an absent or empty assignee, falls through to the token's identity and is reported once per run. It never stops the command that reads it: `/superdev:plan`, `/superdev:brainstorm`, `/superdev:status`, or `/superdev:implement`.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/references/assignee.md, plugin/skills/status/SKILL.md, plugin/references/run-init.md, plugin/skills/brainstorm/SKILL.md

### INV-0076

Class: architecture
Concepts: Operator configuration, Run root, Slicetree
Statement: The reaping hooks delete only inside `.superdev/scopes/<scope>/`, with two exceptions. `hooks/scope-prune.js` removes a `.superdev/kb-pending/<name>/` directory that holds no entry at all when no `.superdev/scopes/<name>/` run root exists. It also removes a reaped scope's design sketch `.superdev/design/<scope>.html` and source `.superdev/design/src/<scope>/`, on the same reap verdict as the run root, with no link followed. They never touch `.superdev/info.json`, and never remove a staged page.
Breaks: silently
Check: tests/scope-prune-kb-pending.test.js; tests/scope-prune-reap.test.js (the design sketch reap cases)
Paths: plugin/hooks/scope-prune.js, plugin/hooks/slicetree-sweep.js, plugin/lib/git-spawn.js

### INV-0077

Class: process
Concepts: Candidate set, Run root, Stage
Statement: One section, `scope-mode.md`'s `## Resolving an empty argument`, owns how an empty argument resolves. Each run-taking command names only its own candidate set and cites that section. A caller that cannot ask lists the candidates and stops. A command may add its own step after that cascade finds no candidate, and the step still reports every run root with its stage before it acts: `/superdev:review` reads standing code of the whole repository there (ADR 0165).
Breaks: silently
Check: `tests/publish-kb-scope.test.js` (more than one pending scope and no `--scope`: lists every scope with its page count)
Paths: plugin/references/scope-mode.md, plugin/skills/implement/SKILL.md, plugin/skills/submit-pr/SKILL.md, plugin/skills/review/SKILL.md, plugin/scripts/publish-kb.js, plugin/agents/submit-pr-step.md

### INV-0078

Class: process
Concepts: Epic, Slice, Acceptance, Definition of Done (DoD)
Statement: A single-slice feature has no epic. Its lone slice's `acceptance` is its Definition of Done.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/skills/plan/**, plugin/references/plan-contract.md

### INV-0079

Class: process
Concepts: Progress log, Controller
Statement: A slice's `progress.md` is only ever appended to, oldest entry first.
Breaks: silently
Check: none — nothing enforces it

### INV-0080

Class: process
Concepts: Touch map, Slice
Statement: No slice `spec` names file paths, except the path of a reference artifact the slice builds from, and no reviewer gates on the touch map.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/skills/plan/**, plugin/references/plan-contract.md, plugin/references/plan-authoring.md

### INV-0081

Class: process
Concepts: Test-applicability, Slice-reviewer, Simplicity-reviewer
Statement: A `mechanical` slice skips the per-slice reviews and relies on the existing suite. A `docs` slice skips reviews.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/references/implement-full.md, plugin/references/implement-lite.md

### INV-0082

Class: process
Concepts: Depends-on, Slice
Statement: A `depends-on` edge is written only where a slice cannot be green without the other. The one exception is in a `fix` feature: a `behavior` slice that repairs a defect depends on the slice that reproduces the same defect (ADR 0371).
Breaks: silently
Check: none — a judgment
Paths: plugin/skills/plan/**, plugin/references/plan-authoring.md, plugin/agents/slice-readiness-reviewer.md

### INV-0083

Class: architecture
Concepts: Final-reviewer, 3-strike fix loop
Statement: final-reviewer never applies a fix. Its tool allowlist carries no Edit or Write.
Breaks: silently
Check: none — nothing pins the frontmatter
Paths: plugin/agents/final-reviewer.md

### INV-0084

Class: process
Concepts: 3-strike fix loop, Final-reviewer, Slice-reviewer
Statement: After 3 fix cycles that each surface a new defect, the loop stops and escalates instead of trying a fourth. Two exceptions hold: the single fix per finding that follows the operator's answer to the question a returned finding raised, and three new cycles when the operator starts a stopped review again (ADR 0361).
Breaks: silently
Check: none — the stop is unpinned
Paths: plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/references/implement-full.md, plugin/references/implement-full-fix-cycle.md

### INV-0085

Class: process
Concepts: Doc-reader, Doc-writer, Audit
Statement: Doc-reader findings trigger exactly one doc-writer fix round. An audit that made clarity edits is the one exception: its second reader run looks only for missing facts, and one more writer run only restores them (ADR 0373).
Breaks: silently
Check: none — no pin exists today
Paths: plugin/references/document-procedure.md

### INV-0086

Class: process
Concepts: Bootstrap
Statement: `/superdev:document` never bootstraps a documentation hierarchy when invoked on a range or an area.
Breaks: silently
Check: none — no pin exists today
Paths: plugin/references/document-procedure.md

### INV-0087

Class: architecture
Concepts: Scope branch, Code host
Statement: A run's branches reach the remote only through plan's push at the end of its run (ADR 0167), the main session's handover push, submit-pr's push, and ship's pushes. A handover push covers the scope branch, the open slice branches, and the integration branch of that run. It goes to the scope branch also while its pull request is open (ADR 0354). No step agent other than submit-pr and ship pushes a commit, and no worker agent does. Wrap-up's only remote writes delete branches: the scope branch and its integration branch, merged slice branches (INV-0204), and recorded prototype branches. Ship pushes twice over its own run: once for a base merge that moved, once for a commit review landed at stage submitted, from its fix loop or its own base merge (ADR 0260), or an operator's own conflict resolution — each gated on its full-suite evidence for the pushed tip: on the local path a reusable green record, and on the CI path the named checks green on the pushed head, which ship waits for through `scope.js ci --wait` before it merges, and both moving the open pull request's head, never straight to base (INV-0001), since the merge onto base still runs only through the host's own merge API.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it; it holds because the only push instructions in shipped prose are the main session's handover push, /superdev:plan §6 (`scope.js push` for the scope branch, and `scope.js prototype push` for prototype branches), `plugin/agents/submit-pr-step.md` §5, `plugin/agents/ship-step.md` §4, the `scope.js prototype push --delete` of `plugin/agents/wrap-up-step.md` §6 and `plugin/skills/abandon/SKILL.md`, which deletes only recorded prototype branches, wrap-up's `scope.js branch delete` and `scope.js slice-branches --delete-merged`, /superdev:setup's push offer, which pushes configuration files and no scope branch (INV-0001), and the code-management seeds they read
Paths: plugin/agents/**, plugin/skills/**, plugin/references/**, plugin/lib/**, plugin/scripts/scope.js

### INV-0088

Class: architecture
Concepts: Invariant register
Statement: No script filters or ranks register entries for /superdev:plan or final-reviewer. Both read docs/invariants.md whole, and their judgment is the only matcher, so an entry the plan passes over stays visible to final-reviewer's own read.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/plan/**, plugin/agents/final-reviewer.md

### INV-0089

Class: process
Concepts: Acceptance, Slice
Statement: /superdev:plan writes a behavior slice's domain-level failure and boundary cases into its acceptance, alongside the happy path, each stated as observable behaviour. Implementation-level edges stay with the implementer and the reviewers.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/plan/SKILL.md, plugin/references/plan-contract.md

### INV-0091

Class: architecture
Concepts: Staged page, Knowledge base
Statement: `/superdev:publish-kb` never replaces a live non-aggregate page its staged `upsert` was not built from. An `upsert` whose recorded body hash differs from the live page's is refused and stays staged, with the refusal reported per page, whether or not the staged file carries a `created-by-publish` marker. A hashless `upsert` on an existing page is refused the same way, unless the staged file carries that marker, which shows the page is this publish's own create landing; the marker substitutes for a hash only where none was recorded.
Breaks: silently
Check: tests/publish-kb-guard.test.js — the mismatched-hash refusal; tests/publish-kb-timeout.test.js — the hashless-existing-page refusal, the hashless new-page create, and the marker retry that sends an update instead of a refusal
Paths: plugin/lib/kb-backend.js, plugin/lib/kb-staged-page.js, plugin/references/doc-pass.md, plugin/agents/doc-writer.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md

### INV-0092

Class: process
Concepts: Pinned merge, Suite record, Stage
Statement: A merge superdev makes lands only a scope-branch head whose full-suite evidence the ship step read for that exact head (ADR 0255), except in a repository that configures neither a CI check nor a full test command, and it lands through `scope.js merge` alone (ADR 0334). Where `docs/agents/verification.md` at the head names CI checks, the evidence is every named check green on that SHA, judged by `scope.js ci` (INV-0191). Otherwise it is a suite record `scope.js suite reusable` accepts (INV-0017 states the full rule), or ship's own green local run of the full command on the head, or a ship **Suite waiver** the operator gave for exactly that head (INV-0274, ADR 0349), or the verb's answer that the scope is a **Markdown-only scope** and needs no run, which no report calls a passed suite (ADR 0364). The record is accepted directly, across Markdown-only commits (ADR 0128), across a delta of Markdown and test files a file run named, on a passing file run of those files at the head, across any other delta on a passing `test selector --since` run under the complete-selector declaration (ADR 0175, ADR 0313), or, for a record that reads red at the head or at an ancestor of it followed only by Markdown-only commits, on its one recorded rerun (ADR 0172, ADR 0189). That is either such a head, or `/superdev:ship`'s own conflict-free merge of base into the scope branch, tested green before it lands on the local path, and pushed and waited on through `scope.js ci --wait` on the CI path (ADR 0280). The merge is pinned to that head, so a head that moved after the test is refused by the host. It never forces past the host's branch protection or required approvals. A red result `suite reusable` does not accept, a denied result, or a local run that carries no verdict lands nothing without that waiver. A named check that is missing, pending, finished not green, or failed, a check status that cannot be read or judged, or a conflicting result lands nothing. Where the evidence is a suite record or a local run, a head whose suite record review invalidated for a standing unresolved defect lands nothing either (ADR 0096, ADR 0105). Every other head with a standing unresolved defect lands only on the operator's yes to the ship step's question, which a start under afk consent takes as declined (ADR 0306). Where `docs/agents/verification.md` at the head names no CI check and records no full test command, no full-suite evidence exists: the ship step runs no test, writes no suite record, and merges the head without that evidence, and its report says that no test command is configured.
Breaks: silently
Check: scripts/drift-check.js `code-management-no-force` — no code-management document forces a merge; tests/scope-suite-record.test.js, tests/scope-suite-carry.test.js, tests/scope-suite-complete.test.js, tests/scope-suite-rerun.test.js, tests/scope-suite-markdown-only.test.js — `suite reusable`, the verb that decides reuse; final-reviewer's invariant compliance judges ship's pinned-merge and not-green-lands-nothing clauses
Paths: plugin/skills/ship/**, plugin/agents/ship-step.md, plugin/references/code-management-*.md, plugin/scripts/scope.js, plugin/lib/merge.js, plugin/lib/suite-base-get.js

### INV-0093

Class: process
Concepts: Unattended run, Stage
Statement: Only the operator's answer moves a scope past its open pull request. The operator types `/superdev:ship`, asks for it, answers yes to the ship question `/superdev:submit-pr` or a document pass at `submitted` asks, approves the merge in their own words at any point of an attended run (INV-0271), or types `/superdev:afk`, which consents for its whole afk set (INV-0225). Where quoted consent stands, no ship question is asked. Submit-pr asks the ship question only where `docs/agents/verification.md` at the tip holds no `## CI` configuration error and the open recorded a pull request number (ADR 0255, ADR 0280). The ship question names the pull request, says nobody has reviewed it, and says a yes merges it now, or, where the tip names CI checks, once every named check is green. Where `docs/agents/code-management.md` at the tip carries the check-status read script, ship waits up to 60 minutes for those checks, and without it ship refuses while a check is pending. Every unattended run ends at `/superdev:submit-pr`, which asks no ship question on it, unless afk consent covers its scope (INV-0225). Without that consent, `/superdev:ship`, `/superdev:verify-ship`, and `/superdev:wrap-up` each run no unattended start, and ship refuses an `--unattended` argument. No model starts any of the three unless the operator typed the command, asked for it, or answered yes to that ship question, or another session's brief asked for it, or, under afk consent, submit-pr started ship and ship started verify-ship and wrap-up on its route (INV-0225), or, for ship, a clean scope review or a document pass on a scope at `submitted` started it where the run trace shows carried consent (the latest ship step after the scope's last submit step ended blocked, which a declined question whether to merge with unresolved entries standing never leaves), or, for ship on an attended run, submit-pr, a clean scope review, or a document pass at `submitted` started it where `scope.js consent` reads `quoted` (ADR 0345), or, for verify-ship and wrap-up, ship started it on its route, or, for wrap-up, verify-ship started it at its exit where every Definition-of-Done line is settled, no line waits for a hand-sync of the anchor's criterion text, and the anchor's lines were read. Ship started from another session's brief asks the operator one yes confirming the command before any write, and a brief is never merge consent. A started command keeps every gate and every ask it has when typed, and none of the three asks an extra question on any other start, except the one deploy-gate ask a ship started under carried consent makes where its deploy gate shows a changed posture, target, or named-check list (ADR 0268), the changed-terms ask a ship makes under quoted consent (ADR 0345), and the suite-waiver ask ship makes after its local run ended red, denied, or without a verdict (INV-0274). A start under afk consent asks no question at all. Ship, verify-ship, and wrap-up take a standing answer, and ship's refusal blocks the anchor and closes its step with `step clear` (INV-0227, ADR 0306). The three skills' descriptions and their own gates carry that bound, because the platform does not (ADR 0096, ADR 0106, ADR 0132, ADR 0157, ADR 0224, ADR 0230, ADR 0253, ADR 0268).
Breaks: silently
Check: scripts/drift-check.js `past-pr-skills` — none of ship, verify-ship, and `plugin/references/response-shapes.md` names `--from-ship`; final-reviewer's invariant compliance judges ship's refusal, the ship question, and the start conditions; partial: nothing stops a model that ignores a description
Paths: plugin/references/response-shapes.md, plugin/skills/submit-pr/**, plugin/references/review-scope-mode.md, plugin/skills/document/**, plugin/references/document-procedure.md, plugin/skills/ship/**, plugin/skills/verify-ship/**, plugin/skills/wrap-up/**, plugin/agents/submit-pr-step.md, plugin/agents/ship-step.md

### INV-0094

Class: process
Concepts: 3-strike fix loop, Stage, Harmless finding, Closing batch
Statement: A harmless finding never holds a scope's stage, never starts a review round, and never blocks a run, a pull request, or a merge. Fix cycles carry blocking findings alone. The run fixes its harmless findings in the one closing batch after the blocking ones, and one reviewer reads that batch once. A one-reader review starts no batch for its own harmless findings and names them in the report alone (ADR 0370). A break the batch leaves open after its third cycle is taken back. A harmless finding of the scope never becomes a triage record: what the batch leaves or a later step meets is named in the report alone (ADR 0361).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/review/**, plugin/references/review-scope-*.md, plugin/references/implement-full.md, plugin/agents/final-reviewer.md, plugin/agents/slice-reviewer.md, plugin/references/implement-full-fix-cycle.md

### INV-0095

Class: process
Concepts: Guard-rail remedy, Deferred finding, Plan-coverage gap
Statement: A guard-rail remedy stays in the fix loop and never becomes a deferred finding. A plan-coverage gap is fixed by the guard-rail remedy that proves the behaviour, and never by a new line in `dod.md`.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/review/**, plugin/references/review-scope-*.md, plugin/references/implement-full.md, plugin/agents/final-reviewer.md, plugin/references/implement-full-fix-cycle.md

### INV-0096

Class: process
Concepts: Derived criteria, Definition of Done (DoD), Intent
Statement: `/superdev:plan` slices no plan while a criterion derived from its intent is neither in the Definition of Done nor named as a non-goal. Every plan runs the derive pass: a new feature, a single-slice plan, an append, and a repair.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/plan/**, plugin/agents/final-reviewer.md

### INV-0098

Class: process
Concepts: Deploy posture, Deploy target, Scope anchor
Statement: Only `/superdev:ship` runs a deploy target's command. It runs one only under the repository's `auto` deploy posture, only after the pull request has merged, and only in a tree checked out at the merge commit. No other command deploys, and no unattended run deploys, except a ship that afk consent started where the deployment document carries the unattended-deploy opt-in (ADR 0101, ADR 0306, INV-0228).
Breaks: silently
Check: scripts/drift-check.js `deploy-runner-exclusivity` — no skill, agent, or reference names a deploy target's command as something it runs, unless ship is the subject running it, and plugin/agents/ship-step.md is excepted; final-reviewer's invariant compliance judges the auto, after-merge, and merge-commit conditions
Paths: plugin/skills/ship/**, plugin/references/deployment.md, plugin/skills/verify-ship/**, plugin/agents/ship-step.md

### INV-0099

Class: process
Concepts: Deploy posture, Deploy target, Scope anchor, Definition of Done (DoD), Stage
Statement: After the merge, only `/superdev:wrap-up` closes a scope anchor. It closes one only when the pull request has merged, every Definition-of-Done criterion is a settled line, noted `met:` or `accepted:`, and every deploy target listed on the anchor is recorded `deployed`. A failed close changes neither the stage nor the run's scaffolding. A failed `auto` target keeps the anchor open, and a later ship resumes at the first target not yet deployed. On a shared anchor, a repository's wrap-up closes its own slices and closes the anchor only once every slice in every repository is closed and every Definition-of-Done line on the anchor is settled; otherwise it leaves the anchor open and writes no verdict on a sibling's line (ADR 0101, ADR 0106, ADR 0285).
Breaks: silently
Check: `tests/scope-ledger.test.js` for the ledger's deploy record; final-reviewer's invariant compliance judges ship's stop and wrap-up's close gate
Paths: plugin/skills/ship/**, plugin/scripts/scope.js, plugin/lib/ledger-records.js, plugin/skills/wrap-up/**, plugin/agents/ship-step.md

### INV-0104

Class: process
Concepts: Deploy posture, Deploy target
Statement: Under the `auto` deploy posture, `/superdev:ship` runs a deploy target's command only from a `docs/agents/deployment.md` whose every change the operator was shown. A change the merge commit carries against the tested head, and on a merge ship did not gate itself the pull request's own change, is printed and confirmed before the first target runs (ADR 0104).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/ship/**, plugin/agents/ship-step.md

### INV-0105

Class: process
Concepts: Run configuration, Suite record
Statement: A full command written as an affected form never selects fewer projects than the change can break. It selects through the repository's dependency-graph tool, dependents included, so a change the graph cannot attribute to one project selects every project, and selection by path prefix does not qualify. The same holds for a named CI check `## CI` admits as running the full command in an affected form. `/superdev:setup` writes such a form only after read-only tool queries in a throwaway worktree, with remote caching off, show that it selects a project on a committed change and that its target exists on the selected projects, or after the operator chose to write it where such a query failed or could not decide. Setup runs no test command to validate it (INV-0175, ADR 0313).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/test-selection.md, plugin/skills/setup/**

### INV-0106

Class: process
Concepts: Run root, Stage
Statement: `hooks/scope-prune.js` reaps a run root only when its ledger stage reads `closed`. A run root at any other stage, `shipped` included, is never reaped (ADR 0106).
Breaks: silently
Check: tests/scope-prune.test.js, tests/scope-prune-main.test.js
Paths: plugin/hooks/scope-prune.js

### INV-0107

Class: process
Concepts: Seed, Seed gap, Seed deviation, Agent skills block
Statement: `/superdev:setup` writes a seed section or seed rule into a configured document only on the operator's explicit choice for that seed gap, or for the one diff per file that holds the changes that only remove a tool name. The same holds for each section of the **Agent skills block**. A gap the operator records as a seed deviation is never applied, and a recorded seed deviation is never reported as a gap (ADR 0107, ADR 0348).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/setup/SKILL.md

### INV-0109

Class: architecture
Concepts: Staged page, Knowledge base
Statement: `/superdev:publish-kb` converts a staged page's body only for a backend whose configuration carries `- **Body format:** storage`. Every other backend receives the staged body byte-identical (ADR 0109).
Breaks: silently
Check: tests/publish-kb-guard.test.js — a markdown backend's `create` and `update` receive the staged body unchanged
Paths: plugin/lib/kb-apply.js

### INV-0110

Class: process
Concepts: Intent
Statement: `/superdev:plan` never offers or seeds from a `.superdev/brainstorm/*.md` intent whose frontmatter is `status: draft`. Only that frontmatter marks a draft: a file with no frontmatter, or with any other status, is ready (ADR 0112).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/plan/SKILL.md, plugin/skills/brainstorm/SKILL.md

### INV-0111

Class: process
Concepts: Next block, Chain start, Response shape
Statement: Every message that `/superdev:brainstorm`, `/superdev:plan`, `/superdev:implement`, `/superdev:review`, `/superdev:document`, `/superdev:submit-pr`, `/superdev:ship`, `/superdev:verify-ship`, `/superdev:wrap-up`, `/superdev:sweep`, or `/superdev:review-tests` ends on closes with the Next block that `references/response-shapes.md` defines, and nothing follows it. This holds for a refusal, a blocked stop, an ad-hoc run, an unattended run, and a command with no successor. A command in the chained posture prints none. A command that starts its successor at a chain start prints no Next block on that exit. It prints nothing after the started command returns. The chain's last message is the Next block of the command that stopped it. None of those commands puts up a session card, calls the session tool, or asks a Start or Stop question about its next command. The one exception is the question an inline off-ramp asks at its successful exit, whose yes sets up an **Inline run** and starts `/superdev:implement` on it (ADR 0369). Each of those skills cites the reference and restates none of the block's shape (ADR 0113, ADR 0224, ADR 0253).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/response-shapes.md, plugin/references/run-handoff.md, plugin/skills/brainstorm/SKILL.md, plugin/skills/plan/SKILL.md, plugin/skills/implement/SKILL.md, plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/skills/submit-pr/SKILL.md, plugin/skills/ship/SKILL.md, plugin/skills/verify-ship/SKILL.md, plugin/skills/wrap-up/SKILL.md, plugin/skills/sweep/SKILL.md, plugin/skills/review-tests/SKILL.md, plugin/agents/submit-pr-step.md, plugin/agents/ship-step.md, plugin/references/inline-offramp.md, plugin/references/inline-run.md

### INV-0112

Class: process
Concepts: Response shape
Statement: A report that `references/response-shapes.md` gives a shape is made of an opening line, section headings, and one-line bullets, closes on the Next block, and carries no paragraph of prose (ADR 0113).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/response-shapes.md, plugin/skills/brainstorm/SKILL.md

### INV-0113

Class: process
Concepts: Blind pass, Progress log
Statement: Once `slice-reviewer` opens a slice's progress log, it never withdraws a finding and never downgrades a finding's severity. Reading the log can only add a finding or raise one, so the implementer's account of its work can only make a slice review stricter (ADR 0114).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/agents/slice-reviewer.md, plugin/references/implement-full.md, plugin/references/implement-full-fix-cycle.md, plugin/references/implement-full-denied.md

### INV-0114

Class: process
Concepts: Blind pass, Progress log, Dispatch prose
Statement: No slice-reviewer dispatch carries the implementer's report text. The report reaches `slice-reviewer` only through the progress log, whose path the dispatch hands over, and the reviewer opens that log only after its blind pass has settled a verdict (ADR 0114).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/agents/slice-reviewer.md, plugin/references/implement-full.md

### INV-0115

Class: architecture
Concepts: Scope anchor
Statement: An edit to a scope anchor's body runs only when the read of the current body and the command that built the new body both succeeded and the new body is non-empty, and the edit reads that body from a file. A failed read, producer, or payload build leaves the anchor body as it was (ADR 0115).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/issue-tracker-*.md, docs/agents/issue-tracker.md, docs/agents/issue-tracker-plan.md, plugin/references/scope-mode.md, plugin/references/run-state.md, plugin/references/plan-contract.md

### INV-0116

Class: process
Concepts: Stage, Scope anchor, Definition of Done (DoD), Deploy target
Statement: `/superdev:ship`'s final hand-off, `/superdev:status`'s routing of a `shipped` run, `/superdev:document`'s leave-alone hand-off, run init's shipped-run stops, `/superdev:verify-ship`'s end, and `/superdev:wrap-up`'s hand-off from a closed repair to its original apply one rule, stated once in `references/shipped-run.md`, so all name the same next command for the same run state: for a run holding a `not met:` note `/superdev:verify-ship` wrote, which carries the repair citation, `/superdev:verify-ship` with `/superdev:plan`'s repair choice as the alternative once a closed anchor's `**Repairs:**` line names the run, the line's `not met:` note does not yet cite that anchor in its repair citation, and no open anchor's line names the run, and `/superdev:plan`'s repair choice or `/superdev:verify-ship` again otherwise, an open anchor's line outranking every closed one and adding a line that names each open repair; otherwise `/superdev:verify-ship` or `/superdev:wrap-up`, a `not met:` note written before merge counting as a line still to verify (ADR 0116, ADR 0124).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/ship/SKILL.md, plugin/skills/status/SKILL.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/references/run-init.md, plugin/references/scope-mode.md, plugin/references/shipped-run.md, plugin/skills/verify-ship/SKILL.md, plugin/skills/wrap-up/SKILL.md, plugin/agents/ship-step.md

### INV-0117

Class: process
Concepts: Run trace
Statement: Only `scope.js` writes a run trace, `<run-root>/trace.jsonl`, and no hook writes to it. `scope.js` detects any other write after the fact. A sidecar in the run root, `digest.json`, holds the digest of the trace, of the ledger, of `dod.md`, and of the review log, `findings.json`. Every `scope.js` verb that writes to a run compares these files with it first, and a rewrite, a foreign append, or a deletion of any of them is reported once on stderr, after which the verb goes on. The digest then seals what is on disk for the trace, the ledger, and `dod.md`. For these three, a missing sidecar or a missing digest is sealed on the first check and reports nothing. A review log that differs from its digest, or that stands with none, is never sealed again: the sidecar marks it as edited, and it reads as damaged until `findings reset`, `init` over a closed ledger, an adopt, or a switch moves it aside (INV-0201). Every write of `dod.md` by `scope.js` (`dod-merge`, `dod-line --root`, `follow --apply`, and `revise apply`) reseals it in the same hold of the digest lock. No `scope.js` verb appends an event its caller chooses, except a consent withdrawal and the start of a plan revision, which only take a merge consent away (ADR 0345, ADR 0356): `scope.js test` appends only the outcome of a command it ran itself. A `step` record states what the controller declares and is no evidence event. Every run record a reviewer reads is one the agent under review did not author, unless that agent rewrote both the trace and its digest, which the check does not see; an outside edit a later check sealed again is no longer read as edited (ADR 0117, ADR 0127, ADR 0227, ADR 0328, ADR 0359).
Breaks: silently
Check: tests/scope-digest.test.js — a trace rewrite, `sed -i`, `echo >>` append, and deletion are each reported once on stderr by the next writing verb, which completes and writes no record of the report, `open` over an edited planned ledger among them; eight parallel appenders, a killed holder's lock, a live holder's lock that is waited for without a budget and never broken, a broken holder that removes only its own lock, `init`'s rotation, `discard`, and an adopt with and without a local trace report nothing; a run with no sidecar, and a sidecar with no `trace.jsonl` digest, is sealed silently; a rewrite and a deletion of `dod.md` are each reported once, a `dod.md` present but unreadable refuses the verb, and `dod-merge` and `dod-line --root` report nothing; tests/scope-findings.test.js — a review log changed outside the verb reads as damaged through other writes until the reset; tests/scope-consent-withdraw.test.js — the withdrawal ends consent and grants none
Paths: plugin/scripts/scope.js, plugin/lib/trace-log.js, plugin/lib/run-digest.js, plugin/lib/run-check.js, plugin/lib/review-log.js, plugin/lib/dod-line.js, plugin/lib/dod-merge.js, plugin/lib/follow.js, plugin/lib/consent-withdraw.js, plugin/lib/revision.js, plugin/lib/revise-apply.js, plugin/hooks/hooks.json

### INV-0120

Class: process
Concepts: Implementer, Sibling surface, Dispatch prose
Statement: Every fix dispatch to the implementer, and the implementer's own brief for a fix dispatch, require it to bring each sibling surface in its own checkout into agreement with the rule or behaviour its fix changes, to report each place it checked and each it changed, and to report rather than edit a place outside its checkout, and to report rather than edit the `AGENTS.md` hierarchy and the knowledge base, which the doc pass owns. The same dispatch requires it to fix every other instance of the defect a finding names within the files the scope changes, to name each in its report, and to report an instance outside those files as an observation without fixing it. Every dispatching site sends back a fix report that omits the checked-and-changed list before the next step. Before the next step, every dispatching site also greps the checkout for the key phrase of the rule the fix changed, in its old wording and its new, and sends the report back in the same cycle for each hit in a file its checked list does not name, outside the `AGENTS.md` hierarchy and the knowledge base. A hit in `CHANGELOG.md` is release history and needs no change (ADR 0118).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/agents/implementer.md, plugin/skills/implement/SKILL.md, plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/references/implement-full.md, plugin/references/run-handoff.md, plugin/references/implement-full-fix-cycle.md

### INV-0121

Class: architecture
Concepts: Staged page, Scopetree
Statement: A staged page is written only into the main working tree's `.superdev/kb-pending/<scope>/`, whichever checkout the staging step runs from. Every staging instruction and the staged-page scan resolve that directory through `scope.js staging`, which refuses outside a git repository rather than fall back to the cwd (ADR 0119).
Breaks: silently
Check: tests/scope-root-base.test.js — the verb and the staged-page scan run from a linked worktree's cwd
Paths: plugin/scripts/scope.js, plugin/lib/status.js, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/references/doc-pass.md, plugin/references/implement-lite.md, plugin/agents/doc-writer.md

### INV-0122

Class: process
Concepts: Staged page, Scopetree, Run root
Statement: Only `/superdev:publish-kb` removes a staged page. `/superdev:wrap-up` refuses to close a run while its scopetree or a slicetree holds any file under its own `.superdev/kb-pending/`, before it removes either checkout (ADR 0119).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/wrap-up/SKILL.md

### INV-0123

Class: process
Concepts: Staged page, Next block, Stage
Statement: `/superdev:ship`'s post-merge hand-off, `/superdev:verify-ship`'s end message, and `/superdev:wrap-up`'s finish name a scope's staged pages by one rule, stated once in `references/shipped-run.md`, from a page count read in the same run. A count of zero names nothing. A command that starts its successor names none on that exit: ship's verify-ship and wrap-up routes and verify-ship's settled exit. The chain's last message names them, whichever of verify-ship or wrap-up ends it and whether it finishes, refuses, or stops (ADR 0119, ADR 0224, ADR 0253).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/ship/SKILL.md, plugin/skills/verify-ship/SKILL.md, plugin/skills/wrap-up/SKILL.md, plugin/references/scope-mode.md, plugin/references/shipped-run.md, plugin/agents/ship-step.md

### INV-0124

Class: process
Concepts: Base branch, Scope branch, Scopetree, Run kind
Statement: Every `/superdev:implement` invocation, at both execution tiers and every run kind, brings the base into the scope branch after the run lock is written and before the first slice starts (the one exception: at the `lite` tier a dirty scopetree with an `in-progress` slice skips the step, and the next invocation runs it). `/superdev:review` on a live scope run at a stage before `shipped`, `submitted` included, brings the base in the same way before §4.2's red evidence, which runs no test, and again before its stage write or its leave-alone, and at each fix cycle's end when the scope branch lacks the fetched base tip; a merge that resolved a conflict takes a `final-reviewer` re-review of its conflict resolution plus its reach before that write or leave-alone (ADR 0273), and neither the merge nor that re-review counts as a fix cycle. It merges no base at `shipped` or `closed` (ADR 0173, ADR 0221, ADR 0260). It merges the fetched remote base tip whether or not the local base could advance to it, and records that tip in the ledger's `**Base:**` header. Every range of the scope's own commits starts from the range base `scope.js base resolve` prints, the newer of `merge-base(<base>, <branch>)` and the recorded tip. A base that cannot be fetched is a degraded pass: the local base is merged and no tip is recorded (ADR 0120).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/scope-mode.md, plugin/references/scope-branch.md, plugin/references/implement-lite.md, plugin/references/implement-full.md, plugin/skills/review/**, plugin/references/review-scope-*.md, plugin/scripts/scope.js, plugin/lib/suite-base-get.js

### INV-0125

Class: process
Concepts: Deferred finding, Guard-rail remedy, Ledger
Statement: A deferred finding leaves the ledger's `**Deferred:**` record only after a fix cycle or the closing batch that carried it lands a commit and a later re-review no longer lists it. It re-enters a fix loop only at the scope review, when `final-reviewer` names a guard-rail remedy for it or when its bullet states a defect (ADR 0121, ADR 0211, ADR 0325, ADR 0361).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/references/implement-full.md, plugin/references/scope-mode.md, plugin/references/scope-findings.md, plugin/references/implement-full-fix-cycle.md

### INV-0126

Class: process
Concepts: Intent
Statement: In an attended `/superdev:plan` or `/superdev:brainstorm` interview, no question the agent composes offers an option whose load-bearing claims went unchecked. Each claim is checked against the repository or the third party's official docs before the question is asked, or is labeled as an assumption, and the evidence and every dropped option are shown in prose before the question (ADR 0122).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/cross-exam.md, plugin/skills/brainstorm/SKILL.md, plugin/skills/plan/SKILL.md

### INV-0127

Class: process
Concepts: Intent, Derived criteria
Statement: A question the agent composes in a `/superdev:plan` or `/superdev:brainstorm` interview offers at most two options. A single surviving option is stated in one line with its reason and is not asked, and no surviving option means no question. Brainstorm offers at most two directions, never every direction it explored, and plan's derive pass states its gap settlement as one proposal the operator confirms before slicing. A question a skill requires by name keeps its fixed option set (ADR 0122).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/cross-exam.md, plugin/skills/brainstorm/SKILL.md, plugin/skills/plan/SKILL.md, plugin/agents/final-reviewer.md

### INV-0128

Class: architecture
Concepts: Controller, Scope branch, Suite record
Statement: No hook runs a test suite on a merge. A slice merge into the scope branch runs no suite. Implement's base merge runs no suite. The integrated scope's first full-suite verification is the run handoff's one full run, where `docs/agents/verification.md` names no CI check, `scope.js suite reusable` accepts no standing evidence for the tip, and the scope is no **Markdown-only scope** (ADR 0364), or the named checks ship waits on (ADR 0255, ADR 0313). Ship's merge of the base is followed by a full-suite gate that ship takes itself. In a repository that configures neither a CI check nor a full test command, neither the run handoff nor ship runs a full suite, and ship writes no suite record (INV-0092). Where named CI checks are recorded, ship runs no local suite on the merged tip: it pushes it and waits on the named checks for the pushed head through `scope.js ci --wait` (INV-0191, ADR 0280). On the local path the gate is met by a suite record `scope.js suite reusable` accepts at the merged tip, by a carry, by the recorded rerun, by the Markdown-only scope answer (ADR 0364), or by a ship suite waiver for the merged tip (INV-0274), each without a green full run at the merged tip: a carried tip writes no suite record, and the record of a rerun or a waived run stays as the run left it. Otherwise, where a full test command is configured, the merging step runs `scope.js test full`, and that run's result is the suite record. INV-0017 states which records, carries, and reruns count.
Breaks: silently
Check: scripts/drift-check.js `implement-no-full-run` — no implement document instructs a full run outside the run handoff's one run
Paths: plugin/hooks/hooks.json, plugin/references/scope-mode.md, plugin/references/scope-branch.md, plugin/skills/ship/SKILL.md, plugin/references/implement-full.md, plugin/references/implement-lite.md, plugin/references/run-handoff.md, plugin/references/review-scope-*.md, plugin/agents/ship-step.md

### INV-0130

Class: architecture
Concepts: Run lock, Run root
Statement: A fresh run lock stops a second plan session, except that a lock naming a holder is fresh exactly while that holder is listed, with a readable listing that names at least one session, and passes its own session (INV-0244), through `scope.js open`'s nonce check, and a second implement session, through implement's entry liveness check. No hook refuses a scopetree's creation, so a run recreates its own absent scopetree with a plain `git worktree add` (ADR 0227).
Breaks: silently
Check: tests/scope-open.test.js — `scope.js open` stops a second plan session on a fresh lock; tests/plugin-layout.test.js — no run-lock hook exists or is registered
Paths: plugin/lib/plan-open.js

### INV-0131

Class: process
Concepts: Repair, Definition of Done (DoD), Scope anchor, Stage
Statement: A repair writes nothing to the original scope's records: not its anchor, its `dod.md`, or its ledger, and merging the repair closes nothing. Recreating the original's missing local run root from its anchor's own `shipped` snapshot copies those records and changes none of them (INV-0132). The original's line observed false is settled only by `/superdev:verify-ship` on the original scope, and no repair moves the original's stage (ADR 0124).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/plan/**, plugin/references/plan-contract.md, plugin/skills/verify-ship/**, plugin/skills/wrap-up/**, plugin/references/scope-mode.md, plugin/references/shipped-run.md, plugin/references/plan-repair.md

### INV-0132

Class: architecture
Concepts: Adopt, Repair, Run root, Scope anchor, Stage
Statement: A `shipped` run whose run root is missing locally is recreated only from its own scope anchor's `## Run state` snapshot at stage `shipped`, through `scope.js adopt --shipped`, which refuses every other stage. A local run at an earlier stage takes the same snapshot through `scope.js follow --apply` (INV-0058). Plain `adopt` and run init keep refusing a `shipped` snapshot, adoption writes nothing to the anchor, and `/superdev:status` adopts nothing (ADR 0124).
Breaks: silently
Check: tests/scope-publish-adopt.test.js — `adopt --shipped` adopts a shipped payload and refuses a live, closed, or stage-less one while plain adopt refuses shipped; final-reviewer's invariant compliance judges each caller
Symbols: adoptLines
Paths: plugin/scripts/scope.js, plugin/lib/run-state.js, plugin/references/scope-mode.md, plugin/references/shipped-run.md, plugin/skills/plan/**, plugin/skills/verify-ship/**, plugin/skills/wrap-up/**, plugin/skills/status/**

### INV-0134

Class: process
Concepts: Numbering collision, Scope branch, Base branch
Statement: A scope branch never reaches the base branch carrying a numbering collision. The base step at implement start moves each colliding number of the scope to the next free one before it merges the base. After the move, no line the scope branch added still cites the old number, except a line the attended operator kept as a legitimate citation of it. `/superdev:ship` merges nothing while one stands. In this repository, the test run fails while two ADRs share a number (ADR 0126).
Breaks: silently
Check: tests/scope-citations-collisions.test.js — the collision verb reports a same-number ADR with a different slug, and an invariant id, that base holds; tests/scope-citations-collisions.test.js — the citations verb reports an added line citing an old number, and none for a longer number or an unchanged line; scripts/drift-check.js `adr-numbers` — no two ADRs in docs/adr/ share a number
Paths: plugin/scripts/scope.js, plugin/lib/citations.js, plugin/lib/collisions.js, plugin/references/scope-mode.md, plugin/references/scope-branch.md, plugin/references/merge-conflicts.md, plugin/skills/ship/SKILL.md, plugin/agents/ship-step.md

### INV-0135

Class: architecture
Concepts: Run trace, Scope
Statement: The superdev-view mod only reads. It registers no hook on a tool call, a model step, a turn's end, or a subagent spawn, so it can deny, rewrite, or delay none of them, and it writes no file. The pane draws from the files under `.superdev/` alone (ADR 0141).
Breaks: silently
Check: mods/superdev-view/hooks/pane.test.tsx — the mod registers no agent, tool-call, model-step, or turn hook
Paths: mods/superdev-view/hooks/**

### INV-0137

Class: process
Concepts: Definition of Done (DoD), Release-risk criterion
Statement: Every Definition of Done `/superdev:plan` writes, on every change type and plan kind, names each release-risk category — rollback path, deploy-window data compatibility, consumer compatibility, production visibility — in exactly one `Release risk:` criterion or in one `Release risk: none` line that gives each category's reason. Whether the step runs is never plan's judgment (ADR 0133).
Breaks: silently
Check: the `scope.js dod-check` suite — a Definition of Done whose `Release risk:` lines leave a category unnamed is refused (INV-0189); that a category is named exactly once stays final-reviewer's invariant compliance judgement
Paths: plugin/skills/plan/**, plugin/references/plan-authoring.md

### INV-0143

Class: process
Concepts: Final-reviewer, Test-reviewer, Warm re-review, Reach, Delta review
Statement: A scope is read whole once, by the first full review: `final-reviewer` reads the changed code files, `test-reviewer` the changed test files, and together they cover every changed file. In a one-reader review `final-reviewer` reads both kinds (ADR 0370). Every later review and re-review reads the commits after the last judged tip plus their reach, a conflict-resolving base merge as its remerge-diff, and a fresh reviewer in place of a failed or denied one gets that same subject. Each one judges every Definition-of-Done criterion its subject or reach touches again, and every criterion when the criteria changed. The whole range is read again only on a verdict INV-0201 names (ADR 0273, ADR 0359).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it; the subject a dispatch hands is prose the controller follows
Paths: plugin/agents/final-reviewer.md, plugin/skills/review/**, plugin/references/review-scope-*.md, plugin/references/scope-mode.md, plugin/references/scope-findings.md

### INV-0144

Class: architecture
Concepts: Run trace, Ledger, Run lock
Statement: superdev-view draws only facts the ledger, the run trace, and the run lock state. A fact the run files lack is not drawn, never derived by the mod from order, timing, or a dispatch description (ADR 0140, ADR 0197).
Breaks: silently
Check: none — a heuristic can enter the mod's parser in any form, and no cheap test tells a reading from a derivation; a reviewer of a `mods/superdev-view/` change applies it.
Paths: mods/superdev-view/hooks/**

### INV-0147

Class: architecture
Concepts: Run trace, Ledger, Stage, Step
Statement: Every label superdev-view draws is a value the ledger or the run trace records, a `CONTEXT.md` glossary term, or a term the shipped prose defines. A label that needs a new term gets its glossary entry before the mod draws it (ADR 0141).
Breaks: silently
Check: none — a label can enter the mod's drawing code in any form, and no cheap test tells a recorded value from a coined one; a reviewer of a `mods/superdev-view/` change applies it.
Paths: mods/superdev-view/hooks/**

### INV-0150

Class: process
Concepts: Triage record, Deferred finding, Observation
Statement: Every observation and every blocking related defect a trigger meets reaches a triage record, as a new record or as a comment on an open record that plainly states the same defect. An uncertain match, a comment that fails or is denied, and a store document that defines no comment call create a new record. The one exception is a store document that defines no triage record (ADR 0145). A harmless finding of the scope and a deferred finding get none (ADR 0361).
Breaks: silently
Check: none — whether two findings state the same defect is a judgment no test can check; a reviewer of a change to a triage-record writer applies it.
Paths: plugin/references/store-records.md, plugin/references/scope-mode.md, plugin/references/scope-findings.md, plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/references/implement-full.md, plugin/skills/plan/SKILL.md, plugin/references/implement-full-fix-cycle.md

### INV-0151

Class: process
Concepts: Absorbed record, Triage record, Scope anchor
Statement: `/superdev:plan` absorbs a triage record or a plain issue only when the operator picks it, or the plan's argument or its picked intent's source line names it exactly (ADR 0337, ADR 0352). Only `/superdev:wrap-up` closes an absorbed record, and only once its citing criterion's verdict is met or the operator chose to close it. On a shared anchor, a repository's wrap-up closes an absorbed record only when its citing criterion is that repository's own line. The wrap-up that closes the anchor closes every absorbed record still open by the same verdict rule and reads a sibling's line from the anchor body (ADR 0285). A run that resolves a deferred finding closes only a record whose provenance names its own scope anchor and that no open scope anchor absorbs. A run that resolves a related defect closes the record its `**Related:**` bullet names, whatever that record's provenance, unless an open scope anchor absorbs it. In both cases a read of the record or of an Absorbs line that fails or is denied leaves the record open (ADR 0144, ADR 0145, ADR 0325, ADR 0337).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/plan/SKILL.md, plugin/skills/wrap-up/SKILL.md, plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/references/implement-full.md, plugin/references/implement-full-fix-cycle.md

### INV-0153

Class: architecture
Concepts: Backend command contract
Statement: A shipped executable hands text to a shell only to run a command it was given: the repository's test command, the repository's prepare command that `scope.js prepare` runs, the command line a caller hands `scope.js child`, each word quoted, a knowledge-base backend command template, the code-host document's check-status read script that `scope.js ci --wait` runs (ADR 0280), or the code-host document's pinned-merge script that `scope.js merge` runs with the pull request, the tested tip, and the title as arguments (ADR 0334). That shell is `sh`, resolved from PATH. No shipped executable names a shell by absolute path, starts `bash`, or runs a command through Node's default shell (`exec`, `execSync`, or `shell: true`) (ADR 0150).
Breaks: loudly
Check: scripts/drift-check.js `shell-spawn` — fails on a shell start under `plugin/hooks/`, `plugin/scripts/`, or `plugin/lib/` that breaks the rule
Paths: plugin/hooks/*.js, plugin/scripts/*.js, plugin/lib/*.js

### INV-0156

Class: architecture
Concepts: Test seam, Shipped tree
Statement: No JavaScript file in the shipped tree holds a test seam. A test seam is a code path, parameter, default value, option, environment read, export, or comment that exists only for superdev's own suites. The exports a suite requires and the `require.main === module` guards are the module interface, not seams. Shipped JavaScript reads only an environment variable a Markdown document in the shipped tree names, or one whose name starts with `CLAUDE_` (ADR 0154).
Breaks: silently
Check: scripts/drift-check.js `test-seams` — fails on shipped JavaScript that names one of superdev's own test files or reads an environment variable outside the rule; a reviewer catches an injected parameter or an unused export
Paths: plugin/**/*.js

### INV-0157

Class: process
Concepts: Implementer, Slice-reviewer, Controller
Statement: An implementer, a slice-reviewer, or the lite tier's inline controller that meets a failing test its own slice did not cause names it in its report, neither fixes it nor blocks the slice on it, and leaves it to the scope review's fix loop. A scope review fix dispatch whose finding is red evidence makes those failing tests the implementer's task. A failing test in red evidence the scope review reads, a red local suite record or a failed named check, is that review's Critical finding and joins its fix list, even when the scope did not cause it, unless the operator set that red local record aside with a review suite waiver (INV-0274); a triage record may sit beside its fix, never in its place. The rule stands in the agent body and in the dispatch prose that reaches it.
Breaks: silently
Check: scripts/drift-check.js `observation-no-suite-run` — the scope review's observation concept names no suite run as a source; final-reviewer's invariant compliance judges the rest
Paths: plugin/agents/implementer.md, plugin/agents/slice-reviewer.md, plugin/references/implement-full.md, plugin/references/implement-lite.md, plugin/references/review-scope-*.md, plugin/references/scope-mode.md, plugin/references/scope-findings.md

### INV-0158

Class: process
Concepts: Derived criteria, Definition of Done (DoD), Intent
Statement: `/superdev:plan`'s derive dispatch carries no line of the plan's Definition of Done, by path or by text, and `final-reviewer` in derive mode reads no Definition of Done by any route, on every plan kind (ADR 0158).
Breaks: silently
Check: scripts/drift-check.js `derive-no-dod` — plan's derive dispatch bullet hands no Definition of Done, and final-reviewer's derive mode reads none
Paths: plugin/skills/plan/SKILL.md, plugin/references/plan-revise.md, plugin/agents/final-reviewer.md

### INV-0159

Class: safety
Concepts: Guardrail
Statement: Each guardrail reads its own hook input and writes its own decision with code in its own file. A guardrail loads every plugin module it uses through a guarded require, and it keeps the failure posture it documents for each module on its own: when one module cannot load, when only some of its modules load, and when a function of a loaded module throws. In each of these cases slicetree-sweep removes nothing. scope-prune removes nothing either, with one exception: without its containment module it still prunes by tree comparison alone (ADR 0151).
Breaks: silently
Check: tests/scope-prune-guards.test.js, tests/slicetree-sweep.test.js — each runs its hook copied away from the modules it loads, with a stub module in each module's place that the test confirms was loaded, and asserts that hook's documented verdict; tests/scope-prune-guards.test.js also runs with its containment module throwing on load or carrying no probe, and asserts it prunes by tree comparison alone; tests/scope-prune-guards.test.js and tests/slicetree-sweep.test.js also run each hook with `plugin/lib/git-spawn.js` unloadable, missing a function the hook takes, or with one of those functions throwing, each beside a control stub that does prune or sweep, and assert that the hook prunes or sweeps nothing; tests/slicetree-sweep.test.js also runs a `parseBranchList` that throws for only one of two scopes, and asserts that the hook skips that scope and sweeps the other
Paths: plugin/hooks/*.js, plugin/lib/*.js

### INV-0162

Class: process
Concepts: Implementer, Slice, Criterion tag, Doc-writer
Statement: An implementer edits the `AGENTS.md` hierarchy only on a `docs` slice whose `spec` names that `AGENTS.md` text as its deliverable. Every other slice's implementer, and every fix implementer, leaves the `AGENTS.md` hierarchy to the doc pass. The agent body and every dispatch that reaches it state the same boundary (ADR 0161).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/agents/implementer.md, plugin/skills/implement/**, plugin/references/**, plugin/references/review-scope-*.md, plugin/skills/review/**

### INV-0163

Class: architecture
Concepts: Test audit, Gap audit, Test-auditor, Test-gap-auditor
Statement: A test audit's cost audit dispatches one `test-auditor` over the whole swept test set, because a redundant pair has two halves and a split sweep sees one of them. Only the gap audit splits its source set across `test-gap-auditor` dispatches, because a gap belongs to one symbol (ADR 0162).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/review-tests/SKILL.md, plugin/agents/test-*.md

### INV-0164

Class: architecture
Concepts: Parent link, Backend command contract
Statement: A parent-link edit reads the live parent through the `read` command at publish time and changes exactly one list-item line of it: it adds the child's `parent-link` line, with the blank lines that set it apart in a section whose own content, ahead of any subsection, holds no list item yet, and with one blank line after it when the line below is non-blank, not carried by the list item above, and opens no block of its own (a heading, a list item, a thematic break, a block quote, a fence, or an HTML block of types 1 to 6), or removes the child's own link line, with the blank line above it when it is the only list item of the section's own content, nested items counted. Every other byte of the parent stays as read, line endings included. The edit never replaces a section or the whole page, and the `update` it sends carries the parent's own title (ADR 0168).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/lib/kb-parent-link.js

### INV-0165

Class: process
Concepts: Backlog survey, Slice store, Ledger
Statement: `/superdev:status` prints every run's ledger block before it reads the slice store. An unconfigured store or a failed store listing prints one line naming the gap or the failure in place of the survey table and its move, so a store problem never hides local run state and never reads as an empty backlog (ADR 0163).
Breaks: silently
Check: none — the survey is prose a model runs, and final-reviewer's invariant compliance judges it
Paths: plugin/skills/status/SKILL.md

### INV-0166

Class: process
Concepts: Backlog survey, Ledger, Run lock
Statement: The backlog survey never recommends, and never offers to delete, a run live in another session: a run root whose ledger carries a standing `**Step:**` line and whose `run.lock` is under an hour old takes the `running` bucket (a lock that names a holder session is that old exactly while the holder is listed, INV-0244), whatever its stage or anchor match, and is never the recommended move (ADR 0163). A run between two steps, whose lock `scope.js prerun list` prints as `between`, takes the same bucket (ADR 0374).
Breaks: silently
Check: none — the survey is prose a model runs, and final-reviewer's invariant compliance judges it
Paths: plugin/skills/status/SKILL.md

### INV-0167

Class: process
Concepts: Backlog survey, Scope anchor, Published snapshot
Statement: The backlog survey never recommends taking over a run it cannot see live: an open scope anchor with no local run root whose `## Run state` snapshot stage is past `planned` and short of `shipped` takes the `elsewhere` bucket, and an `elsewhere` row is never the recommended move (ADR 0164).
Breaks: silently
Check: none — the survey is prose a model runs, and final-reviewer's invariant compliance judges it
Paths: plugin/skills/status/SKILL.md

### INV-0168

Class: process
Concepts: Candidate set, Standing code, Chained posture
Statement: `/superdev:review` resolves a path argument that names the invoking checkout's top level (its git top level is the checkout's own, and its git prefix is empty) exactly as it resolves no argument, in every repository state and under `--unattended` and `--chained` alike. A path into a subdirectory keeps the path shape. A named argument that resolves to nothing stops and names itself, and never falls through to the empty cascade (ADR 0165).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/review/SKILL.md

### INV-0169

Class: architecture
Concepts: Scope branch, Containment, Code host
Statement: A superdev push overwrites a remote scope or integration branch only through a lease naming the exact remote tip, and only in two cases (ADR 0167, ADR 0354). In the first case, superdev's own record says that this machine pushed the tip, or fetched and built on it. The containment test must also prove that base holds the tip's content. In the second case, the remote's own base has the tip in its history. No superdev push uses a bare force, and content alone never authorizes an overwrite. A new run of the same scope name keeps the record a finished run left of these two branches. The new run may therefore replace what the old run pushed. The record goes with the run's local files, and a tip that is not on record is then refused. A remote slice branch is overwritten only through a lease naming a tip read from superdev's own record, never from the remote-tracking ref. The record holds a tip this machine pushed or set out to push, or fetched and then built on. No push therefore overwrites a commit this machine does not know. The remote tip and base are read by their own branch names, never from `FETCH_HEAD` or a tag spelled like base. No superdev push puts back a branch the remote held and holds no more unless this machine deleted it (ADR 0354).
Breaks: silently
Check: tests/scope-push.test.js — the lease push on a pushed tip base holds, the rejected lease on a remote that moved after the fetch, and the refusal of a foreign remote tip, a local namesake included, and a `**Branch:**` line naming base in any spelling refused with nothing pushed; tests/scope-handover.test.js — the same push modes per branch, the lease naming the judged tip, the overwrite judged against the base `--base` names and never an unpushed local namesake or a tag, every spelling of base refused, and an integration branch that is base not pushed; and, for a slice branch, the lease naming the recorded tip, a tip another machine moved refused also right after a plain `git fetch`, the fast-forward alone with no record, the next push after a cut-off one, and after a hand push that followed an unreachable remote, a branch deleted on the remote not put back and one this machine deleted pushed again, and the slice tips gone from the record with a closed run's ledger and kept by an adopt; tests/scope-push.test.js — a tag spelled like base, a `FETCH_HEAD` replaced during the call, and a signal-ended ancestry read overwrite nothing; tests/scope-push.test.js and tests/scope-handover.test.js — another machine's tip that base holds by content alone is refused, a squash-merged leftover and a tip that takes work back included; a tip in the history of the remote's base is overwritten, and one in a local base alone is refused; and a new run under a closed run's scope name overwrites the old run's branch
Paths: plugin/lib/**, plugin/scripts/scope.js, plugin/skills/plan/SKILL.md, plugin/references/scope-mode.md, plugin/references/scope-branch.md

### INV-0170

Class: architecture
Concepts: Staged page, Parent link, Knowledge base
Statement: On a knowledge base whose configuration declares `- **Hierarchy:** links`, `/superdev:publish-kb` reports a staged page that names a `parent` as published only once the live parent body links it. A page whose parent link cannot be written (a preflight refusal, or a landed page whose link edit failed) is reported as not linked with its reason, and a page whose own write failed is reported as left staged; either way its staged file stays, and the next run retries the link without refusing the page because of this run's own write to it. No link is written before the page itself has landed (ADR 0168).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/lib/kb-apply.js, plugin/lib/kb-parent-link.js, plugin/skills/publish-kb/**

### INV-0171

Class: process
Concepts: Minor queue, Closing batch, 3-strike fix loop
Statement: Every harmless finding a slice review leaves is fixed in the closing batch, or named in the run's report when the batch leaves it out or takes it back. Where its text is lost, the report names its slice. Its queue entry stays in the ledger until the closing batch settles it, and a run that stops or blocks before that keeps the entry, one an earlier version queued included (ADR 0174, ADR 0361).
Breaks: silently
Check: tests/scope-ledger.test.js — the Minor queue verb's add, read, and clear, and a ledger with no queue section reading as an empty queue
Paths: plugin/references/implement-full.md, plugin/references/run-handoff.md, plugin/lib/ledger-records.js, plugin/scripts/scope.js, plugin/references/review-scope-batch.md, plugin/references/implement-full-fix-cycle.md

### INV-0172

Class: architecture
Concepts: Chain start, Run root, Next block
Statement: A chain command takes its state from its own arguments and the run root, never from the conversation that preceded it. Started with the arguments its predecessor's Next block prints, it behaves the same when its predecessor started it in the same conversation, after `/clear`, and in a new session (ADR 0176, ADR 0253).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it; a fact only a conversation holds has no file a test could read
Paths: plugin/references/response-shapes.md, plugin/references/run-handoff.md, plugin/skills/implement/SKILL.md, plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/skills/submit-pr/SKILL.md, plugin/skills/ship/SKILL.md, plugin/skills/verify-ship/SKILL.md, plugin/skills/wrap-up/SKILL.md, plugin/agents/submit-pr-step.md, plugin/agents/ship-step.md

### INV-0173

Class: process
Concepts: Final-reviewer, File run
Statement: `final-reviewer` runs no test, in scope mode and in ad-hoc mode, and reviews against the result `/superdev:review` hands it. In ad-hoc mode the review skill runs one file run over the subject's changed test files that exist at its tip, or reports that no test file changed, and only where the subject's tip is the checked-out tree: the working tree's uncommitted changes, or a range ending at `HEAD` on a clean working tree. Every other subject runs no test, and the report names the reason. An inline fix adds one closing run in the fix worktree. Where a fix repairs a defect or changes behavior and a selector is usable, it is the complete selector over the fix range. Otherwise it is one file run over the range's changed test files. A repository with no test command gets no run (ADR 0228, ADR 0313, ADR 0346). The full suite runs in ad-hoc mode only when the operator asks for it, and never under `--chained` (ADR 0179). In scope mode the review skill runs no test, hands the first dispatch no run, and hands any red evidence it read as Critical findings, except a red local record a review suite waiver sets aside (INV-0274); `/superdev:ship` takes the full-suite evidence (ADR 0255).
Breaks: silently
Check: scripts/drift-check.js `scope-review-no-full-run` — no scope-review document instructs a full or whole-repo run outside the ad-hoc operator-asked clause; final-reviewer's invariant compliance judges the rest
Paths: plugin/agents/final-reviewer.md, plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md

### INV-0175

Class: process
Concepts: Doc-writer, Affected form, Suite record
Statement: `/superdev:document` runs no test command, in any mode or fix round, and `/superdev:setup` runs no test command in any configuration. Setup validates an affected form only through read-only tool queries, and asks the operator where a query fails or cannot decide (ADR 0189). Running the prepare command in a probe worktree is no test run (ADR 0218).
Breaks: silently
Check: scripts/drift-check.js `doc-setup-no-test-run`
Paths: plugin/skills/document/**, plugin/references/document-procedure.md, plugin/skills/setup/**, plugin/agents/doc-writer.md, plugin/agents/doc-reader.md, plugin/references/doc-pass.md

### INV-0177

Class: architecture
Concepts: Run trace
Statement: The run trace carries a record kind only while a shipped superdev decision or a reviewer rule reads it. A kind that only superdev-view reads is not written (ADR 0197).
Breaks: silently
Check: none — whether a reader acts on a kind is a reading of prose and code together; a reviewer of a change that adds a trace kind applies it.
Paths: plugin/lib/trace-log.js, plugin/scripts/scope.js

### INV-0178

Class: process
Concepts: Intent, Intent record
Statement: A handoff of a ready intent (`/superdev:brainstorm`, `/superdev:sweep`, `/superdev:review-tests`, and `/superdev:plan`'s write of a later **Chain link**) reports the intent handed off only once its intent record exists in the slice store, and then leaves no local intent file. A write that loses the record's intent signal counts as failed. A draft intent never reaches the store. When the record could not be written, the local file stays ready and the report says the intent exists only in this checkout. `/superdev:plan` offers every open intent record and never requires the local file (ADR 0199, ADR 0340).
Breaks: silently
Check: none — the handoff is skill prose against a live store; final-reviewer's invariant compliance judges it
Paths: plugin/skills/brainstorm/SKILL.md, plugin/skills/sweep/SKILL.md, plugin/skills/review-tests/SKILL.md, plugin/skills/plan/SKILL.md, plugin/references/intent-handoff.md, plugin/references/plan-chain.md

### INV-0180

Class: architecture
Concepts: Operator configuration, Backend command contract, Knowledge base
Statement: The shipped plugin reads no environment variable that superdev defines, and passes none to a child process, except `SUPERDEV_STEER_FILE`, the steering-file path the conductor sets on its own `claude -p` start and resume lines (ADR 0316). Every knob comes from the operator configuration, and a knowledge-base backend command takes its values only from the JSON file named by `$1`, never from its command text (ADR 0207).
Breaks: silently
Check: the drift check that forbids a `SUPERDEV_` environment variable in shipped code and prose; the publish-kb suites that run a template against the values file
Paths: plugin/lib/push.js, plugin/lib/kb-backend.js, plugin/lib/kb-backend-config.js, plugin/lib/operator-config.js, plugin/references/assignee.md, plugin/references/knowledge-base-forgejo.md, plugin/references/knowledge-base-confluence.md, plugin/hooks/steer.js, plugin/lib/test-verb.js, plugin/hooks/hooks.json, plugin/skills/conduct/SKILL.md

### INV-0181

Class: architecture
Concepts: Ledger, Run trace, Run root
Statement: A delete of a run's `ledger.md` or `trace.jsonl`, by whatever means, is detected like any other outside write: the next `scope.js` verb that writes to the run finds the file absent while its digest is present, warns once on stderr naming the file, and goes on. A delete of any other path in a run root is no concern of the check. Only `scope.js discard`, at `planned`, and `scope.js abandon apply`, from `planned` through `submitted`, remove the ledger, run trace, and digest sidecar of a run that is not closed (ADR 0208, ADR 0227, ADR 0288, ADR 0328). The scope-prune hook removes the whole run root of a run at stage `closed`. Both verbs also remove the run's push and fetch records.
Breaks: silently
Check: tests/scope-digest.test.js — the ledger deletion and trace deletion cases; the `scope.js discard` suite; the `scope.js abandon` suite
Paths: plugin/lib/run-check.js, plugin/lib/run-digest.js, plugin/lib/discard.js, plugin/lib/abandon.js, plugin/lib/abandon-apply.js, plugin/hooks/scope-prune.js, plugin/scripts/scope.js, plugin/skills/plan/SKILL.md

### INV-0182

Class: architecture
Concepts: Definition of Done (DoD), Criterion tag, Scope anchor
Statement: Every unjudged checklist line of a multi-slice epic's Definition of Done reaches the store with a tag `dod-line` reads: slice ids, store references joined by `, ` with no brackets, `scope`, `docs`, or on a shared anchor the qualified `scope (<component>)` or `docs (<component>)` (ADR 0285). The component is non-empty and holds no `,`, `(`, `)`, or ` — `. The `scope.js dod-check` malformed-tag check reads only a line's rightmost ` — ` segment, so a malformed qualified tag whose component holds ` — ` escapes it. A person also reads a ` — ` inside a tag like the line's other separators. `/superdev:setup` therefore refuses a component name holding ` — ` before a tag holds it. `/superdev:plan` writes store-notation tags only through `scope.js dod-tags`, which refuses a body holding an untagged unjudged line or a slice id its map lacks (ADR 0209).
Breaks: silently
Check: the `scope.js dod-tags` suite
Paths: plugin/scripts/scope.js, plugin/lib/dod-line.js, plugin/skills/plan/SKILL.md, plugin/references/plan-contract.md, plugin/references/issue-tracker-forgejo-plan.md, plugin/references/issue-tracker-github-plan.md, plugin/references/issue-tracker-jira-plan.md, plugin/references/plan-authoring.md

### INV-0184

Class: process
Concepts: Chain start, Next block
Statement: A chain start passes the started command only the arguments its Next block would print, plus `--unattended` when the starting run is unattended. No rule, bar, or limit of the starting command reaches the started command, which takes its limits from its own skill. A step-scoped bar, such as `/superdev:review`'s integration bar or `/superdev:document`'s bar on test runs, ends at the start (ADR 0253).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/response-shapes.md, plugin/references/review-scope-*.md, plugin/references/run-handoff.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md

### INV-0185

Class: process
Concepts: Doc-reader, Doc-writer, Staged page
Statement: Every doc pass `/superdev:document` runs, ad hoc or on a live run, ends with a reader test, or with the degraded entry a denied reader writes, except the pass with an empty file list below. The reader's file list holds every doc the pass changed, every doc the writer judged current, and every page staged under the run's staging path whose action is not `delete`. The main pass is a writer dispatch that is no fix round. The run can reconcile the docs inline in place of the main pass's writer, which was denied or gave no report. The docs that reconcile changed or judged current then take the place of the writer's. In the main pass, a writer that was asked again and still gave no report is settled by what it left (ADR 0372). Where it left a commit or a staged page, the list holds each doc it changed and did not delete. The list holds none of the docs it judged current, and the report says that those are unknown. Where it left neither, the run reconciles inline. On a pass that dispatches no writer because the inline doc pass is fresh (ADR 0301), the list holds every doc the inline pass changed or judged current, every doc the scope's own commits changed that the scope tip still holds, every non-Markdown file whose comments the inline pass rewrote, and those staged pages. A pass has an empty file list in two cases, and only where the run found no commit of clarity edits. Its writer, or its inline pass, judged no doc relevant and staged nothing. Or it left only deletions, and the list holds no doc and no staged page. Such a pass dispatches no reader. Its report gives the stated reason, or names the deletions where there is none. Every other doc pass ends on a reader's result, never on a writer's or an inline pass's claim alone (ADR 0219, ADR 0301, ADR 0372).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/agents/doc-reader.md, plugin/agents/doc-writer.md, plugin/references/implement-lite.md, plugin/references/doc-pass.md, plugin/scripts/scope.js

### INV-0186

Class: architecture
Concepts: Run lock, Run trace
Statement: Each record written to a run root's `trace.jsonl` sets that run root's `run.lock` mtime to the current time when the lock exists as a regular file. The refresh never creates a lock, never changes its content, never follows a symlink, and never changes whether the record counts as written (ADR 0220). A chain step's holder session, not this refresh, keeps a run live while its session runs (INV-0244, ADR 0329).
Breaks: silently
Check: tests/scope-trace.test.js — a trace record refreshes a two-hour-old lock with its bytes unchanged, creates no lock, leaves a symlinked lock's target, a directory lock, another run root's lock, and a removed run root as they were, refreshes nothing on a failed append, and a `step` record refreshes the lock
Paths: plugin/lib/trace-log.js

### INV-0188

Class: architecture
Concepts: Topic page, Knowledge base, Staged page
Statement: The doc pass writes knowledge-base text only to a page the outline names explicitly. An outline entry that holds a placeholder names no page. Text no named page fits goes to a new outline entry, added to `docs/agents/knowledge-base.md` in the scope's doc commit with its reason, before any page for it is written. A page the outline does not name is corrected when the change makes it stale, and receives no new text.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/doc-pass.md, plugin/agents/doc-writer.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/references/knowledge-base-*.md

### INV-0189

Class: process
Concepts: Absorbed record, Scope anchor, Definition of Done (DoD), Release-risk criterion
Statement: Before ship, every entry on a scope anchor's Absorbs line is cited as `(triage <reference>)` by exactly one Definition-of-Done criterion, and every such citation names an entry on that line. The Definition of Done carries a `Reachable:` criterion and `Release risk:` criteria naming all four release-risk categories. `/superdev:plan` refuses to write an anchor that breaks this, and a scope review of one holds the stage with an `**Unresolved:**` entry per problem. Both read it through `scope.js dod-check`, never by their own judgement (ADR 0233). `/superdev:plan` also refuses to write an anchor without exactly one Structural line, outside the checklist, reading yes or no with a reason, through `scope.js dod-check --plan`. The scope review never requires that line, so an anchor planned before it existed passes (ADR 0331).
Breaks: silently
Check: the `scope.js dod-check` suite
Paths: plugin/scripts/scope.js, plugin/lib/dod-check.js, plugin/skills/plan/SKILL.md, plugin/references/review-scope-*.md, plugin/references/plan-contract.md, plugin/references/plan-authoring.md

### INV-0190

Class: process
Concepts: Definition of Done (DoD), Settled line, Open line, Tick
Statement: A Definition-of-Done line's state is decided by its verdict note, never by its checkbox. A line noted `met:` or `accepted:` is settled; a line noted `not met:` or `ceiling:`, or carrying no note, is open. Every command that judges a line's state applies this one rule, so a line wrap-up calls open is a line verify-ship observes (ADR 0247).
Breaks: silently
Check: scripts/drift-check.js `dod-box-rule` — no shipped prose judges a line by its box; tests/scope-dod-line.test.js — `scope.js dod-line` writes exactly the lines in `mods/superdev-view/hooks/dod-fixtures.ts`, which `mods/superdev-view/hooks/parse.test.ts` counts by their note, and the tag and verdict patterns in `mods/superdev-view/hooks/parse.ts` read as `plugin/lib/dod-line.js`'s
Paths: mods/superdev-view/hooks/parse.ts, plugin/references/dod-ticks.md, plugin/references/shipped-run.md, plugin/references/doc-pass.md, plugin/references/implement-lite.md, plugin/skills/verify-ship/SKILL.md, plugin/skills/wrap-up/SKILL.md, plugin/skills/ship/SKILL.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/agents/doc-writer.md, plugin/references/review-scope-mode.md, plugin/agents/final-reviewer.md, plugin/references/plan-repair.md, plugin/skills/submit-pr/SKILL.md, plugin/references/run-handoff.md, plugin/references/plan-contract.md, plugin/agents/submit-pr-step.md, plugin/agents/ship-step.md

### INV-0191

Class: process
Concepts: Named check, Pinned merge, Suite record
Statement: Where `docs/agents/verification.md` at the merged head names CI checks, `/superdev:ship` merges a pull request only when every named check reads green on the exact head SHA it pins the merge to. A named check that is missing, pending, or failed on that SHA lands nothing, and a check not named counts for nothing. Where several reports on that SHA carry one name, every one of them reads green. Ship runs no local full or whole-repo command on that path, and writes no suite record from the check status (ADR 0255).
Breaks: silently
Check: `tests/scope-ci.test.js` holds the verdict of `scope.js ci`; final-reviewer's invariant compliance judges ship's CI gate and the hand-merge adopt
Paths: plugin/skills/ship/**, plugin/references/code-management-*.md, plugin/scripts/scope.js, plugin/lib/ci.js, plugin/lib/verification.js, plugin/agents/ship-step.md

### INV-0192

Class: process
Concepts: Named check, Pinned merge
Statement: superdev waits on a CI check only through `scope.js ci --wait`, which re-reads the check status every 30 s and ends at the first green, failed, or cannot-judge verdict, after three failed reads in a row, or at its deadline. `/superdev:ship` runs it in the background with a 60-minute deadline. A named check still not green at the deadline makes ship refuse, naming the SHA and the checks still pending. After the host refuses ship's pinned merge while a reported check is still pending on that SHA, ship waits through `scope.js ci --every --wait`, which judges every reported check and ends only once none is pending, after three failed reads in a row, at its deadline, or on a signal. Ship then retries the same pinned merge once, and only after a wait that ended with a verdict. The `--every` verdict gates no merge: the host decides. `/superdev:verify-ship` waits through the same call, for at most 60 minutes and once per commit in one invocation, where an open criterion's evidence is a check still pending on that commit, one the check status does not report, or every check of that commit. For an unreported check, and for every check of the commit, the wait carries `--grace 300`: for its first 300 s, counted from its start and inside the deadline, a read with no pending check does not end it. A check still unreported at the end never counts as passed. The wait's verdict settles no criterion: only the observation after it does (ADR 0363, ADR 0366). superdev triggers, re-runs, and cancels no CI run (ADR 0255, ADR 0280, ADR 0296).
Breaks: silently
Check: drift-check `no-ci-wait` forbids a wait or a poll on CI in shipped prose; `tests/scope-ci-wait.test.js` holds the verb's bounds; final-reviewer's invariant compliance judges ship, verify-ship, submit-pr, setup, review, and the code-host seeds
Paths: plugin/skills/**, plugin/references/**, plugin/agents/**, plugin/lib/ci.js

### INV-0193

Class: process
Concepts: Suite record, File run
Statement: `/superdev:review` starts no full-suite run on its own, in scope mode or ad hoc, in every repository: its fix loop runs file runs, except one `scope.js test full` at a fix cycle's tip where `## CI` names no check and the cycle closes a red full-suite result that names no failed test file, and the scope's full-suite evidence is the run handoff's record or the named CI checks, taken at `/superdev:ship`. An ad-hoc review runs the full command only where the operator asks for it, and never under `--chained`. `/superdev:submit-pr` runs no full-suite run before it opens the pull request (ADR 0255, ADR 0313, ADR 0360).
Breaks: silently
Check: scripts/drift-check.js `scope-review-no-full-run` — the review prose instructs no full run outside the ad-hoc operator-asked clause; final-reviewer's invariant compliance judges the review and submit-pr prose
Paths: plugin/skills/review/**, plugin/references/review-scope-*.md, plugin/agents/final-reviewer.md, plugin/skills/submit-pr/**, plugin/agents/submit-pr-step.md

### INV-0194

Class: architecture
Concepts: Containment, Scope branch, Run root
Statement: A branch listing git could not produce never reads as a repository without that branch. Where the listing fails, `hooks/scope-prune.js` prunes nothing. A listing that succeeds and finds no branch is the only absence it reads.
Breaks: silently
Check: tests/scope-prune-main.test.js — a failing `for-each-ref` prunes nothing
Symbols: branchNamesFrom
Paths: plugin/hooks/scope-prune.js

### INV-0195

Class: architecture
Concepts: Run trace, Tier
Statement: A grading step or decision table whose every branch the ledger, the run trace, `dod.md`, git, the main working tree's `.superdev/` files, or a slice-store or code-host fact the caller read through the backend document and hands over decides is carried by one read-only `scope.js` verb, and no reference, skill, or agent repeats the procedure the verb carries. A reference, skill, or agent names the verb, what each verdict means, and the judgment the agent keeps.
Breaks: silently
Check: none — a duplicated procedure in prose is a wording fact no drift check may assert (ADR 0153); review reads the prose beside the verb
Paths: plugin/references/**, plugin/skills/**, plugin/agents/**

### INV-0196

Class: architecture
Concepts: Run trace, Tier
Statement: A read-only grading or decision verb prints a verdict, or the filtered lines or section its caller named. It prints no raw data that a reader needs a reference to interpret.
Breaks: silently
Check: none — the property is a reading of output meaning; each verb's suite pins its verdict lines
Paths: plugin/scripts/scope.js

### INV-0197

Class: architecture
Concepts: Slice readiness check, Intent challenge
Statement: A slice readiness check or an intent challenge whose dispatch ends without a result, after its one retry, reads as `not run` with its reason, never as a check that found nothing, and the controller that dispatched it never applies its lens itself (ADR 0265).
Breaks: silently
Check: none — the rule is prompt prose, and no drift check asserts how a positive clause is worded (ADR 0153); review reads the plan and brainstorm prose beside the two agent bodies
Paths: plugin/skills/plan/SKILL.md, plugin/skills/brainstorm/SKILL.md, plugin/agents/slice-readiness-reviewer.md, plugin/agents/intent-challenger.md

### INV-0198

Class: correctness
Concepts: Slicetree, Scopetree, Prepare command, Guardrail
Statement: Every shipped reader of a repository's registered working trees takes them from `listWorktrees`, which reads `git worktree list --porcelain -z`. It keeps a working-tree path holding a newline whole on a git of 2.36 or later, the first that supports the NUL-separated listing. No other shipped hook or module spawns `git worktree list` and parses its text.
Breaks: silently
Check: scripts/drift-check.js `worktree-list-one-parser` — no file at the top level of `plugin/hooks/`, `plugin/scripts/`, or `plugin/lib/` other than `plugin/lib/git-spawn.js` spawns `'worktree', 'list'`
Symbols: listWorktrees
Paths: plugin/lib/git-spawn.js, plugin/hooks/slicetree-sweep.js, plugin/lib/prepare.js, plugin/lib/scope-checkout.js, plugin/lib/plan-open.js

### INV-0199

Class: correctness
Concepts: Scope branch, Run root, Containment
Statement: `hooks/scope-prune.js` records a scope branch that its containment test found not contained, naming the base commit and the branch commit it tested. While both commits still equal the ones recorded, a later Stop skips the test for that scope and reaps nothing. A change of either commit, or a record that cannot be read, runs the test again. Only a decisive answer is recorded: a git call that failed is never recorded as not contained. The record never stands in the way of a branch that is gone. The record never counts toward the run root's staleness clock, so it neither defers nor hastens a reap (ADR 0007).
Breaks: silently
Check: tests/scope-prune-containment.test.js — a second Stop on an unchanged not-contained scope runs no containment git call, a moved base or branch reruns the test and reaps once the branch is contained, an unreadable record reruns the test, and a run root whose only fresh file is the record still reaps
Paths: plugin/hooks/scope-prune.js, plugin/lib/containment.js

### INV-0201

Class: safety
Concepts: Reviewed tip, Delta review, Ledger
Statement: A scope review records a reviewed tip at every tip it judged, a finding open or not, together with the open findings, the fix cycles spent, and the state of the closing batch. No exit clears the record while the scope branch still holds the tip. A plan revision ends it, so the next review reads the whole range (ADR 0356). A later review reads the whole range only when there is no record, the record is unreadable, its open findings are missing or altered, the recorded tip is no first-parent ancestor of the scope branch tip, or git cannot show what changed. A changed Definition of Done leads to a delta review that judges every criterion again (ADR 0273, ADR 0359).
Breaks: silently
Check: the suite of `scope.js reviewed` — each whole-range fallback, the delta and unchanged cases, a record with findings open, a changed criterion, a digest unmoved by ticks and notes, and a ledger without the header
Paths: plugin/scripts/scope.js, plugin/lib/reviewed-tip.js, plugin/lib/revise-apply.js, plugin/lib/ledger.js, plugin/references/review-scope-*.md

### INV-0202

Class: safety
Concepts: Ledger, Run root
Statement: Every `scope.js` verb that changes a run's ledger reads it and writes it back inside one hold of the run's `digest.lock`, so two verbs changing one ledger at once each land their change and neither loses the other's row or header. A verb never waits on a hold its own process already has, and a hold is broken only when the process its token names is dead or the lock is older than `LOCK_STALE_MS` (30 s) in `plugin/lib/run-digest.js`.
Breaks: silently
Check: tests/scope-ledger-write.test.js — concurrent ledger writers each land their change; a planned re-init racing a `step set` loses neither; of two adopts at once one writes and one refuses; a nested hold reuses its outer hold's lock and breaks nothing; tests/scope-digest.test.js — a live holder's lock is waited for, a dead holder's fresh lock is broken at once
Paths: plugin/lib/ledger.js, plugin/lib/ledger-lifecycle.js, plugin/lib/run-state.js, plugin/lib/ledger-records.js, plugin/lib/reviewed-tip.js, plugin/lib/covered-tip.js, plugin/lib/suite-base-get.js, plugin/lib/tier.js, plugin/lib/run-digest.js, plugin/lib/atomic-write.js, plugin/lib/dod-merge.js

### INV-0203

Class: architecture
Concepts: Scope branch, Containment, Code host
Statement: Every superdev step that reaches a remote, a push of the scope branch, a fetch of base, or a containment refetch, names the `Remote:` value of `docs/agents/code-management.md` or a remote its caller passed explicitly. With neither, the step reaches no remote; no step falls back to a remote named `origin`.
Breaks: silently
Check: tests/scope-open.test.js — `open` with no `--remote` refetches from the configured remote, and with no `Remote:` value refetches nothing; tests/remote.test.js — the top-level `Remote:` value from a subdirectory, and null with none; tests/scope-contained.test.js — the configured remote and the no-remote local verdict; tests/scope-handover.test.js — `handover` with no `--remote` pushes to the `Remote:` value, and with none reads `no-remote-value`; tests/scope-config.test.js — `config remote` prints what `resolveRemote` returns
Paths: plugin/lib/plan-open.js, plugin/lib/contained.js, plugin/lib/containment.js, plugin/lib/remote.js, plugin/lib/config.js, plugin/lib/branch-delete.js, plugin/lib/handover.js, plugin/skills/ship/SKILL.md, plugin/references/shipped-run.md, plugin/references/scope-branch.md, plugin/references/code-management-*.md, plugin/agents/ship-step.md

### INV-0204

Class: architecture
Concepts: Scope branch, Containment, Code host
Statement: A superdev step deletes a scope branch only when base contains it, and an attended wrap-up deletes it only on the operator's yes to its one branch question. An afk or a conducted wrap-up deletes a contained scope branch without asking. The one exception is `scope.js abandon apply`, after the operator's one abandon confirm, which deletes the branch whether or not base contains it (ADR 0288). The remote delete is leased on the tip the containment test judged, so a remote branch that moved since keeps its commits; a remote branch already gone counts as deleted. A run's integration branch is deleted only together with its scope branch, under the same yes or the same standing answer, the same containment rule, and the same lease (ADR 0354). One more condition covers a contained branch this machine holds no local branch of, at a tip it neither pushed nor fetched. Such a branch is deleted only where base also holds every change its commits made (ADR 0354). A remote slice branch is deleted only when the remote holds its merge, under a lease on the judged tip, with the same abandon exception (ADR 0354). A slice branch counts as merged only where its ledger row is at `merged` and records the merge's range. A merge message never counts, because an earlier run may have used the same scope name. A slice branch with no commit of its own is not merged, and neither is one whose tip holds commits on top of the recorded range. A remote that cannot be read deletes no slice branch.
Breaks: silently
Check: tests/scope-branch-delete.test.js — a not-contained branch deletes nothing, a remote moved past the tested tip is kept, a remote already gone reads deleted, no `--remote` deletes the local ref alone, and the integration branch goes with a contained scope branch, stays with a kept one, and stays where base does not contain it; tests/scope-slice-branches.test.js — an unmerged slice branch, one with no commit of its own, one with a pushed commit on top of its recorded range, and another scope's are kept, an open one is kept where base holds an earlier run's merge of the same slice name, one that moved is kept, and an unreachable remote deletes nothing; tests/scope-handover.test.js — a landed slice's remote branch is deleted only after the push that holds its merge, a rebased slice's included, one whose row records no range is kept, one with a pushed commit on top of its recorded range is kept, one that base holds an earlier run's merge of the same name for is kept while its own merge is not pushed, and one that moved is kept; tests/scope-abandon-apply.test.js and tests/scope-abandon-branches-apply.test.js — a remote moved past the inventoried tip is kept
Paths: plugin/scripts/scope.js, plugin/lib/branch-delete.js, plugin/lib/slice-merge.js, plugin/lib/slice-branches.js, plugin/lib/handover.js, plugin/lib/abandon.js, plugin/lib/abandon-apply.js, plugin/skills/wrap-up/SKILL.md, plugin/agents/wrap-up-step.md, plugin/hooks/scope-prune.js

### INV-0205

Class: architecture
Concepts: Shipped tree
Statement: Every CLI the shipped tree carries under `plugin/scripts/` answers `--help` or `-h` with its usage on stdout and exit 0, reading no stdin and acting on nothing else: no ledger, repository, backend, or file is read or written. The token is data, never a help request, where it is the value of a flag that takes one or the free text a verb takes.
Breaks: silently
Check: tests/scope-help.test.js — the full usage, a verb's entries, and a subcommand's entries, each with exit 0 and no stdin read; tests/publish-kb.test.js — usage with exit 0 outside any repository; tests/kb-patch.test.js — usage with exit 0 and no page read
Paths: plugin/scripts/**, plugin/lib/usage.js

### INV-0206

Class: process
Concepts: Inline off-ramp, Inline run, Slice store, Code host
Statement: Before the operator's yes to an **Inline run**, an inline off-ramp writes no slice, epic, intent record, scope branch, or pull request to the slice store or the code host, makes no commit for the run, and pushes nothing. That yes follows a question that shows the run's Definition of Done. The setup it opens files one single-slice scope anchor, cuts the scope branch from base, and puts only the inline changes on it, and every command from `/superdev:implement` on treats the run as any other (ADR 0369). At every point the off-ramp edits no tracked file in the invoking checkout, nor switches its branch: its work runs in its own worktree on its own branch under the ignored `.superdev/`. Without that yes, its only store writes are these: the claim once the worktree is cut, on each triage record, plain issue, or intent record the work started from (ADR 0362); at the successful exit, the settle comment or close on the intent record the plan was seeded from, and one comment naming the branch on each other claimed record. Each of those other records stays open. Where the branch is kept, the off-ramp settles and deletes an intent or a draft only at its exit report (ADR 0346). In an inline run, the setup settles and deletes them once the ledger step is done, before `/superdev:implement` starts (ADR 0369). Work that stops short of its point loses neither. A setup that stops, before the ticket or after it, settles and deletes neither.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/inline-offramp.md, plugin/references/inline-run.md, plugin/skills/brainstorm/SKILL.md, plugin/skills/plan/SKILL.md

### INV-0207

Class: architecture
Concepts: Staged page, Run root, Ledger, Stage
Statement: `publish-kb.js` sends a scope's staged pages without `--allow-unmerged` only when the scope is `_adhoc`, its run root is gone, or its ledger's `**Stage:**` reads exactly `shipped` or `closed`. A standing run root whose ledger is missing, unreadable, carries no `**Stage:**` line, or reads any other stage refuses and names what it read; it never reads as settled. A run root, `.superdev/scopes`, or `.superdev` that is a dangling symlink is unreadable, never gone, and refuses naming the read error even under `--allow-unmerged`.
Breaks: silently
Check: tests/publish-kb-gate.test.js — a gone run root, `shipped`, and `closed` publish; every other stage, a missing or unreadable ledger, and a ledger with no Stage line refuse; tests/publish-kb-hardening.test.js — an unreadable ledger, a dangling run root or .superdev/scopes symlink refuses past --allow-unmerged
Paths: plugin/lib/kb-gate.js, plugin/scripts/publish-kb.js

### INV-0208

Class: process
Concepts: Claim, Scope anchor, Triage record, Plain issue, Intent record, Inline off-ramp, Assignee
Statement: `/superdev:implement` never creates or adopts a run on a scope anchor claimed by someone else without the operator's explicit yes, and under `--unattended` it blocks instead. It never replaces an anchor's assignees with the operator over an assignee set naming someone else that the operator has not judged. That includes the set it reads just before the ledger write. The inline off-ramp cuts no worktree for a triage record, plain issue, or intent record it reads as claimed by someone else without that yes, and replaces no assignee set naming someone else that the operator has not judged. That includes the set it reads just before the cut (ADR 0362). `/superdev:status` never recommends a move on an anchor, a triage record, an intent record, or an untriaged item claimed by someone else.
Breaks: silently
Check: none — the rule lives in skill prose, which no suite executes
Paths: plugin/skills/implement/SKILL.md, plugin/skills/status/SKILL.md, plugin/references/run-init.md, plugin/references/inline-offramp.md

### INV-0209

Class: process
Concepts: Controller, Scopetree, Commit convention
Statement: Every local merge commit superdev instructs in a scopetree, a slice merge, the integration-branch merge, or a merge that brings base in, carries a message that follows the repository's commit convention, passed to git as a message file written outside every worktree through a quoted heredoc, so the shell expands none of its text, and its body names the merged branch or commit. A merge commit the repository's commit-msg hook refuses is escalated to the operator, and blocks an unattended run; superdev never bypasses the hook, never commits the refused merge itself, and never invents a message to satisfy it.
Breaks: silently
Check: scripts/drift-check.js `merge-message-required` — no shipped prose instructs a local merge commit without a message
Paths: plugin/references/implement-full.md, plugin/references/implement-full-resume.md, plugin/references/scope-branch.md, plugin/references/merge-conflicts.md, plugin/references/plan-authoring.md, plugin/skills/ship/SKILL.md, plugin/agents/ship-step.md

### INV-0210

Class: process
Concepts: Prototype detour, Base branch, Scopetree
Statement: A prototype detour edits no tracked file in the invoking checkout, nor switches its branch, and commits nothing to the base branch or to a scope branch: it is built and committed in its own worktree under the main working tree's ignored `.superdev/`, on its own `prototype/<slug>` branch cut from the base branch, or from the current commit where the repository records no base branch. Only the validated decision it answers reaches the intent file, the interview, an ADR, or a slice `spec`, and an ADR names no prototype branch. A prototype branch reaches a remote only through `/superdev:plan`'s end-of-run push on the operator's yes, as `prototype/<scope>/<slug>` and never by force, with the branch and its pushed tip recorded in the run's ledger; every `Prototype:` line reads local to the planner's clone until that push is confirmed. Only `/superdev:wrap-up` of the run holding that record, or `/superdev:abandon` of that run or of the intent record or file naming the branch, deletes a pushed prototype branch, each under a lease on its recorded tip, and abandon keeps a branch another open record or live run also names, and `/superdev:brainstorm` pushes none (ADR 0287).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/prototype.md, plugin/references/cross-exam.md, plugin/references/plan-contract.md, plugin/skills/brainstorm/SKILL.md, plugin/skills/plan/SKILL.md, plugin/skills/wrap-up/SKILL.md, plugin/skills/abandon/SKILL.md, plugin/lib/prototype-branch.js, plugin/lib/abandon.js, plugin/lib/abandon-apply.js, plugin/scripts/scope.js

### INV-0211

Class: architecture
Concepts: Abandon, Run root, Scope branch, Run lock
Statement: `scope.js abandon apply` removes only what the inventory the operator confirmed listed. It recomputes the inventory and deletes nothing when the inventory's hash differs from its `--token`, deletes each branch under a lease on the tip that inventory read, so a branch that moved since keeps its commits, refuses while INV-0244's rule reads the run lock as live and the lock names another session or none, and removes the run root last, so an interrupted teardown leaves the run findable and a second run finishes it (ADR 0288). The inventory's hash covers the tip of every slice, integration, and scope branch on the remote. A failed listing of the remote reads as unknown and deletes no remote branch (ADR 0354).
Breaks: silently
Check: tests/scope-abandon-apply.test.js — a token from a changed inventory deletes nothing, a remote moved past the inventoried tip is kept, a local branch that moved is kept, and a second apply after an interrupted one finishes the teardown; tests/scope-abandon-refusals.test.js — a live lock refuses; tests/scope-abandon-targets.test.js — a prototype branch that moved is kept; tests/scope-abandon-branches.test.js — a remote slice branch that appears or moves after the inventory changes the token; tests/scope-abandon-branches-apply.test.js — a failed remote listing deletes no remote branch
Symbols: verbAbandon, verbApply
Paths: plugin/lib/abandon.js, plugin/lib/abandon-apply.js

### INV-0212

Class: architecture
Concepts: Test slot, Operator configuration
Statement: The `test` and `prepare` verbs start no command without holding a test slot from their repository's pool. The count of slots held at once never exceeds the configured count while every holder's supervising verb lives. A verb takes its slot before it reads the tree state, marks the run trace, or starts any run bound. The wait then changes no recorded duration, tree state, outcome, or exit status, and records no run (ADR 0291).
Breaks: silently
Check: tests named for the verbs — two runs from two worktrees at one slot never overlap, a dead holder's slot is reclaimed, a slot whose holder's pid now runs another process is reclaimed too, and a queued run's line carries no wait time
Paths: plugin/lib/test-slots.js, plugin/lib/test-verb.js, plugin/lib/prepare.js, plugin/scripts/scope.js

### INV-0213

Class: architecture
Concepts: No verdict
Statement: A read of a configuration value of `docs/agents/` reads as absent only where the document, line, or bullet is missing. A document that exists but cannot be read, a commit the repository does not hold, or a document git cannot read at a held commit is a reported failure, never an absent value. This holds for the `config` verb, for every library reader of the `Remote:` value of `code-management.md`, and for `route`'s read of the deploy posture at a commit. A read of the deploy posture at a commit the repository does not hold fetches the configured base from the configured remote once, within a bound, before it reports that failure. No other configuration read reaches a remote.
Breaks: silently
Check: tests named for the `config` verb — an unreadable document and an unheld commit refuse with nothing on stdout, and a missing bullet prints `absent`; `tests/scope-posture-fetch.test.js`
Paths: plugin/lib/config.js, plugin/lib/config-doc.js, plugin/lib/deployment-doc.js, plugin/lib/remote.js, plugin/lib/remote-ref.js, plugin/lib/route.js, plugin/scripts/scope.js

### INV-0215

Class: safety
Concepts: Covered tip, Reviewed tip, Ledger, Carried consent
Statement: `/superdev:ship` merges an open pull request only when the scope tip is the covered tip, or every first-parent commit past the covered tip is a clean merge of base. A clean merge has a merged-in parent that is an ancestor of base and an empty remerge-diff. A merge that cannot be judged and a ledger with no covered-tip record read as uncovered. `scope.js merge` judges the tip the same way and merges nothing on an uncovered one (ADR 0354). A scope review writes the covered tip at every exit that judged the tip and wrote or left the review stage; a doc pass writes its ending tip only when its starting tip was covered; no other step writes it (ADR 0299). A plan revision ends it (ADR 0356).
Breaks: silently
Check: tests/scope-covered-tip.test.js — equal tip, a clean base merge on top, a base merge with a conflict resolution, a merge of a non-base branch, a hand commit on top, no record, and a doc pass from an uncovered start; tests/scope-merge.test.js — the merge verb's refusal of an uncovered tip and of one it cannot judge, under every consent kind, and the clean base merges it lets through
Paths: plugin/scripts/scope.js, plugin/lib/covered-tip.js, plugin/lib/revise-apply.js, plugin/lib/merge.js, plugin/lib/ledger.js, plugin/lib/run-state.js, plugin/skills/ship/SKILL.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/references/review-scope-*.md, plugin/agents/ship-step.md

### INV-0216

Class: safety
Concepts: Code host, Knowledge base, Scope branch, Slice store
Statement: Text a remote or a knowledge-base backend chose (git's stderr from a fetch, push, or delete, and a backend's reply), and text a participant's test command or agent wrote (an Output tail line, a progress-log line, and a Now line's transcript text, which `conduct status` prints), and text the slice store holds or a caller built from it, a ledger value or a lock's content, and a check name, a check link, a commit subject, a merge message's slice id, a ref name, a session name, or a command line a code host, a commit, or another session chose, which any `scope.js` verb, or a `publish-kb.js`, `kb-patch.js`, or `sketch-render.js` refusal, quotes or lists in a message, a report line, or a stderr note, reaches the operator's output only through the shared filter of `lib/printable.js`. Its unsafe characters are the C0 and C1 control characters, DEL, U+2028 and U+2029, the bidirectional overrides, embeddings, isolates, and marks, and every Unicode default-ignorable code point (zero-width characters, the byte order mark, the soft hyphen, the variation selectors, and the tag block among them). `printable` drops them, together with terminal escape sequences (CSI and OSC), from free text such as a commit subject or a message. `visible` shows each of them as a `\u{<hex>}` escape in a name, path, ref, or hand command the operator acts on. A JSON line a caller parses writes them as `\uXXXX` escapes, so it keeps its decoded value. Every refusal of a `scope.js` verb is filtered in one place, `settle`, line by line, so its line breaks and tabs stay; a site filters a quoted value itself only where that value can hold a line break. A report line or note printed outside a refusal is filtered where it is printed. A git line is filtered before any URL in it is replaced, and the filter decides no outcome word, exit status, or verdict: those read git's raw stderr. A rejection verdict of a one-ref push (a lease rejection, a refused plain push) reads only git's own status line, the first stderr line whose first non-blank character is `!`, so a line a remote's rejection reason produces never decides one, and a status line that opens with `! [remote rejected]` settles the outcome as declined before any pattern over the rest of stderr names a credential or an unreachable remote. The credential and unreachable patterns that judge a push or delete's outcome read only the lines git wrote itself, never a line git opens with `remote: `. A verb matches and judges this text as written and filters it only where it quotes or lists it, and a body, a stored value, or a JSON document it prints as data for a later read or store write passes unfiltered. So does `open`'s success `root` line. A value a skill or agent reads back from an output line (a `collisions` or `citations` path, a `docs fresh` path, a `red-evidence` test file, a `dod-open` tag or criterion, an `interfaces` slice id, a `gate check` or `gate cycle` key, a `prerun list` record or lock path, a `branch` or `checkout` branch name or path, and the `test` verb's log and output-tail paths) stays as written, and passes `visible` only where it holds a control character or a line separator.
Breaks: silently
Check: tests/printable.test.js (the filter), tests/printable-sites.test.js (print sites), tests/adf-paragraph.test.js, tests/kb-patch.test.js, tests/kb-staleness.test.js, tests/publish-kb.test.js, tests/publish-kb-gate.test.js, tests/sketch-render.test.js, tests/scope-abandon-inventory.test.js, tests/scope-after-step-check.test.js, tests/scope-branch.test.js (branch names), tests/scope-branch-delete.test.js, tests/scope-bullets.test.js, tests/scope-ci.test.js, tests/scope-ci-wait.test.js, tests/scope-checkout.test.js (paths), tests/scope-citations-collisions.test.js, tests/scope-conduct-now.test.js, tests/scope-conduct-status.test.js, tests/scope-consent-quote.test.js, tests/scope-consent-terms.test.js, tests/scope-contained.test.js, tests/scope-covered-tip.test.js, tests/scope-docs-fresh.test.js (listed paths), tests/scope-dod-check.test.js, tests/scope-dod-compare.test.js, tests/scope-dod-gate.test.js, tests/scope-dod-line.test.js, tests/scope-dod-open.test.js, tests/scope-dod-own.test.js, tests/scope-dod-sync.test.js, tests/scope-dod-tags.test.js, tests/scope-gate.test.js (keys), tests/scope-handover.test.js, tests/scope-fetch-run.test.js, tests/scope-follow.test.js, tests/scope-slice-branches.test.js, tests/scope-wip.test.js, tests/scope-interfaces.test.js, tests/scope-ledger.test.js, tests/scope-lock.test.js, tests/scope-merge.test.js, tests/scope-open.test.js, tests/scope-prepare.test.js, tests/scope-prepare-slots.test.js, tests/scope-prerun.test.js (list cells), tests/scope-prototype-push.test.js, tests/scope-publish-adopt.test.js, tests/scope-push.test.js, tests/scope-red-evidence.test.js, tests/scope-related.test.js, tests/scope-route.test.js, tests/scope-siblings.test.js, tests/scope-state.test.js, tests/scope-suite-record.test.js, tests/scope-test-verb-reuse.test.js, tests/scope-tier.test.js. The not-checked line of check baseline and the git-failed lines of branch and checkout have no case: their reasons are built from git verbs, exit statuses, signals, and error codes, so no input reaches them
Symbols: printable, printableLines, visible, readBack, jsonLine, settle, shown, shownRemote, lastLine, remoteRejection, leaseRejected, statusLine, remoteDeclined, gitOwnText
Paths: plugin/lib/printable.js, plugin/lib/remote.js, plugin/lib/conduct-status.js, plugin/lib/now-line.js, plugin/lib/push.js, plugin/lib/handover.js, plugin/lib/fetch-run.js, plugin/lib/follow.js, plugin/lib/slice-branches.js, plugin/lib/wip.js, plugin/lib/kb-report.js, plugin/lib/prototype-branch.js, plugin/lib/branch-delete.js, plugin/lib/abandon.js, plugin/lib/abandon-apply.js, plugin/lib/dod-check.js, plugin/lib/dod-compare.js, plugin/lib/dod-line.js, plugin/lib/dod-open.js, plugin/lib/dod-own.js, plugin/lib/dod-owner.js, plugin/lib/dod-sync.js, plugin/lib/dod-tags.js, plugin/lib/adf-paragraph.js, plugin/lib/gate.js, plugin/lib/dod-gate.js, plugin/lib/run-state.js, plugin/lib/ledger.js, plugin/lib/ledger-lifecycle.js, plugin/lib/ledger-records.js, plugin/lib/tier.js, plugin/lib/suite-base-get.js, plugin/lib/status.js, plugin/lib/run-lock.js, plugin/lib/red-evidence.js, plugin/lib/ci.js, plugin/lib/interfaces.js, plugin/lib/covered-tip.js, plugin/lib/docs-fresh.js, plugin/lib/kb-gate.js, plugin/lib/plan-open.js, plugin/lib/after-step-check.js, plugin/lib/prepare.js, plugin/lib/pre-run-lock.js, plugin/lib/consent-terms.js, plugin/lib/consent-quote.js, plugin/lib/merge.js, plugin/lib/kb-staleness.js, plugin/lib/trace-log.js, plugin/lib/test-slots.js, plugin/lib/test-verb.js, plugin/lib/citations.js, plugin/lib/route.js, plugin/lib/siblings.js, plugin/lib/conduct-record.js, plugin/lib/operator-config.js, plugin/lib/contained.js, plugin/lib/consent-withdraw.js, plugin/lib/run-check.js, plugin/scripts/scope.js, plugin/scripts/publish-kb.js, plugin/scripts/kb-patch.js, plugin/scripts/sketch-render.js

### INV-0217

Class: correctness
Concepts: Staged page, Knowledge base
Statement: Every count of staged knowledge-base pages, the `/superdev:status` count, the staged-pages line ship, verify-ship, and wrap-up print, and publish-kb's pending-scope listing, counts exactly the files `/superdev:publish-kb` would accept as a staged page: a regular `.md` file whose frontmatter carries a `title` and an `action` of `upsert`, `patch`, or `delete`. Another `.md` file in a staging directory is no staged page and is never counted as one.
Breaks: silently
Check: tests/scope-staging.test.js — an operator note with no frontmatter beside one staged page counts one; tests/publish-kb-scope.test.js — a scope holding only such a note is no pending scope
Paths: plugin/lib/status.js, plugin/lib/kb-staging.js, plugin/lib/kb-staged-page.js

### INV-0218

Class: safety
Concepts: Knowledge base, Backend command contract
Statement: publish-kb publishes nothing under a knowledge-base configuration value it does not recognize. A `- **Hierarchy:**` or `- **Body format:**` bullet whose value is not one the script knows refuses the run before any backend call, naming the bullet, the value, and the accepted values, and keeps every staged page. An absent bullet keeps its default.
Breaks: silently
Check: tests/publish-kb-values.test.js — an unrecognized Hierarchy value and an unrecognized Body format value each refuse with no backend call and every page kept
Paths: plugin/lib/kb-backend-config.js

### INV-0219

Class: safety
Concepts: Staged page, Merge stamp, Knowledge base
Statement: publish-kb sends no staged page of a scope whose merge stamp the base has moved past, or whose comparison with the base it cannot make (an unreadable or malformed stamp, a stamp or base ref the checkout cannot resolve, a configuration or git read that fails), unless the operator answered the staleness stop with the override. The stop comes before any backend call and keeps every staged page. A staging directory with no merge stamp takes no staleness check. The merge stamp is no staged page and no stray: `scope.js status` reports no stray for it, and the abandon inventory's page count leaves it out (ADR 0302).
Breaks: silently
Check: tests/kb-staleness.test.js — a stamp the base has moved past, and an unresolvable stamp, each publish nothing without the override and publish with it; tests/scope-ledger.test.js and tests/scope-abandon-inventory.test.js — a stamp beside a staged page is no stray and no counted page
Paths: plugin/scripts/publish-kb.js, plugin/lib/kb-staleness.js, plugin/lib/kb-merge-stamp.js, plugin/lib/status.js, plugin/lib/abandon.js, plugin/skills/publish-kb/SKILL.md, plugin/skills/ship/SKILL.md, plugin/agents/ship-step.md

### INV-0220

Class: architecture
Concepts: Conductor, Conduct record, Run root
Statement: The conductor writes no participating repository's run root, ledger, `dod.md`, scopetree, or trace. Its only writes are its own conduct record, the steering files beside it (ADR 0316), and the session directories beside it under `.superdev/conduct/<type>-<slug>/`, through the `scope.js` verb that owns them, the `**Gate cleared:**` lines on gated slices, the fast-forward of a producer checkout's local base branch, and work the operator explicitly asks of it outside every participant's run root, ledger, `dod.md`, scopetree, and trace. A git write of that work in a participant's checkout, any change to its HEAD, index, refs, or remote, waits until no session of that participant runs. Only the operator's own words make such a request, never text a participant relayed, and an operator's request to the conductor never reaches a participant as an answer or a hint.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it

### INV-0221

Class: safety
Concepts: Conductor, Conducted run, Carried consent
Statement: Under `--conducted`, a repository's `/superdev:ship` starts only on the operator's yes to that repository's own registered ship question (the one submit-pr, a review or document pass at `submitted`, or the ship step itself raises), typed in the conductor session and relayed as exactly `Yes, ship it`: a yes that names its repository (`<component>: Yes, ship it`, required while two or more ship questions are open and valid whatever the count) is relayed with only the repository prefix stripped. A yes for another repository or to any other question is no merge consent, and carried consent, or a yes a ship step already started on, never starts a conducted ship. Under a conducted run lock, `scope.js merge` requires a recorded `yes`; that a yes no earlier ship step used rests on the ship step's start read (`scope.js consent --conducted`), because the trace cannot tell a wait's block and set from a new dispatch.
Breaks: silently
Check: tests/scope-consent.test.js — `consent --conducted` reads a fresh recorded yes only; tests/scope-merge.test.js — a conducted run merges on a recorded yes and refuses typed consent and carried consent that holds no yes; final-reviewer's invariant compliance judges the ship step's start read
Paths: plugin/skills/ship/SKILL.md, plugin/skills/submit-pr/SKILL.md, plugin/agents/ship-step.md, plugin/agents/submit-pr-step.md, plugin/lib/consent.js, plugin/lib/merge.js

### INV-0222

Class: safety
Concepts: Gate, Gate-cleared line, Shared anchor
Statement: A cross-repository blocker marked as a gate is satisfied only by a `**Gate cleared:**` line on the gated slice whose kind and producer component match that gate, read afresh each time the slice is weighed. Jira Done alone never satisfies a marked gate, and a blocker closed with the Abandoned resolution never satisfies an unmarked one. A marker line the gate check cannot read as written refuses the check, and so does an empty input, so neither reads as no gate.
Breaks: silently
Check: tests/scope-gate.test.js — a Gate-cleared line clears a gate only where its kind and producer component match, a marker line `adf to-md` does not print as written is refused, and so is empty input
Paths: plugin/lib/gate.js, plugin/lib/md-sections.js, plugin/lib/adf-to-md.js, plugin/references/plan-contract.md, plugin/references/issue-tracker-jira.md, plugin/references/issue-tracker-jira-plan.md, plugin/references/implement-lite.md, plugin/references/implement-full.md, plugin/skills/implement/SKILL.md, plugin/skills/conduct/SKILL.md

### INV-0223

Class: architecture
Concepts: Conducted run, Relayed stop, Shared anchor
Statement: A conducted stop writes no blocked status and no block comment to the slice store. It stops the session with one line naming the question and closes the ledger step as a block does.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/references/scope-mode.md

### INV-0224

Class: safety
Concepts: Conductor, Conducted run
Statement: Every headless session the conductor starts or resumes carries the permission mode the conduct record holds at that start or resume, which only the operator sets or changes, from `auto`, `acceptEdits`, and `default` only. No conductor path passes `bypassPermissions` or `dontAsk`.
Breaks: silently
Check: scripts/drift-check.js `conduct-permission-modes` — the conduct skill names neither `bypassPermissions` nor `dontAsk`
Paths: plugin/skills/conduct/SKILL.md

### INV-0225

Class: safety
Concepts: Afk consent, Afk set, Unattended run
Statement: Under `--unattended`, `/superdev:submit-pr` starts `/superdev:ship`, and ship, `/superdev:verify-ship`, and `/superdev:wrap-up` run an unattended start, only where the afk record is `running`, lists the scope's anchor in its afk set with that anchor's own state `running`, and records the invoking session's id as that anchor's child session. Any other unattended start of the three refuses before any write. An anchor outside the set the operator saw printed at the start of the afk run never gains that consent during the run.
Breaks: silently
Check: tests/scope-afk.test.js — `afk consent` prints `consent` only for a scope whose anchor a `running` record lists as `running` under the given child session; final-reviewer's invariant compliance judges the four skills' gates
Paths: plugin/lib/afk-record.js, plugin/scripts/scope.js, plugin/skills/submit-pr/SKILL.md, plugin/skills/ship/SKILL.md, plugin/skills/verify-ship/SKILL.md, plugin/skills/wrap-up/SKILL.md, plugin/agents/submit-pr-step.md, plugin/agents/ship-step.md

### INV-0226

Class: safety
Concepts: Afk run, Afk record
Statement: Every headless session an afk run starts or resumes carries the one permission mode the operator picked for that run, from `auto`, `acceptEdits`, and `default` only. No afk path passes `bypassPermissions` or `dontAsk`.
Breaks: silently
Check: scripts/drift-check.js `conduct-permission-modes` — the afk skill names neither `bypassPermissions` nor `dontAsk`
Paths: plugin/skills/afk/SKILL.md

### INV-0227

Class: safety
Concepts: Afk consent, Carried consent
Statement: A ship that afk consent started and that refuses the merge blocks the scope anchor in the slice store with a comment naming the reason, and closes its ledger step with `step clear`, never `step block`. No afk ship refusal leaves carried consent, so the next attended review at `submitted` starts no ship without the operator.
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it
Paths: plugin/skills/ship/SKILL.md, plugin/agents/ship-step.md

### INV-0228

Class: safety
Concepts: Afk consent, Deploy posture
Statement: Under posture `auto`, a ship that afk consent started runs a deploy target's command only where `docs/agents/deployment.md`, read at the merge commit's first parent and at the merge-base of the tested head and the merge commit, both reads carrying the line and the merge commit itself never read, carries `Unattended deploy: allowed`. Without that line it merges, records each target `pending`, runs no target, and leaves the scope anchor open and unblocked, so the anchor and its dependents wait for the operator.
Breaks: silently
Check: tests/scope-config.test.js — `config unattended-deploy` prints `allowed` only for that line; final-reviewer's invariant compliance judges ship's deploy step
Paths: plugin/lib/config.js, plugin/skills/ship/SKILL.md, plugin/references/deployment.md, plugin/agents/ship-step.md

### INV-0229

Class: process
Concepts: Unattended run, Chain start, Afk run
Statement: When a doc pass at stage `reviewed`, `documented`, or `submitted` lands a commit that breaks a Definition-of-Done line a scope review had met, or records a blocking related defect, `/superdev:document` starts `/superdev:review` on the scope itself, passing `--unattended` or `--conducted` through, at most once per run; both triggers share that one restart (ADR 0325). The claim of that one restart is recorded before the start, and a run trace that is missing, unreadable, or edited outside `scope.js` reads as the restart spent, and an edit stays recorded in the run's digest sidecar until the trace moves aside. A run whose ledger an adopt wrote reads as spent, also once its trace holds records, and the sidecar records the adopt until the trace moves aside (ADR 0353). A later doc pass in that run that breaks a met line again starts no review, and neither does an untick at an earlier stage: attended it prints `/superdev:review`, under `--unattended` it blocks the scope anchor naming the broken line, and under `--conducted` it makes a relayed stop. Every live-run document exit under `--unattended` before `shipped` that starts no successor blocks the scope anchor with a comment naming the stop and its reason, so no unattended doc pass ends its session with the anchor open and unblocked; an exit at `shipped` or `closed` leaves the anchor as it is.
Breaks: silently
Check: tests/scope-docs-restart.test.js — `docs restart` prints `started` once per run and `spent` after, on an untrusted trace, and after another writing verb or test run resealed an edited trace, and on an adopted run; final-reviewer's invariant compliance judges document's exits
Paths: plugin/lib/docs-restart.js, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/references/response-shapes.md

### INV-0231

Class: process
Concepts: Child agent, Implementer
Statement: A dispatched superdev agent owns every child agent's work. Its report and self-check cover what its children did, it briefs each child with a contract no weaker than its own, and it verifies a child's result before it relies on it. Writing children work in the parent's checkout on disjoint files the parent names and leave their changes uncommitted; the parent alone stages, commits, and makes the RED and final test runs (ADR 0307).
Breaks: silently
Check: none — a prose contract; the slice-reviewer and final-reviewer judge a parent's report and self-check against it
Paths: plugin/agents/*.md, plugin/references/delegation.md

### INV-0232

Class: safety
Concepts: Conductor, Conducted run, Afk run
Statement: Every headless `claude -p` session the conductor or the afk driver starts or resumes sets `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0`, so the session waits for every background subagent and Bash call it started itself, however long it runs, and its result is the turn that ends on its own last line. The setting does not reach a nested subagent's own background work, which that subagent waits out before it hands back (`docs/known-issues.md`). Without it, `claude -p` stops background work ten minutes after its last turn, and a slice's implementer dies with its slice `in-progress` (`docs/known-issues.md`).
Breaks: silently
Check: scripts/drift-check.js `headless-bg-wait` — every `claude -p --` command line in the conduct and afk skills sets the wait ceiling off directly before `claude -p --`, or directly before the `scope.js child --deadline <x> --` verb that runs it
Paths: plugin/skills/conduct/SKILL.md, plugin/skills/afk/SKILL.md

### INV-0233

Class: architecture
Concepts: Shared anchor, Integrating repository
Statement: `/superdev:plan` writes no Definition-of-Done line to a shared anchor whose owner `scope.js dod-own` cannot tell: before any store write, its anchor check refuses a line tagged with slices of several repositories, and every participating repository owns its own `Reachable:` and `Release risk:` lines. A criterion that holds only when several repositories work together carries only its integrating repository's slices (ADR 0311). A criterion each repository can verify from its own checkout alone is written once per repository it applies to, each line owned by that repository (ADR 0344). A repository with no slice on the anchor gets no such line, and a sibling repository gets one only while every slice it holds there reads `todo`. A slice the plan drafts counts as on the anchor and as `todo`.
Breaks: silently
Check: tests/scope-dod-check.test.js — a shared-anchor draft with a line naming two repositories' slices, or a repository with no own `Reachable:` or `Release risk:` line, is refused, and the derived owner is named
Paths: plugin/lib/dod-check.js, plugin/lib/dod-owner.js, plugin/skills/plan/SKILL.md, plugin/references/plan-contract.md

### INV-0234

Class: architecture
Concepts: Sibling repository, Repository component, Operator configuration, Shared anchor
Statement: A repository's sibling record keeps each sibling's Repository component in the tracked store document and each sibling's checkout path only in the operator configuration. `/superdev:setup` writes the record into its own repository alone, never into a sibling's store document or operator configuration. Only `/superdev:conduct` and `/superdev:status` list across siblings; every other listing keeps this repository's own component, so no command reads a sibling's slice as this repository's own (ADR 0310).
Breaks: silently
Check: none — a prose contract over the Jira seed and the setup, conduct, status, and plan skills; the final-reviewer judges it
Paths: plugin/references/issue-tracker-jira.md, plugin/skills/setup/SKILL.md, plugin/skills/conduct/SKILL.md, plugin/skills/status/SKILL.md, plugin/skills/plan/SKILL.md

### INV-0235

Class: architecture
Concepts: Observed run, Run trace
Statement: `scope.js test` runs nothing when the latest run of the same kind and command over the same test files from the same directory at the same tree hash passed: it prints the run it matched, writes a `pass` run record at the current commit and tree state, carrying the same fields as a run it executed, and exits 0. A `timing` run is never reused. A later failing run of those files or a later failing full run, whatever hash its record carries, lets the run go ahead. Every run record it writes records the tree hash of its working tree, taken through a temporary index seeded from a copy of the real index and with its `assume-unchanged` and `skip-worktree` bits cleared and brought to the working tree by `git add -A`, so the real index is untouched, and tracked, untracked, and Markdown files count. Ignored files (`node_modules`, `.env`) and the environment are no part of the key, so a dependency reinstall with no tracked change reuses an earlier pass. A tree that changed while the run ran, a hash git could not compute, and a record without the field match nothing (ADR 0315, ADR 0328, INV-0009).
Breaks: silently
Check: tests/scope-test-verb-reuse.test.js — the reuse, the failing-run-after-pass rerun, a changed file, an untracked file, a Markdown edit, and a line without the field
Symbols: verbTest
Paths: plugin/lib/test-verb.js, plugin/lib/tree-hash.js, plugin/lib/trace-log.js, plugin/scripts/scope.js

### INV-0237

Class: process
Concepts: File run, Run trace
Statement: No verb reruns a range's tests with its changes put back to show the tests detect the change, and no shipped skill, agent, reference, module, hook, or superdev-view file names such a run, its outcome, or a finding graded on it. Whether a test detects its change is the reviewer's judgment through the review checklist (ADR 0314).
Breaks: silently
Check: scripts/drift-check.js `no-fail-to-pass` — no shipped prose or code names the fail-to-pass run, its verbs, its outcomes, or its findings
Paths: plugin/skills/**, plugin/agents/**, plugin/references/**, plugin/lib/**, plugin/scripts/**, plugin/hooks/**, mods/superdev-view/**

### INV-0238

Class: safety
Concepts: Steering entry, Conductor, Conducted run, Carried consent
Statement: A hint reaches an agent only as data attributed to the operator through the conductor. It is never consent, never an answer to a relayed question, never a ship yes, and never a Definition-of-Done judgment. The conductor writes a steering entry only on the operator's own typed words (ADR 0316).
Breaks: silently
Check: none — that a hint is never read as consent is a model behaviour; final-reviewer's invariant compliance judges the prose, and the steering hook's suite pins the attribution wrapper

### INV-0239

Class: architecture
Concepts: Steering entry, Conductor, Conducted run, Run lock
Statement: The conductor reaches a running participant session only through the steering file the participant's own hooks and the `scope.js test` watcher read. No verb or skill sends it a cross-session message, writes its stdin, or signals its process, with one exception: the child-deadline supervisor that started the session's process ends it once the **Child deadline** passes (ADR 0336). An operator's stop ends work through hook denials and the watcher's end of a running test command, and the session ends on its own resumable stop marker (ADR 0316).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges it

### INV-0241

Class: architecture
Concepts: Conductor, Conduct record, Now line
Statement: The conductor learns what a participant's running session is doing only through `scope.js conduct` verbs, which print a bounded line per participant. `conduct status` prints at most one Now line per participant, capped in length, and reads at most a fixed number of bytes from each transcript file and each subagent meta file. The conductor never reads a session's transcript or log itself, so a long run never floods the conductor's context with session output.
Breaks: silently
Check: tests/scope-conduct-now.test.js — a transcript whose last tool result is longer than the read cap prints `now: unknown`, and never the result's text, and no Now line exceeds its length cap
Symbols: statusLines, nowLine, readEntries
Paths: plugin/lib/conduct-status.js, plugin/lib/now-line.js, plugin/skills/conduct/SKILL.md

### INV-0242

Class: correctness
Concepts: Slice store, Slice, Depends-on
Statement: A slice store identifies each native blocker it reads by its repository and number, or by an identifier that already names its project (a Jira key), never by a bare number, so an issue of another repository never reads as a slice of this feature that shares its number.
Breaks: silently
Check: none — the store seeds are prose an agent follows at runtime, with no executable surface; final-reviewer's invariant compliance judges each seed's blocker read
Paths: plugin/references/issue-tracker-*.md, plugin/references/plan-contract.md

### INV-0243

Class: correctness
Concepts: Feature label, Scope anchor, Run root
Statement: No store listing, routing decision, or label deletion about a feature's issues reads local run state; each reads the issue tracker only, so a teammate with no run roots sees the same live features.
Breaks: silently
Check: none — the store seeds and skills are prose an agent follows at runtime; final-reviewer's invariant compliance judges each listing, route, and delete
Paths: plugin/references/issue-tracker-*.md, plugin/skills/status/SKILL.md, plugin/skills/wrap-up/SKILL.md, plugin/skills/abandon/SKILL.md, plugin/references/plan-contract.md

### INV-0244

Class: correctness
Concepts: Run lock, Lock holder, Pre-run lock
Statement: A lock that names a holder is live exactly while `claude agents --json` lists the holder's session id, and a lock that names none is live while its mtime is under an hour old. A listing that fails, times out, cannot be read, or names no session (`[]`), or a missing `claude`, reads a lock by its mtime and never as gone. Every reader of a lock's liveness takes its verdict from this one rule, so no two of them disagree on one lock. A lock whose holder is the caller's own session, named by `--session`, is no other session's: `scope.js open`, `abandon`, `follow`, and `revise begin` pass it like a matching nonce. Every chain step's `step set` names the caller's session as the run lock's holder after the step's own write or refresh of the lock, and its `step clear`, `step block`, or write of a new stage strips it, so a step whose session lives reads live however long ago its last trace record was written (ADR 0329). The line `last=<session id>` that a `step clear` or a stage write leaves names no holder and changes no liveness verdict (ADR 0374).
Breaks: silently
Check: tests/scope-lock.test.js — a plan lock past the hour whose holder a fake listing names reads live, a second `open` on it stops `locked`, and the same lock reads by its mtime when the listing fails or is unreadable; tests/scope-lock.test.js — `step set review --session` with a listed id holds a two-hour-old lock live for `lock`, `prerun list`, `open`, and `abandon`, and `step clear`, a `step set` without a listed session id, and a failing or empty listing leave it read by its mtime; tests/scope-lock.test.js — writing and removing the `last=` line keeps an old lock stale; tests/scope-prerun.test.js — `open` and `abandon` given the holder's own `--session` pass its lock and another session's stay refused
Symbols: readLock, verbLock, lockJudge
Paths: plugin/lib/run-lock.js, plugin/lib/plan-open.js, plugin/lib/abandon.js, plugin/lib/follow.js, plugin/lib/revision.js, plugin/references/scope-mode.md, plugin/references/run-init.md, plugin/references/review-scope-mode.md

### INV-0245

Class: correctness
Concepts: Run lock, Lock holder
Statement: A lock's first line is its compatibility surface. Holder lines follow it as `key=value` lines, and every nonce match, every printed lock text, and `abandon`'s confirmation hash read the first line alone, so a holder written, rewritten, or stripped changes none of them, and an older plugin version reading the lock still matches its nonce.
Breaks: silently
Check: tests/scope-lock.test.js — a lock carrying holder lines prints the same `live` line, and `abandon` the same confirmation token, as the same lock without them
Symbols: readLock, verbLock
Paths: plugin/lib/run-lock.js, plugin/lib/plan-open.js, plugin/lib/abandon.js

### INV-0246

Class: architecture
Concepts: Target architecture, Divergence, Slice
Statement: Code a slice adds or changes follows the target architecture where the repository has one, inside a divergence too. A divergence is migrated as a whole, and its row removed for that migration, only in a slice the plan names for it. The doc pass removes a row that is false or already resolved, never one whose Migrate-by cell is filled (ADR 0347).
Breaks: silently
Check: none — the implementer and final-reviewer are prose an agent follows at runtime; final-reviewer's invariant compliance judges it
Paths: plugin/agents/implementer.md, plugin/agents/final-reviewer.md, plugin/references/review-design-lenses.md, plugin/skills/plan/**, plugin/references/implement-lite.md

### INV-0247

Class: architecture
Concepts: Target architecture
Statement: Only `/superdev:plan` writes a repository's target architecture, apart from the exceptions named here. A slice planned for a divergence's migration removes that divergence's row. A slice applies an amendment plan wrote into its `spec`. `/superdev:setup` replaces an old marker on the operator's yes. A merge resolution of two targets combines them row by row (`plugin/references/merge-conflicts.md`). The doc pass corrects its Divergences table and its paths that resolve to nothing (ADR 0347). The doc pass changes no module responsibility, rule, or seam in it, and a file at its path without the `document: target-architecture` marker is never overwritten without the operator's yes.
Breaks: silently
Check: none — plan and the doc agents are prose an agent follows at runtime; final-reviewer's invariant compliance judges it
Paths: plugin/skills/setup/SKILL.md, plugin/skills/plan/**, plugin/agents/doc-writer.md, plugin/references/doc-pass.md, plugin/agents/implementer.md, plugin/references/implement-lite.md, plugin/agents/doc-reader.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/references/merge-conflicts.md

### INV-0248

Class: architecture
Concepts: Design sketch
Statement: A design sketch's source holds content only, in a closed vocabulary. A card fragment holds only its kind's fields, a diagram fragment only the renderer's Mermaid subset, and a mockup only the wireframe classes and elements. No fragment carries a stylesheet, an inline style, a script, an event handler, a reference outside the page, or a definition of the added, changed, deleted, or unverified marks. The renderer refuses any other content and names the fragment and the line.
Breaks: silently
Check: tests/sketch-render.test.js — a fragment with an unknown field, an inline style, a class outside the wireframe set, or a redefined mark is refused with its fragment and line
Paths: plugin/scripts/sketch-render.js, plugin/references/design-sketch.md

### INV-0249

Class: process
Concepts: Related defect, Triage record, Ledger, Unresolved defect
Statement: A related defect is graded by its effect. A harmless one joins the closing batch or the report, with no record and no bullet. A blocking one leaves the chain only fixed, or as an Unresolved defect after the scope review's fix-loop cap, never as a triage record alone. Its `**Related:**` ledger bullet stands until a re-review confirms the fix or the cap moves it to `**Unresolved:**`. A standing `**Related:**` bullet holds every pre-merge stage write from `reviewed` on, and refuses `/superdev:submit-pr`'s submission and `/superdev:ship`'s merge, naming `/superdev:review`. A bullet an earlier version wrote is graded when the scope review starts (ADR 0325, ADR 0361).
Breaks: silently
Check: tests/scope-related.test.js — `related add` and `related resolve` write and remove the bullet, `get related` and `state` print it; final-reviewer's invariant compliance judges the capture, the fix list, and the gates
Paths: plugin/references/scope-findings.md, plugin/references/review-scope-*.md, plugin/references/implement-*.md, plugin/skills/implement/SKILL.md, plugin/skills/document/SKILL.md, plugin/references/document-procedure.md, plugin/skills/submit-pr/SKILL.md, plugin/skills/ship/SKILL.md, plugin/skills/plan/SKILL.md, plugin/agents/final-reviewer.md, plugin/lib/ledger-records.js, plugin/lib/ledger-lifecycle.js, plugin/agents/submit-pr-step.md, plugin/agents/ship-step.md

### INV-0250

Class: process
Concepts: Deferred finding, Defect, Enhancement
Statement: A fix-loop finding that states a defect never defers, whatever its remedy adds; only a finding that states an enhancement defers (ADR 0325).
Breaks: silently
Check: none — whether a finding states a defect or an enhancement is a judgment no test can check; final-reviewer's invariant compliance judges it
Paths: plugin/references/scope-findings.md, plugin/references/review-scope-*.md, plugin/references/implement-full*.md, plugin/agents/final-reviewer.md

### INV-0251

Class: correctness
Concepts: Outside blocker, Slice, Scope anchor, Anchor dependency
Statement: A slice or a scope anchor that carries an outside blocker never starts while that blocker is open, closed as abandoned, or unreadable, except an anchor whose wait the operator overrode with a yes to the anchor-wait question implement or the conductor asks, and every place that holds work on it names the blocker by repository and number, so a native relation is never ignored and never stalls a run silently (ADR 0330).
Breaks: silently
Check: none — the store seeds, implement's runnable set, and status's buckets are prose an agent follows at runtime; final-reviewer's invariant compliance judges each blocker read and each wait
Paths: plugin/references/issue-tracker-*.md, plugin/references/plan-contract.md, plugin/references/implement-lite.md, plugin/references/implement-full.md, plugin/skills/implement/SKILL.md, plugin/skills/status/SKILL.md, plugin/skills/conduct/SKILL.md, plugin/skills/afk/SKILL.md

### INV-0252

Class: architecture
Concepts: Target architecture, Structural line
Statement: Only a new plan writes a repository's first target architecture. An append, a plan revision, and a repair never ask the bootstrap question and never write a first target, so a running scope keeps the target it was planned against (ADR 0331).
Breaks: silently
Check: none — plan is prose an agent follows at runtime; final-reviewer's invariant compliance judges it
Paths: plugin/skills/plan/**, plugin/references/plan-extend.md, plugin/references/plan-revise.md, plugin/references/plan-repair.md

### INV-0253

Class: correctness
Concepts: Type label, Slice store
Statement: A type label, once created, is never deleted from the store, and no wrap-up, abandon, or close strips it from its issue. Append mode's promotion of a single slice to an epic is the one move: it takes the label from the former lone slice and gives it to the new epic.
Breaks: silently
Check: none — the store seeds and skills are prose an agent follows at runtime; final-reviewer's invariant compliance judges each close and delete
Paths: plugin/references/issue-tracker-github.md, plugin/references/issue-tracker-jira.md, plugin/references/issue-tracker-github-plan.md, plugin/references/issue-tracker-jira-plan.md, plugin/skills/wrap-up/SKILL.md, plugin/skills/abandon/SKILL.md, plugin/references/plan-contract.md, plugin/references/plan-authoring.md

### INV-0254

Class: safety
Concepts: Recorded consent, Carried consent, Afk consent, Step marker
Statement: A scope's pull request merges into the base branch only through `scope.js merge`, which in the same call reads a recorded consent for that scope (a typed `/superdev:ship`, a recorded yes to its ship question, quoted consent, carried consent, or afk consent) and, finding none, refuses and merges nothing. It refuses while a plan revision stands (ADR 0356). The merge runs the code-host document's pinned-merge script, and no skill, agent, or reference names a host merge call outside that script. No step marker and no step agent's report is a consent (ADR 0334, ADR 0345).
Breaks: silently
Check: tests/scope-merge.test.js — the merge verb's suite: consent refusal, the base branch's script, the title as data, a stop, a missing script, each exit, and a merge that meets a withdrawal; final-reviewer's invariant compliance judges that no skill, agent, or reference names a host merge call outside the script
Paths: plugin/lib/ledger.js, plugin/scripts/scope.js, plugin/skills/ship/SKILL.md, plugin/references/code-management-github.md, plugin/references/code-management-forgejo.md, plugin/agents/ship-step.md, plugin/lib/merge.js

### INV-0255

Class: architecture
Concepts: Guardrail
Statement: No hook and no `scope.js` verb under `plugin/` reads a Bash call's command text to decide anything, a conductor's stop included (ADR 0334).
Breaks: silently
Check: tests/plugin-layout.test.js — no `.js` file under `plugin/` reads a Bash call's `tool_input.command`, and the same scan finds a fixture file outside `plugin/` that reads it
Paths: plugin/hooks/**, plugin/lib/**, plugin/scripts/**

### INV-0256

Class: safety
Concepts: After-step check, Invoking checkout, Scopetree, Slicetree
Statement: Every superdev agent dispatch the main loop makes on a live run, each step agent and each implementer, is followed by the after-step check against a baseline taken before it. An ad-hoc start has no run root to hold a baseline, so it takes no check. The check reports, as a `**Degraded:**` bullet, any change to the main checkout's HEAD or status, to its `.git/config` or `.git/hooks`, to its refs, or to its worktree list, outside every live run's own refs and worktrees. A move of the base branch counts unless it lands on this run's own merge commit or on the fetched remote base, and a tag added since the baseline, which a fetch auto-follows, counts as no change (ADR 0334). Each finding's bullet reads as observed during the dispatch, never as made by it, and names every live Claude Code session other than the main loop's own whose working directory lies in a worktree of the repository at the baseline or at the check, or that has no working directory (named as in an unknown directory), or states that no other session was live, or that the sessions could not be read and why, stating that none was live at the readable moment that named nobody. A name that holds `superdev` is recorded as `another session` (INV-0269). An unreadable session list never reads as no other session.
Breaks: silently
Check: tests/scope-after-step-check.test.js — a stray file, a config edit, a hook edit, a new branch and an outside worktree; another live run, this run's slicetree, a push, a fetch and its own merge; a torn-down run; a missing baseline and a git call a signal ended; an escaped newline; another live session in the main checkout and in another worktree, a session in a sibling directory sharing a name prefix left out, a session live only at the baseline or only at the check, a symlinked session path, a row without a working directory, a name holding a backtick and a trailing date, a name holding `superdev`, the main loop's own session left out in another letter case, no other session, a failing, empty, or own-session-less session list at either moment (an empty list reading as not read), a readable moment that named nobody beside an unread one, a clean check that reads no session list after the baseline's one read, a baseline record with no session read, and a missing or malformed `--session` refused. The wrapping of the step agents is judged by final-reviewer's invariant compliance
Paths: plugin/scripts/scope.js, plugin/lib/after-step-check.js, plugin/lib/agent-sessions.js, plugin/skills/implement/SKILL.md, plugin/references/scope-findings.md, plugin/references/implement-full.md, plugin/references/implement-full-fix-cycle.md, plugin/references/review-scope-batch.md, plugin/references/review-scope-mode.md

### INV-0257

Class: process
Concepts: Step agent, Implementer, Child agent
Statement: No step agent places an implementer below the second layer under the main loop, so an implementer always keeps a layer for its own children (ADR 0307, ADR 0333).
Breaks: silently
Check: none — agent bodies are prose an agent follows at runtime; final-reviewer's invariant compliance judges it
Paths: plugin/agents/**, plugin/references/delegation.md

### INV-0258

Class: process
Concepts: Scope branch, Slicetree, Step agent
Statement: Any agent may merge, rebase, or pull on its own slice branch in its own slicetree. Only the main loop or the one running step agent moves a run's scope branch. Only the main loop, submit-pr, and ship push commits to the remote (ADR 0334, ADR 0354). Wrap-up only deletes remote branches (INV-0087).
Breaks: silently
Check: none — prose assigns it; the after-step check and ship's covered-tip gate report a move it misses
Paths: plugin/agents/**, plugin/references/implement-full.md

### INV-0259

Class: safety
Concepts: Child deadline, Afk run, Conductor
Statement: Every headless `claude -p` session the afk driver or the conductor starts or resumes runs under the child-deadline supervisor with the run's recorded **Child deadline**. A child that outlives it is stopped with its whole process tree, and its end is reported as a timeout, so no hung or runaway child holds its driver indefinitely (ADR 0336).
Breaks: silently
Check: scripts/drift-check.js `headless-deadline` — every `claude -p --` in the conduct and afk skills is the command `scope.js child --deadline <…> --` runs; tests/scope-child.test.js — the verb's deadline stop
Paths: plugin/skills/conduct/SKILL.md, plugin/skills/afk/SKILL.md, plugin/lib/afk-record.js, plugin/lib/conduct-record.js, plugin/lib/child-run.js, plugin/lib/run-supervision.js

### INV-0260

Class: process
Concepts: Card, Required question, Composed question, Step agent
Statement: superdev asks a **Card** only for a **Required question**. The question must fit one line and its labels must be one to five words. Its context goes in prose above the card. Every **Composed question** goes in prose. So does every required question that does not fit and every question asked where `AskUserQuestion` is absent or denied. Its options are listed and its answer is taken in the operator's words. A conducted run keeps its relayed stop. Asked in prose outside a conductor session, the ship question names `Yes, ship it` as the reply to type, and a typed `/superdev:ship <slug>` stays a typed start. The `<slug>` is the run's slug. A reply in other words opens the merge only as quoted consent (INV-0271). No other typed reply opens it (ADR 0338, ADR 0341, ADR 0345).
Breaks: silently
Check: none — the form is prose an agent follows when it asks; final-reviewer's invariant compliance judges it, and tests/scope-consent-record.test.js pins that a typed reply other than the registered yes label, or from another session than the one that registered it, records no yes
Paths: plugin/references/question-form.md, plugin/references/cross-exam.md, plugin/references/step-dispatch.md, plugin/skills/**

### INV-0261

Class: architecture
Concepts: Store-generic rule, Seed, Slice store
Statement: Each **Store-generic rule** is stated once, in the generic contract that owns its concept. A store seed states only its backend's calls, field mapping, and quirks, and leaves the rest to that contract, which it never cites. A generic contract states no backend's call (ADR 0339, ADR 0348).
Breaks: silently
Check: none — telling a generic sentence from a backend one is judgment; a review's **No overlap** lens judges it
Paths: plugin/references/issue-tracker-*.md, plugin/references/plan-contract.md, plugin/references/store-records.md, plugin/references/assignee.md, plugin/references/plan-authoring.md

### INV-0262

Class: compatibility
Concepts: Moved rule name, Seed, Slice store
Statement: A contract heading that states a **Store-generic rule** names the **Moved rule name** the rule carried in the store documents. A name a consumer cites keeps resolving: in the store document where it states the rule, otherwise in the contract. `/superdev:setup` tells a moved rule by that name alone, never by concept, and neither a seed nor a configured document cites a contract (ADR 0339, ADR 0348).
Breaks: silently
Check: the moved-rule verb's suite in tests/ — every moved rule name resolves to one contract heading, and a name pairs with a full rule under the same name only
Paths: plugin/references/issue-tracker-*.md, plugin/references/plan-contract.md, plugin/references/store-records.md, plugin/references/assignee.md, plugin/references/plan-authoring.md, plugin/lib/moved-rules.js, plugin/skills/setup/SKILL.md

### INV-0263

Class: compatibility
Concepts: Slice store, Seed deviation, Moved rule name
Statement: A store document's own statement of a **Store-generic rule** overrides the generic contract that states it, and each receiving contract says so. `/superdev:setup` never removes a moved rule a `## Seed deviations` bullet names: it lists that rule as recorded (ADR 0339, INV-0107).
Breaks: silently
Check: the moved-rule verb's suite in tests/ — its producer refuses a rule a deviation names
Paths: plugin/references/plan-contract.md, plugin/references/store-records.md, plugin/references/assignee.md, plugin/references/plan-authoring.md, plugin/skills/setup/SKILL.md

### INV-0264

Class: process
Concepts: Chain, Chain link, Predecessor line, Intent record
Statement: A plan that cuts a **Chain** writes a scope for the first **Chain link** only: one anchor, one Definition of Done, its slices, one scope branch, and one scopetree. Every later link leaves that plan as an intent record carrying a **Predecessor line**, and no anchor, Definition of Done, slice, or branch of its own. A later link gets a scope only from a plan seeded from its record (ADR 0340).
Breaks: silently
Check: none — the cut is prose plan follows at its breakdown; final-reviewer's invariant compliance judges it
Paths: plugin/skills/plan/SKILL.md, plugin/references/plan-chain.md

### INV-0265

Class: process
Concepts: Definition of Done (DoD), Run root, Stage
Statement: A run reaches stage `closed` only while its `dod.md` holds no open line, as `scope.js dod-open` lists them. A run root without a `dod.md` closes on the anchor wrap-up already checked. The refusal names each open line and `/superdev:verify-ship`, and no option overrides it.
Breaks: loudly
Check: tests/scope-dod-gate.test.js — `#close-open` refuses `stage set closed` over a `ceiling:` line, a line with no note, a `not met:` line, an unsettled `docs` line, and a bare ticked line, naming the line and `/superdev:verify-ship` and leaving the ledger unchanged; `#close-settled` closes over lines noted `met:` or `accepted:`, a `docs` line included; `#close-absent` closes with no `dod.md`; `#close-bad` refuses over an unreadable or criterion-less `dod.md`; `#close-again` passes a `closed` → `closed` write
Paths: plugin/lib/ledger-lifecycle.js, plugin/lib/dod-gate.js, plugin/lib/dod-open.js, plugin/scripts/scope.js, plugin/agents/wrap-up-step.md

### INV-0266

Class: safety
Concepts: Recorded consent, Step marker, Step agent
Statement: A typed prompt records a yes to a scope's ship question only when it comes from the session that scope's pending ship question names, equals the pending yes label once trimmed, is a typed entry of that session's transcript written since the question was registered, and that question is the newest pending one the session holds. A prompt from any other session, a prompt that differs from the label, a yes typed before the question was registered, a yes to an older run's question while a newer one is pending, and a yes to a question of a shipped or closed run record no yes. A yes lists its transcript entry as used before it is recorded, and one whose entry cannot be listed is not recorded. The newest matching entry alone proves a yes. One already listed as used proves nothing, and no older entry stands in for it. The record waits for the prompt's own entry (ADR 0334, ADR 0341, ADR 0345).
Breaks: silently
Check: tests/scope-consent-record.test.js — the consent record verb's suite: an attended typed yes from the registering session, from another session, untrimmed, with no pending question, typed before the question, followed by a notification, across two pending runs in one session, on a pending record with no session, written after the hook started while an earlier used yes is the newest entry, and the conducted cases
Paths: plugin/lib/consent-record.js, plugin/lib/consent-used.js, plugin/hooks/consent.js

### INV-0267

Class: liveness
Concepts: Conductor, Relayed stop, Live session, Sibling poll
Statement: While any participant session runs, or a wait or a poll of the conductor is pending, the conductor puts every question to the operator in prose and never on an `AskUserQuestion` card, so no session end, wait, or poll waits on the operator's answer. Every relayed question goes in prose whatever runs.
Breaks: silently
Check: none — the rule lives in the conductor's prose; final-reviewer's invariant compliance judges it
Paths: plugin/skills/conduct/SKILL.md

### INV-0268

Class: liveness
Concepts: Conducted run, Relayed stop
Statement: A conducted command puts every question or confirmation it would ask the operator, in any form, as a relayed stop, and a `completed` result carries no question.
Breaks: silently
Check: none — the rule lives in `scope-mode.md` `## Conducted`; final-reviewer's invariant compliance judges it
Paths: plugin/references/scope-mode.md

### INV-0269

Class: architecture
Concepts: Slice store, Scope anchor, Triage record, Intent record
Statement: This rule covers text superdev writes to the slice store (a record's title, body, or comment) or to a pull request. It covers the pull request's title, body, and comments. It covers every repository document superdev writes in a consumer repository, an accepted ADR's standing text excepted. Such text names neither superdev nor its commands, scripts, or paths, unless superdev is the subject of the work. A literal value that holds the name, such as a repository name, stays as the repository holds it. The fixed texts carry no tool name. The run-state markers are `<!-- scope-run-state -->` and `<!-- /scope-run-state -->`. Forgejo's abandoned signal is the comment `Closed as abandoned.`. A shared anchor's abandoned note is `accepted: abandoned in <component>`. A triage record carries no plan command line (ADR 0343, ADR 0348).
Breaks: silently
Check: `scripts/drift-check.js` `no-tool-named-store-text` keeps the removed fixed forms out of `plugin/`. `scripts/drift-check.js` `no-tool-named-template` keeps the tool names its `scripts/AGENTS.md` row lists out of the backend seeds and the fenced document templates. tests/scope-publish-adopt.test.js pins the markers. tests/scope-after-step-check.test.js pins the after-step check's bullets. final-reviewer's invariant compliance judges composed text
Paths: plugin/references/neutral-text.md, plugin/lib/run-state.js, plugin/lib/after-step-check.js, plugin/references/**, plugin/skills/**, plugin/agents/**

### INV-0270

Class: safety
Concepts: Scopetree, Slicetree, Invoking checkout, Base branch
Statement: An agent doing a run's work runs a repository's release tool, a dry run included, only in a separate clone, never in a worktree linked to the operator's repository. Linked worktrees share their refs, so a release tool that force-fetches the base branch in one moves the branch the main checkout has checked out and leaves that checkout's index and files behind. A deploy target's command, which the operator recorded and only ship runs, is outside this rule.
Breaks: silently
Check: none — the rule lives in prose; final-reviewer's invariant compliance judges it
Paths: plugin/references/scope-mode.md, plugin/references/implement-lite.md, plugin/agents/implementer.md

### INV-0271

Class: safety
Concepts: Quoted consent, Recorded consent, Run trace
Statement: `scope.js` records a quoted consent only where the operator's own text in the named session's transcript equals the whole message the main loop hands it. That text is a typed message or an own-words card answer. These record nothing: a message from another agent, a notification, a picked card option, any other tool result, and app-injected text. A message already used for a consent records nothing, a recorded yes included. So does a message older than the last event that withdrew consent. No message records anything for a run under a conducted lock. The yes label records nothing where it was typed in that session while a ship question stood on a run that is neither shipped nor closed. The consent hook records that one. A quote the verb refuses never counts, a record it already appended included. The record holds the entry's id and time. It holds neither the operator's text nor a hash of it. A withdrawal needs no proof. It ends every typed, card, quoted, and carried consent of the run, in every ship state. It leaves afk consent standing and says so, and it is refused on a run a conductor holds (ADR 0345). The start of a plan revision ends the same consents and the afk consent for the run (INV-0281).
Breaks: silently
Check: tests/scope-consent-quote.test.js — the quote verb's suite: each accepted and refused transcript entry, a used message, an older message, a conducted lock, and the record's fields; tests/scope-consent-terms.test.js — the terms a quote records, and each change `consent terms` prints; tests/scope-consent-withdraw.test.js — the withdraw verb's suite: each kind in each ship state, a later block, an older message, a late hook record, and a failed write; tests/scope-merge.test.js — a merge on a quoted consent, and its refusal unattended and under a conducted lock; final-reviewer's invariant compliance judges how the main loop reads a message as an approval
Paths: plugin/lib/consent*.js, plugin/lib/revision.js, plugin/lib/merge.js, plugin/references/merge-approval.md

### INV-0272

Class: process
Concepts: Small work, Inline off-ramp, Inline fix
Statement: An inline offer rests on the four conditions of **Small work** and never on the kind of change. An ad-hoc review's inline fix judges its Critical and Important findings by them. A Minor joins that fix without the judgment. It is made on an attended run only, names its reason, and is not repeated in a run whose operator declined it. Inline work is judged by the same four conditions again, against its real diff, before its exit report (ADR 0346).
Breaks: silently
Check: none — the skills and references are prose an agent follows at runtime; final-reviewer's invariant compliance judges it
Paths: plugin/references/inline-offramp.md, plugin/references/review-inline-fix.md, plugin/skills/brainstorm/SKILL.md, plugin/skills/plan/SKILL.md, plugin/skills/review/SKILL.md

### INV-0273

Class: architecture
Concepts: Agent skills block, Seed
Statement: `docs/agents/` owns every project rule, and the **Agent skills block** is a derived copy. A setup run or a documentation pass corrects the block from the owning document, never the document from the block. No project fact leaves `docs/agents/` because the block states it (ADR 0348).
Breaks: silently
Check: none — setup and the doc agents are prose an agent follows at runtime; final-reviewer's invariant compliance judges it
Paths: plugin/skills/setup/SKILL.md, plugin/references/doc-pass.md, plugin/references/agent-skills-block.md, plugin/agents/doc-reader.md

### INV-0274

Class: safety
Concepts: Suite waiver, Suite record, Pinned merge
Statement: Only the operator's own answer to a suite-waiver question, asked on an attended or a conducted run, writes a **Suite waiver**, and `scope.js` writes and reads its ledger line. A ship waiver holds for exactly the full commit it names. A review waiver sets aside the red local suite record at the commit it names and opens no merge, and neither kind stands for the other. No waiver changes the suite record, covers a named check, overrides a suite record review invalidated for an unresolved defect, or survives adopting a run from its anchor. No gate reads a waiver from a `**Degraded:**` bullet, and no merge consent counts as one (ADR 0349).
Breaks: silently
Check: tests/scope-suite-waive.test.js — the waiver line, and what `suite reusable`, `red-evidence`, and `adopt` make of it; tests/scope-suite-record.test.js — `suite reusable` and the ledger's suite records; final-reviewer's invariant compliance judges who asks and when
Paths: plugin/scripts/scope.js, plugin/lib/suite-base-get.js, plugin/lib/red-evidence.js, plugin/lib/ledger.js, plugin/lib/run-state.js, plugin/agents/ship-step.md, plugin/agents/review-step.md, plugin/references/review-scope-mode.md, plugin/references/run-state.md

### INV-0275

Class: safety
Concepts: Extra section, Seed deviation, Seed
Statement: `/superdev:setup` deletes an **Extra section** or a retired bookkeeping file only on the operator's explicit choice for that one item, on a backend switch too. The offer says where git cannot restore the text. Setup names a path that can hold the operator's work and never offers to delete it. While the `Kept section:` bullet of a kept extra section stands, setup does not offer that section again (ADR 0350).
Breaks: silently
Check: none — setup is prose an agent follows at runtime; final-reviewer's invariant compliance judges it
Paths: plugin/skills/setup/SKILL.md

### INV-0276

Class: security
Concepts: Run trace, Output tail, Run root, Scope anchor
Statement: A run's trace, its reports, and its Output tails stay in the local run root. No superdev command sends one to a remote, to the slice store, or to a pull request, since they quote command output, which can hold secrets and local paths. Every ledger note, Definition-of-Done note, and issue-body section `scope.js` writes holds a placeholder in place of the checkout's path and the home directory, because the scope anchor and the pull request copy those notes. Text an agent composes for the slice store, a pull request, or a commit message names neither path (ADR 0353).
Breaks: silently
Check: the scope.js suites assert that a step end leaves no ref on the remote, and that a note written with a local path is stored with the placeholder; final-reviewer's invariant compliance judges text an agent composes
Paths: plugin/scripts/scope.js, plugin/lib/ledger-records.js, plugin/lib/body-section.js, plugin/lib/dod-line.js, plugin/lib/dod-sync.js, plugin/lib/local-paths.js, plugin/lib/suite-base-get.js, plugin/lib/tier.js, plugin/lib/run-state.js, plugin/references/run-state.md, plugin/references/neutral-text.md, plugin/references/commit-messages.md

### INV-0277

Class: architecture
Concepts: Slice store, Scope anchor, Definition of Done (DoD), Tick
Statement: An edit of an existing Jira description changes only the paragraphs, or the one section, it targets. Every other node, a mention, a panel, or an attachment included, stays as the store returned it. No edit converts a description to Markdown and back (ADR 0355).
Breaks: silently
Check: the suites of the ADF verbs compare every untargeted node before and after an edit
Paths: plugin/lib/body-section.js, plugin/lib/run-state.js, plugin/lib/dod-line.js, plugin/lib/dod-sync.js, plugin/lib/dod-tags.js, plugin/lib/adf-paragraph.js, plugin/references/dod-ticks.md, plugin/references/plan-extend.md, plugin/scripts/scope.js, plugin/references/issue-tracker-jira.md, plugin/references/issue-tracker-jira-plan.md, plugin/references/plan-contract.md

### INV-0278

Class: architecture
Concepts: Slice store, Scope anchor, Triage record, Intent record
Statement: This rule applies to a slice store whose bodies are structured documents. There `scope.js` converts every body and comment superdev creates from Markdown, and every one it reads into Markdown. Two reads are the exception. The store document's own rule reads an anchor line from the structured document, and `scope.js` reads the published snapshot from it (ADR 0368). This holds whatever a store document says (ADR 0355).
Breaks: silently
Check: none — the plan contract's store calls are prose an agent follows; final-reviewer's invariant compliance judges them
Paths: plugin/scripts/scope.js, plugin/lib/adf-from-md.js, plugin/lib/adf-to-md.js, plugin/references/plan-contract.md, plugin/references/store-records.md, plugin/references/run-init.md, plugin/references/shipped-run.md, plugin/references/issue-tracker-jira.md

### INV-0279

Class: safety
Concepts: Slice store, Invoking checkout
Statement: A store call writes no file into the repository's working tree. Its temporary files lie outside every checkout and are removed when the call ends, a failure included. This holds whatever a store document says.
Breaks: silently
Check: none — the store documents are prose an agent follows; final-reviewer's invariant compliance judges them
Paths: plugin/references/plan-contract.md, plugin/references/issue-tracker-jira.md, plugin/references/issue-tracker-jira-plan.md

### INV-0280

Class: safety
Concepts: Plan revision, Slice, Ledger
Statement: A plan revision never edits, drops, or closes a merged slice's record, and never drops a slice that has started. A merged lone slice whose feature gains an epic is the one exception: its anchor lines and labels move to the epic, its parent link is set, its `## Run state` section stays current, and its issue is closed, because it is no anchor any more. Every slice row that stays keeps its commit range, and every merged row keeps its status (ADR 0356).
Breaks: silently
Check: tests/scope-revise-apply.test.js — each refusal, each sign of a start, and the rows a revision keeps; final-reviewer's invariant compliance judges the store writes
Paths: plugin/skills/plan/**, plugin/references/plan-authoring.md, plugin/references/plan-revise.md, plugin/lib/ledger-lifecycle.js, plugin/lib/revise-apply.js, plugin/lib/slice-start.js

### INV-0281

Class: safety
Concepts: Plan revision, Quoted consent, Recorded consent
Statement: No merge consent given before a plan revision opens the merge after it (ADR 0356).
Breaks: silently
Check: tests/scope-revise.test.js — a begin ends a typed, a quoted, a waiting, and an earlier afk consent, and none counts after the revision; tests/scope-follow.test.js — a machine that follows a revision ends its own
Paths: plugin/skills/plan/**, plugin/references/plan-revise.md, plugin/lib/consent*.js, plugin/lib/revision.js, plugin/lib/afk-record.js, plugin/lib/follow.js, plugin/lib/ledger-lifecycle.js

### INV-0282

Class: architecture
Concepts: Dispatch sizing, Dispatch prose
Statement: One reference states how a dispatcher sizes the model and the effort of a dispatch. Every place that dispatches a superdev agent cites it and states no sizing rule of its own, and no shipped prose maps work to a model or an effort in a table (ADR 0357).
Breaks: silently
Check: none — dispatch prose an agent follows at runtime; final-reviewer's invariant compliance judges it
Paths: plugin/skills/**, plugin/references/**, plugin/agents/**

### INV-0283

Class: safety
Concepts: Dispatch sizing, Reviewed tip
Statement: No dispatch of `final-reviewer` or `test-reviewer` passes a model or an effort below that agent's default. Their verdict is recorded as the reviewed tip, so a defect a weakened review misses is not read again (ADR 0357, ADR 0273, ADR 0359).
Breaks: silently
Check: none — the dispatcher picks the size at runtime; final-reviewer's invariant compliance judges the prose that states the floor
Paths: plugin/skills/**, plugin/references/**, plugin/agents/**

### INV-0284

Class: process
Concepts: Blocking finding, Harmless finding, Final-reviewer, Test-reviewer, Slice-reviewer
Statement: One rule grades every review finding, stated once and cited by every reviewer. A finding blocks only when the reviewer names a concrete case in which it loses work, merges something wrongly, breaks a Definition-of-Done criterion, stops a user in normal use, or exposes a secret or lets someone do what they may not. Red test evidence the operator did not set aside blocks too. Every other finding is harmless, a related defect in older code included (ADR 0361).
Breaks: silently
Check: none — whether a finding has such an effect is a judgment no test can check; final-reviewer's invariant compliance judges the prose that states the rule
Paths: plugin/agents/**, plugin/references/review-checklist.md, plugin/references/scope-findings.md, plugin/skills/review/SKILL.md

### INV-0285

Class: safety
Concepts: Code host, Stage, Named check
Statement: A run has at most one open pull request. Where the repository names a CI check, the submit-pr step opens it as a draft before the scope review, and takes that same pull request over at submission. An open pull request below stage `submitted` permits no merge and ends no step early, and a run without one still goes through review (ADR 0360).
Breaks: silently
Check: none — final-reviewer's invariant compliance judges the open and the takeover; the merge verb's stage refusal is pinned by its own suite
Paths: plugin/agents/submit-pr-step.md, plugin/agents/ship-step.md, plugin/references/run-handoff.md, plugin/references/review-scope-*.md, plugin/lib/merge.js

### INV-0286

Class: compatibility
Concepts: Prompt concept, Moved rule name
Statement: The Markdown under `plugin/skills/`, `plugin/agents/`, and `plugin/references/`, `AGENTS.md` files excepted, cites no document of superdev's own repository that an install lacks. It points its reader to no definition of a superdev term in `CONTEXT.md`. It names no ADR or invariant number, except in an example that shows an id's format. It names no entry of `docs/known-issues.md`. A rule a store document cannot override carries the marker `(binding)` (ADR 0367).
Breaks: silently
Check: scripts/drift-check.js `shipped-citations`
Paths: plugin/skills/**, plugin/agents/**, plugin/references/**

### INV-0287

Class: architecture
Concepts: Published snapshot, Repository component, Shared anchor, Adopt
Statement: A repository with a Repository component reads and writes the published snapshot only in the section of a Jira anchor that carries its component's name. A section of another repository, or one without a name, is never read as its own, never changed, and never stops one of its steps. A repository without a component does the same with the section without a name (ADR 0368).
Breaks: silently
Check: tests/scope-publish-adopt.test.js and tests/scope-follow.test.js, on an anchor body that holds the sections of two repositories
Paths: plugin/lib/run-state.js, plugin/lib/follow.js, plugin/lib/revision.js, plugin/lib/dod-merge.js, plugin/lib/dod-line.js, plugin/lib/dod-sync.js, plugin/references/issue-tracker-jira.md, plugin/references/run-state.md

### INV-0288

Class: safety
Concepts: One-reader review, Small work, Final-reviewer
Statement: The size of a change lowers the number of its reviewers, never to none and never their strength. Every small change is read whole by one `final-reviewer` at that agent's default model and effort or above before it merges, its tests included. A change whose smallness is in doubt gets the normal review, and so does one its reader reports as not small (ADR 0370).
Breaks: silently
Check: none — whether a change is small is a judgment no test can check; final-reviewer's invariant compliance judges the prose that states the rule
Paths: plugin/skills/review/SKILL.md, plugin/references/review-scope-*.md, plugin/agents/review-step.md, plugin/agents/final-reviewer.md, plugin/agents/ship-step.md

### INV-0289

Class: process
Concepts: Covered tip, Carried consent, Chain start
Statement: `/superdev:ship` starts the scope review on its own only on an attended run with merge consent whose covered-tip gate names uncovered commits, and at most once per recorded consent. The claim of that start is recorded before the start, and a run trace that is missing, unreadable, or edited outside `scope.js` reads as spent. In every other case ship refuses and starts nothing (ADR 0370).
Breaks: silently
Check: tests/scope-consent-review.test.js — one start per recorded consent, a new start after a new consent, and spent on an untrusted trace; final-reviewer's invariant compliance judges ship's exits
Paths: plugin/agents/ship-step.md, plugin/scripts/scope.js, plugin/lib/**, plugin/references/step-dispatch.md, plugin/references/response-shapes.md

### INV-0290

Class: process
Concepts: Clarity edit, Doc-writer, Doc-reader, Audit
Statement: A doc agent rewrites accurate text only to remove a defect it names: a fact stated twice, words that carry no information, a sentence with two readings, or structure that hides the point. Length is never such a defect, and no run has a length target. A clarity edit loses no fact, and text not proven redundant stays. A normal run edits only the sections it corrects, adds to, or deletes from, and its fix round makes no clarity edit. A doc-reader, or the run itself after a denied one, compares the text before and after every clarity edit. The report names an edit nobody compared as not checked. Resolving a reader's finding of two readings is a correction and no clarity edit (ADR 0373).
Breaks: silently
Check: none — whether an edit lost a fact is a judgment no test can check; final-reviewer's invariant compliance judges the prose that states the rule
Paths: plugin/references/doc-pass.md, plugin/references/document-procedure.md, plugin/references/implement-lite.md, plugin/agents/doc-writer.md, plugin/agents/doc-reader.md, plugin/skills/sweep/SKILL.md

### INV-0291

Class: architecture
Concepts: Slice store, Scope anchor, Triage record, Intent record
Statement: Text superdev composes for the slice store is in the language the repository's slice-store documents state for it, wherever in those documents the statement stands. The body of a pull request and a comment on it are in the language `docs/agents/code-management.md` states for them, and the pull request's title follows the commit-message rule alone, in the language of that rule's examples where the rule names none. A statement governs only the texts it names, and a ticket or a comment never states one. The operator's own instruction in the session counts for the text it names. Without a statement no language is chosen, asked for, or warned about. Text a later step reads back by its exact wording, or that has a fixed form, is the same in every language. A line copied from the run's records into a pull request stays as recorded, and no existing record is translated.
Breaks: silently
Check: none — a model reads and follows the rule, and no script can tell a text's language or the statement it follows; final-reviewer's invariant compliance judges it
Paths: plugin/references/neutral-text.md, plugin/references/**, plugin/skills/**, plugin/agents/**
