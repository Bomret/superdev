# 0347: The doc pass corrects stale text wherever it stands

**Status:** Accepted

**Amends:** [ADR 0258](0258-the-doc-pass-reconciles-comments-in-files-the-scope-changed.md), which left a stale comment
outside the scope's range unedited, and
[ADR 0323](0323-a-repository-holds-its-target-architecture-in-one-file-plan-writes.md), which named plan the target
architecture's one writer.

**Context.** A doc pass that found stale lines in `docs/architecture.md`, or a stale comment outside the changed files,
could only report them. The remedy it named for the target was `/superdev:plan`, a whole chain for a factual
correction.

**Decision.** The doc pass corrects text that describes the current state, in any doc and any code comment of the
repository. It searches the repository for the names and rules the range changed, and corrects what it meets on the
way. A run over an area path covers the comments in that area. A full reconcile edits no comment.

- **Prescriptive text stays.** The target's module responsibilities, rules, and seams, an ADR's decision, and an
  invariant's statement can be right where the code is wrong. The pass reports such a contradiction and names
  `/superdev:plan`.
- **In the target architecture** the pass corrects paths that resolve to nothing and the Divergences table: the
  code-today cells, a Where cell narrowed to what still diverges, and the removal of a row that is false or already
  resolved. A row whose Migrate-by cell is filled belongs to its migration slice.
- **Comments a tool interprets stay.** A lint suppression, a type directive, a build tag, and a doctest are code.
- **Same branch, own commit.** Corrections the scope did not cause land on the scope branch in a commit of their own,
  except in a file that also holds a correction the scope caused. The report lists them apart.

**Considered options.**

- *A docs-only branch and pull request for corrections the scope did not cause.* Deferred: it costs the operator a
  second merge each time.
- *Correct only what the pass happens to open.* Deferred: it misses comments in files the pass never reads, which the
  scope itself made stale.

**Consequences.** A squash merge folds the corrections into the feature's commit, so a revert of the feature brings the
stale text back, and a later doc pass corrects it again. A scope's diff can hold doc edits in files the feature does not
touch.
