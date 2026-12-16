# Slice store plan writes: Jira

The calls `/superdev:plan` makes on Jira and no other command makes: creating a plan's issues, writing the
anchor lines, and extending a feature. `/superdev:setup` writes this seed to
`docs/agents/issue-tracker-plan.md`, filled in with the values of `docs/agents/issue-tracker.md`, whose
rules and calls (**Transport**, **A label-refused create**, **Edit an issue's body**, **ADF lines**,
**Link direction**, the *Repository component* rules) this document uses.

## Plan-only fields

- **Parked questions** (optional) ↔ a `Parked questions` ADF `heading` plus its body in the Epic's
  description. **Non-goals** (optional) ↔ a `Non-goals` `heading` plus its body. **Epic visuals**
  (optional) ↔ a `Slice graph` `heading` plus a `codeBlock` holding the graph, and a `Touch map`
  `heading` plus its body. All are Epic-only and advisory: `/implement` never reads them, and a
  single-slice feature's lone issue has no equivalent. `plan-authoring.md` owns their shape and when each
  is written.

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
  component the create is given, the slice's `repository` field on a multi-repository plan (`plan-contract.md`
  → *Fields*), and the configured *Repository component* otherwise. Capture the returned `key` (e.g.
  `<PROJ>-123`) as this slice's external id.
- **Read a create back.** Once a slice or Epic create returned, read
  `GET <base>/rest/api/3/issue/<key>?fields=labels,assignee,parent,description` and compare it with what the
  create sent. A `fields.assignee` whose `accountId` is not the one it sent is reported once per run, and the
  plan continues, as GitHub's empty `assignees` are. A `fields.labels` lacking a label it sent, on a slice or on
  the anchor, and an anchor description without its `**Scope:**` line (read through **Read an anchor line**),
  are each a failed write: a slice without its `test-applicability` label and an anchor without its type label
  name no planned work. Name each with the repair `PUT <base>/rest/api/3/issue/<key>` and `{ "update": {
  "labels": [{ "add": "<label>" }] } }`, or the **Edit an issue's body** that appends the Scope line, and end
  `/plan` reporting failure. A create **A label-refused create** retried without `labels` is such a failed
  write. A
  `fields.parent.key` that is not the Epic's, where the create sent `parent`, is a failed write: name every
  unlinked slice with the repair `PUT <base>/rest/api/3/issue/<key>` and `{ "fields": { "parent":
  {"key":"<epic>"} } }`, and end `/plan` reporting failure (INV-0028), because the anchor rule reads the parent
  and a slice without one reads as a second root. Nothing is deleted, rolled back, or created again.
