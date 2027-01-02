# Plan authoring

The rules `/superdev:plan` writes a plan by: how a Definition-of-Done criterion is worded, the `Reachable:` and
`Release risk:` criteria every Definition of Done carries, the epic's advisory sections, how a feature is cut into
vertical slices, where the reproduction of each defect of a `fix` feature lands, and how an append extends a feature that already has
slices, and what a plan revision may change. `/superdev:plan` reads this file. `plan-contract.md` holds the slice schema, the criterion line format, the
lifecycle, and the scope anchor these rules write into.

**A store document's own statement.** Applies to every rule this file states that a store document states too. The
store document's statement overrides this file's for that store, so a document written before this file stated the
rule keeps working unchanged. The override never reaches a rule marked `(binding)`: that rule holds
whatever a store document says. A store seed states its backend's calls, fields, and quirks, and leaves the rest to
this file.

## Writing a criterion

**Behaviour, not a proxy.** Applies to every `acceptance` criterion and every Definition-of-Done criterion. State
**observable, user-facing behaviour**, never a gameable proxy count (coverage %, line count, lint score). A proxy
count may appear as a signal a reviewer reads, never as a gate an agent optimizes toward.

**A requirement, not a procedure.** Applies to every criterion. State a requirement the feature meets. Name no command
superdev runs to check it.

- **`Reachable:`** is the standing exception: it names the entrance a user reaches the feature through, never a
  verification step.

**The reader's vocabulary.** Applies to every Definition-of-Done criterion. Write the behaviour the feature delivers,
never how it is built. A file path, an invariant register id, or a verification procedure belongs to the delivering
slice's `spec` and `acceptance`, never to the epic.

- The epic states what an invariant protects, never the id of the entry that requires it.
- **The exceptions** name more: **A match with a reference artifact** names where the artifact is, and **A criterion
  destructive to observe** names what shows the behaviour.

