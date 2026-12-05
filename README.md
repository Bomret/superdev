# superdev

An agent left alone will ship with confidence — whether or not anyone agreed what "done" means, whether
or not its own tests prove anything, whether or not the diff ever got a second look.

superdev makes it stop and check first.

superdev is a Claude Code plugin that takes a feature from a rough idea to a verified deploy: brainstorm,
plan, implement, review, document, pull request, ship, verify, and wrap-up. Alongside that chain it
audits your tests, sweeps a whole repository for problems, reports the state of every run, and publishes
docs to a knowledge base. It needs no other plugin.

- `/superdev:plan` interviews you until the **Definition of Done** is checkable. Then it cuts the work into
  small **vertical slices**, each one green on its own.
- `/superdev:implement` builds the slices. A plan of 3 behaviour slices or fewer runs test-first, inline,
  however many rename or documentation slices it holds. A plan with more behaviour slices runs in parallel, one
  isolated git worktree per slice, and a separate reviewer subagent checks each behaviour slice before it
  merges.
- `/superdev:review` reviews the whole scope against the Definition of Done and runs no full suite. It starts
  from a red suite record or a failed CI check as a finding.
- The chain continues through docs, pull request, merge, deploy, and verification. Each chain command starts
  the next one in the same turn at its clean exit. Implement runs on through review and document to
  submit-pr. On an attended run, submit-pr asks once whether to ship. A yes runs on through ship,
  verify-ship, and wrap-up. Where CI checks are named, a yes merges once every named check is green. Where
  `docs/agents/code-management.md` carries the check-status read script, ship waits up to 60 minutes for them.
  Without that script, ship refuses while a check is pending, and you run `/superdev:ship <scope>` again once
  the checks are green.
  `/superdev:ship` takes the full-suite evidence for the head it merges.
  The evidence is every named CI check green. Where no checks are named, it is a local run of the full suite.
  Where the host refuses the merge while a reported check is still pending, and `docs/agents/code-management.md`
  carries the check-status read script, ship waits up to 60 minutes for the reported checks.
  It then retries the same merge once.
  Every other exit prints the next command for you to type.
- Deterministic hooks hold the rules a prompt cannot. A subagent's command that merges or pushes is denied.
  A deliberately obfuscated command, such as `G=git; $G push`, gets through. An implementer's Edit, Write, or
  NotebookEdit is refused in another checkout of a repository that holds a run, outside its `.superdev/`. The
  same fence covers that repository's git directory. `scope.js` reports an outside edit of a run's ledger or trace, and
  the review grades an untraced write.
- Backends are pluggable. Slices live in GitHub Issues, Jira, Forgejo or Codeberg Issues, or a tracker you
  describe. Docs can go to a knowledge base such as a GitHub Wiki or Confluence.

