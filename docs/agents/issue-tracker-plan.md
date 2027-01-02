# Slice store plan writes: GitHub Issues

The calls that file planned work on `Bomret/superdev`. This document uses the calls of
`docs/agents/issue-tracker.md` (**Edit an issue's body**, **Read a slice**, **Create a missing label**, **Read every label write back**).

Only the automated workflow uses this document, and it gives no permission to create or edit an issue
unasked.

## Plan-only fields

- **Parked questions**, **Non-goals**, and **Epic visuals** (all optional) map to `## Parked questions`,
  `## Non-goals`, and `## Slice graph`/`## Touch map` sections in the epic issue body, the same body-text
  pattern as `acceptance`. GitHub renders mermaid in issue bodies.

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
  first from a quoted heredoc (`title=$(cat <<'TITLE_TEXT_EOF' … TITLE_TEXT_EOF)`), so a backtick or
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
  <blocker>`, one native `blocked_by` relationship per edge, and any non-zero exit is a failed edge. A `gh`
  login lacking Issues write fails every edge at once; report that as the single cause.
- **Parallel-safe creation order:** create the epic first (slices reference `#<epic>` and take it as
  `--parent`), then all slice creates in parallel, then the parent read-backs and the `depends-on` edits in
  parallel once every `<n>` is known.

## Anchor lines

Each is a body edit of the **anchor issue's own** body through **Edit an issue's body**, never a native
relation, so the slice-level and feature-level relations never collide on one issue. Each write's read-back
looks for the line it appended or revised.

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
- **Record the recommended tier:** append `**Recommended tier:** <lite|full> — <reason>` or `**Recommended
  tier:** none — <reason>`, replacing the line in place on an append and on a plan revision, each of which
  appends it to an anchor that carries none.

## Absorbed records

**Connect an absorbed record:** post a comment on the record through the store document's triage record
**Comment on it** call, its text from a quoted heredoc (`<<'BODY_TEXT_EOF'`). The text names the scope
anchor as `#<anchor>` and its Scope name, and names no pull-request URL. No native link is written: the anchor's Absorbs line already
creates a timeline cross-reference on the record.

## Assignee

Operator configuration, not a slice field. The identifier is a GitHub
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
- **`"assignee": "none"`**: omit `--assignee` entirely. No warning, no error.
- **A login `gh` cannot resolve rejects the whole create** before the issue exists. Retry that one create
  with `--assignee` omitted, and report it once per run.
- **A login without push access is silently dropped**: the create succeeds, but **Read a slice** shows
  `assignees` empty. Read it back after the create; when it is empty while an assignee was configured,
  report it once per run.
- Either way the issue is created, and nothing is retried more than that one time or rolled back.

## Definition of Done tags

`/superdev:plan` rewrites each slice-id tag into `#<n>`, in the same parallel step as **Record a dependency**,
through **Edit an issue's body** with the tag rewrite as its producer, fed a map file holding one `<id> #<n>`
pair per slice.

- **This checkout's script.** Ticking a criterion and rewriting tags run this checkout's own
  `node plugin/scripts/scope.js`, in place of the installed plugin's `scripts/scope.js`.

## Append mode

`/superdev:plan` can extend a feature that already has issues.

- **Create the epic first when none exists.** A feature whose lone issue has no sub-issue parent has no epic
  yet. The epic is created carrying the type label (**The anchor's identity**). The former lone slice links
  under it with `gh issue edit <lone> --repo Bomret/superdev --parent <epic>`, read back as **Link a slice to
  its epic** reads a link. The lone issue loses its type label through `gh issue edit <lone> --repo
  Bomret/superdev --remove-label "type:<type>"` and its `repair` label through `gh issue edit <lone> --repo
  Bomret/superdev --remove-label repair`, each read back (**Read every label write back**). Each criterion
  copied from the lone slice's `acceptance` takes its `#<n>` as its tag.

The issue number is server-assigned, unique, and stable, so append names no continuation rule for `id`.

## Plan revision

`/superdev:plan` can change the plan of a feature that is not submitted.

Every body change goes through **Edit an issue's body**. A new slice goes through **Create an issue**, **Link a slice to its
epic**, and **Record a dependency** above. The sub-issue cap counts every child of the anchor: open, closed, abandoned, and new.

- **Remove a dependency:** `gh issue edit <blocked> --repo Bomret/superdev --remove-blocked-by <blocker>` (`gh issue edit
  --help`, 2.108.0, checked 2026-12-30). Read the edge back with **Read a slice**: `blockedBy.nodes` holds no node with the
  blocker's `url`, after the cut-short check. A blocker the read lacked before the call needs no removal.
- **Change a title:** `gh issue edit <n> --repo Bomret/superdev --title "$title"`, `title` set from a quoted heredoc as
  **Create an issue** sets it, and compare the `title` of a **Read a slice** with it.
- **Change the test-applicability label:** `gh issue edit <n> --repo Bomret/superdev --remove-label <old> --add-label <new>`,
  read back (**Read every label write back**): the issue carries the new one alone of `behavior`, `mechanical`, and
  `docs`, and every other label it had.
- **Close a dropped slice:** **Remove a dependency** for each edge that names it, then **Close as abandoned**. Read it back
  with `gh issue view <n> --repo Bomret/superdev --json state,stateReason`: `CLOSED` and `NOT_PLANNED`. It keeps its parent
  link.

## When a skill says "write slices to the store"

Check the sub-issue cap first. **≥2 slices**: create the epic first (global DoD, type label, Scope line),
then one issue per slice as its sub-issue, then read each parent back and write each `depends-on` edge as a
native `blocked_by` relationship once every number is known. **Exactly one slice**: skip the epic, create
only the slice issue, its anchor's type label and Scope line included, with the global DoD folded into its
`acceptance` checklist, and skip both relation steps. Either way, when the interview named a prerequisite feature, write the anchor dependency on the
anchor: the epic, or the lone slice issue.

## Seed deviations

- Seed deviation: the REST path and the token env var (*Two identifiers per issue*, *Create an issue*, "Link a slice to its epic", "Record a dependency", the link step of *Append mode*, and *Assignee*, and the label `DELETE` of append's type-label move) — this repository reaches GitHub through the `gh` CLI and its own login only, so an issue's `number` is the one identifier, the link is `--parent`, a dependency is `--add-blocked-by`, and a label moves through `--add-label`/`--remove-label` (2026-12-17)
