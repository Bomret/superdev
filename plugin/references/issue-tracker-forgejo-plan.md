# Slice store plan writes: Forgejo / Codeberg Issues

The calls `/superdev:plan` makes on Forgejo / Codeberg Issues and no other command makes: creating a plan's
issues, writing the anchor lines, and extending a feature. `/superdev:setup` writes this seed to
`docs/agents/issue-tracker-plan.md`, filled in with the values of `docs/agents/issue-tracker.md`, whose
calls and *tea conventions* (**Edit an issue's body**, **Read a slice**, **Create a missing label**, label
ids, **Read every label write back**) this document uses.

## Plan-only fields

- **Parked questions**, **Non-goals**, and **Epic visuals** (all optional) ↔ `## Parked questions`,
  `## Non-goals`, and `## Slice graph`/`## Touch map` sections in the epic issue body, the same body-text
  pattern as `acceptance` (`plan-contract.md`'s `### The plan-only fields`). Forgejo renders mermaid in
  issue bodies.

## Creating issues

- **Labels exist first.** Before adding a label to an issue, resolve its id from the paged label listing,
  read to its end (*tea conventions*, **Read every listing to its end**), running **Create a missing label** for a name the listing lacks.
- **Create an issue:** `tea issues create -t "$title" --description-file - -a <assignee>`, the
  specification and acceptance checklist on stdin. Set `title` first from a quoted heredoc
  (`title=$(cat <<'SUPERDEV_TEXT_EOF' … SUPERDEV_TEXT_EOF)`), so a backtick or `$(` in it stays literal.
  Omit `-a` when the assignee resolves to `none`, and pass no `-L`. Capture the new issue's `<n>` from the
  URL `tea` prints, which ends in `/issues/<n>`, as the slice's `id`. Then add its labels by id and read
  them back. A slice or epic create whose read-back lacks a requested label is reported once per run, and
  the plan continues, as a create's empty `labels` is on GitHub. *tea conventions* **Read every label write
  back** keeps its rule for every other label write.
- **Record a dependency (`depends-on`):** the path issue `<index>` is the blocked slice, and the body names
  its blocker as an `IssueMeta` (Forgejo `modules/structs/issue.go`, checked 2026-11-22: `owner`, `repo`,
  and `index` as a number). Build it with `jq -n --arg o "<owner>" --arg r "<repo>" --argjson i <blocker>
  '{owner: $o, repo: $r, index: $i}' > "$c"`, then send
  `tea api -i -X POST '/repos/{owner}/{repo}/issues/<index>/dependencies' -d @"$c"` and read the HTTP
  status from stderr. `201` records the edge.
  - **Any other status** → read the repository's setting with `tea api '/repos/{owner}/{repo}'` and take
    `internal_tracker.enable_issue_dependencies` (Forgejo `modules/structs/repo.go`, checked 2026-11-22).
    Only a value of `false` is positive evidence that the unit is disabled: then append a `**Depends on:**
    #<blocker>` line to the blocked issue's body through **Edit an issue's body**. A slice with several
    blockers takes all of its `**Depends on:**` lines in one edit, never one edit per edge, so no two edits
    of one body race in the parallel step. The read-back looks for every line the edit appended, and a
    missing line is a failed edge, handled as the next bullet states.
  - **Every other case** (the setting reads `true`, is absent, or cannot be read; a 404 also means a missing
    or unreadable blocker or no write permission) → a failed dependency write (`plan-contract.md`'s
    `### The dependency write`), with no `**Depends on:**` line written in its place.
- **Parallel-safe creation order:** the epic (slices reference `#<epic>`), then the slices, then the labels
  and the `depends-on` writes once every `<n>` is known (`plan-contract.md`'s `### Writing slices`).

## Anchor lines

Each is a body edit of the anchor issue's own body through **Edit an issue's body**, never the native
dependencies endpoint, written as `plan-contract.md`'s `### Writing anchor lines` states.

- **Record an anchor dependency:** append `**Blocked by feature:** #<blocker-anchor>`.
- **Record the deploy line:** `**Deploy:** <target>[, <target>]` (in the operator's answer order) or
  `**Deploy:** none`.
- **Record the Repairs line:** append `**Repairs:** #<original-anchor>`. Then run **Create a missing label**
  for `repair` (color `#d93f0b`), add it to the repair's anchor by id (*tea conventions*), and read it back
  (`plan-contract.md`'s `### The repair label`): this store's **List the repair anchors** cannot find that
  repair once its feature label is gone.
- **Record the Absorbs line:** `**Absorbs:** #<n>[, #<n>]` (every absorbed record's reference).
- **Record the Intent line:** `**Intent:** #<n>[, #<n>]` (every seeding intent record's reference).
- **Record the Structural line:** `**Structural:** yes — <reason>` or `**Structural:** no — <reason>` (the
  plan's structural verdict).

## Absorbed records

**Connect an absorbed record:** post a comment on the record through the store document's triage record
**Comment on it** call, its text from a quoted heredoc (`<<'SUPERDEV_TEXT_EOF'`). The text names the scope
anchor as `#<anchor>` and its Scope name, and names no pull-request URL. No native link is written: Forgejo offers no relation between
issues besides a dependency, and a dependency would make the record block the anchor.

## Assignee

Operator configuration, not a slice field (`assignee.md` → *Assignee*). The identifier is a Forgejo
**login**, read from `.superdev/info.json` under `issue-tracker.assignee`, and applied to the **epic and
every slice** in `tea issues create`'s `-a` (`assignee.md`'s `### Applied at creation`).

```json
{
  "issue-tracker": { "assignee": "<login>" }
}
```

- `tea issues create -a` takes a comma-separated list: pass the single configured login as `-a <login>`.
- **No file, no `issue-tracker` key, or no `assignee`** `assignee.md`'s `### Resolving the assignee`.
- **`"assignee": "none"`** → omit `-a` entirely (`assignee.md`'s `### Resolving the assignee`).
- **A login that does not exist or is not a collaborator rejects the whole create**: `422 Assignee does
  not exist` or `422 canBeAssigned` (`ErrUserDoesNotHaveAccessToRepo`). Retry that one create with `-a`
  omitted (`assignee.md`'s `### A bad assignee never costs the run its issues`).
- **A token without issue-write access silently drops the assignment**: the create succeeds, but
  `tea issues <index> -o json` shows `assignees` empty. Read it back after the create (`assignee.md`'s
  `### A bad assignee never costs the run its issues`).

## Definition of Done tags

The controller rewrites each slice-id tag into `#<n>`, in the same parallel step as **Record a
dependency**, through **Edit an issue's body** with the producer
`node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" dod-tags --map-file <path>`, the map file holding one
`<id> #<n>` pair per slice (`plan-contract.md`'s `### The tag rewrite`).

## Append mode

`/superdev:plan` can extend a feature that already has issues (`plan-authoring.md` → *Append mode*).

- **Create only new records; never edit, close, or delete a merged slice.** `plan-authoring.md`'s
  `### Merged slices are immutable`.
- **Create the epic first when none exists.** A feature whose lone issue carries the feature label with no
  `epic`-labelled sibling has no epic yet. Every new slice issue references the epic (`#<epic>`), and this
  store links no parent. The feature label stays on every issue, and the lone issue carries no Scope line,
  so its moving lines are the other anchor lines. The lone issue loses `repair` through *tea conventions*
  **Add or remove a label by id**, read back. Each criterion copied from the lone slice's `acceptance` takes
  its `#<n>` as its tag (`plan-authoring.md`'s `### Extending a single-slice feature creates the epic first`).
- **Amend the epic's own body, the one sanctioned edit.** `plan-authoring.md`'s `### The one sanctioned amend`.

The issue index is the slice's `id` (`plan-authoring.md`'s `### Ids are never reused or renumbered`).

## When a skill says "write slices to the store"

Write the slices as `plan-contract.md`'s `### Writing slices` states: this store writes no parent link, and the
dependency is **Record a dependency**.