- **Create the Epic** (the scope anchor, an issue of the *Scope anchor* role's type, by id): the same
  `POST` with `"summary": "<feature title>"`, `"issuetype": {"id":"<anchor type id>"}`,
  `"description": <ADF body: the global DoD checklist, the plan-only sections, and the anchor lines>`, the
  anchor lines holding the `**Scope:** <type>/<slug>` line, `"labels": ["<type-label>"]` (the type label of the
  Scope name's change type, `<type-prefix><type>`), and the `assignee` and `components` fields as the slice create
  carries them. No per-feature label is set. On a multi-repository plan `components` carries every participating repository's component, one
  `{"name":"<component>"}` entry each. It carries no ready label, no `test-applicability` label, and no `parent`.
- **Write a gate line** (a gated slice, `plan-contract.md` → *A shared anchor*): the slice's description carries one
  ADF `paragraph` (**ADF lines**) per gate, `**Gate:** base <producer-key>` or `**Gate:** release <producer-key>
  <target>`, `<producer-key>` the producer slice's Jira key and `<target>` the name of its deploy target, after the
  specification and before the acceptance checklist. The slice create carries each line whose producer key exists
  by then. A producer created in the same batch has no key until that batch ends, so its line is appended through
  **Edit an issue's body** once every key is known, in the step that links the dependencies. A slice with several
  such lines takes all of them in one edit, never one edit per line, so no two edits of one description race in
  that parallel step. The edit is read back through **Read a slice's gates**: a `Gate` line it prints no `open` or
  `cleared` for is a failed write. Name every failed one with its gated slice and its producer, and the edit that
  repairs it, the same **Edit an issue's body** appending that line, and end `/plan` reporting failure, as a failed
  dependency link does.
- **A label-refused create** is retried once without `labels`, as `docs/agents/issue-tracker.md` states, and the
  retried anchor or slice is a failed write (**Read a create back**).
- **Link a dependency** (`depends-on`):
  `POST <base>/rest/api/3/issueLink` with
  `{ "type": {"name":"<link type name>"}, "inwardIssue":{"key":"<blocker>"}, "outwardIssue":{"key":"<this slice>"} }`
  so the blocker blocks the slice (**Link direction**). Read the link back once after writing it:
  `GET <base>/rest/api/3/issue/<this slice>?fields=issuelinks` holds a link of that type to `<blocker>`.
  **Not best-effort:** `/implement` reads blockers from these links and cannot detect a lost edge. A missing
  link, a failed read-back, or a rejected `POST` is a failed edge: name every failed edge as a slice-id pair and
  end `/plan` reporting failure (INV-0028), as GitHub and Forgejo do. Nothing is deleted or rolled back: the plan
  is repaired by writing the missing links.

## Anchor lines

Each is an ADF line (**ADF lines**) appended to the **anchor issue's own** description through **Edit an
issue's body**, never an issue link. Each write's read-back looks for the line it appended or revised, read
as **Read an anchor line** reads it.

- **The Scope line** is no edit: the anchor's create description carries it (**Create the Epic**), and only
  append's single-slice promotion moves it afterwards.
- **Record an anchor dependency:** append `**Blocked by feature:** <blocker-anchor-key>`.
- **Record the deploy line:** append `**Deploy:** <target>[, <target>]` (in the operator's answer order)
  or `**Deploy:** none`, revising the line in place on an append that re-answers the deploy question. On a
  shared anchor (`plan-contract.md` → *A shared anchor*) append `**Deploy (<component>):** <target>[, <target>]` or
  `**Deploy (<component>):** none` instead, one line per participating repository, `<component>` that repository's
  Repository component, each revised in place on its own answer.
- **Record the Repairs line:** append `**Repairs:** <original-anchor-key>` when `/superdev:plan` creates a
  repair, and never edit it afterwards. Then add the `repair` label to the repair's anchor with `PUT
  <base>/rest/api/3/issue/<anchor-key>` and `{ "update": { "labels": [{ "add": "repair" }] } }`, sent
  through the **Transport** rule, and read `GET <base>/rest/api/3/issue/<anchor-key>?fields=labels` back: a
  `fields.labels` without `repair` is reported with Jira's answer, because **List the repair anchors**
  finds a done repair by that label alone. A Jira label needs no create of its own. Nothing
  is written to the original anchor.
- **Record the Absorbs line:** append `**Absorbs:** <key>[, <key>]` (every absorbed record's key),
  revising the line in place on an append that absorbs more.
- **Record the Intent line:** append `**Intent:** <key>[, <key>]` (every seeding intent record's key),
  revising the line in place on an append seeded from another one.
- **Record the Structural line:** append `**Structural:** yes — <reason>` or `**Structural:** no — <reason>`
  (the plan's structural verdict), revising the line in place on an append, and appending it on an append
  onto an anchor that carries none.

## Absorbed records

**Connect an absorbed record:** post a comment on the record through the store document's triage record
**Comment on it** call, its text from a quoted heredoc (`<<'SUPERDEV_TEXT_EOF'`). The text names the scope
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
  and report the gap once per plan run, naming `/superdev:setup`.
- **A link Jira rejects** (an unknown type) → report it with Jira's answer.

## Assignee

Operator configuration, not a slice field (`assignee.md` → *Assignee*). The identifier is a Jira
**`accountId`**, read from `.superdev/info.json` under `issue-tracker.assignee`, and applied to the
**anchor and every slice** in the create call. The claim `/superdev:implement` writes later is the one
follow-up write (`assignee.md` → *Claim*).

```json
{
  "issue-tracker": { "assignee": "<accountId>" }
}
```

- Jira takes **exactly one** assignee, as `{"accountId": "<id>"}`. Two reserved values: `"-1"` assigns the
  project's default assignee, and `null` unassigns.
- **No file, no `issue-tracker` key, or no `assignee`** → use the `accountId` `docs/agents/issue-tracker.md` →
  *Claim* **Resolve the operator** returns.
- **`"assignee": "none"`** → omit the `assignee` field entirely. No warning, no error.
- **Assignment is a separate permission** (*Assign Issues*, distinct from *Edit Issues*). Jira rejects
  the create outright: a `400` naming `assignee` in `errors` or in `errorMessages`. Retry that one create
  with the `assignee` field omitted and every other field, `components` included, kept; report it once
  per run. Nothing is retried more than that one time or rolled back.
- To assign an existing issue instead: `PUT <base>/rest/api/3/issue/<key>/assignee` with
  `{ "accountId": "<id>" }`.

## Definition of Done tags

`/superdev:plan` §6 writes each criterion's tag in `plan-contract.md`'s own notation (a slice `id`,
`scope`, or `docs`) when it creates the Epic. Once every slice issue exists, the controller rewrites each
slice-id tag into its `key`, in the same parallel step as **Link a dependency**, each rewrite a
description edit through **Edit an issue's body** whose producer is the per-paragraph
`node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" dod-tags --line --map-file <path>` chain below, the map file
holding one `<id> <PROJ>-<n>` pair per slice. A tag naming several slices becomes `<PROJ>-<n>, <PROJ>-<m>`,
never bracketed. A `scope` tag stays `scope`, and a `docs` tag `docs`. The controller types no store tag
itself. The verb runs per checklist paragraph, as `dod-line` does in
`docs/agents/issue-tracker.md`'s *Definition of Done ticks*: each `paragraph` whose text, joined as its
**A checklist line is read across all its text nodes** (*REST conventions*) states, begins
`[ ]` or `[x]` goes through `dod-tags --line --map-file <path>` on its own file, and the output replaces
that paragraph's content through the same `nodes` filter, so every node stays a `text` node with its
`code` marks and the description stays valid ADF. Any one refusal (an unjudged line whose tag `dod-line`
cannot read, or a slice id the map lacks) prints nothing and stops the whole edit at the gate, so the
description stays as it was. The edit's read-back looks for every rewritten tag, each checklist line joined
as the filter joins it, and a description still holding a slice-id tag is a failed write.

## Append mode

`/superdev:plan` can extend a feature that already has issues (`plan-authoring.md` → *Append mode*).

- **Create only new records; never edit, close, or delete a merged slice.** Append fires new
  `POST <base>/rest/api/3/issue` calls for the new slices alone. It never transitions or edits an issue
  a prior run merged (no `fields` PUT, no transition to a closed status, no relabel), except the former lone
  slice's parent link under a new Epic (next rule). A merged issue's `key` is a satisfied `depends-on` "is
  blocked by" target for a new one.
- **Create the Epic first when none exists.** A feature whose lone issue has no `fields.parent` has no
  Epic yet. Append creates the Epic first through **Create the Epic**, with the *Scope anchor* role's type
  picked by its "use for" lines, else its default, named by id, and the *Repository component* where one
  is configured, its description holding the lone slice's `acceptance` checklist as the global DoD. Then
  it sets every new slice issue's parent to it, and the former lone slice's too, open or closed:
  `PUT <base>/rest/api/3/issue/<lone-key>` with `{ "fields": { "parent": {"key":"<epic>"} } }`, sent through
  the **Transport** rule, so the Epic stays the feature's one root. Read `GET <base>/rest/api/3/issue/<lone-key>?fields=parent`
  back: a `fields.parent.key` that is not the Epic's is a failed write, named with that repair `PUT`, and ends
  `/plan` reporting failure, as a slice create's missing parent does. The lone issue is never edited, with four
  exceptions: each anchor line it carries (`**Blocked by feature:**`, `**Deploy:**`, `**Repairs:**`,
  `**Absorbs:**`, `**Intent:**`, `**Structural:**`, `**Scope:**`) **migrates to the new Epic's own description** and is removed from the lone
  issue, it gains the Epic as its parent, since the Epic is the anchor now, its type label moves to the Epic,
  and where a Repairs line migrates, its `repair` label moves too. The Epic's read-back looks for each migrated
  line, and the lone issue's for each line's absence. The new Epic carries the type label from its create (**Create
  the Epic**), and the lone issue loses it through `PUT <base>/rest/api/3/issue/<lone-key>` with `{ "update": {
  "labels": [{ "remove": "<type-label>" }] } }`, sent through the **Transport** rule, and `GET
  <base>/rest/api/3/issue/<lone-key>?fields=labels` read back: a type label left on it is a failed write, and ends
  `/plan` reporting failure. The new Epic gains `repair` as **Record the Repairs line** adds it, read back. The
  lone issue loses it through `PUT <base>/rest/api/3/issue/<lone-key>` with `{ "update": { "labels": [{ "remove":
  "repair" }] } }`, sent through the **Transport** rule, and the same read-back: a `repair` left on it is
  reported with Jira's answer. Every criterion copied from the lone slice's `acceptance` takes the lone slice's
  `key` as its tag (`plan-authoring.md` → *Extending a single-slice feature creates the epic first*).
- **Amend the Epic's own description, the one sanctioned edit.** One edit through **Edit an issue's
  body** folds the interview's new criteria into the Epic's Definition of Done in place, and deletes a
  resolved parked question's line from the description's Parked questions block. Its read-back looks for each
  folded criterion and for each deleted question's absence.

The `key` is assigned by Jira, unique and stable, so append names no continuation rule for `id`.

## When a skill says "write slices to the store"

**≥2 slices**: create the Epic first (global DoD, type label, Scope line), then one issue per slice, then link
the dependencies. **Exactly one slice**: skip the Epic, create only the slice issue, its anchor's type label and
Scope line included, with the global DoD folded into its `acceptance` checklist, and skip the dependency links. Either way, when the interview named a prerequisite
feature, write the anchor dependency on the anchor: the Epic, or the lone slice issue.
