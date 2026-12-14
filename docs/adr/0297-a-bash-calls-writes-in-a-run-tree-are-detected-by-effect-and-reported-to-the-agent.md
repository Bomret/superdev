# 0297: A Bash call's writes in a run tree are detected by effect and reported to the agent

**Status:** Superseded

**Superseded by:** [ADR 0328](0328-the-run-trace-holds-only-what-scope-js-observes.md)

**Amended by:** [ADR 0298](0298-the-shell-write-snapshot-holds-a-file-it-cannot-hash-as-unhashed.md)

**Amends:** [ADR 0227](0227-guardrails-read-no-shell-words.md): a hook reads the effect of a Bash call in a run
tree, still reading none of its words, and the run trace still records edits only from file-tool events.
[ADR 0245](0245-the-run-trace-hook-holds-the-model-guard.md), whose Context says run-trace records nothing when one of
its `plugin/lib/` modules fails to load: `tree-snapshot.js` has its own guarded require, so run-trace still records the
edit and skips the refresh when that module fails to load.

**Context.** Implementers and the lite-tier main thread edit files through Bash. They use `sed -i`, `python3` and
`node` string replaces, `cat > file <<EOF`, and shell redirects. Such a write leaves no `edit` line in the run trace.
Reviewers list it through `scope.js untraced` and read it as a diff hunk. A transcript measurement on 2026-11-29
(Bomret/superdev#307) counted 11.9 Bash file edits per 100 implementer Bash calls on plugin 0.107–0.108. It counted
17.2 on 0.110 and later, and 19.9 in the last week. The implementer prompt already required `Edit` and `Write`. Auto
mode's classifier stopped denying these edits over the same period. Claude Code's auto-mode guidance invites shell
edits. Restating the rule in prose did not change the behavior.

**Decision.**

- **A PostToolUse hook on Bash compares the tree with its last snapshot.** The hook acts when the hook input's `cwd`
  lies in a run's scopetree or slicetree. It snapshots that tree: its HEAD, its stash count, its dirty and untracked
  paths, and each such path's content hash. It compares the snapshot with the one it stored after the tree's previous
  call, then stores the new one in the run root. Outside a run tree it makes no git call.
- **A changed path is reported, never refused.** The hook names each path whose content changed since the previous
  snapshot to the agent as additional context, a stored path the tree no longer holds and the status no longer lists,
  such as a deleted untracked file, included. It says that file edits go through `Edit` and `Write`, that a git
  command, a formatter, or a generator is fine, and that a call which wrote none of them can ignore the note. The
  call has already run, and the hook denies nothing.
- **A moved HEAD or a changed stash count skips the comparison.** A commit, merge, rebase, checkout, revert, or stash
  changes files legitimately, and only the commits' contents could tell it from a hand edit. The hook stores a fresh
  snapshot and says nothing.
- **A file-tool edit refreshes the snapshot.** The run-trace hook, on an `Edit`, `Write`, or `NotebookEdit` in a run
  tree, updates the stored snapshot entry of the path it records, so a file-tool edit between two Bash calls never
  reads as a shell write. The run trace gains no line kind.
- **The hook fails open and silent.** Unreadable input, a git read that fails or exceeds its bound, an unreadable
  run root or snapshot, or a module that will not load gives no note. A killed git read is no verdict (INV-0009).

**Considered options.**

- **Prose only.** The implementer prompt stated the rule throughout the measured period, and shell edits rose.
- **A PreToolUse hook refusing a Bash write.** It needs the command's words, which ADR 0227 removed from every guard
  but merge-guard.
- **Record a Bash call's writes as `edit` lines.** It would spare reviewers the untraced listing, but the run trace
  would then infer edits from a Bash call, which ADR 0227's decision 5 removed.
- **Snapshot every run tree at PreToolUse and PostToolUse.** It catches a write into another tree by absolute path,
  at about four git calls per tree on every Bash call.
- **Report the paths of new commits after a moved HEAD.** It catches an edit and its commit in one call, and reports
  every revert, cherry-pick, rebase, and `git mv` commit too.

**Consequences.** An agent working in a run tree learns of its shell write right after the call. A Bash call that
edits and commits in one call draws no note. A write into a tree other than the one holding `cwd` draws none either. A
background command's or a parallel agent's write into the same tree reads as the next call's, and the note's last
clause covers it. The snapshot store takes no lock, so tool calls that run in parallel in one tree can race. Two Bash
calls can each name the same write. A Bash call can also store its snapshot over a concurrent file-tool refresh, so
the next call names that edit. The note's last clause covers both. Every worktree of the repository shares the stash.
A stash push or pop in the main checkout, another worktree, or another session therefore changes this tree's stash
count. The tree's next call then skips its comparison. Git before 2.35 prints no stash count in porcelain v2
status, so there `git stash -u` names the files it removes. A git command that deletes a file the stored snapshot
listed, such as `git reset --hard` or `git rm -f` of a staged new file, draws the note, and the note's git-command
clause clears it. `scope.js untraced` and the reviewers' grading of a
listed path stay as they are. Each Bash call in a run tree costs one bounded `git status` call and a fresh hash of each
dirty or untracked path.
