# scripts/

## Purpose

Standalone deterministic code, run with `node`, alongside `plugin/hooks/`.
The shipped CLIs live in `plugin/scripts/`: `scope.js` (the run-state CLI, ADR 0022), `kb-patch.js`
(the knowledge-base section merge, ADR 0027), `publish-kb.js` (the backend-independent half of publishing a scope's staged
knowledge-base pages, ADR 0069), and `sketch-render.js` (the design sketch renderer, ADR 0324). The modules behind them live in `plugin/lib/` (ADR 0151). One of these is `md-to-storage.js` (the markdown to Confluence `storage` conversion
`lib/kb-apply.js` requires, ADR 0109). The maintainer-only ones live here in `scripts/`: `drift-check.js`
(the checks of mechanical facts and forbidden forms, ADR 0153), `invariant-check.js` (the invariant register validator,
ADR 0093), and `run-tests.js` (the suite runner). This doc owns them all regardless of which dir each lives in.

## Ownership

This doc owns what each script guards and the contracts between them. Repo-wide rules stay in the root
[`AGENTS.md`](../AGENTS.md): the stack and the working rules. [`RELEASING.md`](../RELEASING.md) owns the release flow.

## Local Contracts

### The operator configuration (ADR 0207)

The operator configuration is `.superdev/info.json` of the main working tree. A setting lives there and in no environment variable, because a file shows what is set, belongs to one repository, and is documented by the plugin, where a process environment is invisible and can change behavior from outside (ADR 0207). `plugin/lib/operator-config.js` reads it
(`operatorSection(cwd, section)` and `operatorBoundMs(cwd, section, key, fallback)`), and a missing file, section, or key gives the
fallback silently. A file that is not valid JSON gives the fallback too, and `operatorSection` names it once per process on stderr. The time-bound keys are `code-host.pushTimeoutMs` (`lib/remote-ref.js`, 60000 ms), and `knowledge-base.timeoutMs` (`lib/kb-backend.js`, 30000 ms). The count key is `verification.testSlots` (`lib/test-slots.js`, 1), read by `operatorCount(cwd, section, key, fallback, min, max)`: a whole number from `min` to `max` is the count, and any other value reads as absent and is named once on stderr, as a bad bound is. `knowledge-base.teaLogin` and the
other `knowledge-base` keys reach a backend template under `operator` in its values file. No superdev-owned environment variable
carries a setting or a value (ADR 0207). `lib/push.js` exports `boundEnded(cwd, signal)`, the phrase every bound-ended git call
reports, which names the bound and `code-host.pushTimeoutMs`.

### scope.js, the run-state CLI (ADR 0022)

