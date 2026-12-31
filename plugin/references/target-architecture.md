<!--
  Attribution: the deep-module vocabulary below is distilled from mattpocock/skills' codebase-design skill (MIT).
  Credit to its author.
-->

# Target architecture — the form and the deep-module vocabulary

A repository's **Target architecture**, the shape its code is meant to have, lives in `docs/architecture.md`. This file
states its form and the vocabulary its readers share. `/superdev:plan` writes the file by this form, the doc pass
corrects its dead paths and its Divergences part (`doc-pass.md`'s **The target architecture**), and every other reader
judges a file by it.

## The form

**The marker.** Applies to every reader of a file at `docs/architecture.md`. The file is a target only when it opens
with a well-formed frontmatter block that holds the key `document: target-architecture` with that exact value. Plan
writes no other key. Another key a person added changes no verdict.

```markdown
---
document: target-architecture
---
```

**The parts.** Applies to every target. Below the marker the file holds four parts, each under its own `##` heading:
Modules, Rules, Seams, and Divergences.

**Modules.** Applies to the Modules part. A table lists every module with these columns:

| Module | Paths | Responsibility | Interface |
|---|---|---|---|
| the module's name | the paths its code lives in | what it is for, in one line | what callers use |

**The dependency diagram.** Applies to the Modules part. A Mermaid `flowchart` beside the table draws the dependencies,
an arrow from caller to callee, and a dotted arrow for an event. Every node is a module the table holds. Every edge is
a dependency between the table's modules.

**Rules.** Applies to the Rules part. Each rule the shape may never break lives in `docs/invariants.md` as a `Class:
architecture` entry. The target cites each one that governs its shape by its id alone, such as `INV-0042`. It restates
no rule's text.

**Seams.** Applies to the Seams part. A table lists every seam with these columns:

| Seam | Module | Adapters | Why it is a seam |
|---|---|---|---|
| the seam's name | the module whose interface it is | each adapter behind it | what varies across it |

**Divergences.** Applies to the Divergences part. A table lists every place the code differs from the target, with
these columns:

| Where | Target | Code today | Migrate by |
|---|---|---|---|
| the paths that diverge | what the target says there | what the code does there | the migration a plan named, or empty |

**Code today.** Applies to the whole file. The Divergences part's code-today cells are the only description of the
current code the file holds. Every other line states the target. The slice a plan names for a divergence's migration
removes that divergence's row.

## The deep-module vocabulary

**The terms.** Applies to every reader of a target, and to the planner, the implementer, and the reviewer when they
weigh structure. Use each term in this sense alone:

- **Module** — a unit with an interface and an implementation, at any scale: a function, a package, or a slice of
  the system through every tier. The design sketch's **Component** (`design-sketch.md`'s **A component card**) is a
  different thing, and keeps its own name.
- **Interface** — everything a caller must know to use a module: its signatures, its invariants, its errors, and its
  ordering rules.
- **Implementation** — the code behind the interface, which a caller never needs to know.
- **Depth** — how much behavior a module holds per unit of interface. A **deep** module holds much behind a small
  interface. A **shallow** module's interface is nearly as large as what it does.
- **Seam** — a place where behavior can change without an edit at that place, such as an interface a module calls
  through.
- **Adapter** — one concrete implementation that sits behind a seam.
- **Leverage** — what a caller gains from a deep module: much behavior for little interface learned.
- **Locality** — what a maintainer gains from a deep module: a change, a defect, or a piece of knowledge stays in one
  place.

**The principles.** Applies wherever the terms apply. Judge a module by these:

- **Depth is a property of the interface.** A module is deep or shallow by what its interface exposes, never by its
  line count.
- **The deletion test.** Imagine the module deleted. Complexity that comes back across its callers means the module
  earned its keep. Complexity that vanishes means the module was a pass-through.
- **The interface is the test surface.** Tests reach a module through its interface, so a test survives a change to
  the implementation.
- **One adapter is a hypothetical seam, two make it real.** A seam with one adapter is indirection with no variation
  behind it. A second adapter proves the seam.
