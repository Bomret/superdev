# Slice store: GitHub Issues

Slices live as GitHub issues in `Bomret/superdev`, one slice per issue.
Every host call goes through the `gh` CLI, authenticated through its own login (`gh auth status`): a
subcommand where one performs the operation, `gh api` where none does. This document holds the calls
every command makes. The calls that file planned work live in `docs/agents/issue-tracker-plan.md`.

## Configuration

- **Owner and repo:** `Bomret`, `superdev`.
- **Login:** the `gh` login for `github.com`, never stored. No token env var, header, or raw HTTP call
  (curl) appears in this document.
- **Type label:** `type:<type>` (for example `type:fix`). One fixed label per **change type**, the
  Conventional Commits type of the work. The scope anchor alone carries it, beside its `**Scope:**` line,
  and it marks the anchor as planned work. Slices carry none: they hang under the anchor as its sub-issues.
  `/superdev:plan` creates a missing one through **Create a missing label**. Nothing deletes it or strips it
  from its issue, so a feature leaves no label to delete when it closes. A feature is named by its
  scope anchor's `#<n>`, open or finished.
- **Repair label:** `repair`, the fixed label a repair's scope anchor carries beside its Repairs line.
  Nothing deletes it, so **List the repair anchors** finds a closed repair by that label alone.
- **Triage label:** `triage`, the label a triage record carries, and the only label it carries.
- **Intent label:** `intent`, the label an intent record carries, and the only label it carries.
- **Tooling:** `gh` CLI 2.94.0 or later, the release that added `--parent`, `--add-sub-issue`, the
  blocked-by flags, and the `parent` and `blockedBy` JSON fields.

## Field mapping (slice to GitHub)

- `id` maps to the issue **number** (`#<n>`). The run ledger records the slice-id to `#<n>` mapping.
- `title` maps to the issue title, `spec` to the issue body's `## What to build` section, and `acceptance` to
  the `- [ ]` checklist of its `## Acceptance` section.
- `test-applicability` maps to a label: `behavior`, `mechanical`, or `docs`.
- `depends-on` maps to a native **`blocked_by` relationship**, one per blocker. The epic link is the
  sub-issue relation, a different relation from blocking. No `**Depends on:**` body line is written or
  read.
- **Anchor lines** (each optional) are body lines in the **anchor's own** body, the epic on a multi-slice
  feature, the lone slice issue on a single-slice one. They are never written as native relations. Each
  names one relation, never confused with another anchor line, the native `blocked_by` relationship, or
  the sub-issue relation:
  - `**Blocked by feature:** #<n>`, the anchor dependency: another feature's scope anchor.
  - `**Deploy:** <target>[, <target>]` or `**Deploy:** none`: `docs/agents/deployment.md`'s targets.
  - `**Repairs:** #<n>`: the scope anchor of the feature this one repairs. It blocks nothing.
  - `**Absorbs:** #<n>[, #<n>]`: every open record the scope absorbed. It blocks nothing.
  - `**Intent:** #<n>[, #<n>]`: every intent record a plan of this feature was seeded from. It blocks
    nothing.
  - `**Structural:** yes — <reason>` or `**Structural:** no — <reason>`: the plan's structural verdict. Every
    plan writes it, an anchor without it reads as unjudged, and it blocks nothing.
  - `**Recommended tier:** <lite|full|none> — <reason>`: the execution tier the plan's last readiness check
    advises, or `none` with why there is none. Every plan writes it, and it blocks nothing.
  - `**Scope:** <type>/<slug>`: the feature's **Scope name**. Every plan writes it beside the anchor's type label, and it blocks nothing.
- The global DoD maps to an **epic** issue (label `epic`) whose body holds the DoD checklist. Slices
  reference the epic (`#<epic>`) and are its **sub-issues**. A single-slice feature has no epic: its lone
  issue has no parent, is the anchor, carries the type label and the Scope line, and its `acceptance`
  checklist is the DoD.
- `status` maps to the open or closed state plus a status label (*Status workflow* below).

## gh conventions

- **Login.** Every `gh issue` and `gh label` call passes `--repo Bomret/superdev`, and every `gh api` path
  names `repos/Bomret/superdev`, so no call depends on the remote `gh` infers.