**A live-system criterion.** Applies to a criterion true only after a deploy, a migration, or another outward-facing
change (`references/scope-mode.md`'s `## Verification ceiling`). It stays in the Definition of Done and names the
deploy it needs. The scope review notes it `ceiling:`, and `/superdev:verify-ship` observes it after the deploy.

- **A post-merge runbook's outcome** is written as a live-system criterion. The runbook's steps go in the delivering
  slice's `spec`, never in the criterion.

**A match with a reference artifact.** Applies to each design, mockup, or specification the operator says the result
must match. Write one criterion that the result matches everything the artifact shows. Name in that criterion the
artifact's path or URL, and each agreed difference as an exception. The scope review is handed the criteria and no slice
`spec`, so it finds the artifact through the criterion alone.

```
- [ ] Every relaunched page matches the relaunch mockup (`design/relaunch.html`), except the footer, which keeps its current links — 02, 03
```

- **Each slice that builds a part of the artifact** → its `spec` names the path or URL too.
- **An artifact the build or the review cannot open**, such as an untracked file → ask the operator for a copy that both
  can open, and name that copy.

**A criterion destructive to observe.** Applies to a criterion whose observation would undo a release, lose data, or
interrupt a running system, such as "a failover works". Word it as what a dry run or a test on the branch shows, and
name that dry run or test in the criterion. Its steps and its command go in the delivering slice's `spec`. A
`Release risk:` rollback line follows **Rollback path** instead.

```
- [ ] A dry run of the failover ends with the standby serving every order the primary held — 03
```

- **No dry run or test shows the behaviour** → word it as the outcome of a rehearsal that a person runs on staging. It
  is then a live-system criterion that names the rehearsal in place of the deploy.
- **No staging either** → ask the operator whether a slice builds a dry run, or the plan names the unproven behaviour as
  a non-goal.

### The reachability criterion

**The `Reachable:` line.** Applies to every feature's Definition of Done, on every change type. It carries at least
one criterion **led by `Reachable:`**, naming the entrance a user reaches the feature through (an endpoint, a
command, a screen) in the interface vocabulary of the `spec` field. It names no file path and no test file: the test
that proves it is the implementer's choice (**Negotiable**).

```
- [ ] Reachable: POST /orders (OrderApi) returns 201 and persists the order
- [ ] Reachable: the checkout page's Place Order button calls POST /orders
- [ ] Reachable: none — published SDK, consumers are external
```

- **A feature no in-repo consumer calls** → `Reachable: none`, with the reason. A bare `none` is no answer.
- **A behaviour-preserving refactor** → `none — entrance unchanged`.
- **A prose feature** → the surface that reaches the running system: a skill step that runs, a reference a surface
  is routed to read, a checklist section a named agent applies. A reference nobody routes to is dead code.

**Feature-level.** Applies to where the line sits. A single-slice feature carries it in the lone slice's
`acceptance`, and no slice gains a `Reachable:` criterion of its own. **Append mode** adds a further `Reachable:`
criterion for the extension and edits no existing one.

**An entrance not reachable yet.** Applies to a feature whose entrance nothing reaches today. Making it reachable is
one of the plan's slices, in the consuming workspace when that is a different one from the feature's own. The
criterion covers an orphan inside one process. An endpoint no client calls across a process boundary needs the
consuming side's own slice.

### The release-risk criterion

**The `Release risk:` lines.** Applies to every plan and every change type: a new feature, an append, a repair `fix`
feature, and a single-slice feature, whose lone slice's `acceptance` carries the lines. The Definition of Done carries
at least one criterion **led by `Release risk:`**. It names each release-risk category in exactly one place: its own
`Release risk:` criterion, or one `Release risk: none — <category>: <reason>; …` line naming every category that does
not apply, each with its reason.

- Categories that share one reason may share it: `<category>, <category>: <reason>`.
- **Append mode** adds its own `Release risk:` lines for the extension and edits no existing one. A repair answers for
  its own change.
- The step runs on every plan, whatever its kind.

**A deploying feature.** Applies to the deploy-dependent categories: rollback, deploy-window data compatibility, and
production visibility. Each applies only to a **deploying feature**. Every other feature answers them `none`, with
that reason.

- **A recorded posture** → a deploying feature's deploy answer lists a recorded deploy target.
- **No recorded posture** (`node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" config posture` prints `absent`) → a deploying feature's
  answer to plan's once-per-plan question is that it reaches a running production system.

**The categories.** Applies to each category's own criterion.

- **Rollback path.** Applies to every deploying feature. The criterion states what undoing the release requires, and
  that the undo restores the previous behaviour.
- **Deploy-window data compatibility.** Applies to a deploying feature that changes persisted data or its schema. The
  criterion states that the previous release keeps working against the changed data while the deploy runs.
- **Consumer compatibility.** Applies to a feature that changes a name, format, or behaviour whose consumer the same
  merge does not update: an external user, another repository, data an older release wrote, a separately installed
  component of the same repository. It applies under any deploy posture. The criterion states that existing consumers
  keep working, or names the break and the migration those consumers need.
- **Production visibility.** Applies to a deploying feature that adds a production path, code a deploy target runs on
  a request, an event, or a schedule. The criterion states that a failure on that path reaches the operator through a
  named signal the repository has, or one the plan's slices add.

```
- [ ] Release risk: rollback — reverting the release restores the previous order flow; the new orders column stays nullable, so no data step is needed
- [ ] Release risk: consumer compatibility — the `v1` export format stays readable; the new field is optional for existing importers
- [ ] Release risk: none — deploy-window data compatibility: no persisted data changes; production visibility: no new production path
```

**A `none` reason's ending.** Applies to every `none` reason. End it with no ` — <tag>`-shaped segment (` — scope`,
` — 02`, ` — #12`). The DoD-line parser takes the rightmost such segment of an unjudged line as its tag
(`plan-contract.md`'s `### Criterion tags`).

**No procedure here either.** Applies to every `Release risk:` criterion. State a requirement the feature meets, and
name no command superdev runs to verify it. A rollback criterion states what an undo requires and never asks
`/superdev:ship` or `/superdev:verify-ship` to run one.

- **A criterion only a deployed system can show** follows **A live-system criterion** (`## Writing a criterion`).

## Parked questions and non-goals

**Parked questions.** Applies to a load-bearing decision a multi-slice plan's interview could not resolve. Write it
to the epic's `## Parked questions` section the moment it is parked (`cross-exam.md`'s termination rule permits ending
an interview this way). It is advisory.

- **Advisory** → `/implement` never reads it, nothing gates on it, and it adds no lifecycle status.
- **A single-slice plan** parks nothing: an unresolved load-bearing decision there means the plan is not
  single-slice yet.

