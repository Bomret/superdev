# 0319: The design sketch renders its diagrams at write time

**Status:** Accepted

**Supersedes:** [ADR 0266](0266-the-design-sketch-draws-the-design-and-states-why.md).

**Amended by:** [ADR 0324](0324-the-design-sketch-lives-through-brainstorm-and-plan.md), which replaces the single-file
source with a directory of fragments the renderer assembles.

## Context

ADR 0266 gave the design sketch drawn diagrams through one `<script type="module">` that imports Mermaid from
jsDelivr when the page opens. It accepted that a page opened without the network shows each diagram as its source
text. Its premise was that the operator opens the sketch on the machine that planned, so the fallback is rare.

The premise fails in the viewer the operator uses most. The Claude desktop app opens a local HTML file in its
Browser pane as a `data:` URL with no network access. Scripts run there and inline SVG draws, but the jsDelivr import
fails, so every Mermaid diagram shows as source. A browser without the network fails the same way. Observed on
2026-12-09 in the Claude desktop app's Browser pane, with the unmodified skeleton of `references/design-sketch.md`:

- The skeleton over HTTP and over `file://` in Chrome draws both diagrams.
- The same file in the app's pane shows both diagrams as source text.
- A Mermaid syntax error draws Mermaid's error box and never leaves source text, so source text means the script did
  not run.
- A page with Mermaid inlined is refused by the app's pane as too large: the full bundle (5.3 MB) and
  `@mermaid-js/tiny` 12.4.1 (2.9 MB), the smallest official build.
- A page that loads Mermaid from a file beside it shows source text in the app, because a `data:` URL resolves no
  relative `src`.
- A page whose diagrams were rendered once and saved as inline SVG with the script removed (38 KB) draws fully in the
  app.

The operator then approves a design they have not seen, which is the approval ADR 0036 exists to get.

## Decision

The design sketch renders its diagrams when it is written, and the page the operator opens carries static SVG.

- **Two files.** The agent writes the sketch's source to `.superdev/design/src/<feature-slug>.html`: the page with
  each diagram as a `<pre class="mermaid">` block, and no `<script>`. `plugin/scripts/sketch-render.js` reads the
  source and writes `.superdev/design/<feature-slug>.html`, each block replaced by inline SVG. A correction edits the
  source and renders again. The rendered page is a function of the source, and the agent never reads SVG back.
- **A fixed Mermaid subset.** The renderer draws the flowchart and the sequence diagram the reference prescribes, and
  nothing else. A block outside the subset or a syntax error makes it exit non-zero, naming the block and the line.
  A `<script>` in the source makes it exit non-zero, naming the line. Either way it writes no page.
- **Layout by a vendored dagre.** Flowcharts are laid out by `@dagrejs/dagre`, the layout library Mermaid's own
  flowcharts use, shipped unmodified as its self-contained `dist/dagre.min.js` under `plugin/vendor/dagre/` with its
  license, and loaded through Node's `vm`. Sequence diagrams need no layout engine and are drawn directly.
- **Label widths without a browser.** Labels are set in a monospace font and sized at 0.6 em per character. Each
  `<text>` carries `textLength` and `lengthAdjust="spacingAndGlyphs"`, so every viewer fits the glyphs to the computed
  width.
- **No browser and no network.** The renderer needs only `node` and the shipped tree. The written page carries no
  script and makes no network request.

## Why

A page that needs nothing when it opens draws in every viewer, the app's pane included. Rendering needs a layout
engine, and the only place superdev can rely on one is Node, its existing prerequisite. dagre runs in Node with no
DOM, weighs 49 KB, and gives the edge routing ADR 0266 wanted from Mermaid. A separate source keeps the correction
loop on Mermaid text, so a second render never meets a page it drew itself.

## Considered options

- **Inline Mermaid in the page.** Offline in a browser. Lost because the app's pane refuses the page as too large, at
  2.9 MB and at 5.3 MB.
- **Mermaid as a file beside the page.** Lost because the app loads the page as a `data:` URL, so a relative `src`
  resolves nowhere.
- **Render once in a local Chromium-family browser, headless.** Proven to produce a page the app draws. Lost because
  superdev cannot assume a Chromium-family browser is installed.
- **An external render service** (mermaid.ink, Kroki). Lost because it sends the design's content to a third party.
- **Serve the sketch over a local HTTP server, or open it in the default browser.** Lost because it helps only the app
  case and not an offline browser, and the sketch opens with no local server.
- **Render at open time with dagre inlined** (about 60 KB of script per page). Exact text metrics. Lost for now
  because every page would carry script and the app pane's size limit between 38 KB and 2.9 MB is unmeasured.
- **Keep the source in the rendered page** (`<template data-mermaid>` beside each SVG). One file. Lost because every
  correction reads the SVG back into the agent's context, and the renderer must tell its own output from new source.
- **The package's CommonJS build** (`dist/dagre.cjs`). Lost because it requires `@dagrejs/graphlib` as a second
  package, which an install without `node_modules` cannot resolve unless the vendored code is changed.
- **Monospace widths alone, or a width table for a proportional font.** Lost because only `textLength` guarantees a
  label fits its box whatever font the viewer picks.

## Consequences

superdev ships a renderer and third-party code: `plugin/vendor/` holds dagre unmodified with its license, and every
`NOTICE` copy names it. Raising dagre's version replaces the vendored file. The Mermaid the agent writes is held to
the subset, so a diagram shape outside it is refused at write time instead of drawn badly. `.superdev/design/`
holds one source and one page per feature slug, the source under `src/`, so a reader listing the folder's
top-level `.html` files sees one page per sketch. INV-0054 states the rendered page's self-contained rule.