- **Read every list to the end.** `gh issue list` and `gh label list` page internally only up to their
  `--limit`, and drop the rest without a word. A list call whose result holds exactly as many entries as
  its `--limit` may be cut short: run it again with the limit doubled, until a result holds fewer entries
  than the limit. Every `--limit 1000` call in this document follows this rule.
- **Labels are addressed by name.** `--label`, `--add-label`, and `--remove-label` each take a
  comma-separated list of names.
- **Create a missing label:** read `gh label list --repo Bomret/superdev --limit 1000 --json name`, and
  when the name is absent, run `gh label create "<name>" --repo Bomret/superdev --color "<color>"`. A
  refusal naming the label as existing means the label is there.
- **No label to delete.** This store groups a feature by parent and carries no per-feature label, so a
  finished or abandoned feature leaves no label behind, and this document defines no label delete.
- **Read every label write back.** After an issue create and after every label add or remove, run
  `gh issue view <n> --repo Bomret/superdev --json labels` and compare its label names with the requested
  set. A mismatch is reported to the operator and stops that write. **Close an issue** below reports a
  mismatch and still closes.
- **List feature slices:** the scope anchor's children, `gh api --paginate
  "repos/Bomret/superdev/issues/<anchor>/sub_issues?per_page=100"`, which pages to the end and returns every
  child, closed ones included. Read each child with **Read a slice** for its slice fields.
  - **Another repository's child.** A child whose `repository_url` differs from the anchor's own, both taken
    from the store's responses, is reported, naming its repository and number, and is no slice.
  - **A lone anchor.** An anchor with no child that carries a `test-applicability` label is its own lone
    slice: read it with **Read a slice**.
  - **An abandoned child.** A child whose `state_reason` is `not_planned` (**Close as abandoned**) is no slice.
  - **The sub-issue cap.** GitHub holds at most 100 sub-issues under one parent, so a feature holds at most
    100 slices (`docs/agents/issue-tracker-plan.md`'s plan calls refuse more before any create).
- **Read a slice:** `gh issue view <n> --repo Bomret/superdev --json
  number,state,title,body,labels,assignees,url,parent,blockedBy`. Its `parent` field is the record's parent
  anchor, null for a root.
- **A blocker list cut short is a failed read.** The CLI fetches at most 50 `blockedBy` nodes per issue
  and does not page them. A `blockedBy` value whose `totalCount` exceeds the number of its `nodes` is a
  failed read: stop the command, naming the issue. No call reads `subIssues`.
- **Edit an issue's body:** read the current body into a file, build the new body into a file, and edit
  by path only when every step succeeded: `gh issue view <n> --repo Bomret/superdev --json body > "$r" &&
  jq -je .body "$r" > "$b" && <producer> < "$b" > "$f" && [ -s "$f" ] && gh issue edit <n> --repo
  Bomret/superdev --body-file "$f"`. `<producer>` builds the new body from `"$b"`,
  the current body the chain read. The step that calls this rule says what its producer changes.
  Name each file with `mktemp`. A failed read, a response without a `body` field, a failed producer,
  or an empty result stops the chain before the edit, and the body stays as it was. Every body edit
  goes through this rule. Stdin from a pipe is never an edit's body source: GitHub takes empty input
  as a new, empty body.
- **Set labels and status:** `gh issue edit <n> --repo Bomret/superdev --add-label "<labels>"
  --remove-label "<labels>"`, read back (above), and **Close an issue** (below) to close.
- **Close an issue:** read it with `gh issue view <n> --repo Bomret/superdev --json labels`. Remove each of
  `ready`, `in-progress`, `in-review`, and `blocked` its `labels` carry with `gh issue edit <n> --repo
  Bomret/superdev --remove-label "<names>"`. The read-back is the same `gh issue view` call, and the labels it
  keeps are the type label, `epic`, `repair`, the test-applicability label, and `released`. Then close it with `gh issue
  close <n> --repo Bomret/superdev --reason completed`. A bare `gh issue close <n>` leaves the status label on
  the closed issue.
- **Close as abandoned:** read it with `gh issue view <n> --repo Bomret/superdev --json state`; a `state` of
  `CLOSED` needs nothing more. Otherwise strip its status labels as **Close an issue** does, then close it with
  `gh issue close <n> --repo Bomret/superdev --reason "not planned"`: that reason is the abandoned signal.

## Degrade when no gh login

No `gh` on the path, or no authenticated `gh` login for `github.com` (`gh auth status` fails): stop the
step and print the exact `gh` command it would have run. Never fall back to a token or a raw HTTP call
(curl).

## Scope anchor

A feature's scope anchor is its root: the issue carrying a type label
with no sub-issue parent. On a multi-slice feature that is the `epic` issue. On a single-slice feature it is
the lone slice. Its `#<n>` is the feature's identity.

