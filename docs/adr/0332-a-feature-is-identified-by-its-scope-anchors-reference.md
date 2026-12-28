# 0332: A feature is identified by its scope anchor's reference

**Status:** Accepted

**Amends:** [ADR 0011](0011-github-uses-native-relations.md), [ADR 0019](0019-the-feature-label-is-store-defined.md),
[ADR 0021](0021-the-change-type-leads-the-feature-label-and-the-branch.md), and
[ADR 0321](0321-a-feature-label-lives-while-its-feature-has-open-work.md).

**Amended by:** [ADR 0351](0351-every-command-tells-what-a-reference-names.md), which states what a reference names when it names no feature.

## Context

A feature carried two names in the store: its `<type>/<slug>` feature label while it had open work, and its scope
anchor's reference once wrap-up deleted the label. Every store seed created, applied, listed by, stripped, and deleted
that label, and the bare `test-applicability` label `docs` already matched the "first segment is a change type" rule
that recognised a feature label.

## Decision

The scope anchor's store reference is the feature's identity and the documented argument of every chain command. A
store with a native parent link (GitHub, Jira) carries no per-feature label: it groups a feature's slices by parent,
the anchor alone being the feature when it is itself a slice. The anchor carries one fixed **Type label**,
`<type-prefix><type>` (default `type:`), and a `**Scope:** <type>/<slug>` body line holding the **Scope name**. The
scope name stays the local key: the scope branch, the run root's slug, the ledger's `**Branch:**` line, and the
conduct and afk records keep it. A skill resolves an anchor reference to the scope name through the store document,
then hands `scope.js` the scope name as before. Forgejo, with no native parent link, keeps its feature label as a
grouping label its store document alone defines.

## Why

The type labels are a fixed set with no per-feature lifecycle, so a new backend writes no label create, strip, or
delete. One name reaches every command, and the scope name moving into a body line leaves every local record and
`scope.js` verb keyed as it was. A prefix keeps the type labels apart from `test-applicability`'s `docs`.

## Considered options

- *One configurable label per change type.* Eleven setup answers and seed bullets where one prefix does the same.
- *Body lines only, no type label.* Telling planned work from an untriaged issue would need a body read per open issue.
- *The type label on every slice.* A slice is already recognised as planned work by its `test-applicability` label;
  repeating the type adds a write per slice.
- *Keeping the term "Feature label" for the `<type>/<slug>` value.* The glossary would call a body line a label.
- *A shim, a dual write, or a rollback path for features planned under a feature label.* superdev makes no
  compatibility promise before 1.0.0, and downgrades are not supported.

## Consequences

A feature planned under the old feature label on GitHub or Jira is a legacy feature: `/superdev:status` shows it in
a row of its own, with the act to add the type label and Scope line by hand, or to abandon and re-plan. An adopter's seeded store documents
keep the label calls until a `/superdev:setup` re-run offers the new sections, and a chain command that finds a call
missing names that re-run.
