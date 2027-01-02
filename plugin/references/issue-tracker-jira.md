# Slice store: Jira

Slices live as Jira issues, one slice per issue. This seed targets **Jira Cloud's `/rest/api/3`** and drives
it with `curl`. This document holds the calls every step makes. The calls that file planned work, creating
issues and writing anchor lines, live in `docs/agents/issue-tracker-plan.md`.

## Configuration (fill in at setup)

- **Base URL**: `<https://your-domain.atlassian.net>`
- **Project key**: `<PROJ>`
- **Auth**: API token in env var `<JIRA_API_TOKEN>`, user email in `<JIRA_EMAIL>`. Record the env-var
  NAMES here, never the secret values.
- **Issue types per role**, one bullet per role, each listing its allowed types as
  `<name> (id <id>): <use for>`, a one-line "use for" in the operator's words. The first type is the role's
  default. They are the project's creatable types.
  - **Scope anchor**: `<Epic (id 10000): a feature's root>`, types that can parent other issues.
  - **Slice**: `<Story (id 10001): a user-facing change>, <Task (id 10002): internal work>`
  - **Triage record**: `<Bug (id 10003): a defect>`
  - **Choosing a type.** A create picks the role's type whose "use for" line fits the issue, else the
    role's default, and names it by `id`.
- **Repository component** (optional): `<component name>`, the Jira component that marks an issue as this
  repository's in a shared project. Without the bullet, creates and listings stay as written. It is one of
  the project's components, or the bullet is left out.
  - **The name rule.** A component name holds no `,`, `(`, `)`, or ` — ` (space, em dash, space), because a
    shared anchor's Definition of Done names it inside a `scope (<component>)` or `docs (<component>)` tag.
    A name that breaks the rule is never recorded here.
  - **With a component set**, every create carries `"components": [{"name": "<component>"}]` (slice,
    Epic, append-mode Epic, triage record, intent record, and each retry), and every JQL query adds
    `AND component = "<component>"` after its own conditions, outside its parenthesised group, before any
    `ORDER BY`. Inside a JQL string, `\` becomes `\\` and `"` becomes `\"`, in the component name and in
    every label. The exceptions: the every-repository calls of *Scope anchor* add no component clause, **List the candidates across siblings** widens it to the siblings' components, a
    create given another repository's component carries that one instead, and an Epic create given several
    components carries each of them.
  - **Sibling repositories** (optional, only with a Repository component):
    `- **Sibling repositories:** <component>[, <component>]`, or `- **Sibling repositories:** none`, written as a
    sub-bullet of this one. Each name follows **The name rule** and is a Jira component of the project. No bullet means
    the repository records no answer. The checkout path of each sibling lives in the operator configuration, never here.
  - **A create Jira rejects for `components`** (a `400` naming `components` in `errors` or
    `errorMessages`) is reported once and never retried without the component.
- **Type label**: `<type-prefix><type>` (e.g. `type:fix`), `<type-prefix>` default `type:` and holding no
  whitespace, because a Jira label holds none. One fixed label per **change type**, the Conventional Commits
  type of the work. The scope anchor alone carries it, beside its `**Scope:**` line, and it marks the anchor
  as planned work. A Jira label is no object of its own, so it needs no create. No close strips it from its
  issue. Slices carry none: they are the anchor's children, listed by parent (**List feature slices**).
  A feature is named by its scope anchor's `key`, open or finished.
- **Repair label:** `repair`, the fixed label a repair's scope anchor carries beside its Repairs line. No
  close removes it, so **List the repair anchors** finds a done repair by that label alone.
- **`depends-on` link type**: `<Blocks>`, the link type's **name**, never its inward description (`is blocked by`).
- **Absorbs link type** (optional): `<Relates>`, the link type's **name**, which differs from the **`depends-on`
  link type**. The planning step links an absorbed record to its scope anchor with it.
- **Ready status/label**: `<ready-for-agent>`, which marks a slice an agent may pick up.
- **Triage label**: `<triage>`, the only label a **triage record** carries. Default `triage`.
- **Intent label:** `<intent>`, the only label an **intent record** carries. Default `intent`.
- **Abandoned resolution**: `<Won't Do>`, the resolution **Close as abandoned** sets on the done transition.
  It is one of the project's resolutions. A document with no value reads as lacking the call.
- **Release signal**: `<released>`, the label on the scope anchor that marks the feature agreed for
  execution (*Release* below).
- **Status map**: canonical lifecycle → Jira status name, in the table of *Status workflow*. It records no
  transition id, because a transition id belongs to one workflow and each issue type can use its own:
  **Perform a transition** finds the transition that reaches each status per issue.

## REST conventions (curl)

Auth header: `-u "$JIRA_EMAIL:$JIRA_API_TOKEN"`, `-H "Content-Type: application/json"`.

**Transport.** No call passes a title, body, JQL, or temp-file path as a program argument:

- **A request body** goes through a file: build the payload into `$p`, then
  `curl -s --fail-with-body <auth> -X <POST|PUT> --data-binary @- "<url>" < "$p" > "$o"`. Every `POST` and
  `PUT` payload shown as inline JSON here and in `docs/agents/issue-tracker-plan.md` is sent this way.
  curl 7.76 or later is the minimum.
