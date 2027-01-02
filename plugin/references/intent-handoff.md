# Intent handoff

`/superdev:brainstorm`, `/superdev:sweep`, `/superdev:review-tests`, and `/superdev:plan`'s write of a later chain link
read this at their handoff of a ready intent.
It states how the intent reaches the slice store as an **intent record** (`references/store-records.md`'s `## Intent
record`), and what stays local when it cannot.

## When it runs

**The trigger.** Applies to each command that hands off an intent.

- **`/superdev:brainstorm`** runs it when it sets `status: ready` in the intent file's frontmatter.
- **`/superdev:sweep`** and an unchained **`/superdev:review-tests`** run it at their own handoff, once the intent file
  is written.
- **`/superdev:plan`** runs it for each later **Chain link** of a cut it accepted, one feature of that cut, once the
  link's local file is written (`references/plan-chain.md`'s `## The link records`).

**A draft never reaches the store.** Applies to an intent that is not ready. A brainstorm that stops while its file
reads `status: draft` writes no record. A `--chained` review-tests run and every sweep leg write no intent anywhere,
and never reach this step.

## Finding ids

**The ids.** Applies to every finding `/superdev:sweep` or an unchained `/superdev:review-tests` writes into its intent
file. It carries a **Finding id**: `F1`, `F2`, … in one sequence per intent, with no gap and no
repeat, written at the start of that finding's line. Every fact, every surviving judgment, every `unconfirmed`
finding, every `disputed` finding, every `unanswered` finding, and every observation a sweep carries takes the next
number.

- **The ids are set when the intent file is written and never renumbered.** The record body is the intent file, so
  the record carries the same ids, and so does a file `## The fallback` keeps.
- **A sweep numbers its findings in its own one sequence.** A `--chained` review-tests leg numbers nothing; sweep
  numbers that leg's findings with every other leg's.
- **A scope cites a finding as `#<record> F<n>`**: the intent record's reference, then the finding id.
- **A plan comment names an id** when it carries it as `#<this record> F<n>`, or as a bare `F<n>` with no record
  reference before it. An id cited against another record, such as `#<other record> F<n>`, marks nothing on this
  record.
- **A plan comment that names a scope anchor a later abandon comment on the same record names marks no finding
  planned.** `/superdev:abandon` comments on each record the run was seeded from, in the form `Abandoned: #<anchor> (<scope name>)`:
  the anchor as the store reference, its Scope name, and the word abandoned. A
  part that anchor planned reads as unplanned again.
- A brainstorm intent carries no ids: it has no findings list.
- A **Chain link** record numbers no findings of its own. A finding id it carries, cited `#<original record> F<n>`
  (`references/plan-chain.md`'s `## The link records`), is an id cited against another record, so a plan seeded from
  the link lists none as unplanned.

## Write, confirm, then delete

**The handoff steps.** Applies to every handoff of a ready intent. Run these steps in order.

1. **Read the store document.** `docs/agents/issue-tracker.md`'s `## Intent record` section names the **Create it**
   call. No such section, or a `## Intent record` section with no **Create it** call → `## The fallback`, with the cause `the store
   document describes no intent record`, naming `/superdev:setup` as the remedy: its re-run offers the section from
   the matching seed.
2. **Create the record.** Make the `## Intent record` section's **Create it** call with the whole intent file as the body, every section,
   **Dropped directions** and **Load-bearing commitments** included, and the intent's heading as the title. The
   frontmatter stays out of the body.
   - **The wording** → the title and the body read as `references/neutral-text.md`'s `## The rule` states. Settle
     the language and reword each line that does not in the intent file first, so the record and the file carry the
     same text.
   - **The body** → pass it as a file or a quoted heredoc, as the store document's call states, so no intent text
     reaches a shell unquoted.
3. **Confirm it.** The create's read-back carries the store's intent signal. Anything else → `## The fallback`, naming
   the cause: a failed or refused call, a denied call, a read-back that lost the signal, or a body the store truncated
   or refused because of its size.
4. **Delete the local file**, only once step 3 confirmed the record. The intent now lives in the record alone, and the
   report names the record's reference.

## The fallback

**The intent stays local.** Applies when the record cannot be written whole. Keep the intent as a local file, by these
rules.

- **The file keeps `status: ready`** in its frontmatter. Sweep's and review-tests' intent files carry that frontmatter
  too, so `/superdev:plan` offers each of them.
- **The file overwrites no other intent file.** A name already taken in `.superdev/brainstorm/` gets a `-2`, `-3`
  suffix.
- **The report says the intent exists only in this checkout**, names the cause, and names the local path. A missing
  `## Intent record` section, or a section lacking the **Create it** call, names `/superdev:setup` as the remedy.
- **A record the create left behind is named.** A read-back that lost the signal closes the created record, as the
  store document's `## Intent record` **Create it** call states, and the report names its reference.

## What the closing text names

**The record, not the file.** Applies to every closing text after a store handoff. Every reference to the intent
names the record: the brainstorm report's opening line (`references/response-shapes.md`'s `## The brainstorm
report`), and sweep's and review-tests' Next blocks. No closing text names the deleted local path.

- **On the fallback** → the closing text names the local path.
