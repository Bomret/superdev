# Question form

**Who reads it.** Applies to every skill, reference, and main loop that asks the operator a question. Read this file whole before the first question. It owns the form a question takes, a **Card** or prose (ADR 0338, INV-0260). The asking file owns the question, its options, and what each answer does.

## The two kinds

**A composed question.** Applies to a question you word yourself in an interview (CONTEXT.md *Composed question*). Ask it in prose, always. `cross-exam.md` owns what it carries: the vetting shown before it, the recommended answer and its reason first, and the two-option cap.

**A required question.** Applies to a question a skill requires by name (CONTEXT.md *Required question*). It keeps its fixed option set and is asked every time, in either form. Its form follows **The card limit**.

## The card

**The card limit.** Applies to a required question while `AskUserQuestion` is available. Ask it on a card only when all of these hold. Otherwise ask it wholly in prose per `## Prose`.

- The question is one sentence on one line: text with no line break. A required question whose options name findings, drafts, or records by name rarely fits, so it goes in prose.
- Each option label is one to five words.
- Each option description is one sentence.

**Context above the card.** Applies to every card. Put the context and the evidence in prose above the card, in the same message. The card carries the question and its options alone.

**A registered question.** Applies to a question whose text a verb recorded before it is asked: the ship question, which the step agent registers with `scope.js consent pending` before its marker (ADR 0341). Ask that text unchanged, and use the recorded yes label `Yes, ship it` unchanged. The question is one short sentence and its labels are short, so it always fits a card. Asked in prose, where `AskUserQuestion` is absent or denied, its yes is `Yes, ship it` typed as the reply.

## No card

**The card is gone.** Applies when `AskUserQuestion` is not among your tools, and when a call to it comes back refused by a permission rule or mode. Ask every question in prose per `## Prose` from then on in this session. A refused call is no answer, so ask that same question again in prose.

**A dismissed card.** Applies to a card the operator dismissed or rejected without picking an option. Read it as a no to that question. Ask it again in no form.

## Prose

**The prose question.** Applies to every question asked in prose. End your message on it, with its context above it. List every option as its own line, each with a label the operator can type and what choosing it does. Mark the recommended option first where the asking file names one.

**The prose answer.** Applies to the operator's reply to a prose question. Read it in the operator's own words: a label, an option's number, or a sentence that picks one. Act on the option it picks, as the asking file states for that option.

**Several picks.** Applies to a prose question that offers several picks at once, such as a ranked list of findings. Say how to pick several, one, or none, such as by numbers or `none`. Keep the list's ranking and what a pick means, exactly as the card form states them.

**An acting question.** Applies to a prose question whose yes deletes, pushes, discards, resumes, overrides a wait, or starts a costly run. Act only on an unambiguous yes to that option. Read every other reply as no.

**Every option acts.** Applies to a prose question each of whose options changes something, so no option means no. Ask an unclear reply once more, listing the labels to type. A reply still unclear ends the command changing nothing, as a refusal ends it, except inside the conductor's prose
window (**The conductor's prose window**).

**The turn waits.** Applies to a turn that ends on a prose question. The command has not ended. `response-shapes.md`'s `## The Next block` owns what that turn prints.

## Postures

**No operator to ask.** Applies to a run under `--unattended` or `--chained`, and to a headless `claude -p` session. Ask no question in either form. A point that would ask blocks or ends as the asking file states for that posture, and no session ends on a prose question waiting for a reply.

**A conducted run.** Applies to a run under `--conducted`. A point that would ask makes a relayed stop per `scope-mode.md`'s `## Conducted`. The conductor asks the relayed question by this file.

**The conductor's prose window.** Applies to the conductor (`skills/conduct/SKILL.md`). While any participant session runs or a wait or a poll is pending, it asks every question in prose, and it asks every relayed question and every ship question in prose whatever runs, per that skill's **The prose window**. This file's card rules hold for it only while no session runs and nothing is pending. Inside the window it asks an unclear reply again without bound, so **Every option acts**' end of the command holds for it only outside the window.