- **A rejected write keeps Jira's answer** in `$o`. Every rejection rule (a `components`, a `labels`, or an
  `assignee` refusal) reads it with `jq -c '{errors, errorMessages}' < "$o"`, and a reported failure
  quotes it.
- **A payload is built with `jq`, never typed as JSON.** Write each text value from the run or the
  configuration into its own file with a quoted heredoc (`<<'BODY_TEXT_EOF'`), and build the payload
  with `jq -n --rawfile`, each value trimmed with `rtrimstr("\n")`.
- **A new description or comment is converted from Markdown.** Write its text as Markdown into a file,
  and turn it into the ADF file `$d` with the automated workflow's own Markdown converter. The payload takes the
  file with `--slurpfile` and reads it as `$d[0]`. A refused conversion sends nothing.
- **A JQL query** goes on stdin: `curl -sf <auth> --get --data-urlencode jql@-
  --data-urlencode "fields=<fields>" "<base>/rest/api/3/search/jql"`, the JQL a quoted heredoc.
- **Non-ASCII text reaches `jq`** through stdin or a file, never through `--arg` or a path argument. A `jq`
  filter carries no title, body, or label.
- **A file path is an argument** only where the program reads a file by path alone: the tick's line edit with
  its match, note, and tag files and its checkout path, the tag rewrite with its map file, and `jq --rawfile` and
  `--slurpfile`.
- **Temporary files.** Every call sequence here and in `docs/agents/issue-tracker-plan.md` that writes a file
  runs in one shell call, in this form:

  ```sh
  (
    tmp_dir=$(mktemp -d) || exit 1
    trap 'cd / && rm -rf -- "$tmp_dir"' EXIT
    trap 'exit 1' HUP INT TERM
    cd "$tmp_dir" || exit 1
    # the call sequence
  )
  ```

  - **The directory variable.** The sequence never sets `tmp_dir`, so the trap removes the directory this shell
    created and nothing else.
  - **One sequence** is every step that uses its files: the reads before a write, the payload build, the send, the
    read of a rejected write's answer, and the read-back. A retry is a new sequence that builds its files again.
  - **File names** are relative and ASCII, such as `p=payload.json`, so a program's argument stays ASCII on
    Windows.
  - **The checkout.** A command that needs the checkout, a file in it, or the run's local record receives its
    absolute path, taken before the `cd`.
  - **Output.** The sequence prints what a later step needs, such as a created `key` or a rejected write's answer,
    because the files are gone when the shell call ends.
- **ADF lines.** A line written into a description (an anchor line, a gate line, a checklist line) is a single
  ADF `paragraph` node whose text is the literal line. A span in backticks may stand as a `code`-marked `text`
  node. A section is a `heading` node plus its body nodes, a `codeBlock` for a graph.
- **A checklist line is read across all its text nodes:** Jira splits a line holding inline code into
  several `text` nodes and moves the backticks into a `code` mark, and it turns an issue reference into an
  `inlineCard` node. Each read through the `joined` filter below (an anchor line and an edit's read-back
  of a checklist line) joins each `paragraph` node's text nodes, wrapping each `code`-marked node in backticks, and
  renders each `inlineCard` node as its `attrs.url`, a card with no `attrs.url` as the empty string. Every other inline
  node type is dropped:

  ```jq
  def joined: [.content[]? | if .type == "text" then (if any(.marks[]?; .type == "code") then "`" + .text + "`" else .text end) elif .type == "inlineCard" then (.attrs.url // "") else empty end] | join("");
  ```
- **Read an anchor line** (every anchor-line read of *Scope anchor*: Blocked by feature, Deploy, Repairs,
  Absorbs, Intent, Scope, Recommended tier, and the read-back of a Structural line write): walk the description's `paragraph` nodes in document order, join each with the
  `joined` filter, and take the first paragraph whose joined text starts with the line's bold label, such as
  `**Blocked by feature:**`. A paragraph that quotes the label further in, such as a Definition of Done line
  or a spec line naming `` `**Deploy:**` ``, is no anchor line. No such paragraph means no line. The value is
  that paragraph's joined text after the label, trimmed. A value whose whole text is one code-marked span has
  its enclosing backticks stripped before any value guard reads it, so `` `PROJ-12` `` reads as `PROJ-12`.
  - **An unreadable line.** The first paragraph whose joined text starts with the label and that holds an
    `inlineCard` node or a `link`-marked text node, or the first paragraph whose first text node is
    `strong`-marked and starts with the label's words in place of the literal `**…**`, is reported as an
    unreadable line naming the anchor and the label, and reads as no line. This check reads the paragraph's
    nodes before any value is taken through `joined`, so a card's URL in the joined text never makes the line
    readable.
- **Paging.** Send `maxResults=100`, and while a response carries `"isLast": false` and a
  `nextPageToken`, repeat the query with `nextPageToken=<that value>`. A listing is every issue across all
  pages, deduplicated on `key`. Every search pages this way.
- **Name the fields.** Search through `/search/jql`, never `/rest/api/3/search`, and name `fields` on every
  search.
