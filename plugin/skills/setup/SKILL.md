---
name: setup
description: Configure this repo for superdev: slice store, code host, documentation convention, knowledge base, toolchain, and test command. Run once; /superdev:plan and /superdev:implement auto-invoke it if config is missing.
argument-hint: "[check | (empty = full interview)]"
---

# superdev setup

## Role and terms

Applies to every start. You write the per-repo config documents the superdev skills read. You explore, propose defaults, and confirm one decision at a time. You write once every decision is confirmed.

- Seed templates live in `${CLAUDE_PLUGIN_ROOT}/references/`.

- **The config documents**: the files under `docs/agents/` this skill owns.

  | File | Holds |
  |---|---|
  | `issue-tracker.md` | the **slice store**: where slices live and the calls every command makes to read, update, and close them |
  | `issue-tracker-plan.md` | the slice store's calls that file planned work: creating issues, the anchor lines, the assignee (also what a claim writes), the tag rewrite, append mode, and the plan revision |
  | `code-management.md` | the **code host**: push, open a PR or MR, and the default posture |
  | `documentation.md` | the in-repo **documentation** convention |
  | `knowledge-base.md` | the optional **knowledge base**: software, local file, or none |
  | `toolchain.md` | the detected **toolchain** profile (package manager, build, lint, format, and release commands, style pointers), one section per workspace |
  | `verification.md` | the optional **test commands**: the full one, an optional **complete selector** with its own command, an optional **timing command**, which a test audit reads, the **prepare command**, which every test worktree runs first, and the **verify skill**'s path or `none` |
  | `deployment.md` | the repository's **deploy posture** (`none` / `manual` / `auto`) and its **deploy targets**, which `/superdev:ship` reads once a feature's pull request has merged |

- **The operator file**: `.superdev/info.json`, the **operator configuration**. It is no config document. It holds the slice store's assignee, display name, and sibling checkout paths under `issue-tracker`, a Forgejo knowledge base's tea login under `knowledge-base`, and the time bounds and test-slot count an operator sets (`assignee.md` → *Assignee* lists every key). It is git-ignored.
- **An operator-file write**: merge into the operator file and keep each key already there. First ensure `.superdev/` is in `.gitignore`, adding it when absent.
- **A remote backend**: a knowledge base on software (Confluence, a Forgejo, Gitea, or GitHub wiki, an "other" wiki). A local `docs/kb/` and none are not remote.
- **A seed gap**, **an extra section**, and **`## Seed deviations`**: as §0's **Seed gaps** defines them.

**The wording of a repository document.** Applies to every text this command composes for a file in the repository, on a first run and a re-run: a config document, the `## Agent skills` block, and the drafted verify skill. Word it as `${CLAUDE_PLUGIN_ROOT}/references/neutral-text.md`'s `## The rule` states.

**Cited sections.** Applies to every cited `## <heading>` section of a document. Read it with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" section <path>` and the heading on stdin through a quoted heredoc. A repository document an older seed wrote can lack a cited heading, and `section` then refuses: find the cited call by its bold name in that document, and name `/superdev:setup` in the run's report, whose re-run offers the missing section.

**Asking.** Applies to every question this command asks the operator. Read `${CLAUDE_PLUGIN_ROOT}/references/question-form.md` before the first, and ask each in the form it gives.

## 0. Check mode (`check`)

**The mode.** Applies to every start. `$ARGUMENTS` carrying the literal word `check` runs this read-only drift check and skips §1–§4. Any other `$ARGUMENTS`, including none, runs the full interview.

- The operator names the mode. The command sniffs nothing.

**The posture.** Applies to `check`. Write no file, a root file and `docs/architecture.md` included, make no slice-store or code-host call, and start no interview. Check each present document's facts against the repository alone.

**The verdicts.** Applies to each config document. Report one of three verdicts:

- **Absent.** The file does not exist. A repository that never ran `/superdev:setup` reports every document this way. That is no failure, and it starts no interview.
- **Present, consistent.** The file exists and every fact it records still holds against the repository.
- **Present, drifted.** The file exists and names a fact the repository no longer supports. State the fact and what the repository shows instead, never just "drift found."

**The fact checks.** Applies to each present document. Read the command text and run nothing.

