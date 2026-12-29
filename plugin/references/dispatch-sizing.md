# Dispatch sizing

**Dispatch sizing.** Applies to every reader of this file. You are a **dispatcher**: the main loop, a step agent, or a
parent agent about to start a superdev agent (CONTEXT.md, ADR 0357, INV-0282). This file owns the model and the effort
that dispatch runs at, and the note that tells the operator about them.

## The size

**The instruction.** Applies to every `Agent` call that starts a `superdev:` agent: a first dispatch, a repeat, and a
fresh dispatch after an agent that failed, was denied, or stopped. Set `model` and `effort` to fit the work you hand
over, higher or lower than the agent's default, a model costlier than your own included.

- Choose each value on its own. One you leave out takes the default in the agent's frontmatter.
- A default of `model: inherit` reads as your own model.
- `effort` takes a level. `inherit` is not a level.
- A model or an effort the operator names for a dispatch is the value it runs at. A `final-reviewer` dispatch keeps
  **The floor**.

**What to weigh.** Applies when you choose the size. Weigh the work itself:

- the slice's warrant, `behavior`, `mechanical`, or `docs`, and what a mistake in it would cost;
- on a fix or its re-review, whether the list holds only mechanical findings (`skills/implement/SKILL.md`'s `## A
  mechanical finding`);
- how many files and rules the work spans;
- an earlier attempt at the same work that failed or came back blocked.

**The floor.** Applies to every dispatch of `final-reviewer`, in every mode, derive mode and a child of its own type
included. Pass `opus` or a stronger model, or none, and `medium` or a higher effort, or none (INV-0283). `sonnet` and
`haiku` are below the floor, and a higher effort never makes up for a weaker model. Every other agent may run below its
default.

**A resume.** Applies to an agent you continue through `SendMessage`, and to the one verbatim reissue of a hook-changed
call (`delegation.md`'s **A hook-changed call**). Both keep the model and the effort they had, and a resume message
changes neither.

**A tool without `effort`.** Applies when your own `Agent` tool offers no `effort` parameter. Leave `effort` out, choose
the model alone, and dispatch. It is no stop and no degraded pass.

## The note

**The note.** Applies to each dispatch you passed a model or an effort that differs from the agent's default. Write one
line in the report that gives that dispatch's result:

`<agent>: <model>, <effort> — <reason>`

- Name both the model and the effort the dispatch runs at, and give the reason in a few words. A value you left out reads
  as the default in the agent's frontmatter, and `inherit` as your own model. Example: `implementer: sonnet, low — three
  renames`.
- A value equal to the default counts as the default. A dispatch with no other value gets no note.
- Parallel dispatches of one kind at one size may share a line.

**A worker's notes.** Applies to every report you receive. Carry each note it holds into your own report, unchanged, a
`--chained` return included.

**The place.** Applies to every note. Put it above each line that must come last: a step marker, a `conducted:` line, the
Next block, an `Unread:` line. The note replaces none of them. The main loop prints its own note on a step agent as a
line of its own, outside the text it relays.
