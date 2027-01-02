# Slice store plan writes: Jira

The calls that file planned work on Jira: creating a plan's issues, writing the anchor lines, extending a
feature, and changing its plan. This document is filled in with the values of `docs/agents/issue-tracker.md`,
whose rules and calls (**Transport**, **A label-refused create**, **Edit an issue's body**, **ADF lines**, **Link
direction**, the *Repository component* rules) it uses.

Only the automated workflow uses this document, and it gives no permission to create or edit an issue
unasked.

## Plan-only fields

- **Parked questions** (optional) ↔ a `Parked questions` ADF `heading` plus its body in the Epic's
  description. **Non-goals** (optional) ↔ a `Non-goals` `heading` plus its body. **Epic visuals**
  (optional) ↔ a `Slice graph` `heading` plus a `codeBlock` holding the graph, and a `Touch map`
  `heading` plus its body.

## Creating issues

Every create sends its payload file through the **Transport** rule.

- **Create a slice issue** (the type is one the *Slice* role allows, by id):
  `POST <base>/rest/api/3/issue` with `{ "fields": { "project": {"key":"<PROJ>"}, "summary": "<title>",
  "issuetype": {"id":"<slice type id>"}, "description": <ADF body: specification + acceptance checklist>,
  "labels": ["<test-applicability>", "<ready>"], "parent": {"key":"<epic>"},
  "assignee": {"accountId":"<assignee>"}, "components": [{"name":"<component>"}] } }`. `<test-applicability>`
  is `behavior`, `mechanical`, or `docs`; `<ready>` is the *Ready status/label*. Omit `parent` on a
  single-slice feature (the lone slice is the anchor, and its create also carries the type label in `labels`
  and the `**Scope:**` line in its description, as **Create the Epic** states), the `assignee` field when the assignee resolves to
  `none`, and the `components` field when no *Repository component* is configured. `<component>` is the
  component the create is given, the slice's `repository` field on a multi-repository plan, and the configured
  *Repository component* otherwise. Capture the returned `key` (e.g.
  `<PROJ>-123`) as this slice's external id.
- **Read a create back.** Once a slice or Epic create returned, read
  `GET <base>/rest/api/3/issue/<key>?fields=labels,assignee,parent,description` and compare it with what the
  create sent. A `fields.assignee` whose `accountId` is not the one it sent is reported once per run, and the
  plan continues, as GitHub's empty `assignees` are. A `fields.labels` lacking a label it sent, on a slice or on
  the anchor, and an anchor description without its `**Scope:**` line (read through **Read an anchor line**),
  are each a failed write: a slice without its `test-applicability` label and an anchor without its type label
  name no planned work. Name each with the repair `PUT <base>/rest/api/3/issue/<key>` and `{ "update": {
  "labels": [{ "add": "<label>" }] } }`, or the **Edit an issue's body** that appends the Scope line, and end
  the planning step reporting failure. A create **A label-refused create** retried without `labels` is such a failed
  write. A
  `fields.parent.key` that is not the Epic's, where the create sent `parent`, is a failed write: name every
  unlinked slice with the repair `PUT <base>/rest/api/3/issue/<key>` and `{ "fields": { "parent":
  {"key":"<epic>"} } }`.