- **Link direction.** On a link of the **`depends-on` link type**, `inwardIssue` is the blocker and `outwardIssue`
  the blocked issue. On the blocked issue the blocker appears under `issuelinks[].inwardIssue`. A dependency reader
  keeps only the `issuelinks[]` entries whose `type.name` is that link type, so a link of any other type, the
  absorbs link included, never reads as a blocker.
- **Done.** An issue is done when `.fields.status.statusCategory.key == "done"`. A transition into Done that
  the workflow rejects may need `"fields": {"resolution": {"name": "<resolution>"}}` in the transition body.
- **A label-refused create.** A create rejected with a `400` whose `errors` names `labels` is retried once
  with `labels` omitted and every other field kept, and reported once. A `400` that does not name `labels`
  is no label refusal. A scope anchor or a slice created by that retry lacks its type or
  `test-applicability` label, so for them the retry is a failed write (`docs/agents/issue-tracker-plan.md`).
- **List feature slices**: the anchor's children, one search, `GET <base>/rest/api/3/search/jql` with the JQL
  `project = <PROJ> AND parent = "<anchor-key>"` (plus the component clause), in every status, and
  `fields=summary,description,status,resolution,labels,issuetype,parent,assignee`, paged per **Paging**, so a merged
  slice lists under its anchor. Keep the issues whose `issuetype.id` the *Slice* role allows. A
  single-slice feature's lone issue is the anchor, carries a `test-applicability` label, and is its own lone
  slice: this search returns nothing for it.
  - **An abandoned child.** A done child (**Done**) whose `fields.resolution.name` is the *Abandoned resolution* is no
    slice.
- **No label to delete.** This store groups a feature by parent and carries no per-feature label, so a
  finished or abandoned feature leaves no label behind, and this document defines no label delete.
- **Read a slice**: `GET <base>/rest/api/3/issue/<key>?fields=summary,description,status,resolution,labels,issuelinks,parent`. A set `fields.parent.key` names the
  record's parent anchor; an absent or `null` `parent` marks a root.
- **Edit an issue's body** (its `description` field): read the current description into a file, build
  the new one into a file, wrap it into the payload as a file, and send the edit only when every step
  succeeded: `curl -sf <auth> "<base>/rest/api/3/issue/<key>?fields=description" > "$r" && jq -je
  .fields.description < "$r" > "$b" && <producer> < "$b" > "$f" && [ -s "$f" ] && jq '{fields:
  {description: .}}' < "$f" > "$p" && curl -s --fail-with-body <auth> -X PUT --data-binary @-
  "<base>/rest/api/3/issue/<key>" < "$p" > "$o"`.
  **The read-back.** Jira re-serialises ADF, so a landed edit can differ from `"$f"` in node order,
  attributes, or text-node splits.
- **Update status**: **Perform a transition** of *Status workflow* below, to the status the status map names.

## Field mapping (slice → Jira)

- `id` ↔ Jira issue `key`. The run ledger records the slice-id ↔ `<PROJ>-<n>` mapping.
- `title` ↔ `summary`. `spec` ↔ the description's `What to build` section, a level-2 ADF `heading` and its body.
- `acceptance` ↔ the checklist of the description's `Acceptance` section, a heading of the same level, one ADF `paragraph` per `[ ] <criterion>` line.
- `test-applicability` ↔ a label (`behavior`/`mechanical`/`docs`).
- `depends-on` ↔ "is blocked by" issue links of the **`depends-on` link type** only (**Link direction**).
- `status` ↔ Jira status.
- Global DoD ↔ the scope anchor's own issue (an anchor-role type, `Epic` in the examples); slices are its
  children. **A single-slice feature has no anchor-type issue**: the lone slice issue is the anchor, carries
  the type label and the Scope line, and its `acceptance` checklist is the DoD.

### Anchor lines

Optional ADF lines in the **anchor's own** description (the Epic, or a single-slice feature's lone issue).
Each names one relation, never mixed with another or with the "is blocked by" issue link.

| Line | Value | Records |
|---|---|---|
| `**Blocked by feature:**` | `<blocker-key>` | the feature this one waits for |
| `**Deploy:**` | `<target>[, <target>]` in the operator's answer order, or `none`; on a shared anchor `**Deploy (<component>):**`, one line per repository | `docs/agents/deployment.md`'s targets |
| `**Repairs:**` | `<original-key>` | the scope anchor of the feature this one repairs; blocks nothing |
| `**Absorbs:**` | `<key>[, <key>]` | every open record the scope absorbed; blocks nothing |
| `**Intent:**` | `<key>[, <key>]` | every intent record a plan of this feature was seeded from; blocks nothing |
| `**Structural:**` | `yes — <reason>` or `no — <reason>` | the plan's structural verdict; every plan writes it, an anchor without it reads as unjudged; blocks nothing |
| `**Recommended tier:**` | `lite — <reason>`, `full — <reason>`, or `none — <reason>`; on a shared anchor `**Recommended tier (<component>):**`, one line per repository | the execution tier the plan's last check advises, or why there is none; every plan writes it; blocks nothing |
| `**Scope:**` | `<type>/<slug>` | the feature's **Scope name**; every plan writes it beside the anchor's type label; blocks nothing |

## Scope anchor

