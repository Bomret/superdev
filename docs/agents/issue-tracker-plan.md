# Slice store plan writes: GitHub Issues

The calls `/superdev:plan` makes on `Bomret/superdev` and no other command makes. It uses the calls of
`docs/agents/issue-tracker.md` (**Edit an issue's body**, **Read a slice**, **Create a missing label**,
**Read every label write back**).

## Plan-only fields

- **Parked questions**, **Non-goals**, and **Epic visuals** (all optional) map to `## Parked questions`,
  `## Non-goals`, and `## Slice graph`/`## Touch map` sections in the epic issue body, the same body-text
  pattern as `acceptance`. They are epic-only and advisory: `/implement` never reads them, and a
  single-slice feature's lone issue has no equivalent. GitHub renders mermaid in issue bodies.
  `plan-authoring.md` owns their shape and when each is written.

## Creating issues

- **Check the CLI version first.** Before the first write, run `gh --version`. A version older than
  2.94.0 stops `/plan` before any write, naming 2.94.0 as the minimum (*Tooling* in
  `docs/agents/issue-tracker.md`).
- **The sub-issue cap first.** Before any create, count the slices the anchor would hold: on a new plan the
  plan's slices, on an append the anchor's children (**List feature slices**) plus the new slices, plus the
  former lone slice where append creates the epic. GitHub holds at most 100 sub-issues under one parent, so
  more than 100 is a refusal naming the count, and no issue is created.
- **Labels exist first.** Before the first issue that carries a label, run **Create a missing label** for
  the feature's type label (`type:<type>`, the change type of its Scope name), the release label
  (`released`), the status labels (`ready`, `in-progress`, `in-review`, `blocked`), the
  `behavior`/`mechanical`/`docs` set, `epic`, `triage`, and `intent`. Labels are addressed by name, so
  nothing else catches a missing one. No per-feature label is created.
- **The anchor's identity.** The anchor's create carries the type label among its labels and the
  `**Scope:** <type>/<slug>` line in its body, beside the other anchor lines. A slice's create carries
  neither. Read both back with **Read a slice**: a `labels` list without the type label, or a body without
  the Scope line, is a failed write, named with the exact call that repairs it (`gh issue edit <n> --repo
  Bomret/superdev --add-label "type:<type>"`, or **Edit an issue's body** appending the Scope line), and
  ends `/plan` reporting failure, as a failed sub-issue link does.
- **Create an issue:** `gh issue create --repo Bomret/superdev --title "$title" --body-file - --label
  "<labels>" --assignee <assignee>`, the specification and acceptance checklist on stdin. Set `title`
  first from a quoted heredoc (`title=$(cat <<'SUPERDEV_TEXT_EOF' … SUPERDEV_TEXT_EOF)`), so a backtick or
  `$(` in it stays literal. Omit `--assignee` when the assignee resolves to `none`. Capture the new
  issue's `<n>` from the URL `gh` prints, which ends in `/issues/<n>`, as the slice's `id`. Then read its
  labels back. A create keeps its heredoc stdin, because nothing upstream of it can fail.
- **Link a slice to its epic.** Each slice of a feature with two or more slices is created with
  `--parent <epic>` on **Create an issue**. Then read the parent back with **Read a slice**: a `parent`
  whose `number` is the epic's is a linked slice. A missing or wrong parent is a failed write: name every
  unlinked slice as `#<n>` with `gh issue edit <n> --repo Bomret/superdev --parent <epic>`, and end `/plan`
  reporting failure. A create that exits non-zero after printing an issue URL takes that `<n>` into the
  repair, never a second create. Nothing is deleted or rolled back.
- **Record a dependency (`depends-on`):** `gh issue edit <blocked> --repo Bomret/superdev --add-blocked-by
  <blocker>`, one native `blocked_by` relationship per edge. **Not best-effort:** `/implement` reads
  blockers from this relationship and cannot detect a lost edge. On any failed edit, name every failed
  edge as a slice-id pair and end `/plan` reporting failure. Nothing is deleted or rolled back: the plan is
  repaired by writing the missing edges. A `gh` login lacking Issues write fails every edge at once; report
  that as the single cause.
- **Parallel-safe creation order:** create the epic first (slices reference `#<epic>` and take it as
  `--parent`), then all slice creates in parallel, then the parent read-backs and the `depends-on` edits in
  parallel once every `<n>` is known.

## Anchor lines

Each is a body edit of the **anchor issue's own** body through **Edit an issue's body**, never a native
relation, so the slice-level and feature-level relations never collide on one issue. Each write's read-back
looks for the line it appended or revised.

- **The Scope line** is no edit: the anchor's create body carries it (**The anchor's identity**), and only
  append's single-slice promotion moves it afterwards.
