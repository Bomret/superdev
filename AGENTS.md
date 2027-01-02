# superdev

A self-contained **Claude Code plugin** that takes a feature from a rough idea to a verified deploy:
brainstorm, plan, implement, review, document, pull request, ship, verify, and wrap-up. Beside that chain
it audits tests, sweeps a repository, reports run status, and publishes a knowledge base. It gives you interview-driven
vertical slicing and an execution tier judged from the size and the risk of the slices. Only a recorded consent opens a
merge. The slice store and the code host are pluggable.
No prerequisite plugins.

## Need something? Read this

| Goal | Start here |
|------|------------|
| Understand the plugin, install, updating | [`README.md`](README.md) |
| Cut a release | [`RELEASING.md`](RELEASING.md) |
| Slice schema, lifecycle and status | the reference that owns it, routed by [`plugin/references/AGENTS.md`](plugin/references/AGENTS.md) |
| Domain language (ubiquitous terms) | [`CONTEXT.md`](CONTEXT.md) |
| Architecture decisions (why it is built this way) | [`docs/adr/`](docs/adr/) |
| In-repo documentation convention (this AGENTS.md hierarchy) | [`docs/agents/documentation.md`](docs/agents/documentation.md) |
| Writing standard for docs | the standard [`docs/agents/documentation.md`](docs/agents/documentation.md) names |
| What kind of information a doc owes its reader | the reference that owns it, routed by [`plugin/references/AGENTS.md`](plugin/references/AGENTS.md) |
| Add or adjust a backend (slice store, code host, KB) | the seeds in [`plugin/references/`](plugin/references/), routed by its `AGENTS.md` |
| Attribution and license | [`NOTICE`](NOTICE), [`LICENSE`](LICENSE) |

## Structure

```
.claude/
  CLAUDE.md            — pulls this document into a session opened here (`@../AGENTS.md`), so the
                         working contract below is always loaded. Installing the plugin is a
                         user-scope action no tracked file can perform, so this repo ships no
                         `settings.json`; `README.md` → Install carries the operator steps, and
                         `.claude/settings.local.json` stays gitignored
.claude-plugin/
  marketplace.json     — marketplace manifest (deliberately NO version field) listing `superdev` and the
                         optional `superdev-view` mod, which depends on it (ADR 0276). Each `source` is a
                         `git-subdir` entry with `ref` `v<version>`: `superdev`'s `path` `plugin` copies only
                         the shipped tree below, `superdev-view`'s copies only `mods/superdev-view`, both as
                         the release tag holds them
.github/workflows/     — the CI workflows, each stating what it runs in its own header. The cross-platform
                         workflow runs the knowledge-base template suite and the `child` verb's
                         process-tree suite on Linux, macOS, and Windows (Git Bash) for every pull request to
                         `main` (ADR 0212, ADR 0336). The full-suite workflow
                         runs `node scripts/run-tests.js` on Linux for every pull request to `main`.
                         `docs/agents/verification.md` → CI names its check
plugin/                — the SHIPPED tree: everything a user's install copies, nothing else
  .claude-plugin/
    plugin.json        — plugin manifest (name, version, author); version is the SINGLE source of truth.
                         No `hooks` field — Claude Code auto-loads the standard hooks/hooks.json.
  skills/              — the `/superdev:<name>` surfaces, one `<name>/SKILL.md` each (ADR 0102); each
                         skill file states its own contract
  agents/              — the subagents, one body each (`*.md`); each body states its own contract
  hooks/               — the deterministic Node hooks; `hooks.json` registers every hook, and each hook's
                         header comment states its contract
  lib/                 — every module: code that no hook registration and no prose step runs (ADR 0151).
                         `hooks/` and `scripts/` hold entry points only, each keeping its path and exports.
                         A module has one responsibility and opens with its file name and a colon naming
                         it, so the directory is the list of modules
  references/          — backend seed templates and the runtime references; its own AGENTS.md routes them
  scripts/             — the runtime CLIs, entry points over `lib/`
  vendor/              — third-party code shipped unmodified with its license, one folder per package.
                         A `lib/` module loads it, and `NOTICE` names it
  LICENSE · NOTICE     — copies of the root files, so the shipped tree carries its own attribution
tests/                 — one suite per shipped executable, named for it, plus a suite for a module or a
                         maintainer-only script where one is named for it; named `node:test` cases that
                         assert with `node:assert`, run under `node` by `node scripts/run-tests.js`
                         (ADR 0059). A large entry point's suite is split flat by topic into
                         `tests/<entry>-<topic>.test.js` over one `<entry>-setup.js` that is no suite
                         (ADR 0139, ADR 0151). A file that does not
                         end in `.test.js` is a shared helper, and its header comment states what it provides
docs/adr/              — architecture decision records (why the plugin is built this way)
docs/agents/           — superdev's own backend config (dogfooded: this repo's slice store, code host, documentation, KB, toolchain, verification, deployment)
docs/architecture.md   — the target architecture `/plan` authors: the modules and dependency rules the code
                         and prose follow; `plugin/references/target-architecture.md` owns its form
docs/research/         — maintainer research notes, each answering one decision question with dated sources
docs/invariants.md     — the invariant register
docs/known-issues.md   — Claude Code platform behaviour superdev works around, each entry with its
                         shipped mitigation and dated verification
mods/                  — Claude Code mods; each mod's own AGENTS.md owns it and states whether the root
                         marketplace lists it
scripts/               — the maintainer-only CLIs `node scripts/run-tests.js` runs; `scripts/AGENTS.md` owns them
release.config.cjs     — semantic-release config (semantic-release-replace-plugin bumps plugin.json and
                         the marketplace source's `ref`)
package.json           — dev-only tooling (Bun); NOT published to npm
.node-version          — the maintainer Node major (`26`) a version manager such as fnm installs; not shipped
CHANGELOG.md           — release-managed by semantic-release; do not hand-edit
CONTEXT.md             — the domain-language glossary (ubiquitous terms); maintained by /plan
README.md · RELEASING.md · CONTRIBUTING.md · SECURITY.md · CODE_OF_CONDUCT.md · NOTICE · LICENSE
```