**Non-goals.** Applies to something deliberately not being built, from the interview's own scoping, from a seeded
intent's own non-goals (brainstorm's **Rough scope + non-goals** exclusions, a sweep's or a review-tests' non-goals),
or routed from a seeded intent's dropped direction (`domain-modeling.md`). On a multi-slice plan, write it to the epic's `## Non-goals`
section. It is advisory: `/implement` never reads it.

- **Each line leads with its horizon** → `- **Deferred:** <what> — <why outside this goal>` or `- **Rejected:** <what>
  — <durable reason>`. You propose the horizon, the operator confirms each `Rejected`, and an uncertain or unconfirmed
  one is written `Deferred`.
- **A single-slice plan** writes no epic, so it names the exclusion in the lone slice's `spec`, led the same way.

## Epic visuals (optional, epic-only)

**The two visuals.** Applies to an epic whose plan shape defeats a numbered list. `/plan` may add `## Slice graph`
and `## Touch map`, both for human readers and both **advisory**. They are markdown only, and the epic carries no
HTML.

- **Advisory** → `/implement` never reads them, no review agent gates on them, and neither adds a lifecycle status.
- The design sketch (`design-sketch.md`) is the running page the interview keeps, throwaway and outside the epic.

**`## Slice graph`.** Applies to the graph section. Draw a mermaid `flowchart LR` of the plan's `depends-on` DAG, one
node per slice labelled `<id> · <title>`, one edge per `depends-on` entry:

````markdown
## Slice graph

```mermaid
flowchart LR
  01["01 · user schema"] --> 02["02 · auth endpoint"]
  01 --> 03["03 · session cookie"]
  02 --> 04["04 · logout"]
  03 --> 04
```
````

**`## Touch map`.** Applies to the map section. Write a fenced plain-text tree of the files the plan touches, naming
the slices that touch each one and marking every file that slices **able to run in parallel** both edit. It is
evidence for the dependency order, never an instruction.

````markdown
## Touch map

```
src/
  auth/
    login.ts       ← 02
    session.ts     ← 03
    logout.ts      ← 04
  db/schema.ts     ← 01
  index.ts         ← 02, 03   ⚠ parallel, barrel export, both add a line
```

`02` and `03` are the only pair with no dependency path between them, so `index.ts` is the only
collision — every other file is touched by one slice, or by slices the graph already orders.
````

- **Never an instruction** → no slice `spec` gains a file path from the map, and an implementer that touches a file the
  map did not predict has done nothing wrong.

### When to write them

**The gate.** Applies to every plan with an epic.

- **Floor.** A plan of 3 or fewer slices gets neither section, whatever tier is recommended.
- **`## Slice graph`**, above the floor → write it when the graph is **not a single chain**: some slice has two or
  more dependencies, or two slices have no dependency path between them. A chain of any length stays a numbered list.
- **No `depends-on` anywhere**, above the floor → write the graph: a diagram with no edges shows that everything is
  parallel.
- **`## Touch map`**, above the floor → write it when slices that **can run in parallel** edit a common file, and
  omit it otherwise.
- The two are independent: a plan can warrant one and not the other.

**The verdict line.** Applies to every plan the gate judges. `/plan` **states the verdict** in one line either way,
such as "7 slices, two parallel branches colliding on `src/index.ts` — writing both sections", or "5 slices, straight
chain — numbered list is clearer, skipping both".

- **A single-slice plan** writes no epic and gets neither section.
- **A slice store that renders neither mermaid nor HTML** shows the graph as a fenced code block. The touch map is
  plain text and unaffected.

## Vertical-slice rules (how `/plan` must slice)

**The slice rules.** Applies to every slice `/plan` cuts.

- Each slice is a **tracer bullet**: a narrow but COMPLETE path through every layer (schema → API → UI → tests),
  demoable and verifiable on its own.
- Each slice leaves the suite **green on its own**.
- A slice depends on another **only if it cannot be green without it**.
- **Negotiable** — the `spec` states intent and the end-to-end behaviour and leaves the implementer room on the *how*:
  a contract of outcomes, not a line-by-line script.
- **Estimable** — a slice a fresh reviewer could not size in one pass is too big or too vague: decompose it until each
  slice is a unit you could gate on its own.

### A fix feature's reproduction

