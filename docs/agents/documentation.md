# Documentation: in-repo technical docs

Durable in-repo docs live as a hierarchy of `AGENTS.md` files (this repo has a root `AGENTS.md`, plus
`scripts/AGENTS.md`, `plugin/references/AGENTS.md`, and `mods/superdev-view/AGENTS.md`). The optional knowledge base is a separate
concern, see `docs/agents/knowledge-base.md`.

- **Hierarchy.** Root `AGENTS.md` holds project-wide instructions and the top-level index. Add a child
  `AGENTS.md` when a subtree becomes a durable boundary with its own purpose, rules, workflow, or
  verification.
- **Read before editing.** Walk the `AGENTS.md` tree from root to the area you touch, and follow local
  rules.
- **Update after meaningful changes.** When structure, ownership, workflow, or a child index changes,
  update the parent `AGENTS.md`. When a change alters local contracts or operating rules, update the
  nearest owning child `AGENTS.md`.
- **Keep it operational.** Concise, current, stable contracts, not diary entries. Broad rules in parent
  docs, concrete details in child docs. **Delete stale or contradictory text immediately.** Write present-tense, state-of-the-world prose, with no history.
- **Single-source.** A derivable or shared fact (a name-list, a described behavior) lives in exactly one
  owning place. A directory is the list of its members, and each member's own file states its
  contract. Every other doc links to the owning place instead of restating the fact. The one derived copy is the
  `## Agent skills` block of the root `AGENTS.md`: it states the project rules of its topics and links the
  document that owns each. Correct the block from the document, never the document from the block.

## Where decisions are recorded

`/superdev:plan` records ADRs (`docs/adr/`), the glossary (`CONTEXT.md`), the
invariant register (`docs/invariants.md`), and the target architecture (`docs/architecture.md`) in their conventional locations, and the `AGENTS.md` tree indexes and points to them. `/superdev:document`
runs the **documentation pass**: it brings the affected `AGENTS.md` (and other in-repo docs) up to the current
state and removes stale text. It is the third command of the implement
chain (`/superdev:implement`, then `/superdev:review`, then `/superdev:document`, then
`/superdev:submit-pr`), and it also runs on demand at any time.

## Rejected requests

Optional. `.out-of-scope/<concept>.md` records ideas deliberately rejected — one file per **concept**,
never per request, each stating the request shape and why it stays out of scope. `/superdev:plan` reads
the directory before an interview commits to building, and `/superdev:brainstorm` before it explores
directions, both matching by concept rather than keyword. Two
rules keep it useful: the reason must be durable ("too busy right now" is a deferral, not a rejection —
don't record it), and an idea closed because it is **already implemented** never goes here — that is a
built feature, and recording it would poison the check with false rejections. The doc pass maintains the
entries like any other doc. No rejections yet → no directory; never scaffold an empty one.

## Writing standard

**Standard:** `controlled`

The doc agents write prose to `${CLAUDE_PLUGIN_ROOT}/references/controlled-prose.md` (ADR 0012). It binds
only the prose an agent writes or rewrites in a dispatch. A breach of the standard alone is no reason to
rewrite accurate text, so docs converge on the standard as they are touched.

With any standard and with none, a documentation pass also rewords accurate text to remove a defect it can
name. `plugin/references/doc-pass.md`'s `## Clarity edits` states the defects and the limits (ADR 0373).

`README.md`'s hero is voiced prose, and is exempt by the standard's own
scope rule. The reference material below it is not exempt.

The plugin's own prompt prose in `plugin/skills/`, `plugin/agents/`, and the non-`AGENTS.md` files in
`plugin/references/` sits outside the standard's `## Scope` list. Root `AGENTS.md`'s prompt-architecture
rules govern it, and a review applies the controlled-prose sections that
`plugin/references/prompt-prose-form.md` cites to its governed bodies and the reference sections they direct
their reader to read. Those files appear in the `## Audit set` below for claim grounding, which is a
separate pass from the writing standard.

### Declare per language

- **Spelling:** American English.
- **Compound formation:** hyphenate a multi-word modifier before the noun it modifies (`test-first
  discipline`, `read-only reviewer`). Leave it open elsewhere.
- **Numbers and dates:** numerals from 10 up, words below. Dates as `YYYY-MM-DD`.
- **Quotation marks:** straight double quotes. Interface text, paths, and identifiers take backticks
  instead of quotes.
- **Case and possessive forms:** the possessive of a singular noun takes `'s` (`hook's`). The possessive
  of a plural noun ending in `s` takes `s'` (`hooks'`).

Untranslated terms do not arise in an English repo, so this repo leaves that one unanswered.

## Audit set

`/superdev:document audit` reads the files below in addition to the default set. The default set
is `AGENTS.md`, `README.md`, `CONTEXT.md`, `docs/invariants.md`, `docs/architecture.md`, and each live wiki page the
outline names. It leaves out a placeholder entry, an aggregate page, and a page that another scope has staged.

- `plugin/skills/*/SKILL.md`
- `plugin/agents/*.md`
- `plugin/references/*.md`
- `RELEASING.md`
- `docs/known-issues.md`
