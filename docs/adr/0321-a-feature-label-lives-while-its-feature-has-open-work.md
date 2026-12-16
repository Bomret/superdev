# 0321: A feature label lives while its feature has open work

**Status:** Accepted

**Amended by:** [ADR 0332](0332-a-feature-is-identified-by-its-scope-anchors-reference.md), which makes the
scope anchor's reference the feature's identity and drops the per-feature label on stores with a native parent link.

**Amends:** [ADR 0011](0011-github-uses-native-relations.md), whose feature label is the only listing path for every
feature, finished ones included.

## Context

Every feature leaves its feature label on the slice store, and the store document's **List the candidates** call lists
every label, then lists each label's slices in every state. The survey's store calls and the store's labels both grow
with every feature ever planned: `Bomret/superdev` carried 365 feature labels on 2026-12-10. A team shares the
tracker, and a teammate's checkout holds no run roots, so local run state cannot narrow the listing.

## Decision

A feature label marks live work only. **List the candidates** lists the feature labels an open issue carries, from one
open-issue listing. On a GitHub or Forgejo store, `/superdev:wrap-up` and `/superdev:abandon` delete the feature label
once every issue under it is closed. On a Jira store, which has no label object, every close removes the feature label
from the issue before its transition, and a live feature's slices are listed by their parent, the anchor, which keeps
its label until wrap-up. A finished feature is addressed by its scope anchor's reference alone. A repair's anchor also
carries the fixed `repair` label, which nothing deletes, so the readers of a closed repair's Repairs line list repairs
by that label.

## Why

The survey's calls and the label count then grow with live features, not with history. The delete waits for every
issue under the label to close, so no live listing loses an issue. A fixed label keeps closed repairs listable without
a write to the shipped original, which ADR 0124 rejects.

## Considered options

- *A `**Feature label:**` line on the anchor, kept after the delete.* Rejected: it would keep a finished feature's
  label recoverable after a rollback, but it is a second identity beside the anchor reference, and its only readers
  refuse a finished feature either way.
- *Jira kept out of the label goal, done issues keeping their label.* Rejected: Jira's label picker would keep growing.
- *Plan marks each new label, and the delete refuses an unmarked one.* Rejected: it spares a feature planned before
  this decision, at a marker every seed defines and checks; the label of the feature being finished goes whenever it
  was created, and no command sweeps other labels.
- *A body-text search for `**Repairs:** #<n>`.* Rejected: the store's issue search is rate-limited and eventually
  consistent on GitHub.

## Consequences

Given a finished feature's label, `/superdev:implement`, `/superdev:conduct`, plan's extend picker, and
`/superdev:abandon` read it as unknown, not as closed. On Jira, closing an issue costs one more edit. Labels created
before this decision stay until their own feature finishes or a maintainer removes them. Repair anchors planned before
the `repair` label existed carry no such label, so **List the repair anchors** misses them, and no migration adds it
(AGENTS.md, no breaking changes before 1.0.0). Once the delete frees a label, a later feature may reuse the label and
its slug, such as a second repair taking plan-repair.md's first free label, and the finished feature stays
addressable by its anchor reference. A small window lies between the delete's open-issue re-check and the delete
itself, in which a label a concurrent plan adds to a new issue is stripped from it, and a read-back after the delete
cannot detect that.