Full documentation: the [superdev wiki](https://github.com/Bomret/superdev/wiki).

## Commands

```
/superdev:setup        → configure backends in docs/agents/*.md (once per repo)
/superdev:brainstorm   → (optional) turn a vague idea into a plan-ready intent
/superdev:plan         → interview + slice a feature into the slice store
/superdev:implement    → drive the slices to merge onto the scope branch
/superdev:review       → whole-scope review against the Definition of Done, with a fix loop
/superdev:document     → reconcile in-repo docs + knowledge base with the code
/superdev:submit-pr    → push the scope branch and open the PR
/superdev:ship         → merge the reviewed PR and deploy per the repo's posture
/superdev:verify-ship  → check the Definition of Done on the deployed system
/superdev:wrap-up      → close the scope and take the run down
/superdev:conduct      → drive a feature shared by several repositories, one headless chain per repository
/superdev:afk          → while you are away, take every released scope anchor through merge and close, one headless session each
/superdev:abandon      → drop an intent file, an intent record, or a run before it ships
/superdev:status       → read-only: every run's progress and what to do next
/superdev:publish-kb   → send staged knowledge-base pages to the configured backend
/superdev:review-tests → read-only audit of test cost and test gaps
/superdev:sweep        → read-only review of code, docs, tests, and config in one report
/superdev:upgrade      → install the latest release
```

```mermaid
flowchart LR
  brainstorm["brainstorm (optional)"] --> plan --> implement --> review --> document --> submit["submit-pr"]
  submit --> ship
  ship --> verify["verify-ship"] --> wrapup["wrap-up"]
  ship --> wrapup
```

`/superdev:ship`, `/superdev:verify-ship`, and `/superdev:wrap-up` start only when you type the command,
ask for it, or the command before them starts them. Ship also starts on your yes to submit-pr's ship question, which submit-pr asks once on an attended run, and on carried consent: after a ship refusal you typed, a clean review or document pass on the submitted scope starts ship again.
When verify-ship settles every Definition-of-Done line, it starts `/superdev:wrap-up` itself in the same
turn. A fully verified scope then closes without another prompt.
Wrap-up still runs every check and asks every question it asks when you type it.

`/superdev:conduct <feature-label>` starts only when you type it. It serves a feature whose scope anchor several
repositories share. The conductor starts each repository's chain as a headless `claude -p` session in that
repository's checkout, passing `--conducted`. A conducted session runs as an unattended one does. Where it would
block, it ends on one line naming its question. The conductor shows you that question and resumes the same session
with your answer. A conducted submit-pr relays its ship question the same way, and only your yes starts that
repository's ship.

A **gate** is a cross-repository blocker that `/superdev:plan` marks as `base` or `release`. A `base` gate clears when
the producer's pull request merges into its base. A `release` gate clears when the producer's deploy target prints a
new version from its optional `Version` command. The conductor then writes a `Gate cleared:` line on the gated slice,
and only that line satisfies the gate. Only a Jira store is supported. The conductor keeps its state in a git-ignored
conduct record and writes no repository's run root.

`/superdev:abandon` starts only when you type it. It lists everything a target owns, including what would lose work, asks one question,
then closes the pull request and records as abandoned and deletes the branches, worktrees, and run root. It covers a run from `planned`
through `submitted`, and a merged pull request goes to `/superdev:wrap-up` instead.

Work that would carry no `behavior` slice, such as a rename or a prose fix, can leave the chain: brainstorm at its
hand-off and plan on a new plan offer to do it inline, in its own worktree on an `inline/<slug>` branch, with no
slice store record, scope branch, or pull request.

## Install

Prerequisites: Claude Code, and `node` on PATH. superdev runs on macOS, Linux, WSL, and native Windows with
Git Bash. Some backends also need `jq`, `gh`, `tea`, or an API token.

```
/plugin marketplace add https://github.com/Bomret/superdev.git
/plugin install superdev@superdev
```

The install pins the latest release tag. Both commands write to your **user** settings, so run them once
per machine. A repository cannot enable the plugin for you: Claude Code declines a network marketplace
declared at project scope, so a clone never enables a plugin nobody asked for.

Then, in each repo, run `/superdev:setup` once, then `/superdev:plan` and `/superdev:implement`.

Optionally, install the superdev-view pane, a live view of the repository's `.superdev/` folder: its scopes and
each scope run's event log. It needs Claude Code 2.1.287 or later, and installing it installs superdev too.

```
/plugin install superdev-view@superdev
```

To update, run `/superdev:upgrade`, then `/reload-plugins`.

To hack on superdev itself, load a clone's working tree:

```
git clone https://github.com/Bomret/superdev.git
cd superdev
claude --plugin-dir ./plugin
```

A checkout loaded this way runs its working tree, not the release, so a half-edited guardrail hook fires on
the very run that edits it.

A session started in a superdev checkout without `--plugin-dir ./plugin` runs the installed release. When
that release's version differs from the checkout's, the session opens with a notice naming both versions.
The notice offers three remedies: load the working tree, bring the install up to date, or update the checkout. An installed
release older than the first release carrying this check gives no notice.

## Learn more

- [Install and configure](https://github.com/Bomret/superdev/wiki/Guide:-Install-and-configure)
- [Plan a feature](https://github.com/Bomret/superdev/wiki/Guide:-Plan-a-feature)
- [Ship and wrap up](https://github.com/Bomret/superdev/wiki/Guide:-Ship-and-wrap-up)
- [The command chain](https://github.com/Bomret/superdev/wiki/The-command-chain)
- [Concepts](https://github.com/Bomret/superdev/wiki/Concepts)
- Every guide and topic page: the [wiki home](https://github.com/Bomret/superdev/wiki)
- Why it is built this way: [`docs/adr/`](docs/adr/)
- Contributing: [`CONTRIBUTING.md`](CONTRIBUTING.md). Releases: [`RELEASING.md`](RELEASING.md)

## Attribution

Distills MIT-licensed material from [superpowers](https://github.com/obra/superpowers) (© Jesse
Vincent) and ponytail (© Dietrich Gebert), plus engineering-skill patterns. The writing standard draws on
ASD-STE100 (© ASD) and cites the tekom Praxisleitfaden as prior art. See `NOTICE`.

## License

MIT. See `LICENSE`.
