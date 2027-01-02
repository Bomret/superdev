# Slice store: GitHub Issues

Slices live as GitHub issues, one slice per issue. Use the GitHub REST API, or the `gh` CLI where it is
installed and authenticated. This document holds the calls every step makes. The calls that file planned work,
creating issues and writing anchor lines, live in `docs/agents/issue-tracker-plan.md`.

## Configuration (fill in at setup)

- **Owner / repo:** `<owner>` / `<repo>`.
- **Auth:** API token in env var `<GH_TOKEN>` (record the name, never the value). Headers:
  `Authorization: Bearer $<GH_TOKEN>`, `Accept: application/vnd.github+json`,
  `X-GitHub-Api-Version: 2022-11-28`. Base URL `https://api.github.com` (a GitHub Enterprise Server host
  uses `https://<host>/api/v3`).
- **Type label:** `<type-prefix><type>` (e.g. `type:fix`), `<type-prefix>` default `type:`. One fixed label
  per **change type**, the Conventional Commits type of the work. The scope anchor alone carries it, beside
  its `**Scope:**` line, and it marks the anchor as planned work. Slices carry none: they hang under the
  anchor as its sub-issues. The planning step creates a missing one through **Create a missing label**.
  Nothing deletes it or strips it from its issue, so a feature leaves no label to delete when it closes. A
  feature is named by its scope anchor's `#<n>`, open or finished.
- **Repair label:** `repair`, the fixed label a repair's scope anchor carries beside its Repairs line.
  Nothing deletes it, so **List the repair anchors** finds a closed repair by that label alone.
- **Triage label:** `<triage>`, the label a **triage record** carries, and the only label it carries.
  Default `triage`.
- **Intent label:** `<intent>`, the label an **intent record** carries, and the only label it carries.
  Default `intent`.
- **Tooling:** `<rest>` or `<gh CLI>`.

## Field mapping (slice → GitHub)

- `id` ↔ the issue **`number`** (`#<n>`). The run ledger records the slice-id ↔ `#<n>` mapping.
- `title` ↔ issue title. `spec` ↔ the issue body's `## What to build` section. `acceptance` ↔ the `- [ ]`
  checklist of its `## Acceptance` section.
- `test-applicability` ↔ a label: `behavior` | `mechanical` | `docs`.
- `depends-on` ↔ a native **`blocked_by` dependency**, one per blocker. Sub-issues model the epic
  relation, a different relation from blocking.
- **Anchor lines** (each optional) ↔ body lines in the **anchor's own** body, the epic on a multi-slice
  feature, the lone slice on a single-slice one. Each names one relation, never confused with another
  anchor line, the native `blocked_by` relation, or sub-issue parenting:
  - `**Blocked by feature:** #<n>`, the anchor dependency: another feature's scope anchor.
  - `**Deploy:** <target>[, <target>]` or `**Deploy:** none`: `docs/agents/deployment.md`'s targets.
  - `**Repairs:** #<n>`: the scope anchor of the feature this one repairs. It blocks nothing.
  - `**Absorbs:** #<n>[, #<n>]`: every open record the scope absorbed. It blocks nothing.
  - `**Intent:** #<n>[, #<n>]`: every intent record a plan of this feature was seeded from. It blocks nothing.
  - `**Structural:** yes — <reason>` or `**Structural:** no — <reason>`: the plan's structural verdict. Every plan
    writes it, an anchor without it reads as unjudged, and it blocks nothing.
  - `**Recommended tier:** <lite|full|none> — <reason>`: the execution tier the plan's last check advises, or `none`
    with why there is none. Every plan writes it, and it blocks nothing.
  - `**Scope:** <type>/<slug>`: the feature's **Scope name**. Every plan writes it beside the anchor's type
    label, and it blocks nothing.
- Global DoD ↔ an **epic** issue (label `epic`) whose body holds the DoD checklist. Slices reference the
  epic (`#<epic>`) and are its **sub-issues**. A single-slice feature has **no epic**: the lone slice is the
  anchor, carries the type label and the Scope line, and its `acceptance` checklist is the DoD.
- `status` ↔ open/closed plus a status label (*Status workflow* below).

## REST conventions

