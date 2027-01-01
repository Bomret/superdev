# 0299: Ship merges only a covered tip

**Status:** Accepted

**Amended by:** [ADR 0354](0354-a-run-pushes-its-branches-at-every-handover.md), which has `scope.js merge` refuse an
uncovered tip too.

**Amended by:** [ADR 0370](0370-a-small-change-gets-one-reader.md), under which ship starts the review of uncovered commits on an attended run.

**Context.** `/superdev:ship` compared the pull request's head with the local scope-branch tip and nothing else. A
commit made on the scope branch after the review and the doc pass, such as a test fix at `submitted`, reached base
with no review and no doc pass. The reviewed tip (ADR 0273) cannot serve as the reference alone. A review clears it on
every exit where a finding stands and on an inline review. The next review then reads the whole range. A ship gate
keyed on the reviewed tip would refuse those runs and route them to a review that clears it again. That loops. The doc
pass's commits also sit past the reviewed tip, and nothing recorded which commits they were.

**Decision.**

- **A covered-tip record, separate from the reviewed tip.** A scope review writes it at every exit that judged the tip
  and wrote or left the review stage. A standing finding does not change that. A doc pass writes the tip it ended at, only when the
  tip it started from was covered. The reviewed tip keeps its delta-review meaning unchanged.
- **Covered means one of two shapes.** The scope tip equals the covered tip. Or every first-parent
  commit past the covered tip is a clean merge of base. A clean merge has a merged-in parent that is an ancestor of
  base and an empty remerge-diff. A merge that cannot be judged reads as uncovered, and so does a ledger with no record.
- **Ship refuses an uncovered tip on an open pull request.** It merges nothing, names the uncovered commits, and points
  at `/superdev:review`. A clean review then restarts ship under carried consent (ADR 0268). An adopted hand merge whose
  head is uncovered gets one `**Degraded:**` bullet naming the commits.

**Considered options.**

- **Name the commits and ask once.** It saves a review round for a trivial fix, and a yes merges code no review read.
- **Recognize the doc pass's commits as Markdown-only.** It saves the doc pass's write. A hand edit to Markdown passes
  unreviewed, and a doc pass that rewrites a code comment is refused into a needless review.
- **Reuse the reviewed tip, add a documented tip, and ask once with no reviewed tip on record.** It leaves review's
  exits unchanged, and adds a second ask beside ship's ask for standing entries.

**Consequences.** A run that reaches ship with no covered-tip record takes one review first. A run started before
this decision is one such run. The doc pass never covers a commit made before it started. `/superdev:submit-pr` opens a pull
request whatever the tip's coverage. Ship is the gate before base.
