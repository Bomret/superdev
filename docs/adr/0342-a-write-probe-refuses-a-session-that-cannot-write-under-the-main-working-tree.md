# 0342: A write probe refuses a session that cannot write under the main working tree

**Status:** Accepted

**Context.** Every run root, every scopetree and slicetree, the ad-hoc review's **Fix worktree**, and the design
sketch live under the repository's main working tree (ADR 0080, ADR 0228). The Claude desktop app can run a session
in an isolated git worktree. It then installs a PreToolUse hook of its own on `Edit`, `Write`, `MultiEdit`, and
`NotebookEdit`, which refuses each such call on a path in the base checkout outside the session's own worktree, and
refuses it for the session's subagents too. Bash and `gh` calls pass it. From such a session, every edit superdev or
its subagents make under the main working tree is refused, and the command fails late: the inline fix's implementer
reports `BLOCKED` and its early-exit cleanup runs (triage record #1045), and the same holds for plan's captures,
implement's slicetrees, review's fix loop, and document on a live run.

**Decision.** superdev refuses up front where it cannot write, and keeps every path where it is.

- **The write probe.** A command whose run makes an `Edit` or `Write` under the main working tree makes one `Write`
  of a probe file under `<main>/.superdev/` at its start, before it writes anything under the main working tree or to
  the slice store, and removes the file with Bash. Writes through Bash, git, and the store pass the hook, so a probe
  made only before the first `Edit` would leave a claimed, half-opened run behind. A refused probe, whatever refused
  it, means the command cannot write there.
- **Bookkeeping comes before the probe.** Plan and brainstorm write their pre-run lock first, so other
  sessions see the start, and the main loop records the after-step baseline before it dispatches a step agent on a live
  run. Both go through `scope.js`, which the hook lets pass. Neither claims an anchor or opens a run.
- **A refused probe stops the command** before any such write, quoting the refusal and naming a session whose working
  directory is the main working tree as where to run it.
- **A command that writes there only on a branch drops that branch.** The ad-hoc review is read-only, so a refused
  probe drops only its inline-fix question. Brainstorm writes there only for a design sketch, a prototype, or the
  inline off-ramp, so it probes when one of them is chosen and drops that one. Each says why in one line.
- **A command that writes only through Bash or `gh`** makes no probe.

**Considered options.**

- *Cut the fix worktree under the invoking checkout's own tree.* The hook allows a path under the session's own
  worktree, so the inline fix would run from such a session, and no detection would be needed for it. It lost to one
  rule for every command: the run-root commands would refuse anyway, and a nested worktree inside a session worktree
  the app may remove leaves a registration behind. Deferred.
- *Move run roots into the invoking worktree.* It lost because a run root there is invisible from the main working
  tree and is reaped with the tree that holds it, the defect ADR 0080 fixed. Rejected.
- *Detect the session by a heuristic:* `CLAUDE_CODE_ENTRYPOINT=claude-desktop` and a linked worktree superdev did not
  create. It would be a deterministic, testable verb. It lost because it rests on the app's undocumented placement of
  its worktrees, which also uses folders outside `.claude/worktrees/`, and it would refuse a desktop session opened on
  an operator's own linked worktree that the hook does not fence. The probe measures the refusal itself. Deferred.
- *Stop whenever the invoking checkout is a linked worktree*, ADR 0080's own considered option. It lost again for the
  reason it lost there: it forbids planning from the checkout you work in, where nothing refuses the writes.

**Consequences.** A command that would fail late in an isolated desktop session stops before it writes, and the
operator moves to a session on the main working tree. The inline fix does not run from such a session. The probe is a
prose step no suite can run, because no test reproduces the app's hook, and it costs each affected command one tool
call. The probe stays correct when the app changes where it places worktrees or what its hook fences.
