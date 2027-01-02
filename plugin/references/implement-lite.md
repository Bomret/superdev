# Lite execution playbook

**The tier's shape.** Applies once the ledger records the tier `lite` (`skills/implement/SKILL.md`). You implement
every slice yourself, inline and test-first, in one scopetree, with no slicetree and no subagent; this is the one
tier where the controller implements in the scopetree. Honor the controller's **Invariants** throughout. Once every
slice is committed, run the documentation pass (`## Document, before you hand off`), then read
`${CLAUDE_PLUGIN_ROOT}/references/run-handoff.md` as your last step.

## Branch model

**The scope branch.** Applies first, to the run kind run init handed you, `fresh` or `resumed`. Read
`${CLAUDE_PLUGIN_ROOT}/references/scope-branch.md`'s `## Cutting the scope branch` and do what it says for that kind;
never derive the kind yourself. Call the branch it leaves you on `<branch>` for the rest of this file.

- The cut runs from the invoking checkout, which is never switched. Every inline edit, test run, `git` command, and
  commit happens in `<run-root>/scopetree` as the cwd.
- **On `fresh`**, do `run-init.md`'s deferred copy, commit, and revert now (**Move dirty design docs**). On `resumed` it
  already ran.
- Prepare the scopetree, fresh or resumed, per `scope-branch.md`'s `## Preparing a worktree`.
- Move the **scope anchor** → `in-progress` (per `issue-tracker.md`; best-effort).

**A release tool.** Applies before you run a tool that computes or publishes a version and fetches or pushes release
branches or tags, a dry run included, also through a script or task runner. Follow `scope-mode.md`'s `## The scope
checkout` **A release tool**, which names where it runs in place of the scopetree.

## Bring in the base

**The base step.** Applies right after the branch model, before the first slice, on every invocation and at every run
kind. Run `scope-branch.md`'s `## Bringing the scope branch to base`. A stop there builds no slice.

## Implement

**The order.** Applies to every slice. Build the slices in `depends-on` order, inline, skipping every slice the ledger
already marks `merged`. A slice the store already reports as merged seeds `merged` through run init and is never
built.

