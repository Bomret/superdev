# Tool-neutral text

A team can share its slice store and its pull requests with people who do not run superdev. This file states how a
command words the text those people read (ADR 0343, INV-0269).

## The rule

**What it governs.** Applies to every text superdev writes to the slice store or to a pull request, a fixed text and
a text an agent composes alike:

- a record's title, body, or comment, a scope anchor's and a slice's included;
- the published run state in the scope anchor's body;
- a pull request's title or body, or a comment on it;
- a ledger bullet, because the run state publishes it and the pull request body copies it.

**The wording.** Applies to each governed text. Describe the step and the behaviour in plain words. The text names
neither superdev nor any of its commands, scripts, or paths. In a quoted text, such as a permission refusal, replace
each such name with its plain words in square brackets.

| Instead of | Write |
|---|---|
| a command | the step it runs: the planning step, the scope review, the documentation pass, the merge |
| a script call | what the call does: reset the count of refused calls |
| a path under `.superdev/` | what the file holds: the run's local record |

**The next act.** Applies to a governed text that reports a stop. State why the run stopped and what a person does
next, each in plain words. The exact command stays in the command's terminal output and its Next block.

**What it leaves alone.** Applies to every other text. Terminal output, a report to the operator, a local file that
reaches no store and no pull request, and a commit message may name a command.

## Work about superdev itself

**The exception.** Applies to a governed text whose subject is superdev itself. That text names superdev, its
commands, its scripts, and its paths wherever the subject needs them.

**The test.** Applies before you use the exception. The subject is superdev when one of these holds:

- the repository the run works in is superdev's own;
- the record describes how superdev behaves, such as a defect in one of its commands.

A run that uses superdev to build something else meets neither, whatever step it reports. You apply the test yourself,
because no script reads the text.
