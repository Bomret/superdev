# Plan: chain

The **chain** procedure of `/superdev:plan`: cut a large plan into a **Chain** of features at the breakdown, plan the
first **Chain link** as an ordinary scope, and hand every later link on as an intent record carrying a **Predecessor
line** (`CONTEXT.md`, ADR 0340). `skills/plan/SKILL.md` §5 reads this only when it proposes a cut.

- **The chain** → several features, each reaching `<base>` through its own pull request. No later command reads a
  chain: each link is an ordinary feature once a plan files its scope.

## The cut

**When a cut is proposed.** Applies at §5's breakdown of a new plan with two or more slices on one repository, whose
breakdown you judge too large for one human review of its pull request. Propose cut lines with the breakdown: the links
in chain order, each with its slices and a one-line reason drawn from the slices it holds.

- **The judgment** → yours, from the slices' size and spread. No count or threshold decides it.
- **An extend, a repair, a single-slice plan, and a multi-repository plan** → get no cut, and read none of this file.

**A valid cut.** Applies to every cut you propose, and to every change the operator makes to one. A cut is valid only
when both hold:

- **The order** → no slice sits in an earlier link than a slice its `depends-on` names.
- **The first link's own criterion** → the split below leaves the first link at least one Definition-of-Done
  criterion besides its `Reachable:` and release-risk lines.

Offer only a valid cut. An operator's change that breaks either rule is named with the rule it breaks, and the
breakdown asks again.

**The answers.** Applies to the breakdown's approval. Accepting, changing, and declining the cut are answers to §5's
**Approval**, with no question of their own.

- **Declined** → the plan goes on as one feature, and reads no further section of this file.
- **Accepted, or changed into a valid cut** → `## The split`, then `## The first link`.

## The split

**Every criterion lands in exactly one link.** Applies to every Definition-of-Done line once a cut is accepted. A line
goes to the latest link holding a slice its tag names.

- **A `scope` or `docs` line, and the whole feature's `Reachable:` line** → the last link.
- **A line citing `(triage <reference>)`** → its record goes with it. The first link's Absorbs line names only the
  records its own criteria cite, so its anchor passes §6's **The anchor check**. A record a moved criterion cites stays
  open and unabsorbed, its citation kept in the link record, for the plan seeded from that link to absorb.

## The first link

**An ordinary feature.** Applies to the first link, from the accepted cut on. §6 plans it as a feature of its own
slices alone: its anchor, Definition of Done, ledger envelope, expected tier, epic visuals, touch map, prototype push,
and release-question list cover those slices and no other.

- **One slice** → §6's single-slice path: no epic, the lone slice carrying the first link's Definition of Done.
- **Its Scope name** → the one §1 picked. An operator who renames it goes through §1's **A Scope name revision**.
- **No later link** → gets an anchor, a Definition of Done, a slice, a branch, or a run from this plan (INV-0264).

**Its own Reachable and release-risk lines.** Applies to the first link's Definition of Done. Pin a `Reachable:` line
and release-risk lines for the first link alone, by §1's **The reachability criterion** and **The release-risk
criteria**. Read the code first, and ask the operator only what the code cannot answer.

**The re-checked breakdown.** Applies once the operator accepts a cut. The cut changes the slice set, so run §5's
**A changed slice set** over the first link's slices, with the draft holding the first link's Definition of Done. Then
present the first link's breakdown, its `Reachable:` and release-risk lines included, for approval again, as §5 does
after a corrected structural verdict. Nothing is written to the store before that approval.

## The link records

**Writing them.** Applies once §6 has filed the first link's scope, before §6 settles a seeded intent. Write each later
link in chain order through `references/intent-handoff.md`'s `## Write, confirm, then delete`, the local file first.

- **The local file** → `.superdev/brainstorm/<scope slug>-link-<k>.md` for link `<k>`, the second link being `2`, with
  `status: ready` frontmatter, suffixed by that file's `## The fallback` where the name is taken.
- **The heading** → one line stating what that link delivers. It is the record's title.
- **A failed write** → the ready local file stays, by `## The fallback` (INV-0178).

**The Predecessor line.** Applies to every link record's body, as its first line under the frontmatter:
`**Predecessor:** <reference>`, in the store's own reference form.

- **The second link** → the first link's scope anchor.
- **Every later link** → the reference the previous link's write actually produced: its record's reference, or, where
  that write fell back, its local file's slug with any suffix.

**The body.** Applies to every link record. Under the Predecessor line it carries brainstorm's intent sections:

- **Problem statement** and **Goal** → the part of the feature's problem and goal this link answers.
- **Success criteria** → the Definition-of-Done lines `## The split` moved to this link, their slice tags dropped and
  any `(triage <reference>)` citation kept.
- **Rough scope + non-goals** → the cut slices' titles, one line each, marked as a starting cut for the link's own
  plan, and every prototype branch a cut slice's `spec` named, as plain text. Then the non-goals that bound this link.
- **A finding id** → one from a seeded sweep or review-tests record is cited `#<original record> F<n>`.

Leave out every `Design sketch:` line and every `Prototype:` line. Leave out every dropped direction and every
commitment this plan already gave a durable home (INV-0002).

**What the plan reports.** Applies to the closing message of a plan that cut a chain. Name every link written, each by
its record's reference or its local path, in chain order, beside the first link's next command.