- **Recognise one.** An issue's parent is the `parent` field `gh issue list --json parent` and **Read a slice**
  return, and a `null` `parent` marks a root. A root that carries a type label is a scope anchor.
- **List the candidates.** The live features: one open-issue listing, `gh issue list --repo Bomret/superdev
  --state open --limit 1000 --json number,title,body,labels,assignees,url,parent`, which returns issues only,
  read to its end (*gh conventions*), so no read per issue is made. Keep each issue that carries a type label
  and has no parent: each is an open scope anchor, named by its `#<n>`, its Scope name read off the
  `**Scope:**` line in its body. A bare `docs` label or an `area/api` label is no type label, and makes no issue a
  candidate. A closed anchor is a finished feature: a consumer handed its `#<n>` reads it with **Read a
  slice**, and its `state` says it is closed.
- **List the repair anchors.** `gh issue list --repo Bomret/superdev --label repair --state all --limit
  1000 --json number,state,title,body,labels`, which returns issues only, read to its end. Each result is
  a repair's scope anchor, open or closed, and its body carries its Repairs line (**Read an anchor's
  Repairs line**). No label of that name reads as an empty list.
- **Read an anchor's dependencies.** The `**Blocked by feature:** #<n>` line off the anchor's own body, and
  every native outside blocker on the anchor, each judged on its own.
  - **The native blockers.** The anchor's own `blockedBy.nodes`, from **Read a slice**, after the cut-short
    check (*gh conventions*). A node whose `url` matches a slice beneath the anchor is discarded and reported,
    naming its repository and number. Every other node is weighed through **Weigh an outside blocker** (*When a
    skill says "load slices from the store"*). The value guard, **The blocker's shape**, and **Its state** below
    judge the line alone, never a native blocker.
  - **The value guard.** The value is one store reference: `#` followed by digits alone.
  - **Resolve `#<n>`** with `gh api -i repos/Bomret/superdev/issues/<n>`, reading the HTTP status line. A
    `410` means the issue was deleted: no such anchor exists, and the dependency is satisfied. A response
    whose `url` names a repository other than `Bomret/superdev` is a moved issue, whose redirect `gh api`
    followed: a failed read. Every other failure, a `404` included, is a failed read.
  - **The blocker's shape.** A response carrying a `pull_request` key is a pull request, and a record that is
    no scope anchor (it carries the `triage` or `intent` label, or **Read a slice** returns a non-null
    `parent`) is no blocker.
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

- **Resolve the operator:** `gh api user --jq .login`.
- **Read an issue's assignees:** the `assignees[].login` values on the issue. A command's first read of an
  anchor may take them from the issue **List the candidates** already returned. Every later read of the same
  anchor in one command is a fresh **Read a slice**, so it sees an assignee set after the listing. Every read
  of another issue is a fresh **Read a slice** too. An empty `assignees` array is unassigned.
- **Replace an issue's assignees:** write `{"assignees": ["<login>"]}` to a `mktemp` file and send it with
  `gh api -X PATCH repos/Bomret/superdev/issues/<n> --input "$f"`. The array replaces the whole set. Then read
  the issue back with **Read a slice**: an `assignees` list that is not exactly that login is a dropped write.
  GitHub drops an assignee change silently when the login lacks push access, and answers `422` for a login it
  cannot assign.

## Release

Only the automated workflow uses this section, and it gives no permission to release a feature unasked.

The signal is the label **`released`** on the scope anchor. It is not the
`ready` label, which the dispatch swaps to `in-progress`.

- **Apply** (`/superdev:plan` or the setup of an inline run, on a release): `gh issue edit <n>
  --repo Bomret/superdev --add-label released`, then read it back (*gh conventions*).
- **Read** (`/superdev:implement`, `/superdev:status`): the anchor's own `labels`, which the listing or
  **Read a slice** that found the anchor already returned. No extra call.
- **Remove** (`/superdev:plan`, on an append the user declines): `gh issue edit <n> --repo
  Bomret/superdev --remove-label released`. An anchor that does not carry the label is already in the
  wanted state.
