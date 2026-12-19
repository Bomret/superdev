# Write probe

**The write probe.** Applies to a command whose run edits under the main working tree, at the point its skill or
reference names. The **Write probe** (CONTEXT.md, ADR 0341) tells up front whether this session can write there. Follow
the steps in order, and act on the outcome as the sections below state.

## When it runs

**Once, before the first write.** Applies to every citing command. Probe once per invocation, at its start, before any
write under the main working tree through `Edit`, `Write`, `node`, or `git`, and before any slice-store write. The
citing skill names the exact point.

**A branch that writes.** Applies to a command that writes under the main working tree only on a branch. Probe when the
operator or the run chooses that branch, before its first write. One verdict holds for every later branch of the same
invocation, so probe at most once.

## The values

**The values.** Applies to every step.

- `<main>`: the main working tree, resolved as `review-inline-fix.md`'s **The values** resolves it: the parent of
  `git rev-parse --path-format=absolute --git-common-dir`, or the `core.worktree` that git directory's own config
  names. Normalize an MSYS path (`/c/Users/…`) to its native form before it reaches the `Write` tool.
- `<command>`: the citing command's name, such as `implement`.
- `<probe>`: `<main>/.superdev/write-probe-${CLAUDE_SESSION_ID}-<command>`. It sits directly under `.superdev/`, so no
  superdev enumeration of `scopes/`, `locks/`, `design/`, `kb-pending/`, `brainstorm/`, `review-fixes/`, `prototypes/`,
  or `inline/` reads it.

## The steps

1. **Clear a leftover.** Run `rm -f "<probe>"` with Bash. A file a crashed earlier run left behind then never trips the
   `Write` tool's read-before-overwrite rule.
2. **Write.** Make one `Write` tool call of `<probe>` with the single line `superdev write probe`.
3. **Remove it.** On a passed write, run `rm -f "<probe>"` with Bash. A removal that fails is named in the command's
   output with the path, and the command goes on.

## A refused probe

**Any refusal.** Applies to a `Write` call of step 2 that does not write. A refusal from the desktop app's worktree
guard, the permission mode, the classifier, a hook, or the operator means this session cannot write under the main
working tree. Quote the refusal's reason, name the resolved `<main>`, and name the command with its arguments to run
from a session whose working directory is `<main>`. Name no desktop-app menu or setting.

**The stop.** Applies to a command that probes at its start. Stop before any write under the main working tree and
before any slice-store write. The probe runs before any step record, so the stop runs no step closer and writes no
status, label, claim, or comment to the slice store. Make the stop that fits the posture:

- **Attended and chained** → end on the Next block (`response-shapes.md`'s `## The Next block`) with a `Blocked:`
  line carrying the refusal. The fence holds the same command, to run from `<main>`.
- **`--unattended`** → block as `scope-mode.md`'s `## Unattended` blocks, without its **Blocking** steps 1 to 3: print
  the same Next block and stop.
- **`--conducted`** → make the relayed stop of `scope-mode.md`'s `## Conducted` without its step 1. The question names
  the command to run from `<main>`.
- **A step agent** → write the `Blocked:` line, then end `step: question <line>` on a conducted run and
  `step: done <stage>` otherwise (`step-dispatch.md`'s `## The marker`).

No posture asks a question to get past a refused probe.

**A dropped branch.** Applies to a command that probes when a branch is chosen. Drop that branch with one line naming
the refusal and that the branch runs from a session on `<main>`. The rest of the command goes on unchanged.

## After the probe

**The backstop.** Applies to a command whose probe passed. A write refused later in the run ends as that write's own
rule states. The passed probe changes no later refusal handling.

**The permission prompt.** Applies to the default permission mode. The probe's `Write` may ask the operator one
permission prompt. A no is a refused probe.
