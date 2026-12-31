# Run handoff

Applies to both execution playbooks (`implement-full.md`, `implement-lite.md`), which read this as their last step.

## Run handoff — hand off to `/superdev:review`

Applies once your playbook returns, every slice `merged` or committed on the scope branch, at both tiers. Run the
concepts below in order.

**The full run.** Applies once the last slice has landed, with the scopetree clean at the scope tip. This is the
handoff's one test run, and only a repository that names no check and has a full command makes it, on a tip no
standing evidence covers. Read `docs/agents/verification.md`
at the tip (`git show <tip>:docs/agents/verification.md`) and decide:

- **`## CI` names a check, or `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" config commands --at <tip>` prints `absent` or `none`** → run no test
  here. The named checks verify the pull request, and a repository with no full command has no suite to run. A
  `## CI` section absent, reading `none`, or holding no name counts as naming no check (`test-selection.md`'s `## CI`).
- **Otherwise** → ask `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" suite reusable --branch <branch> --base <base-ref>
  --root <run-root>` first. `<base-ref>` is `refs/remotes/<remote>/<base>`, or the local `refs/heads/<base>` where
  `scope.js config remote` prints `absent`, the ref ship passes. `<base>` is the value `scope.js config base` prints,
  `absent` reading as `main`, and one with a remote's prefix takes `scope-branch.md`'s **A remote's prefix**.
  - **Exit 0 on `no full run needed: only Markdown changed`** → a **Markdown-only scope** (`test-selection.md`'s
    **A Markdown-only scope**): run no test and write no record.
  - **Exit 0 on any other line** → run no test. The report names the evidence the verb accepted.
  - **Exit 1** → take **The one run**.
- **The one run** → run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" test full` once in the scopetree on the tip,
  in the background (`test-selection.md`'s `## The two commands`), and write the result:
  `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" suite set <green|red> <tip> --root <run-root>`. On red, where the run's
  own output ran to its end and names test files and no failure outside them (`test-selection.md`'s `## The recorded
  rerun` step 1), also write `scope.js suite failed <file>... --root <run-root>` from the scopetree.
- **A run a signal ended, or one that never started** → it carries no verdict: write no record and name
  the stop in the report.

A red result never blocks this handoff: the scope review reads it as red evidence, and its fix loop closes it unless
the operator sets it aside there. A failing test a slice did not cause, named in an implementer's report or met in
your own loop, goes to that fix loop too.

**Defects no slice covers.** Applies to a defect an implementer's report surfaces, or one you meet, that no slice of
this scope covers. Apply `scope-findings.md`'s `## Related defects` relation test and act now: a related or
unclear one per that section's **The grade**, an unrelated one per `## Observations`.

**The handoff pass.** Applies to `<run-root>/dod.md`, inline, at both tiers, with no dispatch and no wait on a suite
record. Judge the lines below against the integrated scope branch, one at a time, by `dod-ticks.md`'s note rule and its
controller-only discipline. Write `dod.md` alone, through `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" dod-line --root
<run-root>`. An anchor sync carries each tick to the anchor (`dod-ticks.md`'s `## Pairing dod.md with the anchor`).

- **`docs`-tagged lines** → leave unjudged, with no tick and no note. The doc pass settles them.
- **The lines this pass settles** → every `scope`-tagged line, every line `dod-ticks.md`'s `## The mapping gate`
  settles as if it read `scope` (an untagged line, and every line of a `dod.md` with no tags at all on a multi-slice
  ledger), every joint line an earlier tagged slice's genuine `not met:` or `ceiling:` note left open, and every line
  of a merged slice that carries no verdict: a line whose tagged slices are all `merged`, unticked, with no note but a
  `remaining:` one. Tick it,
  leave it unticked with a `not met:` or `ceiling:` note, or leave it as it stands where you cannot yet judge it.
- **A line noted `accepted:`** → leave it exactly as it stands. Never write `accepted:` yourself.
- **Every earlier tick** → re-check it against the integrated branch. A tick that no longer holds comes back off, with a
  `not met:` note naming what broke. A line noted `met: … (operator, <date>)` holds unless the branch shows the
  criterion failing.
- **An unmet result** → leave the line unticked with its reason. It never blocks this handoff.

**Set the stage to `merged`.** Applies once the handoff pass is done. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js"
stage set merged --root <run-root>`. This stage write is the run's closer. Run these in order after it:

1. `skills/implement/SKILL.md`'s **The tick sync**.
2. The final handover, per `scope-branch.md`'s `## The handover`.
3. The early draft, per `step-dispatch.md`'s **The early draft**. Its outcome holds back nothing below.
4. The run's one publish of the snapshot, per `run-state.md`'s `## Publishing run state`.

**Leave the run standing.** Applies at the end of the run. Keep the scopetree and `<run-root>/run.lock`, and leave the
anchor at `in-progress`. `/superdev:review`, `/superdev:document`, and `/superdev:submit-pr` work in the scope checkout
you leave, and `/superdev:wrap-up` takes the run down.

**Report.** Applies to the run's report. Name the scope branch, the slice count, the commit range, the full run's
result or that none ran and why (for a Markdown-only scope, that no code changed and no full test ran, never that the
suite is green or passed), the draft pull request's URL or the reason the run has none, each failing test a slice named as inherited, each slice whose progress log holds the line
`fix-cycle count lost`, and each branch the final handover did not push (`scope-branch.md`'s **The report of a
handover**).

**Resolve the next command.** Applies to every exit of the handoff. Compute `BASE`, the scope's range base, with
`scope.js base resolve --branch <branch> --base <base> --root <run-root>` (`scope-mode.md`'s `## The scope's range
base`; `<base>` the value `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" config base` prints, `absent` reading as `main`). The next command is `/superdev:review
<BASE-sha>..<branch>` with the real commit substituted, for every scope whatever its slice types.

**Start the review.** Applies once every slice is on the scope branch and this handoff's closer, handover, and publish ran, on a
chain start that `response-shapes.md`'s `## The chain start` allows. Dispatch the `superdev:review-step` agent through
`step-dispatch.md`, with `start:` `chained`, `<scope-slug>`'s run root and scopetree, the resolved range as `arguments:`, and this run's
posture, and call no Skill tool. A dispatched review leaves this command nothing to print, and its marker decides what
follows.

**Print the next command.** Applies to every exit that starts no review, a failed start included. Print the resolved
command, plus one line on what it does: review the integrated scope against the DoD, with `/superdev:ship` merging it. This line fills the Next block that closes the message, so it comes last. The exit stops
there: no review, no doc pass, no submission, and no cleanup.
