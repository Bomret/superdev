# Deployment

A repository's deploy posture and its deploy targets: what `/superdev:ship` does with a feature's deploy
targets once its pull request has merged (ADR 0101). `/superdev:plan` reads the targets table to ask what
a feature deploys to; `/superdev:ship` reads the posture and runs (or prints) the targets a feature's
anchor lists.

**A target's command is not yours to run unless the operator tells you to.** No posture and no line in this document
gives you that permission. `auto` gives it to `/superdev:ship` alone.

## Posture

One of `none`, `manual`, or `auto`, for the whole repository — never one per target:

- **`none`** — nothing deploys. The default for a repository with no deploy target at all.
- **`manual`** — the operator deploys outside superdev. `/superdev:ship` prints each target's command and
  records it pending.
- **`auto`** — `/superdev:ship` runs each target's command itself, after the merge, in a tree checked out
  at the merge commit.

**Only `/superdev:ship` ever runs a target's command, and only under the `auto` posture** (INV-0098). No
other command deploys, and no unattended run deploys, with one exception. A ship that afk consent started deploys
only where this document carries the line `Unattended deploy: allowed`. Ship reads that line at two base commits:
the merge commit's first parent, and the merge-base of the tested head and the merge commit. Both reads must carry
it. Any other value reads as no opt-in. Without the opt-in, that ship merges, records each target pending, and runs
none, and the anchor and its dependents wait for the operator. Ship never reads the merge commit itself, so a scope
branch cannot grant itself the opt-in. Only the operator adds the line.
This document carries no such line. A conducted ship, which starts only on the operator's yes to its ship
question, deploys under `auto` as an attended ship does. `/superdev:setup` proposes `manual` as the default and
never proposes `auto`: the operator picks `auto` themselves.

**A repository carrying no `docs/agents/deployment.md` reads as posture `none`.**

`/superdev:ship` reads the posture from the first line anywhere in this document that reads `Posture:` with a valid
value (`none`, `manual`, or `auto`). **A document carrying no such line reads as posture `none`**, the same as a repository carrying
no `docs/agents/deployment.md` at all.

Posture: `none`

## Targets

One row per deploy target: its name, the command that deploys it, and how to reach it **read-only** for
verification — never a command that changes anything. Empty under `manual` or `auto` is valid: the
repository deploys nothing yet.

| Name | Command | Read-only reach | Version |
|---|---|---|---|

None. A release (`bun run release`, see `RELEASING.md`) is repository-wide and batches every merged
feature, so it is no feature's deploy target.

The `Version` column is **optional** and **read-only**: a command that prints the version currently on the target's
feed and changes nothing. A target with no feed to read leaves its cell empty, and a table without the column is
valid. `/superdev:setup` offers the column to a document that lacks it as a seed gap (ADR 0107).

Under `auto`, a target's command runs in a tree detached at the merge commit that can still carry ignored
files from the run — installed dependencies, build output — so the command must not rely on their
presence or absence: it installs and builds what it needs itself.

`/superdev:verify-ship` reads the `Read-only reach` column to observe a deployed target, and runs no
target's command.

`/superdev:plan` offers this table's names on a feature's `**Deploy:**` line, in deploy order.
`/superdev:ship` reads that line from the anchor and runs (or prints) the listed targets' commands in
that order.
