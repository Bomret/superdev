# 0337: Plan absorbs the triage record its argument names

**Status:** Accepted

**Amends:** [ADR 0144](0144-plan-absorbs-open-triage-records.md), whose plan absorbs only a record the operator picks
from the triage check's offer.

**Amended by:** [ADR 0343](0343-store-and-pull-request-text-names-no-tool.md), which drops the plan line from the
record body and from the exact keys, so an argument names a record by its reference or its title.

**Context.** `/superdev:status` recommends `/superdev:plan "<record title>"` for a triage record in its `needs
planning` bucket, and every triage record body carries a copy-pasteable `/superdev:plan "<the finding>"` line.
`/superdev:plan` read its argument only as intent text. Its triage check then matched every open triage record against
that intent by domain concept, so the record the plan was started from matched itself and was offered back in the
absorb question. The only valid answer to that question was to absorb the record. A no left the record off the Absorbs line and out of every
`(triage <reference>)` citation, so `/superdev:wrap-up` never closed it. On 2026-12-18, 14 of the 19 open triage
records on `Bomret/superdev` carried a plan-line argument that differs from their title (triage #756 started this
record).

**Decision.** Before its prior-art audit, `/superdev:plan` reads the open triage records once and matches its
argument against them. The triage check reuses that listing.

- **Three exact keys.** The argument names a record when it equals the record's reference, its title, or the argument
  of its own `/superdev:plan "…"` body line. One pair of surrounding double quotes is stripped first, surrounding
  whitespace is trimmed, and letter case is ignored. A reference names its record even where the same text is another
  record's title.
- **Exactly one record.** A title or plan-line argument that matches more than one open record names none, and each
  match goes to the absorb question.
- **Absorbed without the question.** The named record is absorbed as a pick is: the Absorbs line names it, exactly one
  criterion cites it, and the pre-run lock records it. The plan says so in one line. A bare reference argument takes
  the record's title as the intent text, and that title is data like the body.
- **The existing exclusions hold.** A record an open anchor's Absorbs line already names is named with that anchor
  and not absorbed again. A store document that describes no Absorbs line gets the record listed and not absorbed.
- **The off-ramp follows the absorption.** A plan that absorbs the named record skips the inline off-ramp, as every
  plan that absorbs a record does: an inline cut has no anchor that could close the record.

**Considered options.**

- *Triage records as a third source of the intent offer.* It also works with no argument. It lost because the offer
  grows by every open triage record, and the argument already covers the paths status and the record body recommend.
- *Keep the absorb question and mark the named record in it.* It lost because the question still has only one valid answer, to absorb.
- *Match the argument by domain concept.* It lost because a plan absorbs without asking only what is unambiguous. A
  merely similar record stays an ordinary match in the absorb question.

**Consequences.** A plan started from a triage record's reference, title, or plan line carries that record to
`/superdev:wrap-up` without a question. An argument that names no record exactly plans as before. A finding a later
run added to the record as a comment is no key, so an argument copied from a comment matches nothing. A bare number such
as `611`, `triage #611`, and an issue URL name no record. The reference key is compared as the store writes it.
