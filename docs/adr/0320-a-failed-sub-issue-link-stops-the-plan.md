# 0320: A failed sub-issue link stops the plan

**Status:** Accepted

**Amends:** [ADR 0011](0011-github-uses-native-relations.md), whose Consequences call a failed sub-issue link cosmetic.

## Context

ADR 0011 makes the sub-issue link structure, not lookup, and so treats a failed link as cosmetic: it is logged and
the run continues. ADR 0017 roots the scope anchor in the parent relation: the anchor is the feature-labelled issue
with no parent. On the GitHub store the two meet. A slice whose link failed has no parent, so it reads as a second
root, and the feature reads Ambiguous (triage record #370). The link is load-bearing for the anchor rule.

## Decision

On a GitHub store, `/superdev:plan` reads each slice's parent back after linking it. A slice with no parent is a
failed write: plan names every unlinked slice and the call that links it, and stops, the way a failed dependency
write already stops it. Nothing is deleted or rolled back. The plan is repaired by writing the missing links.
ADR 0017's no-parent rule stays the anchor rule.

## Why

One signal decides the anchor. A plan that stops on a missing link leaves the store in a state the operator is told
about, with the repair named. A store that logs the miss and continues leaves a feature that every later command
reads as Ambiguous, and nothing names the cause.

## Considered options

- *Keep the link best-effort, and let recognition pick the `epic`-labelled root among several*. **Deferred:** a
  later run may take it up. A plan then never stops on a link failure, but recognition needs a second signal, the
  `epic` label, which is the first option ADR 0017 rejected, and status must report the orphaned roots.

## Consequences

A plan on a GitHub store can now stop after its issues exist, with some slices unlinked. Until the links are
written, the feature reads Ambiguous, and the stop message names the repair. Each link costs one read-back.
