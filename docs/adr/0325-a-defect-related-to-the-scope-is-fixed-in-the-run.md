# 0325: A defect related to the scope is fixed in the run

**Status:** Accepted

**Amended by:** [ADR 0358](0358-a-finding-blocks-by-its-effect-and-harmless-ones-are-fixed-once.md), under which a related defect is graded by its effect.

**Amends:** [ADR 0035](0035-a-review-fix-changes-how-not-what.md), whose boundary deferred a finding whatever its
severity when its remedy added a capability. [ADR 0088](0088-an-observation-is-recorded-where-it-is-met.md), whose
observation test was causation alone.

## Context

A run decides whether a defect it meets is its own work by asking whether the scope caused it. A pre-existing defect
in the feature's own area therefore became an observation with a triage record, and the feature shipped beside it.
Triage record #859 is one case: scope #856 shipped native blocked-by relations while the GitHub seed mapped a blocker
by bare number, and #861 fixed it one release later. Two other records were filed the same way. On #884, the scope
fixed short-page paging in one Forgejo seed and filed the identical defect in the other. On #829, the scope guarded
run starts against pid reuse and left test slots with the same weakness. A finding whose remedy needed a new verb or
hook deferred whatever its severity, so a real defect in the feature could ship as a deferral too.

## Decision

A defect a run meets that is **related** to the scope is fixed in that run. A defect is related when any of these
holds:

1. it sits in code the scope's diff changes;
2. it sits on a path the feature's changed code calls or is called by;
3. it is another instance of a defect or failure-mode class that the scope fixes or a criterion names, in a parallel place;
4. it breaks the contract the feature delivers in a parallel implementation of that contract.

A defect whose relation is unclear counts as related.

A related defect keeps its triage record. It also gets a run-local `**Related:**` ledger bullet that carries the
record's reference. The scope review puts every bullet on its fix list at Important or above. A fixed bullet is
resolved, and its record closes unless an open scope anchor absorbs it. A bullet still standing at the cap becomes an
Unresolved defect. A defect only an unrelated observation records stays as ADR 0088 states.

A finding that states a defect never defers, whatever its remedy adds. A **defect** breaks a rule that the repository,
the intent, or the feature's contract already states. Only an **enhancement** defers: a capability no stated rule
demands.

## Why

superdev never ships a feature beside a known defect related to it. The causation test answers a different question
from the one the operator cares about: whether the shipped feature works. ADR 0088's reason still holds for code the
scope never reaches. Gating a merge on a defect in untouched code is wrong, so an unrelated defect stays an
observation. The ledger bullet carries the defect to the scope review with no store call. That covers a record
matched to an older one by comment, a store with no listing call, and a record filed in a sibling repository.

## Considered options

- *Grow the live scope by a slice and a criterion per related defect.* **Deferred:** superdev has no mid-run
  plan-amendment path, and the fix loop already fixes a failing test the scope did not cause.
- *File unclear-relation defects into the pull-request body at the cap, as deferred bullets are.* **Rejected:** that
  ships a defect that may be related. An unattended run blocks for a human instead.
- *Have `final-reviewer` sweep every parallel implementation for sibling instances.* **Deferred:** the recorded cases
  were all met by the review already, and a sweep costs every scope review a search pass.

## Consequences

An unattended run whose related defect survives three fix cycles blocks at submit-pr instead of shipping. A doc pass
that meets a related defect takes document's one review restart, shared with the untick trigger. A run already in
flight when this ships re-admits each standing deferral that states a defect at its next scope review.
