<!--
  Attribution: the AGENTS.md-hierarchy documentation approach below is inspired by
  DOX, by agent0ai — https://github.com/agent0ai/dox. Credit to its author.
  The convention is distilled in its own words; DOX is not required to be installed.
-->

# Documentation: in-repo technical docs

How this repo keeps durable **in-repo** technical documentation. (The optional external/local
knowledge base is a separate concern — see `docs/agents/knowledge-base.md`.)

Technical docs live in the repo as a hierarchy of `AGENTS.md` files:

- **Hierarchy.** The root `AGENTS.md` holds project-wide instructions + the top-level index. A child
  `AGENTS.md` holds local rules for a subtree, created when a folder becomes a **durable boundary**
  with its own purpose, rules, workflow, or verification.
- **Read before editing.** Walk the `AGENTS.md` tree from the root down to the area you'll touch; follow
  the local rules — don't edit blindly.
- **Update after meaningful changes.** When structure, ownership, workflow, or a child index changes →
  update the parent `AGENTS.md`. When a change alters local rules → update the child.
- **Keep it operational.** Concise, current, stable contracts — not diary entries. Broad rules in
  parent docs, concrete details in child docs. **Delete stale or contradictory text immediately**;
  don't narrate history. Present-tense state-of-the-world prose.
- **Single-source.** A derivable or shared fact (a name-list, a described behavior) lives in
  exactly one owning place. Every other doc that needs it links to the owning place instead of
  restating it — a restated fact drifts the moment the owning place changes. The one derived copy is the
  `## Agent skills` block of the root instruction file: it states each rule of `docs/agents/` in full and links
  the document that owns it. Correct the block from the document, never the document from the block.

## Rejected requests

Optional. `.out-of-scope/<concept>.md` records ideas deliberately rejected — one file per **concept**,
never per request, each stating the request shape and why it stays out of scope. Read the directory before
you commit to building something or explore directions for it, matching by concept rather than keyword. Two
rules keep it useful: the reason must be durable ("too busy right now" is a deferral, not a rejection —
don't record it), and an idea closed because it is **already implemented** never goes here — that is a
built feature, and recording it would poison the check with false rejections. Maintain the entries like any
other doc. No rejections yet → no directory; never scaffold an empty one.

## Writing standard

**Standard:** `<controlled | <repo-relative path> | none>`

The prose style for documentation that is written or rewritten. One of:

- `controlled`: a language-neutral controlled-writing rule set: short sentences, one meaning per term, and
  active voice. The automated workflow carries the full rules.
- a repo-relative path (for example, `docs/style-guide.md`): the project's own guide.
- `none`: no standard.

It binds only the prose you write or rewrite. A breach of the standard alone is no reason to rewrite accurate
text, so docs converge on the standard as they are touched.

With any standard and with none, a documentation pass also rewords accurate text to remove a defect it can name: a
fact stated twice, words that carry no information, a sentence with two readings, or structure that hides the point.
Length is never such a defect, and the rewording loses no fact.

## Audit set

Optional, and used only by the automated workflow's documentation audit. The audit reads a default set: the
`AGENTS.md` hierarchy, `README.md`, `CONTEXT.md`, the invariant register and a marked target architecture where
present, and the knowledge-base pages. Those pages are the local pages of a
`docs/kb/`, or each live page the outline of a remote knowledge base names, except a placeholder entry, an
aggregate page, and a page that another feature has staged. It adds every glob listed here:

- `<repo-relative glob>`

List the documentation that default set does not reach: a `docs/` guide tree, a release runbook, prose
that is itself the product. Nothing outside the default set → the section is absent, and the audit reads
the default set alone and says so in its report.

## Where decisions are recorded

- The glossary is `CONTEXT.md`, decision records are under `docs/adr/`, invariants are in the register
  `docs/invariants.md`, and the target architecture is `docs/architecture.md`. The `AGENTS.md` tree indexes and
  points to them.
- A documentation pass brings the affected `AGENTS.md` and other in-repo docs up to the current state and
  removes stale text. It follows the review of a change and comes before its pull request, and it also runs on
  demand.
