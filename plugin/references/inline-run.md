# Inline run

**The inline run.** Applies to `/superdev:brainstorm` and `/superdev:plan` after an unambiguous yes to `inline-offramp.md`'s **The handover question**. Follow the sections in order. The setup files the ticket, puts the finished work on a scope branch, and starts `/superdev:implement` on it.

**The values.** Applies to every section. `inline-offramp.md`'s values hold here too, `<content>`, `<left-out>`, and `<ignored>` included. Every path is absolute.

- `<scope-branch>`: the draft's Scope name, `<type>/<slug>`.
- `<run-root>`: the path on the `root` line of **Open the run**.
- `<patch>`: a new file in a directory `mktemp -d` made.
- `<start>`: the scopetree's full commit right after **Open the run**, `git -C <run-root>/scopetree rev-parse HEAD`.
- `<anchor>`: the reference the slice store gave the ticket.

## 1. The scope branch

**The work still reads as shown.** Applies first. Run `inline-offramp.md`'s **The listing** and **The content** again with a new `<index>`.

- **Another tree id, or a `<left-out>` file the question did not name** → the work changed while the question waited. Open no run, and go back to `inline-offramp.md`'s `## 5. The closing checks`.
- **A command of either fails** → open no run, and take `## 4. A stop before the ticket` with git's output as the cause. Undo nothing.

**Open the run.** Applies once the work reads as shown. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" open <scope-branch> --base <base> --remote <remote> --session ${CLAUDE_SESSION_ID}`, with `<base>` and `<remote>` as `${CLAUDE_PLUGIN_ROOT}/skills/plan/SKILL.md` §2's **Opening the run** takes them. Act on the first line it prints.

- **`cut` or `reused`** → go on.
- **`existing`, a stop, or a failed call** → the name belongs to earlier work or to another session. Take `## 4. A stop before the ticket`, and undo nothing.

**Carry the work.** Applies once the run is open. The patch holds the changes since `<cut>` alone, so no commit of the operator's own branch comes along.

```sh
git -C <tree> diff-tree -r -p --binary --full-index --no-ext-diff <cut> <content> > <patch>
git -C <run-root>/scopetree apply --index --whitespace=nowarn <patch>
```

- **A command that fails** → take `## 4. A stop before the ticket`, and name each file git reported as the conflict.

## 2. The ticket and the commit

**File the ticket.** Applies once the patch applied. Create the draft as one slice that is its own anchor, through the plan document's calls, as plan §6's **The records**, **The wording**, and **Anchor-only lines** state for a single slice. Apply no release signal yet.

- **The Absorbs line** → every record the question named as absorbed.
- **The Intent line** → every open intent record of `<claimed>`, whether or not it closes.
- **The recommended tier line** → `none`, with the reason that no readiness check read the finished work.
- **The create fails** → take `## 4. A stop before the ticket`.
- **The write of an anchor line or a label fails** → go on through **Write the ledger**, then take `## 5. A stop after the ticket`.

**Commit the work.** Applies once the ticket stands. Write the message to `<run-root>/commit-message` by `commit-messages.md`, with `<anchor>` as the store reference and the line of its `## A completed slice's line`. That line names the slice id of **Write the ledger** and `<start>`.

```sh
git -C <run-root>/scopetree commit -F <run-root>/commit-message
```

- **Git refuses the commit** → keep the message file and take `## 5. A stop after the ticket`.
- **Git records the commit** → delete the message file and `<patch>`.

**Write the ledger.** Applies once the commit stands. Run `scope.js init <scope-branch> planned` as plan §6's **The ledger** states, with `<anchor>` and its one slice at `todo`.

- **A failed write** → report it and go on. Implement writes the ledger from the store.

## 3. The records and the start

**Settle the records.** Applies once the ledger step is done. Act by the verdicts the question stated, and ask nothing again. Take each item that exists, in this order.

1. **Each absorbed record** → plan §6's **Connecting absorbed records**.
2. **Each open intent record of `<claimed>`, and a local intent file the plan was seeded from** → plan §6's **Settling the seeded intent**, its comment with the `Planned:` line included.
3. **Each plain issue that stays open** → one comment through the store document's `## Triage record` **Comment on it** call. It names `<anchor>` and what is left, worded as `neutral-text.md`'s `## The rule` states.
4. **The intent file, the drafts, and the design sketch** → items 2 to 4 of `inline-offramp.md`'s **The disposal**.

- **An item that fails** → report it once with the call that finishes it, and go on.

**Apply the release signal.** Applies after the records. Apply it to `<anchor>` through the store document's `## Release` section, because the yes was the release decision.

- **A failed write** → report it once with the call that finishes it, and go on. Implement then asks before it builds.

**Remove the inline worktree.** Applies when the commit changes every path `<patch>` changes: `git -C <run-root>/scopetree diff-tree -r --name-only <start> HEAD` lists each path `git -C <main> diff-tree -r --name-only <cut> <content>` lists. Run these commands.

```sh
git -C <main> worktree remove --force <tree>
git -C <main> branch -D <branch>
```

- **A listing fails, a path is missing from the commit, or `<left-out>` holds a file** → run neither command. Name the failure, the path, or the file, and both commands for later.
- **A command fails** → report it once with the command that finishes it, and go on.

**Start implement.** Applies last. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" step clear --root <run-root>` and `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" prerun remove --session ${CLAUDE_SESSION_ID}`. Tell the operator `<anchor>`, `<scope-branch>`, and everything an item above reported. Then call the Skill tool with `superdev:implement` and `<anchor>` as its argument. `response-shapes.md`'s **The start of an inline run** states what follows.

## 4. A stop before the ticket

**The undo.** Applies to a stop after **Open the run** printed `cut` or `reused` and before the ticket stands. Run these commands in this order.

```sh
git -C <main> worktree remove --force <run-root>/scopetree
git -C <main> branch -D <scope-branch>
node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" discard --root <run-root>
```

- **A command that fails** → report it with its output and the commands that remain.

**The exit before the ticket.** Applies to every stop of this section. `<tree>`, `<branch>`, each record, and each draft stay as they are: run no item of **The disposal**. Close with `inline-offramp.md`'s **The report**, with the cause of the stop as the reason the chain could not take the work.

## 5. A stop after the ticket

**Keep the run.** Applies to every stop once the ticket stands. Undo nothing, apply no release signal, and settle no record. `<tree>`, `<branch>`, and each draft stay. Run the `step clear` of **Start implement**.

**The exit after the ticket.** Applies to every stop of this section. Close per `response-shapes.md`'s `## The inline exit`, **A setup that stopped after the ticket**, with these items.

- `<anchor>`, `<scope-branch>`, and what stopped the setup.
- **A refused commit** → git's own output, that the changes are staged in the scopetree, and the commit command of **Commit the work** with the kept message file.
- **A missing anchor line or label** → the exact call that writes it.
- What remains: each item of **Settle the records** and the release signal, each with its call.
- The two commands of **Remove the inline worktree**, for when the scope branch holds the work.
