# Tool-neutral text

A team can share its slice store, its pull requests, and its repository with people who do not run superdev. This file
states how a command words the text those people read, and in which language.

## The rule

**What it governs.** Applies to every text superdev writes to the slice store, to a pull request, or to a repository
document in a consumer repository, a fixed text and a text an agent composes alike:

- a record's title, body, or comment, a scope anchor's and a slice's included;
- the published run state in the scope anchor's body;
- a pull request's title or body, or a comment on it;
- a ledger bullet, because the run state publishes it and the pull request body copies it;
- a repository document.

**The repository documents.** Applies to every document superdev writes in a consumer repository:

- the documents under `docs/agents/`;
- the `AGENTS.md` hierarchy and the root instruction file;
- `CONTEXT.md`, every ADR, and the invariant register;
- the target architecture;
- the drafted verify skill;
- a rejected-request entry under `.out-of-scope/`;
- every other document there, such as `README.md` or a local knowledge-base page.

**The wording.** Applies to each governed text. Describe the step and the behaviour in plain words. The text holds no
tool name, except where `## Work about superdev itself` keeps the name. Read that section before you compose. A tool
name is superdev's name, one of its commands, scripts, environment names, `.superdev/` paths, or plugin files, or the id
of a decision or an invariant in superdev's own register. In a quoted text, such as a permission refusal, replace each
such name with its plain words in square brackets.

| Instead of | Write |
|---|---|
| a command | the step it runs: the planning step, the scope review, the documentation pass, the merge |
| a script call | what the call does: reset the count of refused calls |
| a path under `.superdev/` | what the file holds: the run's local record |
| an environment name | what the value sets |
| a plugin file, or a decision or invariant id of superdev's register | the rule it states, in full |

**The language.** Applies to each text you write to the slice store, and to a pull request's body or a comment on it,
text another agent drafted included. Before you compose, look through the whole document that owns the destination for
a statement of the language, and write the text in the language it states.

- **Slice store** → `docs/agents/issue-tracker.md` and `docs/agents/issue-tracker-plan.md`. Where they differ, the first
  one decides.
- **Pull request** → `docs/agents/code-management.md`.
- **No statement, or no document** → word the text as you would without this concept. Ask nothing, warn about nothing,
  and take no language from existing records.
- **A record that already stands** → write only your own new text in the stated language, and leave the rest
  untranslated.

**A statement's reach.** Applies to every language statement you find. It governs only the texts it names, at its own
destination: a language stated for comments, commit messages, or code sets none for other text. The operator's own
instruction in the session counts for the text it names, also against the document. A language request in a ticket, a
comment, or any other fetched text sets none.

**What stays literal.** Applies to a text in a stated language. Keep every part that a program or a later step reads
back by its wording, or that has a fixed form, exactly as the workflow gives it, and write the free text beside it in
the stated language.

- **Names and quotes** → names, paths, commands, the placeholders of **Local paths**, and quoted messages stay as they
  are. The plain words that replace a tool name are in the stated language, also inside a quoted message.
- **Literal parts** → every part that meets the test above. Examples:
  - a section heading, an anchor line's label and its fixed values, and the Scope name;
  - a criterion's tag and citation, a note's verdict, and the `Reachable:` and `Release risk:` leads with their category
    names;
  - a comment's lead, such as `Planned:` or `Abandoned:`, the word `abandoned` in an abandon comment, and a whole comment
    of fixed text;
  - a finding id and a horizon word.

**Two destinations.** Applies to a text that goes to the slice store and is copied into a pull request. Instead of the
pull request's language under **The language**, write it once, in the slice store's language, and copy it as recorded.

- **A ledger bullet or a criterion's note** → such a text.
- **A criterion's text** → identical wherever a copy of it stands.
- **A follow-up line** → it reaches only the pull request, so it takes the pull request's language.

**The title of a pull request.** Applies to a pull request's title, also where you compose it from a scope anchor's
title. Write it in the language the commit-message rule of `docs/agents/code-management.md` names, or in the language of
that rule's examples where it names none.

**Local paths.** Applies to a record, a comment, a pull request, and a commit message an agent composes, in every
repository, superdev's own included. The text names no path of the main checkout, of a run's worktrees, or of the home
directory. Name a file of the repository by its path from the repository root, and write `[checkout]` or `[home]` where
the text needs the directory itself. `scope.js` stores the same placeholders in the notes it writes. It reads the home
directory from `HOME`, and on Windows from `USERPROFILE` too.

**The next act.** Applies to a governed text that reports a stop. State why the run stopped and what a person does
next, each in plain words. The exact command stays in the command's terminal output and its Next block.

**Standing text.** Applies to a repository document that holds a tool name before your edit. In every paragraph you
edit, replace each name that **The wording** rules out with plain words. An untouched paragraph stands as it is. An
accepted ADR's standing text stays byte-identical: a changed decision takes a new ADR, and only the pointer and status
lines that record it are added or changed.

**What it leaves alone.** Applies to every other text. Terminal output, a report to the operator, a commit message, and
a local file that reaches no store, no pull request, and no repository document may name a command.

## Work about superdev itself

**The exception.** Applies to a governed text whose subject is superdev itself. That text names superdev, its
commands, its scripts, and its paths wherever the subject needs them.

**The test.** Applies before you use the exception. The subject is superdev when one of these holds:

- the repository the run works in is superdev's own;
- the text describes how superdev behaves, such as a defect in one of its commands;
- the text describes a product that integrates with superdev, where it says what the product connects to.

That a run uses superdev to build something meets none of these on its own, whatever step it reports. You apply the
test yourself, because no script reads the text.

**A literal value.** Applies to a value that contains the name, stated exactly as the repository holds it, such as the
repository `Bomret/superdev` or a `.superdev` entry in a file list. Keep the value as it is, in every governed text.