**A sibling blocker.** Applies to a slice that carries one (`skills/implement/SKILL.md`'s **The slices**). The slice
starts only once its sibling blocker reads closed through the store document's **A sibling blocker** rule, a blocker closed as abandoned staying open, read afresh each time
the loop weighs the slice. A failed read counts as open. The slice also starts only once `plan-contract.md`'s **Read a slice's gates**, over the text the store document's call of that name reads, prints `satisfied` for it, read afresh each time the loop weighs the slice, in a run started by hand as in a conducted one. A failed read, a refusal, or any other output counts as open, and a gate's blocker is satisfied by that read alone, never by Done. When every remaining slice waits, directly or through its `depends-on`, on an open sibling blocker, an open gate, an unsatisfied outside blocker (**An outside blocker** below), or any mix of them, stop: run
`scope.js step block --root <run-root>`, name each open sibling blocker and gate with its repository, and name each unsatisfied outside blocker by its repository and number with why it waits: open, abandoned, or unreadable. For an abandoned one, tell the operator to remove the relation on the host. A later
`/superdev:implement` reads them again. **`--unattended` → block** the same way, per `scope-mode.md`'s
`## Unattended`. **`--conducted`** → the same `step block`, no blocked status and no block comment, and
`conducted: waiting` as the last line, per `scope-mode.md`'s `## Conducted`.

**An outside blocker.** Applies to a slice that carries one (`skills/implement/SKILL.md`'s **The slices**). The slice
starts only once the store document's **Weigh an outside blocker** reads it `satisfied`, read afresh each time the loop
weighs the slice. `open`, `abandoned`, `unreadable`, and a failed read count as unsatisfied. A single-slice feature's lone slice carries none here: it is the anchor, and
`skills/implement/SKILL.md`'s **The anchor waits** weighs its native blockers on every start.

**The change type.** Applies to a feature whose change type is `fix`, the prefix of the ledger's `**Branch:**` line
(`scope.js get branch --root <run-root>`). Start each `behavior` slice at `${CLAUDE_PLUGIN_ROOT}/references/diagnosis.md`:
run its loop (`## The red-capable command (the gate)` to `## Redact`) before the slice's first RED test. A `spec` that
hands a proven cause goes straight to the RED test. These slices skip the loop, as `agents/implementer.md`'s
`### Defect repair` states:

- a `docs` or `mechanical` slice;
- a `behavior` slice whose `spec` says that it repairs no defect, whose tests still come first.

**The build discipline.** Applies to every slice. Read its `spec` and `acceptance`, then carry the disciplines an
implementer subagent carries, because no agent body is loaded on this tier:

- **Tracer bullets.** One RED test, run once, then the minimal code that passes it, and repeat. Never write the tests
  in bulk.
- **Surgical edits.** Every hunk traces to an acceptance criterion or the `spec`. Remove only what your own edit
  orphaned, and name pre-existing dead code instead of deleting it.
- **Grep for a sentence before you replace it.** A clause restated in a sibling document keeps the old contract alive
  while the suite stays green.
- **Edit tools.** Edit files through `Edit` and `Write`, rather than `sed -i`, a script, or a shell redirect. A file a
  git command, a formatter, or a generator wrote is fine.
- **Every acceptance criterion gets at least one increment.** On a `behavior` slice each criterion, its failure and
  boundary cases included, is the RED test of its own increment.
- **The target architecture.** Where `docs/architecture.md` carries the marker
  `${CLAUDE_PLUGIN_ROOT}/references/target-architecture.md`'s **The marker** states, read it, and take the vocabulary
  from that reference. Code the slice adds or changes follows the target, inside a divergence too. Escalate where the
  target would force a contradiction, as for an ADR, per **Escalation** below.
- **A divergence's migration.** Migrate a divergence as a whole, and remove its row from the target, only in a slice
  whose `spec` names that migration. Apply a target amendment the `spec` carries, and write nothing else in the target.
- **A repository document the slice edits.** Word it as `${CLAUDE_PLUGIN_ROOT}/references/neutral-text.md`'s
  `## The rule` states.
- **A `mechanical` or `docs` slice** needs no new test: the existing suite is its net.
- **The verify skill.** On a `behavior` slice, with a skill path the run read (`skills/implement/SKILL.md`'s **The
  config**), follow `verify-skill.md`'s `## Following the skill` before the slice's `merged` write, its **Stop on
  every exit** included. Your report to yourself quotes what you observed per acceptance item, and backs the slice's DoD ticks.
  An observation that contradicts an acceptance item is a RED step. `none`, an absent section, and a `mechanical` or
  `docs` slice change nothing here.

**Domain shapes.** Applies to a slice whose `spec` names domain shapes. Declare them before its first RED test. The
fields are yours, and a shape whose term `CONTEXT.md` lacks is reported rather than invented. A `spec`-named shape is
requested, so the minimalism ladder still forbids every abstraction the `spec` did not name.

**Existing tests.** Applies before a `behavior` slice's first RED test. Grep the test tree once for the interface its
`spec` names, and say what it returned, nothing included. Delete or extend what you find rather than layer a second
test on it, and where two fixtures both prove the behaviour take the cheaper one, unless the integration is itself
the behaviour under test. Your report carries both.

**Test runs.** Applies to every test run of a slice. Every run is a file run through `scope.js test path`, per
`test-selection.md`'s `## The two commands` and `## The build loop`: one run of the new test per increment and one final
run of the affected cases. A slice that affects no case makes no run, and you never run `test focused`, `test full`, or
`test whole`. `<ref>` there is the slice base, the `git rev-parse HEAD` you recorded when the slice started.

**A failing test the slice did not cause is named, never fixed.** Applies to a test that also fails at the slice's
base commit, and to a flaky test the slice did not touch, even when it passes at that base. Name it in your report. Fix none, block on none, and count no strike for it; the scope review's fix loop
repairs it.

**A flaky test.** Applies to a test that both passes and fails at one commit with nothing changed, seen within the slice's own runs. Follow `agents/implementer.md`'s `## A flaky test`, with the slice base as `<range-start>`. Capture a flaky test the slice did not touch yourself (**Defects no slice covers** below).

**Defects no slice covers.** Applies to a defect you meet that no slice of this scope covers. Apply
`scope-findings.md`'s `## Related defects` relation test and act now: a related or unclear one per that
section's **The grade**, an unrelated one per `## Observations`.

**Escalation.** Applies to a slice you cannot get green after reasonable effort, and to a slice the target would force into a contradiction. It is a **wrong cut**: move the slice
→ `blocked` and escalate to a plan revision (`scope-mode.md`'s **A plan that needs a revision**) or the human, per the Invariants' fix-loop cap. **`--unattended` → block**,
per `scope-mode.md`'s `## Unattended`; **`--conducted` → relayed stop**, per its `## Conducted`.

**Commit and record.** Applies to every slice as it goes green. Commit on the scope branch in the scopetree, the
message per `${CLAUDE_PLUGIN_ROOT}/references/commit-messages.md` with the change type and the slice's store reference,
and move the ledger with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" slice <id> <status>
--root <run-root>`: `todo` → `in-progress` → `merged`. `merged` means committed to the scope branch.

- **The store status** → move the slice's issue at the same points, as `skills/implement/SKILL.md`'s **The slice
  status** states, skipping `in-review`. Once the slice is committed, run the store document's **Close an issue** call,
  which removes the status label and closes the issue, and then write `merged` to the ledger. A single-slice feature's
  lone issue follows that skill's **The anchor status** instead.
- **A refused commit** → report git's own output and stop, the slice left `in-progress`, per `commit-messages.md`'s
  `## A refused commit or merge`. **`--unattended` → block**, per `scope-mode.md`'s `## Unattended`; **`--conducted` →
  relayed stop**, per its `## Conducted`.
- **The slice's last commit** carries the line of `commit-messages.md`'s `## A completed slice's line`, `<start commit>`
  the slice base you recorded when the slice started, and the interfaces the slice decided as that section states.
- **Nothing left to commit**, because an earlier commit without that line holds the whole slice, a work-in-progress
  commit included → make the slice's last commit with `--allow-empty`.

**The handover after a slice.** Applies to every slice once its `merged` write is in. Make a plain handover per
`scope-branch.md`'s `## The handover`.

**A slice's range.** Applies to every slice, whatever its type. Its `merged` write carries
`--range <base>..<tip>`, both full commits: `<base>` the scope branch's tip before the slice's first commit, `<tip>`
`git rev-parse HEAD` once the slice's last commit is in. A work-in-progress commit of the slice counts as its commit.

**No per-slice review.** Applies to every slice. Run no per-slice review, no per-slice over-engineering pass, and keep
no per-slice progress log. The ledger is the durable trace.

**Tick from your own report.** Applies as each slice goes green. You dispatch nobody, so write the report to yourself
and tick from it as `dod-ticks.md` states for a controller: judge the lines `## The mapping gate` matches to the slice
met with evidence, not met with a reason, or ceiling with partial evidence. Tick what earns it on `<run-root>/dod.md`
alone, through `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" dod-line --root <run-root>`, once the slice is committed. A line the gate gives no slice is left for run handoff's handoff pass.

**No dispatch degrades here.** Applies to slice execution. A denied dispatch cannot happen, so the `**Degraded:**` line
of `scope-findings.md`'s `## Degraded passes` stays absent through slice execution. The doc step can still write one,
in that section's second shape. Leave alone any entry a later command of the chain wrote.

**The judgment after a slice.** Applies after each finished slice, once its `merged` write, its ticks, and its handover
are in, while an unmerged slice remains. Trouble inside a slice takes **Escalation** instead. Judge from the size and
the risk of the remaining slices, and from what the finished one showed, whether the rest still fits `lite`. Take the
one case that fits:

- **The rest fits** → go on with the next slice.
- **The slices are cut right, and the rest is larger or riskier than judged** → **The move up**.
- **The plan is cut wrongly or is far too small** → **The stop for a new plan**.

**The move up.** Applies to the second case of **The judgment after a slice**. Take these steps in order. The record and
the publish come before the first slicetree:

1. Record `full` and tell the operator, per `skills/implement/SKILL.md`'s **Recording the tier**, with the reason as its
   **The reason** states.
2. Publish once, per `run-state.md`'s `## Publishing run state`. A failed publish is reported as its **Best-effort**
   states, and the run goes on.
3. Read `implement-full.md` and follow it from its start to its end as a `resumed` run, in place of the rest of this file,
   `## Document, before you hand off` included. The finished slices stay as they are: rebuild none, and give none a slice
   review, because the scope review reads the whole range.

**The stop for a new plan.** Applies to the third case of **The judgment after a slice**. Leave the finished slices
`merged` and every other row as it is. Run `scope.js step block --root <run-root>`, name why the plan does not fit, and
name the next step `scope-mode.md`'s **A plan that needs a revision** gives. **`--unattended` → block**, per
`scope-mode.md`'s `## Unattended`; **`--conducted` → relayed stop**, per its `## Conducted`.

## Document, before you hand off

**The inline doc pass.** Applies once every slice is committed. You run the documentation pass yourself, in this
scopetree, while the scope is in your context. The `full` tier runs no inline pass.

- **The pass.** Read `${CLAUDE_PLUGIN_ROOT}/references/doc-pass.md` and perform both passes it states over
  `<range-base>..<branch>`, this scope's own commits, `<range-base>` per `scope-mode.md`'s `## The scope's range base`.
  That file owns the content-type lens, the writing standard, the clarity edits, the in-repo docs pass, and the
  knowledge-base pass.
- **The staging path.** Hand the pass the directory `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" staging <scope>`
  prints, as an absolute path: `.superdev/kb-pending/<scope>/` in the main working tree.
- **The `docs` targets.** Hand the pass every open `docs`-tagged line `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js"
  dod-open --root <run-root> --tag docs` prints, verbatim. `/superdev:review`'s `holds` verdict ticks each one the pass
  made true (`review-scope-mode.md`'s `### 4.5 The Definition-of-Done criteria`).
- **The commits.** Commit the doc changes on the scope branch, in this scopetree, apart from every slice's commit and
  split as `doc-pass.md`'s **The commits** states. Each message follows `commit-messages.md` with the change type and
  the scope anchor's store reference. A refused commit stops as **Commit and record** states.
- **The report.** Name what `doc-pass.md` directs into the report in the run's own report, the list of corrections the
  range did not cause included.

**Write the judged-current list.** Applies once the pass's last commit is in, or once the pass found nothing to commit.
Write `<run-root>/docs-current` with `Write`, overwriting any earlier list, so a list from an earlier or interrupted
pass never vouches for this one. One repository-relative path per line, no blank line, LF line ends:

- every doc the pass changed, every doc the scope's own commits changed, every doc the pass judged current, and every
  non-Markdown file whose comments it rewrote, each judged by `doc-pass.md`'s own lens and named as its **Name every
  doc you judged current** directs, and each one a file the scope tip still holds, so a doc the scope deleted or
  renamed away goes unlisted;
- or exactly one line `none: <reason>`, when the pass judged no doc relevant and the scope's own commits changed no
  doc the scope tip still holds.

**Record the pass.** Applies once the list is written, never before. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js"
docs set inline@<sha> --root <run-root>`, `<sha>` the full commit `git rev-parse <branch>` prints in the scopetree: the
scope branch tip after the last doc commit, or the unchanged tip when the pass committed nothing. A pass that changed
nothing still writes its list and records. `run-state.md`'s **The docs record's writers** states who reads the
record.

- **A knowledge-base pass you cannot stage**, after implement's passed write probe, is a degraded pass, the second shape in `scope-findings.md`'s `##
  Degraded passes`: record it with `scope.js degraded add` and continue, attended, unattended, or conducted alike. Write the list
  and record the doc pass as well.
- Nothing in this step asks a question, so `--unattended` and `--conducted` change nothing here.

## Resume

**Reconcile the ledger.** Applies to a resumed run. Read `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" state --root
<run-root>`, its `slices` and `stage` fields, and cross-check it against `git log <range-base>..<branch>` in the
scopetree (`<range-base>` per `scope-mode.md`'s `## The scope's range base`; `<branch>` from the branch step, never
rebuilt as `<type>/<scope>`). Continue an `in-progress` slice first, then pick up at the next `todo`
slice in `depends-on` order.

- A `blocked` row is open: take it up as an `in-progress` one, once what blocked it is gone.
- A `merged` row, and every unmerged one at `todo` → make **The judgment after a slice** first, because the session can
  have ended before it.
- No open slice left → run the documentation pass and go on to run handoff, which settles the open criteria. A run whose
  revision left every slice `merged` starts there.
- `scope-branch.md`'s `## Merged slices the branch lacks` ran before this step. It brought the row of each landed and
  each started slice up to the branch, and it stopped the run on a `merged` row whose commits the branch lacks.
- A `malformed` entry names a slice row the ledger cannot read: resolve it first.
- Make no lock read of your own: `scope-mode.md`'s `## The run lock` owns that rule.
- An interrupted `in-progress` slice may have left uncommitted changes in the scopetree. Run `git status` and `git
  diff` there, and decide whether to continue that work or discard it, before resuming.
- An `in-progress` slice with a commit in `<range-base>..<branch>`, by `scope-branch.md`'s **A lite slice's commits**, is
  unfinished: continue it on top of its last commit. Its slice base, its range's `<base>`, and its completed line's
  `<start commit>` are the first parent of the slice's oldest commit there, a work-in-progress commit
  (`commit-messages.md`'s `## A work-in-progress commit`) included.

**A revised slice.** Applies to every unmerged slice `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" get revised --root
<run-root>` names, a `todo` row, a row a started-slice move brought to `in-progress`, and a formerly `blocked` one alike. A
plan revision changed its text after its work had started. Read its `spec` and `acceptance` from the store, and compare
every commit of the slice and the uncommitted work with them, criterion by criterion, before any edit.

- **Work the text no longer asks for** → take it out.
- **A criterion the work does not meet** → build it as any increment. An observation the old work backed is made again.
- **Work that already meets every criterion** → close the slice with its last commit, as **Commit and record** states.
- **Its slice base** stays the first parent of its oldest commit, as for any `in-progress` slice.
- **Its review** is the scope review's, which reads the whole range. The `merged` write takes the slice off the list.

**A run that was at the full tier.** Applies to a resumed run with a slicetree under `<run-root>/slicetrees/`, a
`slice/<scope>/<id>` branch of an unmerged slice, or a queued Minor (`get minors`), whose ledger
records this tier. Before the first lite slice, finish each such slice by the full tier's own rules: read
`implement-full.md` and `implement-full-resume.md`, reconcile the slicetree there, review it, and merge it into the scope
branch. A queued Minor stays in the queue for the scope review's closing batch. Then go on here.

## Leave the scopetree standing

**What stays.** Applies once the last slice is committed. Leave the scopetree, the run root, and the lock in place:
`/superdev:review` and `/superdev:document` run in the scopetree, and `/superdev:wrap-up` removes it at the end of the
chain. Read `${CLAUDE_PLUGIN_ROOT}/references/run-handoff.md` next.
