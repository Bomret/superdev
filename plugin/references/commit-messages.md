# Commit messages

Applies to every writer of a commit, a merge commit, or a pull-request title superdev makes in a repository: an agent
body, a skill, or a reference that commits, merges, or titles a pull request cites this file and states only its own
stop. The **Commit convention** is the repository's rule for that text.

## Reading the rule

**The read.** Applies before every message you compose. Read the `## Commit messages` section of
`docs/agents/code-management.md` in the tree the commit lands in: a slicetree, the scopetree, setup's worktree, a
prototype's worktree, or the checkout. Pass the document's absolute path, `<tree>/docs/agents/code-management.md`, to `node
"${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" section`, with the heading on stdin through a quoted heredoc, because the
verb resolves a relative path against the plugin root first.

**No section.** Applies to a tree with no `docs/agents/code-management.md`, or a document with no line
`## Commit messages`. The rule is Conventional Commits, as `code-management-github.md`'s `## Commit messages` and
`code-management-forgejo.md`'s `## Commit messages` state it with their examples. Only that literal heading counts, so a commit rule under another heading reads as no
section here.

**An unreadable section.** Applies to a document whose `## Commit messages` line is present and whose section
`scope.js section` refuses: a duplicated heading, a heading only inside a fence, or an unterminated fence. Stop the
commit and name the refusal `section` printed. Fall back to Conventional Commits only where **No section** applies.

## Composing a message

**The rule decides the text.** Applies to every message you compose. Write the message by the rule and its examples.
The repository's hook and CI judge the result, so you validate nothing yourself.

**Local paths.** Applies to every message you compose. Name a path in it as **Local paths** of
`${CLAUDE_PLUGIN_ROOT}/references/neutral-text.md`'s `## The rule` states.

**The values a rule may name.** Applies to a rule that names a value. Fill it from the list below:

- **The commit's own kind of change**: under Conventional Commits the type that fits this commit (`test`, `docs`,
  `chore`, `feat`, `fix`, …), chosen for the commit itself.
- **The feature's change type**: the prefix of the scope branch, read from the ledger's `**Branch:**` line
  (`scope.js get branch --root <run-root>`). A merge commit takes this one.
- **The slug**: the scope branch's second segment.
- **The store reference**: the slice's or the scope anchor's reference in the slice store, as its document renders it
  (`#<n>`, `PROJ-123`).

**Setup's commit.** Applies to `/superdev:setup`'s own commit. It has no feature: its kind is `chore`, its scope
`setup`, and it names no store reference.

**A featureless commit.** Applies to a commit no feature owns other than setup's, which **Setup's commit** fills: an
ad-hoc review's inline fix, and a prototype's. It takes the commit's own kind of change and no store reference. A value the rule names only
where there is a feature, such as a scope the feature's slug fills, is left out and is no **A missing value**.

**A missing value.** Applies to a rule that requires a value you were not handed and cannot read. Report the rule and
the missing value, and stop that commit. Never invent a value.

## The message file

**The file.** Applies to every merge commit, and to any message you pass as a file. Write the message to a `mktemp`
file outside every worktree, from a quoted heredoc with the `SUPERDEV_TEXT_EOF` delimiter, so the shell expands none
of its text. Pass it with `-F <file>`, and remove the file once git has exited.

- **The delimiter.** A message holding a line equal to `SUPERDEV_TEXT_EOF` is refused, never written: reword that line.
- **A merge commit's body** names the merged branch, or the merged commit's full sha where a ref was merged. A slice
  merge names its branch on the slice line of `## A slice merge's body`.

## A slice merge's body

**The slice line and the interface block.** Applies to the message of a slice merge. The body names the merged slice
on one line of its own, and below it the cross-slice interfaces the slice decided, each on a line of its own between
two fixed marker lines:

```
Merged slice: slice/<scope>/<id>

Interfaces decided:
<one interface per line>
End of interfaces.
```

- **No interface decided** → the slice line alone, with no block.
- **The readers.** `scope.js interfaces` takes a slice line only above `Interfaces decided:`, so the block's own text
  names no slice. A block without `End of interfaces.` records nothing, and the verb names that slice on stderr.
- **A merge of `integration/<scope>`** names that branch, beside the slice line of the integrate-and-verify slice, with no
  block.

## A completed slice's line

**The completed line.** Applies to the last commit of a slice the lite tier builds on the scope branch, and to the
commit `inline-run.md`'s **Commit the work** makes, whatever the slice's type. The body holds this line on a line of
its own, `<start commit>` the full commit the scope branch stood at before the slice's first commit:

```
Completed slice: slice/<scope>/<id> from <start commit>
```

- An earlier commit of the slice carries no such line, because the line says that the slice is finished.
- **The interfaces a lite slice decided** → below the line, in the interface block `## A slice merge's body` states.

**The landed slice's readers.** Applies to every reader that asks which slices landed. This line and the slice line of
`## A slice merge's body` alone show one, and `scope.js interfaces` reads both and prints each slice's range. It reads
them over the run's own commits, because base can hold the lines of an earlier run of the same scope name.

## A work-in-progress commit

**The marker line.** Applies to the message of every commit `scope.js wip commit` makes (`scope-branch.md`'s
`## Unfinished work at a stop`). The header says what the unfinished work does. The body holds this line on a line of
its own, and the verb refuses a message without it:

```
Work in progress: this commit finishes no slice.
```

- **The store reference** is the slice's: a slicetree's own slice, or in the scopetree the `in-progress` slice you build
  there or the slice `scope-branch.md`'s **The unfinished lite slice of a full run** names. Work of no slice takes the
  scope anchor's.

**The readers.** Applies to every reader that tells from commit messages what a run finished. Skip a commit with the
marker line, because it lands no slice and finishes no step.

## A clarity commit

**The clarity line.** Applies to the one commit that holds a documentation pass's clarity edits (`doc-pass.md`'s
`## Clarity edits`). The body holds the fixed line on a line of its own, and below it one line per edit:

```
Clarity edits only.
- <path>, <section>: <the defect the edit removed>
```

- **Every other commit** carries no such line, because the line says that no correction is in the commit.
- **The readers.** The document step finds the commit by the fixed line (`document-procedure.md`'s **The clarity
  commits**).

## A refused commit or merge

**The refusal.** Applies when git exits non-zero and records no commit: a commit-msg, pre-merge-commit, or
prepare-commit-msg hook, signing, the identity, or an editor failed. Report git's own output to the operator, and name
no hook git did not name. Each writer's own concept states its stop: a plain commit's writer ends blocked, and
`merge-conflicts.md` states a merge's abort or keep.

**Never bypass.** Applies to every refusal. Never pass `--no-verify` or a configuration that skips a hook. Never
commit a refused merge yourself, and never write a different message only to satisfy a hook.