The plugin ships as markdown and JS hooks. There is **no build step**: the marketplace source's `path`,
`plugin`, is what limits an install to the shipped tree, and its `ref` pins the install to the release
tag (ADR 0131), so releasing stays a plain commit. `skills/`,
`agents/`, and `references/` are prose. `hooks/`, `lib/`, `vendor/`, and both `scripts/` dirs are executable. Paths inside
`plugin/` resolve against the plugin root at runtime, so prose there names them without the `plugin/`
prefix; `scripts/drift/lib.js`'s `docPath()` resolves the same plugin-relative paths for the
maintainer-side checks.

This tree is layout only: each line states the rule that fills its directory. The **Child DOX Index** at the
end of this document names the files that own each subtree's contracts.

## Stack

- **Bun.** The repo package manager and release runner (`bun.lock`). No test runs through it.
- **Node.** The hooks' runtime and a prerequisite on the user's PATH, which Claude Code does not
  install. `hooks.json` invokes `node`, because not every environment has Bun. Bun is maintainer-only.
- **semantic-release.** Deterministic, commit-driven releases (`release.config.cjs`), published to
  **GitHub** through `@semantic-release/github`.
- **Conventional Commits.** They drive the version bump. `feat` gives a minor bump, `fix` and `perf`
  give a patch bump. **Pre-1.0 policy:** `!` or `BREAKING CHANGE` also gives a **minor** bump (a
  `releaseRules` entry in `release.config.cjs`). superdev stays below 1.0.0 until it has proven itself
  in real use, and removing that rule is what opens the first deliberate 1.0.0.
- **No breaking changes before 1.0.0.** superdev has no official release below 1.0.0, so no change
  counts as breaking for an adopter. A plan removes or renames a command, flag, environment variable,
  or file format without a compatibility shim or a migration step. Its consumer-compatibility release
  risk reads `none`, with this rule as its reason.

## Working rules (repo-specific: read before you edit hooks, the version, or the release config)

- **Hooks are CommonJS** (`.js`, `require`). `plugin/package.json` is the anchor: it carries
  `"type": "commonjs"` and ships with the plugin, so Node never walks past the install directory to
  whatever `package.json` an ancestor of the user's plugin cache happens to carry. A `"type": "module"`
  found there treats every hook as ESM and breaks them all in production. Do **not** change that
  field, and do not add `"type": "module"` to the root `package.json` either. Only `.mjs` is ESM,
  because that is scoped by extension.