- **Create the Epic** (the scope anchor, an issue of the *Scope anchor* role's type, by id): the same
  `POST` with `"summary": "<feature title>"`, `"issuetype": {"id":"<anchor type id>"}`,
  `"description": <ADF body: the global DoD checklist, the plan-only sections, and the anchor lines>`, the
  anchor lines holding the `**Scope:** <type>/<slug>` line, `"labels": ["<type-label>"]` (the type label of the
  Scope name's change type, `<type-prefix><type>`), and the `assignee` and `components` fields as the slice create
  carries them. No per-feature label is set. On a multi-repository plan `components` carries every participating repository's component, one
  `{"name":"<component>"}` entry each. It carries no ready label, no `test-applicability` label, and no `parent`.
- **Write a gate line** (a gated slice on a shared anchor): the slice's description carries one
  ADF `paragraph` (**ADF lines**) per gate, `**Gate:** base <producer-key>` or `**Gate:** release <producer-key>
  <target>`, `<producer-key>` the producer slice's Jira key and `<target>` the name of its deploy target, after the
  specification and before the acceptance checklist. The slice create carries each line whose producer key exists
  by then. A producer created in the same batch has no key until that batch ends, so its line is appended through
  **Edit an issue's body** once every key is known, in the step that links the dependencies. A slice with several
  such lines takes all of them in one edit, never one edit per line, so no two edits of one description race in
  that parallel step. The edit is read back through **Read a slice's gates**: a `Gate` line it prints no `open` or
  `cleared` for is a failed write. Name every failed one with its gated slice and its producer, and the edit that
  repairs it, the same **Edit an issue's body** appending that line, and end the planning step reporting failure,
  as a failed dependency link does.
- **A label-refused create** is retried once without `labels`, as `docs/agents/issue-tracker.md` states, and the
  retried anchor or slice is a failed write (**Read a create back**).
- **Link a dependency** (`depends-on`):
  `POST <base>/rest/api/3/issueLink` with
  `{ "type": {"name":"<link type name>"}, "inwardIssue":{"key":"<blocker>"}, "outwardIssue":{"key":"<this slice>"} }`
  so the blocker blocks the slice (**Link direction**). Read the link back once after writing it:
  `GET <base>/rest/api/3/issue/<this slice>?fields=issuelinks` holds a link of that type to `<blocker>`. A
  missing link, a failed read-back, or a rejected `POST` is a failed edge.

## Anchor lines

Each is an ADF line (**ADF lines**) appended to the anchor issue's own description through **Edit an
issue's body**, never an issue link, its read-back reading the line as **Read an anchor line** reads it.

- **Record an anchor dependency:** append `**Blocked by feature:** <blocker-anchor-key>`.
- **Record the deploy line:** `**Deploy:** <target>[, <target>]` (in the operator's answer order) or
  `**Deploy:** none`. On a shared anchor `**Deploy (<component>):**
  <target>[, <target>]` or `**Deploy (<component>):** none` instead, one line per participating repository
  (`none` included),
  `<component>` that repository's Repository component, each revised in place on its own answer.
- **Record the Repairs line:** append `**Repairs:** <original-anchor-key>`. Then add the `repair` label to the
  repair's anchor with `PUT <base>/rest/api/3/issue/<anchor-key>` and `{ "update": { "labels": [{ "add":
  "repair" }] } }`, sent through the **Transport** rule, and read
  `GET <base>/rest/api/3/issue/<anchor-key>?fields=labels` back, a miss reported with Jira's answer. A Jira label needs no create of its own.
- **Record the Absorbs line:** `**Absorbs:** <key>[, <key>]` (every absorbed record's key).
- **Record the Intent line:** `**Intent:** <key>[, <key>]` (every seeding intent record's key).
- **Record the Structural line:** `**Structural:** yes — <reason>` or `**Structural:** no — <reason>` (the
  plan's structural verdict).
- **Record the recommended tier:** `**Recommended tier:** <lite|full> — <reason>` or `**Recommended tier:** none —
  <reason>`, one line on the anchor. On a shared anchor `**Recommended tier (<component>):**` with the same value instead,
  one line per participating repository, `<component>` that repository's Repository component, each revised in place on
  its own.

## Absorbed records

**Connect an absorbed record:** post a comment on the record through the store document's triage record
**Comment on it** call, its text from a quoted heredoc (`<<'BODY_TEXT_EOF'`). The text names the scope
anchor as `<anchor-key>` and its Scope name, and names no pull-request URL.

- **The link.** After the comment, whether or not the comment succeeded, when `docs/agents/issue-tracker.md` names
  an **Absorbs link type** that is no `<…>` placeholder and differs from the **`depends-on` link type**:
  `POST <base>/rest/api/3/issueLink` with
  `{ "type": {"name":"<absorbs link type name>"}, "inwardIssue":{"key":"<record>"}, "outwardIssue":{"key":"<anchor-key>"} }`,
  sent through the **Transport** rule. Read the link back once after writing it: the record's `issuelinks[]` holds a
  link of that type to `<anchor-key>`. A missing link, or a read-back that fails, is reported as **A link Jira
  rejects** is.
- **Independent writes.** The comment and the link are two writes. Each failure is reported once, naming the record.
- **No usable link type** (the bullet absent, a placeholder, or the `depends-on` link type) → post the comment only,
  and report the gap once per plan run, naming a re-run of the automated workflow's setup as the remedy.
- **A link Jira rejects** (an unknown type) → report it with Jira's answer.

## Assignee

Operator configuration, not a slice field. The identifier is a Jira **`accountId`**, read from the local
operator configuration under `issue-tracker.assignee`, and applied to the **anchor and every slice** in the
create call.

```json
{
  "issue-tracker": { "assignee": "<accountId>" }
}
```

- Jira takes **exactly one** assignee, as `{"accountId": "<id>"}`. Two reserved values: `"-1"` assigns the
  project's default assignee, and `null` unassigns.
- **`"assignee": "none"`** → omit the `assignee` field entirely.
- **Assignment is a separate permission** (*Assign Issues*, distinct from *Edit Issues*). Jira rejects
  the create outright: a `400` naming `assignee` in `errors` or in `errorMessages`. Retry that one create
  with the `assignee` field omitted and every other field, `components` included, kept.
- To assign an existing issue instead: `PUT <base>/rest/api/3/issue/<key>/assignee` with
  `{ "accountId": "<id>" }`.

## Definition of Done tags

The planning step rewrites each slice-id tag into its `key`, in the same parallel step as **Link a
dependency**, through **Edit an issue's body** with the tag rewrite of the whole ADF description as its
producer, fed a map file holding one `<id> <PROJ>-<n>` pair per slice. It runs once on the description and
changes the tags alone, so cards, mentions, and marks outside them survive. A refusal prints nothing and
stops the whole edit at the gate. The edit's read-back joins each checklist line as **A checklist line is
read across all its text nodes** (*REST conventions* in `docs/agents/issue-tracker.md`) states.

## Append mode

The planning step can extend a feature that already has issues.

- **Create the Epic first when none exists.** A feature whose lone issue has no `fields.parent` has no
  Epic yet. Append creates the Epic through **Create the Epic**, with the *Scope anchor* role's type picked
  by its "use for" lines, else its default, named by id, and the *Repository component* where one is
  configured. The former lone slice's parent is set through `PUT <base>/rest/api/3/issue/<lone-key>` with
  `{ "fields": { "parent": {"key":"<epic>"} } }`, sent through the **Transport** rule, and read back from
  `GET <base>/rest/api/3/issue/<lone-key>?fields=parent`, a miss named with that repair `PUT`. The lone issue
  loses its type label through `PUT <base>/rest/api/3/issue/<lone-key>` with `{ "update": { "labels": [{
  "remove": "<type-label>" }] } }` and its `repair` label with `{ "update": { "labels": [{ "remove": "repair" }]
  } }`, each sent through the **Transport** rule and read back from
  `GET <base>/rest/api/3/issue/<lone-key>?fields=labels`, a `repair` left on it reported with Jira's answer.
  Each criterion copied from the lone slice's `acceptance` takes its `key` as its tag.

The `key` Jira assigns is the slice's `id`.

## Plan revision

The planning step can change the plan of a feature that is not submitted. Every description change goes through **Edit an
issue's body**, and a new slice through **Create a slice issue** and **Link a dependency** above. Every payload goes
through the **Transport** rule.

- **Remove a dependency:** read `GET <base>/rest/api/3/issue/<blocked>?fields=issuelinks`, and take the `id` of each link of
  the **`depends-on` link type** whose `inwardIssue.key` is the blocker (**Link direction**). Send `DELETE
  <base>/rest/api/3/issueLink/<id>` for it (Jira Cloud REST API v3, *Delete issue link*, checked 2026-12-30): `204` or
  `200` is a removal. Read the edge back with the same `GET`: no such link remains, and every other link does. A `Gate` line
  that names the blocker leaves the blocked issue's description in one **Edit an issue's body**, its absence read back.
- **Change a title:** `PUT <base>/rest/api/3/issue/<key>` with `{ "fields": { "summary": "<title>" } }`, and compare the
  `fields.summary` of a **Read a slice** with it.
- **Change the test-applicability label:** `PUT <base>/rest/api/3/issue/<key>` with `{ "update": { "labels": [{ "remove":
  "<old>" }, { "add": "<new>" }] } }`, and read `fields.labels` back with **Read a slice**: it carries the new one alone of
  `behavior`, `mechanical`, and `docs`, and every other label it had.
- **Close a dropped slice:** **Remove a dependency** for each edge that names it, then **Close as abandoned**. Read it back
  with **Read a slice**: the status is done (**Done**) and `fields.resolution.name` is the *Abandoned resolution*. It keeps
  its parent.

## When a skill says "write slices to the store"

Write the slices: a slice's create carries its parent, and the dependency is **Link a dependency**.