A feature's scope anchor is its root: the issue carrying a type label with no parent, the Epic on a
multi-slice feature and the lone slice issue on a single-slice one. Its `key` is the feature's identity. An
issue of a type no role allows is skipped by every listing below.

- **Recognise one.** An absent `fields.parent` key and a `null` value both mark a root. A root that carries a
  type label is a scope anchor, done or not.
- **Resolve a reference.** A key in any case reads upper-cased, and a slice's parent is `fields.parent.key`
  (**Read a slice**).
- **List the candidates.** The live features: one open-issue listing, `GET <base>/rest/api/3/search/jql`
  with the JQL `project = <PROJ> AND statusCategory != Done` (plus the component clause) and
  `fields=summary,description,status,labels,issuetype,parent,assignee`, paged per **Paging**, so no read per
  issue is made. Keep client-side each issue with no parent that carries a type label and whose
  `issuetype.id` the *Scope anchor* or *Slice* role allows: each is an open scope anchor, named by its `key`,
  its Scope name read through **Read an anchor's scope name**. A bare `docs` label or an `area/api` label is
  no type label, and makes no issue a candidate. A done anchor is a finished feature: a consumer handed its
  `key` reads it with **Read a slice**.
- **Read an anchor's scope name.** The `**Scope:**` line off the anchor's own description, read through
  **Read an anchor line**, which strips a value's enclosing backticks.
- **Recognise an orphaned slice.** Only an issue of a type the *Slice* role allows can be one.
- **List the repair anchors.** `GET <base>/rest/api/3/search/jql` with the JQL `project = <PROJ> AND labels
  = "repair"` (plus the component clause), in every status, and
  `fields=summary,description,status,labels,issuetype`, paged per **Paging**. Each result is a repair's
  scope anchor, done or not, and its description carries its Repairs line (**Read an anchor's Repairs
  line**). A label no issue carries yields an empty list.
- **List the slices beneath it.** The **List feature slices** listing of the allowed slice types.
- **Tell an anchor that is itself a slice.** Its type is one the *Slice* role allows. An anchor-type issue
  never decomposed is no slice.
- **Read an anchor's dependencies.** The `**Blocked by feature:** <key>` line off the anchor's own
  description (`GET <base>/rest/api/3/issue/<key>?fields=description`, or the **List the candidates**
  response), read through **Read an anchor line**, which owns the first-line rule, and every native outside
  blocker on the anchor, each judged on its own.
  - **The native blockers.** The anchor's "is blocked by" links of the **`depends-on` link type**, read
    through **Read a slice** on the anchor. A link whose `inwardIssue.key` is a slice in the feature's listing,
    or on a shared anchor a slice **List an anchor's slices in every repository** holds, names a slice of the
    feature. Every other link is an outside blocker on the anchor, carried with its `key` and weighed through
    **Weigh an outside blocker**. A failed anchor read is a failed read of its blockers. The value guard, **The
    blocker's shape**, and **Its state** below judge the line alone, never a native blocker.
  - **The value guard.** The value is one store reference matching `[A-Z][A-Z0-9_]+-[0-9]+`.
  - **Resolve `<key>`** with `GET <base>/rest/api/3/issue/<key>?fields=labels,summary,status,resolution,parent`.
    A `404` answers both for a deleted issue and for one the token cannot browse, so it is a failed read, and
    so is every other failure.
  - **The blocker's shape.** A record that is no scope anchor is no blocker: it carries the triage or intent
    signal (the `<triage>` or `<intent>` label, or the `[triage] ` or `[intent] ` summary prefix), or a set
    `fields.parent`.
  - **Its state.** The blocker's own status and resolution decide. A blocker that is not done (**Done**)
    leaves the dependency unsatisfied. A done blocker whose `fields.resolution.name` is the *Abandoned
    resolution* was closed as abandoned (**Close as abandoned**). A done blocker with any other resolution
    satisfies it.
- **Read an anchor's deploy line.** The `**Deploy:**` line read through **Read an anchor line**. On a shared
  anchor (**A shared anchor** below), read
  the `**Deploy (<component>):**` line carrying this repository's Repository component and no other. A shared
  anchor with no such line is a missing own line: the call returns that gap, never `none`.
- **Read an anchor's Repairs line.** The `**Repairs:**` line read through **Read an anchor line**, its value
  matching `[A-Z][A-Z0-9_]+-[0-9]+`.
  **Resolve `<key>`** with `GET <base>/rest/api/3/issue/<key>?fields=labels,status,description`: the
  original's state is its own status.
- **Read an anchor's Absorbs line.** The `**Absorbs:**` line read through **Read an anchor line**, each entry
  matching `[A-Z][A-Z0-9_]+-[0-9]+`.
- **Read an anchor's Intent line.** The `**Intent:**` line read through **Read an anchor line**.
- **Read an anchor's recommended tier.** The `**Recommended tier:**` line read through **Read an anchor line**, its value
  `lite`, `full`, or `none`, then ` — ` and the reason. On a shared anchor (**A shared anchor** below), read the
  `**Recommended tier (<component>):**` line carrying this repository's Repository component and no other. No such line,
  or any other value, reads as no recommendation.