- **Each contract is stated once, in its owner.** A contract lives in the file that owns it: a skill, an agent body,
  a hook's header comment, a reference, a suite's header, a child `AGENTS.md`, `docs/invariants.md`, or an ADR. This
  document cites the owner instead of restating the contract, and its Child DOX Index names the owner of each
  subtree. A contract this document alone states moves to its owner before it leaves here.
- **A growing set is described by the rule that fills it, never enumerated.** A directory is the list of its
  members. This document names no lib module, test suite or suite topic, agent, skill, hook, or reference file.
  It states the rule each directory follows instead, so adding a member leaves it unedited. Citing one skill
  command as the actor of a rule is no enumeration. A path to one owning index, such as
  `plugin/references/AGENTS.md` or `docs/known-issues.md`, is none either, and a reference file inside
  `plugin/references/` is one. The rule extends **Prose states no count of a growing set** (ADR 0064) from
  numerals to member lists.
- **Every shipped executable has a suite in `tests/`, named for it.** Add one for any new hook or
  script. `node scripts/run-tests.js` runs every `tests/*.test.js` suite under
  `node`, which matches the production runtime. The suites and the tail run concurrently, as many at once as
  `os.availableParallelism()` reports, so a suite must share no mutable state with another. A suite writes only inside a
  temporary directory it created itself, reads the repository's files without writing them, and uses no fixed path
  another suite could also use. A breach shows as a suite that fails only when another runs beside it. A suite builds each fixture
  repository once per process and copies it per case. A suite expresses each case as `test(name, fn)` from `node:test`, with a
  name unique within the suite. Module scope holds only requires, fixture building, and helpers. An `after()` hook
  removes each temporary directory the suite makes itself. The preferred form for a directory a shared helper makes is
  removal from one `process.on('exit')` listener in that helper. A suite then registers nothing for that cleanup.
  A suite's cases run only after all of its module-scope code has run. A case leaves `process.exitCode` as it found it. A case reaches no `process.exit`.
  A case awaits every piece of async work it starts. A shared helper registers no case and no `node:test` hook. A
  process listener is no `node:test` hook. Each `run-tests: <label>: <ms> ms` line is wall clock including the wait for a CPU,
  so time one suite alone with `time node tests/<suite>.test.js` (`scripts/AGENTS.md` → run-tests.js; measured on Node v26.12.1, about 90 s for the full run, in `docs/agents/verification.md`). No roster needs an edit when a suite is added. The runner then runs the superdev-view mod's suites
  (`claude plugin test mods/superdev-view`), `invariant-check.js` against this repository's own register, `drift-check`'s own
  `--selftest`, `drift-check` itself, and `claude plugin validate ./plugin` as a manifest-validation
  gate. A suite that commits in a fixture repository sets `commit.gpgsign=false`, `maintenance.auto=false`, and
  `gc.auto=0` for every git child by requiring `tests/fixture-git.js` at its top (it appends to `GIT_CONFIG_COUNT`). A
  maintainer's global signing setup then never fails a fixture commit. The helper also points `GIT_CONFIG_SYSTEM` at
  `tests/fixture.gitconfig`, because the receiving side of a push reads no `GIT_CONFIG_COUNT` entry. Neither a commit nor a
  push then starts a detached auto maintenance run that repacks a template's objects while `copyFixture` copies it.
