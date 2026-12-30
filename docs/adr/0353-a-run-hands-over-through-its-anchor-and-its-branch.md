# 0353: A run hands over through its scope anchor and its branch

**Status:** Accepted

**Amended by:** [ADR 0354](0354-a-run-pushes-its-branches-at-every-handover.md), which adds the run's open slice and
integration branches.

**Supersedes:** [ADR 0202](0202-run-state-lives-on-a-git-ref.md), whose run-state ref carried the run trace, the
reports, the interface file, and `dod.md`.

**Amends:** [ADR 0206](0206-the-anchor-receives-ticks-from-the-review-on.md), under which implement's ticks reach the
anchor only at the scope review.
[ADR 0345](0345-a-merge-approval-in-the-operators-own-words-is-recorded-with-transcript-proof.md), whose decision 6 gives
the push of the run trace as its reason.

**Context.** Each step end pushed the run trace, the reports, `interfaces.md`, and `dod.md` to `refs/superdev/<scope>`.
On a public remote anyone can fetch that ref. The reports quote commands and their output, so they carry the operator's
home directory and user name. The operator was not asked, and a code host's branch list does not show the ref. The
published run state on the scope anchor carried local paths too, in the notes of the after-step check.

**Decision.** What another machine needs to resume a run is on the scope anchor or on the scope branch, and nowhere else.

1. `scope.js` drops the run-state ref, with its send, its fetch, and its delete. The run trace and the reports stay in the
   local run root. A run adopted on another machine starts a new trace.
2. Implement copies its Definition-of-Done ticks to the anchor when it ends or stops, through the anchor sync. A slice
   merge writes `dod.md` alone, as under ADR 0206. On a line that both copies note, the local `dod.md` wins at a
   resume, because the anchor can hold the note of an earlier stop. Where several local lines carry an anchor line's
   criterion, the one with its tag decides.
3. The controller writes the interfaces a merged slice decided in the body of that slice's merge commit. A resume rebuilds
   `interfaces.md` from the log of the scope branch.
4. `scope.js` replaces the checkout's path and the home directory with a placeholder in every ledger note and
   Definition-of-Done note as it writes the note.

**Considered options.**

- *Keep the ref behind a setting that is off by default.* It keeps the whole history for an operator who opts in. It
  lost because it keeps a second store of run state beside the anchor, and keeps the leak for that operator.
- *Send the ref only to a private remote.* It lost because it needs a visibility call for every code host, and because a
  repository that turns public later exposes the refs already sent.
- *Keep the ref and replace local paths in it.* It lost because the reports quote arbitrary command output, so no
  replacement makes them safe to publish.
- *Publish the interfaces in the anchor's run state.* It lost because the section would have to carry free-form Markdown,
  and because a store without a snapshot could not carry them.

**Consequences.** A run adopted on another machine has no reports and no trace from before the adopt. The scope
review there judges from the diff and its own runs. A ref an earlier release sent stays on the remote until a person deletes it.
