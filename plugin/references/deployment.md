# Deployment

A repository's deploy posture and its deploy targets: what deploys once a change has merged, and how.

**A target's command is not yours to run unless the operator tells you to.** No posture and no line in this document
gives you that permission. `auto` gives it to the automated workflow's merge step alone.

## Posture

One of `none`, `manual`, or `auto`, for the whole repository — never one per target:

- **`none`** — nothing deploys. The default for a repository with no deploy target at all.
- **`manual`** — the operator deploys, by hand.
- **`auto`** — the operator has handed the deploy to the automated workflow. Only its merge step deploys, after the
  merge, in a tree checked out at the merge commit. It gives no one else that permission.

An unattended run deploys nothing, with one exception: under `auto`, where this document carries the opt-in line of
*Unattended deploy* below.

The posture is the first line anywhere in this document that reads `Posture:` with a valid value (`none`, `manual`, or
`auto`). The placeholder line below matches no value, so a later valid line wins. A document carrying no such line
reads as posture `none`, the same as a repository carrying no `docs/agents/deployment.md` at all.

Posture: `<none | manual | auto>`

### Unattended deploy

An optional opt-in that matters only under posture `auto`, and only to an unattended run. It counts only when the line
reading `Unattended deploy:` followed by `allowed` is already on the base branch before the change being deployed, so a
change cannot grant itself the opt-in. Any other value reads as no opt-in. Without it, an unattended run may merge, and
every target waits for the operator. Only the operator adds the line. The template line below carries a placeholder
value, so it is no opt-in until the operator replaces the placeholder with `allowed`:

Unattended deploy: `<allowed, or remove this line>`

## Targets

One row per deploy target: its name, the command that deploys it, and how to reach it **read-only** for
verification — never a command that changes anything. Empty under `manual` or `auto` is valid: the
repository deploys nothing yet.

| Name | Command | Read-only reach | Version |
|---|---|---|---|
| `<target>` | `<the command that deploys it>` | `<a URL, health check, or status command that confirms it landed>` | `<optional: a read-only command printing the version currently on the target's feed>` |

The `Version` column is **optional** and **read-only**: a command that prints the version currently on the target's
feed and changes nothing. A target with no feed to read leaves its cell empty, and a table without the column is
valid.

Under `auto`, a target's command runs in a tree detached at the merge commit that can still carry ignored
files from the run — installed dependencies, build output — so the command must not rely on their
presence or absence: it installs and builds what it needs itself.

Observing a deployed target uses the `Read-only reach` column and runs no target's command.

A feature's `**Deploy:**` line in the tracker lists names from this table, in deploy order.