- **Record an anchor dependency:** append `**Blocked by feature:** #<blocker-anchor>`.
- **Record the deploy line:** append `**Deploy:** <target>[, <target>]` (in the operator's answer order)
  or `**Deploy:** none`, revising the line in place on an append that re-answers the deploy question.
- **Record the Repairs line:** append `**Repairs:** #<original-anchor>` when `/superdev:plan` creates a
  repair, and never edit it afterwards. Then run **Create a missing label** for `repair` (color `d93f0b`)
  and add it to the repair's anchor with `gh issue edit <anchor> --repo Bomret/superdev --add-label
  repair`, and read it back (**Read every label write back**): a read-back that lacks `repair` is
  reported, because **List the repair anchors** finds a closed repair by that label alone.
  Nothing is written to the original anchor.
- **Record the Absorbs line:** append `**Absorbs:** #<n>[, #<n>]` (every absorbed record's reference),
  revising the line in place on an append that absorbs more.
- **Record the Intent line:** append `**Intent:** #<n>[, #<n>]` (every seeding intent record's
  reference), revising the line in place on an append seeded from another one.
- **Record the Structural line:** append `**Structural:** yes — <reason>` or `**Structural:** no — <reason>`
  (the plan's structural verdict), revising the line in place on an append, and appending it on an append
  onto an anchor that carries none.

## Absorbed records

**Connect an absorbed record:** post a comment on the record through the store document's triage record
**Comment on it** call, its text from a quoted heredoc (`<<'SUPERDEV_TEXT_EOF'`). The text names the scope
anchor as `#<anchor>` and its Scope name, and names no pull-request URL. No native link is written: the anchor's Absorbs line already
creates a timeline cross-reference on the record.

## Assignee

Operator configuration, not a slice field (`assignee.md` → *Assignee*). The identifier is a GitHub
**login**, read from `.superdev/info.json` under `issue-tracker.assignee`. The create call applies it to
the **epic and every slice**. The claim `/superdev:implement` writes later is the one follow-up write
(`docs/agents/issue-tracker.md` → *Claim*). The file is untracked, so this repository records no
maintainer's account.

```json
{
  "issue-tracker": { "assignee": "<your GitHub login>" }
}
```

- `gh issue create --assignee` takes a comma-separated list, so the single configured login is passed as
  `--assignee <login>`.
- **No file, no `issue-tracker` key, or no `assignee`**: use the login `docs/agents/issue-tracker.md` →
  *Claim* **Resolve the operator** returns.
- **`"assignee": "none"`**: omit `--assignee` entirely. No warning, no error.
- **A login `gh` cannot resolve rejects the whole create** before the issue exists. Retry that one create
  with `--assignee` omitted, and report it once per run.
- **A login without push access is silently dropped**: the create succeeds, but **Read a slice** shows
  `assignees` empty. Read it back after the create; when it is empty while an assignee was configured,
  report it once per run.
- Either way the issue is created, and nothing is retried more than that one time or rolled back.

## Definition of Done tags

`/superdev:plan` §6 writes each criterion's tag in `plan-contract.md`'s own notation (a slice `id`,
`scope`, or `docs`) when it creates the epic. Once every slice issue exists, the controller rewrites each
slice-id tag into `#<n>`, in the same parallel step as **Record a dependency**, each rewrite a
body edit through **Edit an issue's body** whose producer is
`node plugin/scripts/scope.js dod-tags --map-file <path>`, the map file holding one `<id> #<n>` pair per
slice. A tag naming several slices becomes `#<n>, #<m>`, never bracketed. The controller types no store
tag itself. `dod-tags` refuses, printing nothing, on any unjudged line whose tag `dod-line` cannot read or
whose slice id the map lacks, so the gate stops the edit. The edit's read-back looks for every rewritten
tag, and a body still holding a slice-id tag is a failed write.

## Append mode

`/superdev:plan` can extend a feature that already has issues (`plan-authoring.md` → *Append mode*).

- **Create only new records. Never edit, close, or delete a merged slice.** Append creates issues for the
  new slices alone. It never edits or closes an issue a prior run merged, and never rewrites its labels,
  body, parent, or `blocked_by` relationships. The one link it adds is the former lone slice's parent
  under a new epic (next rule). A merged issue's number is a satisfied `depends-on` root for a new one.
- **Create the epic first when none exists.** A feature whose lone issue has no sub-issue parent
  has no epic yet. Append creates the epic issue first, its body holding the lone
  slice's `acceptance` checklist as the global DoD, then creates every new slice issue as its sub-issue
  (**Link a slice to its epic**). It also makes the former lone slice, open or closed, a sub-issue of the
  new epic with `gh issue edit <lone> --repo Bomret/superdev --parent <epic>`, so the epic stays the
  feature's one root, and reads that parent back the same checked way. The lone issue is never edited
  otherwise, with three exceptions: its `**Blocked by feature:**`, `**Deploy:**`, `**Repairs:**`,
  `**Absorbs:**`, `**Intent:**`, `**Structural:**`, and `**Scope:**` lines **migrate to the new epic's own
  body** and are removed from the lone issue, since the epic is the anchor now, its type label moves to the
  epic, and where a Repairs line migrates, its `repair` label moves too. The epic's read-back looks for each
  migrated line, and the lone issue's for each line's absence. The new epic is created carrying the type
  label (**The anchor's identity**), and the lone issue loses it through `gh issue edit <lone> --repo
  Bomret/superdev --remove-label "type:<type>"`, read back (**Read every label write back**): a type label
  left on the lone issue is a failed write, and ends `/plan` reporting failure. The new epic gains `repair` as **Record the Repairs line** adds it, read back, and the lone issue loses it
  through `gh issue edit <lone> --repo Bomret/superdev --remove-label repair`, read back (**Read every label
  write back**): a `repair` left on the lone issue is reported. Every criterion copied from the lone slice's
  `acceptance` takes the lone slice's `#<n>` as its tag (`plan-authoring.md` → *Extending a single-slice
  feature creates the epic first*).
- **Amend the epic's own body, the one sanctioned edit.** One edit through **Edit an issue's body** folds
  the interview's new criteria into the epic's Definition of Done in place, and deletes a resolved parked
  question's line from its `## Parked questions` section. Its read-back looks for each folded criterion and
  for each deleted question's absence.

The issue number is server-assigned, unique, and stable, so append names no continuation rule for `id`.

## When a skill says "write slices to the store"

Check the sub-issue cap first. **≥2 slices**: create the epic first (global DoD, type label, Scope line),
then one issue per slice as its sub-issue, then read each parent back and write each `depends-on` edge as a
native `blocked_by` relationship once every number is known. **Exactly one slice**: skip the epic, create
only the slice issue, its anchor's type label and Scope line included, with the global DoD folded into its
`acceptance` checklist, and skip both relation steps. Either way, when the interview named a prerequisite feature, write the anchor dependency on the
anchor: the epic, or the lone slice issue.

## Seed deviations

- Seed deviation: the REST path and the token env var (*Two identifiers per issue*, *Create an issue*, "Link a slice to its epic", "Record a dependency", the link step of *Append mode*, and *Assignee*, and the label `DELETE` of append's type-label move) — this repository reaches GitHub through the `gh` CLI and its own login only, so an issue's `number` is the one identifier, the link is `--parent`, a dependency is `--add-blocked-by`, and a label moves through `--add-label`/`--remove-label` (2026-12-17)
- Seed deviation: the `scope.js` path in the `dod-tags` producer (`node plugin/scripts/scope.js`, not `node ${CLAUDE_PLUGIN_ROOT}/scripts/scope.js`) — this repository dogfoods its own checkout's `scope.js` (2026-09-30)
