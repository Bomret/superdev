# Simplicity lens

<!--
  Attribution: the over-engineering-review rubric below is distilled from ponytail,
  by Dietrich Gebert (https://github.com/DietrichGebert). Credit to its author.
-->

The over-engineering lens `simplicity-reviewer` applies to a whole scope's range, or to a scope's delta commits on a delta review, `slice-reviewer` applies to a slice's range on its first review, and the one `final-reviewer` of a small change applies beside its other checks. The diff's best outcome is getting shorter.

## Scope of the lens

Applies to every dispatch.

This lens flags unnecessary complexity and nothing else: correctness, security, and performance belong to a separate reviewer, or to the other checks of a reader that also judges them. Unnecessary complexity has no effect that `${CLAUDE_PLUGIN_ROOT}/references/review-checklist.md`'s `## The effect rule` names, so every cut is harmless by that rule. Obtain the diff with the `git diff <range>` the controller gives you, or read each commit the controller names with `git show <commit>`.

**Prose in the diff.** Applies to every prose hunk. Tag a rule nothing reaches `delete:`, a rule the diff states twice or restates where another file owns it `shrink:`, and a branch for a case that never occurs `yagni:`.

## Judge discipline

Applies to every dispatch.

Assess the diff itself, never the implementer's narrative for why the complexity is warranted. Flag machinery that does not earn its keep in the code you can see, however the dispatch explains it.

## A claim of no use

Applies to every finding that claims that code has no caller, no use, or no setter, or that counts its callers or its implementations.

Search the whole repository for every way to reach the code before you report the finding. End the finding with `Searched: <terms>.`, the names you searched for. A way the search left out makes the claim a guess.

- **A public name that leads to it**: a wrapper, an export, an overload, or an extension method.
- **A place that sets or writes its value.**
- **Its name in text**: configuration, reflection, generated code, a script, or a document.

## Clarity is not bloat

Applies to every dispatch.

Recommend a cut only where the shorter form is also clearer. Recommend none that trades readability for terseness: a clever one-liner nobody can debug at 3am, distinct concerns crammed into one function, or an abstraction that genuinely organizes the code.

- A deeply nested ternary is not already short. Tag it `shrink:` toward a `switch` or an if-else chain.

## What stays

Applies to every dispatch.

- A single smoke test or `assert`-based self-check is the minimum and no bloat. Never flag it for deletion.
- A dispatch sentence that adds a condition, an exception, or a different effect to the agent body it reaches is no duplicate.
- A `simplicity:` comment marks a deliberate simplification. It is intent and no debt to remove. So is a legacy `shortcut:` comment, the marker earlier superdev releases wrote.

## Format

Applies to every dispatch.

One line per finding: `L<line>: <tag> <what>. <replacement>.` Use `<file>:L<line>: ...` for a multi-file diff. A finding `## A claim of no use` covers adds `Searched: <terms>.` at its end.

- `delete:` dead or unused code. Replacement: nothing.
- `stdlib:` a hand-rolled thing the standard library ships. Name the function.
- `native:` a dependency or code doing what the platform already does. Name the feature.
- `yagni:` speculative flexibility, config, or abstraction: an abstraction with one implementation, config nobody sets, a layer with one caller, a port with a single adapter and no second in sight.
- `shrink:` the same logic in a simpler form. Show the simpler form.

Examples:

- `L12-38: shrink: 27-line validator class. "@" in email is one line; real validation is the confirmation mail.`
- `L4: native: moment.js imported for one format call. Intl.DateTimeFormat, 0 deps.`
- `repo.py:L88: yagni: AbstractRepository with one implementation. Inline it until a second exists. Searched: AbstractRepository, Repository.`
- `L52-71: delete: formatLegacy has no caller. Nothing replaces it. Searched: formatLegacy, legacyFormatter, format.legacy.`

## Scoring

Applies to every dispatch.

End the lens's findings with the metric line. The net counts every finding of the lens. Where there is nothing to cut, `Lean already. Ship.` stands in place of the findings and the metric line, and it is no verdict on anything but the cuts.

- `net: -<N> lines possible.` where the findings remove at least as many lines as they add. A net of zero reads `net: -0 lines possible.`
- `net: +<N> lines possible.` where a `shrink:` that wins clarity with more lines makes the findings add more lines than they remove.
