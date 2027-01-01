# Slice store plan writes: GitHub Issues

The calls that file planned work on GitHub Issues: creating a plan's issues, writing the anchor lines,
extending a feature, and changing its plan. The planning step makes them. A session that files finished direct
work as a planned feature of one slice makes the calls that create that issue, write its anchor lines, and
connect the records it covers. This document is filled in with the values of `docs/agents/issue-tracker.md`,
whose calls (**Edit an issue's body**, **Read a slice**, **Create a missing label**) it uses.

Only the automated workflow uses this document, and it gives no permission to create or edit an issue
unasked.

## Plan-only fields

- **Parked questions**, **Non-goals**, and **Epic visuals** (all optional) ↔ `## Parked questions`,
  `## Non-goals`, and `## Slice graph`/`## Touch map` sections in the epic issue body, the same body-text
  pattern as `acceptance`. GitHub renders mermaid in issue bodies.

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
  body without the Scope line, is a failed write, named with the exact call that repairs it, and ends the
  planning step reporting failure, as a failed sub-issue link does.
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
  slice, and a `404` is a slice without one. Name every unlinked slice as `#<n>` with this link call.
- **Record a dependency (`depends-on`):**
  `POST /repos/<owner>/<repo>/issues/<blocked-number>/dependencies/blocked_by` with
  `{ "issue_id": <the blocker's global id> }` → `201`, and any other status is a failed edge. A token
  lacking Issues write fails every edge at once; report that as the single cause.
- **Parallel-safe creation order:** the epic, then the slices, then the sub-issue links and the dependency
  writes once every slice's `number` and `id` are known, then the parent read-backs once every link call has
  returned.

## Anchor lines

Each is a body edit of the anchor issue's own body through **Edit an issue's body**.

- **Record an anchor dependency:** append `**Blocked by feature:** #<blocker-anchor>`.
- **Record the deploy line:** `**Deploy:** <target>[, <target>]` (in the operator's answer order) or
  `**Deploy:** none`.
- **Record the Repairs line:** append `**Repairs:** #<original-anchor>`. Then run **Create a missing label**
  for `repair` (color `d93f0b`), add it to the repair's anchor with
  `POST /repos/<owner>/<repo>/issues/<anchor-number>/labels` and `{ "labels": ["repair"] }`, and read the
  anchor's `labels` back.
- **Record the Absorbs line:** `**Absorbs:** #<n>[, #<n>]` (every absorbed record's reference).
- **Record the Intent line:** `**Intent:** #<n>[, #<n>]` (every seeding intent record's reference).
- **Record the Structural line:** `**Structural:** yes — <reason>` or `**Structural:** no — <reason>` (the
  plan's structural verdict).

## Absorbed records

**Connect an absorbed record:** post a comment on the record through the store document's triage record
**Comment on it** call, its text from a quoted heredoc (`<<'BODY_TEXT_EOF'`). The text names the scope
anchor as `#<anchor>` and its Scope name, and names no pull-request URL. No native link is written: the anchor's Absorbs line already
creates a timeline cross-reference on the record.

## Assignee

Operator configuration, not a slice field. The identifier is a GitHub **login**, read from the local
operator configuration under `issue-tracker.assignee`, and applied to the **epic and every slice** in the
create call.

```json
{
  "issue-tracker": { "assignee": "<login>" }
}
```

- `assignees` is an **array**: send the login as `["<assignee>"]`. Never the singular `assignee` field.
- **`"assignee": "none"`** → omit `assignees` entirely.
- **A token without push access silently drops the assignment**, and `labels` and `milestone` with it: the
  create returns `201` with `assignees` empty. Read the response's `assignees` back.
- **A login GitHub cannot assign rejects the whole create** with `422` (`field: assignees`, `code:
  invalid`), and no issue exists. Retry that one create with `assignees` omitted.
- **Check the returned `labels`.** An empty `labels` array on the response means the labels did not stick.
  Report it once per run, whatever the assignee is set to. On the anchor it is also the failed write
  **The anchor's identity** names.

## Definition of Done tags

The planning step rewrites each slice-id tag into `#<number>`, in the same parallel step as **Record a
dependency**, through **Edit an issue's body** with the tag rewrite as its producer, fed a map file holding
one `<id> #<number>` pair per slice.

## Append mode

The planning step can extend a feature that already has issues.

- **Create the epic first when none exists.** A feature whose lone issue has no sub-issue parent has no
  epic yet. The epic is created carrying the type label (**The anchor's identity**). The former lone slice
  links under it through `POST /repos/<owner>/<repo>/issues/<epic-number>/sub_issues` with
  `{ "sub_issue_id": <the lone slice's global id> }`, read back as **Link a slice to its epic** reads a
  link. The lone issue loses its type label through
  `DELETE /repos/<owner>/<repo>/issues/<lone-number>/labels/<type-label>` (the name URL-encoded) and its
  `repair` label through `DELETE /repos/<owner>/<repo>/issues/<lone-number>/labels/repair`, each with its
  `labels` read back. Each criterion copied from the lone slice's `acceptance` takes its `#<number>` as its tag.

The `number` is the slice's `id`.

## Plan revision

The planning step can change the plan of a feature that is not submitted.

Every body change goes through **Edit an issue's body**, and a new slice through **Create an issue**, **Link a slice to its
epic**, and **Record a dependency** above. The sub-issue cap counts every child of the anchor: open, closed, abandoned, and new.

- **Remove a dependency:** `DELETE
  /repos/<owner>/<repo>/issues/<blocked-number>/dependencies/blocked_by/<the blocker's global id>` (GitHub REST API,
  *Remove dependency an issue is blocked by*, checked 2026-12-30). Read the edge back through **Read a slice's blockers**: the blocker is gone from
  the listing. A blocker the listing lacked before the call needs no removal.
- **Change a title:** `PATCH /repos/<owner>/<repo>/issues/<number>` with `{ "title": "<title>" }`, and compare the `title`
  of a **Read a slice** with it.
- **Change the test-applicability label:** `DELETE /repos/<owner>/<repo>/issues/<number>/labels/<old>`, then `POST
  /repos/<owner>/<repo>/issues/<number>/labels` with `{ "labels": ["<new>"] }`. Read `labels` back with **Read a slice**: it
  carries the new one alone of `behavior`, `mechanical`, and `docs`, and every other label it had.
- **Close a dropped slice:** **Remove a dependency** for each edge that names it, then **Close as abandoned**. Read it back
  with **Read a slice**: `state` is `closed` and `state_reason` is `not_planned`. It keeps its parent link.

## When a skill says "write slices to the store"

Check the sub-issue cap first, then write the slices: the parent link is **Link a slice to its epic**, and
the dependency is **Record a dependency** with its `blocked_by` relation.