- An anchor without the label is unreleased, and no other label means it.

## Triage record

Only the automated workflow uses this section, and it gives no permission to create, comment on, or close a
record unasked.

On this store it is an ordinary issue carrying the label **`triage`** and nothing else: no type label, no
`ready` label, and no sub-issue link.

- **Create it:** run **Create a missing label** for `triage` (color `ededed`), then
  `gh issue create --repo Bomret/superdev --title "$title" --body-file - --label triage`, with no
  `--assignee`, the record's body on stdin, and `title` (the finding, one line) set from a quoted heredoc
  (`title=$(cat <<'TITLE_TEXT_EOF' … TITLE_TEXT_EOF)`). Read the label back (*gh conventions*): an issue that
  lacks `triage` is a failed write, and closes with `gh issue close <n> --repo Bomret/superdev --reason "not
  planned"`. The created `<n>` is the record's reference.
- **List the records:** `gh issue list --repo Bomret/superdev --label triage --state open --limit 1000
  --json number,title,body`. Each result is the whole record. No label of that name reads as an empty list.
- **Comment on it:** write the comment text to a file from a quoted heredoc
  (`cat > "$c" <<'BODY_TEXT_EOF' … BODY_TEXT_EOF`), then `gh issue comment <n> --repo Bomret/superdev
  --body-file "$c"`.
- **Read its comments:** `gh api --paginate "repos/Bomret/superdev/issues/<n>/comments?per_page=100"`, which
  pages to the end. Each comment's `body` is its text, and its `created_at` orders it.
- **Close it:** read the record with `gh issue view <n> --repo Bomret/superdev --json state`, where a `state`
  of `CLOSED` is already closed, and close it with `gh issue close <n> --repo Bomret/superdev --reason
  completed`.

## Intent record

Only the automated workflow uses this section, and it gives no permission to create, comment on, or close a
record unasked.

On this store it is an ordinary issue carrying the label **`intent`** and nothing else: no type label, no
status label, no `epic` label, and no triage label.

- **Create it:** run **Create a missing label** for `intent` (color `c2e0c6`), then
  `gh issue create --repo Bomret/superdev --title "$title" --body-file "$f" --label intent`, with no
  `--assignee`, `title` (the intent's heading) set from a quoted heredoc, and the whole intent, every
  section, in the file `$f`. Read the label back (*gh conventions*): an issue that lacks `intent` is a failed
  write, and closes with `gh issue close <n> --repo Bomret/superdev --reason "not planned"`. The created
  `<n>` is the record's reference.
- **List the records:** `gh issue list --repo Bomret/superdev --label intent --state open --limit 1000
  --json number,title,body`. No label of that name reads as an empty list.
- **Comment on it** and **Close it:** as the triage record's calls above.
- **Read its comments:** as the triage record's call above.

## Untriaged item

Only the automated workflow uses this section, and it gives no permission to triage an issue unasked.

An **Untriaged item** is an open issue whose `labels` array carries no type label, no
`test-applicability` label (`behavior`, `mechanical`, or `docs`), no `triage` label, and no `intent` label. A
label such as `area/api` is none of these, so an issue carrying it alone is untriaged. A legacy anchor,
an open issue with no parent that carries a `<type>/<slug>` label and no type label, is reported as legacy, never as untriaged.

- **List them.** `gh issue list --repo Bomret/superdev --state open --search "sort:created-asc" --limit
  1000 --json number,title,labels,createdAt`, keeping the issues the rule above matches. The order is
  oldest first.
- **Read its age.** The issue's own `createdAt` field.

## Run state

Only the automated workflow uses this section, and it gives no permission to edit an anchor's body unasked.

The snapshot lives in the anchor's own body, beside the DoD checklist.

- **Write** (once per command, at its end): the anchor body with the `## Run state` section folded in, through
  **Edit an issue's body**, the merge of the snapshot as its producer. Its read-back looks for the
  `## Run state` section the fold wrote.
- **Read** (every publish, including run init and adopting a run): `gh issue view <n> --repo
  Bomret/superdev --json body`, the `body` taken out with `jq -je .body`.

## Definition of Done ticks

Only the automated workflow uses this section, and it gives no permission to tick a criterion unasked.

The checklist lives in the anchor's own body, and a tick lands the same way whether or not this store
carries a snapshot.

- **This checkout's script.** Ticking a criterion and rewriting tags run this checkout's own
  `node plugin/scripts/scope.js`, in place of the installed plugin's `scripts/scope.js`.
- **Tick a criterion:** write the criterion text and the judgment's note each to their own file, through
  a quoted heredoc (`<<'BODY_TEXT_EOF'`), never as a shell-interpolated argument. Then edit the anchor body
  through **Edit an issue's body**, its producer the tick's one-line edit with the verdict `met`, `not-met`,
  `ceiling`, or `accepted`, reading the markdown body file on stdin. On no matching line the producer prints
  nothing and fails, so the gate stops the edit. Its read-back looks for the judged line as the producer
  wrote it.
- **A criterion's tag renders as `#<n>`** (the slice issue's number), several as `#<n>, #<m>`. A `scope`
  tag stays `scope`, and a `docs` tag `docs`.