**The defects of a slice.** Applies to every slice of a `fix` feature, of every type. Its `spec` names each defect the
slice repairs, or says that the slice repairs none.

**One defect or several.** Applies to two symptoms a `fix` feature repairs. They are one defect only when the `spec` of
the slice that reproduces the defect names the cause they share. Otherwise they are separate defects.

**The reproduction slice.** Applies to each defect a `behavior` slice of a `fix` feature repairs. The defect has its own
**red-capable command**, one invocation that reproduces the defect and has run once (`diagnosis.md`'s `## The red-capable
command (the gate)`). The command is a leading acceptance criterion of exactly one `behavior` slice, the defect's
**reproduction slice**.

- **A slice that reproduces several defects** → it leads with one command for each.
- **A defect nobody can reproduce yet** → building its command is the work of its reproduction slice. The leading
  criterion then states that a command reproduces the defect, and counts as the defect's command.
- **An append** → an existing reproduction counts only for its own defect.

**The reproduction dependency.** Applies to every other `behavior` slice that repairs the same defect. It depends on the
defect's reproduction slice, directly or through other slices. This dependency is the one exception to the slice rules'
`depends-on` rule.

- **Slices of different defects, and a `behavior` slice that repairs no defect** → this rule gives them no dependency.
- **The ordinary reasons for a dependency** → they still hold, a same-file conflict included. A slice that depends on
  the reproduction slice of a defect it does not repair gives that ordinary reason in its `spec`.

**A defect with no command.** Applies to a defect no `behavior` slice repairs. The `spec` of the first slice that repairs
it states why no command reproduces the defect.

**Finished inline work.** Applies to the one-slice ticket `inline-offramp.md`'s **The draft of the ticket** writes. Its
`spec` states why no command reproduces each repaired defect that had no failed command. This holds whatever the slice's
type, in place of **The reproduction slice** and **A defect with no command** for those defects.

### A gated slice's spec

**The gated spec.** Applies to a slice carrying a `**Gate:**` line (`plan-contract.md` → *A shared anchor*). Write its
`spec` against what the gate delivers, never against a version typed in advance.

- **A `release` gate** → the `spec` says to build against the producer version the slice's `**Gate cleared:**` line
  names, and carries no version literal of its own: the conductor learns the version only once the gate clears.
- **A `base` gate** → the `spec` says to build against the producer's base branch as that checkout's local base holds it
  once the gate clears.
- **The line** → the `**Gate:**` line sits in the slice body beside the `spec`, as `plan-contract.md` states, and the
  `spec` neither repeats it nor names a `Gate cleared:` line it does not need.

### Wide refactors (expand–contract)

**Expand–contract.** Applies to a **wide refactor**, one mechanical change whose blast radius fans across the codebase
(rename a column, retype a shared symbol), where no narrow path through every layer exists. Sequence it as
expand–contract in place of tracer-bullet slices:

1. **Expand** — add the new form beside the old, so nothing breaks. One slice, green.
2. **Migrate** — move call sites over in batches sized by blast radius (per package, per directory), each batch its
   own slice with `depends-on` the expand slice. Each batch green.
3. **Contract** — delete the old form once no caller remains, in a slice that `depends-on` every migrate batch.

- Every one of these slices stays independently green, so the ordinary rules and gates hold. The batches are usually
  `mechanical`.

**The integration branch.** Applies to a wide refactor whose batches cannot stay green alone. Green is promised at
one node instead of per slice. The epic carries an `## Integration branch` section naming `integration/<scope>`, and
the full playbook merges every slice into that branch, which keeps the scope branch green between invocations.

- **A final integrate-and-verify slice**, depending on every batch, merges `integration/<scope>` into the scope branch
  with an explicit message file, as `implement-full.md`'s **An epic carrying `## Integration branch`** states.
- The full-suite evidence `/superdev:ship` takes verifies that merge.

## Append mode

**Append mode.** Applies to `/superdev:plan` extending a feature that already has slices. Every backend renders each
invariant of this section, and its plan document's `## Append mode` states the calls.

### Merged slices are immutable

**Moved rule name:** Create only new records; never edit, close, or delete a merged slice

**Merged slices are immutable.** Applies to every merged slice's issue. Append creates records for the new slices
alone. It never edits, renumbers, closes, or deletes a merged slice's issue, and never rewrites its labels, body, or
relations. The anchor lines that migrate when append promotes a single-slice feature, the `repair` label that moves
with a Repairs line, the type label that moves with the Scope line, and the former lone slice's parent link under the
new epic, are the exceptions (**Extending a single-slice feature creates the epic first**).

### Ids are never reused or renumbered

**Ids are never reused or renumbered.** Applies to every new slice. A slice's `id` is the reference the store's server
assigns at creation, unique and stable, so append names no numbering rule of its own. A new slice's `depends-on` may name an already-merged slice's `id` as a satisfied root.

### The global Definition of Done is amended in place

**The global Definition of Done is amended in place, never replaced.** Applies to the epic's checklist. Append new
criteria to it, each tagged with the new slices' ids, which continue the running id sequence, or `scope`
(`plan-contract.md`'s `### Criterion tags`). A criterion merged slices already satisfy is never removed.

### The one sanctioned amend

**Moved rule name:** Amend the epic's own body, the one sanctioned edit
**Moved rule name:** Amend the Epic's own description, the one sanctioned edit

**Amend the epic's own body, the one sanctioned edit.** Applies to the epic of a feature that already has one. One
edit through the store document's **Edit an issue's body** folds the interview's new criteria into the epic's
Definition of Done in place, and deletes a resolved parked question's line from its Parked questions section. Its
read-back looks for each folded criterion and for each deleted question's absence.

### Extending a single-slice feature creates the epic first

**Extending a single-slice feature creates the epic first.** Applies to an append onto a feature with no epic. Create
the epic first, copying the lone slice's `acceptance` into it as the global Definition of Done, amend it with the new
criteria, and leave the lone slice byte-identical. Every new slice goes under the epic. On a store that groups slices by
a parent relation, the former lone slice, open or closed, is linked under the epic too, checked as
`plan-contract.md`'s `### The parent link` checks every link, so the epic stays the feature's one root.

- **The anchor lines** → the exception to byte-identical: each moves to the new epic and leaves the lone slice. The
  epic's read-back looks for each migrated line, and the lone slice's for each line's absence.
- The moving lines are the anchor dependency, the deploy line, the Repairs line, the Absorbs line, the Intent line,
  the Structural line, the recommended tier line, and the Scope line (`plan-contract.md`'s `## Scope anchor`), each one the lone slice carries.
- **The `repair` label** → where a Repairs line moves, the label moves with it. The new epic gains `repair` as the
  store document's **Record the Repairs line** adds it, read back, and the lone slice loses it, read back: a `repair`
  left on the lone slice is reported.
- **The type label** → on a store that carries one (`plan-contract.md`'s `## Scope name`), it moves with the Scope
  line. The new epic carries it from its create, and the lone slice loses it, read back: a type label left on the lone
  slice is a failed write, and ends `/plan` reporting failure.
- **The parent link** → on a store that links one, the lone slice gains the epic as its parent. Nothing else about
  the slice changes.
- **The copied criteria** → every criterion copied from the lone slice's `acceptance` takes the lone slice's store
  reference as its tag, so each unjudged line reaches the store with a tag `dod-line` reads (binding).
- Two open roots whose Scope names share a slug are **Ambiguous** per `plan-contract.md`'s `## Scope anchor`.

### An active run refuses

**An active run refuses.** Applies to an append while a run is active. Append refuses and writes nothing.

### A join edits no sibling's line

**A join edits no sibling's line.** Applies to an append that joins a shared anchor (`plan-contract.md` → *A shared
anchor*). It appends this repository's own slices and lines, plus a sibling's line only where the split test writes
one (`plan-contract.md` → *A shared anchor*, **Ownership by tag**), and leaves every other repository's existing line
and the anchor's release signal as they stand. The one edit to another repository's existing lines happens when the
join makes the anchor shared: the qualify step names the first repository's component in its plain `scope` and `docs` tags, and each
of its untagged lines takes a tag, the lone slice's store reference on a line a single-slice promotion copies and
`scope (<first repository's component>)` on any other. Its plain deploy line and its plain recommended tier line are
qualified with the same component (`plan-extend.md`'s **Joining a shared anchor**). The active-run signal reads this repository's own slices only.

### A shipped or closed feature takes no append

**A shipped or closed feature takes no append.** Applies to every append. `/superdev:plan`'s extend path refuses on
any one shipped signal alone, and names the remedy. A failed read of the anchor body refuses too.

- **The shipped signals** → a run root whose ledger stage reads `shipped` or `closed`; a scope anchor at the store's
  done status; an anchor whose published stage (`run-state.md`'s **The published stage**) reads `shipped` or `closed`, read
  from the anchor body the extend path already loaded.
- **A snapshot-less store, or an anchor that publishes no run state** → the other two signals decide.
- **The remedy** → a new feature carrying the anchor dependency `**Blocked by feature:** #<anchor>`
  (`plan-contract.md`'s `## Scope anchor`), opened now.
- **A shipped feature holding a `not met:` line** → `/superdev:plan`'s repair choice is the remedy instead.
- **Its `not met:` notes all lacking `/superdev:verify-ship`'s repair citation** → name `/superdev:verify-ship
  <scope>` first.

### The run root's stage

**The run root's stage.** Applies to an append onto a feature with a run root. A `planned` run root takes the append,
which adds to the plan before any slice ran. A run root at every stage from `implementing` on refuses, `submitted`,
`shipped`, and `closed` included.

- **`implementing`, `merged`, `reviewed`, `documented-unreviewed`, or `documented`** → name two remedies: a plan
  revision (`## Plan revision`), and a new feature that carries the anchor dependency.
- **From `submitted` on** → the new feature alone.

## Plan revision

**Plan revision.** Applies to `/superdev:plan` changing the plan of a feature that is not submitted, a started run
included. `plan-revise.md` owns the steps, and the plan document's `## Plan revision` states the calls.

### What a revision may change

**What a revision may change.** Applies to every record of the feature.

- **A merged slice** → nothing: its title, body, labels, relations, and status stay as they are (binding). The anchor
  lines and labels a single-slice promotion moves are the exceptions of `### Merged slices are immutable`. So is the
  machine-owned `## Run state` section, which stays on a former lone slice and names the epic once the revision has ended.
  So is the close of a merged lone slice's issue once its feature has an epic (`plan-revise.md`'s **The epic's writes**).
- **A started slice**, one with a branch, a pushed branch tip on record, a slicetree, a progress log, a commit at either tier, a status past `todo`, or a
  place on the ledger's `**Revised:**` line → every field may be edited, but it takes no new dependency on a slice that is
  not merged. It is never dropped (binding).
- **An unstarted slice** → every field may be edited, and it may be dropped as `### A dropped slice` states.
- **A new slice** → added as an append adds one. Ids are never reused (`### Ids are never reused or renumbered`).
- **The anchor** → its Definition of Done, its Non-goals, its Epic visuals, its Structural line, and its recommended tier
  line. The Scope name and every other anchor line stay.

### An edit by section

**An edit by section.** Applies to every existing body a revision changes, the anchor's included. Edit it through the store
document's **Edit an issue's body** with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" body-section` as the producer. It
replaces the named section alone, in Markdown and in a structured document (binding), and keeps the section's anchor,
gate, dependency, and prototype lines.

- **An older slice without the headings** of `plan-contract.md`'s `### The slice body` → the verb refuses. Tell the operator
  to add the lines `## What to build` and `## Acceptance` to that issue in the store, name the issue, and run the edit
  again once they have.

### A dropped slice

**A dropped slice.** Applies to every slice a revision drops. Remove every dependency that names it, on its own side and on
each dependent's, and read each removal back. Then close it through **Close as abandoned**
(`plan-contract.md`'s `### Closing as abandoned`). A closed slice is no slice of the feature
(`plan-contract.md`'s `### An abandoned child`), so an edge left behind would hold its dependent for good.

- **A dependent of another repository** → `### A revision on a shared anchor` comes first: that repository's slice stays as
  it is, so the slice it waits on is not dropped. Refuse the drop at the breakdown, and name each open slice that waits on
  it and its repository. The slice can go once a revision in that repository has removed the dependency.

### A removed criterion

**A removed criterion.** Applies to every Definition-of-Done line a revision takes out. Write it as a non-goal led by its
horizon (**Non-goals** above). A reworded criterion is no removal.

### A revision on a shared anchor

**A revision on a shared anchor.** Applies to an anchor other repositories take part in (`plan-contract.md` → *A shared
anchor*). Change this repository's own slices, the criteria this repository owns, and its own qualified lines alone. Every
other line, the plain Structural line, and the release signal stay as they stand.
