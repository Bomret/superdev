# 0338: A question goes on the card only when it fits a click

**Status:** Accepted

**Amended by:** [ADR 0345](0345-a-merge-approval-in-the-operators-own-words-is-recorded-with-transcript-proof.md),
which records an approval in the operator's own words, qualifying decision 5.

**Amended by:** [ADR 0341](0341-the-step-agent-registers-its-ship-question.md), which makes the ship question's
registered yes label `Yes, ship it` count when typed, qualifying decision 5.

**Amends:** [ADR 0122](0122-interview-options-are-vetted-before-they-are-offered.md), whose vetting stands and whose
composed questions are asked in prose.

## Context

`references/cross-exam.md` sent every question that resolves to discrete options through `AskUserQuestion`, so long
composed interview questions and their answers were squeezed into the card. Some operators would rather answer every
question in their own words. Claude Code removes a tool from context when a deny rule names it bare. In `dontAsk` mode it denies
`AskUserQuestion` calls even when they are allowed. The permissions docs state it
([permissions docs](https://code.claude.com/docs/en/permissions.md), checked 2026-12-18: "A bare tool name like `Bash`
removes the tool from Claude's context entirely", for every tool except `EndConversation`). With the card gone, no ship question could be answered, so
the operator could not reach the merge from the chain.

## Decision

1. `references/question-form.md` owns the form of every question superdev asks, and every skill or reference that asks
   cites it.
2. A composed question, worded by the agent with its recommended answer, goes in prose.
3. The card carries only a required question, and only when it fits a click. The question is one sentence on one line.
   Each label is one to five words. Each description is one sentence. Context and evidence go in prose above the
   card. A required question whose options cannot be that short goes wholly in prose.
4. Where `AskUserQuestion` is absent, or a call to it is denied, every question goes in prose. Its options are listed, and
   the answer is taken in the operator's own words. A conducted run keeps its relayed stop, which no headless session can
   replace with a prose question.
5. The ship question keeps its card where the card is available, and its explicit yes records consent as before
   (ADR 0334). Asked in prose, it names a typed `/superdev:ship <slug>` as the yes, which the consent hook already
   records. No typed reply equal to a yes label records consent.
6. The main loop picks a relayed question's form itself, by the same limit, from the question and the option lines
   above the step marker.

## Considered options

- **A typed reply equal to the ship question's yes label records consent.** Lost: it needs a new consent path bound to
  the session and the question, with guards against a yes typed for another question. A typed
  `/superdev:ship` is already recorded under the existing guards.
- **The step marker carries the question's form.** Lost: every relayed question is a required question, so the limit
  alone decides its form, and the main loop can apply it without an edit to every step agent and the marker grammar.
- **The rule as a section of `cross-exam.md`.** Lost: the skills that ask required questions outside an interview
  would cite a file that owns interview discipline they never run.

## Consequences

- An operator switches superdev to prose with one deny rule. In their user settings it holds for every project.
  In a project's `.claude/settings.local.json` it holds for that project alone. The rule also removes the card from every other
  plugin and from Claude Code itself.
- A prose operator ships by typing `/superdev:ship <slug>`; a typed "yes" records nothing and the main loop names
  the command.