- **A duration assertion is legitimate only against a same-run baseline, or a qualitative ceiling.**
  A process that did not finish carries no verdict (INV-0009): never bracket a bounded `spawnSync`
  with `Date.now()` and assert an absolute elapsed ceiling, because wall clock includes every
  millisecond the process spent descheduled, and a correctly bounded call under scheduler starvation
  produces the same reading as a real defect (ADR 0086). Compare against what the same run itself
  measured instead, or against the bound the test itself configured (`tests/publish-kb-setup.js`'s `hangBound()`, ten times
  the slowest healthy backend spawn that run timed, and the checks relative to it). A bound a check measures
  a healthy command against is itself taken from the same run, never fixed. Where the failure
  the assertion catches is qualitative — catastrophic backtracking is effectively unbounded — a loose
  ceiling still falsifies exactly what a tight one did, so keep the ceiling and loosen it rather than
  drop it. A fixed window between two processes' acts is a duration assertion too. A case that expects one
  process to act within a set time of another's startup, exit, or signal reads a slow scheduler as a defect.
  Order such acts by a handshake instead: a marker file one process writes and the other waits for, or a pid
  that answers `ESRCH` once its process is reaped. A ceiling that only turns a hang into a failure is no bound
  a check measures against. It sits far above any healthy run, ends the wait with an exit code or message of
  its own, and judges no speed. A
  linear-time pin takes both readings through `tests/linear-time.js`'s `timePair`, which measures the CPU
  time of the thread running the code, so time the process spends descheduled reaches neither reading
  (ADR 0149). It keeps its own input ratio and a multiplier ceiling between linear and quadratic growth,
  and passes that ceiling to `timePair` as its fourth argument. Machine load can still move a CPU-time
  reading, so `timePair` measures a pair again when it reads at or over the ceiling, up to three attempts
  in all, and the pin judges the last pair. A one-off load spike then decides no pin.
  `timePair` needs `process.threadCpuUsage()`, so `package.json`'s `engines.node` requires Node 24 or later
  for the test toolchain. The hooks under `plugin/` do not use it.
- **Tests run on CI.** CI runs every suite on each pull request to `main`, and its result is the evidence for a change.
  An agent working here runs no test locally, one case included, unless a maintainer asks for that run. A new or changed
  test gets its first result on the pull request. `node scripts/run-tests.js --related` with no path runs the repository's
  checks alone and no suite, so run it locally before you hand a change over. A run a maintainer asks for is the smallest
  one that answers the question. Shipped prose holds adopters' runs to a rule of its own, no run without due cause
  (ADR 0242). [`plugin/references/AGENTS.md`](plugin/references/AGENTS.md) routes test selection to the reference
  that states it.
- **Shipped code carries no test seam** (ADR 0154). Under `plugin/`, no environment variable, parameter,
  default, export, or comment exists for a test's sake. A suite reaches behaviour through the shipped
  entry points and the real inputs they take, and a suite that needs a different bound or remote builds
  its fixture around the unchanged code. The `test-seams` drift check holds the forms it can scan
  (`scripts/AGENTS.md`).
- **Normalize a path before you compare it.** A path from git output or from command text can be an MSYS
  path on Windows (`/c/Users/…`). Hooks and scripts normalize it before comparing it with a path Node
  builds (ADR 0150).
- **Version lives only in `plugin/.claude-plugin/plugin.json`.** Never hand-edit it. semantic-release and
  `semantic-release-replace-plugin` bump it on release. `marketplace.json` carries no version, which
  avoids a double pin where `plugin.json` would silently win. Its source's `ref` names the release tag,
  `v` followed by that version, and the same release step rewrites it (ADR 0131). Never hand-edit it
  either. The same step sets `mods/superdev-view/.claude-plugin/plugin.json`'s version to the release
  version and rewrites that mod's `ref` (ADR 0276), so never hand-edit those either.
- **Claude Code is superdev's only harness** (ADR 0102). Skills, agents, and references name Claude
  Code's features, tools, and frontmatter directly. Prose is not written harness-neutral for
  portability.
- **Backends are pluggable.** This covers the slice store, the code host, and the knowledge base, and
  nothing else. To add one of them, write a new seed in `references/`. `/superdev:setup` turns that seed
  into the matching `docs/agents/*.md` in the *consumer* repo, and a later re-run offers the seed's newer
  sections and rules to that document as seed gaps (ADR 0107). `skills/` and `agents/` stay
  backend-agnostic. Do not hardcode a backend into them.
- **A repository document superdev writes in a consumer repository names no tool** (ADR 0348, INV-0269). The
  backend seeds and the document templates hold to it, and this repository's own documents name superdev, because it is
  their subject. `docs/agents/` owns every project rule, and the root instruction file's `## Agent skills` block is a
  derived copy of those documents (INV-0273). [`plugin/references/AGENTS.md`](plugin/references/AGENTS.md) routes the
  reference that states the wording rule and the reference that owns the block.