- **List the candidates across siblings.** **List the candidates** with the component clause `component in
  ("<own>", "<sibling>"…)` in place of the own-component clause, in its open-issue listing and in every search
  after it: this repository's *Repository component*, then each sibling component the sibling record lists,
  every name escaped per the *Repository component* bullet's JQL rule. Per candidate anchor, **List feature
  slices** with that clause, the anchor's children listed by parent with it, and `components` added to its
  `fields`. A repository whose record says `none`, or that holds no record, makes **List the candidates**
  itself. A failed listing names the sibling record (`docs/agents/issue-tracker.md`'s
  `**Sibling repositories:**` bullet and `issue-tracker.siblings` in the local operator configuration) and
  running the automated workflow's setup again as the remedy. Only the conducting step and the status report
  make this call; every other call keeps the own-component clause, so no other step reads a sibling's slice
  as this repository's own.
- **Ambiguous.** For this verdict, an anchor not done reads as open. Where ambiguous
  anchors sit in different repositories, which the sibling listing can show, the verdict names each anchor by
  its `key` and all of its component names (`fields.components[].name`).

**A shared anchor** holds slices of several repositories, each slice under its own repository's Repository
component. The calls below add **no component clause**, and only a
repository with a *Repository component* configured makes them.

- **List an anchor's slices in every repository.** `GET <base>/rest/api/3/search/jql` with the JQL `project =
  <PROJ> AND parent = "<anchor-key>"` and `fields=summary,status,components,labels,issuetype`, paged per
  **Paging**. Keep the issues whose `issuetype.id` the *Slice* role allows. Each slice reads as its `key`, its
  status (done per **Done**, else open), and its component names (`fields.components[].name`). A slice carrying
  no component, or more than one, stops the caller, naming the slice's `key` and the fix: give it exactly one
  Repository component in Jira. An abandoned child stays in this listing. A failed call is a failed listing, and its caller states what a failure does.
- **Find an anchor in every repository** (an extension in the planning step, the conducting step, and any step
  handed the key of an anchor that holds none of this repository's slices). Read the anchor by its `key` with **Read a
  slice**, no component clause, and keep it only when it has no parent and carries a type label (**Recognise
  one**). Then list its children with `project = <PROJ> AND parent = "<anchor-key>"` and no component clause, with
  `fields=summary,description,status,resolution,labels,issuetype,parent,assignee,components`, paged per **Paging**, and
  leave out each **An abandoned child** of **List feature slices**. Its Scope
  name is read through **Read an anchor's scope name**. A shared anchor is found in each repository this way, by its
  key.
- **Add a repository's component to an anchor.** Build `{ "update": { "components": [{ "add": { "name":
  "<component>" } }] } }` into `$p`, send it with `PUT <base>/rest/api/3/issue/<anchor-key>` per **Transport**,
  then read `GET <base>/rest/api/3/issue/<anchor-key>?fields=components` back: a `fields.components[].name`
  list without `<component>` is a failed write, reported with Jira's answer. An anchor already carrying the
  component needs no write.
- **Tell a shared anchor.** The anchor is shared when **List an anchor's slices in every repository** holds a
  slice whose one component is not this repository's *Repository component*. With no *Repository component*
  configured, no anchor is shared and none of these calls runs.
- **Read a slice's gates.** Read the slice through **Read a slice**, turn its description into text through the
  conversion of a structured body to Markdown, and run the gate check on that text, naming each sibling blocker of the
  slice with that blocker's Repository component from **List an anchor's slices in every repository**. It answers
  `cleared` or `open` with the gate's kind and key per `**Gate:**` line, and then `satisfied` or `unsatisfied`. A slice
  with no `**Gate:**` line is `satisfied`. A failed read, a refusal, or a missing `satisfied` line reads as
  `unsatisfied`, and its caller reads the gates afresh each time it weighs the slice.
- **Write a Gate cleared line.** The conducting step's call for a gate that cleared, made on the gated slice through **Edit an
  issue's body**. The call appends one `paragraph` node (**ADF lines**) holding `**Gate cleared:** base
  <component>` or `**Gate cleared:** release <component> <version>`, `<component>` the producer's Repository component
  and `<version>` matching `[0-9A-Za-z][0-9A-Za-z.+_-]{0,63}`, and replaces a `**Gate cleared:**` paragraph already
  there for the same kind and component, so a gate carries one such line. A base line carries no version. Its
  read-back (**Edit an issue's body**) looks for that line, through the slice's gates read by **Read a slice's
  gates**: a read-back that prints no `cleared` for that gate, or a refusal, is a failed write, reported with the
  output.

## Claim

Only the automated workflow uses this section, and it gives no permission to reassign an issue unasked.

The identifier is a Jira **`accountId`**.

- **Resolve the operator:** `GET <base>/rest/api/3/myself` and take its `accountId`. A configured
  `issue-tracker.assignee` of `"-1"`, Jira's reserved automatic-assignee value, names no person and resolves
  through this call.
- **Read an issue's assignees:** `fields.assignee.accountId`. An anchor's first read takes it from **List the
  candidates**. A later read of it, and every read of another issue, is a fresh `GET
  <base>/rest/api/3/issue/<key>?fields=assignee`. Jira holds at most one assignee, and a `null`
  `fields.assignee` is unassigned.
- **Replace an issue's assignees:** build `{"accountId": "<id>"}` into `$p` and send it with `PUT
  <base>/rest/api/3/issue/<key>/assignee`, per *Transport*, then read `GET
  <base>/rest/api/3/issue/<key>?fields=assignee` back. One assignee replaces the one there. A token without the *Assign Issues* permission is refused with Jira's answer in `$o`.

## Release

Only the automated workflow uses this section, and it gives no permission to release a feature unasked.

The signal is the **release label** from *Configuration* on the scope anchor.

- **Apply** (the step that files the plan, on a release): `PUT <base>/rest/api/3/issue/<key>` with
  `{ "update": { "labels": [{ "add": "<released>" }] } }`. Then read `GET
  <base>/rest/api/3/issue/<key>?fields=labels` back: an anchor without `<released>` is a failed apply,
  reported naming the anchor.
- **Read** (the implementation run, the status report): the anchor's `labels` field from the search that
  found the feature.
- **Remove** (the planning step, on an append the user declines): `PUT <base>/rest/api/3/issue/<key>` with
  `{ "update": { "labels": [{ "remove": "<released>" }] } }`. Removing an absent label is no error.
- An anchor without the label is unreleased, and no status or other label means it.

## Triage record

Only the automated workflow uses this section, and it gives no permission to create, comment on, or close a
record unasked.

On this store it is an ordinary issue in the configured project carrying the **Triage label** and nothing
else: no type label, no ready status or label, no parent, and no
status transition until **Close it**. It carries only absorbs links (**Absorbs link type**), each to an anchor
that absorbed it, and none until a scope absorbs it.

- **Create it:** `POST <base>/rest/api/3/issue` with
  `{ "fields": { "project": {"key":"<PROJ>"}, "summary": "<the finding, one line>",
  "components": [{"name":"<component>"}] (only with a *Repository component* configured; a caller that names
  a sibling repository's component, for a related defect whose fix belongs there,
  passes that one in place of the configured one),
  "issuetype": {"id":"<triage type id>"}, "description": <ADF body: the record's body>,
  "labels": ["<triage>"] } }`, the body the record's body, with the scope anchor's key as its reference. The type is one the *Triage record* role allows, picked by its "use for"
  lines, else the role's default. Omit `assignee`. Read the issue back (`GET
  <base>/rest/api/3/issue/<key>?fields=labels,summary`); one carrying neither the `<triage>` label nor the
  `[triage] ` summary prefix is a failed write, and the created issue moves into the done status with
  **Perform a transition**. The returned `key` is the record's reference.
- **A label-refused create** keeps the same `issuetype` id and `components`, prefixes `summary` with
  `[triage] `, and is reported.
- **List the records:**
  `GET <base>/rest/api/3/search/jql` with the JQL `project = <PROJ> AND (labels = "<triage>" OR
  summary ~ "triage") AND statusCategory != Done` (the component clause follows the parenthesised group)
  and `fields=summary,description,status,labels,issuetype`. Keep a summary-half hit only when
  `fields.summary` starts with `[triage] `, deduplicate on `key`, and keep only the records whose
  `issuetype.id` a role allows.
- **Comment on it:** write the comment text into `$t` with a quoted heredoc
  (`cat > "$t" <<'BODY_TEXT_EOF' … BODY_TEXT_EOF`), convert it into the ADF file `$d` (*REST conventions*),
  build the payload with `jq '{body: .}' < "$d" > "$c"`, then `curl -s --fail-with-body <auth> -X POST --data-binary @- "<base>/rest/api/3/issue/<key>/comment" < "$c" > "$o"`.
- **Read its comments:** `GET <base>/rest/api/3/issue/<key>/comment?orderBy=created&maxResults=100&startAt=<n>`,
  from `startAt=0`, repeated with `startAt` advanced by the number of `comments` returned until `startAt`
  reaches `total` or a page returns none. Each comment's text is its ADF `body`
  converted to Markdown by the automated workflow, and its `created` orders it.
- **Close it:** read it with `GET <base>/rest/api/3/issue/<key>?fields=status`, where a done record is
  already closed, and close it into the done status with **Perform a transition**.

## Intent record

Only the automated workflow uses this section, and it gives no permission to create, comment on, or close a
record unasked.

On this store it is an ordinary issue in the configured project carrying the **Intent label** and nothing
else: no type label, no ready status or label, no Epic type,
no triage signal, no issue link, no parent, and no status transition until **Close it**.

- **Create it:** `POST <base>/rest/api/3/issue` with
  `{ "fields": { "project": {"key":"<PROJ>"}, "summary": "<the intent's heading>",
  "components": [{"name":"<component>"}] (only with a *Repository component* configured),
  "issuetype": {"id":"<triage type id>"}, "description": <ADF body: the whole intent, every section>,
  "labels": ["<intent>"] } }`, the type the *Triage record* role's default, the intent text read from a
  file. Omit `assignee`. Read the issue back (`GET <base>/rest/api/3/issue/<key>?fields=labels,summary`);
  one carrying neither the `<intent>` label nor the `[intent] ` summary prefix is a failed write, and the
  created issue moves into the done status with **Perform a transition**. The returned `key` is the record's
  reference.
- **A label-refused create** keeps the same `issuetype` id and `components`, prefixes `summary` with
  `[intent] `, and is reported.
- **List the records:** `GET <base>/rest/api/3/search/jql` with the JQL `project = <PROJ> AND (labels =
  "<intent>" OR summary ~ "intent") AND statusCategory != Done` (the component clause follows the
  parenthesised group) and `fields=summary,description,status,labels,issuetype`. Keep a summary-half hit
  only when `fields.summary` starts with `[intent] `, deduplicate on `key`, and keep only the records whose
  `issuetype.id` a role allows.
- **Comment on it** and **Close it:** as the triage record's calls above.
- **Read its comments:** as the triage record's call above.

## Untriaged item

Only the automated workflow uses this section, and it gives no permission to triage an issue unasked.

An **Untriaged item** is an open issue of an allowed type (any role) whose `fields.labels` carries no type
label, no `test-applicability` label (`behavior`, `mechanical`, or `docs`), and no
`<triage>` or `<intent>` label, and whose `fields.summary` carries no `[triage] ` or `[intent] ` prefix. A
label such as `area/api` is none of these, so an issue carrying it alone is untriaged. A legacy anchor, an open
issue with no parent that carries a `<type>/<slug>` label and no type label, is reported as legacy, never as
untriaged.

- **List them.** `GET <base>/rest/api/3/search/jql` with the JQL `project = <PROJ> AND statusCategory !=
  Done` (plus the component clause) `ORDER BY created ASC` and `fields=summary,description,labels,created,issuetype`,
  keeping client-side the issues the rule above matches. The order is oldest first.
- **Read its age.** The issue's `fields.created` timestamp.

## Run state

Only the automated workflow uses this section, and it gives no permission to edit an anchor's description unasked.

The snapshot lives in the anchor's own description, beside the DoD checklist, in one section per repository.

- **The own section** starts at the level-2 ADF `heading` node whose text is `Run state`, or `Run state (<component>)`
  with a *Repository component* configured, on a shared and on an unshared anchor alike. The first `codeBlock` node
  between it and the next level-1 or level-2 heading whose text holds the run-state markers is the snapshot. Every other
  section with such a heading belongs to another repository and stays as it is.
- **Write** (once per step, at its end): **Edit an issue's body**, the merge of the snapshot as its producer. The
  producer takes the whole ADF document in `"$b"` and, with a *Repository component* configured, that component. Its
  read-back compares the own section alone: the text of its `codeBlock` in the description read again equals the text of
  that node in `"$f"`. Another repository can have changed its own section in between.
- **Read** (every publish, including run init and adopting a run): `curl -sf <auth>
  "<base>/rest/api/3/issue/<key>?fields=description" > "$r" && jq -je .fields.description < "$r" > "$b"`. The reader
  takes the whole ADF document in `"$b"`, unconverted, and the component as the write does.
- **The size limit.** A description takes about 65,000 characters of text (checked 2027-01-01: 65,409 pass and 65,546
  do not). The specification, the checklist, and the run-state sections of all repositories share them. Jira refuses an
  edit over the limit with a `400` whose answer in `"$o"` holds `CONTENT_LIMIT_EXCEEDED`, and the description stays as it
  was. That is a failed write, reported with Jira's answer.

## Definition of Done ticks (fill in at setup)

Only the automated workflow uses this section, and it gives no permission to tick a criterion unasked.

This store ticks the anchor's own checklist.

**ADF node shape unverified.** The edit below relies on the **text** of a checklist line: a `paragraph`
node, at any depth, a list item included, where the line starts the paragraph or follows a `hardBreak` and
begins `[ ] <criterion>` or `[x] <criterion>`. Where the description has a `Definition of Done` heading, the
edit reads that section alone. A `taskItem` node holds its text without a paragraph, so no line in one
matches. Verify the shape against your instance's stored description, and report a live shape that differs.

- **Set a criterion to its judged state:** write the criterion text and the note each to their own file
  through a quoted heredoc (`<<'BODY_TEXT_EOF'`), named as **Transport** states. Then edit the anchor
  description through **Edit an issue's body**. The producer is the tick's edit of the whole ADF
  description: it runs once on `"$b"` with the match and note files, the verdict `met`, `not-met`,
  `ceiling`, or `accepted`, and the path of this repository's checkout. It changes the targeted line's
  box and note and leaves every other node as it was, so cards, mentions, and marks survive. On no
  matching line, or on several, it prints nothing and fails, so the gate stops the edit. Its read-back
  takes the paragraph the producer changed from `"$f"` and looks for its joined text (**A checklist
  line is read across all its text nodes**) among the read-back's paragraphs, joined the same way.
- **With a *Repository component* configured** the producer matches by criterion text and tag, so a sibling
  repository's line with the same text is never edited. Write the line's tag as the run's local Definition of
  Done carries it, empty for an untagged line, to its own file too. The producer also takes that tag file and
  this repository's component, which also names the own section of `## Run state`. With the component given, a plain `scope` or `docs` tag in the
  local Definition of Done matches its own `scope (<component>)` or `docs (<component>)` line on the anchor.
