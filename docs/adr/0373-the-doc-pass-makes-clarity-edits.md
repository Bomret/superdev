# 0373: The doc pass makes clarity edits

**Status:** Accepted

**Amends:** [ADR 0012](0012-writing-standard-is-doc-config.md), whose standard never leads a doc agent to rewrite
accurate text, and whose audit judges no prose.
[ADR 0219](0219-every-doc-pass-gets-a-reader-test.md), whose reader test checks only what the docs state, never what a
rewrite removed.

## Context

The doc pass corrects docs that are wrong. Accurate text that repeats itself, or that a reader has to read twice, stays.
Docs grow with each scope, and nothing makes them clearer. A pass that shortens docs for the sake of length has its own
risk. Each run cuts a little more, and facts disappear over time.

## Decision

The doc pass and the audit make **clarity edits**. A clarity edit rewords accurate text to remove a defect the run can
name:

- a fact stated twice
- words that carry no information
- a sentence with two readings
- structure that hides the point

Length is never a defect. Text without a named defect stays as it is, and the edited text can be longer than before.

1. **No fact is lost.** Every rule, condition, exception, limit, value, name, link, reason, and warning keeps its force.
   Repeated text goes only where the same fact still stands in that doc or in the doc it links to. Text that nobody
   proved redundant stays. The doc-reader compares the text before and after the clarity edits, and the doc-writer
   restores each missing fact.
2. **A normal run edits only the sections it corrects, adds to, or deletes from.** One table row or one glossary entry
   counts as a section. The fix round makes no new clarity edit, because no reader follows it. Resolving a
   reader's finding of two readings stays a correction.
3. **An audit reads whole docs and the knowledge-base pages:** every local page, or the existing pages the outline of a
   remote knowledge base names. Of the remote pages it leaves out a placeholder entry, a page marked `(aggregate)`, and
   a page that another scope has staged. The reader reports the defects, and the writer fixes them. After clarity edits,
   the audit gets one more reader run for missing facts and one writer run that only restores them. A chained audit only
   lists the defects.
4. **Clarity edits have a commit of their own**, after the corrections. The reader compares the two sides of that
   commit, so a corrected stale text never reads as a missing fact.
5. **Clarity edits do not depend on the writing standard.** They happen with the standard `none` too. Where a standard
   applies, the edited text follows it.
6. **Some text takes no clarity edit**: an ADR, an invariant's statement, a marked target architecture, the Agent skills
   block, voiced prose, an accurate code comment, prompt text, an aggregate knowledge-base page, and everything else the
   pass leaves alone, such as a changelog.

## Considered options

- *A length target, a word count, or a readability score.* Rejected: it rewards cutting facts.
- *A whole-file rewrite on a normal run.* Deferred: a small correction then gives a diff nobody can review.
- *Clarity edits in the audit only.* Deferred: docs then get clearer only when somebody starts an audit.
- *The writer checks its own edits.* Deferred: the agent that removed a fact then judges whether it is missing.

## Consequences

The documentation diff of a scope grows by the clarity commit. An audit that makes clarity edits costs one more reader
run, and a writer run where a fact is missing.
