# 0339: Generic contracts own store-generic rules, and seeds leave rule stubs

**Status:** Accepted

**Amended by:** [ADR 0348](0348-repository-documents-superdev-writes-name-no-tool.md),
which removes the rule stubs.

**Amends:** [ADR 0107](0107-setup-reconciles-a-config-document-with-its-seed.md), whose seed-gap pass stays agent
judgment except for the moved rule, which a verb decides.

## Context

The GitHub, Forgejo, and Jira issue-tracker seeds and their plan seeds each restated the same store-generic rules:
outside-blocker verdicts, the anchor dependency's guards, the body-edit read-back, the anchor-line read rules, the
close rules, append mode, and the assignee fallbacks. One rule change touched up to three seeds, and the copies drifted
apart. A consumer's store document, copied from a seed, carried every copy, and a leaner seed shrank no existing
document, because a section only the document carries is no seed gap.

## Decision

1. Each **Store-generic rule** is stated once, in the generic contract that owns its concept (`plan-contract.md`,
   `store-records.md`, `assignee.md`, `plan-authoring.md`), under a `###` heading of its own, so `scope.js section`
   reads that rule alone. A seed keeps its backend's calls, field mapping, and quirks.
2. Each rule that leaves a seed whole leaves a **Rule stub** under the bold name it carried in that seed: one line whose
   whole text cites the contract heading. Each seed keeps its own names. Generic sentences without a name of their own
   leave the seed without a stub.
3. A store document's own statement of a rule overrides the contract, and each receiving contract says so.
4. A read-only `scope.js` verb lists each rule a store document still carries in full under the name of a seed's stub,
   and marks the rules a `## Seed deviations` bullet names. Its producer form replaces the listed rules with the
   stubs, and refuses a rule a deviation names. `/superdev:setup`'s re-run offers each listed rule's removal as a seed
   gap and applies it through the producer. Every other seed gap stays agent judgment.

## Considered options

- **Setup recognises a moved rule in prose.** It needs no verb. The pair of a stub and the full rule under one name is
  exact, so judging it by hand wastes the one gap kind a verb can decide, and leaves the removal untestable. Rejected.
- **Stubs cite the contract's existing `##` sections.** It leaves the contracts' structure alone. A store call that
  needs one verdict then reads a whole section, such as `plan-contract.md`'s `## Scope anchor`. Rejected.
- **Stubs only for names cited outside the seeds.** It saves several hundred words per seed. A rule without a stub
  gives setup no signal, so a consumer document keeps its full text for good. Rejected.
