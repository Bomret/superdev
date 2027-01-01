---
name: publish-kb
description: Put a scope's staged knowledge-base pages on the configured backend. The only path from superdev to a remote knowledge base; run it once the feature has reached its readers.
argument-hint: "[<anchor reference> | <scope>  (empty = the only scope with staged pages)]"
---

# superdev publish-kb

## Role and terms

Applies to every start. You send a scope's **staged pages**, the knowledge-base pages `/superdev:document` writes instead of sending them, through the script, the only path from superdev to a remote knowledge-base backend and the owner of every mechanical rule of a publish. You dispatch one subagent, `superdev:doc-reader`, and only on a staleness stop (§2). You invoke the script, put to the operator the questions only a human can answer, and relay what it reports.

- **The script**: `node "${CLAUDE_PLUGIN_ROOT}/scripts/publish-kb.js"`.
- **A human stop**: one of the refusals in §2, the only ones you answer by asking the operator.
- **A staleness stop**: the script's refusal because the base moved past the scope's **Merge stamp**, or because it could not compare the stamp with the base. The **Merge stamp** is a file beside the scope's staged pages. It records the commit the scope's merge landed as on the base.
- **`parent-section`**: an ATX heading of the parent, a line opened by `#`; a setext heading is not read.
- **`sub_url`**: an optional key a `find` template may emit (the backend command contract).
- **The local operator configuration**: `.superdev/info.json` in the main working tree. A `knowledge-base.` key stands under its `knowledge-base` section. Name the file when you relay a reason that names this configuration, a refusal's or a staged page's.

**Cited store rules.** Applies to every store rule cited by its bold name. Resolve it as `${CLAUDE_PLUGIN_ROOT}/references/plan-contract.md`'s `## Cited store rules` states.

**Cited sections.** Applies to every cited `## <heading>` section of a document. Read it with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" section <path>` and the heading on stdin through a quoted heredoc. A repository document an older seed wrote can lack a cited heading, and `section` then refuses: find the cited call by its bold name in that document, and name `/superdev:setup` in the run's report, whose re-run offers the missing section.

## No unattended run

Applies to every start. This command takes no `--unattended` flag. The human stops in §2 are unconditional, never a default an automation caller can skip.

## 1. Invoke the script

Applies to every start. Run the script with `--scope <slug>` when `$ARGUMENTS` names a scope, and with no flags at all otherwise.

**The scope argument.** Applies to a given argument, before the script's first call. A value that names a directory under the main working tree's `.superdev/kb-pending/` is a scope slug, and so is any value that is no store reference. A store reference resolves to its feature's slug per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an anchor reference`, whose stop ends this command before the script runs.

```
node "${CLAUDE_PLUGIN_ROOT}/scripts/publish-kb.js" [--scope <slug>]
```

**Fetch the base first.** Applies before the first call of the script. Read the remote with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" config remote` and the base with `config base`, an `absent` base reading as `main`. A `<base>` with a remote's prefix takes `${CLAUDE_PLUGIN_ROOT}/references/scope-branch.md`'s **A remote's prefix**, here and in the base ref below. Where the remote reads a name, run `git fetch <remote> refs/heads/<base>` in the main working tree, so the script counts against the current base. An `absent` remote fetches nothing. A failed fetch goes into the report, and the script decides from what the checkout holds.

## 2. The human stops

**Flags follow a refusal.** Applies to every invocation of the script. Add a `--scope` that `$ARGUMENTS` did not name, `--allow-unmerged`, or `--allow-stale`, only after the script has refused for that flag's reason and the operator has answered. The first call never carries `--allow-unmerged` or `--allow-stale`.

**More than one pending scope.** Applies when no `--scope` was given and the script exits nonzero listing every pending scope with its page count on stderr. Relay that list and ask which one to publish, per `${CLAUDE_PLUGIN_ROOT}/references/question-form.md`, without guessing. Once the operator answers, re-invoke the script with `--scope <the chosen slug>`.

**An unmerged scope.** Applies when the refusal ends with `— nothing published (pass --allow-unmerged to publish anyway)`. The script publishes a scope whose run root is gone or whose ledger reads `shipped` or `closed`, and refuses this way for a run root whose ledger stands at a stage below `shipped`, is missing, carries no `**Stage:**` line, or reads a stage outside the stage vocabulary. Ask once per `question-form.md`, naming exactly what the script read.