- **Docs follow a writing standard.** `docs/agents/documentation.md` names it, and the doc agents apply
  it to prose they write. This repo uses `controlled`
  (ADR 0012). The standard's own `## Scope` section states where it applies: the `AGENTS.md` tree, `README.md`, ADR text, glossary
  entries, knowledge-base pages, report text, and comment text a doc pass rewrites in a code file. Prompt prose is outside that list, and has its own rules
  below. A review still applies named sections of the standard to governed prompt prose, through the
  **Prompt-prose form** lens.
- **Prompt prose follows the prompt-architecture rules.** They govern `skills/`, `agents/`, and
  `references/` prose:
  - **Installed instructions cite no document an install lacks** (ADR 0367, INV-0286). An install copies `plugin/`
    alone. Thus the Markdown under `skills/`, `agents/`, and `references/`, `AGENTS.md` files excepted, cites no
    superdev glossary entry, ADR, invariant, or known issue. State the rule itself. Define a term where it is used, or
    name the shipped file and section that owns it. Edit a changed term in [`CONTEXT.md`](CONTEXT.md) and at each such
    site. Mark a rule a store document cannot override `(binding)`. A mention of the consumer repository's own glossary,
    ADRs, or register stays, and so does an example that shows an id's format. The `shipped-citations` drift check
    (`scripts/AGENTS.md`) refuses the forms it can scan.
  - **Prompt the positive.** Steering by prohibition drags the forbidden behaviour into context and makes
    it more available. Phrase the wanted behaviour, and reserve `never` for real contracts.
  - **Completion criteria demand.** "Every modified model accounted for" forces thorough work where
    "produce a change list" does not. Write every done-condition in the demanding form.
  - **Hiding later steps needs a real context boundary.** A subagent dispatch, or a path handed instead
    of inlined text, clears context. An inline mention does not. ADR 0020 is the applied case.
  - **Descriptions are permanent context load.** Every agent `description`, and every skill `description`
    within the skill listing's budget, is always loaded: front-load the trigger word, one trigger per
    branch (synonyms are one branch written twice), and cut identity the body already carries. A skill
    carrying `disable-model-invocation: true` is the exception: its description stays out of the model's
    context and is read only by a human browsing the slash commands
    ([skills docs](https://code.claude.com/docs/en/skills.md), checked 2026-10-08).
  - **A step that starts another skill names the Skill tool.** Write "call the Skill tool with
    `superdev:setup`", never a bare "run `/superdev:setup`", and name one skill per call. Upstream
    mattpocock/skills adopted this because a skill named in prose loads less reliably (its CHANGELOG, PR
    #878); superdev has not measured that gain (ADR 0129). A step whose target carries
    `disable-model-invocation: true` cannot reach it through the tool, so it tells the operator what to run
    instead, and so does every line written for the operator, such as the Next block.
  - **A contract in an agent body also holds in the dispatch prose that reaches it.** Both halves arrive
    in one prompt, and the dispatch is the later, more specific instruction, so it wins a conflict
    ([`CONTEXT.md`](CONTEXT.md) → *Dispatch prose*, ADR 0035). An edit to a contract in `agents/` also
    edits the `skills/` sentence that dispatches it, and a review reads the two together.
  - **Write each agent body and each listed file as prompt concepts.** The convention is in
    [`CONTEXT.md`](CONTEXT.md) → *Prompt concept* and *Main sentence*, and in ADR 0169, ADR 0190, ADR 0270, and ADR 0271.
    The glossary's *Prompt concept* entry lists the governed files, skill files and references alike. An edit to `plugin/agents/`
    or to a listed file keeps every concept's invariants. A review checks the **No overlap** invariant (ADR 0170).
    It also judges the form of each added or edited sentence by named sections of the writing standard (ADR 0269).
    The review lenses [`plugin/references/AGENTS.md`](plugin/references/AGENTS.md) routes carry both checks. The review
    checklist's effect rule grades what they find, and each lens states where a reviewer reads it.
  - **Prose states no count of a growing set.** "The eight shipped hooks" reads as a fact and is a
    hostage: adding a hook makes it false in every document repeating it, and nothing fails. Name the
    set, or name its members, and keep a numeral only where the number is the fact — a cap, a
    threshold, or a fixed arity (ADR 0064).
- **A new drift check tests a mechanical fact or forbids a form** (ADR 0153). A mechanical fact is a link
  or section target that resolves, a number that is unique, a file or command that exists, or a property
  of code or configuration. A forbidden form is text shipped prose or this document must never contain. No drift check
  asserts how a positive clause is worded, and none compares a value with a comment.
- **ADRs and invariants govern production assets only.** An ADR in `docs/adr/` and an entry in
  `docs/invariants.md` state a rule that constrains a production asset: a file under `plugin/`,
  `.claude-plugin/`, or `mods/superdev-view/`. What prompted the rule does not decide this, and a rule that
  constrains a production asset and the setup together is an ADR or an invariant too. A rule that constrains
  only this repository's build, test, documentation, or release setup (`tests/`, `scripts/`, `.github/`,
  `package.json`, `release.config.cjs`, the docs conventions) is a working rule here or in
  `scripts/AGENTS.md`. [`plugin/references/AGENTS.md`](plugin/references/AGENTS.md) routes domain modeling to the reference that states the rule.
- **Platform-dependent claims carry dated verification.** An ADR, or an entry in
  [`docs/known-issues.md`](docs/known-issues.md),
  states a claim about Claude Code behaviour. When you re-check that claim, record a dated update naming
  the version and the observed evidence ("Verified 2026-08-19, on Claude Code 2.1.x, output …"). A stale
  platform claim then shows its age instead of silently misleading.

## Known issues (Claude Code platform)

[`docs/known-issues.md`](docs/known-issues.md) lists the Claude Code platform behaviour superdev works around, each
entry with the mitigation it ships. Read it before you change subagent prose or the unattended block.

## Common commands

```
bun install                        # install dev deps (release toolchain)
node scripts/run-tests.js          # every tests/ suite, drift-check, plugin manifest validation
node scripts/run-tests.js --related <path>...  # the tail plus the suites the paths reach
node scripts/run-tests.js --help   # the accepted forms; any other argument is refused, exit 2
node tests/<suite>.test.js         # one suite, no tail
GH_TOKEN=$(gh auth token) bun run release  # cut a release from clean main (see RELEASING.md)
```

superdev carries no A/B harness measuring it against a no-plugin baseline (ADR 0129). `tests/` check that
the plugin does what its prose says, and `drift-check` that its links, numbers, and forbidden forms hold,
never that saying it helps.

## Agent skills

The project's rules for everyone who works in this repository, coding agents included. Each section names the document
its rules come from. An automated workflow with its own steps follows the linked documents where the two differ.

### Branches and pull requests

Cut each branch from `main`. Push it to `origin` and open a ready-for-review pull request against `main` on GitHub
(`Bomret/superdev`), through the `gh` CLI. Pull requests are squash-merged, and a person decides when one merges. See
`docs/agents/code-management.md`.

### Commit messages

Conventional Commits, with a header `type(scope): subject`. The type is the kind of change, and the scope is the
feature's short name where there is one. The subject is in the imperative. Add a body where the change needs one. The
pull-request title follows the same rule, because it becomes the commit message on `main` and decides the version bump.
Example: `test(merge): cover a merge refused by the commit-msg hook`. See `docs/agents/code-management.md`.

### Tickets

Tickets live in the GitHub issues of `Bomret/superdev`. To file one, open a plain issue with a title and a description.
Add no label and set no status, because those mark planned work. See `docs/agents/issue-tracker.md`, and
`docs/agents/issue-tracker-plan.md` for the calls that file planned work.

### Tests

Tests run on CI, not locally. CI runs the full command, `node scripts/run-tests.js`, on every pull request to `main`.
Before you hand a change over, run `node scripts/run-tests.js --related` with no path: it runs the repository's checks
and no test file. Run a test locally only when a maintainer asks for it, as the smallest run that answers the question:
`node --test-name-pattern="<pattern>" tests/<suite>.test.js` for one case, or `node scripts/run-tests.js --related
<path>...` for the test files the paths reach. A fresh checkout needs no preparation. See `docs/agents/verification.md`.

### Documentation

A hierarchy of `AGENTS.md` files. Read each one from the root down to the area you change. Update the nearest one when
a rule it states changes. Prose follows the `controlled` writing standard, in American English. See
`docs/agents/documentation.md`.

### Knowledge base

The wiki of the GitHub repository, in English, for the people who use the plugin first and its maintainers second. Only
`/superdev:publish-kb` writes to it. See `docs/agents/knowledge-base.md`.

### Toolchain

Bun installs the development dependencies (`bun install`) and runs the release. Node runs the hooks and the tests. There
is no build step, no linter, and no formatter. See `docs/agents/toolchain.md`.

### Deployment

Nothing deploys with a change, and you run a deploy command only when a person asks for it. A release
(`bun run release`) covers every merged change at once. See `docs/agents/deployment.md`.

# DOX framework

- AGENTS.md files are binding work contracts for their subtrees. Before editing, read this root doc
  plus every AGENTS.md on the path to each file you touch, in the current session. The nearest doc
  controls local detail. No child doc may weaken a parent.
- After every meaningful change, do a DOX pass. Update the closest owning AGENTS.md when purpose,
  ownership, durable structure, contracts, workflows, constraints, or user preferences changed. Update
  every affected parent, child, and Child DOX Index too. Delete stale or contradictory text immediately.
  A change that alters no behavior and no contract may leave the docs unchanged, but the pass still
  happens.
- Create a child AGENTS.md only when a folder becomes a durable boundary with rules of its own. Section
  order: Purpose, Ownership, Local Contracts, Work Guidance, Verification, Child DOX Index. Broad rules
  live in parents, concrete detail in children. Keep both concise, current, and operational, with no
  duplicated rules and no history.
- When the user requests a durable behavior change, record it here or in the relevant child AGENTS.md.

## Child DOX Index

**The children of this root.** [`scripts/AGENTS.md`](scripts/AGENTS.md),
[`plugin/references/AGENTS.md`](plugin/references/AGENTS.md), and
[`mods/superdev-view/AGENTS.md`](mods/superdev-view/AGENTS.md). Add a child only when a subtree becomes a durable
boundary with rules of its own that do not fit here.

**Routing.** Each line names the files that own a subtree's contracts. A DOX pass edits the owning file this index
names, and edits this document only when a rule it alone owns changes.

- `plugin/skills/`. Each skill's own `SKILL.md`, and the references it reads, which
  [`plugin/references/AGENTS.md`](plugin/references/AGENTS.md) routes. Governed by **Working rules, Backends are
  pluggable**.
- `plugin/agents/`. Each agent's own body, and the dispatch prose in the skill that reaches it. Governed by
  **Working rules, Backends are pluggable**.
- `plugin/hooks/`. Each hook's header comment, `hooks.json`, [`docs/invariants.md`](docs/invariants.md), and
  [`scripts/AGENTS.md`](scripts/AGENTS.md) for the modules a hook requires. Governed by **Working rules, Hooks are
  CommonJS** and **Every shipped executable has a suite in `tests/`, named for it**.
- `scripts/`, `plugin/scripts/`, `plugin/lib/`. [`scripts/AGENTS.md`](scripts/AGENTS.md), which also owns the
  drift-check table.
- `plugin/references/`. [`plugin/references/AGENTS.md`](plugin/references/AGENTS.md), and each reference's own
  opening.
- `tests/`. Each suite's and helper's header comment, under **Working rules, Every shipped executable has a suite in
  `tests/`, named for it**.
- `mods/superdev-view/`. [`mods/superdev-view/AGENTS.md`](mods/superdev-view/AGENTS.md).
- `docs/adr/`. Each ADR. `docs/invariants.md`. Each entry. `docs/agents/`. Each backend's config file.
- `docs/known-issues.md`. Each entry, governed by **Working rules, Platform-dependent claims carry dated
  verification**.
- `.claude-plugin/`. The manifests, governed by **Working rules, Version lives only in `plugin.json`**.
- `.claude/`. [`README.md`](README.md) → *Install* owns the operator's install and dogfooding steps.
- `CONTEXT.md`. The domain glossary, for every term it defines.