| Document | Check |
|---|---|
| `verification.md`, `toolchain.md` | Every command named (the full, selector, and timing commands, each toolchain entry) still resolves: a package-manager script is still declared in its manifest (`package.json`, `pyproject.toml`, a `Makefile` target, …), and a bare executable is still reachable. A command the manifest no longer defines is drift. |
| `verification.md` | A second fenced block outside the `## Prepare command`, `## CI`, and `## Complete selector` sections, or a `{paths}` token in the first fence, is reported, never a drift verdict: state that a second fence runs nowhere and that the full command is the first fence alone (`references/test-selection.md`'s `## The two commands`), and that a re-run of `/superdev:setup` offers the move of a declared selector's command into its section. |
| `verification.md` | A full command that does not reach a test framework the repository holds is drift: name the framework and its evidence, detected and followed as decision E's **The test frameworks** and **The framework reach** state. An `Excludes:` line beside the first fence naming that framework, matched by name without regard to case, makes it no drift. A command whose chain cannot be followed to the end is no drift. |
| `verification.md` | Test commands and no `## Test paths` section get an **advisory** line, never a drift verdict: state that the default patterns of `references/test-selection.md`'s `## Test paths` section apply, and that the operator may add the section to name the repository's own test locations. A section with no usable entry, empty or all malformed, gets the same line. A `verification.md` with no test command gets no such line. |
| `verification.md` | A `## Complete selector` section whose command, its first fence, carries no `{paths}` token gets an **advisory** line, never a drift verdict: state that the declaration has no effect there. |
| `verification.md` | CI workflow files under `.github/workflows/`, `.forgejo/workflows/`, or `.gitea/workflows/` and no `## CI` section is reported: state that ship takes the full-suite evidence from a local run, and that the full `/superdev:setup` records the named checks. Make no code-host call. |
| `verification.md` | A `## CI` section holding both `none` and a check name, a check name being any backtick span outside a fence other than `none`, and a bare `none` line counting as `none`, is drift: state that `scope.js ci` cannot judge it, that ship refuses on it, and that the section must hold the names alone or `none` alone, with any explanation written outside the section or with no backtick span. |
| `verification.md` | Test commands and no `## Prepare command` section, or a section holding neither a command nor `none`, is reported: state that no test worktree is prepared (`references/test-selection.md`'s `## Prepare command`), and that a re-run of `/superdev:setup` proposes the section. A command the section names gets the resolution check of the first row. |
| `verification.md` | A `## Verify skill` section naming a path is drift when the file does not exist, `git ls-files --error-unmatch <path>` finds it untracked, or it lacks a `## Start` or `## Stop` heading. A section breaking `references/verify-skill.md`'s **Drift** rule is drift too. `none`, or no section, gets no line. |
| `deployment.md` | The same resolution check on each target's command: a target naming a script the manifest no longer defines is drift. A `none` posture, or a `manual`/`auto` posture with an empty targets table, reports consistent once confirmed present. |
| `issue-tracker.md`, `issue-tracker-plan.md`, `code-management.md` | A recorded host/owner/repo (or base URL) still matches `git remote -v`. Compare the host/owner/repo path alone, ignoring userinfo such as `https://user:TOKEN@host/owner/repo.git`. Report the remote with any userinfo stripped, never verbatim. A document naming no such fact (an "Other" backend written as prose) reports consistent once confirmed present. |
| `documentation.md` | A `## Writing standard` naming a repo-relative path still resolves to a file, and each `## Audit set` glob still matches at least one file. |
| `knowledge-base.md` | A local `docs/kb/` path still exists. A configuration carrying `- **Body format:** storage` whose `### create` template never reads `parentId` is drift: name the Confluence seed's `### create` template (`references/knowledge-base-confluence.md`) as its replacement. A software backend records no other local fact, and reports consistent once confirmed present. A `## Commands` command naming an environment variable that starts with `SUPERDEV` and `_KB_` joined is a seed gap: name it and offer the seed's current command for that verb. |

**A named directory.** Applies in `check` and on a re-run to each directory below that holds what its row states. Report its path, how many `.md` files it holds, and where the content belongs. State that the move is by hand. Offer no deletion.

| Directory | Reported when it holds | The content belongs in |
|---|---|---|
| `.claude/rules/` | at least one `.md` file | `docs/invariants.md` |
| `docs/plans/` | a `<type>/<slug>/` directory, `<type>` a change type of `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## The change type`, or a `triage/` directory | the slice store |

**The retired file.** Applies in `check` and on a re-run to the one path `<main>/.superdev/afk-blocks`. `<main>` is the main working tree, also from a linked worktree, as `${CLAUDE_PLUGIN_ROOT}/references/review-inline-fix.md`'s **The values** resolves it. Report a plain file there as a retired bookkeeping file that no command reads.

- A directory or a symbolic link at that path is reported and left alone.

### Seed gaps

**The comparison.** Applies to each present document, beside its verdict. Compare it with its **seed**, the installed template this command fills in to write such a document, and list its **seed gaps**. The comparison reads the installed plugin's files and the document only.

- **The seed** is the one for the backend the document records, read from `${CLAUDE_PLUGIN_ROOT}/references/`: `issue-tracker-<backend>.md`, `issue-tracker-<backend>-plan.md` for `issue-tracker-plan.md`, `code-management-<host>.md`, `documentation.md`, `knowledge-base-<backend>.md`, `deployment.md`.
- **A knowledge-base document recording a Forgejo, Codeberg, Gitea, or GitHub wiki** maps to its own seed, whoever wrote it: `knowledge-base-forgejo.md` for the first three, `knowledge-base-github-wiki.md` for GitHub, never the other's.
- **An absent `issue-tracker-plan.md`** beside a present `issue-tracker.md` with a seed is one seed gap of the store document: name the `-plan` seed and the store-document sections that move into it (§3's **An absent plan document**).
- **No matching seed** reports `no seed to compare`: an "Other" prose backend, a `None` knowledge base, a `documentation.md` recording the user's own convention, `toolchain.md`, and `verification.md`. The last two keep the fact checks, and an "Other" host's `code-management.md` keeps **The commit-messages heading**'s gap.

**One document at a time.** Applies to the comparison of two or more documents. Make it yourself and start no agent for it. Read one document with its seed, and finish that document's list before you open the next one.

**Matching.** Applies to a document with a seed. Pair each seed section with the document section that does the same job, whatever its heading. A seed gap is a seed section with no matching document section, or a seed rule that a matched section lacks or contradicts. List each by the seed's name for it, with the document section it belongs under.

- A document's `## Outline` matches the Confluence seed's `## Audience, language & outline`.

**A replaced rule.** Applies to a rule the current seed replaced. Such a rule is a contradicted rule. List it as a seed gap under the seed rule it contradicts, never as a stale deviation or an extra section.

- A knowledge-base outline entry holding a placeholder (`<...>`, such as `How it works: <mechanism>`), or an outline lacking the rule, contradicts the seed's **Every outline entry names a topic page** rule. Explicit entries that differ from the seed's example entries are filled-in values, no gap.
- A slice-store close that strips no status label contradicts the seed's **Close an issue** rule: a bare `tea issues close <index>` (Forgejo), a bare close `PATCH` (GitHub), or a bare `merged` transition where the ready marker is a label (Jira). An abandoned record's close follows **Close as abandoned**: a plain `completed` close of it (GitHub), a close with no abandoned comment (Forgejo), or a done transition with no **Abandoned resolution** (Jira) contradicts it. The `## Triage record` **Close it** call is no such close. Both checks judge the backend call, which each seed's rule still carries beside its contract citation.

**A moved rule.** Applies to every present document with a seed, `issue-tracker-plan.md` against its `-plan` seed included. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" moved-rules <seed> <document>` with the seed's path and the document's. The verb writes nothing, so `check` runs it too.

- **A `moved <key>` line** → a seed gap, listed by its **Moved rule name** (`${CLAUDE_PLUGIN_ROOT}/references/plan-contract.md`'s `## Cited store rules`) with the document section it sits in: the document carries a rule under a name a generic contract claims, and the seed does not state it.
- **A `recorded <key>` line** → listed as recorded, with the reason of the seed-deviation bullet that names it.
- **`none`** → no moved rule.
- **A refusal** → report it with the verb's message, naming the document, and compare the rest.
- **A rule under a claimed name the seed does not state** → compared through this verb alone. The document's text is no contradicted rule.
- A Jira store document whose `## Status workflow` table records transition ids, or whose **Perform a transition** posts a recorded id, contradicts the seed's status-name rule: offer the seed's status-name table, filled with the status names the document's table already carries, and its **Perform a transition**.
- A GitHub or Jira store document whose configuration carries a **Feature label** bullet, or that defines a **Delete a feature label** call, contradicts the seed, which groups slices by parent under an anchor carrying one fixed **Type label** and keeps no per-feature label. Offer the seed's **Type label** bullet, asking **Type-label prefix**, and the removal of the delete call. The seed's newer calls the document lacks, such as **List feature slices** by parent, are seed gaps under their seed names, and so are the plan document's type label and `**Scope:**` line on the anchor create.
- A Jira store document carrying a `Repository component` bullet and no `Sibling repositories` sub-bullet lacks the seed's sibling record. Offer it through **Jira sibling repositories**. A store with no `Repository component` bullet is offered nothing.
- A code-management `## Merge` refusal rule that relays the host's message at once, or forbids a retry, contradicts the ship step, which reads the check status once, waits on a pending reported check, and retries the pinned merge once. Offer the removal of that rule.
- A code-management document whose `## Merge` section holds no pinned-merge script (an `sh` fence) lacks the seed's script, which `scope.js merge` runs and without which it refuses. Offer the seed's script, filled in with the document's host values. The verb reads the script only from the remote's base branch, so name the follow-up: the change lands there through the operator's own pull request, then `/superdev:ship <scope>` runs again.
- A Forgejo, Codeberg, or Gitea knowledge-base `### find` that ends paging on a page holding fewer than 50 entries contradicts the seed's **Find an existing page** rule. Offer the seed's current `### find`, whatever placeholders the adopter filled in. A `### find` that reads the `X-Total-Count` header is no gap.

**A tool-name difference.** Applies to each rule and sentence under `docs/agents/` that holds a **tool name**. `${CLAUDE_PLUGIN_ROOT}/references/neutral-text.md`'s `## The rule` defines the term. Removing a tool name means dropping it or writing plain words in its place. Every other word, value, and fence stays as it was.

- **A rule a seed rule pairs with** differs by tool names alone when removing them makes it equal to the current seed's rule with the document's own values filled in. It is no seed gap. The re-run takes it in the file's tool-name diff (§3's **The tool-name diff**).
- **Any other differing rule that holds a tool name**, an undecidable one included, is a seed gap of its own, listed by the seed's name, and never joins the diff. That covers a rule with an operator's edit beside the name, and one with changed content.
- **A moved rule** (**A moved rule**) goes through the verb alone and never joins the diff.
- **A document with no seed** (`toolchain.md`, `verification.md`, an "Other" backend's) takes every sentence whose only change is plain words in place of a tool name into its diff. So does text of a document with a seed that no seed rule pairs with.
- **superdev as the subject** (`neutral-text.md`'s `## Work about superdev itself`, its **The test**) makes no tool-name difference: that text, and every document of superdev's own repository, keeps its names.
- **What stays.** Every heading, bullet, and fence a command reads stays in place under its name, and every literal value stays. A rule a `## Seed deviations` bullet names, and that section itself, join no diff.

**The old target-architecture marker.** Applies to a `docs/architecture.md` whose frontmatter holds the key `superdev` with the value `architecture`. It is one seed gap. The gap replaces that line with `document: target-architecture`, and every other byte stays. `${CLAUDE_PLUGIN_ROOT}/references/target-architecture.md`'s **The marker** owns the form.

**No gap.** Applies to a difference of these kinds: a renamed heading, a filled-in value where the seed carries a placeholder, setup-facing instruction text, and an extra section (**An extra section**). List none of them as a gap. A document with no seed gap says so.

- The rule and examples under a code-management document's `## Commit messages` are filled-in values: the operator owns them, and no seed rule there is compared word for word.

**The commit-messages heading.** Applies to a code-management seed's `## Commit messages` and to an "Other" host's `code-management.md`, an exception to **No gap**'s renamed heading. Writers read only that literal heading (`references/commit-messages.md`), so a matching commit rule under another heading is a seed gap: offer to move it under `## Commit messages`. A document with no commit rule at all lacks the section, and its gap is applied by decision B's **The commit convention**.

- An "Other" host's `code-management.md`, which has no seed to compare, still gets this one gap where it lacks the literal `## Commit messages` heading. A commit rule it records under another heading is offered for the move, and a document with none gets the section through **The commit convention**.

**An extra section.** Applies to each present document with a seed. List each **extra section**, a `##` section of the document that matches no section of that seed by **Matching**. Here a renamed heading or a match in doubt is a match.

- A `##` line inside a fence starts no section.

**A withheld section.** Applies to a section that matches no seed section and is one of these kinds. It is no finding, and no re-run offers it.

- **A section setup writes**, `## Seed deviations` included.
- **A section an installed file cites.** Search the installed plugin outside the seeds for the section's heading and for the bold name of each call the section holds. A hit in a command, an agent, a reference, or a script that cites either one for that document withholds the section.
- **A section holding a rule** that a `Seed deviation:` bullet names.
- **A section the plan document takes.** While `issue-tracker-plan.md` is absent, a store-document section that matches a section of the `-plan` seed moves by **An absent plan document**. Once that file exists, such a section is an extra section.

**An unreadable extra section.** Applies in `check` and on a re-run to an extra section `scope.js section` refuses, because its end is unknown or its heading stands twice in the document. Report it in one line with the verb's reason. It gets no offer.

**`## Seed deviations`.** Applies to a document carrying the section, the document's record of what the operator declined or kept. The bullet of a declined gap is `- Seed deviation: <seed section or rule, as the seed names it> — <the operator's reason> (<YYYY-MM-DD>)`. List a gap a bullet names as `recorded`, with the bullet's reason.

- A bullet never takes a configuration-key shape (`- **Backend:**`, `- **Body format:**`), because `scripts/publish-kb.js` matches those anywhere in `knowledge-base.md`.

**A kept section.** Applies to a bullet of the form `- Kept section: <heading text> — kept by the operator (<YYYY-MM-DD>)`. List the extra section it names as `recorded`, and offer it no more while it stands.

- The heading text is everything between `Kept section: ` and the last ` — kept by the operator (`, without the `##`.
- The bullet records that one offer alone. A seed gap, a moved rule, and a tool-name difference are listed and offered as if it were absent.

**An offer's name.** Applies to a `## Seed deviations` bullet for a declined offer that is no seed rule. The bullet takes the offer's name in place of the seed's, and each such name is recorded and no stale deviation.

| Declined offer | Name | Document that records it |
|---|---|---|
| a file's tool-name diff | `Tool-name removal` | that file |
| a topic of the `## Agent skills` block | `Agent skills block: <topic>`, the topic as `agent-skills-block.md`'s **The topics** names it | the topic's owner |
| the block's opening paragraph | `Agent skills block: opening` | `documentation.md` |
| the old target-architecture marker's replacement | `Target-architecture marker` | `documentation.md` |

- A topic with no document to own it is recorded in `documentation.md`.

**A stale deviation.** Applies to a `Seed deviation:` bullet that names no rule in the current seed and none of the names **An offer's name** gives, matched by concept as a gap is (a **Moved rule name** counts as one of its rules). List it per document as a **stale deviation**, by bullet text, never as a gap. Delete no bullet.

- A `Kept section:` bullet is stale only once the document lacks the section.

### The block and tool names

**The block check.** Applies to `check` in a repository with a `docs/agents/` directory. Read `${CLAUDE_PLUGIN_ROOT}/references/agent-skills-block.md`, find the block in the root files **The root files** names, and judge it against the documents part by part, as **What differs** states.

- **A disagreeing part** states a fact its owner disagrees with, or lacks one. Name the part and give both values, each with its file and line: what the block states, `nothing` for a lacked fact, and what the owner states. A lacked opening paragraph or fixed sentence of **The form** that no document owns is reported as lacking, with the text **The form** gives as the second value.
- **A missing block**: no root file holds one.
- **A second block**: two `## Agent skills` sections, in one root file or in two. Name each place, and judge the parts of each.
- A tool name in a part is no disagreement. **Tool names left** reports it.

**Tool names left.** Applies to `check`. Read each block and every file under `docs/agents/`, a document with no seed included, and report each **tool name** left there with its file and line. **A tool-name difference** gives the term and what makes no finding, in the block too.

- A name in text that a listed seed gap or moved rule replaces is named on that line, and gets no line of its own.
- The `## Seed deviations` section is the record itself, and gets no line.

**A recorded decline.** Applies to a finding of this subsection whose offer a `## Seed deviations` bullet names, by **An offer's name**: `Agent skills block: <topic>` or `Agent skills block: opening` for that part, and `Tool-name removal` for a name that document's tool-name diff takes. List it as `recorded`, with the bullet's reason.

- A missing block is recorded when bullets name every part it would hold.

**Other files.** Applies to every `check` report. State that tool names were looked for in `docs/agents/` and the block alone, and name `/superdev:document audit` as the check of the other documents against the code.

**The report.** Applies at the end of `check`. Report the verdicts, the seed gaps, the extra sections, the kept sections as recorded, the retired file, the named directories, and what **The block and tool names** finds. Name at the end the plugin version compared against, the `version` in `${CLAUDE_PLUGIN_ROOT}/.claude-plugin/plugin.json`. Then stop.

- A plain `/superdev:setup` re-run offers each gap, each readable extra section, and the retired file (§3).

## 1. Explore

Applies to the full interview. Scan these before any decision:

- `git remote -v` and `.git/config`: GitHub, GitLab, or a self-hosted host (Forgejo/Gitea).
- `docs/agents/`: prior superdev config. If present, offer to update rather than duplicate, by §3's re-run.
- `CLAUDE.md`, `.claude/CLAUDE.md`, and `AGENTS.md` at the root: which exists, whether it holds an `## Agent skills` section, whether a Claude file imports `AGENTS.md`, whether either is a symlink to the other, and whether an `AGENTS.md` hierarchy is present (child `AGENTS.md` files in subdirectories).
- **Toolchain**, feeding decision **F**:
  - **build and package manifests**, giving the package manager and its scripts: `package.json` (with its lockfile or `packageManager` field → npm/pnpm/yarn/bun), `*.sln`/`*.csproj`/`nuget.config`, `pom.xml`, `build.gradle(.kts)` (with `gradlew`/`mvnw` wrappers), `pyproject.toml`/`poetry.lock`/`uv.lock`, `Cargo.toml`, `go.mod`, a `Makefile`, …
  - **formatter and linter configs**: `.editorconfig`, `.prettierrc*`, `.eslintrc*`, `rustfmt.toml`, `.clang-format`, `.rubocop.yml`, …
  - **style-prose docs**: `CONTRIBUTING`, `CODING.md`, `STYLE.md`, and any coding-guideline section in `CLAUDE.md`/`AGENTS.md`.
  - **a monorepo**: several package roots or languages side by side, each noted as its own workspace.
- **Deployment**, feeding decision **G**: a candidate deploy target in the same manifests, such as a `deploy:<name>` script in `package.json` or a `Makefile` `deploy` target.

## 2. Decide (one at a time)

**Each decision.** Applies to every decision below. Give a one-line explainer, every choice, and a proposed default inferred from the remote, per `${CLAUDE_PLUGIN_ROOT}/references/cross-exam.md`'s recommended-answer and live-options rules. Each alternative's description states what choosing it saves, or why it does not fit this repository.

- **The default** → mark it `(Recommended)` and list it first, on a card or in prose.

### A — Slice store

**The choice.** Applies to decision A: where do slices and plans live?

| Choice | Seed | Ask |
|---|---|---|
| **GitHub Issues** | `references/issue-tracker-github.md` | owner/repo, the type-label prefix (**Type-label prefix**), and the **env-var name** for the API token (never the secret) |
| **Forgejo / Codeberg Issues** (Forgejo or Gitea, Codeberg included; hint: a `codeberg.org` or self-hosted Forgejo/Gitea remote) | `references/issue-tracker-forgejo.md` | host/owner/repo, and no token env var. Take **The tea check**. |
| **Jira** | `references/issue-tracker-jira.md` | base URL, project key, the issue types per role, the "is blocked by" link type, the optional absorbs link type, the ready status or label, the type-label prefix (**Type-label prefix**), and the **env-var names** for the API token and email (never the secrets) |
| **Other** (GitLab Issues, Linear, …) | none | a paragraph describing create, read, list, update, and the dependency-link mechanism; write `issue-tracker.md` from that prose |

**The tea check.** Applies to a Forgejo slice store. Check that `tea` is installed. Check that `tea login list -o json` has an entry whose `url` equals the host.

- No `tea`, or no such entry, stops the step with the `tea login add --url <host>` command for the operator to run.
- Two or more such entries are named, and the operator picks.

**Type-label prefix.** Applies to a GitHub or Jira slice store. Ask for `<type-prefix>`, default `type:`, and fill it into the seed's **Type label** bullet, which every scope anchor carries as `<type-prefix><type>`. Refuse a prefix, naming the reason, and ask again when:

- **It is empty.** The type labels would then be the bare change types, and `docs` clashes with the `docs` test-applicability label. Name that clash.
- **A type label it makes equals another label.** For any change type in `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## The change type` list, `<type-prefix><type>` equals a `test-applicability` label, the triage label, the intent label, `epic`, or `repair`. Name the label it equals.
- **It holds whitespace, on Jira.** A Jira label holds none.

**Trust boundary.** Applies to decision A. Tell the operator that an implementer executes slice specifications from this store as build instructions.

- Keep write access to the tracker (or the type label) restricted to trusted authors.
- Run `/superdev:implement` only on slices the run owner authored or approved.

**The status map.** Applies to Jira and Other, whose statuses no seed fixes. Probe or ask for the available statuses and transitions. Agree a status map from superdev's lifecycle (`todo` → `in-progress` → `in-review` → `merged`/done, plus `blocked`) to the tracker's statuses, and on Other how to perform each move (a transition name or id, or a CLI verb). Record it in `issue-tracker.md`.

- **Jira** → record one status name per lifecycle status and no transition id: the seed's **Perform a transition** resolves the transition per issue by its target status.

- A missing state (no separate `in-review` or `blocked`) maps to the nearest sensible status with the collapse noted.

**Jira issue types.** Applies to Jira. Record the issue types per role (scope anchor, slice, triage record) as `<name> (id <id>): <use for>` in the seed's per-role bullets.

- Probe `GET <base>/rest/api/3/issue/createmeta/<PROJ>/issuetypes`, paging on `startAt`/`maxResults`/`total` until every type is read.
- Offer the anchor role only types with `hierarchyLevel` 1, and the slice and triage roles only types with `hierarchyLevel` 0 and `subtask: false`.
- Ask which types the operator allows per role, the first being the role's default, each with a one-line "use for" in the operator's words. Finish no role without a type.
- A failed or denied probe is reported with its HTTP status, and setup asks for the types by name and id.

**Jira absorbs link type.** Applies to Jira. Ask for the optional **Absorbs link type**. List `GET <base>/rest/api/3/issueLinkType`. Offer each link type's name other than the `depends-on` link type, plus `none`. `none`, or an instance with no other type, writes no bullet. A re-run offers a missing bullet as a seed gap (**Seed gaps**).

- A failed or denied listing is reported with its HTTP status, and setup asks for the type by name or `none`.

**Jira component.** Applies to Jira. Ask for the optional **repository component**, the Jira component that marks an issue as this repository's in a project several repositories share. List `GET <base>/rest/api/3/project/<PROJ>/components`. Offer each component plus `none`, which writes no bullet and changes nothing.

- A failed or denied listing is reported with its HTTP status, and setup asks for the component by name or `none`.
- A component name holding `,`, `(`, `)`, or ` — ` breaks the seed's name rule, because a shared anchor's Definition of Done names the component inside a `scope (<component>)` or `docs (<component>)` tag. Refuse to record it, naming the rule and the character it breaks it with, and ask again: the operator renames the component in Jira or answers `none`.
- Before writing the `Repository component` bullet, list the repository's open superdev issues lacking it: open issues with `component is EMPTY` (the seed's JQL transport) that are scope anchors carrying the type label, slices whose parent is such an anchor, or triage records marked by the triage label or the `[triage] ` summary prefix, each of a type a role allows. Show them and offer to add the component to each (`{"update": {"components": [{"add": {"name": "<component>"}}]}}`, sent through the seed's transport rules). The operator chooses which.

**Jira sibling repositories.** Applies to a Jira store whose document carries, or whose run just chose, a *Repository component*. Any other store asks nothing and records nothing. Ask which other repositories share this Jira project. List the project's components as **Jira component** does (or reuse that listing when this run made it): offer every component but this repository's own, plus `none`.

- **`none`** records `- **Sibling repositories:** none` as a sub-bullet of the `Repository component` bullet, so `scope.js siblings` prints `none` and a re-run asks nothing.
- **A failed or denied listing** is reported with its HTTP status. Setup records no sibling in that run and names the re-run as the remedy.
- **The refusals.** Refuse a pick, naming its reason, and ask again when it breaks the component name rule (the character it breaks it with), equals this repository's own component, repeats another sibling of this run, or is missing from the project's components.
- **The checkout.** For each sibling, propose `<parent of the main working tree>/<component>`, and offer `no checkout on this machine` beside it. Normalize an MSYS path, and take a typed path only when it is absolute and holds no single quote, tab, carriage return, or newline. Accept a proposed or typed path only when a `.git` entry (directory or file) exists at it, established with the Glob tool and no git command: `<path>/.git` lists a `.git` file, or `<path>/.git/HEAD` lists the `HEAD` file inside a `.git` directory. Accept the path only when its `docs/agents/issue-tracker.md`, read with the Read tool as data, names the same Jira base URL (trailing slash and letter case ignored), the same project key, and exactly that sibling's `Repository component`. Any other path asks again, naming the reason it was refused, with the same two offers.
- **No checkout on this machine** records that sibling's component and no path. Its path reads `absent` in `scope.js siblings` (§3's **Missing sibling paths on re-run**).
- **The writes.** Put the components into the `Sibling repositories` bullet of this repository's `issue-tracker.md`, and each accepted absolute path into the operator file as `issue-tracker.siblings` (`{ "<component>": "<absolute path>" }`), through an operator-file write. Read a sibling checkout and run no write or command in it.

**The release signal.** Applies to any issue backend. Ask what marks a ticket ready for work here: a label (`released`, `ready-for-work`), a status, or a board column. Record the signal as a `## Release` section in `issue-tracker.md` (`plan-contract.md` → *Release*), with the calls that **apply** it (`/superdev:plan`) and **read** it (`/superdev:implement`, `/superdev:status`). State these two properties back to the user:

- It sits on the **scope anchor**, the epic or a single-slice feature's lone issue.
- It **survives the lifecycle moves** `/superdev:implement` makes, so the status map's `ready` label cannot be the signal. Propose a separate label.

**The assignee.** Applies to any issue backend. Capture the account every issue `/superdev:plan` creates is assigned to, which is also the account a claim writes (`assignee.md` → *Assignee* and *Claim*). Propose the API token's own identity, resolved through the chosen store seed's `## Claim` **Resolve the operator** call.

- Accept a different account that can be assigned there (a repo collaborator, an assignable project user).
- Accept `none` to create issues unassigned.

**The assignee write.** Applies to an assignee answer. Make an operator-file write, never a write to `issue-tracker.md`:

```json
{
  "issue-tracker": { "assignee": "<the answer, or \"none\">", "displayName": "<the account's name>" }
}
```

- **The display name.** For an answer other than `none`, look it up by its identifier: Forgejo/Gitea `tea api -i /users/<login>` and its `full_name`, reading the HTTP status from stderr, not the exit code; GitHub `GET /users/<login>` and its `name`; Jira `GET /rest/api/3/user?accountId=<accountId>` and its `displayName`. A status other than 2xx is a failed lookup. `/superdev:plan` assigns by `assignee` alone.
- **The merge.** Set `issue-tracker.assignee` and `issue-tracker.displayName`. An empty or null name, a failed lookup, or `none` removes `displayName`. Report a failed lookup in one line and continue, since the assignee is written either way.
- **The report.** Say the path written and that the file is untracked.
- **Declining** leaves no file. An absent file resolves to the token's own identity.

### B — Code host

**The choice.** Applies to decision B: where does code live and where do PRs go? It is independent of A.

| Choice | Seed | Ask |
|---|---|---|
| **GitHub** (`gh`) | `references/code-management-github.md` | |
| **Forgejo / self-hosted** (`tea`) | `references/code-management-forgejo.md` | base URL and owner/repo, and no token env var. Take the slice store's **The tea check** for the base URL, and check that `jq` is installed. No `jq` stops the step the way no `tea` does. |
| **Other** (GitLab, …) | none | a paragraph describing push, open-MR, and base computation |

**Posture and base.** Applies to every code host. Confirm the **default PR posture** (`draft` recommended | `ready` | `push-only`) and the **base branch** (default `main`). Write the confirmed base into `code-management.md` as `` - **Base branch:** `<branch>` ``, replacing the seed's prose value.

**The push bound.** Applies when the operator asks for a push bound other than 60000 milliseconds. Write `code-host.pushTimeoutMs` by an operator-file write (`assignee.md` → *Assignee*).

- An operator naming no bound gets no key.

**The commit convention.** Applies to every code host, after posture and base. Propose the repository's **Commit
convention** from **The convention evidence**: one prose rule, plus one example each for a commit, a
merge commit, and a pull-request title. Write it as the `## Commit messages` section of `code-management.md`, which
`references/commit-messages.md` reads, and write only the rule the operator confirms or edits.

- **Conflicting evidence**, such as a commitlint config and recent subjects that disagree, is shown side by side with
  where each came from, and the operator picks or edits.
- **No evidence**, or a repository with no commit, proposes Conventional Commits, the seed's own rule and examples.
- **An Other host** writes the section too, from the same proposal.

**The convention evidence.** Applies to **The commit convention**. Read each source below that exists, and run no
hook. A shallow clone, or one with fewer commits, works from what it has.

- **commitlint configs**: `commitlint.config.{js,cjs,mjs,ts,cts,mts}`, `.commitlintrc` and
  `.commitlintrc.{json,yaml,yml,js,cjs,mjs,ts,cts,mts}`, and a `commitlint` key in `package.json` or `package.yaml`
  ([commitlint configuration](https://commitlint.js.org/reference/configuration.html), checked 2026-11-25).
- **commit-msg hooks**: every source in the list below.
  - husky: `.husky/commit-msg`, and husky v4's `husky.hooks` key in `package.json`, `.huskyrc`,
    `.huskyrc.{json,yaml,yml,js}`, and `husky.config.js`
    ([husky v4](https://github.com/typicode/husky/tree/v4.3.8), checked 2026-11-25).
  - lefthook: `lefthook.{yml,yaml,toml,json,jsonc}`, the same names with a leading dot, the same names under
    `.config/` without one, and the `lefthook-local` counterpart of each
    ([lefthook configuration](https://lefthook.dev/configuration/), checked 2026-11-25).
  - pre-commit: a `.pre-commit-config.yaml` hook at the `commit-msg` stage.
  - simple-git-hooks: a `simple-git-hooks` key in `package.json`, and `simple-git-hooks.{cjs,js,mjs,json}` with or
    without a leading dot ([simple-git-hooks](https://github.com/toplenboren/simple-git-hooks), checked 2026-11-25).
  - git itself: the directory `git config core.hooksPath` names, the file `git rev-parse --git-path hooks/commit-msg`
    names (a linked worktree's included), and every config-based hook whose `hook.<name>.event` is `commit-msg`, read
    with `git config --get-regexp '^hook\..*\.event$'`.
- **recent subjects**: `git log --no-merges -n 50 --format=%s`, leaving out a subject that carries `[skip ci]` (a
  release bot's) and ignoring a trailing ` (#<n>)` a host's squash merge appends.

### C — Documentation (in-repo)

**The convention.** Applies to decision C. Propose an **`AGENTS.md` hierarchy** (walk before editing, update the affected `AGENTS.md` after meaningful changes, keep it concise and current), seed `references/documentation.md`. Capture a user's different convention as prose.

**The writing standard.** Applies to decision C, next. Ask for the prose style the doc agents apply, and record the answer as the `## Writing standard` section of `docs/agents/documentation.md`.

- **`controlled`** (recommended): the language-neutral rule set `references/controlled-prose.md` (active voice, a sentence-length cap, one name for one thing, no hedging or marketing adjectives, in the docs' own language).
- **A repo-relative path**: the project's own style guide, which the agents read.
- **`none`**: no standard.

**Declare per language.** Applies to `controlled`. Point the user at the standard's *Declare per language* section and record the repository's answers (spelling convention, compound formation, number format) under a `### Declare per language` heading in `docs/agents/documentation.md`.

**The audit set.** Applies to decision C, last. Scan for directories holding markdown that the default set does not reach. Offer what you found for the user to edit. Record it as the `## Audit set` section of `docs/agents/documentation.md`, one repo-relative glob per bullet.

- The default set is the `AGENTS.md` hierarchy, `README.md`, `CONTEXT.md`, the invariant register and a marked target architecture where present, and the knowledge-base pages: the local pages of a `docs/kb/`, or each live page the outline of a remote knowledge base names, except a placeholder entry, an aggregate page, and a page that another scope has staged.
- Nothing outside the default set writes no section.

### D — Knowledge base (optional)

**The choice.** Applies to decision D: is there a knowledge base for durable, reader-facing topic pages, each holding one subject a reader looks up?

- **Knowledge base software**, such as **Confluence** → **Confluence**, or **Other wiki** for a different one.
- **Forgejo / Gitea repo wiki** (`tea`, Codeberg included) → **Forgejo wiki**.
- **GitHub repo wiki** (`gh`, GitHub Enterprise included) → **GitHub wiki**.
- **Local file storage**: markdown under `docs/kb/`, seed `references/knowledge-base-local.md`.
- **None**: the in-repo docs are the only record.

**Confluence.** Applies to Confluence, seed `references/knowledge-base-confluence.md`. Ask the base URL, the space key (it fills `<SPACE>`), what to publish, an optional parent page or folder id (it fills `<parent-id>`, empty when none), and the **env-var names** for the API token and email (never the secrets). Record the space key with the space id from `GET <base>/api/v2/spaces?keys=<key>`.

- Check a parent id read-only with `GET <base>/api/v2/pages/<id>`, then `GET <base>/api/v2/folders/<id>` when that finds no page.
- Ask again for a parent id neither call finds.
- The seed's `- **Body format:** storage` bullet needs no question.

**Other wiki.** Applies to a different wiki. Capture the backend command contract below. Ask whether its page bodies are markdown, and record `- **Body format:** <value>` only when they are not. Record a `## Staging` section stating in plain words that pages reach this backend through the publishing step alone, and that the documentation pass stages them.

- Tell the operator that a backend declaring no `delete` template leaves every `action: delete` staged page unpublishable.

**Wiki templates.** Applies to a Forgejo, Gitea, or GitHub repo wiki (**Forgejo wiki**, **GitHub wiki**). The seed carries all five templates, so ask no per-verb template question. **The probes** still run. A probe exit `2` (on Forgejo a disabled or external wiki, on GitHub a wiki with no page yet): report the cause the template wrote to stderr, and leave `## Commands` unwritten.

**Forgejo wiki.** Applies to a Forgejo or Gitea repo wiki, seed `references/knowledge-base-forgejo.md`. Ask the base URL and owner/repo. Fill every `<host>` and `<owner>/<repo>` placeholder with the base URL in the form `tea login list` reports (scheme included, no trailing slash) and owner/repo. Check `tea`, a `tea login list -o json` entry whose `url` equals the base URL, and `jq`, as the Forgejo code host does.

- A missing one stops the step with its fix: install `tea` or `jq`, or run `tea login add --url <base URL>`.

- **The tea login.** Write it to `knowledge-base.teaLogin` by an operator-file write before the probe, which reads it from the file as `/superdev:publish-kb` does. Propose the one matching entry's name, and ask which when several match. Unset with several matches, every template exits `2` with "several tea logins".

**GitHub wiki.** Applies to a GitHub repo wiki, seed `references/knowledge-base-github-wiki.md`. Ask the host and owner/repo. Propose both from the git remote (`git@<host>:o/r.git`, `https://<host>/o/r(.git)`, `ssh://git@<host>/o/r`) with `.git` stripped and `github.com` as the default host. With several remotes, ask which. Fill every `<host>` (bare host, no scheme) and `<owner>/<repo>` placeholder with the answers. Check `gh`, `gh auth status --hostname <host>`, and `jq`.

- A missing one stops the step with its fix: install `gh` or `jq`, or run `gh auth login --hostname <host>`.
- **The probes.** Run the find probe and skip the second auth probe, since the `gh` login is the credential.

**Audience and outline.** Applies to a software or local knowledge base. Shape it for human readers first and agents second.

1. **Audience** (multi-select): end-users, internal developers, ops/support, stakeholders. Record the list.
2. **Language**: the single natural language KB prose is written in. Code and in-repo docs keep theirs.
3. **Outline**: scan the README and top-level structure, and propose a top-level section per audience with a few explicit topic entries under each, each naming one page by its exact title (*User Guide → Getting started, FAQ*; *Developer Docs → Architecture, Setup*). Propose no placeholder entry and no page per feature, and carry the seed's **Every outline entry names a topic page** rule. Discuss and adjust with the user, and record the agreed outline in `knowledge-base.md` as the skeleton `/superdev:document` extends.
4. **A Forgejo or GitHub wiki outline** names a root page with no parent, gives each entry its parent page and the section in that parent, and records the seed's link line form (the `**Links.**` line of the wiki's own seed) under the wiki's own URL.

**The command contract.** Applies to a remote backend other than a Forgejo or GitHub wiki. Ask, verb by verb, for the shell command each of `find`, `read`, `create`, `update`, and `delete` runs. Write each under a `## Commands` section of `knowledge-base.md` as a `### <verb>` subsection holding one fenced `sh` block.

- Leave a verb the backend has no use for absent.
- Every command runs as `sh -c <template> sh <path>`, where `$1` names a JSON values file the template reads with `jq`.
- Check that `jq` is installed for every remote backend. A missing `jq` stops the step with its fix (install `jq`) and leaves `## Commands` unwritten.
- State every value to the user: `title` reaches every call; `bodyFile` (a path to the staged body, never the body inline) reaches `create` and `update`; `parentId` reaches `create` when the page names a parent; `found` (the `find` template's JSON object, types kept) reaches `read`, `update`, and `delete`; `operator` (the `knowledge-base` section of the operator file, `{}` when absent) reaches every call.
- Name two `found` keys: an optional `sub_url`, the page's address, from which `/superdev:publish-kb` fills a `parent-link` target's `{sub_url}` placeholder, and an optional `type`, whose value `folder` marks a container, so `/superdev:publish-kb` refuses an upsert or delete and names the folder.
- `find` exit `0` with a JSON object on stdout means the page exists, exit `3` means it is absent, and anything else means the backend could not answer.

**The probes.** Applies before `## Commands` is written for a remote backend. Run `find` with a values file whose `title` cannot exist (a random UUID), requiring exit `3`. For a backend whose auth is an environment variable, run `find` again with that variable set to a value that cannot authenticate, requiring an exit other than `0` and `3`. Leave `## Commands` unwritten until both pass.

- Report any other outcome, fix the template, and run the probe again.
- A backend whose auth is no environment variable (a CLI login) skips the second probe, and setup tells the operator so.

**The probe bound.** Applies to each `find` probe of **The probes**. Pass the Bash tool's `timeout` parameter, set to 30000, or to `knowledge-base.timeoutMs` of the operator file when set, both in milliseconds. State the bound to the operator while capturing the templates.

- A probe that exhausts the bound is a probe failure.
- Record `knowledge-base.timeoutMs` by an operator-file write when the operator asks for a bound other than 30000.

**A re-run's templates.** Applies when `knowledge-base.md` already carries `## Commands`. Show the delta between the newly captured templates and the existing ones. Keep the operator's template for a verb unless they choose to replace it.

**The aggregate question.** Applies to a remote backend whose page bodies are markdown and whose `## Commands` holds a `### read` subsection. Ask which pages **aggregate**: a page many scopes each contribute one section to (an index, a changelog, a glossary), naming any digest or index page in the outline. Mark each answer in the outline with `(aggregate)` and pin the heading level its sections take (e.g. `## <concept>`).

- **None aggregate** marks nothing.
- Every other backend (no `### read`, a non-markdown `- **Body format:**`, a local `docs/kb/`) skips the question and marks nothing.

### E — Verification (optional)

**The full command.** Applies to decision E. Ask for the single command that runs the repository's test suite (`npm test`, `pytest -q`, `cargo test`). Detect a likely one from the §1 scan (package.json scripts, a Makefile `test` target, `pyproject.toml`), and propose it.

- **No suite** (a docs-only repository) skips this question, and nothing runs a suite. The selector, timing, test-paths, and framework-reach questions are skipped too.
- **"No suite" beside framework evidence** → where **The test frameworks** finds any framework, name each with its evidence before you accept the answer, and ask once whether the repository really has no suite.

**The test frameworks.** Applies to decision E, on a first run and on a re-run over an existing `verification.md` alike. Detect every test framework the repository's tracked files hold: list them with `git ls-files`, and leave out vendored, dependency, and fixture trees (`vendor/`, `node_modules/`, `third_party/`, a `fixtures/` or `testdata/` directory, and their like). A framework counts as present on any one marker, each kept as its **evidence**:

- **a runner's config file**, such as `vitest.config.ts`, `jest.config.js`, `pytest.ini`, or `phpunit.xml`;
- **a runner's test-file spelling**, such as `*.bats`, `*_test.go`, `*.test.ts`, `test_*.py`, or `*Tests.cs`;
- **a runner among a manifest's dependencies**, such as `vitest` in `package.json` or `pytest` in `pyproject.toml`.

Name each framework by its runner (`bats`, `vitest`, `pytest`, `go test`), the name every later step and `check` mode use for it.

**The framework reach.** Applies to a repository with a full command, once **The test frameworks** found one or more. Check that the command ship's local suite gate runs, the full command, reaches each framework. Read the command text and follow it into what it resolves to: a manifest script, a `Makefile` target, or a shell file, and through each script it chains to. Run nothing.

- **A framework the command reaches** → no line.
- **A framework the command does not reach** → name it with its evidence, and propose a full command that reaches every detected framework. Write it only on the operator's confirmation.
- **An exclusion the operator chooses** → write an `Excludes:` line beside the first fence, naming the framework by the name this step reported for it and why it stays out (`references/test-selection.md`'s `## The two commands`).
- **A chain you cannot follow to the end** (a dynamic script, a tool whose test discovery the text does not show) → say you cannot tell, name the chain you followed, and report no gap for that framework.
- **An `Excludes:` line already naming the framework**, matched by name without regard to case → no line.

**The complete selector.** Applies to a repository with a full command whose runner maps source files to their tests. Read `references/test-selection.md`'s `## Complete selector`, which owns the contract. Derive the selector's command from the full one and the runner the §1 scan detected, in a `{paths}` form with the runner's pass-with-no-tests flag: `npx vitest related --passWithNoTests {paths}`, `npx jest --passWithNoTests --findRelatedTests {paths}`. Ask whether it selects every test any changed path can affect. Name what a yes trusts: gates then skip the full suite and carry a green suite record across a change the selector covers. A yes writes the `## Complete selector` section, the command in its fence, listing as items each selector file the operator names (a runner script, a mapping config).

- **A runner that maps nothing** (a fixed subset, a self-detecting flag such as `vitest --changed`) has no `{paths}` form: ask nothing and write no section.
- A no, or no answer, writes no section.
- **A slow full suite.** Ask roughly how long the full suite runs. Where it runs for several minutes or more, recommend the declaration: ship's local gates then carry a green record across a covered change.
- A re-run on a `verification.md` without the section asks once. One with the section asks nothing.

**An older verification document.** Applies to a re-run over a `verification.md` that holds a second fenced block outside the sections the full command's read cuts out, or a `{paths}` token in its first fence. Report each leftover by name: a second fence runs nowhere, and the full command is the first fence alone. Where the file declares a `## Complete selector` section and the leftover second fence or the first fence's `{paths}` form is the selector's command, offer to move that command into the section's fence, and remove it from where it stood. **Apply** writes the move, **Leave for later** writes nothing, and the report names the leftover again next time. A leftover with no declared selector is reported and edited by no offer.

**The test paths.** Applies to a repository with a full command. Propose the glob patterns naming its test files: the defaults `references/test-selection.md`'s `## Test paths` lists, plus the directories and file patterns its test command and manifests name, plus the test-file pattern of every framework **The test frameworks** detected, such as `**/*.bats` for `bats`. Write the operator's answer as that section's **unfenced** list.

- No test command proposes no test paths and writes no section.

**The prepare command.** Applies to a repository with a full command. Read `references/test-selection.md`'s `## Prepare command`, which owns the contract. Propose the one command that makes a new worktree ready to run the tests, derived from the manifests and lockfiles the §1 scan found (a `bun.lock` with workspaces, a `pnpm-lock.yaml`, a `*.sln` to restore), each tool's form verified against its official docs (`references/doc-verification.md`), or `none` where a fresh checkout runs the tests as it stands. Prefer a command that only installs dependencies: a command that builds must also remove the output its sources no longer produce, per that section. Settle it before **The affected form**.

- **Try a proposed command first.** Create a probe worktree as **The probe worktree**'s steps 1 and 2 place it, run the command once at its root, then run `git status --porcelain --untracked-files=no` there, and remove the worktree as its step 7 does, on every exit path. Running it is no test run.
- **A run that fails, or that changed a tracked file** (the status lists a path; the fresh worktree held none) → show the command, its exit, each path the status lists, and the tail of its output. Write it only on the operator's confirmation. A corrected command goes through the same run in a new probe worktree.
- **`none`** runs nothing and is written on the operator's confirmation.
- A re-run on a `verification.md` without the section asks once. One with the section asks nothing.

**The test-slot count.** Applies once decision E leaves `verification.md` configuring a full command or a prepare command, a prepare command alone included. Ask once per setup run how many test runs of this repository may run at once on this machine, recommending 1. Say what the count limits: the `test` and `prepare` verbs of every checkout and worktree of this repository share that many **Test slots**, and a run waits while none is free. Name the risk of more than one slot: runs again clash on fixed ports, databases, or containers they share. Write the answer as `verification.testSlots`, a whole number from 1 to 64, by an operator-file write (`assignee.md` → *Assignee*).

- A repository left with neither command gets no question.
- A re-run asks only when the operator file lacks `verification.testSlots`. One holding the key asks nothing.

**The named CI checks.** Applies to decision E, in every repository. Read `references/test-selection.md`'s `## CI`, which owns the contract. Look for CI workflow files under `.github/workflows/`, `.forgejo/workflows/`, and `.gitea/workflows/`.

- **Workflow files found** → read the head commit of the most recent pull request on the code host decision B configured, and take `docs/agents/code-management.md`'s `## Check status` read for that commit, running its script with `<sha>` replaced by the commit. Propose the check names it reports, each once. With no pull request, a document with no `## Check status` section, or a read that fails, propose names derived from the workflow files (the jobs' names, or the workflow's own name where a job names none) and label them **unverified**: the code host reports a check under its own name, which only a read of a real commit confirms.
- **No workflow file found** → ask whether CI covers the whole suite on every pull request. "No CI" writes `none`; names typed by hand are written as typed.
- **A CI that runs only part of the suite** (one job, one platform's subset, a lint-only workflow) records `none`: the named checks together stand in for the full suite at ship. A note on why goes outside the section, or carries no backtick span, because every span in it reads as a check name.
- **Write the section only on the operator's confirmation**, edits to the proposed names included. A declined proposal writes nothing, and ship takes its local path.
- A check-status read is no test run: it reads what the code host already holds and starts, re-runs, or cancels nothing.

**The affected form.** Applies to a monorepo's full command. Identify the tool that owns the dependency graph (nx, turborepo, pnpm, or `dotnet-affected` over an MSBuild project graph). Verify its affected syntax against its official docs (`references/doc-verification.md`) before proposing it. Write no unverified form.

- `check` mode and sweep's chained setup leg ask nothing here.
- Plain Bun/npm/yarn workspaces with no such tool have no affected mode.
- **The tool is installed** → propose its affected form against the base branch `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" config base` prints (`absent` → the base the code-host decision confirmed), as the full command, and validate it by **The probe worktree**. Write the base in that form, in each query below, and in `<base-tip>` as `refs/heads/<base>`, so a tag of the base branch's name never stands for it. A `<base>` with a remote's prefix takes `${CLAUDE_PLUGIN_ROOT}/references/scope-branch.md`'s **A remote's prefix**.
- **The tool is not installed** → name it and its official install command, and write no affected form until it is installed and every query passes.
- **No tool owns an affected mode** → keep the whole-suite full command and record the reason as prose beside the fence.

**No test run.** Applies to every configuration of this skill. Setup runs no test command and never starts the affected form. Running the prepare command in a probe worktree is no test run.

**The probe worktree.** Applies to an installed affected-mode tool, before the affected form is written. Run read-only tool queries in a throwaway worktree, in the order below, each step's conditions holding from that step on. Take each query's syntax from the tool's official docs (`references/doc-verification.md`). Turn remote caching off: `NX_NO_CLOUD=true` (nx), `--cache=local:rw` (turborepo), and for any other tool its own docs' switch.

- The probe edits no tracked file of the checkout and pushes nothing. Its commit stays unreferenced and no branch exists.

1. **Location.** `.superdev/probe-<random>` inside the repository's main checkout, after ensuring `.superdev/` is in `.gitignore`, so module resolution reaches the checkout's own `node_modules`.
2. **Create it.** `git worktree add --detach <dir> <base-tip>`. Then run the settled prepare command at its root, directly, since the base tip's `verification.md` has no section yet. A failing run, or one after which `git status --porcelain --untracked-files=no` lists a path, is **A failed query**.
3. **Edit and commit.** Edit one tracked source file of a leaf project the tool lists (one with no dependents, where it can tell) and commit it with `git -c core.hooksPath=/dev/null -c commit.gpgsign=false commit`, adding `-c hook.<name>.enabled=false` for each `<name>` that `git config --name-only --get-regexp '^hook\..+\.(command|event)$'` lists as `hook.<name>.command` or `hook.<name>.event`, so a config-based hook (as hk installs them), which `core.hooksPath` does not reach, runs neither. A probe commit that fails is reported and nothing is written.
4. **List query.** List the projects the form selects on that commit, with the form's base: `nx show projects --affected --base=<base> --head=HEAD`, `TURBO_SCM_BASE=<base> turbo ls --affected`, `pnpm ls --filter "...[<base>]" --depth -1`, or `dotnet affected describe --from <base>` (stdout, no file written; exit 166 means nothing changed). A form selecting no project is not written: say that it selects nothing on a real change, and that the base is the suspect.
5. **Target query.** Query whether the form's target exists on the selected projects: `nx show projects --affected --base=<base> --head=HEAD --with-target <target>` (the option table spells it `--withTarget`, the examples `--with-target`), `TURBO_SCM_BASE=<base> turbo run <task> --affected --dry=json --cache=local:rw`, for pnpm a read of each selected project's `package.json` `scripts` field, and for `dotnet-affected` no query, since it has no target concept. A target on no selected project means the form is not written: say so, and name the likely cause (the target name matches no project task).
6. **Empty-change exit.** State how the form exits when the change reaches no project, from the tool's docs (dotnet-affected exits 166, so the form maps that exit to green). Where the docs are silent, say so and ask the operator to state the exit. The operator confirms the stated exit before the form is written.
7. **Remove the worktree.** On every exit path, at whichever step setup stops, an operator answer included: `git worktree remove --force <dir>`. `git worktree prune` cleans up after an interrupted run.
8. **Write.** The affected form is written only after steps 4, 5, and 6 pass, or after the operator's answer below.

**A failed query.** Applies to a query that fails, cannot run (dependencies uninstalled in the fresh worktree), or cannot decide. Take no guess. Remove the worktree, and ask the operator to write the form as is, give a corrected form, or keep the whole-suite full command. Write nothing before the answer.

- A corrected form goes through steps 1 to 6 in a new probe worktree, which step 7 removes.
- Every answer that writes a form passes step 6 first.

**The timing command.** Applies to a repository with a full command. Read `references/test-selection.md`, which owns the contract. Derive the proposal from the full command and the detected runner (`vitest --reporter=verbose`, `pytest --durations=0`, `go test -v ./...`, or the full command alone where the runner times only the whole suite). Write the section on the user's confirmation.

- **A runner reporting no durations** records no section, with the runner stated as the reason in prose.
- **A user who declines** records no section either: ask what makes that right here, and record the reason as prose (a suite finishing in seconds is one).

**The verify skill.** Applies to decision E, in every repository that writes `verification.md`. Read `references/verify-skill.md`, which owns the section and the scaffold. Ask whether the repository has a runnable surface, an app a builder can start and drive.

- **No** → write `## Verify skill` reading `none`, and no skill file.
- **Yes** → draft `.claude/skills/verify/SKILL.md` from the §1 manifest scan, with every section of `references/verify-skill.md`'s `## The scaffold`. Mark each section the scan cannot fill `TODO`. Show the draft, and write it and the section naming its path only on the operator's confirmation.
- **A file already at that path** → keep it, or replace it only after you show a diff against the draft and the operator confirms. Never overwrite it silently.
- **Untracked inputs** are named by variable or file name only. Setup reads no `.env` value.
- **Setup runs no step of the skill** (`references/verify-skill.md`'s `## Setup runs no step`).
- **After the write**, the skill file joins §4's **The push offer**. When `git check-ignore -q <path>` matches, warn that the offer cannot carry it, and tell the operator to land it on the remote base, through their usual route such as a pull request, before `/superdev:implement`. Its base step merges the fetched remote base into the scope branch, so a local-only commit never reaches the scopetree.
- A re-run on a `verification.md` without the section asks once. One with the section asks nothing.

### F — Toolchain (optional)

**The profile.** Applies to decision F. From §1's scan, propose the package manager, the build, lint, format, and release commands agents should use, and pointers to the linter and formatter configs and style-prose docs. Record pointers, never copied rules.

- **Describe each command by intent.** Infer the conventional ones (`test` → unit tests, `test:integration` → integration tests, `lint`, `format`, `build`, a `release` or publish script).
- **Ask about an unclear component.** A script, task, or binary whose intent you cannot infer (a `make-it-so` script, an opaque MSBuild target, an unknown `compiler.exe` in `./bin`) gets "is this relevant, and if so what for?", and the answer is its description.
- **Note orphaned tooling.** A formatter or linter config no command runs (a `.prettierrc` with no `format` script and prettier not a dependency) is noted "not wired / not enforced", without grading it and without asking the user.
- **`test` defers to E.** The toolchain doc points at `docs/agents/verification.md` and restates no test command.
- **Skip only when fully empty.** No manifest, no config, and no style doc writes no `toolchain.md`. Any detection writes it.

### G — Deployment (optional)

**The posture.** Applies to decision G, seed `references/deployment.md`. Ask for one posture for the whole repository: `none` (nothing deploys), `manual` (the operator deploys outside superdev; `/superdev:ship` prints each target's command and records it pending), or `auto` (`/superdev:ship` runs each target's command after the merge, in a tree checked out at the merge commit, and only then). Propose `manual`, and list `auto` as opt-in only.

- Write `auto` only when the operator picks it.
- Leave the opt-in line reading `Unattended deploy: allowed` to the operator: write it on no run, and keep one the document holds.

**The targets.** Applies to `manual` and `auto`. Offer §1's scan as candidates. For each one the operator confirms, ask its name, the command that deploys it, and a **read-only** way to reach it (a URL, a health check, a status command). Zero confirmed targets writes the posture with an empty targets table.

- Under `auto`, say when asking that the command runs in a tree detached at the merge commit that may carry ignored files from the run (installed dependencies, build output). The command must not rely on their presence or absence, and installs and builds what it needs itself.

**`none`.** Applies to `none`. Ask nothing else.

## 3. Confirm, then write

**The draft.** Applies to the full interview. Show the user a draft of every file and the `## Agent skills` block, and let them edit before writing.

**The writes.** Applies once the draft is confirmed.

- `issue-tracker.md`: the chosen seed with the specifics filled in, or the user's prose for Other.
- `issue-tracker-plan.md`: the chosen backend's `-plan` seed with the same specifics filled in. For Other, the part of the user's prose that creates issues, records dependencies, and assigns them.
- `code-management.md`: the same, from the chosen host seed, its `## Commit messages` holding decision B's confirmed
  commit convention.
- `documentation.md`: from `references/documentation.md`, or the user's convention as prose. It always carries `## Writing standard` with decision C's answer, `none` included. It carries `## Audit set` only when decision C named documentation outside the default set.
- `knowledge-base.md`: the chosen KB seed filled in, or the Other prose. **None** writes a one-line file stating there is no separate KB, or skips the file. A remote backend carries decision D's `## Commands`, written only once the probes passed, with a re-run's verbs per **A re-run's templates**.
- `toolchain.md`: decision F's profile, by **The toolchain document**.
- `verification.md`: by **The verification document**. With no suite, the file holds no full command. With no suite and no section decision E settled, skip the file.
- `deployment.md`: from `references/deployment.md`, decision G's posture as a `` `Posture:` `` line under `## Posture` and the confirmed targets table, empty under `none` or with none confirmed. A re-run shows the delta against the existing targets and writes only what the operator changed.
- The `## Agent skills` block, by **The Agent skills block**.

**The toolchain document.** Applies to `toolchain.md`. Write freeform markdown with one section per workspace (one section outside a monorepo), each command an intent phrase and its invocation, omitting absent categories.

- **A re-run** re-scans and reconciles: add new elements, update changed ones, drop removed ones, keep the human-authored descriptions of components that still exist, re-ask only about newly unclear ones, and show the delta before writing.

````markdown
# Toolchain

## `.` — TypeScript / Node
- Package manager: pnpm (lockfile `pnpm-lock.yaml`)
- Commands:
  - Tests — see docs/agents/verification.md  (not restated here)
  - Integration tests — `pnpm test:integration`
  - Lint — `pnpm lint`  (eslint · `.eslintrc.json`)
  - Format — `pnpm format`  (prettier · `.prettierrc`)
  - `make-it-so` — tags and publishes a release  (purpose confirmed with user)
- Not wired: `.editorconfig` present but no command applies it — formatting not enforced
- Style prose: `CONTRIBUTING.md §Style`
````

**The verification document.** Applies to `verification.md`. In a repository with a suite, the first fenced block is the full command and the only fence outside the sections below that holds a command. Write each exclusion decision E's **The framework reach** settled as an `Excludes:` line beside the first fence (`references/test-selection.md`'s `## The two commands`).

````markdown
# Verification

```sh
npm test
```
````

**The verification sections.** Applies to `verification.md`, after the first fence. A command inside these sections takes a backtick span, never a fenced block, except the `## Complete selector` section, whose command is its first fence.

| Section | Written when | Form |
|---|---|---|
| `## Timing command` | decision E settled one | its command in a backtick span. No timing command writes E's one-line reason as prose in its place. |
| `## Complete selector` | the operator's explicit yes to E's selector question | `references/test-selection.md`'s format: the selector's command in a fence, then an unfenced list, one backtick-spanned path per item |
| `## Test paths` | decision E settled them | `references/test-selection.md`'s format: an unfenced list, one pattern per item. No test command writes no section. |
| `## Prepare command` | decision E settled a command or `none` | the command, or `none`, in a backtick span |
| `## CI` | decision E settled named checks or `none` | each named check as a list item in a backtick span, or `none` in a backtick span; `references/test-selection.md`'s `## CI` |
| `## Verify skill` | decision E settled a skill path or `none` | the repository-relative path, or `none`, in a backtick span; `references/verify-skill.md`'s `## The section` |

````markdown
## Timing command

`npx vitest run --reporter=verbose`
````

`````markdown
## Complete selector

The selector selects every test a changed path can affect.

```sh
npx vitest related --passWithNoTests {paths}
```

- `scripts/run-tests.js`
`````

````markdown
## Prepare command

`bun install --frozen-lockfile`
````

````markdown
## CI

- `test (ubuntu-latest)`
- `test (windows-latest)`
````

**The Agent skills block.** Applies to the full interview, and to every run that changes a document under `docs/agents/`. Read `${CLAUDE_PLUGIN_ROOT}/references/agent-skills-block.md`, and write or update the block as it states. On a re-run, write it through the offers of **The block on re-run** alone.

### Re-run: reconcile each document with its seed

**The reconcile.** Applies to a plain re-run on a configured repository, for every document whose backend stays the same, and for the gap of §0's **The old target-architecture marker**. Offer each file's tool-name differences as **The tool-name diff** states. Show each document's seed gaps. Offer each gap on its own, with the document's current text beside the seed's, or beside the marker's new line, and three choices.

- `toolchain.md`, the knowledge base's `## Commands`, and `deployment.md`'s targets keep their re-run rules above.
- **Apply.** A missing section goes in at its seed position relative to the matched neighbours. A missing or contradicted rule replaces or joins only that rule inside its section, and no old rule stays beside the new one. Every other section keeps the operator's text.
- **Record as a seed deviation.** Ask for the operator's reason and require one. Write §0's bullet into `## Seed deviations`, creating the section at the end of the document when absent. Change no other line.
- **Leave for later.** Write nothing. The gap is offered again next time.

**The tool-name diff.** Applies to each document under `docs/agents/` on a re-run, before that document's other offers. Compose one diff per file of every change §0's **A tool-name difference** gives it. Show it and offer it as a whole, with **The reconcile**'s three choices.

- A rule or sentence in the diff gets no offer of its own, whatever the answer.
- A file with no such change gets no diff.
- Each later offer reads the document as it stands then.

**An extra section on re-run.** Applies to a document with an extra section (§0), after its tool-name diff (**The tool-name diff**) and before its other offers. Give each extra section of the document as it then stands its own offer, with the three choices below. Show the section's whole text as `scope.js section` prints it, called with the document's absolute path, and say that the current seed does not hold it.

- **Delete.** Remove the section from its heading through the last line before the next heading of its level or above, or through the end of the document, blank lines included. Every other line stays as it was, its line end included. `scope.js section` prints LF line ends and no trailing blank line, so take both from the document.
- **Keep.** Write §0's **A kept section** bullet into `## Seed deviations`, at the section's top level and on one line, creating the section at the end of the document when absent. Ask for no reason. Change no other line.
- **Leave for later.** Write nothing. A dismissed question and an unclear reply are this choice.

**The wording of an extra-section offer.** Applies to each offer of **An extra section on re-run**. State no origin, and never call the section outdated.

**What git can restore.** Applies to each offer of **An extra section on re-run**, judged when the offer is made. Git cannot restore the text where the document is untracked or ignored, or where the section differs from its text in `HEAD`. Say so in the offer.

**What still cites it.** Applies to each offer of **An extra section on re-run**, judged when the offer is made. Search every file under `docs/agents/` and each root instruction file (`AGENTS.md`, `CLAUDE.md`, and `.claude/CLAUDE.md`) for a citation of the section in this document, by the section's heading or by the bold name of each call it holds. A hit that means another document's section or plain prose is no citation. Another section of the same document counts, and the section's own text does not. Name each citation in the offer with its file and line, and say that it no longer resolves after a deletion. No citation found → say so in the offer. Change no citation.

**The block on re-run.** Applies to every re-run, after every document offer is answered. Read `${CLAUDE_PLUGIN_ROOT}/references/agent-skills-block.md` and judge the block against the documents as they then stand. Make one offer per part its **What differs** names. Show the part's current text beside the proposed one. Name the document change of this run it follows from, if any. Offer each with **The reconcile**'s three choices.

- Where its **A move** or **A merge** applies, ask that first, as a yes or a no. Then offer the parts of the block or blocks that stand. Where two still stand, one offer and its answer cover a part in both.
- This offer is the topic update **A changed topic** asks of the run.
- A repository with no block gets each part offered the same way, and the first one applied creates the section where **Where it stands** states.

**The retired file on re-run.** Applies to a re-run where §0's **The retired file** finds a plain file. Offer to delete that exact path, and say that git cannot restore it. Delete it only on an unambiguous yes, by `question-form.md`'s **An acting question**.

- Record a no nowhere, so the next re-run offers it again.
- Touch no other entry under `.superdev/`, `.superdev/afk/` included.

**A `## Commands` change.** Applies to a diff or a gap that changes the knowledge-base document's `## Commands`. Before the write, run §2's **The probes** with the proposed templates. A failed probe writes none of that offer and is reported.

**A merge script change.** Applies to a diff or a gap that changes a pinned-merge script the code-host document already holds. Tell the operator that the change takes effect from the remote base, because only that copy of the script runs.

**The operator's choice.** Applies to every offer of a re-run and to every stale deviation. Write nothing without the operator's choice. List a recorded gap, diff, block part, or marker as recorded, and never offer it again.

- A re-run writes a tracked file only through these offers and the re-run rules this section names, so leaving every offer leaves every file byte-identical.
- A re-run with nothing to offer asks nothing about its documents or the block.

**A moved rule on re-run.** Applies to each `moved` line §0's **A moved rule** lists. Offer it on its own, showing the document's text of the rule beside the contract section that claims its name (`${CLAUDE_PLUGIN_ROOT}/references/plan-contract.md`'s **A cited store rule**), read with `scope.js section`, so a rule the operator customised is visible before it goes. The three choices hold:

- **Apply** → set the key from a quoted heredoc (`k=$(cat <<'SUPERDEV_TEXT_EOF' … SUPERDEV_TEXT_EOF)`), run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" moved-rules <seed> <document> --apply "$k"` with its output redirected to a `mktemp` file, and move that file over the document only when the verb exited 0 and the file is non-empty. Any other outcome writes nothing and reports the rule with the verb's message.
- **Record as a seed deviation** → the bullet names the rule by its **Moved rule name**. The document keeps the rule in full, and its own statement overrides the contract's. The override never reaches a rule marked `(binding)`: that rule holds whatever a store document says.
- **A `recorded` line** → never offered for removal.

**A stale deviation on re-run.** Applies to each stale deviation (§0). Offer **Drop** the bullet or **Keep** it. A kept one is offered again on every later re-run.

**A gap with a repository value.** Applies to a gap whose seed text carries a repository-specific value. Ask the question §2 asks for it, and write the answer, never the seed's placeholder.

- Where §2 asks none, the seed section names the fill-in: the triage label, a repository filter for a store shared across repositories, a `(fill in at setup)` section such as `## Definition of Done ticks` or the status workflow.
- Applying a seed's `## Assignee` writes no assignee into a tracked document; the answer goes to the operator file.

**The `.gitignore` line on re-run.** Applies to a re-run where `.superdev/` is not ignored, before any step that would add it to `.gitignore`. Ask before the line goes in. A no writes neither the line nor what needs it: the operator-file write, or the probe worktree and any command it was to try. The report names what was skipped.

**The operator file on re-run.** Applies to every re-run. Read the operator file. An `issue-tracker.assignee` other than `none` with no `displayName` gets the display name looked up and written per decision A, with no question.

**Missing sibling paths on re-run.** Applies to a re-run where `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" siblings` prints `<component>` lines, once the document offers are answered. Ask for the checkout of each sibling whose path reads `absent`, as decision A's **The checkout** states. Skip a sibling this run already asked about.

- **An accepted path** → write it under that component in `issue-tracker.siblings`, through an operator-file write that keeps every other sibling's entry. The store document stays as it is.
- **No checkout on this machine**, or a dismissed question → write nothing for that sibling. The next re-run asks again.
- **An operator file that is not valid JSON** → ask for no path and write none. Report the file with the verb's message, and name its repair and a re-run as the remedy.

**An absent plan document.** Applies to a re-run where `issue-tracker.md` is present and `issue-tracker-plan.md` is absent. Offer it as one seed gap. **Apply** writes `issue-tracker-plan.md` from the `-plan` seed, filled in with the store document's values, carries over the operator's text of every store-document section that matches a `-plan` seed section (append mode, the assignee, issue creation, the anchor-line writes, the tag rewrite, writing slices), and removes those sections from `issue-tracker.md`. Every store-document `## Seed deviations` bullet naming a moved rule moves with it. A carried section keeps the operator's text where the `-plan` seed does not state the rule. After the write, compare the new document in the same run and make its offers before **The block on re-run**: **The tool-name diff**, then each gap, each moved rule of §0's **A moved rule** included.

**A backend switch.** Applies to a re-run that changes a document's backend. Judge the old document against the seed of the old backend, the store document and the plan document each against its own. Offer each extra section as **An extra section on re-run** states, before you write the new seed. Then write the new seed fresh.

- A document with no old seed has nothing to judge, and nothing of it is carried over.
- Carry no `Seed deviation:` bullet over.
- **Delete** leaves the section out of the new document, and **Keep** writes its bullet there.

**A carried section.** Applies on a backend switch to each section of the old document that the operator kept or left for later, and to each unreadable or withheld one other than a section setup writes. Put it with its text unchanged at the end of the new document, before `## Seed deviations`.

- **An already kept section** moves with its bullet.
- **A withheld or an unreadable section** gets no bullet. Name it in the report. An unreadable one runs through the last line before the next `##` heading outside a fence, or through the end of the document.
- **No new document.** A switch to no document writes the file, with the one line decision D's **None** gives it, where a carried section needs it.

**A covered carried section.** Applies to a carried section, one already kept included, whose heading or job a section of the new document already covers, and to a carried store-document section whose heading or job a section of the new plan document covers. Show it beside the new text and ask which one stays, by `question-form.md`'s **Every option acts**. Write no `Kept section:` bullet for it.

- **The carried text stays** → it takes that section's place.
- **The new text stays** → the carried section is left out.

## 4. Done

**The report.** Applies at the end of the full interview and of a re-run. Tell the user these things:

- Setup is complete, and `/superdev:plan` and `/superdev:implement` now read these files.
- Every file this run changed, the root file holding the `## Agent skills` block, each root file the block left or entered, the Claude file given the import line, and `docs/architecture.md` included. A changed file left out of the commit is named as left out.
- Each extra section deleted, kept, or left, with its document, and the retired file's outcome. A deletion in a document reaches `/superdev:implement` once it lands on the remote base.
- They can edit `docs/agents/*.md` directly.
- A re-run switches backends or picks up what a newer release added, by reconciling each document with its seed (§3).
- The operator file is theirs alone and travels with no clone, so a fresh checkout configures it again or falls back to the API token's own identity.

**The push offer.** Applies at the end of every run where `git status --porcelain --untracked-files=all` lists at least one path setup wrote this run: a `docs/agents/*.md` document, the root file holding the `## Agent skills` block, each root file the block left or entered, the Claude file given the import line, `docs/architecture.md`, `.gitignore`, or the verify skill. Those listed paths are the **offer paths**. Ask per `question-form.md`, listing each offer path, and offer the choices below. A push choice acts only on an unambiguous pick of it (its **An acting question**), and any other reply is **Leave uncommitted**. `<remote>` is the value `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" config remote` prints. `absent` → offer only **Leave uncommitted** and say no remote is configured. A `<base>` with a remote's prefix takes `${CLAUDE_PLUGIN_ROOT}/references/scope-branch.md`'s **A remote's prefix**.

- **Push to a new branch.** Run `git fetch <remote> refs/heads/<base>`, then cut `superdev-setup` from `refs/remotes/<remote>/<base>` in a temporary worktree outside the checkout: `git worktree add "$(mktemp -d)/wt" -b superdev-setup refs/remotes/<remote>/<base>`, with a numeric suffix on the branch when that name exists locally or on `<remote>`. Copy each offer path into the worktree, commit there, push with `-u <remote> <branch>`, then `git worktree remove` it once the commit stands. The invoking checkout is never switched, and the files stay in its working tree. Say that `/superdev:implement` reads the configuration from the remote base, so the branch lands there through the operator's usual route, such as a pull request, before the first run.
- **Push to the current branch.** Offered only when `HEAD` is a branch. Commit in the invoking checkout and push with `-u <remote> <branch>`, the base branch included. When that branch is not the base branch decision B confirmed, say the same as for a new branch.
- **Leave uncommitted.** Write nothing more, and say the files stay in the working tree.

**The first choice.** Applies to **The push offer**. List one push choice first and mark it `(Recommended)`.

- **`HEAD` is `<base>`** → **Push to the current branch**. Before the offer, run `GIT_TERMINAL_PROMPT=0 git fetch <remote> refs/heads/<base>`. Name in the offer each commit `git log --oneline refs/remotes/<remote>/<base>..HEAD` lists, because the push carries it too. Where the fetch or the log fails, say that the list could not be checked against `<remote>`.
- **Any other `HEAD`** → **Push to a new branch**.

**The copies in the working tree.** Applies after a successful push to a new branch. Say that the committed files stay in the invoking checkout, because the other commands read them there until the branch is merged. Say that, after the merge, a `git pull` of `<base>` refuses to overwrite them. Print `git stash push --include-untracked -m 'superdev-setup copies' -- <paths>` for the operator to run from the repository root right before that pull, with each committed path filled in and single-quoted.

- After the pull, `git stash drop 'stash@{<n>}'` removes the copies, with `<n>` read from the newest `superdev-setup copies` entry of `git stash list`. Say that this entry also holds every edit made to those files since the push, and to drop nothing when the stash command printed `No local changes to save`.

**The commit.** Applies to both push choices. The commit holds the offer paths alone, and the operator file stays out of it. Its message follows the commit convention `references/commit-messages.md` reads from the `code-management.md` setup just wrote: the worktree's copy on a new branch, the checkout's on the current branch. Commit with the message file that reference states and an explicit pathspec, `git commit -F <file> -- <paths>`, so nothing the index already holds joins it.

- **A file setup wrote only part of** (the root file holding the `## Agent skills` block, each root file the block left or entered, the Claude file given the import line, `docs/architecture.md`, `.gitignore`) → diff it against the commit's parent: `git diff HEAD -- <path>` for the current branch, `git diff refs/remotes/<remote>/<base> -- <path>` for a new branch. A hunk setup did not write is named to the operator, and the file joins the commit only on the operator's yes. Otherwise it stays out, and the report says so. The two root files of **A move** or **A merge** take one answer: both join the commit, or both stay out.
- **The push** runs as `GIT_TERMINAL_PROMPT=0 git push …`, so a credential prompt fails at once. Pass the Bash tool's `timeout` set to `code-host.pushTimeoutMs` of the operator file, or 60000 milliseconds when unset, and at most the Bash tool's ceiling, 600000 milliseconds unless `BASH_MAX_TIMEOUT_MS` raises it.
- **A refused commit**, a hook whose tooling the fresh worktree lacks included, is reported with git's output per `references/commit-messages.md`'s `## A refused commit or merge`. The files stay uncommitted: in the checkout on the current branch, and in the worktree on a new branch, which is kept, not removed, with its path and the files in it named to the operator.
- **A failed push** is reported with git's output. The commit stays local, and a new branch's worktree is removed with the branch kept.

**Secrets.** Applies to every write. Record only env-var **names** for secrets, never token values. A remote URL that carries a login is written without it. The operator file holds identifiers, display names, time bounds, and the test-slot count only.

**No hierarchy.** Applies when §1 found no `AGENTS.md` hierarchy. Point the user at `/superdev:document`, whose bootstrap mode seeds the initial hierarchy and glossary from the existing code.
