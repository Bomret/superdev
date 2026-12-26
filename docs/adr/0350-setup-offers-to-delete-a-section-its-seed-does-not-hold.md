# 0350: Setup offers to delete a section its seed does not hold

**Status:** Accepted

**Amends:** [ADR 0107](0107-setup-reconciles-a-config-document-with-its-seed.md), whose comparison counts a section only
the document carries as no gap, and whose backend switch drops every seed deviation.

**Context.** A release can remove a section from a seed. A repository configured before that release keeps the section,
and its agents keep following it. An earlier `/superdev:afk` command, which [ADR 0108](0108-afk-is-removed.md) removed,
also left `.superdev/afk-blocks` behind. Nothing tells the operator that either one has no owner.

**Decision.** `/superdev:setup` offers to delete what the current release does not hold, one item at a time.

1. An **Extra section** is a `##` section of a document with a seed that matches no section of that seed by concept. A
   match in doubt counts as matched. A section that setup writes or a command reads is no extra section.
2. Setup reports a section whose end is unknown, or whose heading stands twice, and makes no offer for it. A re-run
   offers each other extra section with its text and three choices: delete, keep, or leave for later. The offer says that
   the current seed does not hold the section. It states no origin and never calls the section outdated.
3. Setup records a keep as a `Kept section:` bullet in the document's `## Seed deviations`, without a reason from the
   operator. It does not offer that section again. It still offers a seed gap of a later seed.
4. A backend switch makes the same offers, judged against the old seed, before it writes the new seed. A section the
   operator keeps or leaves for later moves into the new document. A kept section moves with its bullet. Where the new
   document or its plan document already covers the heading or job of such a section, setup shows both texts and asks
   which one stays. It writes no `Kept section:` bullet for that section.
5. A re-run offers to delete `.superdev/afk-blocks`, named by its exact path. Setup names a path that can hold the
   operator's work and never offers to delete it.
6. `check` lists the same items and writes nothing. `/superdev:sweep` reports each one as a judgment.

**Consequences.** The operator answers one question for each section of their own, once. A teammate on an older superdev
version sees a `Kept section:` bullet listed as a stale deviation, because that version does not know the name.