## Status workflow

Only the automated workflow uses this section, and it gives no permission to move or close an issue unasked.

GitHub carries open and closed states plus labels, and no custom states. `/superdev:implement` moves each
issue at every lifecycle point:

| Canonical | GitHub state | How |
|---|---|---|
| `todo` | open + label `ready` | on create |
| `in-progress` | open + label `in-progress` | swap `ready` to `in-progress` on dispatch |
| `in-review` | open + label `in-review` | swap label when per-slice review starts (behavior only) |
| `blocked` | open + label `blocked` | swap label while stuck |
| `merged` (done) | **closed**, no status label | **Close an issue** (*gh conventions*) after merge |

The **epic** takes the label `in-progress` when the run starts and stays open through every slice merge.
`/superdev:wrap-up` closes it. A **single-slice feature has no epic**: its lone issue keeps the `in-progress`
label through the merge, and closes once, when `/superdev:wrap-up` runs. Every label swap is read back.

## When a skill says "load slices from the store"

Only the automated workflow uses this section, and it gives no permission to start work on a slice unasked.

Read the scope anchor, list its children (**List feature slices**), and read each with **Read a slice**. Each
slice's blockers come from its `blockedBy.nodes`, after the cut-short check (*gh conventions*). Match each
node's `url` (owner, repository, and number) against the slice set's issue URLs, never the bare `number`. A
node that matches a slice becomes that slice's `depends-on`. The read carries no close reason, so each outside
blocker takes one read of its own, **Weigh an outside blocker** below, each time a consumer weighs the slice.

- **An outside blocker.** A node whose `url` matches neither a slice nor the anchor is an **outside
  blocker**: a same-numbered issue in another repository, a bug to fix first, or another feature's issue.
  Keep it with its owner, repository, and number, parsed from its `url`, and its `url`.
- **Weigh an outside blocker.** `gh api -i repos/<owner>/<repo>/issues/<n>`, the three values parsed from the
  node's `url`, reading the HTTP status line. The verdict is `satisfied`, `open`, `abandoned`, or
  `unreadable`:
  - **`410`** → the issue was deleted: `satisfied`.
  - **A pull request** (the response carries a `pull_request` key) → `satisfied` only once
    `pull_request.merged_at` is not `null`. Otherwise `open`, closed unmerged included.
  - **Closed, an issue** → `state_reason` `not_planned` is `abandoned` (**Close as abandoned**). Any other
    `state_reason`, `completed` and `duplicate` included, is `satisfied`.
  - **Open** → `open`.
  - **Unreadable** → a `404`, any other failure, a response whose `html_url` differs from the node's `url`
    (a moved issue, whose redirect `gh api` followed; a blocker in another repository is no moved issue), or
    a response with no `html_url` or no `repository_url`: `unreadable`, reported naming the blocker and the
    read that failed.
  - **The close-reason limit.** Any close other than `not_planned` satisfies the wait, a close by hand as
    won't-fix through `completed` included.

## Seed deviations

- Seed deviation: the REST path and the token env var (*Configuration*, *REST conventions*, *Tooling*, "Read a slice's blockers", and the `/parent` reads of `## Scope anchor`) — this repository reaches GitHub through the `gh` CLI and its own login only, reading blockers and parents from the `blockedBy` and `parent` JSON fields, a feature's children from one `gh api --paginate .../sub_issues` listing, and each outside blocker's close reason from one `gh api repos/<owner>/<repo>/issues/<n>` read of its own (2026-12-17)
- Kept section: Degrade when no gh login — kept by the operator (2026-12-29)
