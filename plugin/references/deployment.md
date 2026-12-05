# Deployment

A repository's deploy posture and its deploy targets: what `/superdev:ship` does with a feature's deploy
targets once its pull request has merged. `/superdev:plan` reads the targets table to ask what
a feature deploys to; `/superdev:ship` reads the posture and runs (or prints) the targets a feature's
anchor lists.

## Posture

One of `none`, `manual`, or `auto`, for the whole repository — never one per target:

- **`none`** — nothing deploys. The default for a repository with no deploy target at all.
- **`manual`** — the operator deploys outside superdev. `/superdev:ship` prints each target's command and
  records it pending.
- **`auto`** — `/superdev:ship` runs each target's command itself, after the merge, in a tree checked out
  at the merge commit.

**Only `/superdev:ship` ever runs a target's command, and only under the `auto` posture**. No
other command, and no unattended run, deploys. A conducted ship, which starts only on the operator's yes to its ship
question, deploys under `auto` as an attended ship does. `/superdev:setup` proposes `manual` as the default and
never proposes `auto`: the operator picks `auto` themselves.

**A repository carrying no `docs/agents/deployment.md` reads as posture `none`.**

`/superdev:ship` reads the posture from the first line anywhere in this document that reads `Posture:` with a valid
value (`none`, `manual`, or `auto`). The placeholder line below matches no value, so a later valid line wins. **A
document carrying no such line reads as posture `none`**, the same as a repository carrying
no `docs/agents/deployment.md` at all.

Posture: `<none | manual | auto>`

## Targets

One row per deploy target: its name, the command that deploys it, and how to reach it **read-only** for
verification — never a command that changes anything. Empty under `manual` or `auto` is valid: the
repository deploys nothing yet.

| Name | Command | Read-only reach | Version |
|---|---|---|---|
| `<target>` | `<the command that deploys it>` | `<a URL, health check, or status command that confirms it landed>` | `<optional: a read-only command printing the version currently on the target's feed>` |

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