- **A stage below `shipped`** → offer `/superdev:ship <scope>` first, the step that records the merge, and `--allow-unmerged` as the alternative.
- **`--allow-unmerged` confirmed** by an unambiguous yes (`question-form.md`'s **An acting question**) → re-invoke the same command with `--allow-unmerged` added.
- **Declined**, or any other reply → publish nothing, delete nothing, and report that.

**A stale scope.** Applies when the refusal ends with `nothing published, every page kept (pass --allow-stale to publish anyway)` and opens with `<ref> holds <n> commits past the merge stamp` (`1 commit past` for one commit) or with `could not check`. The script keeps every page staged. Read `${CLAUDE_PLUGIN_ROOT}/references/dispatch-sizing.md`, and dispatch `superdev:doc-reader`, sized by it, as a **publish-time dispatch**, handing it:

- the staged page paths of the scope: every `.md` file under `.superdev/kb-pending/<scope>/` in the main working tree whose frontmatter `action` is not `delete`
- the base ref, `refs/remotes/<remote>/<base>` where a remote is configured and `refs/heads/<base>` otherwise, with the values §1 read
- the commit list the refusal printed, or the `could not check` reason it printed

The reader grounds each page's claims against the code at that ref, read through git, and carries no commit range and no write. Relay each finding with its page and line, and each `not checked:` line of the report. A reader with no finding says so, and you relay that. Then ask the operator once, per `question-form.md`:

- **Publish anyway**, picked by an unambiguous yes (its **An acting question**) → re-invoke the same command with `--allow-stale` added.
- **Keep the pages staged**, or any other reply → publish nothing, delete nothing, and report that the operator corrects the staged pages by hand and re-runs `/superdev:publish-kb`. A re-run reaches the same stop, because the base is still past the stamp: dispatch the reader again over the corrected pages and ask once more.
- **A denied `doc-reader`** → relay the refusal's reason, say the pages went unread, and ask the same question.

## 3. Every other refusal

Applies to every refusal outside §2. Relay the script's stderr reason and stop, asking nothing back.

- No knowledge-base configuration, or a `local`/`none` backend — nothing to publish.
- `docs/agents/knowledge-base.md` carries no `## Commands` section — relay the refusal and its `/superdev:setup` pointer.
- A run root or ledger the script cannot read, a dangling symlink on the run root's path included — the refusal names the read error and ends with `— nothing published` alone, and `--allow-unmerged` does not lift it.
- An unresolvable `--scope`, an unresolvable staging root, or any other reason the script names.

## 4. Report

**The success report.** Applies when the script succeeds. It prints on stdout the scope, the backend it reached, every page published, every page removed, and every page left staged with its reason, plus an `unmerged:` line when §2's unmerged stop was confirmed. An upsert whose body opens with an HTML element stays staged, because staged bodies are markdown. Relay that report as the result.

**A page left staged for its hash.** Applies to a page left staged for carrying no recorded `live-hash` and no `created-by-publish` marker, or for a recorded hash that no longer matches the live page. Relay the reason and take no other action: re-running `/superdev:document` re-reads the live page and re-stages it with a fresh hash.

**The create marker.** Applies to a page carrying the `created-by-publish` marker. With no recorded `live-hash`, it is the script's retry of a create a killed run landed, and publishes as an update. A recorded `live-hash` is checked regardless of the marker.

**Parent links.** Applies to a knowledge base whose configuration declares `- **Hierarchy:** links`. The script links each published page into its parent's live body and unlinks a staged `delete` from its parent, per the cases below. A `not linked` or `not unlinked` page keeps its staged file, and the next publish after the fix retries it; relay every `not linked:` and `not unlinked:` line with its reason and fix, and every `link kept in parent` line as printed. These two lines report a page whose parent link could not be written. A page whose own upsert, patch, or delete call failed reports `left staged: <title> — <reason>` under every hierarchy.

| Case | Outcome |
|------|---------|
| `{sub_url}` in the `parent-link` target, live parent lacks the link | replaced with the `sub_url` the backend's `find` returns for the landed page |
| `{sub_url}` placeholder, parent already links the page | no fill needed |
| `{sub_url}` placeholder, `find` emits no `sub_url`, or one with a character outside letters, digits, and `-._~!$&'*+,;=%/:@?#` | not linked |
| `parent-link` with no placeholder | written as staged |
| a page that could not be linked | `not linked: <title> — <reason> — fix: <fix>` |
| an upsert that landed but was not linked | its `live-hash` is set to the body the script sent, so the retry checks the live page before it writes |
| a staged `delete` naming a parent | removes the page's own list-item link from the staged `parent-section` of that parent |
| that parent gone, or its body empty or only whitespace | holds no link, so the delete clears |
| a `delete` naming a parent but no `parent-section` | refused before any backend call |
| a `delete` whose parent could not be edited, or whose section the parent lacks or repeats | `not unlinked: <title> — <reason> — fix: <fix>` |
| a link to the page on any other line, or on a list item with a nested item, a continuation line, a lazy continuation line, or fenced code | stays in the parent: `link kept in parent "<parent>": <line>` |

**No publish.** Applies when nothing was staged, or the operator declined at §2. Say that in one line. Report no success that did not happen.