- **Every list is read to the end.** The issue endpoints **return
  pull requests as well as issues** (skip any result carrying a `pull_request` key) and **paginate at 30 per page
  unless the call passes `per_page`**: each call pages to the end at the `per_page` it passes (under the `gh` CLI,
  `gh api --paginate`).
- **List feature slices:** the scope anchor's children,
  `GET /repos/<owner>/<repo>/issues/<anchor-number>/sub_issues?per_page=100`, paged to the end. It returns every
  child, closed ones included.
  - **Another repository's child.** A child whose `repository_url` differs from the anchor's own
    `repository_url`, both taken from the store's responses, is reported, naming its repository and number,
    and is no slice.
  - **A lone anchor.** An anchor with no child that carries a `test-applicability` label is its own lone
    slice: read it with **Read a slice**.
  - **An abandoned child.** A child whose `state_reason` is `not_planned` (**Close as abandoned**) is no slice.
  - **The sub-issue cap.** GitHub holds at most 100 sub-issues under one parent, so a feature holds at most
    100 slices (`docs/agents/issue-tracker-plan.md`'s plan calls refuse more before any create).
- **Read a slice:** `GET /repos/<owner>/<repo>/issues/<number>`. A record's parent anchor is the answer of
  `GET /repos/<owner>/<repo>/issues/<number>/parent` (**Recognise one**).
- **Read a slice's blockers:** `GET /repos/<owner>/<repo>/issues/<number>/dependencies/blocked_by?per_page=100`,
  paged to the end. Identify each returned issue by its repository and number: match its `url`, the
  API URL naming owner, repository, and number, against the `url` of each slice beneath the feature's
  anchor as **List feature slices** returned them, and map a match to that slice's id. Take both URLs from
  the store's own responses, and never assemble one from the configured owner, repo, or base URL, a GHES
  `https://<host>/api/v3` base included. Never match by the bare `number`: a blocker in another repository
  can share a slice's number. Under the `gh` CLI, both reads go through `gh api`, so both sides carry the
  API `url`; `gh issue list --json url` returns the web URL and is no side of this comparison.
  - **An outside blocker.** A blocker whose `url` matches neither a slice beneath the anchor nor the anchor
    is an **outside blocker**. Keep it with its repository and number, both parsed from its `url`, and its
    `url`.
  - **Weigh an outside blocker.** `GET <url>`, the listed `url` itself, read with its HTTP status (under the
    `gh` CLI, `gh api -i <url>`), each time a consumer weighs the slice. The verdict is `satisfied`, `open`,
    `abandoned`, or `unreadable`:
    - **`410`** → the store reports it deleted: `satisfied`.
    - **Closed, an issue** → `state_reason` `not_planned` is `abandoned` (**Close as abandoned**). Any
      other `state_reason`, `completed` and `duplicate` included, is `satisfied`.
    - **A pull request** (the response carries a `pull_request` key) → `satisfied` only once
      `pull_request.merged_at` is not `null`. Otherwise `open`, closed unmerged included.
    - **Open** → `open`.
    - **Unreadable** → a `404`, any other failure, a response whose `url` differs from the listed `url` (a
      moved issue, whose redirect the read followed; a blocker in another repository is no moved issue),
      or a response with no `html_url` or no `repository_url`: `unreadable`, reported naming the
      blocker and the read that failed.
  - **The close-reason limit.** `state_reason` is GitHub's own field, so any close other than
    `not_planned` satisfies the wait, a close by hand as won't-fix through `completed` included.
- **Edit an issue's body:** read the current body into a file, build the new body into a file, wrap it
  into the request payload as a file, and send the edit by path only when every step succeeded:
  `gh api repos/<owner>/<repo>/issues/<number> > "$r" && jq -je .body "$r" > "$b" && <producer> < "$b" >
  "$f" && [ -s "$f" ] && jq -n --rawfile body "$f" '{body: $body}' > "$p" && gh api -X PATCH
  repos/<owner>/<repo>/issues/<number> --input "$p"`. Over plain REST, the same chain sends the payload
  file as the `PATCH` request body (`--data @"$p"`). A producer's stdout is never spliced into the payload
  inline: GitHub takes an empty `body` as a new, empty body.
- **Set labels / status:** `POST .../issues/<number>/labels` (add), `PUT .../issues/<number>/labels`
  (replace), and **Close an issue** to close.
- **Close an issue:** read it with `GET
  /repos/<owner>/<repo>/issues/<number>`. Remove each of `ready`, `in-progress`, `in-review`, and `blocked`
  its `labels` carry, by name, with `DELETE /repos/<owner>/<repo>/issues/<number>/labels/<name>`; a `404`
  there means the label is already gone. The read-back is the same `GET`, and the labels it keeps are the
  type label, `epic`, the test-applicability label, and `released`. Then close it with `PATCH
  /repos/<owner>/<repo>/issues/<number>` and `{ "state": "closed", "state_reason": "completed" }`. A bare
  close `PATCH` leaves the status label on the closed issue.
- **Close as abandoned:** read it with `GET
  /repos/<owner>/<repo>/issues/<number>`; a `state` of `closed` needs nothing more. Otherwise strip its
  status labels as **Close an issue** does, then close it with `PATCH /repos/<owner>/<repo>/issues/<number>`
  and `{ "state": "closed", "state_reason": "not_planned" }`: `state_reason` `not_planned` is the abandoned
  signal.
- **Create a missing label:** read `GET /repos/<owner>/<repo>/labels` (paginated), and when the name is
  absent create it with `POST /repos/<owner>/<repo>/labels` (`{ "name": "<name>", "color": "<color>" }`).
  A `422` reporting the name as `already_exists` means the label is there.
- **No label to delete.** This store groups a feature by parent and carries no per-feature label, so a
  finished or abandoned feature leaves no label behind, and this document defines no label delete.

## Scope anchor

A feature's scope anchor is its root: the issue carrying a type label with no sub-issue parent. On a
multi-slice feature that is the `epic` issue. On a single-slice feature it is the lone slice. Its `#<n>` is
the feature's identity.

- **Recognise one.** An issue's parent is its `parent_issue_url` field on every issue object the REST API
  returns, and an absent or `null` `parent_issue_url` marks a root (under the `gh` CLI, `gh issue list --json
  parent` and `gh issue view --json parent` return it as `parent`). Where a response is no issue object,
  `GET /repos/<owner>/<repo>/issues/<number>/parent` returns `200` with the parent for a slice, and `404`
  when the issue has none. A root that carries a type label is a scope anchor.
- **List the candidates.** The live features: one open-issue listing,
  `GET /repos/<owner>/<repo>/issues?state=open&per_page=100`, pull requests skipped, paged to the end, which
  returns each issue's parent beside its labels, so no read per issue is made. Keep each issue that carries a
  type label and has no parent: each is an open scope anchor, named by its `#<n>`, its Scope name read off the
  `**Scope:**` line in its body. A bare `docs` label or an `area/api` label is no type label, and makes no
  issue a candidate. A closed anchor is a finished feature: a consumer handed its `#<n>` reads it with **Read
  a slice**, and its `state` says it is closed.
- **List the repair anchors.** `GET /repos/<owner>/<repo>/issues?labels=repair&state=all&per_page=100`, pull requests
  skipped, paged to the end. Each result is a repair's scope anchor, open or closed, and its body carries
  its Repairs line (**Read an anchor's Repairs line**). A label never created yields an empty list.
- **Read an anchor's dependencies.** The `**Blocked by feature:** #<n>` line off the anchor's own body, and
  every native outside blocker on the anchor, each judged on its own.
  - **The native blockers.** **Read a slice's blockers** applied to the anchor, every page, a blocker matched
    to a slice beneath the anchor by its `url`, and every other one weighed through **Weigh an outside
    blocker**. The value guard, **The blocker's shape**, and **Its state** below judge the line alone, never a
    native blocker.
  - **The value guard.** The value is one store reference: `#` followed by digits alone.
  - **Resolve `#<n>`** with **Read a slice**. A `410` means the issue was deleted: no such anchor exists, and
    the dependency is satisfied. A `301`, or a response whose `url` names a repository other than the
    configured one (a transferred issue, whose redirect the client followed), is a moved issue: a failed
    read. Every other failure, a `404` included, is a failed read.
  - **The blocker's shape.** A response carrying a `pull_request` key is a pull request, and a record that is
    no scope anchor (it carries the `<triage>` or `<intent>` label, or it has a parent) is no
    blocker.
  - **Its state.** The blocker's own `state` and `state_reason` decide. An open blocker leaves the dependency
    unsatisfied. A blocker closed with `state_reason` `not_planned` was closed as abandoned (**Close as
    abandoned**). A close for any other reason, `completed` and `duplicate` included, satisfies it.
- **Read an anchor's Repairs line.** The `**Repairs:**` line off the anchor's own body, its value `#`
  followed by digits alone, resolved with **Read a slice**.
- **Read an anchor's recommended tier.** The first `**Recommended tier:**` line off the anchor's own body, its value
  `lite`, `full`, or `none`, then ` — ` and the reason. No such line, or any other value, reads as no recommendation.

## Claim

Only the automated workflow uses this section, and it gives no permission to reassign an issue unasked.

The identifier is a GitHub **login**.

- **Resolve the operator:** `GET /user` and take its `login`.
- **Read an issue's assignees:** the `assignees[].login` values on the issue object, an empty array for an
  unassigned issue. An anchor's first read takes them from **List the candidates**. A later read of it, and
  every read of another issue, is a fresh **Read a slice**.
- **Replace an issue's assignees:** write `{ "assignees": ["<login>"] }` to a file and send it with
  `PATCH /repos/<owner>/<repo>/issues/<number>` (`gh api -X PATCH repos/<owner>/<repo>/issues/<number> --input
  "$f"`), then read the `assignees` array back with **Read a slice**.
  GitHub drops an assignee change silently when the token lacks push access, and answers `422` for a login it
  cannot assign.

## Release

Only the automated workflow uses this section, and it gives no permission to release a feature unasked.

The signal is the label **`released`** on the scope anchor. It is not the `ready` label, which the dispatch
swaps to `in-progress`.

- **Apply** (the step that files the plan, on a release):
  `POST /repos/<owner>/<repo>/issues/<number>/labels` with `{ "labels": ["released"] }`. Read the labels
  back from that call's response, the anchor's whole label set: one without `released` is a failed apply,
  reported naming the anchor.
- **Read** (the implementation run, the status report): the anchor's own `labels` array, which the listing
  that found the anchor already returned. No extra call.
- **Remove** (the planning step, on an append the user declines):
  `DELETE /repos/<owner>/<repo>/issues/<number>/labels/released`. A `404` there is the wanted state.
- An anchor without the label is unreleased, and no other label means it.

## Triage record

Only the automated workflow uses this section, and it gives no permission to create, comment on, or close a
record unasked.

On this store it is an ordinary issue carrying the **Triage label** and nothing else: no type label, no
`ready` label, and no sub-issue link.

- **Create it:** run **Create a missing label** for `<triage>` (color `ededed`), then
  `POST /repos/<owner>/<repo>/issues` with `{ "title": "<the finding, one line>", "body": "<the record's
  body>", "labels": ["<triage>"] }`, with no `assignees`. Read the created issue's `labels` back: one that
  lacks `<triage>` is a failed write, and the created issue closes with `PATCH`
  `{ "state": "closed", "state_reason": "not_planned" }`. The returned `number` is the record's reference.
- **List the records:** `GET /repos/<owner>/<repo>/issues?labels=<triage>&state=open`, pull requests
  skipped, paged to the end, each result's `number`, `title`, and `body` the record.
- **Comment on it:** set the comment text from a quoted heredoc
  (`t=$(cat <<'BODY_TEXT_EOF' … BODY_TEXT_EOF)`), build the payload with
  `jq -n --arg b "$t" '{body: $b}' > "$c"`, then
  `gh api -X POST repos/<owner>/<repo>/issues/<number>/comments --input "$c"` (over plain REST, the same
  file as the `POST` request body, `--data @"$c"`).
- **Read its comments:** `GET /repos/<owner>/<repo>/issues/<number>/comments?per_page=100`, paged to the
  end. Each comment's `body` is its text, and its `created_at` orders it.
- **Close it:** read it with **Read a slice**, where a `state` of `closed` is already closed, and close it with
  `PATCH /repos/<owner>/<repo>/issues/<number>` `{ "state": "closed", "state_reason": "completed" }`.

## Intent record

Only the automated workflow uses this section, and it gives no permission to create, comment on, or close a
record unasked.

On this store it is an ordinary issue carrying the **Intent label** and nothing else: no type label, no
status label, no `epic` label, and no triage label.

- **Create it:** run **Create a missing label** for `<intent>` (color `c2e0c6`). Write the payload to a
  file from a quoted heredoc: `jq -n --rawfile b "$f" --arg t "$title" '{title: $t, body: $b, labels:
  ["<intent>"]}' > "$c"`, with the whole intent, every section, in `$f` and the intent's heading in
  `title`, then `gh api -X POST repos/<owner>/<repo>/issues --input "$c"`, with no `assignees`. Read the
  created issue's `labels` back: one that lacks `<intent>` is a failed write, and the created issue closes with
  `PATCH` `{ "state": "closed", "state_reason": "not_planned" }`. The returned `number` is the record's
  reference.
- **List the records:** `GET /repos/<owner>/<repo>/issues?labels=<intent>&state=open`, pull requests
  skipped, paged to the end.
- **Comment on it** and **Close it:** as the triage record's calls above.
- **Read its comments:** as the triage record's call above.

## Untriaged item

Only the automated workflow uses this section, and it gives no permission to triage an issue unasked.

An **Untriaged item** is an open issue whose `labels` array carries no type label, no `test-applicability`
label (`behavior`, `mechanical`, or `docs`), no `<triage>` label, and no `<intent>` label. A label such as `area/api` is none of these, so an issue carrying it alone is untriaged. A legacy
anchor, an open issue with no parent that carries a `<type>/<slug>` label and no type label, is reported as
legacy, never as untriaged.

- **List them.** `GET /repos/<owner>/<repo>/issues?state=open&sort=created&direction=asc`, pull requests
  skipped, paged to the end, keeping the issues the rule above matches. The order is oldest first.
- **Read its age.** The issue's own `created_at` field.

## Run state

Only the automated workflow uses this section, and it gives no permission to edit an anchor's body unasked.

The snapshot lives in the anchor's own body, beside the DoD checklist.

- **Write** (once per step, at its end): the anchor body with the `## Run state` section folded in, through
  **Edit an issue's body**, the merge of the snapshot as its producer. Its read-back looks for the
  `## Run state` section the fold wrote.
- **Read** (every publish, including run init and adopting a run): **Read a slice**, the body taken out
  with `jq -je .body`.

## Definition of Done ticks

Only the automated workflow uses this section, and it gives no permission to tick a criterion unasked.

The checklist lives in the anchor's own body, and a tick lands the same way whether or not this store
carries a snapshot.

- **Tick a criterion:** write the criterion text and the judgment's note each to their own file, through
  a quoted heredoc (`<<'BODY_TEXT_EOF'`), never as a shell-interpolated argument. Then edit the anchor
  body through **Edit an issue's body**, its producer the tick's one-line edit with the verdict `met`,
  `not-met`, `ceiling`, or `accepted`, reading the markdown body file on stdin. On no matching line the
  producer prints nothing and fails, so the gate stops the edit. Its read-back looks for the judged line as
  the producer wrote it.
- **A criterion's tag renders as `#<number>`** (the slice issue's `number`), several as
  `#<number>, #<number>`. A `scope` tag stays `scope`, and a `docs` tag `docs`.

## Status workflow (GitHub has open/closed + labels — no custom states)

Only the automated workflow uses this section, and it gives no permission to move or close an issue unasked.

The implementation run moves each issue at every lifecycle point:

| Canonical | GitHub state | How |
|---|---|---|
| `todo` | open + label `ready` | on create |
| `in-progress` | open + label `in-progress` | swap `ready`→`in-progress` on dispatch |
| `in-review` | open + label `in-review` | swap label when per-slice review starts (behavior only) |
| `blocked` | open + label `blocked` | swap label while stuck |
| `merged` (done) | **closed**, no status label | **Close an issue** after merge |

The **epic** takes the label `in-progress` when the run starts and stays open through every slice merge.
The wrap-up step closes it. A **single-slice feature has no epic**: its lone issue keeps the `in-progress`
label through the merge, and closes once, when the wrap-up step runs.

## When a skill says "load slices from the store"

Only the automated workflow uses this section, and it gives no permission to start work on a slice unasked.

The slices are listed through **List feature slices**, each read with **Read a slice**, and each slice's
blockers read through **Read a slice's blockers** and weighed through **Weigh an outside blocker**.
