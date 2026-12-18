# Slice store plan writes: GitHub Issues

The calls `/superdev:plan` makes on GitHub Issues and no other command makes: creating a plan's issues,
writing the anchor lines, and extending a feature. `/superdev:setup` writes this seed to
`docs/agents/issue-tracker-plan.md`, filled in with the values of `docs/agents/issue-tracker.md`, whose
calls (**Edit an issue's body**, **Read a slice**, **Create a missing label**) this document uses.

## Plan-only fields

- **Parked questions**, **Non-goals**, and **Epic visuals** (all optional) ↔ `## Parked questions`,
  `## Non-goals`, and `## Slice graph`/`## Touch map` sections in the epic issue body, the same body-text
  pattern as `acceptance` (`plan-contract.md`'s `### The plan-only fields`). GitHub renders mermaid in issue
  bodies.

## Creating issues

- **The sub-issue cap first.** Before any create, count the slices the anchor would hold: on a new plan the
  plan's slices, on an append the anchor's children (**List feature slices**) plus the new slices, plus the
  former lone slice where append creates the epic. GitHub holds at most 100 sub-issues under one parent, so
  more than 100 is a refusal naming the count, and no issue is created.
- **Labels exist first.** Before the first issue that carries a label, run **Create a missing label** for
  the feature's type label (`<type-prefix><type>`, the change type of its Scope name), the release label
  (`released`), the status labels (`ready`, `in-progress`, `in-review`, `blocked`), the
  `behavior`/`mechanical`/`docs` set, and `epic`. Labels are addressed by name, so nothing else catches a
  missing one. No per-feature label is created.
- **The anchor's identity.** The anchor's create carries the type label among its labels and the
  `**Scope:** <type>/<slug>` line in its body, beside the other anchor lines. A slice's create carries
  neither. Read both back from the anchor's create response: a `labels` array without the type label, or a
  body without the Scope line, is a failed write, named with the exact call that repairs it, and ends `/plan`
  reporting failure, as a failed sub-issue link does.
- **Two identifiers per issue.** An issue carries a **`number`** (the repo-scoped `#<n>`, the slice's `id`,
  what `#<epic>` references) and an **`id`** (the global database id). Capture both from the create
  response. The relation calls mix them:

  | Call | Path takes | Body takes |
  |---|---|---|
  | `POST .../issues/<epic-number>/sub_issues` | the epic's **`number`** | `sub_issue_id` = the slice's **`id`** |
  | `POST .../issues/<blocked-number>/dependencies/blocked_by` | the blocked slice's **`number`** | `issue_id` = the blocker's **`id`** |

  A `number` passed where an `id` is expected 404s or links the wrong issue.
- **Create an issue:** `POST /repos/<owner>/<repo>/issues` with
  `{ "title": "...", "body": "<specification + acceptance checklist>", "labels": ["<label>", …],
  "assignees": ["<assignee>"] }`, labels and assignees at creation, `assignees` omitted when the assignee
  resolves to `none`. With `gh`, `gh issue create` prints the issue URL: parse the `number` off it and
  fetch the `id` with **Read a slice**.
- **Link a slice to its epic (sub-issue):** `POST /repos/<owner>/<repo>/issues/<epic-number>/sub_issues`
  with `{ "sub_issue_id": <the slice's global id> }`. Skip it for a single-slice feature. Read the parent
  back with `GET /repos/<owner>/<repo>/issues/<n>/parent`: a `200` whose `number` is the epic's is a linked
  slice, and a `404` is a slice without one. Name every unlinked slice as `#<n>` with this link call
  (`plan-contract.md`'s `### The parent link`).
- **Record a dependency (`depends-on`):**
  `POST /repos/<owner>/<repo>/issues/<blocked-number>/dependencies/blocked_by` with
  `{ "issue_id": <the blocker's global id> }` → `201`, and any other status is a failed edge
  (`plan-contract.md`'s `### The dependency write`). A token lacking Issues write fails every edge at once;
  report that as the single cause.
- **Parallel-safe creation order:** the epic, then the slices, then the sub-issue links and the dependency
  writes once every slice's `number` and `id` are known, then the parent read-backs once every link call has
  returned (`plan-contract.md`'s `### Writing slices`).

## Anchor lines

Each is a body edit of the anchor issue's own body through **Edit an issue's body**, written as
`plan-contract.md`'s `### Writing anchor lines` states.

- **The Scope line** `plan-contract.md`'s `### Writing anchor lines`.
- **Record an anchor dependency:** append `**Blocked by feature:** #<blocker-anchor>`.
- **Record the deploy line:** `**Deploy:** <target>[, <target>]` (in the operator's answer order) or
  `**Deploy:** none`.
- **Record the Repairs line:** append `**Repairs:** #<original-anchor>`. Then run **Create a missing label**
  for `repair` (color `d93f0b`), add it to the repair's anchor with
  `POST /repos/<owner>/<repo>/issues/<anchor-number>/labels` and `{ "labels": ["repair"] }`, and read the
  anchor's `labels` back (`plan-contract.md`'s `### The repair label`).
- **Record the Absorbs line:** `**Absorbs:** #<n>[, #<n>]` (every absorbed record's reference).
- **Record the Intent line:** `**Intent:** #<n>[, #<n>]` (every seeding intent record's reference).
- **Record the Structural line:** `**Structural:** yes — <reason>` or `**Structural:** no — <reason>` (the
  plan's structural verdict).

## Absorbed records

**Connect an absorbed record:** post a comment on the record through the store document's triage record
**Comment on it** call, its text from a quoted heredoc (`<<'SUPERDEV_TEXT_EOF'`). The text names the scope
anchor as `#<anchor>` and its Scope name, and names no pull-request URL. No native link is written: the anchor's Absorbs line already
creates a timeline cross-reference on the record.

## Assignee

Operator configuration, not a slice field (`assignee.md` → *Assignee*). The identifier is a GitHub
**login**, read from `.superdev/info.json` under `issue-tracker.assignee`, and applied to the **epic and
every slice** in the create call (`assignee.md`'s `### Applied at creation`).

```json
{
  "issue-tracker": { "assignee": "<login>" }
}
```

- `assignees` is an **array**: send the login as `["<assignee>"]`. Never the singular `assignee` field.
- **No file, no `issue-tracker` key, or no `assignee`** `assignee.md`'s `### Resolving the assignee`.
- **`"assignee": "none"`** → omit `assignees` entirely (`assignee.md`'s `### Resolving the assignee`).
- **A token without push access silently drops the assignment**, and `labels` and `milestone` with it: the
  create returns `201` with `assignees` empty. Read the response's `assignees` back (`assignee.md`'s
  `### A bad assignee never costs the run its issues`).
- **A login GitHub cannot assign rejects the whole create** with `422` (`field: assignees`, `code:
  invalid`), and no issue exists. Retry that one create with `assignees` omitted (`assignee.md`'s
  `### A bad assignee never costs the run its issues`).
- **Check the returned `labels`.** An empty `labels` array on the response means the labels did not stick.
  Report it once per run, whatever the assignee is set to. On the anchor it is also the failed write
  **The anchor's identity** names.

## Definition of Done tags

The controller rewrites each slice-id tag into `#<number>`, in the same parallel step as **Record a
dependency**, through **Edit an issue's body** with the producer
`node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" dod-tags --map-file <path>`, the map file holding one
`<id> #<number>` pair per slice (`plan-contract.md`'s `### The tag rewrite`).

## Append mode

`/superdev:plan` can extend a feature that already has issues (`plan-authoring.md` → *Append mode*).

- **Create only new records; never edit, close, or delete a merged slice.** `plan-authoring.md`'s
  `### Merged slices are immutable`.
- **Create the epic first when none exists.** A feature whose lone issue has no sub-issue parent has no
  epic yet. The epic is created carrying the type label (**The anchor's identity**). The former lone slice
  links under it through `POST /repos/<owner>/<repo>/issues/<epic-number>/sub_issues` with
  `{ "sub_issue_id": <the lone slice's global id> }`, read back as **Link a slice to its epic** reads a
  link. The lone issue loses its type label through
  `DELETE /repos/<owner>/<repo>/issues/<lone-number>/labels/<type-label>` (the name URL-encoded) and its
  `repair` label through `DELETE /repos/<owner>/<repo>/issues/<lone-number>/labels/repair`, each with its
  `labels` read back. Each criterion copied from the lone slice's `acceptance` takes its `#<number>` as its tag
  (`plan-authoring.md`'s `### Extending a single-slice feature creates the epic first`).
- **Amend the epic's own body, the one sanctioned edit.** `plan-authoring.md`'s `### The one sanctioned amend`.

The `number` is the slice's `id` (`plan-authoring.md`'s `### Ids are never reused or renumbered`).

## When a skill says "write slices to the store"

Check the sub-issue cap first, then write the slices as `plan-contract.md`'s `### Writing slices` states:
the parent link is **Link a slice to its epic**, and the dependency is **Record a dependency** with its
`blocked_by` relation.
