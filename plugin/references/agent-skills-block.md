# Agent skills block

This file owns the **Agent skills block**, the `## Agent skills` section of a repository's root instruction file that
holds the project's rules: what it states, where its facts come from, and where it stands. A coding agent that reads
only that file works from the block.

## The copy

**A derived copy.** Applies to every write of the block. The documents under `docs/agents/` own every project rule.
Take each statement of the block from the document that owns its topic, and change the block to match that document,
never the document to match the block.

**The extent.** Applies to finding the block. It opens at the heading `## Agent skills` and ends at the next level-1 or
level-2 heading outside a fence, or at the end of the file. Its topics are level-3 headings.

## Writing it

**The full interview.** Applies to the full `/superdev:setup` interview in a repository with no block. Write the whole
block from the documents as they stand once every other write is done.

**Matching a topic.** Applies to finding a topic in a standing block. A topic's section is the one under its heading, or
else the one that does the same job, whatever its heading, such as one that names the topic's owner. A topic with no such
section goes at the block's end.

**A changed topic.** Applies to a `/superdev:setup` run that changes a document under `docs/agents/`, a block already
standing. In the same run, update each topic that document owns, with the proposed text **Operator text** gives. Show the
topic's current text beside the proposed one, with the document change it follows from.

**What differs.** Applies to a standing block on a re-run and in `check`, part by part. The parts are the opening paragraph and each
topic. A part differs when it lacks a statement **The form** or **The topics** gives it, states one its owner disagrees
with, or holds a tool name (`neutral-text.md`'s `## The rule`, with the departures of its
`## Work about superdev itself`). Other wording is no difference. A topic **A topic with nothing to state** leaves out
lacks nothing. A section that does no topic's job is no part, and it stays as it is.

**Operator text.** Applies to the proposed text of a part. Replace only the sentences that state a fact **The form** or
**The topics** gives the part, and keep, as its own sentence, what a replaced one says beside that fact. Write plain
words in place of a tool name in any sentence you keep, and keep every other sentence and line as it stands, the
section's heading, a renamed one included, among them.

**Stable text.** Applies to a topic whose statements agree with its owner. Leave it byte for byte, so a run that changes
nothing leaves the block as it is. A re-run's offer for a difference **What differs** names departs from this.

## Where it stands

**The root files.** Applies to every placement question. A **Claude file** is `CLAUDE.md` or `.claude/CLAUDE.md` at the
repository root. `AGENTS.md` and a Claude file where either is a symlink to the other are one file under two names:
write the link's target.

**Where it stands.** Applies to a repository with no block.

