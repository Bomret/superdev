# 0324: The design sketch lives through brainstorm and plan

**Status:** Accepted

**Amends:** [ADR 0036](0036-the-plan-sketches-its-design-before-it-decomposes.md) (its timing and its trigger),
[ADR 0319](0319-the-design-sketch-renders-its-diagrams-at-write-time.md) (its single-file source).

## Context

ADR 0036 placed the design sketch at `/superdev:plan` §3: offered once, after the grounding, after every interview
decision, and before decomposition. The operator judges the agent's proposals from prose until then. A design they
would correct on sight is already agreed in prose when the picture appears, and correcting it reopens the interview.
`/superdev:brainstorm` shows no picture at all. The operator also has no shared artifact to point at when they voice an
idea of their own.

ADR 0319's source is one HTML file the agent writes whole, its stylesheet included (about 4.9 KB per page). A page
rewritten on every change would cost that each time.

Verified 2026-12-10: a `<meta http-equiv="refresh">` with no URL reloads a `file://` page and keeps its scroll
position in Chrome (headless, this machine) and Safari 26 (manual check). The Claude desktop app's Browser pane loads a
local file as a `data:` snapshot, so it shows no refresh.

## Decision

The design sketch is a living page that brainstorm and plan keep from the first option to plan §3's approval.

- **The trigger.** Brainstorm asks once, right after the problem is confirmed. Plan asks once at its interview start,
  unless the seeded intent names a page that exists, which plan takes over. The agent recommends no for a mechanical
  idea. An unattended run reads the question as no. The operator may ask for a page at any later point. Plan §3 asks
  no sketch question: on yes it runs the grounding and shows the page for approval.
- **The cadence.** The page is re-rendered only when a decision settles or options that differ in shape are on the
  table. Each re-rendering message names what changed.
- **The source.** A directory of fragments, one fact each: a field-line header, a before and an after diagram, an open
  question holding one option per file, field-line decision and component cards, and wireframe mockups. An option is a
  `+`/`-` delta over the after diagram, and the renderer's `settle` verb applies the chosen one. A component card's
  interactions are derived from the after diagram's edges. A decision card may supersede an earlier one.
- **The renderer owns presentation.** It assembles the page from the fragments, inlines a stylesheet shipped with the
  plugin, and adds a five-second refresh while the page is forming. The approved final render carries no refresh.
  While forming, a refused render keeps the last good page. The final render refuses an unverified mark or an open
  question and leaves no page on a refusal.
- **Wireframes.** A mockup uses a closed set of wireframe classes and elements, so it never looks like the finished
  product.
- **The location and the name.** The page lives in the main working tree's `.superdev/design/`. It starts as
  `draft-<slug>` from the intent, and plan renames it to the feature slug when it opens the run under the picked label, so
  every page under a feature slug has a run root a cleanup reaches. An intent carries the name only. No feature slug starts with `draft-`.
- **Cleanup.** Scope abandon, intent abandon, scope-prune's reap, and both inline off-ramps remove the page and its
  source. A brainstorm stopped before ready keeps it. A plan that ends before it opens a run removes a page it created itself. Scope-prune's reap deletes a reaped scope's page and source
  on the same verdict as the run root and follows no link, which amends INV-0076's list of places the reaping hooks
  delete in.

## Why

A picture the operator sees while options are open is what lets them judge an option by its shape and correct a design
before it is agreed. A delta over the after diagram shows each option in the context of the whole design and states
no fact twice. Fragments and a renderer-owned stylesheet make each update cost the fragment that changed, and the
closed fragment vocabulary keeps presentation out of the agent's hands. The main working tree is where abandon,
scope-prune, and prototypes already resolve `.superdev/`.

## Considered options

- **Per-question option pages, with no running picture.** Cheaper. Deferred: the open-question section covers it, and
  it gives no picture of the design held so far.
- **The page and the prototype merged into one scripted page in a worktree.** Rejected for now: it drops the no-script
  rule ADR 0319 rests on and puts a worktree under every brainstorm.
- **A Claude artifact as host for a UI-variant prototype.** Deferred: it overlaps only the prototype detour's UI half,
  and its availability outside the desktop app is unverified.
- **HTML card fragments.** Flexible. Lost because the agent then writes markup on every update, and deriving
  interactions or supersession means parsing HTML.
- **Options as standalone local subgraphs.** Plain Mermaid. Lost because each subgraph restates nodes of the after
  diagram.
- **The agent applying a settled delta by hand.** No verb. Lost because it is a second implementation of what a delta
  means, and the settled diagram can drift from the overlay the operator saw.
- **A second sketch question at plan §3 after an early no.** Lost because it restores the late one-shot sketch, and the
  operator can ask for a page at any point.
- **Deleting the page on every refused render.** One rule. Lost because an auto-refreshing tab goes blank mid-interview.
- **The invoking checkout as the page's home.** Lost because brainstorm and plan in two checkouts would not share the
  page, and abandon and scope-prune look only in the main working tree.
- **A compatibility shim for the single-file source.** Rejected by the pre-1.0 rule.

## Consequences

The sketch reference serves brainstorm and plan alike. The renderer grows a fragment assembler, a field-line parser,
a delta overlay, a wireframe check, and a `settle` verb. Abandon removes a source directory instead of a file, and
scope-prune newly removes the page and its source. A sketch source an older release wrote as one file is no longer read.