- **A criterion's tag renders as the issue `key`** (`<PROJ>-<n>`, for example `PROJ-12`), several as
  `<PROJ>-<n>, <PROJ>-<m>`, never bracketed. A `scope` tag stays `scope`, and a `docs` tag `docs`, in their
  qualified forms `scope (<component>)` and `docs (<component>)` too.

## Status workflow (fill in at setup)

Only the automated workflow uses this section, and it gives no permission to move or close an issue unasked.

The implementation run transitions each issue at every lifecycle point. Record the status name each
lifecycle point maps to:

| Canonical | Jira status |
|---|---|
| `todo` | `<Draft>` (the create status; a later move when the create status differs) |
| `in-progress` | `<In Progress>` |
| `in-review` | `<In Review / Testing>` |
| `blocked` | `<Blocked>` (or nearest) |
| `merged` | `<Done>` |

- **Perform a transition** (to the status the map names for a lifecycle point): read the issue's status with `GET
  <base>/rest/api/3/issue/<key>?fields=status` and its transitions with `GET
  <base>/rest/api/3/issue/<key>/transitions`.
  - **Already there.** An issue whose status name is the mapped status needs no call.
  - **One match.** Exactly one entry of `transitions[]` whose `to.name` is the mapped status: `POST
    <base>/rest/api/3/issue/<key>/transitions` with `{ "transition": {"id":"<that id>"} }` (plus the
    **Done** resolution for `merged`).
  - **None, or several.** No entry, or two or more, whose `to.name` is the mapped status is a **failed
    transition**: report it naming the issue, the mapped status, and every `to.name` on offer, and make no
    call. A failed read of the transitions is a failed transition too.
  - A slice's, an anchor's, and a plain issue's `merged` move runs through **Close an issue**. A triage or intent record's
    **Close it**, and an intent record's failed-write close, perform the `merged` move directly, never
    through **Close an issue**, which strips a ready label such a record does not carry.
- **Close an issue:** the status marker is the *Ready
  status/label* where it is a label, removed with one `PUT <base>/rest/api/3/issue/<key>` and
  `{ "update": { "labels": [{ "remove": "<ready>" }] } }`. Removing a label the issue lacks is no error. The
  read-back is `GET <base>/rest/api/3/issue/<key>?fields=labels`. The close is the `merged` transition.
- **Close as abandoned:** read it with `GET
  <base>/rest/api/3/issue/<key>?fields=status,labels`; a done record needs nothing more. Otherwise remove the
  *Ready status/label* as **Close an issue** does, then perform the `merged` transition with `"fields":
  {"resolution": {"name": "<Abandoned resolution>"}}` in the transition body: the *Abandoned resolution* is
  the abandoned signal.
- A slice reaches `merged` at its merge. The **anchor** moves to *In Progress* when the run starts and to
  *Done* only through the wrap-up step. A single-slice feature's lone issue moves to *In Progress* at
  the start, stays there through its merge, and moves to *Done* once, at wrap-up.
- A status Jira lacks (no separate *In Review* or *Blocked*) maps to the nearest one, with the collapse
  noted here.

## When a skill says "load slices from the store"

Only the automated workflow uses this section, and it gives no permission to start work on a slice unasked.

The anchor's children are JQL-searched (**List feature slices**), each read with **Read a slice**, and each
slice's blockers taken from its "is blocked by" links of the **`depends-on` link type**.

- **A sibling blocker.** On a shared anchor (**Tell a shared anchor**), an "is blocked by" link of the
  **`depends-on` link type** to an issue outside this repository's listing that **List an anchor's slices in
  every repository** holds is a **sibling blocker**. Carry it with its `key`, and read its status and `resolution`
  through **Read a slice**: a done status (**Done**) whose `fields.resolution.name` is not the *Abandoned resolution*
  satisfies it. A blocker closed as abandoned never satisfies it, and a done blocker carrying no resolution does. A sibling
  blocker the gated slice's `**Gate:**` line names is satisfied by **Read a slice's gates** alone, never by Done.
- **The feature's own anchor.** It is the target of an "is blocked by" link of the **`depends-on` link type**
  whose `inwardIssue.key` is the anchor's own `key`.
- **An outside blocker.** Any other "is blocked by" link of the **`depends-on` link type** whose `inwardIssue.key`
  names no slice in the feature's listing, and on a shared anchor no sibling slice, is an **outside blocker**,
  in this project or another. Carry it with its `key`, which names its project.
- **Weigh an outside blocker.** **Read a slice** with its `key`, each time a consumer weighs the slice. The
  verdict is `satisfied`, `open`, `abandoned`, or `unreadable`:
  - **Done** (**Done**) → `abandoned` when `fields.resolution.name` is the *Abandoned resolution*. Otherwise
    `satisfied`, a done blocker carrying no resolution included.
  - **Not done** → `open`.
  - **Unreadable** → a `404`, which answers both for a deleted issue and for one the login cannot see, any
    other failure, or a response whose `key` differs from the linked `key` (a moved issue): `unreadable`,
    reported naming the key and the read that failed. This store reports no deletion apart from that `404`, so
    no deleted blocker satisfies the wait.
  - **No pull request.** A Jira issue link names an issue, never a pull request, so no outside blocker here is
    one.
- **The close-reason limit.** Only the *Abandoned resolution* reads as abandoned, so an issue done with another
  resolution, a won't-fix one included, satisfies the wait.