- `AGENTS.md` alone, or both files → `AGENTS.md`.
- a Claude file alone → that file.
- neither → ask which to create, `AGENTS.md` `(Recommended)`.
- Create no Claude file beside an `AGENTS.md`, because Claude Code reads `AGENTS.md` itself where no Claude file exists
  (Claude Code memory docs, https://code.claude.com/docs/en/memory.md, checked 2026-12-23).

**One block.** Applies to a repository that holds a block. It stays in its file, and you write no second one. A block
moves to another file, or two blocks merge, on the operator's choice alone.

**Claude's reach.** Applies to a block in `AGENTS.md` beside a Claude file that is not one file with it and does not
import it. Claude Code reads the Claude file and skips `AGENTS.md`, so offer to add the import line to the Claude
file: `@AGENTS.md` in `CLAUDE.md`, `@../AGENTS.md` in `.claude/CLAUDE.md`, because a relative import resolves against
the file that holds it (the same page). Write it on the operator's yes. A block moves or merges only into a file Claude
reaches.

**A move.** Applies on a re-run to a block in a Claude file beside an `AGENTS.md` that is not one file with it, where
`AGENTS.md` holds no block. Offer to move the whole extent into `AGENTS.md`. The import
line of **Claude's reach** is kept where the Claude file holds it, and otherwise offered in the same question. A refused
import line leaves the block where it is.

**A merge.** Applies on a re-run where `AGENTS.md` and a Claude file that is not one file with it each hold a block.
Offer to merge the topics into `AGENTS.md`'s block and remove the other, on **A move**'s import line condition. Put into
the matching section of `AGENTS.md`'s block every sentence of the other that it lacks, and a section with no match at
its end. A sentence that states a fact **The form** or **The topics** gives counts as lacked only where that block lacks
the fact, whatever the wording or the value. What such a sentence says beside the fact is carried even where that block
states the fact, as **Operator text** keeps it. Carry a line that is no prose, such as a list item or a fence, whole
where it says anything that block lacks. The two opening paragraphs match each other. Show the merged block before the
operator answers. A no leaves both.

## The content

**The wording.** Applies to every sentence of the block. Use plain words that a reader new to the team understands.
Explain a workflow term where you use one. State the rule, and leave each call recipe in the document that holds it.
Name a credential by its variable name alone.

**The form.** Applies to a block you write. Keep the headings, their order, and the fixed sentences, and fill each
`<…>` from the owning document.

```markdown
## Agent skills

The project's rules for everyone who works in this repository, coding agents included. Each section names the document
its rules come from. An automated workflow with its own steps follows the linked documents where the two differ.

### Branches and pull requests

Cut each branch from `<base branch>`. <What the pull request posture asks for, on which host and remote.> See
`docs/agents/code-management.md`.

### Commit messages

<The commit rule in plain words.> Example: `<the commit example>`. See `docs/agents/code-management.md`.

### Tickets

Tickets live in <the tracker>. To file one, open a plain issue with a title and a description<, plus what the tracker
requires>. Add no label and set no status, because those mark planned work. <A sentence with the credential's variable
name, left out where the document records none.> See `docs/agents/issue-tracker.md`.

### Tests

<Each test command, and when to run it.> See `docs/agents/verification.md`.

### Documentation

<The documentation convention.> See `docs/agents/documentation.md`.

### Knowledge base

<Where it is, or "None."> See `docs/agents/knowledge-base.md`.

### Toolchain

<The package manager and key commands.> See `docs/agents/toolchain.md`.

### Deployment

<What deploys, and that you run a deploy command only when a person asks for it.> See
`docs/agents/deployment.md`.
```

**The topics.** Applies to each section of the block.

| Topic | Owner | It states |
|---|---|---|
| Branches and pull requests | `docs/agents/code-management.md` | the base branch, and the pull request posture as the act it asks for: open a draft, open a ready pull request, or push the branch and leave the pull request to a person |
| Commit messages | `docs/agents/code-management.md` `## Commit messages` | the rule, with one example |
| Tickets | `docs/agents/issue-tracker.md` | where tickets live, how to file a plain one, and the credential's variable name where the document records one |
| Tests | `docs/agents/verification.md` | the full test command, the narrower command where one is declared, and the command that prepares a fresh checkout |
| Documentation | `docs/agents/documentation.md` | one or two lines: the convention and the writing standard |
| Knowledge base | `docs/agents/knowledge-base.md` | one or two lines: where it is, or none |
| Toolchain | `docs/agents/toolchain.md` | one or two lines: the package manager and the key commands |
| Deployment | `docs/agents/deployment.md` | one or two lines: what deploys and who runs it |

**A topic with nothing to state.** Applies to a topic whose facts the repository does not record.

- **A thing the repository does not have** reads as none: no knowledge base reads `None.`, no toolchain document reads
  `None recorded.`, and no test command reads `This repository has no test command.`
- **An "Other" backend** → state what its prose document says, and leave out what it does not say, the whole topic
  where it says nothing.
- **The document reference.** Name a document only where the file exists, so every reference in the block resolves.

**A remote URL.** Applies to a URL the block states. Write it without any login: `git remote -v` can print
`https://user:TOKEN@<host>/<owner>/<repo>`, and the block states `https://<host>/<owner>/<repo>`.

**Tickets.** Applies to the Tickets topic. The issue it asks for is an **Untriaged item**, which the tracker's
status survey lists as untriaged: it carries no workflow label or status, and no `[triage] ` or `[intent] ` title
prefix.

- **A Jira store** → name the project and the issue type to pick, which is the default type of the triage-record role.
  Where the document records a repository component, the issue takes that component, and without it the survey does not
  list it.
