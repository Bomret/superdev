# Tool-neutral text

A team can share its slice store, its pull requests, and its repository with people who do not run superdev. This file
states how a command words the text those people read (ADR 0343, ADR 0348, INV-0269).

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
