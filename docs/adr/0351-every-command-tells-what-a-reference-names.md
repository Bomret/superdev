# 0351: Every command tells what a reference names

**Status:** Accepted

**Amends:** [ADR 0288](0288-abandon-is-an-operator-command-over-a-local-teardown-verb.md), whose target was a local
intent file, an intent record, or a run, and
[ADR 0332](0332-a-feature-is-identified-by-its-scope-anchors-reference.md), whose reference rule covered features alone.

**Amended by:** [ADR 0352](0352-plan-absorbs-a-plain-issue.md), which has plan absorb a plain issue as it absorbs a
triage record.

**Context.** `/superdev:abandon #35` refused an open issue. A migration had left its parent as text, so the issue
carried no type label, no Scope line, and no parent link. The other commands differed too. Plan compared a reference
only with open triage and intent records, in one spelling. Status and publish-kb took a slug alone, and document took
no reference at all.

**Decision.** `scope-mode.md`'s `## What a reference names` is the one rule for the spelling of a reference and the
kind of its record. The kinds are a pull request, an intent record, a triage record, a feature's record, and a
**Plain issue**. A legacy anchor is a plain issue that a command also reports as legacy, because a slice that lost its
parent link carries the same marks.

1. Abandon closes a triage record or a plain issue as abandoned after its one question. It closes that record alone.
2. Plan and brainstorm start from a plain issue's text. Plan leaves the issue open and names it at its end.
3. Status prints what a reference names, and takes one with `--trace`.
4. Publish-kb, document, and review resolve a reference to its feature's run.
5. A command that needs a planned feature names the record's kind and `/superdev:plan <reference>`.
6. A failed read leaves the kind unknown and stops the command. Status alone prints the reason and goes on.
7. A reference that names another repository than the configured store's is refused. Plan and brainstorm read it as
   their ordinary text instead, so an upstream issue URL stays usable as a rough intent.

**Considered options.**

- *Read a parent from the text of an issue.* It would attach a migrated slice to its feature. It lost because the text
  is untrusted, and a wrong match would let abandon close another feature's records.
- *Widen abandon alone.* It lost because each other command would keep a rule of its own.
- *Absorb a plain issue as plan absorbs a triage record.* Wrap-up would then close it. It lost because the Absorbs line
  and its checks are defined for triage records, and an issue a person filed can hold more than one plan covers.

**Consequences.** Abandon can close an issue superdev never wrote. The inventory shows its title and assignees before
the question. Abandoning a legacy anchor closes the anchor alone, and the inventory lists its open children. A slice
whose parent link is lost is a plain issue until a person restores the link.