`scope.js` owns the CLI and the verbs, and requires only modules from `plugin/lib/` (ADR 0151). Each verb's code lives in
a module of its own: the ledger verbs in `ledger-lifecycle.js` and `ledger-records.js`, `suite` and `base` and `get` in
`suite-base-get.js`, `test` in `test-verb.js`, `child` in `child-run.js` (which also exports `deadlineSeconds`, the deadline validator `afk` and `conduct` share, and runs its command through `run-supervision.js`'s watcher, ADR 0336), `publish`, `published`, and `adopt` in `run-state.js`, `open` in `plan-open.js`, `revise` in `revision.js` and, for `check` and `apply`, `revise-apply.js` (ADR 0356), `dod-merge` in `dod-merge.js`, `interfaces` in `interfaces.js` (ADR 0353), `adf` in `adf-from-md.js` and `adf-to-md.js`.

Each verb in this list is in the module of its own name:

- `body-section`
- `dod-line`
- `dod-sync`
- `dod-tags`
- `dod-check`
- `dod-own`
- `ci`
- `prepare`
- `citations`
- `source-set`
- `push`
- `handover`
- `fetch-run`
- `follow`
- `slice-branches`
- `wip`
- `discard`
- `status`
- `section`
- `moved-rules`
- `tier`
- `dod-open`
- `contained`
- `red-evidence`
- `review-files`
- `candidates`
- `siblings`
- `denial`
- `consent`
- `merge`
- `route`
- `config`

`collisions` is `scope.js`'s own `verbCollisions` over `collisions.js`'s `findCollisions`.

`check` is `after-step-check.js`'s `verbBaseline` and `verbAfter`. `conduct` is `conduct-record.js`'s `verbConduct` (ADR 0303). It exports `VERSION_RE`, the form of a gate's released version. It takes `agentSessions` from `agent-sessions.js`. It takes `SESSION_ID_RE` and `findTranscript` from `session-transcript.js` (ADR 0318), and `conduct status`'s Now line is `now-line.js`'s `nowLine`, which takes the same two. `gate` is `gate.js`'s `verbGate` (ADR 0305, INV-0222). It takes `VERSION_RE` from `conduct-record.js`, `fail` from `refusal.js`, and `maskFencedLines` and `startsWithGateMarker` from `md-sections.js`. `afk` is `afk-record.js`'s `verbAfk` (ADR 0306, INV-0225). It takes `VERSION_RE` from `conduct-record.js`, `withRunLock` from `run-digest.js`, and `writeFileAtomic` from `atomic-write.js`. `config` reads its document through `config-doc.js`'s `readConfigDoc`. That is the one read of a `docs/agents/` document that tells an absent document from one that cannot be read. INV-0213 states it. `config` reads its values through `remote.js`'s `parseRemote` and `spelledBase`, `deployment-doc.js`'s `readPosture`, and `verification.js`'s `verificationCommandsOf`. `route`'s posture at the merge commit also calls `readPosture`. `resolveRemote` reads through `readConfigDoc` too. It refuses a document that cannot be read. `branch` is `scope-branch.js`'s `resolveScopeBranch`, and `branch delete` is `branch-delete.js`'s `verbBranchDelete` (ADR 0274, INV-0204). It takes its network calls, its failure words, and the lines it quotes from `push.js`. It takes `judgeContainment`, `holdsEveryChange`, `refetchMark`, and `unreadMark` from `containment.js`, and `resolveRemote` and `shownRemote` from `remote.js`. It takes `gitOwnText`, `pushTimeoutMs`, `configuredRemotes`, `sameBranch`, `baseRef`, and `refetchRemote` from `remote-ref.js`, `confirmedTips` from `push-record.js`, and `ancestor` from `slice-merge.js`. `prototype push` is `prototype-branch.js`'s `verbPrototypePush` (ADR 0287, INV-0210). It takes `gitCall`, `lastLine`, `remoteRejection`, `boundEnded`, `CREDENTIAL_RE`, `statusLine`, and `remoteDeclined` from `push.js`, `gitOwnText` from `remote-ref.js`, and `resolveRemote` and `shownRemote` from `remote.js`. Its `--delete` flag takes `deleteOnRemote` and `KEPT_EXIT` from `branch-delete.js`, and `configuredRemotes` from `remote-ref.js`. `deleteOnRemote` is the remote and remote-tracking delete that `branch delete` also calls. `prototype-branch.js` also holds `prototypeBlock` and `checkPrototypeRecord`. `prototypeBlock` reads the `**Prototypes:**` header that `init` keeps. `checkPrototypeRecord` is the check that `adopt` and `--delete` apply to it. `abandon inventory` is `abandon.js`'s `verbAbandon` (ADR 0288, INV-0211). Its `computeInventory` is the in-process inventory `abandon apply` recomputes. `abandon.js` takes `gitCall`, `lastLine`, and `boundEnded` from `push.js`, and `realish` from `discard.js`. It takes `configuredRemotes`, `sameBranch`, and `baseRef` from `remote-ref.js`, and its judgment of a landed slice from `slice-merge.js`. It takes `judgeContainment` from `containment.js`, `resolveRemote` and `shownRemote` from `remote.js`, and `readLock`, `lockJudge`, and `STALENESS_MS` from `run-lock.js`. `abandon apply` is `abandon-apply.js`'s `verbApply`. It takes `computeInventory` and `readTip` from `abandon.js`, `gitCall`, `lastLine`, and `shellWord` from `push.js`, `shownRemote` from `remote.js`, and `sharedBound` from `handover.js`. It takes `deleteLeased`, `shownDelete`, `DONE_WORDS`, `GATE_EXIT`, and `KEPT_EXIT` from `branch-delete.js`. `deleteLeased` is the leased remote delete that `branch delete`, `handover`, and `slice-branches` also run. `checkout` is `scope-checkout.js`'s `scopeCheckout`, and `lock` is `run-lock.js`'s `verbLock`; `run-lock.js` also holds the run lock's reader, its one-hour bound, and `lockJudge`, the liveness rule (ADR 0322, INV-0244) that `plan-open.js`, `abandon.js`, and `pre-run-lock.js` share, which reads `claude agents --json` through `agent-sessions.js`'s `listAgentSessions`. `prerun` is `pre-run-lock.js`'s `verbPrerun`. `run-roots.js` holds the one scan of `.superdev/scopes/*/` that `status` and `candidates` share. `trace` lives in `scope.js` over `trace-log.js`'s `readRunTrace`, `jsonLine`, and `traceFlags`, its flag parser. The vocabulary beneath them is `ledger.js` (the stage rank and the readers and writers of
a ledger's header lines, bullets, and table rows), `refusal.js` (the refusal error `fail`, `exitWith`, and `readPresent`), `verification.js` (`verificationCommands`,
`verificationCommandsOf`, `prepareCommandOf`, `namedChecksOf`, `completeSelector`, `isTestPath`), `git-spawn.js` (`LOCAL_READ_TIMEOUT_MS`, `gitSpawn`, `localRead`, `refuseKilled`, `gitThrow`, `parseBranchList`, `resolveCommit`, `refResolves`, `literalEnv`, `existsAt`, `fileAt`, `listWorktrees`),
`containment.js` (`testContainment`, `judgeContainment`, `holdsEveryChange`, `refetchMark`, `unreadMark`, `baseHistoryHasPatch`, `baseCommitHoldsBranch`, `patchInBaseHistory`, `commitInBaseHistory`), `main-work-tree.js` (`mainWorkTree`, `scopesDirFor`, `mainTreePath`), and
`trace-log.js` (`TRACE_KINDS`, `TRACE_FILE`, `appendTrace`, `readTrace`, `readRunTrace`, `jsonLine`, `traceFlags`). Each `plugin/lib/` module opens with its file name and a colon naming its one
responsibility, so the directory is the list of modules. `git-spawn.js`'s `existsAt` is the shared existence check at a commit: `true` for a path the commit holds, an empty
file included. It returns `false` for a path the commit does not hold. It returns `null` where git cannot say. It reads no blob, so a file of any size answers, and a
directory or submodule entry answers `true`. `fileAt` reads a file's text at a commit, `''` for an empty or absent file, and takes
`existsAt` where `show` fails, except where a signal ended the `show`: it then answers `null` with no second read.
Every shared local read runs through `localRead` under `LOCAL_READ_TIMEOUT_MS`, one 60 s bound no setting changes, with a kill signal
(ADR 0290, INV-0009): `resolveCommit`, `refResolves`, `existsAt`, `fileAt`, `listWorktrees`, `mainWorkTree` of `main-work-tree.js`,
`configuredRemotes` of `remote-ref.js`, and every local read of `containment.js`. A caller's own
`timeout` replaces the bound. A read a signal ended carries no verdict. `resolveCommit`, `refResolves`, `mainWorkTree`,
and `configuredRemotes` then throw the refusal
`git <verb> was ended by signal <signal> — no verdict` through `refuseKilled`, whose error carries `noVerdict` (`{ verb, signal }`).
`existsAt` and `fileAt` answer `null`, and `listWorktrees` answers `{ failure }` naming the signal. A spawn that never started is a
Spawn failure and keeps its answer (ADR 0087). `judgeContainment` answers `not-contained` where a local read was ended, and names that
read in its result's `unread` field (`{ verb, signal }`); `unreadMark` prints it as `local <verb> no verdict`. `fileAt`'s `show <commit>:<path>` read is literal by its syntax. `existsAt` reads the path with the flag
`--literal-pathspecs`. It runs under `literalEnv`, the environment without `GIT_GLOB_PATHSPECS`, `GIT_NOGLOB_PATHSPECS`, and `GIT_ICASE_PATHSPECS`, because git refuses those beside the flag.
A path `:foo` is that file, never pathspec magic. A path `a*` is that file, never a glob. At startup `scope.js` loads only `refusal.js`, `printable.js`, `ledger.js`, and `trace-log.js`, with what they require. Every other module
loads when a verb that uses it runs, through an accessor that names the module in a literal `require`, so the
`--related` require scan still reaches it. `scope.js` exports only the names a requirer uses. A name it re-exports from a
lazily loaded module is a getter that returns that module's own value. No module requires an entry point. `scope.js` owns the ledger's schema through `ledger.js` and is the only `ledger.md` read and write path in the chain:
`open <type>/<slug> --base <base-ref> [--remote <remote>] [--lock <nonce>] [--session <id>]`, `init`, `stage set`, `slice`, `degraded add|add-denial|reset-denials`, `unresolved add|clear`,
`deferred add|resolve`, `related add|resolve`, `minors add <slice-id>|clear`,
`docs set <value>|clear`, `docs owe` (the reason on stdin), `docs owed` (read-only, like `docs fresh`), and `docs settle` (the owed doc pass, ADR 0370, INV-0050), `docs fresh --branch <b> --base <ref>` (`docs-fresh.js`; read-only: no trace line, no digest seal, no run lock), `docs restart` (`docs-restart.js`; writes no ledger line, and appends the run's one `docs-restart` record to the trace, INV-0229), `pr set <n>|clear`,
`reviewed set --branch <b> [--tip <sha>]` (`reviewed-tip.js`), `reviewed check --branch <b> --base <ref>` (read-only: no trace line, no digest seal),
`findings add|set|cycle|batch|list|reset` (`review-log.js`; `list` is read-only, and no subcommand writes a trace line),
`covered set --branch <b> [--tip <sha>]`, `covered advance --start <sha> --branch <b> --base <ref>` (`covered-tip.js`), `covered check --branch <b>|--sha <commit> --base <ref>` (read-only: no trace line, no digest seal),
`deploy set <target> pending|deployed|failed [--exit <n>]`, `deploy get`,
`suite set <green|red|denied|none> <sha>`,
`suite reusable --branch <b> [--base <ref>]`, `suite rerun <test-file> <triage-ref>`, `suite failed <test-file>...`,
`suite waive <ship|review> <commit> --ending red|denied|unfinished [--failed <test-file>]...` (the operator's words on stdin),
`base set <sha>`, `base resolve --branch <b> --base <ref>`,
`get stage|step|branch|anchor|tier|built-at-lite|slices|unresolved|degraded|deferred|related|minors|denials|docs|pr|reviewed|covered|suite|failed|waived|revision|revisions|revised`,
`state [--json] --root <run-root>` (every field `get` names in one read-only call, from the ledger alone: no git, no trace line, no digest seal; `--json` prints one object with list fields as arrays and `failed` as the failed test files, its `@ <sha>` staying in `get failed` and the text output; `suite-base-get.js`'s `verbState`), `adf from-md|to-md`, `body-section --heading <text> --text-file <path> --checkout <path> [--add-after <heading>] [--diff]`,
`status` (which renders the whole `/superdev:status` report), `trace [--slice <id|scope>] [--kind <kind>[,<kind>]] [--last <n>]` (prints the run trace's records as JSON lines, filtered, read-only), `section <file>` (read-only, the heading line on stdin), `moved-rules <seed> <document> [--apply <key>…]` (read-only), `tier --root <run-root>` (read-only), `tier set <lite|full> --reason <text> --root <run-root>`, `dod-open --root <run-root> [--tag docs]` (read-only), `contained <base> <branch> [--remote <remote>]` (read-only), `branch --root <run-root>`, `checkout --root <run-root>`, `lock --root <run-root>`, `denial <pass> [--unattended | --conducted] --root <run-root>`, and `route --root <run-root> …` (each read-only), `candidates --stage <stage>[,<stage>]` (read-only, no run root), `siblings` (read-only, no run root), `red-evidence --root <run-root> --branch <branch> [--ci-head <sha> --ci-file <path>]` (read-only), `publish [--component <name>] [--history-file <path>] --root <run-root>` (the anchor body on stdin), `published [--component <name>]` (the anchor body on stdin; read-only, no run root), `adopt [--component <name>] [--shipped]`, `root <slug>`, `revise begin|replace|plan|published|writing|wrote|writes|abort|check|apply`,
`staging <scope> [--count|--line|--stamp <sha>]`, `interfaces --base <range base> --root <run-root>`, `collisions --base <ref> --branch <ref> --range-base <ref> [--also <ref> …]`, `citations --range-base <ref> --branch <ref> <id>…`, `source-set [<path>]`, `source-set --tests`, `push --root <run-root> --remote <remote> --base <base-ref>`, `handover --root <run-root> [--remote <remote>] --base <base-ref> [--final]`, `fetch-run [--first-start] --root <run-root> --remote <remote>`, `follow --root <run-root> --remote <remote> --anchor <reference> [--component <name>] [--apply] [--session <id>] [--takeover]` (the anchor body on stdin), `slice-branches --root <run-root> [--remote <remote>] [--delete-merged]`, `wip --root <run-root>` (read-only), `wip commit --root <run-root> --tree <tree> --message-file <path>` (NUL-separated paths on stdin), `dod-merge --root <run-root> [--anchor-body <path> [--component <name>]]`, `dod-sync --root <run-root> [--component <name>] [--adf]`, `dod-line`, `dod-tags [--map-file <path> | --qualify <component>] [--adf]`, `dod-check [--slices-file <path> [--edges-file <path>]]`, `dod-own --component <name> --slices-file <path> [--plan]`, `dod compare --root <run-root> --component <name> --slices-file <path>`, `ci --sha <sha> [--root <path>]`, `ci --sha <sha> --wait --read <script> [--timeout <s>] [--root <path>]`, `prepare <tree>`, and `test`.
A bare `--help` or `-h` prints the usage of every verb, those this list leaves out included. After a verb, it prints that verb's entries (`helpText`, below). Both exit 0. A flag's value, or the text after `add`, `add-denial`, `reset-denials`, or `resolve`, is data and never a help request.
The CLI checks for help before any verb reads stdin or touches a ledger.
An unknown verb, or no verb, refuses with exit 1 and appends the full usage on stderr.
A stdin verb such as `dod-line` therefore never waits on input for it.
`lib/usage.js` holds the usage text once. `usage()` returns all of it, and the refusals that print usage append it whole.
`helpText(verb, sub)` returns a cut of the same lines: the header and the `--help, -h` line, then the verb's **entries**.
An entry starts at a line indented exactly two spaces whose first token is the verb, and runs through the lines indented deeper.
The verb is `argv[0]` and matches whole, so `pr --help` prints no `prepare`, `publish`, or `push` entry.
The subcommand is the first later token that is no flag, after the values of every value-taking flag (`--repair` takes two).
A subcommand narrows the cut to the entries whose **syntax head** names it as a literal word.
The syntax head is the entry's first line after the verb.
It ends at a run of two spaces or at the first token that starts with `-` or `[`.
The CLI splits the head's words on `|`.
A `<…>` placeholder holds no literal word, and that includes nested placeholders.
A subcommand that names no entry prints every entry of the verb.
No verb, a flag in first position, or a verb with no entry prints the whole usage.
`suite set` writes the **suite record** (CONTEXT.md) — the last full-suite run's result and the commit
it ran on, as `**Suite:** <result> @ <sha>` — refusing a sha that does not resolve to a commit in the
repository; `get suite` prints `<result> <sha>` back, or nothing on a ledger with no record (INV-0017).
`suite reusable` is the reuse half of that same rule. It exits 0 with a line that opens `reusable`, or with the
Markdown-only scope line below. Otherwise it refuses with exit 1.
An unrecognized argument is a refusal. No slice store commits its own records on the scope branch (ADR 0110), so a
commit since the record counts. Four routes on test evidence reach exit 0. Where all four refuse, a **ship waiver**
(CONTEXT.md, INV-0274) at exactly the tip reaches exit 0 as well. The verb then prints `reusable: ship suite waiver for <tip>, no passing run` and writes
nothing. It refuses the waiver where the suite record is unreadable, or reads `none` at the tip while an `**Unresolved:**` bullet stands.
`suite waive` writes that waiver, or the review waiver `red-evidence` reads, as the `**Waived:**` header, with one `**Degraded:**`
bullet in the same ledger write.

With `--base`, a call that every route and the waiver refuse judges whether the scope is a **Markdown-only scope** (CONTEXT.md, ADR 0364).
`markdownOnlyRefusal` of `lib/suite-base-get.js` reads the range from the scope's range base to the tip. On a yes the verb prints
`no full run needed: only Markdown changed`, exits 0, and writes nothing. On a no it refuses with both reasons.
`tests/scope-suite-markdown-only.test.js` holds its cases.

The first route is the exact tip. The record is `green`, the run trace backs the recorded commit with a passing clean full run, and `<branch>`'s tip is
that commit. The second route is a green record at an ancestor of the tip, carried over the range by the carry ladder below.
A refusal on a moved tip names the failed condition after `predates tip`. The third route is a `red` record at the tip
under the recorded rerun. A `red` record at an ancestor of the tip also qualifies, where every path changed since passes the Markdown-only rules (ADR 0189). The fourth route is a run at the tip with no record at the tip, or a green one (ADR 0182,
ADR 0186): the latest full run the run trace records at the tip passed on a clean tree, whoever wrote it. A record at the tip that is not green decides
by the third route alone. The fourth route writes the run it accepts as the record, `green @ <tip>`, and leaves a record that already reads so untouched. No other route writes. A write is a ledger write: `writtenRoot` checks the run digest first. The verb appends no trace record.
**An adopted run** (ADR 0353) is a run root whose ledger `adopt` or `follow --apply` wrote. `lib/trace-log.js`'s `readEvidenceRuns` is the one read
of test evidence, which `suite reusable`, `red-evidence`, and `test`'s reuse take. It leaves out every pass recorded before the
adopt. A failure recorded before the adopt stands, and the recorded rerun refuses a failed full run made before it.

Every route refuses where a failed or `unknown` run whose commit reads `unknown` stands after the run that backs the record (INV-0009, triage #265). A record that carries a kind, which an earlier release wrote as `whole`, backs nothing, and `suite set` and `suite reusable` refuse `--whole`.

The **carry ladder** (ADR 0313) judges a green record at an ancestor of the tip. `carryRefusal` of `lib/suite-base-get.js` takes
the first rung the range changed since the record fits, and a change to the run configuration refuses every rung. A changed
`docs/agents/verification.md` keeps the record only where its **Run configuration** (CONTEXT.md) is the same
at both commits the carry judges: the full command as written, the prepare command, the test-path entries, and the
complete selector's command and files (ADR 0230, ADR 0313). `runConfiguration` and `configRefusal` compare them through the readers of
`lib/verification.js`. A refusal names the part that changed, and a `verification.md` git cannot read at either commit refuses.
The test paths come from the tip commit's `verification.md`. `isTestPath` of `lib/verification.js` reads them. The run trace's
`lib/run-tree.js` wraps that classifier.

1. The **Markdown-only carry** (ADR 0128) holds when every path changed since the record ends in `.md` and none is a
   test path. It needs no test run at the tip (ADR 0189, INV-0175). It refuses when the run trace records a failed full, path, or
   selector run there, and when the latest run there reads `unknown`.
2. The **file carry** holds when every changed path is Markdown or a test-path file that exists at the tip and that an earlier
   `path` run record names. A passing clean `test path --listed` run of each such test file from the tree root, at the tip, is the
   evidence, and no run there failed or reads `unknown`. A plain `path` record can come from a run of single cases, so it backs no
   file (ADR 0358). A helper never takes this rung: a `test path --listed` record holds a `since` field and names no file. A
   `test path --since` record of an older release does the same. So no such earlier record qualifies a helper, and neither does
   the carry run's own.
3. The **selector carry** (ADR 0175) judges any other range. The tip's `docs/agents/verification.md` declares the selector in a
   `## Complete selector` section: its first fence is the selector's command, each list item names one selector file in
   backticks, and a listed directory covers every path under it. `completeSelector` of `lib/verification.js` reads the section.
   The rung reads `selector` run records, which `scope.js test selector --since <ref>` writes.
   Without the declaration the path that fits no earlier rung is the refusal. With it, the carry holds where no changed path is a
   selector file, the command carries `{paths}`, no run at the tip failed, the latest `selector` run there passed on a clean
   tree, and one passing clean `selector` run after the last failed one recorded a path set that names every changed path
   itself. A directory in that path set covers no file under it. A run records its path set in the `files` field of its `run` record.

Where no rung holds, the gate runs the full command.

`suite rerun <test-file> <triage-ref>` writes the ledger's one `**Rerun:**` header, `<file> @ <tip> <ref>`. The tip is the
checkout's HEAD, and the file is a root-relative blob at it, its path read literally as `existsAt` reads one. A tip that already carries a
record refuses a second one. A record for another tip is replaced.

`suite failed <test-file>...` writes the ledger's one `**Failed:**` header, `<file>... @ <tip>`: the test files a full
run at the tip failed in. The tip is the checkout's HEAD, and each file is a root-relative blob at it, its path read literally. The verb refuses
no file and a token holding whitespace. A record for another tip is replaced.
`get failed` prints the record back, `<file>... @ <sha>`, or nothing on a ledger with no record.

The **recorded rerun** (ADR 0172, ADR 0313) is the third route. The record must be at the tip, or at an ancestor of it where
every path changed since passes the Markdown-only rules (ADR 0189). The `**Failed:**` record and the rerun record must each
name the record's commit, and the failed record names exactly the one file the rerun records. A full run that names no
failing file leaves the record red. Exactly one full run at the record's commit failed, and no file run of another test file
failed there. After that failed run, a run of the recorded file alone passed on a clean tree from the tree root, and no later run of
it there failed. The controller reads whether one test file caused the failure and quotes that reading in the triage record.
The verb checks the trace and the ledger.
`base set` writes the `**Base:**` header, the remote base tip the base step merged into the scope branch,
as a full commit, refusing a sha that does not resolve. `base resolve` prints the scope's range base: the
newer of `merge-base(<ref>, <b>)` and the recorded tip, the tip counting only when it resolves and is an
ancestor of `<b>`, and the merge-base alone when no usable record exists or neither candidate holds the
other (ADR 0120). Both flags are required: no verb defaults the base. `publish` carries the header and
`adopt` rebuilds it, as they do `**Suite:**`.
`degraded
add-denial` prefixes its bullet `denied: `, which is what separates a denied verification dispatch from
the other degraded shape sharing that line, and `get denials` counts those prefixed bullets — the number
an unattended run caps at two (ADR 0041). `degraded reset-denials` appends a bullet prefixed
`denials reset: `, and the count runs from the last such marker, so a human who addressed the cause
returns the whole budget while every recorded denial stays on the line (ADR 0044). Both prefixes are
structural, so plain `degraded add` refuses a text beginning with either and names the subcommand that
owns it. `get degraded` prints every bullet whatever its prefix, prefixes intact.
Every bullet add writes the `- ` marker itself (`ledger-records.js`'s `addBullet`). It refuses text that opens with
a list marker: `-`, `*`, or `+` after optional indentation, then whitespace. It appends the local date, ` (YYYY-MM-DD)`,
unless the text already ends in a date, so a bullet carries its date once. `minors add` writes a bare slice id. `degraded add`, `unresolved add`, `deferred add`, and `related add` record a
bullet already on the line, its date set aside, once. A `resolve` matches the bullet text as `get` prints it, date
included, or the text first added (**Local paths**, below). `slice <id> <status> --range` takes `<base>..<tip>`, two full lowercase hex commit ids of one length, and
refuses any other value (`ledger-lifecycle.js`'s `checkRange`). `tests/scope-bullets.test.js` holds these cases.
While the tier record reads `lite`, `slice <id> in-progress`, and a `slice <id> merged` that moves the row there, also name the slice on the
ledger's `**Built at lite:**` line (ADR 0375, INV-0056, `tier.js`'s `markBuilt`). `tests/scope-tier.test.js` holds those cases.
`unresolved add -`, `deferred add -`, `deferred resolve -`, `related add -`, `related resolve -`, `degraded add -`,
`degraded add-denial -`, and `degraded reset-denials -` — the sole word `-` past the subcommand — read the
bullet text from stdin, one trailing newline stripped, instead of a shell-interpolated argument
(`references/dod-ticks.md`, triage #680); a classifier's own refusal (`add-denial`) or an operator's own
reason (`reset-denials`) can carry a quote just as easily as any other bullet text. Any other shape of
these subcommands' own arguments keeps joining its
positional words with spaces as it always has.
No step end, stage write, or `adopt` reaches a git remote: the run trace and the reports stay in the local run root
(ADR 0353, INV-0276), and `tests/scope-step-end.test.js` holds those cases.

**Local paths** (INV-0276). `lib/local-paths.js`'s `localPathScrubber(cwd)` replaces the main checkout's path, each
run's own worktrees under it, and the home directory with `[checkout]` and `[home]`. It also replaces the top level of
the checkout that holds `cwd` with `[checkout]`. This covers a linked worktree outside the main checkout. It matches
each directory's own spelling and its dash-encoded one. `scope.js` stores every bullet add, the `suite waive` bullet, the reason of `tier set`,
and each note `dod-line` and `dod-sync` write with the placeholders. The `dod-line` criterion and tag stay as given, so
the line still pairs with the anchor's. A bullet add dedupes, and `deferred resolve` and `related resolve` match, with
the placeholders on both sides, so a bullet stored with its path still matches. A `resolve` text that held a local path
and ends in no date matches the bullet under any date. `tests/scope-local-paths.test.js` holds these cases.

**Outside text** (INV-0216). `plugin/lib/printable.js` is the one filter for text that a store, a remote, a backend, a test,
an agent, or another session chose. INV-0216 states which text that is, which characters are unsafe, and what passes
unfiltered. `printable.js` states the use of each function and where a refusal is filtered. `shown` of
`dod-line.js` joins a criterion or a checklist line onto one line and passes it through `printable`. `jsonLine` of
`trace-log.js` writes each unsafe character as a `\uXXXX` escape, so the line decodes to the value as written. Every CLI
under `plugin/scripts/` ends a refusal through `exitWith` of `refusal.js`, which writes the whole message before it exits.
The module lists in this document leave out each import from `printable.js`. `tests/printable.test.js` holds the filter's
cases, and `tests/printable-sites.test.js` the print sites no other suite reaches.

`appendTrace(runRoot, record)` in `trace-log.js` is the single writer of `trace.jsonl` (ADR 0328). Only the step verbs, `open`, and a `stage set` that
closes a step (`step` records), `scope.js test` (`start` and `run` records), `docs restart` (its `docs-restart` record), and the consent
verbs and `merge` (`consent` records) append. `revise begin` appends a `consent` and a `revision` record, and `revise apply` a `step` record where it ends a
step. `follow --apply` appends a `consent` record, and a `revision` record in two cases. In the first, the anchor shows a revision,
or a step of one, that the ledger lacks, an aborted revision aside. In the second, a revision of this machine stands that wrote
nothing to the store and that the anchor does not show. No verb takes a caller-chosen record, except `consent withdraw` and `revise begin` (INV-0117). Every
other ledger write appends none. Each record `appendTrace` writes also sets the run root's `run.lock` mtime to now when the lock is a regular file, so a
working run stays live (ADR 0220, INV-0186). It creates no lock, changes no content, follows no symlink, and a failed
refresh leaves the append's result as it was.
`scope.js` exports only the names a requirer uses, among them
`readLedgerHeader`, and no hook and no sibling script requires `scope.js`: each requires the module that
holds what it uses. `readLedgerHeader`, the per-header ledger-line reader, lives in `plugin/lib/ledger.js`,
and `hooks/scope-prune.js` and `hooks/slicetree-sweep.js` both require it there instead of carrying their own
regex. `hooks/scope-prune.js` requires `patchInBaseHistory` — the containment probe (ADR 0082) — and
`commitInBaseHistory` — the third tier (ADR 0248) — from `plugin/lib/containment.js` through a `require` of
its own. Each takes an optional fourth argument, the per-call read record (`{ unread }`) that holds the first local read a signal ended, and answers `true`, `false`, or `null` for a failed git call or a read a signal ended, so the hook records only a decisive not-contained
answer (INV-0199). `baseHistoryHasPatch` and `baseCommitHoldsBranch` are their boolean forms, which read `null` as `false`. The tiers fall back differently from the reader. The reader missing stops that hook's sweep outright. A tier missing narrows the containment test to the tiers the hook keeps, silently. A tier is missing when its module cannot load or lacks it. A module requires no entry point, so a `require` of a module runs no CLI code, and `scope.js`
guards its own CLI entry with `require.main === module`. No hook writes the run trace (ADR 0328).
`hooks/steer.js` takes `deliver` and `stopReason` from `steering.js` through one guarded `require`. A module that fails to load leaves it delivering and denying nothing (ADR 0316, INV-0159). `conduct-record.js` takes `AGENT_RE`, `steerDir`, `steerFile`, `appendHint`, `appendStop`, `archiveParticipant`, and `archiveAll` from `steering.js`, and `conduct-status.js` takes `steerFile`, `parseEntries`, and `takenOf`. `hooks/consent.js` takes `holdsRun` from `consent-hook.js` through one guarded `require` and starts `scope.js consent record` detached (ADR 0334, INV-0254, INV-0159). `tests/consent-hook.test.js` holds its cases. `publish-kb.js` takes
`readLedgerHeader`, `STAGES`, and `SLUG_RE` from `ledger.js`, `mainWorkTree` from `main-work-tree.js`, and `fail` and `readPresent` from
`refusal.js`, through its `lib/kb-*.js` modules. It reaches no containment verdict and runs no git command for its gate (ADR 0278). `base set` appends no trace record. Normalisation is per
header: `Stage` and `Branch` are single tokens,
cut to the first whitespace-delimited token and stripped of markup and trailing punctuation.
`Anchor` is a prose title that reaches a pull request, trimmed and otherwise left alone. An empty
header line reads as absent, not as an empty string. Both `readLines` and `readLedgerHeader` split
on `\r?\n`. A `ledger.md` an editor or `core.autocrlf` wrote with CRLF line endings reads exactly as
an LF one does. A lone `\r`, the classic-Mac line ending, reads as absent, and that is deliberate.
Any verb that writes the file normalises it back to LF. `status` prints markdown: a table with one row per
scope (stage, slice count, tally per slice status), then a second table, `| Run | Note | Detail |`, with one
row per note. A `|` in a note's detail is escaped. A scope name or slice title is escaped for
markdown, and a file name prints as code. A scope whose
ledger stage reads `shipped` prints a row with no slice count and no tally, and no blocked note. A scope whose
ledger stage reads `closed` prints no row. When every run root is closed and has no note to print, `status` prints
`No open superdev runs in this repo.`
`hooks/scope-prune.js` (ADR 0007) is about to reap that run root, so per-slice detail is no longer
work in flight. Its `**Degraded:**` line does not print either: it asks for no act once `/superdev:wrap-up` has run, and
`get degraded` reads it until the reap. A `shipped` scope's `**Degraded:**` line prints. The closed scope's `**Unresolved:**` line, its `**Deferred:**` line, its `**Related:**` line, its `**Minors:**` line, its
`**Docs owed:**` line, and its staged-page notes still print, because each is otherwise recorded nowhere else. Its `**Revision:**` note and
its `**Deploy:**` note print too. `deferred add`
carries no `clear` counterpart: a defect stops being true once a run re-verifies the scope green, while
unplanned work stays unplanned until somebody plans it (ADR 0035). `deferred resolve` removes one finding
the same run fixed after all (ADR 0121). It matches the bullet text as **Local paths** states, removes every matching bullet,
drops the line once none remain, and refuses text that matches no bullet, leaving the ledger unchanged.

`related add` and `related resolve` write the `**Related:**` line, one bullet per related defect awaiting the scope
review (ADR 0325, INV-0249). `resolve` matches as `deferred resolve` does. While a bullet stands, `stage set` refuses
`reviewed`, `documented-unreviewed`, `documented`, and `submitted`, naming `/superdev:review` and the standing bullets
(`ledger-lifecycle.js`'s `verbStage`). A same-stage write, every earlier stage, and `shipped` and `closed` pass.
`adopt` refuses a payload with more than one `**Related:**` line.

`minors add <slice-id>` and `minors clear` write the Minor queue (ADR 0174, INV-0171). They write the `**Minors:**`
line, which holds one bullet per full-tier slice that merged with open Minor findings. Each bullet names the slice by
id alone. `add` refuses an
id the slice table lacks and leaves one bullet for an id queued twice. `clear` removes the line and succeeds with no
change when it is absent. Either verb refuses an extra argument, and `adopt` refuses a `**Minors:**` bullet that
the payload's slice table lacks. `get minors` prints the bullets. `references/review-scope-batch.md`
reads and clears the queue.

`findings` writes the run's review log, `<run-root>/findings.json` (ADR 0359, ADR 0361, INV-0201). `add blocking` on a finding
the log already holds raises its grade and opens it again, unless it reads `accepted`. `set <id> <state>` takes an optional
`--grade blocking|harmless`. `batch open --base <commit>` records the closing batch's base, and a second open keeps the first.
The header of `plugin/lib/review-log.js` states the log's form, and `--help` states every argument.

`root <slug>` is a verb that touches no ledger (ADR 0080). It resolves and prints a run root's
absolute path — `<main-worktree>/.superdev/scopes/<slug>`, where `<main-worktree>` is the parent of
`git rev-parse --git-common-dir`, or the checkout that directory's `core.worktree` names inside a submodule
(never the superproject's `.git/modules`) — so it takes no `--root` of its own. `mainWorkTree` in `plugin/lib/main-work-tree.js` is the one
resolver; `lib/kb-staging.js` and `lib/status.js` call it. The result is identical whichever
checkout it runs from: the invoking checkout, a scopetree, or a slicetree of the same repository, which is
what lets every prose caller resolve `<run-root>` the same way regardless of its own cwd. It refuses
outside a git repository, and refuses a slug carrying a path separator or a leading `.`, since either
would path a ledger read or write outside `.superdev/scopes/`.

`collisions --base <ref> --branch <ref> --range-base <ref> [--also <ref> …]` reads git and touches no
ledger and no run root (ADR 0126, INV-0134). It prints one line per numbering collision: an ADR number,
in one directory named `docs/adr`, or an invariant id in `docs/invariants.md`, that the branch added since
the range base and the base already holds under another path. A file renamed into a number counts as
added. A base ADR at the same number is no collision only when the range base held that path and the
branch no longer does, because the scope renamed or replaced it; a file the base renamed or added is a
different ADR, so one ADR renamed to two paths, one on each side, collides. An invariant entry whose text
is identical on both sides is no collision. Paths are read NUL-separated, so a non-ASCII slug survives.
Each line carries the next free number, above every number that home carries on the base, the branch,
and every `--also` ref, so two collisions never receive one number. Callers pass `--also` only for each
other live run whose scope branch resolves. The verb renames and rewrites nothing, because a citation of
the base's ADR and one of the scope's read the same. The verb exits 0 when nothing collides and 1 when something does.
It exits 2 when a ref resolves to no commit, a flag is missing, given twice, or lacks a value (or its value starts with `--`), or git fails.
A caller never reads a failed check as no collision. The base step and `/superdev:ship` §4 call it before they merge the base. `findCollisions` is
exported for `tests/scope-citations-collisions.test.js` alone.

`citations --range-base <ref> --branch <ref> <id>…` reads committed history and touches no ledger and no
run root (ADR 0156, INV-0134). Each `<id>` is an old number as `collisions` prints it: a bare four-digit ADR
number or `INV-NNNN`. It prints one `<path>:<line> <id>` line for every line the range `<range-base>..<branch>`
adds that cites an old id as `ADR NNNN`, `INV-NNNN`, or a link to `NNNN-<slug>.md`, matched on whole numbers, so
`INV-0013` never matches `INV-00134`. A bare number in plural prose is no citation. A line the range left
unchanged, a line only the base holds, and a deleted line are not reported, and a renamed file reports only the
lines the rename changed. The diff is requested with flags that override `diff.relative`, `diff.noprefix`,
`diff.mnemonicPrefix`, `diff.external`, `diff.interHunkContext`, `diff.submodule`, textconv, and `color.diff`, and
treat every file as text, so a `-diff` or `binary` attribute hides no citation and the output is the same from any
subdirectory, and a C-quoted path is decoded. A submodule is one pointer line, so a citation added inside a
submodule is no report. A citation inside a binary file is reported, since the verb reads every file as text. The verb exits 0 when nothing is cited and 1 when something is. It
exits 2 when a ref resolves to no commit, a flag or an id is missing or malformed, or git fails. It writes
nothing. The base step runs it after the renumber commit and before the merge.

`staging <scope> [--count|--line|--stamp <sha>]` is another verb that touches no ledger and needs no run root (ADR 0119). It
prints a scope's staging directory, `<main-worktree>/.superdev/kb-pending/<scope>`, resolved the same way
`root` resolves a run root, so a page staged from a scopetree or a slicetree lands in the main working
tree and survives that checkout's removal. It accepts `_adhoc`, and refuses what `root` refuses, outside a
git repository included. `--count` prints the number of Staged pages in that directory instead (a note, an unknown action, and a folder count none), `0` when it is missing. An unreadable `.md` entry refuses it, naming the entry. `--line` prints the close steps' staged-pages line: nothing for no page, a could-not-read line where the read fails. `--stamp <sha>` takes a full commit sha (40 or 64 hex characters) and no other flag. It writes the Merge stamp, `.merge-stamp` in that directory, atomically and lowercased, only where the directory holds a staged page, and prints whether it wrote. An absent directory or one with no page writes nothing and exits 0. A malformed sha, another flag beside it, an unreadable `.md` entry (named), and a failed read or write exit 1. The stamp is no page and no stray (INV-0211). The staged-page scan behind `status` resolves its staging root through the same main
working tree.

`test full|timing`, `test path <file>… -- <command>`, and
`test path --listed <ref> <file>… -- <command>` run a test command through `sh -c`, `sh` resolved from PATH (ADR 0150), and append one
`run` record carrying the command's own exit status, an **Observed run** (CONTEXT.md, ADR 0127, INV-0117). `lib/trace-log.js`'s
header comment states the record's fields: among them the run's duration in whole milliseconds (ADR 0182), the raw command as
typed, and the **directory field**: the directory the command ran in, relative to the run tree's root, `/`-separated, `.` at the root, and `..` or an absolute path outside the tree (ADR 0232). `scope.js` records the command verbatim in the run trace. Pass a secret through the environment, never through an argument. The verb
streams the command's output and exits with its status. `full` runs the command
`docs/agents/verification.md` configures, as written. `focused` and `whole` are refused with a message naming `test path` and `test full`, run nothing, and write no line (ADR 0313). `timing` runs the **Timing command** (CONTEXT.md) from the tree root. The command is the first backtick span under `## Timing command` outside every fence. The kind takes no further argument, `--since` included. It refuses, naming `## Timing command`, where `verification.md`, the section, or the span is missing. It records the kind `timing`, which no gate reader's kind list holds (INV-0017). The run configuration leaves the span out (ADR 0230). Once its command ends, it prints `test: timing ran <ms> ms` on stderr. The slot wait is in neither the printed value nor the run record. Where a run record is written, its duration equals the printed `<ms>`. A timing run outside a run tree prints the line and records none. A signal-ended run and a command that could not start print none. `/superdev:review-tests` runs its timing run through this kind (ADR 0291). `test files --since <ref>` lists the changed test files
(ADR 0259, ADR 0335). It takes the set from git at the tree root: `git diff --name-only --no-renames -z <ref>` against the
working tree under `diff.relative=false` and `core.quotePath=false`, plus `git ls-files --others --exclude-standard -z`, each
path relative to the tree root. It keeps the paths the test-path rule matches that exist, and prints each on its own stdout
line, spelled as the current directory reaches it, `/`-separated. An empty set prints nothing and exits 0. It branches before
any run-tree read, so it takes no test slot, reads no ledger, and writes no record. It refuses a missing `--since`, a missing,
empty, or dash-led ref, a ref that resolves to no commit, any other argument, a git failure, and a listed path whose name holds a newline, with empty stdout.
`path --listed <ref> <file>… -- <command>` runs the command as given and adds no file argument to it. Its record names the files as given
and carries `since: <ref>`, so the carry reads it as naming no file. `--listed` stands first. It refuses a ref as `test files`
does, a second `--listed`, one after a file, a `--since` beside it, and every refusal of the plain form, before any run or
record. `--listed` is a value flag of `scope.js`, so `--listed -h` reaches the dash-led-ref refusal. A `--since` among
`test path`'s file arguments, at any position, is refused with a message naming `test files --since` and
`test path --listed`, before any slot, run, or record. `path <file>… -- <command>` runs the
command as given, from the current directory, against the test files its caller names, and classifies nothing (ADR 0334). It
records the kind `path`, the files, and the command as typed. A command whose shape hides a test's status, such as a pipe without
`pipefail`, is recorded by its own exit status. `test --` without files, a missing file, a missing command, and a kind with no configured command
are refused and nothing runs. The verb reads the run root,
slice, commit, and tree state when the command starts, and appends the record when it finishes. A run during which
HEAD moved, or the tree was dirty at either end, records `dirty`, so it never backs `suite reusable`. A change made and
undone between the two ends shows in neither. A command ended by a
signal, or a verb killed first, writes no record, and the command's run ends with the verb: a Node watcher process supervises it and ends it
through `endRun` (a process-group kill, `taskkill /pid <pid> /t /f` on Windows), which covers `SIGKILL`. `test` ends the group with `SIGTERM`. The watcher pipes the command's stdout and stderr, so the command sees no terminal on them. A failed trace write prints a note on stderr and leaves the exit status unchanged.
Every run record holds the tree hash of the working tree (`lib/tree-hash.js`'s `treeHash`, through a temporary index that is a copy of the real index, its `assume-unchanged` and `skip-worktree` bits cleared before `add -A` so an edit to such a file still changes the hash, which leaves the real index untouched; `-` where the tree changed or HEAD moved during the run, `unknown` where git could not compute it). Where the latest run of the same kind, files, command, and directory at the current hash passed, and no later failing run of those files or failing `full` run at that hash follows it, the verb runs nothing, prints `test: passed at <hash> by <timestamp>`, writes a `pass` record of its own id with `ms` `0`, and exits 0. A `timing` run is never reused, and a record without the field, or with `-` or `unknown`, matches nothing (ADR 0315, INV-0235). On an adopted run, only a pass from after the adopt counts (**An adopted run**, above).
The verb holds a **Test slot** (CONTEXT.md, ADR 0291, INV-0212) while its command runs: it takes the slot after every refusal and
before `checkRun`, `treeState`, and the `start` record, so the wait reaches no field of the run record.

`lib/test-slots.js`'s `acquireSlot(cwd, { kind, tree })` resolves once the caller holds a slot, to `{ release, setGroup }`. The pool
is `superdev-test-slots/<n>/` in the repository's git common dir, so every checkout and worktree shares it, `<n>` from 1 to the count. `test-slots.js` also exports `bootStamp`, `alive`, `procStart`, `sameProcess`, and `BOOT_MARGIN_MS`. `lib/run-starts.js`'s `runStarts(records)` takes `readTrace`'s records and returns one `{ id, kind, pid, at, slice, state }` per `start` record, oldest first. `state` is `ended` where a `run` record carries the same `id`, `running` where the verb's pid is alive and its boot stamp is this boot's, and `ended unrecorded` otherwise. A `start` record's optional `procStart`, the verb's process start in epoch milliseconds, is compared with `sameProcess` within `BOOT_MARGIN_MS`. A record without it is judged by its pid and boot stamp alone.
A claim is an atomic `mkdir`. The slot then holds `record.json`. It names the verb's pid, its command's process group
(`setGroup`, called through `superviseRuns`'s `onStart` as the watcher starts each command), the boot stamp, the verb's process
start, the verb, and the tree. The record's `start` is the verb's `procStart` reading, and is `null` where `ps` cannot read it.
`procStart` runs `ps` with `TZ=UTC` and parses its text as UTC, so every reader reads one start whatever its own time zone (ADR 0317).
A slot is free when its record names another boot (a stamp more than 10 minutes off). It is also free when its holder is gone and,
on POSIX, its group has no member. The holder is gone when its pid is dead or runs a process whose start differs from `start` by
more than `BOOT_MARGIN_MS`. On Windows the pid alone decides. A record with no `start` is judged by its pid and group alone. A slot with no record, or with a
record that does not parse, is free once 10 s old. A waiter takes a stale record by renaming it to a name of its own.
It polls every 200 ms and reads the pid's liveness on every poll. It keeps each start comparison per pid beside the `start` it
judged, so it reads a live holder's start once. A poll that finds the pid dead drops the kept comparison, and a start `ps` cannot
read is never kept. It prints one stderr line naming the holder and the record path. It ends at once on SIGINT, SIGTERM, or
SIGHUP, holding nothing. Outside a repository, or where the pool cannot be written, the caller runs with no slot and one stderr
line says so. A verb removes its record when its run ends with an exit status. A verb interrupted or killed while its command
runs leaves the record, so on POSIX the slot frees once the command's group is empty.
Outside every run tree the command runs and nothing is written. The verb takes no option that sets an outcome,
kind, slice, or tree state. `lib/test-verb.js` requires `lib/run-tree.js` (`locateStrict`, `treeState`, `isTestPath`, and `relDir`, which writes the run record's directory field) at call time, and `lib/run-check.js`, whose
digest check runs before the run record is written. `lib/run-tree.js` also holds the path helpers
`rootRelative` and `lazyToplevel`, which reduce a recorded path to the tree root: `lib/suite-base-get.js` takes them for the rerun
and the carry. A test run enters the trace through `scope.js test` alone.

`prepare <tree>` runs the **Prepare command** (CONTEXT.md, ADR 0218) at the root of `<tree>`, which must be the root of a
working tree that `listWorktrees` of `lib/git-spawn.js` lists for the invoking repository. A path holding a newline counts on a git of 2.36 or later. Any
other path is refused with exit 1. So is every path where git cannot list the working trees. It reads
`docs/agents/verification.md` from `<tree>` itself, through `prepareCommandOf` of `lib/verification.js`. With no
`## Prepare command` section it prints one note on stderr naming the section and `/superdev:setup`, runs nothing, and exits 0.
With `none` it exits 0 silently. A command runs through `runPrepare` of `lib/prepare.js` in a process group of its own, its
output on stderr and nothing on stdout. A command that exits nonzero, is ended by a signal, or cannot start exits 3, naming the
command and its exit, signal, or start error. A command that succeeds but changes a tracked file exits 3 too, naming the
command and each changed path. The verb compares each tracked path's difference from `HEAD`, staged and unstaged, before and
after the command, read with `--no-ext-diff --no-textconv` so no diff program of the user's runs, and a tracked edit the
tree already held is no such change. An untracked file it writes is no such change either. An interrupt ends the command's group with `SIGKILL` and exits 128 plus the signal
number. A `scope.js prepare` call is no test run: it writes no run record. A call about to run its command, past the stamp check,
first takes a **Test slot** (ADR 0291, INV-0212). A stamp that holds, a missing section, and `none` take none. Once it holds
the slot it reads the stamp again: a stamp that an earlier preparation of the same tree left and that now holds frees the slot
without running the command. A call that runs its command holds the slot until its post-run checks and its stamp write are done.
A command that succeeds on a tree with no tracked change from `HEAD` leaves a stamp, `superdev-prepare.json` in the tree's own
git directory (`git rev-parse --absolute-git-dir`), recording the command, `HEAD`, and the tree's untracked paths
(`git ls-files --others --directory`). A later call skips the command, prints one `prepare: skipped` note on stderr, and exits
0 while the stamp holds: the command is the same, every recorded untracked path is still there, and every path
`git diff --name-only <stamped HEAD>` names, committed or not, is a `.md` file, and so is every untracked file
`git ls-files --others --exclude-standard` lists that the stamp does not record. The stamp records that list too, file by
file, so a new file inside an untracked directory it recorded as one entry counts as new. Any other change runs the command again, because the verb cannot know which files the command reads: a lockfile for an
install, every source file for a build (ADR 0238). A call that runs the command removes the stamp first, so a failed run
leaves none.

`scope.js` has one suite per topic, named `tests/scope-<topic>.test.js`, so a test-first step on one verb runs only that
verb's cases (ADR 0139, ADR 0151). `tests/scope-setup.js` holds the setup they share and is no suite. Each suite's header
comment states what it covers. A `--related` run for `scope.js`, or for a module it requires, selects every suite that
reaches it (`run-tests.js`, below).

`source-set [<path>]` prints the gap audit's source set and touches no ledger and no run root (ADR 0162). It prints one
repository-relative path per line: every file `git ls-files` lists, under `<path>` when given, that is no test path, no
doc, configuration file (a dot-prefixed one included), or lockfile, no binary asset (image, font, archive, media, native binary,
bytecode), and under no `vendor/` or `node_modules/` directory at any depth, nor under `dist/` or `build/` at the repository
root. The test-path rule is `verification.js`'s `testPathPatterns`, the classifier the run trace shares, so the configured
`## Test paths` of `docs/agents/verification.md` decide, or their defaults where it has none. An untracked file is outside the
set, and so is an index entry that is no regular file on disk (a submodule gitlink, a file deleted from the working tree). An extensionless name counts as a doc in any case when it is `readme`, `history`, `changes`, `notice`, `changelog`, `authors`, `codeowners`, `contributors`, `license`, `licence`, or `copying` (`DOC_NAME_RE`). A `LICENSE` or `COPYING` stem also counts with a `-` suffix and no extension in any case, or with any `-` or `.` suffix in uppercase (`LICENSE-MIT`, `license-apache`, `COPYING.LESSER`). A lowercase or mixed-case stem with an extension is code (`license.js`, `license-check.js`). A `<path>` that does not exist refuses, naming it. A directory that is no git repository refuses too, and a set with no file prints nothing and exits 0.
`source-set --tests` prints the gap audit's test-file list instead: every file `git ls-files` lists that the same test-path rule
classes as a test, with no doc, configuration, dot-file, or vendored filter, so fixtures, snapshots, and dot-files under a test path
stay listed and no path appears in both listings. An index entry that is no regular file on disk is left out. A path beside `--tests`
refuses, because the list is never narrowed (triage #47), and a repeated `--tests` is refused as given twice.
`/superdev:review-tests` §1 calls both. The classification lives in `plugin/lib/source-set.js`.

`push --root <run-root> --remote <remote> --base <base-ref>` puts the scope branch on the remote and writes nothing to the
ledger (ADR 0167, INV-0169). `/superdev:plan` §6 calls it, and `plugin/references/scope-branch.md`'s
`## Pushing the scope branch` states the rule plan follows. The verb reads the branch from the ledger's `**Branch:**` line,
reads the remote branch live through `remote-ref.js`'s `readRemoteTip`, and decides the push mode from that tip's full commit id. It takes the first case that fits:

- **The remote held the branch and holds it no more**, and this machine did not delete it: no push. It prints `remote-gone`.
- **The remote holds no such branch, or its tip is an ancestor of the local tip**: a plain push with `-u`. It prints `pushed`.
- **`judgeReplace` lets the push replace the tip**: a push with `--force-with-lease=<ref>:<tip>`. It prints `overwritten`.
- **Any other tip**: no push. It prints `refused`, the reason, the tip's commits that the remote's base does not have, and how a
  person resolves the branch (`refusalLines`, `RESOLVE`).

`judgeReplace` permits an overwrite in two cases (ADR 0354, INV-0169). The run's record of pushed tips names the tip, and
`judgeContainment` proves that base holds its content. Or the remote's own base has the tip in its history. Content alone permits
none, because a tip that takes the branch's work back equals an earlier state of it. `handover.js` judges the scope and integration
branch with the same function.

`pushed` and `overwritten` exit 0. Every other outcome exits 3 and names the `git push -u <remote> <branch>` line to run by hand:

- A failed read of the branch or of the remote's base prints `unreachable` or `credential-rejected`.
- A git call its own bound ended prints `timed-out` (INV-0009), with the bound and its key, `code-host.pushTimeoutMs`.
- A push the remote rejected, a remote branch that moved while it was read, and a remote with no branch `<base-ref>` print `push-failed`.
  A base with another configured remote's prefix is never a branch of `<remote>`.
- A local read a signal ended prints `refused` with `local <verb> no verdict`.

A usage refusal, a missing ledger, a ledger with no `**Branch:**` line, or a `**Branch:**` line that names `<base-ref>`
in any spelling exits 1. A push that landed is noted in `<run-root>/pushed-tips.json` (**The record of pushed tips**,
below). Every git call runs with `GIT_TERMINAL_PROMPT=0` and `--end-of-options` ahead of a remote or revision argument,
and every network call carries a time bound of 60000 ms, or whatever `code-host.pushTimeoutMs` of the operator
configuration (`### The operator configuration`) names, and a kill signal, the read of the remote's base included. The
code lives in `plugin/lib/push.js`, and `tests/scope-push.test.js` holds its cases. A module that calls `shownRemote` of
`remote.js` names a remote in that function's form. The form is the remote's name, or `<remote>` where the name holds
`://` or `@`. `config remote` prints the configured value as it is stored. `lastLine` and `remoteRejection` quote git's
stderr as lines cut at `\r` and `\n`. Each line passes through `printable` and is trimmed, and the lines left empty are
dropped (**Outside text**, above). The filter runs before any URL is replaced, so a control character spliced into a
credential URL cannot hide the URL. `lastLine` replaces every URL in the last such line with the remote as `shownRemote`
prints it, and reads `git exited <status>` where no line is left.

`statusLine` is git's own status line for a one-ref push: the first stderr line, cut at `\r` and `\n`, whose first
non-blank character is `!`. Git prints it before any line a remote's reason adds. `remoteRejection` returns that line
where it opens with `! [remote rejected]`, filtered and with its URLs replaced the same way, or null. A failure line
quotes that line where git printed one, else git's last line. These failure lines are the `push-failed` line, the
`prototype push` failure line, and the remote delete's `failed` line.
`branch-delete.js`, `prototype-branch.js`, `abandon.js`, and `abandon-apply.js` quote git's stderr
only through `lastLine` and `remoteRejection`. `handover.js` quotes the line of `remoteRejection` alone.

Every outcome word, exit status, and verdict reads git's raw stderr, never the filtered lines. A push verdict reads only
`statusLine`. `leaseRejected` is true only where `statusLine` opens with `! [rejected]` and names `stale info` or
`fetch first`. A remote delete reads `kept-moved` only when `leaseRejected` holds.
`prototype push` reads `refused` only where `statusLine` opens with `! [rejected]`. `remoteDeclined` is true where
`statusLine` opens with `! [remote rejected]`. It settles the outcome as declined before any pattern over the rest of
stderr names a rejected credential or an unreachable remote. `gitOwnText` is that rest: stderr cut at
`\r` and `\n`, without each line that opens with `remote:`, and each such pattern reads only it. So no text a remote
writes reads as a moved or refused ref, a credential failure, or an unreachable remote in a push, a
branch delete, or a prototype push. The remote reads of `push` take raw stderr (Bomret/superdev#715). Those of `handover`, `fetch-run`, `follow`, and
`slice-branches` read `gitOwnText`.
No line `push`, `handover`, `branch delete`, or `prototype push` prints shows a remote URL or a credential.

**The record of pushed tips.** `<run-root>/pushed-tips.json` names the remote tips this machine knows of the run's branches
(ADR 0354, INV-0169). It is no git ref, so a fetch the operator or a tool runs changes nothing in it. `lib/push-record.js`'s header states
its keys, and only that module writes it: `recordTips`, `recordConfirmed`, `recordScopePush`, `recordDeleted`, and `carryOver`. `knownTips`,
`confirmedTips`, and `expectedTip` read it. `init` over a `closed` ledger calls `carryOver`. That call drops the slice tips and keeps the scope and
integration tips as tips a push of the new run may replace. `init` then deletes `fetch-pending` itself. A record that cannot be cleared stops `init`.

**A remote branch and a base spelling.** `lib/remote-ref.js` holds the reader `push`, `handover`, the containment test, and the posture read share for a
remote branch by its own full ref. It also holds the one judge of how a base is spelled (ADR 0354). `readRemoteTip` takes the tip from `ls-remote`'s own output, fetches its commits where this
machine lacks them, and moves no remote-tracking ref. `boundedNetwork` is the one time bound its calls share. `sameBranch` is the one comparison of a branch
with base: it drops `refs/heads/`, `heads/`, and a remote's prefix, and ignores letter case. `baseRef` gives the full ref a base spelling
names. `typedBase` does the same for a verb whose base may also be a commit: a base names the branch, never a tag of its name.
`open`, `contained`, `covered`, `collisions`, `reviewed check`, and `base resolve` read their base through it.

A base can carry a configured remote's prefix, such as `upstream/main`. It then names that remote's tracking ref, never a local
branch of that spelling. `remotesFor` reads the configured remotes for `typedBase`, and only where the spelling could carry such
a prefix. `refetchRemote` names the remote `open`, `contained`, and `branch delete` refetch base from. It names none for a base that is a commit,
or for one with the prefix of a remote other than theirs. `baseHome` says which remote holds base, and under which name. Where
that is not the remote a verb works on, `push`, `handover`, `follow`, and `slice-branches` read base as missing on their remote.
`merge` and the knowledge-base staleness check read the tracking ref of the remote that holds it.

`config base` prints the branch name without `refs/heads/`, `heads/`, or the prefix of the remote the document names. Where the name
left would open with a configured remote's prefix, it keeps the document's remote in front, so `origin/upstream/main` prints as spelled. `follow`,
`slice-branches`, and `merge` read the `Base branch:` value as spelled instead, through `remote.js`'s `spelledBase`.

`config posture --at` and `route --merge` share `deployment-doc.js`'s `readPosture`. At a commit the repository does not hold, it reads the
configured base through `baseHome` and `readRemoteTip` once, then reads the commit again (INV-0213). A commit still missing is refused with one
reason, which quotes neither the remote nor its text. No other `config` key reaches a remote. `tests/scope-posture-fetch.test.js` holds its cases.

`handover --root <run-root> [--remote <remote>] --base <base-ref> [--final]` pushes the run's scope branch, its local
`integration/<scope>`, and each open slice branch that holds a commit of its own, in one call (ADR 0354, INV-0087). `references/scope-branch.md`'s
`## The handover` states when the main session calls it. The scope and integration branch take the push mode of `push`. A slice branch takes a
fast-forward, or a lease on a tip the record of pushed tips knows. One branch's failure keeps no other from its push. After the
pushes, the verb deletes the remote branch of each landed slice whose merge a scope or integration tip it pushed holds.
`lib/slice-merge.js`'s `sliceMerged` judges that (INV-0204). A slice branch whose tip holds commits on top of the row's recorded
range is kept. All network calls share one bound, `code-host.pushTimeoutMs`. After a `timed-out` or `unreachable`
outcome, `<run-root>/handover-skipped` makes the later calls print `skipped` and start no network call. The `--final` call
and `step set` clear that file. A `shipped` or `closed` run and a repository with no remote print `nothing <reason>`. The verb
never pushes base and passes no hook bypass. The header of `plugin/lib/handover.js` lists the outcome words, `remote-gone` among them. It exits 0 when every
branch was pushed or none had to be, 5 when some were, and 3 when none was. `tests/scope-handover.test.js` holds the cases.

`fetch-run --root <run-root> --remote <remote>` brings an adopted run's scope, integration, and slice branches to this machine
(ADR 0354). It judges every branch before it writes the first, so a failed listing or fetch and a diverged branch change nothing. It creates a missing branch, and fast-forwards an older one together
with its worktree. It changes no ledger row. `adopt` and `follow --apply` write the empty file `<run-root>/fetch-pending`. A
`fetch-run` that exits 0 removes it, so a later start knows of a fetch that did not finish. `fetch-run --first-start` needs no ledger and writes
nothing. It names each slice and integration branch the remote already holds under the scope's name. The outcome words are in the header of
`plugin/lib/fetch-run.js`, and `tests/scope-fetch-run.test.js` holds the cases.

`follow --root <run-root> --remote <remote> --anchor <reference> [--component <name>] [--apply] [--session <id>] [--takeover]` takes the anchor body on stdin and says whether another
machine moved the run on (ADR 0354, INV-0058). `<reference>` is the record the body was read from. The verdict `moved <reference>` names the
epic of a former lone slice, so the caller reads that record instead. `references/run-state.md`'s `## Following a run another machine moved on` states
what a step does with each verdict. `--apply` switches only a machine with no work of its own: it keeps the old ledger as `ledger-<stage>-<time>.md`,
withdraws every merge consent, and writes the published ledger without its covered tip and waiver. It then brings the branches to the remote's tips.
A switch that was cut off leaves the old run, or one the next call finishes. A live session other than `--session` that holds the run lock
stops it, and `--takeover` passes that lock.
The header of `plugin/lib/follow.js` states the verdicts, how the history of plan revisions decides before the stage (ADR 0356),
when a published tier is news (ADR 0375), and what the switch takes from the anchor. The switch keeps the local slices built at `lite`
that the published table holds. It also keeps a local `full` tier, unless the published history holds a finished revision that changed
slices and that this machine lacks (`tier.js`'s `carryTier`). `tests/scope-follow.test.js` holds the cases. With `--component`, `--apply`
takes the verdicts of this repository's own criteria alone.

`wip --root <run-root>` lists the uncommitted paths of each worktree of the run and writes nothing. `wip commit --root <run-root> --tree <tree> --message-file <path>`
commits exactly the paths named on stdin as work in progress (ADR 0354). It refuses a detached worktree, one on another branch,
one in an unfinished operation, and a new path whose name marks a credential. The message needs the line
`Work in progress: this commit finishes no slice.`, which `interfaces` reads as no landed slice. Every hook runs. A commit a hook refuses leaves HEAD, the
index, and the files as they were. `references/scope-branch.md`'s `## Unfinished work at a stop` states the calls and the credential names. The
code lives in `plugin/lib/wip.js`, and `tests/scope-wip.test.js` holds the cases.

`slice-branches --root <run-root> [--remote <remote>] [--delete-merged]` lists the run's own local and remote slice branches as `merged` or
`unmerged`, and deletes the merged ones with the flag (ADR 0354, INV-0204). `/superdev:wrap-up` calls it. A branch counts as merged only where its ledger row
reads `merged` and records a range that the scope branch the verb judges against holds. A branch with no commit of its own is `unmerged`,
and so is one whose tip holds commits on top of that range.
A remote that cannot be read deletes nothing. The code lives in `plugin/lib/slice-branches.js`, and `tests/scope-slice-branches.test.js` holds the cases.

`branch delete --root <run-root> --base <base-ref> [--remote <remote>]` deletes the scope branch base contains, then the run's `integration/<scope>` under
the same rule (ADR 0274, ADR 0354, INV-0204). A branch with no local branch here, at a tip this machine neither pushed nor fetched, takes a second proof:
base must hold every change its commits made past the fork point (`containment.js`'s `holdsEveryChange`). `tests/scope-branch-delete.test.js` holds the cases.

`prototype push --root <run-root> --remote <remote> <branch>…` pushes a run's prototype branches (ADR 0287, INV-0210).
Each `<branch>` is a local `prototype/<slug>` or its pushed spelling `prototype/<scope>/<slug>`.
`<scope>` is the slug of the ledger's `**Branch:**` label. A branch named twice is pushed once. A name whose slug fails the scope-slug
charset is refused with exit 1 before any git process starts. Each branch is resolved to its commit, then pushed as
`refs/heads/prototype/<slug>:refs/heads/prototype/<scope>/<slug>` with no force and no lease. It prints one line per
branch: `pushed`, `missing`, `refused` (a remote branch of that name at another commit), `credential-rejected`,
`unreachable`, `timed-out`, or `push-failed`. Every line that pushed nothing names the command to run by hand. A push
its bound ended is followed by one `ls-remote` of the target ref under the same bound. Where that reads the remote
branch at the pushed commit, the line reads `pushed`, names the bound and the confirmation, and the branch is recorded.
Otherwise it reads `timed-out`, records nothing, and says its outcome is unknown. A branch read with no verdict (ADR 0290) stops the
push at that branch: the lines and records of every branch pushed before it are written, no further branch is tried, and the
refusal is the verb's one stderr line. Each pushed branch gets one bullet under
`**Prototypes:**`, `- prototype/<scope>/<slug> <commit>`. A re-push replaces its own bullet. The write runs under the
run's lock and appends no trace record. It exits 0 when every branch pushed, 5 when some did, and 3 when
none did.

`prototype push --delete --root <run-root> [--remote <remote>]` deletes every recorded branch for
`/superdev:wrap-up`. A record that fails `adopt`'s check of it (a branch outside `prototype/<scope>/`, a commit that is
no full id, a branch named twice, a second header line) is refused with exit 1 before any git process starts. The
remote resolves as `contained` resolves it. Each recorded branch is deleted in three places:

- The remote branch goes through `branch delete`'s own leased remote delete on its recorded commit.
- Its remote-tracking ref goes only once the remote branch reads deleted or gone.
- The local `prototype/<slug>` goes only where it points at the recorded commit and no worktree holds it.

With no
remote, each branch prints `remote not-reached` and its command to run by hand. A branch whose read has no verdict (ADR 0290)
prints `unknown <branch> <reason>`, after the local line where its local branch was already deleted, and every other branch is
still tried. It writes nothing to the ledger,
exits 0 when every line reads deleted or gone or nothing is recorded, and exits 4 when any is kept.
`tests/scope-prototype-push.test.js` holds the cases.

`open <type>/<slug> --base <base-ref> [--remote <remote>] [--lock <nonce>] [--session <id>]` sets up or rejoins a `/superdev:plan` run
(ADR 0185). `/superdev:plan` §2 calls it at the first capture that crystallises, and §6 calls it again. The setup of an
inline run calls it for its own cut (`plugin/references/inline-run.md`). With no ledger, or
a `closed` one, it cuts the branch from `<base-ref>` into `<run-root>/scopetree` by `plugin/references/scope-branch.md`'s
`## Cutting the scope branch` and prints `cut`. Where the name exists, `judgeContainment` decides: a contained branch is
attached to the scopetree, checked clean, reset to the base it was judged against, and prints `reused`. A `planned`
ledger naming the same branch prints `existing` and cuts nothing, attaching the branch where the scopetree is absent. On
success it writes `run.lock` as `plan <nonce>`, writes an empty `planned` ledger with the anchor `pending` through
`init` where no live ledger stood, records `step set plan` unless the same nonce's call already did, appends that step's record and none for the `init`, prints `root <run-root>` and `lock <nonce>`, and exits 0. It writes nothing and
exits 3 on `locked` (a lock `lockJudge` reads as live that names another nonce and is not held by the caller's `--session`, on
a `planned` ledger only while its step stands), `not-contained`, `dirty` (the scopetree's `status --porcelain`), and `held` (another worktree holds the branch).
A `not-contained` refusal prints the commits base lacks and a `git branch -m` remedy. Where the refetch of the base ended
without one, it prints a line `refetch timed-out` or `refetch failed`, and where a local read of the containment test was ended by a
signal, a last line `local <verb> no verdict`. The refetch names `--remote` where given, else
the `Remote:` value of `docs/agents/code-management.md` at the repository top level, through `remote.js`'s
`resolveRemote`, the resolution `contained` shares; with neither it refetches nothing and judges against the local base
(INV-0203). A base with another configured remote's prefix is never refetched. Where its tracking ref does not resolve, `open` exits 1. `code-host.pushTimeoutMs` bounds the refetch. A ledger at a later stage, a `planned` ledger
naming another branch, a missing `--base`, and a failed git call exit 1. A run lock that is no regular file (a
directory, a symlink, or another kind) or that cannot be read, and a ledger that cannot be read, exit 1 before the cut
and write nothing. A lock write that fails after the cut exits 1 and names the branch and scopetree already set up, and
a second `open` reuses them. Each refusal is one `open:` line on stderr. The code lives in `plugin/lib/plan-open.js`,
and `tests/scope-open.test.js` holds its cases.

`discard --root <run-root>` is the one sanctioned removal of a run's ledger and run trace (ADR 0208, INV-0181). It removes
`ledger.md`, `trace.jsonl`, the review log `findings.json`, `run.lock`, the digest sidecar and its lock, the records `pushed-tips.json`, `fetch-pending`, and `handover-skipped`.
It also removes a leftover `trace.log` or `tree-snapshots/` directory an older release wrote. It then removes the run root when that leaves it empty. It refuses, removing nothing, a
missing `--root`, a root that does not resolve (after `..`, symlinks, and a drive path) to `<main working tree>/.superdev/scopes/<scope>`,
and a run whose stage is later than `planned`. An absent file or an absent root exits 0. `/superdev:plan`'s label revision calls
it. The code lives in `plugin/lib/discard.js`, and `tests/scope-discard.test.js` holds its cases. `plugin/lib/drive-path.js`, the
MSYS drive-path translator, is the only path helper `discard.js` and `prepare.js` share (ADR 0150).

`abandon inventory` and `abandon apply` are the sanctioned removal of a run's branches, worktrees, and run root, from
`planned` through `submitted` (ADR 0288, INV-0211). `inventory` writes nothing: it prints one tab-separated item line per local item and per
remote slice, integration, and scope branch of the run. It marks what would lose work, and ends in a `token <hex>` line. That line hashes every item line. `apply --token <hex>` recomputes the inventory,
deletes nothing where the hash differs, and otherwise removes each item in the removal order `lib/abandon-apply.js`'s header states,
printing one outcome line per item. Where `git remote` gave no verdict, the inventory cannot tell whether a base with a slash carries a remote's prefix. Unless
base opens with `refs/`, `heads/`, `remotes/`, or the prefix of the remote in use, each branch tip is then marked `unknown`. A tip this machine
does not hold is marked `possible-loss` too. A run lock `lockJudge` reads as live refuses both, unless the caller's `--session` holds it. The target forms (`--root`, `--intent-file`,
`--prototype`), the marks, the outcome words, and the exits belong to the headers of `plugin/lib/abandon.js` and `abandon-apply.js`.
`/superdev:abandon` is the only caller. The `tests/scope-abandon-*.test.js` suites hold its cases.

### Run digest (ADR 0328)

`run-digest.js` keeps `<run-root>/digest.json`, the size and sha256 of `ledger.md`, `trace.jsonl`, `dod.md`, and the review log `findings.json` as
`scope.js` last wrote them, under `digest.lock`, a lock created exclusively whose holder removes it. A waiter breaks `digest.lock` when the process its
token names is dead. A waiter also breaks `digest.lock` when the lock is older than `LOCK_STALE_MS` (30 s), a live holder's lock included. A waiter sets no budget of its own for its wait. A process that
holds a root's lock and takes it again runs inside its own hold. Neither the sidecar nor its lock leaves the run root. `run-check.js`'s `checkRun(root)` compares each of these files with the digest before a verb writes to the
run. `scope.js` calls it once from `writtenRoot` for each verb that names `--root` and writes a file the digest seals. `writtenRoot`
holds the list of those verbs. `init`, `open`, `test`, `follow --apply`, `merge`, and `consent record` call it in their own verbs. A `ledger.md` or
`dod.md` that is present but cannot be read refuses the verb before any report or digest write. A file that
differs, or that was deleted while its digest was present, prints one stderr warning naming the file and writes no record. A `trace.jsonl` that differs also sets the sidecar's `traceEdited` flag, which `docs restart` reads as the claim spent.
The sidecar's `adopted` count is the number of trace records the run root held when `adopt` or `follow --apply` wrote the ledger (ADR 0353).
Every reseal keeps it, the check lowers it where the trace is gone or holds fewer records, and `docs restart` reads an
adopted run as the claim spent (INV-0229).
The digest then seals what is on disk and the verb goes on. A file with no digest is sealed and reported on no stream.
`dod-merge`, `dod-line --root`, `follow --apply`, and `revise apply` write `dod.md` and reseal it inside one hold of the lock. `writeSealed` does this, so
their own write is never reported. The review log is the exception to the reseal. One that differs from its seal, or stands with none, is
reported once and sets the sidecar's `findingsEdited` flag. No verb seals that log again, and `review-log.js`'s `readLog` reads it as
damaged until `findings reset` moves it aside. `init`'s rotation of a `closed` run moves the log, `follow-ups.md`, `sweep.md`, `doc-notes.md`, and the `reports/` directory
aside too. `adopt` and `follow --apply` move the log, `follow-ups.md`, and `sweep.md` aside. No hook refuses an edit of any of these files. The code lives in `plugin/lib/run-digest.js` and `plugin/lib/run-check.js`, and
`tests/scope-digest.test.js` holds its cases. `tests/scope-findings.test.js` holds those of the review log.

`trace` only reads, per ADR 0328 and ADR 0261. It writes no record, no ledger change, and no digest, and runs no test (INV-0196).
It prints every record that passes the filters given as one JSON line (`jsonLine`), in file order, and skips every line
`readTrace` skips. `--slice` and `--kind` (a comma list of `run`, `start`, `step`, `docs-restart`, `consent`, or `revision`) combine as AND, and
`--last <n>` keeps the last n they pass. An empty trace prints `no trace: this run has recorded no events`, and a filter that
matches nothing on a non-empty trace prints `no match: the filter matched no record of this run's trace`. Every flag needs a
value, and a value starting with `--` is refused. A flag given twice and an unrecognized argument are refused, naming the verb
and the flag. `tests/scope-trace.test.js` holds its cases.

`section`, `moved-rules`, `tier` without `set`, `dod-open`, `contained`, `red-evidence`, `review-files`, `branch`, `checkout`, `lock`, `route`, `denial`, `consent --root`, `consent terms`, `candidates`, `siblings`, and `config` are read-only decision verbs (ADR 0262, ADR 0263, INV-0195, INV-0196). A verb reads the ledger, `dod.md`, the run trace, git, and the files of the main working tree's `.superdev/`, and `config` one `docs/agents/` document. To get a commit the repository does not hold, `config posture` also reads `code-management.md`. A verb takes a slice-store or code-host result its caller fetched, handed over as a flag or on stdin. A verb makes no backend call itself (ADR 0263). Of these verbs, `contained` refetches the base it judges against. `config posture --at` and `route --merge` read the configured remote's base for a commit the repository does not hold. A
table or procedure whose every branch the ledger, `dod.md`, the run trace, a reference, or git decides lives in the verb, and a
reference names the verb and the judgment the agent keeps. Each prints a verdict or the lines or section its caller named. None
writes a ledger line, a trace line, or a digest, and none runs a test. A usage refusal exits 1 and prints nothing on stdout.

- **`section <file>`**, the heading line on stdin, prints that heading line through the line before the next heading of the same
  or a higher level outside fences, or through the end of the file, with trailing blank lines dropped. A heading matches by level
  and whole text through `md-sections.js`'s `headingKeyOf`, the key the `heading-citation` drift check uses. Only when no such
  heading stands, inside a fence or outside, a heading of the same level matches whose text is the wanted text, one space, and
  one parenthesised suffix holding no `)` that ends the text, such as `## Configuration (fill in at setup)`. The compare is
  a string compare, and the drift check keeps the exact match alone. `<file>` is a
  `${CLAUDE_PLUGIN_ROOT}` path or an absolute path as given, a bare `<name>.md` under the plugin's `references/` then `agents/`,
  or any other relative path under the plugin root then the current directory. A bare `AGENTS.md` names the repository's own
  hierarchy root and reads the current directory only. It refuses and prints nothing in these cases:
  - a missing `<file>`;
  - stdin with no markdown heading line;
  - a file that is not readable;
  - an unterminated fence in the file;
  - a heading that is absent;
  - a heading found only inside a fenced code block;
  - a heading found more than once outside fences;
  - a setext heading inside the span, because where the section ends is then unknown.

  The code lives in `plugin/lib/section.js`.
- **`moved-rules <seed> <document>`** lists each rule `<document>` carries in full under a **Moved rule name** that
  `<seed>` does not state (ADR 0339, ADR 0348, INV-0262). It reads the two files and the shipped references, and no stdin.
  A name is claimed by a `**Moved rule name:** <name>` line of a reference, read outside fences.
  - **A rule** is a bold name that opens its line after any indentation and list marker: `**Name:**`, `**Name.**`,
    `**Name**` with text after it, or the pair `**A** and **B:**`, keyed by the whole name `A and B`. Without a list
    marker, the bold name opens a rule only where it starts a paragraph or follows a line that ends a sentence, so a
    wrapped inline citation opens none. A bold name inside a fence opens none.
  - **Its extent** runs to a heading, a line shallower than its content, or the next rule at the same or a shallower
    indent. A rule without a list marker also ends at a blank line followed by a line no deeper than its own.
  - **The key** is `<document section> :: <name>`, the section the rule's `##` heading with any trailing parenthesised
    remark dropped.
  - **The output.** A document rule under a claimed name the seed states no rule of prints `moved <key>`.
    It prints `recorded <key>` instead when a `## Seed deviations` bullet names the rule (INV-0263).
    The bullet's name part runs up to its first ` — `. It names the rule when it equals the rule's name or holds the name as one item.
    The items come from splitting the part on commas, parentheses, and semicolons.
    Both sides are compared with backticks and `*`/`_` emphasis dropped and surrounding quotes trimmed, and inner apostrophes kept.
    A key two document rules of one section carry prints once per rule. No such rule prints `none`.
  - **`--apply <key>…`** prints the document without each keyed rule's extent, every other byte unchanged. It refuses some
    inputs and then prints nothing. A refused key is or holds a recorded rule, is carried by two rules, or is no moved
    rule. It also refuses an unreadable file or an unterminated fence.

  The code lives in `plugin/lib/moved-rules.js`.
- **`tier --root <run-root>`** prints the tier the ledger records, in three lines (ADR 0375, INV-0056): `tier: full|lite|unknown`,
  `simplicity: skip|dispatch`, and `reason:`. The reason is the recorded one or, for `unknown`, the cause. `simplicity` is `skip`
  only for a `full` run whose every row, whatever its status, is `behavior` and that names no slice built at `lite` (INV-0055).
  The verb derives no tier from the slice rows. These cases read `unknown`:
  - the ledger holds no tier record, a malformed one, or more than one
  - a plan revision marked the record `unjudged`
  - the ledger holds no slice row, a row without the 7 columns, or a type outside `behavior`, `mechanical`, and `docs`
    (matched case-sensitively).

  The verb refuses an argument other than `set`.
- **`tier set <lite|full> --reason <text> --root <run-root>`** is no read-only verb: it records the tier the controller judged on the
  ledger's `**Tier:**` line. `references/run-state.md`'s **The tier record** states its refusals, and what a plan
  revision and a switch do with the record. Its **The slices built at lite** states which slices it names on the
  `**Built at lite:**` line.

  The code of both verbs lives in `plugin/lib/tier.js`, and `tests/scope-tier.test.js` holds the cases.
- **`dod-open --root <run-root> [--tag docs]`** lists the criteria of `<run-root>/dod.md` by the note rule
  (`references/dod-ticks.md`'s `## The note rule`, INV-0190), read through `dod-line.js`'s line parser: one
  `<open|settled><TAB><label><TAB><tag|-><TAB><repair-citation|-><TAB><criterion>` line per criterion, then `stage-hold: yes|no`. The
  label is `met`, `not-met`, `ceiling`, `accepted`, or `none` (an empty note included); `met` and `accepted` are settled. `repair-citation` marks a `not-met`
  note that ends in verify-ship's `(observed)` citation. `stage-hold` is `yes` where an open line is neither `ceiling` nor tagged
  `docs`. A qualified `scope (<component>)` or `docs (<component>)` tag prints as its plain `scope` or `docs`, so `--tag docs`
  and the stage hold read it as one. `--tag docs` prints the open `docs` lines alone and no `stage-hold` line. It takes only the value `docs`. It refuses in
  these cases:
  - a missing `--root`;
  - an unrecognized argument;
  - a `dod.md` that cannot be read;
  - an unterminated fence;
  - a `dod.md` with no criterion line (`no criteria`).

  The code lives in `plugin/lib/dod-open.js`.
- **`contained <base> <branch> [--remote <remote>]`** prints the containment verdict of `<branch>` against `<base>` through
  `judgeContainment` (ADR 0053, ADR 0065): `contained`, `not-contained`, or `could-not-resolve`, then `base <full sha>` (the base
  judged against, the refetched one when the refetch ran, `unresolved` where none resolves), `remote <name>` as `shownRemote` prints it, and
  `judged local|refetched`. It adds `fallback ancestor` where the git lacks `merge-tree --write-tree`. It adds `refetch timed-out` or
  `refetch failed` (`refetchMark` of `containment.js`) where the refetch ended without a base, and `local <verb> no verdict`
  (`unreadMark`) where a local read was ended by a signal. A `not-contained` answer there is
  no verdict on the work (INV-0003, INV-0009). Only `--remote` is an option, so an option-shaped operand stays an operand. The remote
  defaults to the `Remote:` value of `docs/agents/code-management.md` read at the repository top level. With neither, it judges
  against the local base alone, runs no fetch, and prints `remote none` and `judged local`. The refetch is bounded by
  `code-host.pushTimeoutMs` of the operator configuration and writes no remote-tracking ref (`--refmap=`). A `<base>` that is a commit is never
  refetched, and neither is one with the prefix of another configured remote. Exit 0 is `contained`, 3
  `not-contained`, 4 `could-not-resolve`, and 1 a usage refusal. It writes tree objects.
  A refetch of a base commit this repository lacks also writes the fetched objects and `FETCH_HEAD`. It writes no ledger, trace, ref, index, or working tree. The code lives in
  `plugin/lib/contained.js`.
- **`red-evidence --root <run-root> --branch <branch> [--ci-head <sha> --ci-file <path>]`** reads what
  `references/review-scope-mode.md`'s `### 4.2 Red evidence` judges, from the ledger's suite record and the trace's run records, in
  the scope checkout (ADR 0255, INV-0191). A red record at the tip or an ancestor of it prints `red <sha> files=<failed files>`,
  the files coming from a `Failed` record that carries the record's own full SHA. Where the record names none, they come from the
  review log's finding of the check `local suite` at that SHA. It prints `covered <sha> by <commit>` instead
  where a later commit on the tip's ancestry holds passing runs that close it (ADR 0313). No run there failed. Each failed file passed
  in a `path` run from the tree root on a clean tree, and a record with no failed file is covered by a passing full run on a clean
  tree. A pass the `test` verb reported by reuse is such a line. No run whose commit reads `unknown` failed after the pass. A red record
  no run covers prints `waived <sha>` where the ledger's review waiver names its commit (INV-0274). The CI pair adds `ci: <red|unknown|green> <sha>`
  from the reports `ciJudgment` of `ci.js` returns per named check. The states `failure`, `error`, `timed_out`, and `startup_failure`
  are red, and every other state but `success` is unknown. The verdicts of `ci.js` stay the merge step's own. For a head at or
  behind the tip, it adds `ci-failed <check> <link> <sha>` per red check and `ci-unknown <check> <state> <sha>` per unknown one. It
  adds `ci-covered <check> by <finding> <sha>` instead of `ci-failed` where the review log holds that finding as `fixed` or
  `accepted`. A damaged log covers nothing. A head that is no ancestor of the tip says so on its `ci:` line and
  raises nothing. A malformed `## CI` section prints `ci-malformed`. `none` prints where the verb read and found no finding. It
  never prints beside `red`, `ci-failed`, or `ci-malformed`. `nothing-to-read` prints alone where the ledger
  holds no suite record and no CI input is given. A run whose result or commit reads `unknown` covers nothing (INV-0009). It
  refuses in these cases, naming the failed git read where one fails:
  - a missing `--root` or `--branch`;
  - one of `--ci-head` and `--ci-file` without the other;
  - a branch that resolves to no commit;
  - an unreadable suite record or `--ci-file`;
  - any git read that fails, an existence check git cannot answer naming the path and the commit.

  The code lives in `plugin/lib/red-evidence.js`. It uses the readers that `suite-base-get.js` and `review-log.js` export.
- **`review-files --base <range base> --branch <branch> --root <run-root>`** splits the range's changed files between a scope's
  two reviewers (ADR 0359, INV-0143): one `code<TAB><path>` or `test<TAB><path>` line per path, or `none`. The test paths the
  branch tip configures decide the kind. Rename detection is off, so a renamed file has a line for each path. It refuses a base or
  branch that resolves to no commit, a failed git read, and a path holding a line break or a tab, and it never prints part of the
  list. It writes nothing. The code lives in `plugin/lib/review-files.js`.

- **`branch --root <run-root>`** prints one scope-branch verdict: `ledger <b>` (the ledger's `**Branch:**` line names a local
  branch), else a shape scan over local and remote-tracking names (leading segment a change type, last segment the run root's
  slug): `guess <b>`, `guess-remote <b>` (a remote-tracking ref only), `ambiguous <b> <b>…`, `none`, or `git-failed <reason>`.
  Every verdict exits 0. The code lives in `plugin/lib/scope-branch.js`.
- **`checkout --root <run-root>`** prints one scope-checkout verdict for the branch `branch` resolves: `present <path>` (git
  registers `<run-root>/scopetree` on it), `absent` (no scopetree before `shipped`), `absent-terminal <stage>` (`shipped` or
  `closed`), `held-elsewhere <path>`, `unregistered <reason>`, or a branch verdict (`none`, `ambiguous`, `git-failed`). A path
  holding a line break is never printed. Exit 0. The code lives in `plugin/lib/scope-checkout.js`, over `listWorktrees` of
  `git-spawn.js`.
- **`lock --root <run-root>`** prints implement's entry liveness verdict: `proceed planned`, `proceed absent`,
  `proceed stale <age>` (a lock `lib/run-lock.js`'s judge reads as dead), or `live <age> <stage> <lock content>`. It refuses a lock that is no regular
  file, and writes no trace line, so it never refreshes the lock it measures (INV-0186). The code lives in `plugin/lib/run-lock.js`.
  A lock with a `session=` holder line is judged by `lib/agent-sessions.js`'s bounded `claude agents --json` read, once per verb
  call, and by its mtime where that read fails or names no session (INV-0244). Suites put a fake `claude` first on `PATH`.
- **`denial <pass> [--unattended | --conducted] --root <run-root>`** prints one verdict for a denied dispatch the caller already recorded:
  `inline`, `dispatch-again`, or `block implementer | unknown-tier | authored | second-denial`. `<pass>` is `implementer`, `fix`,
  `final-reviewer`, `test-reviewer`, `slice-reviewer`, or `doc-reader`. `final-reviewer` and `test-reviewer` each count only the
  denials whose text opens with their name, and print `dispatch-again` on the first (ADR 0359). `--conducted` applies the unattended rules and prints
  `relay` in place of each `block` verdict. It refuses an unknown pass and a verification pass with no denial recorded since the last
  reset. The verdict `authored` stands for work the controller wrote: a `lite` run, and a `full` run that holds a `docs` or
  `mechanical` row or a slice built at `lite`. For `slice-reviewer` it stands only while a slice built at `lite` is not merged
  (ADR 0375). The code lives in `plugin/lib/denial.js`, over `tierOf` and `denialCount`.
- **`consent --conducted --root <run-root>`** prints `yes` where the last `consent` record after the last submit step is a `yes` and no
  ship step has been set since, else `none`: the relayed yes a conducted ship step starts on (INV-0221). `merge` under a run whose lock
  reads `conducted <session>` accepts only a `yes` read. **`consent --root <run-root> [--session <uuid>]`** prints the merge consent a scope holds as of the start of the current ship step
  (ADR 0268, ADR 0334). The verdict is one of `typed`, `yes`, `quoted`, `carried`, `afk`, or `none`. It reads the `step` and `consent` records of `trace.jsonl` after the
  last `step` record setting submit. `typed` and `yes` are a `consent` record of that source written before the current ship step began.
  `carried` means the latest ship step there ended in a `step` record blocking `ship`. A ship step ends at the first `step` record after it,
  and any end but that block withdraws a recorded consent as it withdraws carried consent. A ship step that blocks and is set again is one
  ship step. A `withdraw` record ends every kind. After one, `carried` needs a new recorded consent, and a `typed` or `yes` record counts even
  where it is written while a ship step runs. `quoted` is a `consent` record of that source with no `void` record of its entry. No `withdraw`
  record and no ship step that ended other than by its own block follows it. It counts from its record on, before the
  submit step and while a ship step runs included (ADR 0345, INV-0271). `typed` and `yes` win over it, and it wins over `carried`. `afk` is `afk consent`'s verdict for the run's own slug, read only where `--session` names a session id. A trace that differs
  from the digest sidecar prints `none`. Read-only verbs skip `checkRun`, so the verb compares the trace with its digest itself and
  records nothing. `/superdev:review` and `/superdev:document` ask it before they start `/superdev:ship` on a scope at `submitted`. The code
  lives in `plugin/lib/consent.js`, over `readTrace`, `run-digest.js`'s `readSide` and `stateOf`, and `afk-record.js`'s `coversScope`.
- **`consent pending --root <run-root> --question-file <path> --yes <label> --session <uuid>`** writes a `consent` record of `op`
  `pending`. The record names one ship question's exact text, its yes label, and the session the question is asked in, lowercased. It
  grants nothing. A missing `--session`, an empty value, and any value that is no session id are refused with a message naming the
  session, and nothing is written (ADR 0341).
- **`consent record [--wait <seconds>]`** reads the `consent` hook's input on stdin. It writes a `consent` record of `op` `record` under
  the run lock in four cases. The first is a PostToolUse `AskUserQuestion` answering the pending question with its yes label, surrounding whitespace trimmed from both ends.
  The second is a UserPromptSubmit whose first token is `/superdev:ship` and which binds to one run at `submitted`. The third, under a
  conducted run lock, is a prompt equal to the pending yes label after the same trim. The fourth, on a run whose lock names no conducted
  session, is a prompt equal to the pending yes label after the same trim, from the session that pending record names, where that record
  is the newest active one naming the session and the transcript shows the prompt as a typed entry written since it (INV-0266). A pending
  record with no session names none. A pending question of a run at `shipped` or `closed` takes no answer. A `yes` lists its transcript entry
  in the used-message memory before it is written, under that memory's lock and then the run's. It is not written where the memory is
  damaged or cannot be written. A `typed` record leaves the memory alone. Extra text or a prefix is still no yes. The verb records only what the session's transcript shows. It looks
  again for up to `--wait` seconds, and exits 0 with nothing written for every failure (INV-0009). For a `yes`, the newest
  matching entry alone proves it. Where that entry is already listed as used, the verb keeps looking for the prompt's own
  entry, and an older matching entry proves nothing. That read takes no lock, and the check under the lock decides.
- **`consent quote --root <run-root> --session <uuid> --message-file <path> --deploy-file <path>`** writes a `consent` record of `op` `record` and source
  `quoted` (ADR 0345, INV-0271). The file holds the operator's whole message. The verb records it only where the session's transcript
  holds an equal message or own-words card answer the operator typed. It looks again for up to 3 seconds. It finds the transcript by
  session id under the projects of the main working tree, its ancestors, and its worktrees. A session started in a subdirectory of a checkout
  counts where the `cwd` its entries record names that project and lies in this repository. The record holds the entry's id and time, the
  terms the approval covers, and no message text. It refuses a run a conductor holds and a stage outside `implementing` to `submitted`.
  It refuses a typed `/superdev:ship`. It refuses the yes label typed in that session while a ship question stood on a run that is
  neither `shipped` nor `closed`. It refuses a message already used and one older than the last withdrawing event. A used message is listed in
  `<main working tree>/.superdev/consent/used.json`, by id and time, and stays listed after the run closes. The verb takes that
  directory's lock before the run lock. Where the digest cannot be written after the append, the verb appends a `void` record, which cancels
  that quoted record and no other consent, and refuses.
- **`consent terms --root <run-root> --deploy-file <path>`** compares the terms at the scope branch's tip with those of the standing quoted
  consent. The terms are the deploy posture, each deploy target with its command, the anchor's deploy line (the text of the `--deploy-file`
  file, store text that stays off the command line: the line, `none`, or `missing`), and the named CI checks. It prints `none` with no quoted consent standing, `same`, one `changed
  <posture|targets|deploy|checks>` line per difference with the value before and after, or `changed unreadable`. It compares terms. An
  absent `deployment.md` is posture `absent` with no target, and an absent `## CI` section is no named check. The order of targets and
  checks changes nothing. `consent quote` reads the same terms, refuses where they cannot be read, records them, and prints them. The
  code lives in `plugin/lib/consent-terms.js`, over `deployment-doc.js`'s `postureOf` and `targetsOf` and `verification.js`'s `namedChecksOf`.
- **`consent withdraw --root <run-root> --session <uuid>`** writes a `consent` record of `op` `withdraw`, which ends every `typed`, `yes`,
  `quoted`, and `carried` consent of the run in any ship state (ADR 0345, INV-0117, INV-0271). It asks for no transcript proof. A message
  or answer counts again only where its own time is newer, `consent record`'s included. No later `step block` or `step set ship`
  carries a consent the withdrawal ended. A pending ship question has to be registered again. The verb prints the kinds it ended, or that
  none stood. It says that the merge may have landed where the stage reads `shipped` or `closed`. It
  says the same where a `merging` record has no `unmerged` record right after it. It says so where afk consent covers the run for `--session`, which it leaves standing. It refuses a run
  a conductor holds and a trace that cannot be written.
- **`consent review --root <run-root>`** claims the one scope review ship starts per recorded merge consent (ADR 0370, INV-0289). It prints
  `started` after it wrote a `consent` record of `op` `review`, and `spent` in every other case: no ship step that ended blocked after the
  last submit step, no recorded consent standing, a claim after that consent, a consent from before an adopt, a run a conductor holds, or a
  trace that is missing, empty, unreadable, or marked as edited. A claimed `typed` or `yes` consent reads `carried` from then on, and
  `quoted` stays `quoted`.
- `consent pending` and `consent record` live in `plugin/lib/consent-record.js`, `consent quote` in `plugin/lib/consent-quote.js`, and
  `consent withdraw` in `plugin/lib/consent-withdraw.js`, and `consent review` in `plugin/lib/consent-review.js`. `plugin/lib/consent-used.js` holds the used-message memory `consent record` and
  `consent quote` share. Only these verbs, `merge`, `follow --apply`, and `revise begin` write the `consent` record kind.
- **`merge --root <run-root> --session <uuid> --sha <tested-tip> --title-file <path> [--unattended]`** is the one way a scope's pull request reaches the
  base branch (ADR 0334, INV-0254). `--session` is the main session's id. `--sha` is the tested tip as a full commit. `--title-file`
  names a file holding the pull request title. The pull request number comes from the ledger's `**PR:**` line. The verb reads the scope's
  merge consent as `consent --root` does, and refuses where none is recorded. `--unattended` reads
  no quoted consent. It refuses a stage other than `submitted`, and it refuses under a conductor's stop. Before it reads the consent, it
  refuses a tip that `plugin/lib/covered-tip.js` reads as uncovered or cannot judge (ADR 0354, INV-0215). The base ref of that verdict is
  `refs/remotes/<remote>/<Base branch>`, with the `Base branch:` value of the landed document, an absent one reading as `main`.
  A value with another configured remote's prefix names that remote's tracking ref. Under a run lock
  reading `conducted <session>`, it accepts only a `yes` read, and it refuses a quoted consent under any conducted lock. It then runs the pinned-merge script under `sh`. That
  script is the `## Merge` section of `docs/agents/code-management.md` on the remote's default branch (`refs/remotes/<remote>/HEAD`). The script takes the pull request number, the tested tip, and the title
  as `$1`, `$2`, and `$3`. The verb reads the consent
  and writes a `consent` record of `op` `merging` in one hold of the run lock, right before the script starts. It writes one of `op`
  `unmerged` after exit 3 and after a script that could not start. It writes no other run file. Exit 0 is merged. Exit 3 is a host refusal, with the host's message on stdout.
  Exit 4 is no answer. Exit 1 is any other failure, and exit 2 a refusal before the script ran. The code lives in `plugin/lib/merge.js`,
  over `consent.js`'s `consentKind`, `conductedBy`, and `conductorHolds`. `agents/ship-step.md` is the one agent body that instructs it (the
  `no-base-branch-commit` drift check).
- **`check baseline|after --root <run-root> --dispatch <id> --session <main session id>`** is the after-step check (ADR 0334, INV-0256).
  `baseline` records the main checkout's HEAD, status, `.git/config`, `.git/hooks/`, refs, and worktree list, with the run roots live at
  that moment, under the run root's `after-step/<id>.json`. `after` consumes that file and appends one `**Degraded:**` bullet per
  difference no live run's own work explains, and a tag added since the baseline is no difference. Each bullet reads `after-step check:
  <change>, observed during dispatch <id>; <session clause>`. `baseline` reads `claude agents --json` once (`plugin/lib/agent-sessions.js`)
  and `after` at most once, only when it found a change. The clause names every other live session whose `cwd` lies in a worktree of the repository at either moment, and every one whose row has no `cwd` (shown as `an unknown directory`), in code spans sorted
  by session id, or `no other session live in this repository`, or the moment whose listing was not read and why, beside `no other session live at the
  baseline` or `at the check` for the readable moment that named nobody. A bullet describes a path under `.superdev/` instead of naming it, and records a session name holding `superdev` as `another session` (INV-0269). The printed line gives both exactly. A listing that fails or lacks the `--session` row (an empty listing
  included) counts as not read. `--session` must match the session id form. A missing baseline, or a git call
  that fails or outlasts its bound, reads `not checked <reason>`, never clean (INV-0009), and its bullet carries no session clause. The
  code lives in `plugin/lib/after-step-check.js`.
- **`route --root <run-root> [--component <name>] [--merge <sha>] [--target <name>]… [--repair open|closed <key>]… [--repairs-failed|--repairs-none]`**
  reads the anchor's Definition of Done on stdin and prints a shipped run's route: `repair`, `re-verify`, `verify-ship`, `wrap-up`,
  or `needs-repairs`, with `repair <key> is open` lines and a `hand-sync` line where a `dod.md` line pairs with no anchor line.
  `--component <name>` holds the pairing to the tag, as the anchor sync does.
  The caller hands the store facts as flags (ADR 0263), and the verb parses no `**Repairs:**` line. It refuses a key or target name that
  holds a newline, a control character, or an invisible character. A missing, unreadable, or empty
  `dod.md`, and a run root with no ledger, never route to `wrap-up`. The code lives in `plugin/lib/route.js`.
- **`candidates --stage <stage>[,<stage>]`** takes no run root. It prints the empty-argument verdict over the run roots, read through
  the main working tree: `one <slug> <stage>`, `several` and a `<slug> <stage>` line each, or `none` and every run root with its
  stage. A run root with no stage reads `absent`, and one whose ledger cannot be read or names a stage outside the ledger's stages
  reads `unreadable`; neither qualifies. The code lives in `plugin/lib/candidates.js`, over `scanRunRoots` of `run-roots.js`.

`dod-line` writes no ledger, and makes no store call of its own (`references/dod-ticks.md`,
INV-0014, triage #664): `dod-line --match-file <path>|--prefix-file <path> --verdict met|not-met|ceiling|accepted
--note-file <path> [--tag-file <path> [--component <name>]] [--adf --checkout <path> [--component <name>] | --root <run-root>]`, in
`plugin/lib/dod-line.js`. It is the one Definition-of-Done checklist-line edit every store's own `## Definition of Done
ticks` section cites instead of restating by hand — a store seed fetches the checklist text through its own call, runs
`dod-line` on it as the producer in its gated **Edit an issue's body** rule, and writes back what comes out on stdout
only when `dod-line` exited 0 with non-empty output (ADR 0115), the same shape `kb-patch.js` already gives a staged
knowledge-base patch (ADR 0027). Exactly one of `--match-file`, holding the whole criterion, and `--prefix-file`,
holding its beginning, names the line. These two and `--note-file` read their text from a file, not from a
shell-interpolated argument. The verb strips one trailing newline and takes the text verbatim otherwise. Text that a
controller pipes in this way is typically report-derived. It may carry a quote, a backtick, a `$(`, or worse
(`references/dod-ticks.md`, triage #680). An inline `--match` or `--note` refuses and names the file option. The verb
refuses a match text or a note that is empty or whitespace alone. It writes the verdict's own label, so a note that
already opens with that label (`met: …` under `--verdict met`) loses that one prefix and carries the label once. A note
opening with any other verdict's label is note text and stays as given. The written note holds the local-path
placeholders (**Local paths**, above).

With no argument it prints its help on stderr and exits 2. It checks every argument and reads every option file before
stdin, so a bad call never waits on input. A success names the changed line on stderr as `dod-line: <label>:
<criterion>`, so stdout holds the body alone.

The default mode takes a whole markdown body on stdin and prints the transformed body, and refuses an ADF document.
It finds the run by the branch the body's run state names, in the repository of the working directory, and reads that run's
ledger. It refuses while a plan revision stands there, and where the body shows a revision the ledger lacks (ADR 0356). A
body with no readable run state, or a run with no ledger here, gets no such check.
`--adf` takes a whole ADF document, edits the one line in place, and prints the document as JSON (INV-0277). It needs
`--checkout <path>`, a git checkout whose paths the note's placeholders replace, and the verb refuses `--checkout`
without `--adf`. It matches the lines of the paragraphs in the `## Definition of Done` section, or of the whole document
where it has none.

A checklist line is `- [ ] <criterion>[ — <tag>][ — <verdict>: <note>]` (`plan-contract.md`'s line format). The tag is
absent on a single-slice feature's own DoD, and may be absent on one line of a tagged DoD. A line of an ADF paragraph
has no leading `- `. The tag is slice ids (`01`, `01, 02`), store refs (`#667`, `#672, #673`), Jira issue keys
(`PROJ-12`), or the literal `scope` or `docs`, each standing alone (ADR 0161).

On a line with no note, the parser reads the tag from the line's *right* end, and everything before the tag is the
criterion. So a criterion carrying its own " — " stays intact instead of splitting at its first dash, as in
`plan-authoring.md`'s own worked example, "Reachable: none — entrance unchanged; … — scope". On a line with a note, the
parser reads the tag-and-note boundary, or the note boundary of an untagged line, at its leftmost occurrence. The
reading with the shortest criterion wins, because the free text of a note can quote the same shape.

On a shared anchor the tag may be the qualified `scope (<component>)` or `docs (<component>)` (ADR 0285). The component
is non-empty and holds no `,`, `(`, `)`, or ` — `, because `dod-check`'s form check reads only a line's rightmost ` — `
segment and cannot see a malformed tag whose component holds one.

An untagged criterion can end in something shaped like a tag (`- [ ] Retries capped — 3`). Such a line offers a second
reading beside the tagged one: the whole line, untagged (triage #679). A line matches when either reading's criterion
fits the given text. A genuinely tagged line matches by its tagged reading. A line that carries a note offers both
readings too (`- [x] Retries capped — 3 — met: e`), so a re-judge against the same untagged criterion finds it. A line
that offers two readings counts once toward the match limit below.

Matching runs after both the line's own criterion text and the given text collapse internal whitespace to one space and
trim. A criterion fits `--match-file` text it equals and `--prefix-file` text it begins with, a `/browse/<key>` URL
counting as its key. Body mode matches after `lib/md-sections.js`'s `maskFencedLines` blanks every fenced line, so a
line shown inside a fenced illustrative example is never a candidate. Body mode further scopes matching to the body's
own `## Definition of Done` section — the heading whose text starts "Definition of Done," up to the next heading of the
same or a higher level — when one exists, so an identical checkbox elsewhere in the same document is never a candidate;
a body with no such heading matches over the whole body, as a single-slice feature's own acceptance-only checklist does
(triage #679).

`--tag-file <path>` also holds a match to its tag. A line matches only when its criterion text fits and its tag equals
the given one. An empty tag file matches an untagged line only. `--component <name>`, beside `--tag-file`, counts
`scope` and `scope (<name>)` as one tag, and `docs` and `docs (<name>)`, so a run's plain tag pairs with its own
qualified line on a shared anchor and never with a sibling's. The written line keeps the line's own tag text.

`met` renders `- [x] <criterion> — <tag> — met: <note>`; `not-met`, `ceiling`, and `accepted` each render `- [ ]` with
`not met:`/`ceiling:`/`accepted:` — the marker is derived from the verdict alone, so a same-verdict re-write always
leaves it unchanged, and the new note always replaces whatever note the line carried (INV-0014's own note rule, never
appended beside it). `accepted` is an operator's own decision that an unmet criterion stands accepted as unmet (ADR
0095) — the box stays unticked, since the criterion is honestly unmet. A refusal exits 1, prints nothing on stdout, and
changes no line. The verb refuses:

- Zero matching lines, and it names the line that shares the longest beginning with the given text
- Two or more matching lines, and it names each one, because it cannot resolve which to
  edit. A line offering two readings counts once.
- A `--verdict` outside the four named values
- Both or neither of `--match-file` and `--prefix-file`
- A missing `--note-file`
- An unreadable option file
- An inline `--match` or `--note`
- An unknown argument
- A flag with no value, or a value that starts with `--`
- A `--component` without `--tag-file`, unless `--adf` is given
- An `--adf` beside `--root`, or `--adf` with input that is no ADF document
- A note holding a newline or a U+2028 or U+2029 separator.

`--root <run-root>` is the run's own write of `<run-root>/dod.md`. It is the one way a step writes a verdict of its own
there (`references/dod-ticks.md`'s `## Only a controller ticks`). It reads no stdin and applies the same match and
verdict to the file in body mode. It then writes the file back and reseals the run digest inside one hold of the run's digest
lock (`run-digest.js`'s `writeSealed`). It refuses on every refusal above and on a missing `dod.md`.
A refusal writes neither `dod.md` nor `digest.json`, though the run check `scope.js` makes first may reseal a pending outside edit.

`dod-merge --root <run-root> [--anchor-body <path> [--component <name>]]` writes `<run-root>/dod.md` from the anchor's Definition of Done on stdin, in
`plugin/lib/dod-merge.js` (ADR 0353). The anchor decides the criteria, their order, and their tags. A line takes the verdict
and note of the line of the existing `dod.md` it pairs with, when that line carries a note. Every other line stays as
the anchor states it. `references/dod-ticks.md`'s **The merge's first pass** states how the lines pair.

A criterion with a new owner is the exception: where its tag names a slice the local line does not name, the line stays as the
anchor states it (ADR 0356). A new owner the ledger reads as `merged` ends no pair. `--anchor-body` names a file with the anchor's whole
body, whose published run state then counts beside the ledger. `--component` names the run-state section of that body and
plays no part in the pairing. `mergeDod`, which `follow --apply` calls too, also takes a
test of reopened criteria. A line the test holds for is opened again where its partner carries no note.
`tests/scope-dod-merge.test.js` holds the cases.

`interfaces --base <range base> --root <run-root>` rewrites `<run-root>/interfaces.md` from the interface block of each commit
that lands a slice (ADR 0353, ADR 0375). It reads the commits the base does not hold, on the ledger's branch and on a local
`integration/<scope>`. The code lives in `plugin/lib/interfaces.js`. The verb
prints `merged <id> <base>..<tip>` for each landed slice (ADR 0354). Two body lines alone show one: the `Merged slice:` line of a slice
merge, and the `Completed slice:` line on the last commit of a slice built on the scope branch. `references/commit-messages.md` states both
forms. A block with no `End of interfaces.` line records nothing, and the verb names the slice on stderr. A git read that does not answer, or a ledger with no branch, refuses and leaves the file as it was.
`landedSlices` of the same module gives `slice-start.js` the landed slices. Its `byMerge` mark tells a slice that a merge brought from
one built on the scope branch. `tests/scope-interfaces.test.js` holds its cases.

`dod-tags [--map-file <path> | --qualify <component>] [--adf]` is the criterion-tag rewrite (ADR 0209, INV-0182), in
`plugin/lib/dod-tags.js`. It touches no ledger and makes no store call. It reads an anchor body on stdin and
prints it with every slice-id tag in the `## Definition of Done` section rewritten into the store reference
the map file gives it, one `<id> <reference>` pair per line. Several references join with `, ` and carry no
brackets. A tag already in store notation, `scope`, `docs`, a qualified `scope (<component>)` or `docs (<component>)`
whose component text the map never rewrites, a judged line, a fenced line, and every byte outside the section print
unchanged, so a second run over its own output changes nothing. `--qualify <component>` rewrites every plain `scope`
and `docs` tag to `scope (<component>)` or `docs (<component>)` instead, on unjudged and judged lines alike, the note
byte-identical, and passes every other line, an untagged one included, through unchanged. It refuses beside
`--map-file`, and for a component that is empty or holds `,`, `(`, `)`, or ` — `. `/superdev:plan`'s extend runs it
when a join makes an anchor shared (ADR 0285). It reads lines
through `dod-line.js`'s own line, tag, and section rules. A line is judged where its note holds text. An empty note
leaves it unjudged, so its tag is checked and rewritten before the note, which stays byte-identical. A note is a label,
its colon, and a space before any text. A label with no space after its colon is no note, so its line is refused as
carrying no tag. With neither `--map-file` nor `--qualify` it only checks. `--qualify` makes no tag check. `--adf`
takes and prints a whole ADF document, edited in place (INV-0277). It refuses, printing nothing
and naming every offending line, when an unjudged checklist line carries no tag `dod-line` reads, a tag names a slice
id the map lacks, or a tag joins `scope` or `docs` with other entries. It also refuses a map with a duplicate id or a
reference not in store notation, empty input, a body with no `## Definition of Done` section, an unknown
argument, and a flag with no value or a value that starts with `--`.
`/superdev:plan` runs it on the drafted Definition of Done before it creates the epic, and as the producer
of each store's tag-rewrite body edit. `tests/scope-dod-tags.test.js` holds its cases.

`dod-check` is the anchor's Definition-of-Done check (ADR 0233, INV-0189, INV-0137), in
`plugin/lib/dod-check.js`. It takes no `--root`, touches no ledger and no trace, and makes no store call. It
reads an anchor body on stdin: an epic, or a lone slice whose acceptance is the Definition of Done. It reads
the checklist lines of the `## Definition of Done` section when the body has one, and of the whole body
otherwise, through `dod-line.js`'s line and section rules, never inside a code fence. It counts only a
line's criterion text, with the tag, the verdict note, and every inline code span dropped. The Absorbs line
is the first unfenced line that begins with `**Absorbs:**`. Its comma-separated entries count when they are
store references (`#n` or `KEY-n`), each once. A citation is `(triage <reference>)` in criterion text, and a
criterion citing one reference twice counts once. It exits 0 and prints nothing on a well-formed body. It
refuses, under a `dod-check refused:` header with one line per problem, when an Absorbs entry has no citing
criterion, when a citation names no Absorbs entry or the body has no Absorbs line, when two or more criteria
cite one reference, when no criterion begins with `Reachable:`, and for each of rollback, deploy-window data
compatibility, consumer compatibility, and production visibility that no criterion beginning with `Release
risk:` names, and for each line whose rightmost tag segment starts `scope (` or `docs (` but fails the qualified
form, naming the line. A problem line otherwise quotes only references and category names. It also refuses empty input, and
input with an unterminated fenced code block, checking nothing.
`/superdev:plan` runs it with `--plan` on the drafted anchor body before any store write. The inline off-ramp runs it so
on the ticket it drafts. The scope review
runs it without `--plan` in its anchor sync on input built from the store's Definition-of-Done lines and Absorbs
line, again before each stage write. `tests/scope-dod-check.test.js` holds its cases.

`dod-check --plan` adds the Structural line check (ADR 0331, INV-0189). The flag takes no value and sits in any position
beside `--slices-file` and `--edges-file`. Given twice, it is refused as the unknown argument `--plan`. The verb reads every unfenced line whose
trimmed text begins with `**Structural:**`. A checklist item, a label further into a line, and a label inside an
inline code span count for nothing. A plain line inside the `## Definition of Done` section counts. It refuses each of these, naming the line and the accepted form:

- a body with no such line;
- a body with two or more;
- a line whose verdict word is not lowercase `yes` or `no`;
- a line whose separator is not a space, an em dash, and a space;
- a line whose reason is empty, whitespace, or the placeholder `<reason>`.

Each refusal is one problem line beside the verb's other
problems. On a shared anchor one plain line satisfies it. Without `--plan` no Structural line is read, so an anchor
planned before the line existed reviews as before.

`dod-check --slices-file <path> [--edges-file <path>]` adds the ownership check of a shared anchor (ADR 0311,
INV-0233).

- **The slices map.** One `<key> <component>` line per slice. The key is a draft slice id or a store reference, and
  both may mix. The component runs to the end of the line.
- **The edges file.** One `<from> <to>` line per `depends-on` edge, `<from>` blocked by `<to>`. An edge a `**Gate:**`
  line marks reads `<from> <to> gate`.
- **A map with one component.** It checks exactly what no map checks.
- **A map with several components.** The body needs a `## Definition of Done` heading. The global `Reachable:` and
  `Release risk:` checks give way to the same checks over each component's own lines. Every line whose owner it cannot
  tell is refused with its fix, as `dod-own` refuses it.
- **A line tagged with slices of several components.** The refusal names its integrating repository:
  `owner <component>: tag it with <keys>`. That component has a tagged slice that reaches every other tagged
  component. A slice reaches over same-component edges and gate edges, and a gate edge reaches every slice of the
  producer's component. An unmarked cross-component edge reaches nothing. With no such component, or several, the
  refusal reads `ask the operator: mark a gate, or name the owner`.
- **Other refusals.** A malformed map or edges line, a key listed twice or under two components, a repeated edge
  pair, an edge key the map lacks, a gate edge within one component, an unknown argument, and `--edges-file` alone.

`plugin/lib/dod-owner.js` holds the slices-map parser and the owner rule that `dod-check` and `dod-own` both apply,
so plan time and run init judge a line's owner alike.

`dod-own --component <name> --slices-file <path> [--plan]` trims an anchor's Definition of Done to the lines one Repository
component owns on a shared anchor (ADR 0285), in `plugin/lib/dod-own.js`. It takes no `--root`, touches no ledger and
no trace, and makes no store call. It reads an anchor body on stdin and the slices file, one `<store-ref> <component>`
line per slice under the anchor in every repository, the component running to the end of the line. It prints the
`## Definition of Done` section, its heading and every non-checklist line kept. The anchor is shared when the slices
file holds a slice of another component: it then prints only the checklist lines this component owns, a line whose tag
names only its slices and a `scope (<name>)` or `docs (<name>)` line, in order and byte-identical. An anchor that is
not shared prints the section unchanged. On a shared anchor it refuses, printing nothing and naming each line with a
one-line fix, for a plain `scope` or `docs` tag, an untagged line, a tag naming slices of two components (fix: tag it
with the integrating repository's slices, which `dod-check` names), a tag naming
a reference the slices file lacks, an id-form tag, and a qualified tag naming a component no slice carries, and when
the owned lines hold no `Reachable:` or no `Release risk:` line. It also refuses a reference listed twice, a malformed
slices-file line, and a body with no `## Definition of Done` section. With `--plan`, the slices file and a tag can name a drafted slice by its id. Run init pipes the rendered anchor through it
before `dod-merge` (`references/run-init.md`). A plan revision does so before `revise check`, with `--plan`, and before `revise apply`. `tests/scope-dod-own.test.js` holds its cases.

`adf from-md|to-md` converts the text on stdin and prints the result, with no ledger read or store call (INV-0278).
`from-md` prints an Atlassian Document Format (ADF) document for Markdown (`plugin/lib/adf-from-md.js`). `to-md` prints
Markdown for an ADF document, with one checklist or anchor line per line (`plugin/lib/adf-to-md.js`). A table that
holds a checklist line, an anchor line, or a gate marker prints its cells one after another. Empty input, input to
`to-md` that is no ADF document, another subcommand, and another argument exit 1 with nothing printed on stdout. Each
module's header states the Markdown it reads or prints. `tests/adf-from-md.test.js` and `tests/adf-to-md.test.js` hold
their cases.

`body-section --heading <text> --text-file <path> --checkout <path> [--add-after <heading>] [--diff]` reads an issue body
on stdin and prints it with the content of one section replaced by the file's Markdown, in `plugin/lib/body-section.js`
(ADR 0356). Input that parses as a JSON object or array is an ADF document or is refused. Any other input is Markdown.
`<text>` is the whole heading line. A section runs to the next heading of the same or a higher level. In an ADF
document, only a heading that is a direct child of the root counts. Everything outside the section stays: byte for byte in
Markdown, node for node in ADF. New ADF nodes come from `adf from-md`. The new text goes through the local-path
placeholders (INV-0276).

A protected line inside the section survives: an anchor line, a `**Gate:**`, `**Gate cleared:**`, or `**Depends on:**`
line, and a `Prototype:` line. One that stood before the section's first own text stays before the new text, and every
other one stands after it. `--add-after` adds a missing section after the named one. `--diff` prints the lines that differ
between the section's own text and the new text, blank lines left out, and no body. Equal texts print nothing.

The verb refuses with one line and an empty stdout, exit 1:

- A missing heading without `--add-after`, a present one with it, and a repeated one
- An unterminated fence, a setext heading in the section, empty input, and structured input that is no ADF document
- New text that is empty, or that holds a protected line, a setext heading, or a heading that ends the section.

`tests/scope-body-section.test.js` holds its cases.

`revise` changes the plan of a run that is not submitted. `references/plan-revise.md` states the order of its calls, and
every subcommand takes `--root <run-root>`. The code is in these modules (ADR 0356, INV-0280, INV-0281):

- `plugin/lib/revision.js`: `begin`, `replace`, `plan`, `published`, `writing`, `wrote`, `writes`, and `abort`
- `plugin/lib/revise-apply.js`: `check` and `apply`
- `plugin/lib/revision-history.js`: the ledger's `**Revisions:**` line and the comparison of two histories
- `plugin/lib/revision-record.js`: the local record `<run-root>/revision.json`.

A revision stands from `begin` until `apply` or `abort`, and the ledger's `**Revision:** <started at>` line marks it. The local
record holds the approved plan and the state of each store write. The machine that began the revision, or replaced it, has that
record. Every other machine is refused until it replaces the revision, so it neither finishes nor aborts it.

- **`revise begin --session <id>`** starts a revision at a stage before `submitted`. In one hold of the digest lock it
  withdraws every merge consent and writes the `revision` trace record and the ledger line. In the same hold it takes the run
  lock for the session. An afk record older than that trace record gives the run no consent.

  The verb prints `begun`. One line `ended <kind>, <kind> consent` follows where it ended consents of the run. A line of
  its own names the consent of an unattended batch it ended.
- **A second `revise begin`** prints `resumed <started at>`, with `replaced` behind it where the revision replaced a lost one.
  The revision then needs a new `revise published` before its next store write, unless its plan was stored with
  `--snapshot-less`. `revise apply` does not check that publish. `plan-revise.md` states it as a step.
- **What `begin` and `replace` refuse**: a conducted run, a stage that takes no revision, and a run another live session
  holds. A run whose last step record is a block has stopped. So has a run whose lock names no holder while no step stands.
- **`revise replace [--snapshot-less | --component <name>] --session <id>`** replaces a revision whose record is lost. It prints the anchor body
  from stdin with the replacement as the newest history entry, and leaves the ledger as it is. It refuses where the anchor
  shows another revision than the ledger, or another plan of it. `revise published` writes the entry into the ledger once
  the body read back shows it. A replacement that never landed is dropped with no further call.
- **`revise plan [--snapshot-less]`** stores the approved plan from stdin. A second call keeps each item's state and refuses a
  plan without an item whose write has started. The standing history entry then names the criteria the plan opens again. A
  plan that opens other criteria needs a new `revise published`.
- **`--snapshot-less`** names a store that carries no run state. `revise replace` then replaces at once, and `revise plan` lets the
  writes start with no publish. Both print `publish gate off: …`. No verb reads the store document, so the caller compares
  that line with it. A plan stored again without the flag puts the gate back.
- **`revise published [--component <name>]`** reads the anchor body, read back after the publish, on stdin. It records the publish where a
  plan is stored and the body's last history entry equals the ledger's own, and refuses otherwise. The entry of a replacement
  needs no stored plan.
- **`revise writing <item>`** marks a store write as started. It refuses until the publish is recorded, on an item that has
  landed, and while an earlier write of the plan has not landed. **`revise wrote <item> [--ref <reference>]`** marks the
  write as landed.
- **`revise writes`** prints `open`, `started`, or `landed`, the item, and its reference per write, and only reads.
- **`revise abort`** ends a revision that wrote nothing to the store, and removes the record and the run lock. It refuses once
  a write started, and on a revision that replaced a lost one. Where the anchor shows the revision, the caller publishes
  after it, because every other machine stops until then.
- **`revise check --dod-file <path>`** and **`revise apply --dod-file <path>`** read the envelope on stdin and judge it by one
  rule set. The file holds the anchor's new Definition of Done, on a shared anchor as `dod-own` trims it. `check` writes
  nothing. Where the revision adds, edits, or drops a slice and a readable tier record stands, both print
  `tier judged again at the next implement start`.
- **`revise apply`** writes `dod.md`, then the progress log of each edited slice that had started, and last the ledger, whose
  write ends the revision. A cut call leaves the revision standing, and the next one ends in the same state. Where a slice
  changed, the ledger write marks a readable tier record `unjudged` and takes each dropped slice off the `**Built at lite:**`
  line. It also adds the word `slices` to the history entry (ADR 0375, `tier.js`'s `unjudge`).
- **The backward stage move** is `revise apply`'s alone. A run at `implementing` or later reads `implementing` afterwards, and
  a `planned` run stays `planned`. The same write ends the records that judged the old plan
  (`references/scope-mode.md`'s **The backward move**).
- **The criteria of a replaced revision.** An earlier plan of it can have opened a criterion on the anchor already. `check`
  and `apply` refuse an envelope whose `reopened` lacks such a criterion while it stands open in the file.

**The history of revisions** stands on the ledger's `**Revisions:**` line. The header of `plugin/lib/revision-history.js` states
its entries and their digests, and `compareHistories` there states which of two histories is the later one.

**The signs of a start.** The header of `plugin/lib/slice-start.js` states which signs show `check` and `apply` a started or a
merged slice.

While the `**Revision:**` line stands, `refuseUnderRevision` of `ledger.js` refuses `init`, `open`, `merge`, `dod-sync`, and
every stage move. It refuses `step set` for each step that builds on the plan.
`publish` and `adopt` carry the line. `tests/scope-revise.test.js` holds the cases of `revision.js`, and
`tests/scope-revise-apply.test.js` those of `revise-apply.js`.

`gate check [--blocker <key>=<component>]...` reads one slice body on stdin and decides its marked gates, in
`plugin/lib/gate.js` (ADR 0305, INV-0222). It prints `cleared` or `open` with the kind and key per `**Gate:**` line,
then `satisfied` or `unsatisfied`. A line inside a fenced code block is no marker. Each key prints
through `readBack` (**Outside text**, above). The verb refuses:

- Empty input, and input with an unterminated code fence
- An unknown argument
- A `--blocker` that is no `<key>=<component>`, and a key given twice
- A malformed `**Gate:**` or `**Gate cleared:**` line
- A `**Gate:**` line whose key no `--blocker` names
- A line that starts with a gate marker and does not open with `**Gate:** ` or `**Gate cleared:** `, the escaped and
  marked-up forms `adf to-md` prints included.

Each of these refusals exits 1 with nothing printed on stdout.

`gate cycle` reads one `<from> <to>` blocker edge per line on stdin. It prints `cycle` and the keys of the first cycle, or
`none`. It takes no argument and refuses a malformed line.
`tests/scope-gate.test.js` holds its cases.

**The ADF module**, `plugin/lib/adf-paragraph.js` (ADR 0355, INV-0277), reads and edits the paragraphs of an ADF
document for `dod-line --adf`, `dod-sync --adf`, and `dod-tags --adf`. A paragraph's text is its inline nodes joined:

- A text node as its string, in backticks where it is `code`
- A card (`inlineCard`) as its URL or, where the URL ends in `/browse/<key>`, as the key
- A `hardBreak` as a line end
- Any other node as its `text` attribute or nothing.

A paragraph holds one line for each part between line ends. Each verb searches the paragraphs at any depth, never a
`codeBlock`, in the section under the `Definition of Done` heading: the heading's following siblings up to the next
heading of the same or a higher level. `dod-line` and `dod-sync` search the whole document where it has no such heading,
and `dod-tags` refuses it.

An edit changes one part of one paragraph. A code span of the new text becomes a text node with the `code` mark alone.
No text node is empty. Every node outside the replaced text stays as it is. An edit that would cut a card, a mention, or
a `code` node apart is refused.

`parseAdf` refuses input that is no JSON, or whose root is no `doc` with content, and `adf to-md` reads its input
through it too. `dod-tags --adf` takes no `--checkout`, and a tag it leaves unchanged keeps its nodes, a card included.
`tests/adf-paragraph.test.js`, `tests/scope-dod-line-adf.test.js`, `tests/scope-dod-sync.test.js`, and
`tests/scope-dod-tags.test.js` hold its cases.

`dod compare --root <run-root> --component <name> --slices-file <path>` compares the anchor's owned Definition-of-Done lines
with `<run-root>/dod.md`, in `plugin/lib/dod-compare.js`. It reads the anchor body on stdin, trims it through `dod-own`'s own
`trimAnchor` (its refusals exit 1 with `dod-own`'s lines), and writes nothing. Each line is read by `dod-line`'s reader, then
its criterion text is normalized on both sides: code marks and backticks, `--`, `–`, and `—` inside the text, `**`, `*`, and `_`
emphasis, and whitespace runs. A `/browse/<key>` URL counts as its key. The ` — ` tag and note separators stay. Lines pair by normalized text and tag, a `scope (<component>)`
or `docs (<component>)` tag of the run's own `--component` reading as its plain form (a foreign qualifier stays as written), and compare by note verdict (`met`, `not met`, `ceiling`, `accepted`, none, an empty note reading as none),
never by box and never by note text: `met: A` and `met: B` read `agree`. It prints one `<verdict><TAB><tag|-><TAB><criterion>` line per owned anchor line (`agree`, `differs`,
`unpaired anchor`, or `ambiguous` where two lines normalize alike), then per `dod.md` line no anchor line pairs an
`unpaired dod.md` line, or `ambiguous` where two such lines normalize alike, and exits 0. A `dod.md` that is missing, unreadable, or without criterion lines refuses with `no dod.md` and exit 2,
printing no verdict. `tests/scope-dod-compare.test.js` holds its cases.

**The pairing** is `pairCriteria` in the same module, which `dod-sync`, `dod-merge`, and `route` call too. Without a
component, a text that exactly one line on each side carries pairs also where the tags differ.

`dod-sync --root <run-root> [--component <name>] [--adf]` reads an anchor body on stdin and `<run-root>/dod.md` and
prints the body with every paired line whose verdict differs rewritten, in `plugin/lib/dod-sync.js`. It refuses while a plan
revision stands in the run, and where the body shows a revision the run lacks (ADR 0356). A rewritten line
takes the verdict and note of `dod.md`, and the note holds the local-path placeholders (INV-0276). The line keeps its
own criterion text, tag, and line ending. A `dod.md` line with an empty note has no verdict, as in `dod compare`, and is
not copied (INV-0014). Every other line stays byte-identical. It matches lines in the `## Definition of Done` section
where the body has one, outside fences.

It names some lines on stderr, one tab-separated line each with tag and criterion. These are a `dod.md` line with no
anchor line, an ambiguous one, and a line judged on the anchor alone. With `--component`, the verb does not report a
line with a foreign `scope` or `docs` qualifier, or with slice refs none of which `dod.md` carries.

Exit 0 prints the body. Exit 3 prints `dod-sync: nothing to write` and no body. Exit 1 prints no body: an argument
error, refused before stdin is read, an unusable `dod.md`, or a body that is empty, fence-broken, without a checklist
line, or an ADF document. A plan revision that stops the sync also exits 1. The verb writes nothing.

With `--adf` the body is an ADF document, printed as JSON, with the same pairing, reports, and exit statuses (INV-0277).
The lines are those of the paragraphs in the `## Definition of Done` section, or of the whole document where it has
none. Each is edited as `dod-line --adf` edits its one line (`judgeAdfLine` in `plugin/lib/dod-line.js`). Every other
node stays as it was. It needs no `--checkout`. An input that is no ADF document is refused. `dod-sync --adf` and
`dod-line --adf` compare the plan revisions of this repository's own run-state section as their Markdown forms do, and
`--component` names that section. `dod-line --adf` finds the run in the repository of `--checkout`. A damaged section of the
repository's own is named on stderr and stops neither verb.
`tests/scope-dod-sync.test.js` holds its cases.

`ci` judges a commit's check status against its **Named check**s (ADR 0255, INV-0191), in `plugin/lib/ci.js`.
It reads `name<TAB>state` lines on stdin. Each line is one check run or commit status, as the code-host document's
check-status read emits it, with an optional third field, the report's link.

It reads the `## CI` section of `docs/agents/verification.md` at `--sha` through git, never a working tree. The
repository is the one `--root` names (an MSYS path is translated), or the working directory.
`verification.js`'s `namedChecksOf` reads the section. A name is a backtick span outside a fence, trimmed, each name
once. The section may read `none` instead, and a bare `none` line counts as `none` too. An absent file or section,
`none`, and a section with neither names no check. A section with both is malformed. The section is cut out before
the positional fence read, so a fence under `## CI` is never a test command.

A named check takes one state from the lines that carry its name:

- green: every line reads `success`.
- failed: one line reads `failure`, `error`, `timed_out`, `cancelled`, `action_required`, or `startup_failure`.
- pending: one line reads any other state, or no line exists.
- finished-not-green: the lines read only `success`, `skipped`, `neutral`, `stale`, or `warning`.

Lines for names not listed are ignored. A trailing `\r` is stripped. A line without a TAB, or with an empty name or
state, matches nothing.

It prints `ci: <green|not-green|failed|cannot-judge> <sha>`, then one
`<pending|finished|failed><TAB><name><TAB><state>[<TAB><link>]` line per check not green. Empty or unparseable stdin,
with no line that holds a name and a state, judges every named check missing. The verdict is not-green, never green,
and its `ci:` line ends in `(no check report read)`.

It exits 0 (green), 3 (not yet green), 4 (failed), or 2 (cannot judge: an unresolvable SHA, no named checks at that
commit, or a malformed section), and 1 on a usage refusal. It writes no ledger line, no trace line, and no suite
record. `tests/scope-ci.test.js` holds its cases.

`ci --sha <sha> --wait --read <script> [--timeout <s>] [--grace <s>] [--root <path>]` is the one wait on named checks (INV-0192,
ADR 0280). It reads no stdin. Each read runs the script text through `sh -c`, every `<sha>` replaced by the full hex
commit the SHA resolves to. The read leads its own process group. Its bound is 120 s, or the time left to the
deadline where that is under 120 s, and never under 10 s. A read that exits non-zero or is ended at its bound
is a failed read, and its stdout is never judged. Each successful read is judged as the plain verb judges stdin. The
wait ends at the first green, failed, or cannot-judge verdict. It ends at once when no named check is pending or
missing. Otherwise it reads again 30 s later. At the deadline, 3600 s unless `--timeout` names other whole seconds,
it makes one final read and prints that judgment. A failed final read prints the last successful read's judgment, or
`(no check report read)` followed by that read's stderr. A head or section the plain verb cannot judge exits 2
before any read. A successful read resets the failed-read count. The third failed read in a row exits 5 on a
`ci: read-failed <sha>` line followed by that read's stderr. SIGTERM, SIGINT, or SIGHUP ends the running read's
process group, prints `ci: stopped <sha>` and no verdict, and exits 6. `--wait` without `--read`, `--read` without `--wait`, a read file that cannot be read, and a
`--timeout` that is no positive whole number each refuse with exit 1. `tests/scope-ci-wait.test.js` holds its cases.

`--every`, in both forms, judges every check the input reports instead of the named checks (ADR 0296, INV-0192). It
takes no value. It reads no `verification.md`, so an absent file, `none`, an absent section, and a malformed section
judge alike. Each distinct reported name takes the standing a named check takes, in the order it first appears, and
no check is missing. An input with no line that holds a name and a state is green, exit 0, its `ci:` line ending in
`(no check report read)`. An unresolvable SHA still exits 2. The `--every` wait ends only once no reported check is
pending: a failed check beside a pending one keeps it reading. Without `--every`, every verdict, exit status, and
wait bound stays as described above. A caller reads "still pending" from a `pending` line, never from exit 3 or 4
alone. `/superdev:ship` runs it after the host refuses its pinned merge. `/superdev:verify-ship` runs it on the
commit it verifies, plain and with `--wait`.

`--grace <s>` belongs to the `--every` wait (ADR 0366). It covers a check the host registers late. The grace runs from
the start of the wait, and the deadline bounds the grace.

A successful read that started inside the grace does not end the wait for having nothing pending, whether it is empty or
holds finished checks. A read started after the grace takes the `--every` rule above. The final read at the deadline is
judged as without the option, also inside the grace. A failed final read exits 5 where the last successful read had
nothing pending, or where no read succeeded. The wait then prints the `ci: read-failed <sha>` line with that read's
stderr. Three failed reads in a row, a signal, and an unresolvable SHA end the wait as they do without the option.

`--grace` without `--wait` or without `--every`, and a value that is no positive whole number, each refuse with exit 1.
`/superdev:verify-ship` passes `--grace 300` where the commit's check status is empty or lacks a check that an open
criterion rests on. It also passes the option where a criterion rests on every check of the commit.

`init` writes a fresh ledger at the stage its caller names, `planned` or `implementing` (ADR 0079). `planned` is the one stage that
precedes the four-command chain rather than naming a step within it. It ranks below `implementing`, so `stage set implementing` (or any
higher stage) moves forward out of it and no later write moves back to `planned`. `stage set` never lowers the stage. `revise apply` makes the one
backward move, to `implementing` (**The backward stage move**, above). `init` over an existing ledger at
stage `planned` overwrites it, since a plan that cut the branch and scopetree but ran no slice yet has
nothing to lose. A ledger at `closed` is rotated aside, and any other stage refuses. `stage set` refuses a ledger that carries no `**Stage:**` line, as it
refuses one carrying an unknown stage, and writes nothing. Entering `implementing` needs the written Definition of Done. Three
entries refuse and write nothing while `<run-root>/dod.md` is unwritten:
- `init ... implementing`;
- `stage set implementing` from `planned`;
- `adopt` of a snapshot whose stage is past `planned`.

`adopt --shipped` is excepted, because it writes `dod.md` after the adopt. A `dod.md` is unwritten when it is missing, empty, not a
regular file, holds an unterminated fence, or holds no criterion line, read as `dod-line` reads a body (`plugin/lib/dod-gate.js`,
`tests/scope-dod-gate.test.js`). `stage set closed` from any other stage refuses and writes nothing while `dod.md`
holds an open line (`references/dod-ticks.md`'s `## The note rule`) or cannot be read. The refusal names each open line
and `/superdev:verify-ship` (`checkDodSettled`, INV-0265). A run with no `dod.md` closes. A header-writing verb (`step`, `tier set`, `slice`, `docs`, `pr`, `deploy`,
`suite`, `base`, `reviewed`, `covered`, `prototype push`) that finds its header absent inserts it after the last present header line, the same rule for every
verb; a header already present keeps its line and position.

The ledger's `**Step:**` line names the chain step a command has started and not yet completed: the open step
(ADR 0140, ADR 0147). `step set <name>` writes it, `step clear` removes it, and `step block` records a stop. `<name>` is
one of `plan`, `implement`, `review`, `document`, `submit`, `ship`, `verify-ship`, or `wrap-up`. A
stage write to a new value completes the open step and appends a `step` record with `op` `clear`, and a same-value
stage write leaves it. `step set` appends a record on every call, so a repeated step is a new start. `step set
--session <id>` also names that session as the run lock's holder once `claude agents --json` lists it, and every other
`step set`, `step clear`, `step block`, and stage move strips the holder (INV-0244, ADR 0329). `step clear` and a stage
move then leave the line `last=<session id>`, the id taken from `CLAUDE_CODE_SESSION_ID`. `step set` and `step block`
remove it (ADR 0374). A suite that compares a lock's bytes sets or unsets that variable for the call. `step block` takes no
argument and leaves the ledger as it is. It appends a record naming the step when a step is open and appends nothing
otherwise. A `planned` re-init keeps the open step. Each chain skill writes and clears its own step (ADR 0140).

`publish` and `adopt` (ADR 0042) mirror the ledger to the scope anchor's **published snapshot**, and
neither performs store I/O: slice-store I/O stays in-agent (ADR 0022). `publish --root <run-root>`
reads the anchor body on stdin and prints the whole new body, with the ledger as its one run-state section (ADR 0356). It
refuses, printing no body, where the anchor shows a plan revision, or a step of one, that the ledger lacks. It also refuses
where the anchor shows another plan of the standing revision and this machine holds no record of it. An aborted revision the anchor
shows stays in the printed history. A run state in the body that is damaged or belongs to another branch counts as none. A section
heading that stands twice makes `publish` refuse. In a Markdown body the section is the `## Run state` heading, then the ledger. The
ledger loses its `# Ledger — <slug>` title line. Every other byte stays, between a `<!-- scope-run-state -->` line and a
`<!-- /scope-run-state -->` line. `adopt --root <run-root>`
reads a whole anchor body on stdin, takes the payload between those two markers, reconstructs the title
from the payload's own `**Branch:**` line, validates the result against the same schema (`Stage` against
the known set, every table row's 7 columns), and writes `<run-root>/ledger.md`. It refuses a payload whose tier record is damaged, or whose
`**Built at lite:**` line names an id the slice table lacks (ADR 0375). An `unjudged` record passes.
`adopt` reads the anchor body alone: it moves nothing the run root holds, and it records the trace's record
count in the run digest as `adopted` (**An adopted run**, above). It writes `<run-root>/fetch-pending`, except for a `shipped` run. The ledger is its
last write. For a `shipped` run it then removes a leftover `fetch-pending`. A `trace.jsonl` that cannot be read refuses before anything is written.

`published [--component <name>]` prints `stage: …`, `step: …`, and `anchor: …` of the run state an anchor body on stdin
holds. It prints `none` where the body holds none, and refuses a damaged one. It needs no run root and writes nothing.
`publish --history-file <path>` names a second anchor body, whose aborted revisions join the printed history and whose newer
plan refuses the publish. `/superdev:plan` uses it for the epic a revision creates.

**An ADF anchor body** (ADR 0368, INV-0287) goes into every verb that reads or writes the run state in the place of a Markdown
one. `anchorBody` of `plugin/lib/run-state.js` gives both forms one interface, and `readAnchorBody` also names other
repositories' sections on stderr where the repository's own one is absent. `plugin/lib/adf-run-state.js` finds and replaces
the own section. `--component` on a Markdown body is refused, except by `dod-sync`, and by `dod-line` with `--tag-file`,
where it names the owner of a criterion. A JSON object, array, or `null` that is no ADF document is refused. So is a text
that begins as a JSON object and does not parse (`adfOrMarkdown` of `plugin/lib/adf-paragraph.js`). Where the repository's own section is absent from a document, the
verb names on stderr a run-state block at the root that no run-state section owns. `tests/scope-publish-adopt.test.js` and
`tests/scope-follow.test.js` hold the cases.

The payload's boundary is marked, never inferred. In a Markdown body, `adopt` disregards every heading. The
markers alone bound the payload, so a bare or fenced `#`-led line inside it, an unrelated markdown table
in a later section, or prose reusing `**Degraded:**`/`**Unresolved:**`/`**Deferred:**` elsewhere on the
anchor plays no part in the extraction and triggers no refusal. `lib/md-sections.js`'s `merge()` still finds and
replaces the `## Run state` section by that heading, unchanged: the markers sit inside the section that
heading bounds, so the section merge and the payload boundary answer different questions. Two fix cycles
on the previous, heading-inferred boundary moved the failure between a stray heading silently truncating
the payload and a false refusal on ordinary anchor content reusing ledger vocabulary — a truncated ledger
is itself a well-formed ledger, so no heuristic over the payload's shape, or over what follows it,
separated the two cases (ADR 0042).

The marker scan itself `require`s `lib/md-sections.js`'s `maskFencedLines` — the same function
`extractSection()` uses — rather than growing a second copy (ADR 0022's second-reader lesson). An HTML
comment renders invisibly, so a fence is the only way to *show* the marker syntax to a human at all
(documentation, an issue comment quoting a snapshot), and a shown marker is neither mistaken for the real
payload boundary nor counted toward the duplicate-opening-marker refusal. A body whose only marker pair
sits inside a fence therefore reads as carrying no real marker at all and refuses, rather than adopting
the fenced example as live state. An unterminated fence in the body refuses outright, the same posture
`extractSection()`/`merge()` already take, rather than guess where it would have closed and risk masking
a real marker past it. `adopt` refuses, writing nothing, when the opening marker is absent, when it
appears more than once (which payload to adopt cannot be resolved), when the closing marker is absent,
or when the closing marker precedes the opening one. It also refuses when the payload carries no
`**Branch:**` line (the heading cannot be reconstructed without it), when it carries no `**Stage:**` line (the
adopted ledger could never move its stage), when the run root's directory name
does not match the Branch line's slug, or when a ledger already exists at that root.

`status` also reports every scope's **staged knowledge-base pages** under `.superdev/kb-pending/`
(ADR 0023): a `pending publish` note per scope that counts only Staged pages, a `non-page files` note naming each
`.md` entry that is no Staged page, a scope with no run root as a row whose stage reads `no ledger`, a
non-`.md` file staged and ignored, and a `.md` file staged directly under `.superdev/kb-pending`
outside any scope directory. Each is a page `/superdev:publish-kb` would otherwise silently miss. A `plan revision` note names the
start of a standing plan revision and what finishes it.

The stage machine's transition rules are enforced in its code, not in prose, and
`scope.js` detects any other write path after the fact (`### Run digest` above). `tests/scope-ledger.test.js` carries the retired
drift assertions along with scope.js's own behavior: the stage machine, the ledger schema and header
lines, a pre-CLI ledger parsing unchanged, and the scope-slug charset staying equal across `scope.js`
and `references/scope-mode.md`. A further pin, a shared function instead of a shared module, asserts, in `tests/scope-publish-adopt.test.js`, that `lib/run-state.js` and `lib/dod-line.js` still require
`maskFencedLines` from `md-sections.js` and declare no private function of that name, so a reintroduced
private copy of the masking rule fails this instead of only being caught by chance, on whichever
fixture happens to exercise the drift.

### kb-patch.js, the knowledge-base section merge (ADR 0027)

`kb-patch.js` is the deterministic half of a staged page's `action: patch`. It reads a live
knowledge-base page and a staged page carrying **one section**, prints the merged markdown on
stdout, and writes nothing. `/superdev:publish-kb` runs the same `merge()` in process through `publish-kb.js`, and `scope.js publish`
runs it on the `## Run state` section of a Markdown anchor body.
`agents/doc-writer.md` stages the section and writes to no backend (ADR 0023). The merge lives
in code rather than in the command's prose so that a reader-facing page is not edited by a model
reading it. Its rules (`maskFencedLines`, `merge`, `headingKeyOf`) live in `plugin/lib/md-sections.js`, and `kb-patch.js` is their CLI.
It takes exactly two page paths. `--help` or `-h` anywhere prints its usage on stdout and exits 0, reading no page.
A missing page path, a third argument, or another flag-shaped argument refuses with the usage on stderr, exits 1, and prints no merge.
A page path that starts with `-` is passed as `./-x.md`.

The staged section names itself by the **first ATX heading in its body**, spanning to the next
heading of the same or higher level, so a sub-heading belongs to the section and a sibling ends it.
A heading may carry up to 3 leading spaces. That is CommonMark's own limit, because a fourth space, or
a leading tab, makes the line an indented code block instead. An indented live section is therefore
still recognised as a boundary and is never swallowed into the section ahead of it. The comparison that
finds the live section to replace requires a line to clear that same up-to-3-space gate before it counts
as a candidate at all. It then compares the line by a key that folds three surface spellings of one
heading into a single form: trailing whitespace, a closed-ATX form (`## A ##`), and the gap between the
`#` marker and its text (one space, several, or a tab). The key reads a staged heading as always
column-0, so a live target indented up to 3 spaces still matches instead of missing and appending a
duplicate. A 4-space or tab-indented line that merely *shows* the heading text in a code block never
matches, no matter how it reads once trimmed. Setext headings are unsupported as a section marker: one
notation is what makes "does the
live page carry this heading" a string comparison instead of a parse, and a staged body using one has
no ATX heading and refuses. A *live* page is never validated that way, so the merge separately refuses
when a setext underline falls inside the live region about to be dropped, rather than silently
swallowing that section into the replaced one. `extractSection()` applies the identical `hasSetextHeading()`
check to the **staged** body's own section, refusing there too, rather than accept a shape it merges
cleanly today and then refuses to ever patch again. That failure belongs on the staged file, which
a doc pass re-runs, not on the live page it would otherwise strand. Heading detection runs on fence-masked lines, by
`md-sections.js`'s `fenceOpener` and `fenceCloses`. `scripts/drift/lib.js`'s `maskFences` reads through the same rule, so a
`#` or `~~~` shown *inside* a fenced code example is never read as a heading, in the staged body, in the
live section being replaced, or by the duplicate-heading scan. An unterminated fence in either input
refuses instead of guessing where it would have closed, because it would otherwise mask every line
after it and hide real headings. The live page carrying that exact heading line has its section
replaced. A page without it gains the section at the end. Sorting is deliberately absent, because where
a new section belongs is editorial, and appending is correct for the ascending-number case
(`ADR summaries`) that motivated the ADR. Appending onto a live page whose trailing blank lines vary
collapses them to exactly one before the new section. That is harmless, since a blank-line run carries
no content.

The merge is **idempotent**: applying the same patch to its own output changes nothing, which is
what makes it safe under `/superdev:publish-kb`'s retry of a staged page whose call failed. It
refuses, nonzero and with a one-line stderr reason, in five cases. A staged body with no heading. A
staged body carrying content before its first heading, or more than one section, where a patch stages
exactly one. A live page carrying the heading more than once, because which section to replace cannot
be resolved, which is the same reason `/superdev:publish-kb` refuses two staged files of one
title that name one section heading. An unterminated fenced code block in either input. A setext underline inside the live region a
replace would drop, or inside the section the staged body itself stages. A CRLF live or staged page
merges exactly as an LF one does, the way `scope.js` reads a CRLF ledger.

Removing a single section is out of scope: `patch` replaces or appends, and `delete` still removes a
whole page (ADR 0027, Consequences).

`kb-patch.js` re-exports `merge` from `md-sections.js`. `lib/kb-apply.js`
requires `maskFencedLines` and `headingKeyOf` from `md-sections.js`, and detects two sibling staged
files naming the identical section heading before either one applies, rather than growing a second
copy of the key logic.

### md-to-storage.js, the Confluence storage conversion (ADR 0109)

`plugin/lib/md-to-storage.js` exports `toStorage(markdown)`, and has no CLI and no dependency. It is line-based, not
CommonMark. It covers ATX headings, paragraphs, hard breaks, nested lists, GFM tables, fenced code, block
quotes, rules, links, autolinks, images, and inline formatting, where emphasis wraps a whole link. A link or image
destination is `http:`, `https:`, `mailto:`, or scheme-less, and any other scheme renders the link text
alone. It escapes raw HTML and self-closes void
elements, so its output is well-formed XML for any input. Setext headings, indented code, reference links
and HTML blocks render as plain paragraphs. `tests/md-to-storage.test.js` checks each construct and runs a
tag-balance check on every output.

### publish-kb.js, the backend-independent knowledge-base publish (ADR 0069)

`skills/publish-kb/SKILL.md` invokes `publish-kb.js` and relays its
report, and keeps no publishing mechanics of its own. It resolves the main checkout from any current
directory, a scopetree or a submodule included, through `mainWorkTree` from `plugin/lib/main-work-tree.js`
(`lib/kb-staging.js`). `publish-kb.js` is the CLI: it reads the arguments, wires the `lib/kb-*.js` modules together, and prints the report.
`kb-staging.js` holds the staging root and scope selection, `kb-backend-config.js` the backend classification and command templates (`parseBullet` reads the `Body format` and `Hierarchy` bullets),
`kb-frontmatter.js` the one frontmatter splitter, `kb-staged-page.js` the staged-page parse, the `created-by-publish` marker, and the `live-hash` rewrite (`restageLiveHash`), `kb-backend.js` the template runner and the
`upsert`, `delete`, and `patch` of one page, `kb-apply.js` the per-file application by title group, `kb-parent-link.js` the parent-link
edit under `- **Hierarchy:** links`, `kb-gate.js` the publish gate, `kb-merge-stamp.js` the Merge stamp's write, read, and removal once publish clears the last page, `kb-staleness.js` the staleness check against the stamp,
`kb-read.js` the `--read` entry, and `kb-report.js` the report (**Outside text**, above). They take `SLUG_RE`, `STAGES`, and `readLedgerHeader` from `plugin/lib/ledger.js`
and `fail` from `plugin/lib/refusal.js`, and carry no copy of any of them.
This is what makes `.superdev/kb-pending/` resolve against the repository root, not one level too
deep, from inside `.superdev/scopes/<scope>/scopetree`. `--scope <slug>` selects which pending scope to
publish. Left out, the script publishes the one pending scope there is. It refuses when there is more
than one pending scope or none, and names every pending scope with its staged-page count on refusal.
`--help` or `-h` anywhere among the arguments prints the usage and exits 0 before any repository or backend is read.
As the value of `--read` or `--scope` it is data, and so is any other flag's name there: `--scope --read` selects the scope `--read`, which the scope-slug check refuses. Before `run()` reads the repository, it refuses every argument it does not take.
These are an unknown flag, a stray word, and `--read` or `--scope` with no value. The refusal names the
argument, appends the usage, and exits 1. `--scope=x` is such an unknown argument.

It classifies `docs/agents/knowledge-base.md`'s `- **Backend:**` bullet. A `local` or `none` value
publishes nothing, since a local backend keeps its pages as repository files (ADR 0023). A remote
backend with no `## Commands` section refuses and names `/superdev:setup`. A remote backend that
carries one parses its five `### <verb>` subsections, `find`, `read`, `create`, `update`, and
`delete`, by heading name, never by position. A fenced block inserted or removed elsewhere therefore
never shifts which template a later verb reads. A fence that opens and never closes, anywhere in the document, refuses with `docs/agents/knowledge-base.md has an unterminated fenced code block`. A tilde fence or a longer opener reads through `md-sections.js`'s fence rule like every other Markdown reader. Each template runs under `sh -c`, `sh` resolved from PATH (ADR 0150). Every value
passes to it as one JSON file named by `$1`, never interpolated into the command string. The file holds the call's values, the
`find` result's fields under `found`, and the `knowledge-base` section of the operator configuration under `operator`. A title carrying
a quote, a `$`, a backtick, or a newline therefore reaches the backend unchanged and starts no shell of
its own.

Every template runs under a **30-second bound** (ADR 0130), applied at `runTemplate`'s own `spawnSync`
with `killSignal: 'SIGKILL'` — the same shape `judgeContainment` in `plugin/lib/containment.js` (the function `testContainment` delegates to) bounds its `git fetch`
with. The bound sits in the script rather than in the templates, so it covers an operator-written
template carrying no `curl --max-time` of its own. `knowledge-base.timeoutMs` of the operator configuration overrides it. `liveTemplates` in
`lib/kb-backend-config.js` reads the section and the bound once per publish and carries them on the `templates` object, so a
backend returning `timeout_ms` cannot rewrite the bound from the wire. A value that is not a whole number from 1 to 2147483647
reads as absent, never as "no bound" or "kill at once".

**A timeout stops the batch, and nothing else does.** `processStagedFiles` walks the title groups and
breaks on the first result carrying `timedOut`, reporting every remaining file as `untried` and leaving
all of them staged. A host that black-holes one call black-holes the next, so continuing would spend the
bound once per staged page and reproduce the hang the bound removes. `spawnFailure` is the single site
that tells a timeout from any other `res.error`: a `maxBuffer` overflow and a shell that will not start
say nothing about the host, so each still fails only its own page.

`find`'s exit code is the contract the other four verbs rest on (ADR 0069's table). Exit `0` with a
JSON object on stdout means `found`, and each key in that object reaches the later verbs under `found` in their values file. Exit `3` means `absent`, the only verdict that may create a page. Any
other exit means `unknown`, which leaves the page staged instead of guessing. `action: upsert` finds,
then creates or updates. `action: delete` finds, then deletes, or reports `already-absent` when `find`
already answers `absent`. `action: patch` requires a `read` template, since a backend declaring none
leaves every `patch` page staged. It also refuses, leaving the page staged with the reason reported per
page, when `classifyBackend` resolves a `- **Body format:**` configuration bullet that names anything
other than markdown (absent means markdown): `kb-patch.js` merges by matching markdown ATX headings, and
a page stored as something else (Confluence's `storage` XHTML) would otherwise take an unrendered
markdown section appended to it on every publish (ADR 0027). Otherwise, `patch` reads the live body,
merges the staged section into it through `lib/md-sections.js`'s `merge()`, and creates or updates with
the merged result. A `read` call that returns no body for a title `find` did list counts as a read
failure, never as an empty live page. It therefore never wipes an aggregate page's other sections (ADR
0027, 0069).

**A `storage` body format converts the whole page before `create` and `update`** (ADR 0109).
`processFile` hands the upsert's temp body file `lib/md-to-storage.js`'s `toStorage()` output when
`templates.bodyFormat` is `storage`. Every other body format receives the staged body byte-identical
(INV-0109). A staged page's optional `parent:` names the title of the page it belongs under. A backend nests
or links, by the `- **Hierarchy:**` bullet of `docs/agents/knowledge-base.md` (ADR 0168). `classifyBackend`
reads the bullet through `parseHierarchy`, a wrapper over `parseBullet`, and an absent bullet means nesting.

**Nesting (the default).** `resolveParent` looks the parent title up through `find` on the create path
only, and passes the id as `parentId`. An `absent` or `unknown` parent leaves the page
staged, with the parent named in the reason. A `create` template that never mentions
`parentId` leaves a parented page staged with a reason naming the fix, and resolves and
creates nothing. `parentsFirst` orders the title groups by their depth in the batch's own parent chain,
so a parent staged in the same batch is created before its children.

**Links (`- **Hierarchy:** links`).** The wiki nests no pages, so a child is reachable only when a list
item in its parent's body links it. `nestingParent` withholds `parent:` from `resolveParent`, and
`parentId` is never set. A staged page that names a `parent` also carries `parent-section`
(the text of one ATX heading in the parent) and `parent-link` (one list-item line whose link text is the
page's title). `parentLinkRefusal` refuses a page that names itself, lacks either key, carries a
multi-line or non-list-item `parent-link`, or whose link text does not equal the title. The link text, an
inline link's target, and a wiki link's alias are each read up to a 1000-character cap, so a line of
unclosed brackets scans in linear time and a longer title or target never matches. A `parent-link` whose
target holds `{sub_url}` takes the value `find` returns for the page in its optional `sub_url` key. A `find` result whose optional `type` key reads
`folder` marks a container: `kb-backend.js` refuses an upsert or delete for it, naming the folder (ADR 0069). The
value must stay in the URL-safe character set (`fillLinkTarget(parsed, templates, fields)`, an export of
`kb-parent-link.js`), and the fill runs only once the live
parent lacks the link. A page that landed with no `find` fields on hand gets a fresh bounded `find`.

`editParent` reads the live parent through `find` and `read`, applies a one-line edit, and writes the
result through `update` under the parent's own title (INV-0164). Every other byte of the parent stays as
read, line endings included. `preflight` in `kb-apply.js` refuses a parented page under `links` whose body format is not
markdown (`markdownRefusal`) before any backend call, a delete included. A markdown link line
cannot be written into or removed from `storage` XHTML. The page is never sent, and the report reads
`not linked` or `not unlinked`.

- **Add.** `addParentLink` inserts the `parent-link` line after the last top-level list item of the named
  ATX section's own content, ahead of any subsection heading. A top-level item is the section's first list
  item, or an item indented less than the content column of the top-level item above it. The line follows
  every line that item carries: a nested item, a continuation line, a lazy continuation line directly below
  the item's text, and fenced code to its closing fence, blank lines between them included. A tab expands to
  the next tab stop when `carriedEnd` reads an indent. It changes nothing when a list item outside fenced code anywhere
  in the parent already links the title, matched by link text and not by target spelling. That check reads an
  item's indent by column too (`listItemFlags`): an item at column 4 or deeper counts only inside a list run, where
  the nearest earlier non-blank line is an item or a continuation at column 2 or deeper, and after a paragraph it is
  indented code. A section whose own
  content holds no list item takes the link as its first list item, one blank line below the heading. One blank line
  follows the link when the next line is not blank. A missing or repeated heading, or an unclosed fence,
  refuses the edit.
- **Delete.** `removeParentLink` removes the first list item in the named section whose single link has
  the title as its text. An item that carries a nested item, a continuation line, a lazy continuation
  line, or fenced code is kept and reported. Every other reference to the title, whether an inline link
  elsewhere, a reference link, or a wiki link, stays and is reported kept. When it removes the only list
  item of the section's own content, nested items counted, one blank line below the heading, it also
  removes that blank line, and leaves the blank line the add wrote below the link above a following paragraph. It
  removes the line end an add appended to a heading that was the unterminated last line too. A delete whose parent `find`
  answers `absent`, or whose parent body is empty, writes nothing.

A page is reported published only once its link holds (INV-0170). A page that landed and whose link did
not is reported `not linked: <title> — <reason> — fix: <fix>`. A delete whose unlink did not land is
reported `not unlinked: <title> — <reason> — fix: <fix>`. Each report keeps the staged file, so the next
run retries the link. An `upsert` that landed but was not linked rewrites the staged file's `live-hash` to the body
the run sent (`restageLiveHash`, called by `settle`), so the retry's guard does not refuse the page for the run's own write.
Each other reference to a deleted page prints `link kept in parent "<parent>": <line>`. A timeout in the
parent edit stops the batch, as every other bounded call does (ADR 0130).

Two or more staged files sharing one title are the aggregate-page case, since a `patch` filename is
`<title-slug>--<section-slug>.md` and an outline entry's sections arrive as sibling files.
`processTitleGroup` applies each file in turn, re-reading the live page as it then stands, so the
second file's merge sees the first file's own section already landed. It leaves both files staged and
unresolved when two siblings name the identical section heading. A group where not every file carries
`action: patch` is ambiguous, and nothing in it publishes. A staged file's backend call landing is
what deletes it. A call that fails leaves the file staged, so the next run retries exactly what did
not make it. A malformed file (no frontmatter, no title, or an unknown action) is reported and left
untouched. A timeout on one sibling stops the rest of that group untried, the same stop the outer
batch loop applies between groups (ADR 0130, time-bound). A host that black-holes one call
black-holes the next, regardless of which loop is calling it.

`--read <title>` is a read-only entry (ADR 0094, INV-0091), invoked directly rather than through
`run()`'s scope-and-staging path: it resolves the backend the same way, then runs `find` and `read`
under the same bound as every other call, and never writes to it or moves a staged file. It prints
`{"title","exists","body","hash"}` as one JSON object on stdout — `hash` the sha256 of `read`'s
stdout, normalised for CRLF and a trailing newline, so two reads of an unchanged page agree — and a
page `find` does not find prints `exists: false` and exits 0, never as a refusal. A backend
declaring no `read` template, a failed call, or an exhausted bound each refuse with a one-line
reason, the same shape `main()`'s `isRefusal` catch already gives every other refusal. A refusal caused by the
configuration exits 3 and every other refusal exits 1; `kb-read.js` owns that split.

A staged `upsert`'s frontmatter may carry the `live-hash` key: the hash of the live body the page
was staged against. Before an `upsert` replaces a page `find` reports as already existing,
`publishUpsert` checks that recorded hash against a fresh `read` of the live page (`checkLiveHash`)
and refuses — leaving the page staged, with the refusal reported per page exactly like any other
`left-staged` reason — when the recorded hash differs from the live one, or when the staged page
carries no recorded hash at all: a writer that never read the live page has nothing to check an
overwrite against, so it is refused precisely like a mismatch, never treated as leave-it-blank means
overwrite-it-blind. A backend with no `read` template refuses the same way, since the check cannot
run at all. `action: delete` and `action: patch` are untouched by the guard.

Before a hashless `upsert` finds the page absent and sends `create`, `markStagedCreate` writes a
`created-by-publish: <ISO-8601 time>` line into the staged file's own frontmatter, ahead of the
`create` call — a call this same run then sends. The line takes the line ending of the file's opening
line, as `restageLiveHash`'s `live-hash` line does. Every other byte of the file stays as it was. A create killed after it lands leaves that marker
on the staged file that survives it, so a later run whose `find` locates the page reads the marker
and sends `update` directly (ADR 0130), never the hash guard and never a `read` call. A hashless
`upsert` `find` reports existing, carrying no marker, is refused exactly as before: only a page this
run itself just created skips the guard.

Before publishing, `kb-gate.js`'s `checkGate` reads the scope's run root and its ledger's `**Stage:**` line through
`lib/ledger.js`'s `readLedgerHeader`, the reader `hooks/scope-prune.js` uses (ADR 0278, INV-0207). It `lstat`s
`.superdev`, `.superdev/scopes`, and the run root in turn, and `stat`s through any symlink among them. An `lstat` that
answers ENOENT on one of them reads as a gone run root and publishes, as does a ledger at `shipped` or `closed`. A stage
below `shipped` refuses, naming the stage and `/superdev:ship <scope>`. A run root with no `ledger.md`, a ledger with no
`**Stage:**` line, or a stage outside the stage vocabulary refuses, naming what it read. `--allow-unmerged` overrides each
of these once the operator confirms, and the report then carries its `unmerged:` line. Any other failure to `lstat` or
`stat` one of the three paths, a symlink whose target is missing included, and any read error of the ledger other than
ENOENT, refuses naming the error, and `--allow-unmerged` does not override it. The gate runs no git command and reads no
`docs/agents/code-management.md`. `_adhoc`, the literal value
`/superdev:document` writes for a doc pass outside a live scope, skips the gate entirely. The report
a run prints never carries a page's body, only filenames, titles, and reasons.

After the gate, `kb-staleness.js`'s `checkStaleness` reads the scope's Merge stamp (`kb-merge-stamp.js`'s `readStamp`) and counts
`git rev-list <stamp>..<ref>`, `<ref>` being `refs/remotes/<remote>/<base>` where `scope.js config remote` names a remote and `refs/heads/<base>` otherwise
(`config base`, an absent base reading as `main`) (ADR 0302, INV-0219). A base with another configured remote's prefix names that
remote's tracking ref, and the fetch the stop names goes to that remote. A staging directory with no stamp takes no check. Any commit
past the stamp stops the run before any backend call with every page kept, listing up to ten commits (short sha and subject through
`printable`) and a count of the rest. An unreadable stamp, a stamp that is no full hex sha (it reaches git as no argument), a
stamp commit or comparison ref the checkout lacks, a refused `config` read, a failed `git rev-list` or `git show`, and a git read a signal ended (named by its signal, never read as an absence) each stop the run as
"could not check". The stops for a missing stamp commit and a missing comparison ref alone name the fetch (`git fetch <remote> refs/heads/<base>`), and only where a remote is configured. Each message names the remote as `shownRemote` prints it, and the remote and base pass through `visible`. `--allow-stale` lifts both stops.

The module guards its CLI entry with `require.main === module`. It exports `resolveMainCheckout`, `classifyBackend`,
`parseCommandsTemplates`, `parseStagedPage`, `runFind`, `addParentLink`,
`removeParentLink`,
`hashBody`, and `run`, and `timeoutMs`. Every export but `run` comes from the module that holds it. The suites exercise the CLI through its exported
`run()`, the way the `tests/scope-*.test.js` suites exercise `scope.js`'s own CLI verbs (ADR 0059), and split by topic over `tests/publish-kb-setup.js`
(ADR 0151): `publish-kb` (the pure readers and the pin that the publish code keeps no copy of what `lib/` owns), `publish-kb-scope` (backend
configuration refusals and scope selection), `publish-kb-publish` (`upsert` and `delete` end to end), `publish-kb-patch`, `publish-kb-guard` (the live-hash
guard, the storage body, and `parent:`), `publish-kb-parent-link-<topic>` (the parent link under `- **Hierarchy:** links`: add, delete, hang-add, hang-delete, placeholder, pure, and refused;
`pure` calls `addParentLink` and `removeParentLink` directly to pin the link-line readers), `publish-kb-gate` (the publish gate), `kb-staleness` (the staleness stop, through the same `run()`), `publish-kb-read`, `publish-kb-timeout`, `publish-kb-hardening`, `publish-kb-html-body`, `publish-kb-values`, `publish-kb-write-failed`, `publish-kb-confluence` (the Confluence seed's templates), and `publish-kb-templates` (the backend templates this repository ships).

### sketch-render.js, the design sketch renderer (ADR 0324, ADR 0319)

`node plugin/scripts/sketch-render.js [--final] <source-dir>` turns a design sketch's source directory into the page the
operator opens (INV-0054, INV-0248). `<source-dir>` is `.superdev/design/src/<name>/`, absolute or relative, a Git Bash
drive path normalized first (`lib/drive-path.js`, ADR 0150), and `<name>` a slug `lib/ledger.js` accepts. The page is
`.superdev/design/<name>.html`: the `src` segment removed, `.superdev/design/` created when absent. The page is written
atomically (`lib/atomic-write.js`).

- **Forming and final.** A forming render carries `<meta http-equiv="refresh" content="5">` and, on a refusal, leaves
  the last good page in place. `--final` is the approval render: no refresh tag, a refusal for an unverified mark or an
  open question, and the page removed on any refusal.
- **Exit codes.** 0 on a written page. 1 on a render refusal, one stderr line
  `sketch-render: refused: <fragment>[:<line>]: <reason>`. 2 on a mistaken call, one stderr line
  `sketch-render: mistaken call: …`: no argument, an extra argument, any other argument starting with `-`, a source that
  is not a readable directory directly inside a `.superdev/design/src/` folder, and a directory name that is no slug.
  `--help` or `-h` anywhere prints the usage on stdout and exits 0, reading nothing (INV-0205).
- **The source** (`lib/sketch-source.js`). The directory holds `header`, `before.mmd`, `after.mmd`, `decisions/<n>`,
  `components/<name>`, `mockups/<name>.html`, and `question/`. Dotfiles and editor backups are ignored, and a symbolic
  link or an entry of the wrong kind refuses. A card fragment is `<field>: <text>` lines over its kind's closed field set
  (header: `problem`, `solution`, `win`; decision: `decision`, `why`, `instead of`, `adr`, `supersedes`; component:
  `kind`, `name`, `why`, `now`, `after`, `shapes`; question: `question`, `screen`). An unknown, empty, or repeated
  single field, and a missing required field, refuse with the line. Diagram text is plain text with no entity decoding,
  and Mermaid's `#lt;` and `#gt;` apply to labels.
- **Whole-source refusal** (`lib/sketch-scan.js`). Every fragment passes it before parsing. It refuses:
  - a `<script` tag in any case, a `<style>` element, and a `style` attribute;
  - an `on<letters>` attribute;
  - a `javascript:` attribute value, character references decoded;
  - a URL-bearing attribute (`href`, `xlink:href`, `src`, and the like) holding anything but a `#fragment`;
  - an attribute that loads or embeds a resource whatever it holds (`srcdoc`, `srcset`, `data`, `poster`, `action`,
    `formaction`);
  - a `<meta http-equiv>`;
  - CSS in an SVG paint attribute holding `url(` or `src(` with anything but a `#fragment`, `image-set(`, `@import`, or
    a backslash outside a quoted string;
  - a `<![CDATA[` section;
  - a `<pre>` whose class names `mermaid` in any form but exactly `<pre class="mermaid">`.

  The scan tokenizes the source as a browser does, so text between tags that mentions an address renders as written.
  A comment ends at its first `-->` or `--!>`, and `<!-->` and `<!--->` are empty. `<!`, `<?`, and `</` before a
  non-letter run to the first `>`. A quoted value ends at its quote. The text of `title`, `textarea`, `xmp`,
  `iframe`, `noembed`, `noframes`, and `noscript` is read as raw text up to its end tag, in any case, and also as
  markup bounded by that end tag. `plaintext` has no end tag, so its text runs to the end of the source.
- **Presentation is the renderer's** (`lib/sketch-style.js`). It owns the stylesheet the page inlines and the four
  marks `add`, `chg`, `del`, and `unverified` with their diagram colors. No fragment defines either.
- **Wireframes** (`lib/sketch-wireframe.js`). A mockup holds only `div`, `span`, `p`, `ul`, and `li`, takes no attribute
  but `class`, and takes class names from `wf-screen`, `wf-box`, `wf-text`, `wf-button`, `wf-input`, `wf-image`, and
  `wf-list`. Text keeps `&amp;`, `&lt;`, `&gt;`, and `&quot;` and refuses any other `&`. A `p` holds only text and
  `span`, a `ul` only `li`, and an `li` sits in a `ul`. The markup that passes is inserted as written.
- **The flowchart subset** (`lib/sketch-flowchart.js`). The first line is `flowchart TB`. The fragment then holds only
  these forms:
  - rectangle nodes `A[Label]` and `A["Label (with) punctuation"]`, on their own line or as either endpoint of an
    edge;
  - edges `A --> B` and `A -->|verb| B`, one per line;
  - `classDef <name> <style>`, the style `fill:` and `stroke:` a `#` hex color of 3 or 6 digits and
    `stroke-width:<n>px`, comma-separated with one optional trailing `;`, and never a name that is one of the
    renderer's marks;
  - `class <id>[,<id>…] <name>`, naming a mark or a defined classDef;
  - `%%` comments and blank lines, with any indentation.

  A node named only in an edge takes its id as its label. Every other node shape and edge form refuses, as do a
  chained edge, `subgraph`, `style`, `linkStyle`, `click`, one id declared with two labels, a `class` naming an
  unknown node or classDef, and an empty label.
- **The sequence subset** (`lib/sketch-sequence.js`). The first line is `sequenceDiagram`. The fragment then holds only
  these forms:
  - `participant A` and `participant A as Label`;
  - messages `A->>B: text`, a call, and `A-->>B: text`, a reply;
  - `rect rgb(<r>,<g>,<b>)` … `end` bands, each value an integer 0 to 255;
  - `%%` comments and blank lines, with any indentation.

  A participant first named in a message joins in order of first appearance, and a self-message renders. `Note`,
  `loop`, `alt`, `opt`, `par`, `autonumber`, `activate`, `actor`, every other arrow, a nested `rect`, a `rect`
  without `end`, an `end` without `rect`, a `rect` color outside the grammar, and a diagram with no message refuse.
- **Cards** (`lib/sketch-cards.js`). Decisions sort by number, carry what they supersede and what supersedes them, and
  refuse a repeated number, a self-supersession, or a target that is no decision. A component's status and
  interactions are read from the before and after diagrams, never written.
- **Open questions** (`lib/sketch-question.js`). `question/` holds a `question` fragment and at least two options, all
  `.mmd` or all `.html`. A `.mmd` option is `flowchart TB` and then `+ <node or edge>` and `- <node or edge>` lines
  in the flowchart subset, matched to the after diagram by parse (a node by id, an edge by source, target, and label)
  and drawn as an overlay on it. An `.html` option is a wireframe for the question's `screen`. `node sketch-render.js
  settle <source-dir> <option>` renders with option `<letter>` applied, and only a render that passes writes the settled
  `after.mmd` or `mockups/<screen>.html`, removes `question/`, writes the forming page, and prints its path. A refusal
  leaves the source as it was.
- **Layout and drawing.** `lib/sketch-dagre.js` runs the vendored `vendor/dagre/dagre.min.js` through `node:vm` on
  first call, never at `require` (INV-0068), with ranks top to bottom. Each diagram becomes one `<svg>`.
  `lib/sketch-flowchart-svg.js` draws a flowchart: rectangles in their mark's fill, stroke, and stroke width (the
  unverified mark dashed), edge paths from dagre's points ending in an arrowhead, and edge labels on a white
  background. The viewBox bounds everything drawn, a self-loop included, and `width="100%"` with a `max-width` of the
  drawn width scales it to its column.
  `lib/sketch-sequence-svg.js` draws a sequence diagram with no layout library: participant boxes across the top with
  dashed lifelines, messages as horizontal arrows in source order with their text above, a call solid and a reply
  dashed, a self-message as a loop beside its lifeline, and each band as a filled `rgb()` rectangle behind the
  messages it wraps, across the participants they touch. Columns widen to fit each message text. `lib/sketch-svg.js`
  sets every label in a monospace font at 0.6 em per character, each `<text>` carrying `textLength` and
  `lengthAdjust="spacingAndGlyphs"`, and XML-escapes every text. Each `id` carries the diagram's ordinal.
- **All or nothing** (`lib/sketch-page.js`). Every diagram is parsed and drawn and every card derived before any text is
  produced. The page skeleton is the renderer's: the header text, the before and after diagrams, the mockups, the open
  question of a page still forming, then the decision and component cards, with the stylesheet inline. Every text from a fragment is HTML-escaped once, and an
  unchanged source renders to a byte-identical page.

`scope.js design name <text>` prints a free `draft-<slug>` name, adding `-2`, `-3` … while a page or source of that name
exists. `scope.js design move <from> <to>` moves the source directory and then the page to the feature's name in the
main working tree's `.superdev/design/`, replacing any already there, and refuses a `<to>` starting with `draft-` or
naming the same page as `<from>` (`lib/design-sketch.js`, `tests/design-sketch.test.js`).

The CLI exports nothing. `tests/sketch-render.test.js` runs it through its real argv on directories in a temporary
directory, and pins the vendored file's sha256.


### run-tests.js, the suite runner

`node scripts/run-tests.js` runs every suite under `tests/` and the tail; `package.json` carries no test script. It discovers the suites under `tests/` by
name: every `*.test.js` file directly in that directory, in name order, so a suite added to the tree runs
with no roster edit. The suites start longest first by the durations the last run recorded in
`node_modules/.cache/run-tests.json`, a suite with no recorded duration first of all, and in name order where no
record orders them. Each run merges what it measured into that file. A helper (`spawn-verdict.js`, `linear-time.js`), a shared setup file (`tests/*-setup.js`), and a subdirectory
(`tests/fixtures/`) are not suites. It runs each suite as `node --test-reporter=dot <suite>`. The flag comes before the suite
path, so the suite's own `process.argv` is unchanged. The mod suite, `claude plugin test mods/superdev-view`, follows
the suites, and the fixed tail follows it. The tail's steps are
`invariant-check.js --root .`, `drift-check.js --selftest`, `drift-check.js`, and `claude plugin validate ./plugin`. The tail steps and the mod suite
step run with no flag. Under the dot reporter a suite's `node:test` cases print one dot each, and a failing case prints
its name and its error. The steps, suites and tail alike, run
concurrently. The runner keeps as many going as `os.availableParallelism()` reports, each in its own process group.
A full run starts every suite, the mod suite, and every tail step on every call. It gets faster by running steps at the same time and
by cheaper setup, never by running fewer of them; `tests/run-tests.test.js` asserts that a full run starts them all.
It prints a step's output whole when that step ends, so the output of two steps never interleaves.

Every step that finishes prints one `run-tests: <label>: <ms> ms` line. `docs/agents/verification.md` names it as the
repository's timing command. The line measures the wall clock from the step's start to its end. Under concurrency that
span includes the time the step waited for a CPU that other steps held. A step's line in a full run is longer than its
time alone, and the lines add up to more than the run's wall clock. To rank suites by their own cost, time each alone:
`time node tests/<suite>.test.js`.

The first failing step ends every running step with its processes. The runner starts no further step, prints which
suite or tail command failed, and exits nonzero. Each step the runner ended prints one `run-tests: <label>: cancelled`
line, with no output and no timing line. A step that had already exited on its own prints its output and result as
usual. A SIGINT, SIGTERM, or SIGHUP, and a write error on stdout, end the running steps the same way. A child that was
killed, never started, or whose spawn threw counts as a failure (INV-0009).

The kill reaches each step's process group, so a descendant that starts a group of its own escapes it. On Windows a
negative pid names no process group, so no failure or signal ends a running step there. The run still exits nonzero
once every step ends (ADR 0150).

The suites carry a requirement the runner relies on: a suite builds each fixture repository once per process
(`templateOnce` in `tests/fixture-git.js`) and copies it per case (`copyFixture`), so no case rebuilds it. Measured
cost, including the machine and the Node build, is in `docs/agents/verification.md`: about 90 s for the full run on
Node v26.12.1. A `tests/` directory holding no suite prints
`no suite found` and exits nonzero.

`node scripts/run-tests.js --related <path>...` is the focused mode, the command under `## Complete selector` of
`docs/agents/verification.md`. The tail always runs. `selectSuites` picks the suites the repository-relative
paths reach, matching by name, so a deleted path maps like any other. A suite is reached when its own text
names the changed file (its basename, or its bare stem between path or quote delimiters), when the shipped
file its name pins (`plugin/hooks/<name>.js`, `plugin/lib/<name>.js`, `plugin/scripts/<name>.js`, or `scripts/<name>.js`) is the
changed file or requires it, or the suite file itself requires it, or when the path is the suite itself. A path under
`scripts/drift/` is the exception to the naming rule, because its basename and stem (`lib`, `checks`, `adr`) are
common path segments. Two kinds of suite reach it. The first requires it, directly, through its pinned file, or through
the modules the walk follows. Those modules are `plugin/lib/` files, `scripts/drift/` files, and non-suite files under
`tests/`. The second holds its full repository-relative path (`scripts/drift/lib.js`) in its text. A drift path no suite reaches selects no suite and never
every suite, because the drift selftest runs in the tail. A suite split off another
(`tests/scope-ledger.test.js`, with no `scope-ledger.js` entry point shipped) pins the file of the longest
`-`-delimited prefix of its name that pins one (`plugin/scripts/scope.js`), and an exact pin wins. A test helper reaches every suite that names
it. A basename more than one file of the tree carries (`AGENTS.md`, `hooks.json`; a nested checkout such as a linked
worktree under `.claude/worktrees/` does not count) names a file only through a directory part its path ends with: the
path text before the mention with `./` and `../` dropped, or the literal arguments before it in a `path.join` call. A
bare mention of such a basename names the file at the repository root. A `.md` path follows the same naming rule, because a suite may execute or pin a document,
with one narrowing: its basename counts only where it ends a string outside a comment, and only in a path anchored the
way a named directory is (below): a `./` or `../` string (`'../docs/x.md'`), or a literal argument of a join from
`__dirname`, a `./` or `../` literal, `path.dirname(...)`, or a variable the suite's text assigns one of those or a
`require.resolve` of a relative path (`const repo = path.join(path.dirname(scopePath), '..')`). A comment citation
(`// (AGENTS.md, ADR 0086)`), a sentence of fixture text, a bare relative string (`'docs/agents/verification.md'`), and a
join from any other value (`path.join(S3, 'docs', 'agents', 'verification.md')`) build no read of the repository's file (
`tests/publish-kb-templates.test.js` runs the templates of `docs/agents/knowledge-base.md`, `tests/scope-ledger.test.js` pins a
sentence of `plugin/references/scope-mode.md`). A `.md` path also reaches a suite whose text names a directory
holding it, because a suite that lists or scans a directory reads every document in it
(`tests/invariant-check.test.js` scans `plugin/`). A named directory
is a `./` or `../` path string that resolves from `tests/` to a directory of the repository, or the literal segments of
a `path.join` or `path.resolve` call. A call whose first argument is `__dirname` or a `./` or `../` literal is anchored at
`tests/`. A bare relative literal (`'docs/agents'`, `path.join('docs', 'agents')`) names nothing, because suites build
their fixture trees from such paths. A suite that scans a repository directory through a bare cwd-relative literal
is therefore missed, so a suite names a repository directory from `__dirname` or with `../`. A call whose leading
directory is `path.dirname(<name>)`, where the suite's own text assigns `<name>` a `require.resolve` of a relative path
(`const hookPath = require.resolve('../plugin/hooks/steer.js')`), is anchored at that path's directory. Any
other `path.dirname(...)` names its literal tail, which matches that tail at any depth, so
it may select a suite for a directory the suite does not scan and never misses one it does. A call whose leading
directory is any other computed value (a variable, `os.tmpdir()`) builds a path in a fixture tree and names nothing. A directory built from
computed expressions with no literal segment names nothing. The directory rule never applies to a code path. A `.md` path no
suite names, directly or by directory, reaches no suite. A code path no rule places runs every suite, with two exceptions. A deleted code path that no suite names reaches no
suite. The repository-root release tooling (`release.config.cjs`, `package.json`, `bun.lock`, the `RELEASE_TOOLING` list)
reaches only the suites that name it, because semantic-release and Bun read it and no suite's code under test does. An empty list runs the tail alone and exits 0. A path under
`mods/superdev-view/` places itself: it adds `claude plugin test mods/superdev-view` before the tail, and runs no
other suite unless one names it. A `--related` run with no path under `mods/superdev-view/` runs no mod suite. The
`require` scan is a regex over relative `require` calls, wherever the call sits. It follows the edges from the
suite file and from its pinned file, and continues through a module under `plugin/lib/` or `scripts/drift/`, or a shared setup file under
`tests/` (a cycle ends the walk). It stops at any other file, a hook or script having a suite of its own. A `--related` run is never a full suite
(INV-0017).

The runner accepts three forms: no argument (the full run), `--related` as the first argument followed by paths
(the `--related` run), and `-h` or `--help` (the usage on stdout, exit 0). `-h` or `--help` anywhere among the arguments
asks for help, ahead of any refusal. Every other argument is refused: an unknown flag (`--relatd`, `--related=a.js`), a
word before `--related`, and after it a dash-led word (a second `--related`, `-`, `--`) or an empty path. A dash-led
path therefore cannot be passed, and no `--` separator exists. A refusal prints `run-tests: unknown argument: <arg>`
and the usage on stderr, and exits 2. An empty argument is named `(empty argument)`.

`--related` takes repository-relative file paths. A backslash separator reads as a forward slash on every host (ADR
0150), so `plugin\lib\x.js` selects what `plugin/lib/x.js` selects. A path that does not exist maps like a deleted
file.

The runner refuses three kinds of path. The first is an absolute path in any spelling: POSIX `/…`, a Windows drive
`C:\…` or `C:/…`, a Git Bash drive `/c/…`, or a network share `\\host\…`. The second is a path that leads outside the
repository, such as `../x.js`. The third is a path naming an existing folder, which includes `.` and a symlink to a
folder. One such path refuses the whole call.

The refusal prints `run-tests: --related takes repository-relative file paths: <arg> (<reason>)`. `<reason>` is
`absolute`, `outside the repository`, or `a folder`. The usage follows on stderr, and the exit code is 2. Help and a
refusal start no step and write no recorded durations.

Its suite is `tests/run-tests.test.js`, which calls `discoverSuites`, `selectSuites`, `parseArgs`, and
`runAll` against throwaway trees it removes at the end. It drives the CLI end to end from a copy of the runner in a
throwaway tree, never against this repository. Its selection cases also read this repository's own tree and name suites
that must be selected. The
tail is exported as `TAIL`, so a suite reads it instead of matching the runner's source text.

### invariant-check.js, the invariant register validator (ADR 0093)

`node scripts/invariant-check.js --root <dir>` validates `<dir>/docs/invariants.md`. `node scripts/run-tests.js` runs
it with `--root .`. The maintainer also runs it by hand against another repository's register, so it
takes the root as an argument rather than reading its own checkout. It prints one line per
failure, `<id>: <field>: <reason>`, then a summary, and exits 1 on any failure. A root with no register
file at all exits 0 and says so; a register file that exists but parses to zero entries — an empty
file, a file whose encoding reads as garbage (a UTF-16LE file, since the CLI never sniffs an encoding),
or one whose every heading is blockquoted or indented — fails instead, as `(register): id: no
\`### INV-NNNN\` entry found`, rather than passing as "0 entries hold". `--help` or `-h` prints the usage on
stdout and exits 0, checking nothing. As `--root`'s value it is a root, so `--root -h` is refused like any root that is
no directory. A missing or non-directory `--root`, or any argument other than `--root <dir>`, exits 2 with the usage
on stderr and checks nothing.

It checks these kinds of rule:

- **Format.** `Class`, `Concepts`, `Statement` and `Breaks` are present. `Class` and `Statement` each
  carry a word once unquoted: a letter or a digit, in any script. `-`, `—` or `_` fails as carrying no
  word. `Concepts`, and `Paths` or `Symbols` when their line is present, each name at least one comma-separated item
  once trimmed. An empty `Paths:` or `Symbols:` line and a bare `,` fail as naming no concept, path, or symbol. An entry
  with no `Paths:` line passes. A `Breaks:`
  value is `silently` or `loudly`, matched case-insensitively, optionally followed by ` — ` and a
  reason and nothing else — anchored, so `loudly, silently` fails rather than passing as loudly and
  skipping the `Check:` requirement. Any other shape fails too. A reason after the dash carries a word. `silently —`
  and `silently — .` fail as carrying no reason, and a bare `silently` passes. A `Breaks: silently` entry carries
  `Check:`, its backticks stripped before the check, and the three ways it can fail each name a
  different reason: missing fails as naming no proof at all, and `` `none` `` (bare or backticked)
  with no reason fails as needing the reason nothing cheaply tests it. `none` wrapped in any other
  punctuation (`*none*`, `"none"`, `(none)`) fails the same way. A value with no letter or digit
  once unquoted (`-`, `_`, empty backticks) fails as naming no proof; `TBD` stays legal content. No id
  repeats. An entry is a `### INV-NNNN` heading — exactly three
  `#`, `INV-` and four digits, nothing else on the line — and the `Key: value` lines under it, in any
  order, and a heading may follow the previous entry's last field with no blank line. A heading that
  mentions an id (case-insensitive `INV-` plus digits) but is not exactly that form fails, naming the
  heading text, rather than silently dropping every field under it — this also covers a heading
  missing its required space (`###INV-0002`) or carrying leading whitespace (` ### INV-0002`), neither
  of which either heading pattern recognises: instead of falling through as a field line on the entry
  above, each is caught by the non-field-line rule below. Outside any entry, a `Key: value` line fails,
  naming the line, and so does any other line that — once leading whitespace, `>` blockquote markers
  and list markers are stripped — still begins with a heading marker or a field-like shape and mentions
  an invariant id: this catches a retired entry left blockquoted or indented under a non-`INV` heading
  (e.g. `## Retired`) instead of silently dropping it. The register's own title and intro prose cite no
  id, so this narrower, heading-or-field-shaped test never flags it. Inside an entry, a non-blank line
  that is not a `Key: value` field line fails, naming the entry and the line, rather than silently
  reparenting onto the entry above. A field key repeated inside one entry fails as appearing twice,
  naming the entry and the key, and the first value is kept rather than overwritten. A field key that
  is not one of the seven the format names — `Class`, `Concepts`, `Statement`, `Breaks`, `Check`,
  `Symbols`, `Paths` — fails, naming that key, so a misspelling like `Path:` or `Symbol:` is never
  silently ignored; a key matching one of the seven case-insensitively but written in the wrong case
  (`paths:`) is reported as such, naming the correct spelling, rather than as an unrecognised field.
  CRLF reads as LF, and a leading byte-order mark is dropped before parsing.
- **Resolution.** Every `Concepts` value equals a glossary term — the bold text opening a line, or a `- `/`* `
  list item, of any `CONTEXT.md` the walk reaches, so a multi-context repository needs no map parser. Every `Paths` glob
  matches a file. Every `Symbols` value appears as a whole word in the files the entry's `Paths` match, or
  anywhere but the register when the entry carries no `Paths:` line. An empty `Paths:` line governs no file and never
  widens that scope. A dotted symbol matches on its last segment. A symbol with an empty segment fails, because its
  pattern would match any file. `foo.`, `a..b`, and empty backticks are such symbols. Every path-shaped token in
  `Check:` names a file inside the root, and four kinds of token fail.
  - A path that leads outside the root, such as `../x.js`, fails even when the file exists.
  - An absolute path fails the same way. It is rooted at `/`, at `~/`, or at a drive (`C:/`, `C:\`).
  - A path rooted at a variable fails once, as starting at a variable. `${CLAUDE_PLUGIN_ROOT}/scripts/a.js`,
    `$HOME/a.js`, and `$(cmd)/a.js` are such paths.
  - A path-shaped token holding a glob character (`*`, `?`, `[`, `{`) fails, because `Check:` names literal files and
    the validator expands no glob there.

  A token needs a `/` to be path-shaped, so bold prose such as `**Branch:**` is no glob. Bold markers around a path
  (`**scripts/a.js**`) and link syntax (`[scripts/a.js](scripts/a.js)`) are no glob characters. Drift ids and quoted
  test names are prose and stay unchecked.
- **Citations.** Every `INV-NNNN` cited in a walked file names an entry the register carries, so
  retiring or renumbering an entry cannot leave its citations silently stale. A citation is `INV-` and
  four digits. No letter, combining mark, or digit, in any script, may sit directly before `INV-`, and no digit after the
  four digits. So `_` or punctuation on either side does not hide it, and an unrelated id such as
  `SINV-2024` stays out. A stale citation fails as
  `<id>: citation: cited at <file>:<line>, …`. The register itself, `CHANGELOG.md` and every file under
  `docs/adr/` are not scanned. The changelog is release-managed and an ADR is superseded rather than
  edited, so a stale citation there is dated history that no edit can fix.

The walk prunes `.git/`, `node_modules/`, `.superdev/` and `.claude/` — the last because
`.claude/worktrees/` holds whole repository copies with their own `CONTEXT.md`, and the walk reads
no `.gitignore`: an ignored file outside the pruned directories still counts toward `Concepts`,
`Paths`, `Symbols` and citations. Parsing `.gitignore`, or shelling out to `git ls-files`, is out of scope — the
CLI is deliberately pure Node with no shell-out. It builds relative paths with `/` itself, so
a glob matches the same files on every OS. `globMatcher` is its own, because its semantics are what the register's `Paths:` field means. `**` spans segments, `*` and `?` stay inside one, and braces and character classes are literal. The validator filters and ranks no entry — `/superdev:plan` and
`final-reviewer` still read the register whole (INV-0088) — and nothing under `plugin/` requires it
(INV-0051). Its suite, `tests/invariant-check.test.js`, runs the CLI against throwaway repositories under
the OS temp dir, every spawn through `assertSpawnDecided` (INV-0009).

### drift-check.js, the mechanical-fact and forbidden-form checks (ADR 0153)

`drift-check.js` is the entry point only: it walks the check registry and reports. The checks themselves
live beside it, in `scripts/drift/`. A plain run exits 0 with no drift and 1 with drift. `--selftest` runs the
selftests instead. `--help` or `-h` anywhere prints the usage, naming `--selftest`, and exits 0 running nothing. Any
other argument exits 2 with the usage on stderr, running no check and no selftest.

| File | Owns |
|------|------|
| `drift-check.js` | the CLI: `runChecks(checks, root)` (the per-check walk, catching a thrown `run()` as that check's own `threw` result instead of letting it crash the walk), `formatGap` (a missing-document gap printed by path, every other gap by its check's own format), `main()`, the ok line, the exit code, and the `--selftest` handoff. Guards its CLI dispatch with `require.main === module`, so a `require` of the file (the selftest's own import) runs neither branch |
| `drift/checks.js` | the **registry**, one entry per check: `id`, `run`, its `ok` phrase, and how one gap prints, plus `contracts` on a table-driven check |
| `drift/contracts.js` | the contract tables and patterns. Data only |
| `drift/scanners/` | the bespoke scanners, every check whose assertion is more than one pattern over one document. `index.js` is the barrel `checks.js` and the selftest require. One file per topic holds the scanners: `references.js`, `adr.js`, `prose-avoid.js`, `shell-spawn.js`, `base-branch-ship.js`, `marketplace-readme.js`, `register-join.js`, `root-inventory.js`, `test-seams.js`, `unterminated-fence.js`, `call-citations.js`, `no-fail-to-pass.js`, `no-retired-trace.js`, `no-tool-named-store-text.js`, `no-tool-named-template.js`, and `shipped-citations.js`. `walkers.js` holds the document walks, the pruned file-tree walk, and the absence-check shape they share |
| `drift/lib.js` | what they share: `maskFences`, `fenceLines`, `maskedSentences`, `normalizeWhitespace`, `docPath`, `shippedDir`, `readDoc`, `missingDoc`, `observeContracts`, `scanContract`, and `stripComments`. `fenceLines` tags every line `text`, `open`, `body`, or `close`. `maskFences` blanks every fenced block to spaces, keeping each line's length, and both read fences only through `plugin/lib/md-sections.js`'s `fenceOpener` and `fenceCloses`. An unclosed fence masks to end of file. `scanContract` runs a table of `[document, pattern, expectation]` rows against fence-masked text. A row carrying a fourth element `{ fenced: true }` tests the unmasked text, for a heading that exists only inside a fenced template. `stripComments` removes `//` and `/* … */` comments wherever they sit, and an unclosed block comment runs to end of file. It keeps a comment marker inside a string, a template literal, or a regular-expression literal |
| `drift/selftest/` | `index.js` (the `fixture` helper, `found`, `realRoot`, temp-dir cleanup, and the coverage assertion) plus one suite per scanner topic, named for its file in `drift/scanners/`. Further suites are `lib.test.js` (the shared helpers), `contracts` (the table-driven checks), `checks` (every registered check against an empty tree, and the exact line `formatGap` prints for each gap shape of every registered check), `observation` (the coverage observation itself), and `drift-check` (`runChecks` and the registry wiring). `coverage.js` is the coverage verdict helper |

Every check tests a mechanical fact — a link or section target resolves, a number is unique, a file or
command exists, a property of code or configuration holds — or forbids a form in shipped prose or in the root `AGENTS.md` (ADR 0153).
No check asserts how a positive clause is worded. A check that reads a named document fails, naming the
path, when that document is missing. The exception is a check whose own table row says an absent named document
holds nothing. A check that walks a directory reads whatever the directory holds. The exception is a skip of
every `AGENTS.md` at any depth, which `walkFiles`, `proseDocuments`, and `agent-tool-agnostic` apply (ADR 0189). No check reads a
`README.md`, and no walk reads an `AGENTS.md` outside `plugin/`, except `no-fail-to-pass` over `mods/superdev-view/`. A check over `plugin/` may read its `AGENTS.md` files,
and its own table row then says so. An `AGENTS.md` outside `plugin/` is read only by a check that names it as its
document, and that check's row names it.

| Check | What it tests | Class |
|-------|---------------|-------|
| `reference` | every `references/*.md` path that `skills/`, `agents/`, or `references/` names exists | structural |
| `heading-citation` | every "`<file>.md`'s `## Heading`" citation (heading level two to four) in `skills/`, `agents/`, or `references/` prose names a heading the cited file carries at that level. A line break in a citation reads as one space, so a wrapped heading matches. A heading matches by `md-sections.js`'s `headingKeyOf`, the key `scope.js section` matches by. A heading inside a fenced block is no heading. A cited file with an unterminated fence is one gap, whatever it is cited for. A bare file name resolves in `references/`, then `agents/`, then the repository root. A file that resolves nowhere is a finding too, and its gap names the citing document and the cited file. The exception is a `references/<name>.md` path, which the `reference` check reports. A section-map entry (a list item of a file name and its headings) counts as a citation of each heading it lists | structural |
| `source-sections` | `plan-contract.md`, `plan-authoring.md`, `store-records.md`, `assignee.md`, `test-selection.md`, `content-types.md`, `controlled-prose.md`, `review-checklist.md`, `review-design-lenses.md`, `prompt-concept-overlap.md`, `prompt-prose-form.md`, `scope-branch.md`'s `## Pushing the scope branch`, `commit-messages.md`, and both code-host seeds' `## Commit messages` (ADR 0284), and each agent body another file cites by heading, still carry each section a reader is sent to, by heading. The row also fails when `controlled-prose.md` carries a `##` heading outside the set `prompt-prose-form.md` lists as applied or exempt | structural |
| `unread-line` | the fenced output templates of `final-reviewer.md` and `test-reviewer.md`, `doc-reader.md`, `test-auditor.md`, and `test-gap-auditor.md`. Each carries its report's `Unread:` line in line form. That form is a line that opens with `Unread:`, and its `none` form. So prose that only mentions the line meets no row. Each gap names the surface that relays the line | structural |
| `command-resolution` | every `/superdev:<name>` a skill or agent names has a `skills/<name>/SKILL.md` | structural |
| `governed-skill-files` | every backticked path in `CONTEXT.md`'s **Prompt concept** entry, the list of governed files, names a file (ADR 0190, ADR 0270) | structural |
| `audit-set-globs` | `docs/agents/documentation.md` carries `## Audit set`, and every pattern listed there matches a file | structural |
| `marketplace-source` | each `.claude-plugin/marketplace.json` source resolves to a tree carrying `.claude-plugin/plugin.json`; a `git-subdir` source names this repository's clone URL and pins `ref` to `v` plus that tree's version | structural |
| `adr-numbers` | no two ADRs in `docs/adr/` share a number | structural |
| `adr-status` | every ADR carries a `**Status:**` line with a recognised value outside a fenced example | structural |
| `adr-relations` | A relation header sits anywhere in an ADR's header block, from its title to its body, above or below `**Status:**`. Above it only the relation labels open a header. Every ADR link (link text `ADR NNNN`) in a relation header names an existing ADR that carries the reverse header. Every other `AGENTS.md` link in a `**Superseded by:**` header names an existing file, where a setup decision moved to a working rule. A header whose links are all such `AGENTS.md` links needs no ADR link, even where its prose mentions an ADR. `**Status:** Superseded` goes with `**Superseded by:**`. | structural |
| `invariant-register-join` | every drift id a `docs/invariants.md` `Check:` line names is registered, and every invariant a contract row cites covers that row's document in its `Paths:` | structural |
| `run-root` | the execution documents address run-root artifacts by `<run-root>/…`, never by a checkout-relative `.superdev/scopes/<scope>/…` path | prohibition |
| `scopetree-run-root` | `agents/ship-step.md`, `skills/document/SKILL.md`, `references/document-procedure.md`, `scripts/publish-kb.js`, and `lib/kb-staging.js` address another run's scopetree by `<run-root>/scopetree`, never by a checkout-relative path (ADR 0080) | prohibition |
| `change-type` | `references/scope-mode.md`, `CONTEXT.md`, and `lib/ledger.js` carry the same change-type set, each in its own frame, so a copy with an extra or a missing type fails | structural |
| `no-second-reader` | no file under `plugin/hooks/` builds a ledger-header regex of its own, and no file under `plugin/lib/` other than `ledger.js` does (ADR 0022). `kb-backend-config.js` is exempt, because its bullets are no ledger header | prohibition |
| `shell-spawn` | no file under `plugin/hooks/`, `plugin/scripts/`, or `plugin/lib/` starts a shell by absolute path, starts `bash`, or uses Node's default shell (INV-0153) | prohibition |
| `worktree-list-one-parser` | no file at the top level of `plugin/hooks/`, `plugin/scripts/`, or `plugin/lib/` other than `lib/git-spawn.js` spawns `git worktree list` (a `'worktree', 'list'` argument pair outside a comment), so `listWorktrees` stays the one reader of the working trees (INV-0198) | prohibition |
| `test-seams` | no JavaScript file at any depth of `plugin/` names a file of the repository's `tests/` directory by base name or by a `tests/` path that carries a glob (`tests/scope-*.test.js`), and none reads `process.env.NAME`, `process.env['NAME']`, or a destructured `NAME` that no Markdown document under `plugin/`, its `AGENTS.md` files included, names, unless `NAME` starts with `CLAUDE_`; none uses a `SUPERDEV_` name on any object, `process.env` or an alias or passed-in one (a property, a bracket, a destructuring, an object key plain, quoted, computed by a literal, or shorthand, a `const`, `let`, or `var` binding, or a `NAME=` prefix; a key built by concatenation or held in a variable matches no form), and no Markdown file under `plugin/`, `AGENTS.md` included, names a `SUPERDEV_` identifier, with `SUPERDEV_TEXT_EOF` (the quoted-heredoc delimiter shipped references use) and `SUPERDEV_STEER_FILE` (ADR 0316) allowed by name, each as a whole name, and a document naming a `SUPERDEV_` variable allowing none (ADR 0207, INV-0180); a classifier glob such as `**/tests/` or `**/tests/**` names no file (INV-0156, ADR 0154) | prohibition |
| `past-pr-skills` | the skills a chain start reaches (review, document, submit-pr, ship, verify-ship, wrap-up), plus publish-kb, carry no `disable-model-invocation: true` in their frontmatter, where CRLF reads as LF. A verify-ship or wrap-up that names `--unattended` carries an **An `--unattended` argument.** paragraph whose opening line names `scope.js afk consent`. Ship, verify-ship, and `references/response-shapes.md` name no `--from-ship`. Every line of `references/review-scope-mode.md`, `references/document-procedure.md`, `skills/document/SKILL.md`, and each `agents/*.md` body that starts `/superdev:ship` or holds a `step: next ship` marker names `scope.js consent`, except a line of `agents/submit-pr-step.md` carrying `--unattended`. Every line of `agents/submit-pr-step.md` that starts `/superdev:ship` or holds a `step: next ship` marker with `--unattended` names `scope.js afk consent` (INV-0066, INV-0093, INV-0225, ADR 0253, ADR 0268, ADR 0333) | structural |
| `no-offer-start` | no file of the shipped tree, `AGENTS.md` included, names `start_session` or the removed offer's marker line; the bare word "offer" stays free, so plan's intent and triage offers pass (ADR 0253) | prohibition |
| `retired-scope-terms` | no Markdown file at any depth under `plugin/`, its `AGENTS.md` files included, names a retired scope term: `MLP` as a whole, case-sensitive word, the phrase "Minimal Lovable Product", or the phrase "rejected direction" or "rejected directions", the phrases case-insensitive. Fenced blocks are read too, and each phrase matches across any run of whitespace, a line break included, so a wrapped phrase is caught. Each gap names its file and line. The scan reads `plugin/` alone, so `mods/` is outside it. Ceiling: a paraphrase, lowercase `mlp`, and the plural `MLPs` pass (ADR 0289) | prohibition |
| `observation-causation` | no Markdown file at any depth under `plugin/`, its `AGENTS.md` files included, decides an observation by causation: the form "covers and the scope did not cause" or "covers it and the scope did not cause", case-insensitive. Fenced blocks are read too, and the form matches across any run of whitespace, a line break included. Each gap names its file and line. The relation test decides an observation (`references/scope-findings.md`'s `## Related defects`). Ceiling: a paraphrase of causation passes, and so does the inherited-failing-test wording ("a failing test the scope did not cause"), which is no observation test (ADR 0325) | prohibition |
| `no-ci-wait` | no Markdown file of the shipped tree, its `AGENTS.md` files included, names a wait or a poll on CI: a `--watch` flag (`gh pr checks --watch`), `gh run watch`, or a line pairing `sleep` with a check or a status. A shell loop written over several lines is read as one line, from its `until` or `while … do` line through its `done`, so a multi-line CI wait loop is caught. A local loop on a run file and one paging through results pass. Shipped code is not scanned: the only wait on a check is `scope.js ci --wait`, bounded, which ship and verify-ship run in the background (INV-0192, ADR 0255, ADR 0280, ADR 0363) | prohibition |
| `no-base-branch-commit` | no file under `skills/`, `agents/`, or `references/` instructs a commit, a push, or a merge to the base branch, also worded "default branch". Two sites pass: `agents/ship-step.md`'s `scope.js merge`, and the line of `skills/setup/SKILL.md` that opens with the label `- **Push to the current branch.**` (INV-0001, ADR 0282, ADR 0334) | prohibition |
| `conduct-permission-modes` | `skills/conduct/SKILL.md` and `skills/afk/SKILL.md` name neither `bypassPermissions` nor `dontAsk`, in any case, so the conductor and the afk driver offer only `auto`, `acceptEdits`, and `default` (INV-0224, INV-0226). A missing skill file is a gap | prohibition |
| `headless-bg-wait` | every line of `skills/conduct/SKILL.md` and `skills/afk/SKILL.md` that runs `claude -p --` sets `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0` on that line directly before it or directly before the `scope.js child --deadline <x> --` verb that runs it, so a headless session waits for its own background subagents and Bash calls; a prose mention of a `claude -p` session is outside the check (INV-0232). A missing skill file is a gap | prohibition |
| `headless-deadline` | every `claude -p --` on a line of `skills/conduct/SKILL.md` and `skills/afk/SKILL.md` is the command `scope.js child --deadline <…> --` runs, the verb's `--` directly before it; a `claude -p --` after `;`, `&&`, or `\|` outside the verb, and a verb without `--deadline`, fail; a prose mention of a `claude -p` session is outside the check (INV-0259). A missing skill file is a gap | prohibition |
| `background-rule-names-limit` | no skill, agent, or reference, and no `AGENTS.md` at any depth under `plugin/skills/`, `plugin/agents/`, or `plugin/references/`, states the background rule against an unnamed Bash limit: "the Bash tool's time limit" or "the tool's limit", matched across a line wrap and a run of spaces, fenced examples masked, so the rule names the ceiling (600000 ms, or the higher `BASH_MAX_TIMEOUT_MS`). No `AGENTS.md` under those trees at all is reported as missing (ADR 0232) | prohibition |
| `conflict-conclusion-no-commit` | no skill, agent, or reference concludes a resolved merge conflict with `git commit` (ADR 0123) | prohibition |
| `dod-box-rule` | no skill, agent, or reference judges a Definition-of-Done line by its checkbox or calls a `ceiling:` line settled: the spellings "neither ticked nor `accepted`", "ticked or (noted) `accepted`", "a ticked line or an `accepted`", "ticked with no `ceiling`", "ticked, `ceiling:`, or `accepted`", "already-ticked line changes nothing", and "settled" said of a `ceiling:` line, each word joined by `\s+` so a line break matches, fenced examples masked; the documents are the prose directories read at scan time (ADR 0247, INV-0190) | prohibition |
| `plugin-root-quoted` | no shipped markdown file, every skill, agent, and reference and every `AGENTS.md` at any depth under `plugin/skills/`, `plugin/agents/`, or `plugin/references/` included, writes an interpreter (`node`, `bash`, `sh`, `zsh`, `bun`, `python`, or `python3`), with or without options that start with `-`, followed by an unquoted `${CLAUDE_PLUGIN_ROOT}` or `$CLAUDE_PLUGIN_ROOT` path, whitespace and backticks between them, a line break included; fenced code is read too, since a fenced command is one an agent copies, so every call quotes the path, as in `node "${CLAUDE_PLUGIN_ROOT}/…"`, and an install path holding a space stays one argument | prohibition |
| `plugin-prefix-path` | no shipped markdown file, every `AGENTS.md` at any depth under `plugin/skills/`, `plugin/agents/`, or `plugin/references/` included, names a path with this repository's `plugin/` prefix before `hooks/`, `references/`, `scripts/`, `skills/`, `agents/`, or `lib/`; a prefix after a word character, `.`, `/`, or `-` is left alone, so `.claude-plugin/plugin.json` and a URL's `/plugin/` path pass; fenced code is read too | prohibition |
| `merge-message-required` | no shipped markdown file, every `AGENTS.md` at any depth under `plugin/skills/`, `plugin/agents/`, or `plugin/references/` included, instructs a `git` invocation, its `-C <path>` and `-c <key=value>` options allowed, whose `merge` verb heads a ref argument with no `-m`, `--message`, `-F`, or `--file`; whitespace runs, a line break included, are normalized first and fenced code is read too; the argument list runs to the next backtick, `;`, `|`, `&`, or `,`; `merge-base`, `merge-tree`, `merge --abort`, `--continue`, `--quit`, and `--ff-only`, a `git merge` mention naming no ref, and `gh pr merge`, `tea pr merge`, `scope.js route --merge`, and `dod-merge` pass; every hit in a document is reported (INV-0209) | prohibition |
| `commit-format-owner` | no shipped markdown file, every `AGENTS.md` at any depth under `plugin/skills/`, `plugin/agents/`, or `plugin/references/` included, fences read too, writes the parenthetical `(Conventional Commits)` or `Conventional Commits` directly before `header`, `title`, `message`, or `format`, a line break allowed between the words, since `references/commit-messages.md` and the repository's commit convention own the format of every commit and title superdev writes; the change type's `Conventional Commits type`, `commit-messages.md`'s fallback, and a code-host seed's `## Commit messages` rule pass (ADR 0284) | prohibition |
| `code-management-no-force` | no code-management document sends `force_merge: true` or `--admin` on a merge, in prose or in a fenced code block. A `never` right before the option excuses it (INV-0092) | prohibition |
| `pr-title-heredoc` | no code-management document, both code-host seeds and `docs/agents/code-management.md`, passes `--title` any argument other than a double-quoted `$name` or `${name}`, so a pull-request title is set from a quoted heredoc and never written inline; fenced code is read too, and a bare `--title` mention passes; a title passed by another flag walks past (ADR 0284) | prohibition |
| `forgejo-tea-only` | no Forgejo backend document names a token env var, an `Authorization` header, or a curl call (ADR 0111) | prohibition |
| `github-wiki-gh-only` | neither the GitHub wiki seed nor `docs/agents/knowledge-base.md` names a token env var (`GH_TOKEN`, `GITHUB_TOKEN`, `GH_ENTERPRISE_TOKEN`) or an `Authorization` header | prohibition |
| `kb-no-backend-call` | plan, document, `doc-writer`, and `doc-pass.md` carry no instruction that reaches a knowledge-base backend (ADR 0023) | prohibition |
| `agent-tool-agnostic` | no agent under `agents/` names a concrete toolchain command | prohibition |
| `deploy-runner-exclusivity` | no skill, agent, or reference names a deploy target's command as something it runs, `agents/ship-step.md` excepted. A hit passes when ship is its subject, directly before it in the same sentence ("`/superdev:ship` runs …", "Only ship runs …"). It also passes when the sentence denies the run. "Before you ship, run each deploy target's command yourself." is reported (INV-0098) | prohibition |
| `ship-no-opens-pr` | no shipped surface attaches opening the pull request to `/superdev:ship` (ADR 0096) | prohibition |
| `derive-no-dod` | plan's derive dispatch bullet hands `final-reviewer` no Definition of Done, and `final-reviewer`'s `## Derive mode` reads none (INV-0158, ADR 0158) | prohibition |
| `unmapped-paths-form` | `skills/setup/SKILL.md` and `references/test-selection.md` propose no `{paths}` form to a runner that maps no source file to its tests (ADR 0074) | prohibition |
| `doc-setup-no-test-run` | `skills/document/SKILL.md`, `references/document-procedure.md`, `skills/setup/SKILL.md`, `agents/doc-writer.md`, `agents/doc-reader.md`, and `references/doc-pass.md` instruct no test run: no `scope.js test` call, and no run of the full, focused, whole-repo, or affected command; a sentence stating that no test runs passes when its negation negates the run itself. That means `no` directly before the hit, or `not`, `never`, `nor`, or `without` directly before it or before one run verb heading it. An `ever` intensifier and an infinitive `to` may sit before the verb, past an opening quote or backtick, so "Remember not to run the full command" passes. "Without fail run the full command", "Do not skip running the full command", and "Do not forget to run the full command" are reported (ADR 0189, INV-0175) | prohibition |
| `implement-no-full-run` | the check reads implement's base step, which is `references/scope-branch.md`'s `## Bringing the scope branch to base` section alone. It also reads `references/run-handoff.md` and `references/implement-lite.md`. It reads `references/implement-full.md` too, with its rare-branch files: `implement-full-resume.md`, `implement-full-fix-cycle.md`, and `implement-full-denied.md`. None of them instructs a full or whole-repo run: no `scope.js test full`, `scope.js test whole`, or `scope.js test timing` call, no `test focused` with no path, no run, rerun, execution, or invocation of the full or whole-repo command or suite, no gate on one, and no such command or suite as the subject of `runs` up to two words later; a negation of the run itself excuses it, by `doc-setup-no-test-run`'s rule. A `no` directly before the hit or its article does, and so does a `not`, `never`, `nor`, or `without` directly before it or before one run verb heading it. An `ever` intensifier and an infinitive `to` may sit before the verb, so "Remember not to run the full command" passes. A negation heading a list of code spans excuses it too. A negation of another word ("Do not skip running the full command", "Do not forget to run the full command") excuses nothing. `references/run-handoff.md` admits exactly one `scope.js test full` call, the handoff's full run, and every other hit in it, a second `test full` included, is flagged. The rest of `scope-branch.md` stays unscanned (ADR 0192, ADR 0313, INV-0128) | prohibition |
| `observation-no-suite-run` | `references/review-scope-mode.md`'s `### 4.3 Observations` section names no suite run as an observation's source: no suite, test, entry, exit, focused, or full run, no `§4.2` citation, and no failing test or failing run, so a failing test in a scope review's suite run joins the fix list; a missing section or document is a gap (INV-0157) | prohibition |
| `scope-review-no-full-run` | the check covers every `references/review-scope-*.md` file, read at scan time. It also covers `skills/review/SKILL.md`, `agents/final-reviewer.md`, and `agents/test-reviewer.md`. None of them instructs a full or whole-repo run, by `implement-no-full-run`'s patterns and negation excuse: no `scope.js test full`, `test whole`, or `scope.js test timing`, no `test focused` with no path, and no run of the full or whole-repo command or suite. Two list items are excused: the one that opens `- **The operator asks for the full suite**`, the ad-hoc clause, and the one that opens `- **A result that names no failed test file**` in `references/review-scope-mode.md`, the fix cycle's one full run for a red result that names no failed test file. Nothing else is, and fenced examples are masked (ADR 0255, ADR 0313, INV-0193, INV-0173) | prohibition |
| `root-no-inventory` | the root `AGENTS.md`, read whole and unmasked so its fenced Structure tree counts, names no `plugin/lib/` module and no `tests/*.test.js` suite as a whole path segment, and no `plugin/agents/` agent: a hyphenated agent name as a whole segment, bare prose included, and an unhyphenated one backticked or as `superdev:<agent>`; each name set is read from disk at scan time, so a module, suite, or agent added later is caught with no edit to the check; a missing root is the missing-document finding, and a name directory that cannot be read or holds no name is a finding. Ceiling: an unhyphenated agent name outside backticks and outside `superdev:<agent>`, hook, skill, reference, and suite-topic names, and abbreviated forms, are not matched; hand review holds them | prohibition |
| `unterminated-fence` | every fenced code block closes. The check reads each `.md` file at any depth below `plugin/` but a `README.md`, `plugin/`'s `AGENTS.md` files included. It reads each `.md` file at any depth below `docs/adr/` but a `README.md`. It also reads `docs/invariants.md` and `CONTEXT.md`. Fences are read through `lib.js`'s `fenceLines`, the rule every fence-masking check reads by. A gap names the file and the 1-based line of the opener, from which those checks read nothing to end of file. The check reports one gap per file, sorted by path. The walk enters no `node_modules/` or `.git/` directory and follows no symlink. An absent named document (`docs/invariants.md`, `CONTEXT.md`) or directory holds nothing, and a file or directory the walk cannot read fails the check. Ceiling: a fence in a non-Markdown document a contract row masks, such as `lib/ledger.js`, is outside the read set | structural |
| `call-citations` | every citation of a store or code-host call names the `## ` heading that holds it (ADR 0153). The check collects the call names the seeds in `references/` define, outside fences. A definition is a bullet under a `## ` or `### ` heading. The check records it with its containing `## ` heading. The bullet leads with `**Name**:`, `**Name:**`, `**Name.**`, `**Name** (context):`, or `**A** and **B:**`. It also collects the names the `**Moved rule name:**` lines of the other references claim, each under its `## ` heading. A seed that lacks a claimed name holds it under the claim's headings, and a name no seed defines is judged by them alone. The seed families are the store seeds (`issue-tracker-<backend>.md`), the store plan seeds (`issue-tracker-<backend>-plan.md`), and the code-host seeds (`code-management-<backend>.md`), each judged on its own. It reads every `.md` file at any depth below `skills/` and `agents/`, and every `.md` file in `references/` but those seeds, and flags a unit that cites a collected name as `**<name>** call` or within `**<A>** and **<B>** calls`. It flags the unit when the unit names no backtick `## ` heading span that holds the name in every seed of some family defining it. A sentence is a unit, with hard-wrapped lines joined by one space. The split falls after a `.`, `?`, or `!` followed by whitespace. It falls never inside a code span, at a period that closes a bold label, or after `e.g.`. A table cell is its own unit. A list item with its indented continuation lines is its own unit. Fenced text is skipped. A name is exempt where a family defining it holds it under different headings in different seeds, or not in every seed; the exempt set is derived from the seeds. A gap names the file, the line of the citation, the call, and the headings the unit named. An absent directory holds nothing, and the walk follows no symlink | prohibition |
| `no-fail-to-pass` | no file at any depth under `plugin/` or `mods/superdev-view/`, `AGENTS.md` files included, `node_modules` and `.git` pruned, names the removed fail-to-pass run (INV-0237). A line is a gap when it holds `fail-to-pass`, `pass-to-pass`, or `failToPass`, case-insensitive with a hyphen, underscore, space, or nothing between the words, or the word `f2p`. Each gap names its file and line. No line is exempt. A file holding a NUL byte reads as binary and is skipped. The superdev-view mod reads an old line through its handling of an unknown kind and names none, so its tests build the old kind's name from parts. The check reads `plugin/` and the mod alone, so a document under `docs/` or a test under `tests/` may name the run. |
| `no-retired-trace` | no file at any depth under `plugin/`, `AGENTS.md` files included, `node_modules` and `.git` pruned, and no line of `docs/known-issues.md`, names the retired hook-written half of the run trace (ADR 0328). A line is a gap when it holds `run-trace.js`, `shell-write-note`, `tree-snapshot` as a whole word, `untraced-writes.md`, `scope.js untraced`, `scope.js windows`, `--window` as a whole word, `dispatch-end`, or `Implementer suite run`, each matched case-sensitively. Each gap names its file and line. A file holding a NUL byte reads as binary and is skipped, and a paraphrase walks past. |
| `no-tool-named-store-text` | no file at any depth under `plugin/`, `AGENTS.md` files included, `node_modules` and `.git` pruned, holds a removed store text that names superdev (INV-0269, ADR 0343). The forms are `superdev:run-state`, `via /superdev:abandon`, `/superdev:plan "<the finding>"`, the backticked `/superdev:plan "…"` followed by `line`, and `copy-pasteable /superdev:plan`, a backtick before the slash optional. Any run of whitespace, a line break included, separates the words, and matching is case-sensitive. Each gap names its file and the line the form starts on. A file holding a NUL byte reads as binary and is skipped. The check misses a paraphrase, and a form that a comment or quote marker splits across lines. |
| `no-tool-named-template` | no backend seed, and no fenced template in `skills/setup/SKILL.md`, `references/agent-skills-block.md`, or `references/verify-skill.md`, names a tool (INV-0269, ADR 0348). A seed is read whole. A seed is a `references/*.md` file that the table of `references/AGENTS.md` does not list and that the check does not read by its fences. `deployment.md` and `documentation.md` are seeds too. A tool name is `superdev` in any letter case, a `CLAUDE_PLUGIN…` variable, a plugin file, or a decision or invariant id. An id is `ADR` or `INV`, a plural `s` and a backtick allowed before its number, or an `adr/NNNN` path. The plugin's file names are read from the tree. A file of `scripts/`, `hooks/`, `agents/`, or `references/` counts by its name, and so do `hooks.json` and a hyphenated `lib/` module name. A one-word module counts only as `lib/<name>`. The references `deployment.md` and `documentation.md` and the reference index `AGENTS.md` count only with their `references/` path. A skill file counts only as `skills/<name>/SKILL.md`, and `package.json` only as `plugin/package.json`. A `lib/` or `skills/` path counts alone or after `plugin/`, and passes under any other directory. Each gap names its file, line, and first name. A missing index or named file fails. So does an index that leaves no backend seed, and a fenced-template file with no fenced line. A command written without `superdev`, a template outside a fence, `plugin.json`, the license files, and `vendor/` pass. |
| `shipped-citations` | no Markdown file at any depth of `skills/`, `agents/`, or `references/`, `AGENTS.md` excepted, cites a document an install lacks (INV-0286, ADR 0367). The scanner reads each file whole, fenced text included, and joins a wrapped line to the next. A gap is a pointer to superdev's glossary for a term, a number or file of superdev's ADRs or invariants, or the known-issues path. Each gap names its file, line, and text. A parenthesis that names a design document beside `CONTEXT.md` passes unless a bold or italic term stands directly before it. A bare `(CONTEXT.md)` after the repository's or project's own glossary passes too, as does every mention of `CONTEXT.md` that is no pointer. Each id-format example the scanner lists passes only in its own document and surrounding text. A tree that is absent, or holds no such file, is a missing-document gap. A paraphrased pointer passes. | prohibition |

## Work Guidance

- Scripts and modules are CommonJS, like the hooks. `plugin/hooks/` and `plugin/scripts/` hold only entry points, and every module lives
  in `plugin/lib/` (ADR 0151). An entry point requires only modules, and a module requires no entry point, so a hook loads only the
  modules it uses and no module meets an incomplete `module.exports` while its entry point loads. Each module must stay `require`-able under
  plain `node`. `adopt`'s payload boundary is a pair of markers, not a heading, but a marker can still be shown inside a fenced
  illustrative example, so the marker scan needs the same fence-masking `md-sections.js`'s `extractSection()` already owns.
  `publish-kb.js` and `kb-patch.js` share `md-sections.js` through `kb-apply.js`, `kb-backend.js`, `kb-backend-config.js`, `kb-parent-link.js`, and the CLI itself.
- A module holds one responsibility and opens with its file name and a colon. A suite tests through the entry point, and a large entry point's
  suite splits flat by topic into `tests/<entry>-<topic>.test.js` over one `tests/<entry>-setup.js` that is no suite. A copy of a helper
  merges into `lib/git-spawn.js` or `lib/refusal.js` only when its behavior is identical (ADR 0151).
- Every CLI here and in `plugin/scripts/` answers `--help` and `-h` with its usage and exit 0, doing nothing else.
  The token is data where it is a flag's value. Each CLI keeps one usage text that its help and its usage
  refusals both print, so the two never disagree. A shipped CLI's help also reads no stdin (INV-0205).
- The shipped scripts each have a suite in `tests/`, same convention as the hooks (ADR 0059).
  `drift-check.js` is maintainer-only and keeps its inline `--selftest`. `invariant-check.js` is
  maintainer-only too, and has its suite in `tests/` like a shipped script, because it takes no part in
  drift-check's registry. `run-tests.js` follows the same rule, with `tests/run-tests.test.js`.
- A **prohibition check that matches English prose states its ceiling beside its patterns.** A pattern
  over English catches the phrasings it names and not every paraphrase, and on a prohibition a missed
  paraphrase is a **silent pass**: the check reads the reworded instruction as gone and stays green while
  it is still there. Write the ceiling down next to the patterns, in a `simplicity:` comment, so a
  reviewer who finds one more evadable phrasing reads it as the stated ceiling rather than a defect.
- A new drift check tests a mechanical fact or forbids a form in shipped prose or in the root `AGENTS.md` (ADR 0153). It is one
  entry in the `drift/checks.js` registry, one row in the table above keyed on its own `id`, and its own
  cases in the `drift/selftest/` suite of its topic: its seeded violation and a clean fixture.
  A check that reads a named document whose absence fails it also adds the missing-document case the registry-wide selftest asserts. No check enforces the row. A review judges the row and the selftest cases.
  A check whose gap prints a message of its own, rather than the shared contract-gap message, also adds that exact line
  to the `checks` suite, which fails until it does.

## Verification

`node scripts/run-tests.js` (repo root) runs each suite under `tests/` and the tail (`invariant-check.js`
against this repository's register, `drift-check.js`'s own `--selftest`, `drift-check.js`, and `claude plugin validate ./plugin`)
concurrently, all under `node`, which matches the production runtime. The first failing step ends the rest. `node scripts/run-tests.js --related <path>...` is the selector run.

## Child DOX Index

None. `scripts/` has no subdirectories with rules of their own.
