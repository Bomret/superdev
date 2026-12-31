<!--
  Attribution: the page structure, the before/after diagram, the Problem / Solution / Wins fields, and the
  diagram patterns below are adapted from the improve-codebase-architecture skill's HTML report, and the
  single-file rule from the prototype skill, both by Matt Pocock (https://github.com/mattpocock). Credit to
  their author.
-->

# Design sketch

A living HTML page that shows the operator the design the interview holds, and why. `skills/brainstorm/SKILL.md` and
`skills/plan/SKILL.md` read this once the operator said yes to their design sketch question, or asked for a page later.

**The reader.** Applies to every page. Write it for the operator running the interview. It draws what the feature is
made of and why it takes that shape. The epic's `## Slice graph` and `## Touch map` are unaffected by it.

**The diagrams carry the weight.** Applies to the page as a whole. The header and the before/after diagram alone show
what the design builds, what it changes, and why. The cards, the open question, and the screens are the detail under
that picture.

## The values

**The values.** Applies to every step below.

- `<main>`: the main working tree, resolved as `review-inline-fix.md`'s **The values** resolves it. Brainstorm and plan
  write here from whichever checkout they run in.
- `<name>`: the page's name. A page starts under a draft name `draft-<slug>` and takes the feature slug when plan opens
  the run under its Scope name (`## The name`).
- `<src>`: the source directory, `<main>/.superdev/design/src/<name>/`.
- `<page>`: the rendered page, `<main>/.superdev/design/<name>.html`.

## The name

**A new page takes a draft name.** Applies to the first write of a page. Run `node
"${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" design name <text>` with the intent's heading as `<text>`, or with the feature's working title where the
plan has no seeded intent, and use the name it prints. It prints a `draft-<slug>` name no page or source holds yet in `<main>`.

- Ensure `.superdev/` is in the repository's `.gitignore`, and add it when it is absent.

**The Scope name renames the page.** Applies to plan's opening of the run under the picked Scope name, which gives
the page a run root a cleanup reaches, and to every Scope name revision after it. Until then the page keeps its draft name,
which the intent's page line names. Run
`node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" design move <current name> <feature-slug>`, and print the page path it
prints. It moves the page and its source together and replaces any page and source already under `<feature-slug>`.

- It prints `missing` when neither the page nor the source exists, and moves nothing.
- It exits 2 on a name that is no slug, on a `draft-` target, and on a target equal to the current name.

## The cadence

**The page exists before the first option.** Applies to a page the operator asked for. Write the header and the before
and after diagrams you hold, and render, before the first direction or option is discussed.

**Re-render on a shape change only.** Applies to every later turn. Re-render only when a decision settles, or when
options that differ in shape are on the table. A message that re-rendered the page carries one line `Design sketch
updated: <what changed>`.

**One fact per fragment.** Applies to every write to `<src>`. Each update rewrites one fragment or adds one. Write
content only: the renderer owns the page skeleton, the stylesheet, the marks' colours, and each component card's
interactions.

## The source

**The fragment kinds.** Applies to every file in `<src>`. Write only these. The renderer refuses any other file, a
subfolder outside the list, and a link to a file elsewhere. It ignores dotfiles and editor backups (`*~`, `*.swp`).

| Fragment | Holds |
|---|---|
| `header` | field lines `problem:`, `solution:`, and `win:`, the last repeated once per win |
| `before.mmd` | the before diagram (`## The Mermaid subset`) |
| `after.mmd` | the after diagram |
| `decisions/<n>` | one decision card, `<n>` its number |
| `components/<name>` | one component card |
| `question/question` | the open question: `question:`, and `screen: <name>` for a screen question |
| `question/<letter>.mmd` | one option over the after diagram (`## Options`) |
| `question/<letter>.html` | one option of a screen question, a wireframe (`## Screens`) |
| `mockups/<name>.html` | one screen, a wireframe |

**A field line.** Applies to every card fragment: `header`, `decisions/<n>`, `components/<name>`, and
`question/question`. Write one `<field>: <text>` per line, and nothing else. The renderer refuses an unknown field, a
repeated field other than `win`, and a missing required field.

### Header

| Field | Required | What it says |
|---|---|---|
| `problem` | yes | one sentence: what hurts or is missing today, from the operator's intent |
| `solution` | yes | one sentence: what the design builds or changes to answer it |
| `win` | no | one gain of six words or fewer the operator can check after the merge, two to five lines |

**A win.** Applies to every `win` line. Name a concrete gain in the repository's own terms: "one reader of the ledger",
"reviews see the trace". It never reads as a generic quality, such as "cleaner code" or "easier to maintain".

### Before and after

**Draw every component the design touches, and the untouched components they talk to.** Applies to both diagrams.
Draw untouched neighbours plain. Leave out components neither touched nor adjacent.

- **Before** draws the system as it is. Components the design deletes appear here, marked `del`.
- **After** draws the system the design leaves. Added components appear here, marked `add`. Changed components appear
  in both, marked `chg` in both, so a plain node in either diagram is an untouched neighbour.
- **Each edge is labelled with its verb**, read from the component that starts the interaction: `reads`, `writes`,
  `calls`, `dispatches`, `subscribes to` are examples of the shape, not a closed list.
- **A design that only adds components** writes `after.mmd` alone. The renderer draws it full width.

**Mark what the code has not confirmed.** Applies to every node drawn before a check against the code. Add `class <id>
unverified`. Brainstorm draws the before diagram from what the conversation and a light read hold. Plan's grounding
corrects it and clears or fixes every unverified mark. A mark clears only once the code itself confirms its node: the
target architecture draws the intended system, so a node it alone confirms keeps its mark until the grounding reads
that node's code.

**Pick the diagram that shows the change.** Applies to every diagram.

| Diagram | Use it when |
|---|---|
| flowchart | the change is in who talks to whom: a new edge, a removed hop, a rerouted call |
| sequence diagram | the change is in order or count of calls: "before 4 round trips, after 1" |

- An `after.mmd` that is a sequence diagram takes no options and no component cards. The renderer refuses both and
  names the flowchart requirement.
- A diagram stays at 14 nodes or fewer.

### Decisions

**A decision card.** Applies to every design decision the interview settled that a reader of the diagram would
otherwise question: a component's placement, a contract between components, a data shape, a dependency the design
takes or refuses. Write one `decisions/<n>`, numbered in the order it settled. A choice left to the implementer gets
no card.

| Field | Required | What it says |
|---|---|---|
| `decision` | yes | the choice, as a short imperative: "Keep the trace writer in the hook" |
| `why` | yes | one sentence: the reason this choice wins |
| `instead of` | no | each alternative that lost, and in a few words why |
| `adr` | no | the ADR the decision rests on or reopens: its number and one line |
| `supersedes` | no | the number of an earlier decision this one reverses |

**A settled option leaves a card.** Applies after every `settle`. Write the next `decisions/<n>`, its `instead of`
naming each losing option and why it lost.

**A reversal supersedes.** Applies to a decision that reverses an earlier one. Give it `supersedes: <n>`, and leave
the earlier card as written. The renderer greys the earlier card and points it at its replacement.

**A reopened ADR.** Applies to a decision that reopens an ADR. Say so in its `adr` line, and name why the friction
warrants it.

### Components

**A component card.** Applies to every **component** the design adds, changes, or deletes. A component is a unit of the
repository that acts, such as a class, a package, a command file, a hook, or a service. Write one
`components/<name>`, its `name` field equal to the component's node label in the diagrams. The renderer derives the
card's status from that node's mark and lists its interactions from the after diagram's outgoing edges.

**Name each component in the implementation language's own terms.** Applies to every card's `kind` and `name`. Take
the word the language `docs/agents/toolchain.md` records uses: class, struct, module, trait, protocol, command, hook.

- **No recorded language** → plain component names and no invented terms. A card takes a plain `kind` word, or omits
  the field.

| Field | On which cards | What it says |
|---|---|---|
| `kind` | every card, where the language has one | the language's word for this kind of component |
| `name` | every card, required | the component's node label, in `CONTEXT.md`'s vocabulary |
| `why` | every card, required | one sentence: why the design adds, changes, or deletes it |
| `now` / `after` | changed cards, required there | what the component does today, and what it becomes |
| `shapes` | where the language has them | the domain shapes this component introduces, comma-separated |

- A card names a node marked `add` in the after diagram, `chg` in both diagrams, or present only in the before
  diagram. The renderer refuses a card naming an unmarked node, a node no diagram holds, or a label two nodes share.
- A card with no `shapes` field is correct in a repository whose language has no shapes.

## Options

**An open question draws its options.** Applies to a question the interview holds where the options differ in shape.
Write `question/question` and one option per file, at least two. The renderer draws each option as the whole current
after diagram with that option's changes marked, side by side under the question.

**An option is a delta.** Applies to every `question/<letter>.mmd`. Its first line is `flowchart TB`. Each later line
is `+ <node or edge line>` or `- <node or edge line>` in `## The Mermaid subset`.

- The renderer matches each line by parsed element: a node by its id, an edge by its source, target, and label.
- It refuses a `-` naming an element the after diagram lacks, and a `+` naming one it already holds.
- A `-` of a node also removes every edge of that node, each on its own `-` line.

**Settle with the verb.** Applies once the operator picks an option. Run `node
"${CLAUDE_PLUGIN_ROOT}/scripts/sketch-render.js" settle <src> <letter>`. It applies the option to `after.mmd`, or
writes a screen option to `mockups/<screen>.html`, removes `question/`, and renders the forming page.

- Exit 0 → it prints the page path. Write the decision card (`### Decisions`).
- Exit 1 → the option or the render was refused, and `after.mmd` and `question/` stand as they were. Correct the
  named fragment and settle again.
- Exit 2 → a mistaken call: no `question/`, no option of that letter, or a `<src>` the renderer refuses.

## Screens

**A screen is a wireframe.** Applies to every `mockups/<name>.html` and every `question/<letter>.html`. Build it from
the wireframe vocabulary alone. The renderer draws it grey and plain, so it never looks like the finished product.

| Part | Allowed |
|---|---|
| elements | `div`, `span`, `p`, `ul`, `li` |
| attribute | `class="…"` alone, its value quoted |
| classes | `wf-screen`, `wf-box`, `wf-text`, `wf-button`, `wf-input`, `wf-image`, `wf-list` |
| entities | `&amp;`, `&lt;`, `&gt;`, `&quot;` |

- A `p` holds text and `span` only, a `ul` holds `li` only, and every element closes.
- The renderer refuses any other element, class, attribute, entity, a comment, and a self-closing tag.

**A screen question.** Applies to options that are alternative screens. Give `question/question` a `screen: <name>`
line, and write every option as `question/<letter>.html`. `settle` writes the chosen one to `mockups/<name>.html`.

## The Mermaid subset

**Write only what the renderer draws.** Applies to `before.mmd`, `after.mmd`, and every option line. The renderer draws
the flowchart and the sequence diagram below and nothing else, and refuses any other line, naming the fragment and the
line. Give each node or participant a short id and its component name as the label.

- **A flowchart.** The first line is `flowchart TB`. A node is a rectangle, `A[Label]` or `A["Label"]`, written on its
  own line or as either end of an edge. An edge is `A --> B` or `A -->|verb| B`, one edge per line. A node named only
  in an edge takes its id as its label.
- **The marks.** `class <id>[,<id>…] <mark>`, the mark `add`, `chg`, `del`, or `unverified`. A node takes one of
  `add`, `chg`, `del`, and `unverified` beside it. The page owns the marks' colours, and the renderer refuses a
  `classDef` naming one.
- **A class of your own.** `classDef <name> fill:#<hex>,stroke:#<hex>,stroke-width:<n>px;`, the hex 3 or 6 digits.
- **A sequence diagram.** The first line is `sequenceDiagram`. A participant is `participant A` or `participant A as
  Label`. A message is `A->>B: text`, a call drawn solid, or `A-->>B: text`, a reply drawn dashed. A band is
  `rect rgb(<r>,<g>,<b>)`, each value 0 to 255, then the messages it wraps, then `end`, never nested.
- **Both.** `%%` starts a comment line. Blank lines and indentation are free.

**Labels show as written.** Applies to every node label, edge verb, participant label, and message text. Every
character shows as written.

- Quote a label that holds punctuation: `A["scope.js dod-line"]`.
- Write an angle bracket as Mermaid's entity code `#lt;` or `#gt;`: `A["Map#lt;K,V#gt;"]` shows `Map<K,V>`.

## The prose on the page

**Prose is sparse and plain.** Applies to every line of fragment text. A diagram that needs a paragraph to be
understood is redrawn, not explained.

- `problem`, `solution`, and every `why` line is one sentence. Every other line runs to six words or fewer where it
  can.
- Component names come from `CONTEXT.md`'s vocabulary, and the diagrams and the cards use the same name, never a
  synonym. A concept the glossary lacks is reported, never renamed.
- `now` and `after` state behaviour, never a diff of the file.

## The renders

**Render the forming page.** Applies after every write the cadence calls for. Run `node
"${CLAUDE_PLUGIN_ROOT}/scripts/sketch-render.js" <src>`, and print `<page>` the first time it exits 0. The forming
page reloads itself every five seconds, so the operator's open tab follows each render.

- **Exit 1** → the renderer refused the source and kept the last good page. Its stderr line names the fragment, and
  the line where one line holds the fault. Correct that fragment and render again.
- **Exit 2** → the call was wrong: `<src>` is not a directory directly inside `.superdev/design/src/`, or its name is
  no slug. Fix the call and render again.

**Render the final page for approval.** Applies to plan §3, once the grounding settled every unverified mark (**Mark
what the code has not confirmed**). Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/sketch-render.js" --final <src>`, print
`<page>`, and wait for the operator's approval.

- The final page carries no reload.
- **Exit 1** → the renderer refused an unverified mark, an open question, or another fault, and left no page. Fix
  the named fragment and render the final page again.
- **A correction** edits the named fragment and renders the final page again.

**The page is throwaway.** Applies to `<src>` and `<page>`. Neither enters the epic, the pull request, or the
knowledge base, and `/superdev:document` never reconciles them. Abandon and scope-prune remove them with their scope; plan names the rest.
