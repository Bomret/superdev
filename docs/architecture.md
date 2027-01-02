---
document: target-architecture
---

# Target architecture

The shape superdev's code and prose follow. `plugin/references/target-architecture.md` owns this file's form and its
vocabulary.

## Modules

| Module | Paths | Responsibility | Interface |
|---|---|---|---|
| Operator surfaces | `plugin/skills/**` | The `/superdev:<name>` commands; each chain step after implement is a thin entry that dispatches its step agent | slash commands, the Next block |
| Step agents | `plugin/agents/` (one body per chain step after implement) | Run one chain step in a fresh context, dispatch its workers, end on a step marker | dispatch values, the `step:` line |
| Worker agents | `plugin/agents/` (implementer, the reviewers, the doc agents, the auditors) | Build, review, document, and audit one unit of work | dispatch values, the report |
| Runtime references | `plugin/references/` (the contracts `plugin/references/AGENTS.md` routes) | Shared contracts, each stated once | headed sections, cited by heading |
| Backend seeds | `plugin/references/` (the seeds `plugin/references/AGENTS.md` routes) | Templates `/superdev:setup` turns into a consumer's `docs/agents/*.md` | a fixed set of `##` headings per backend kind |
| Hooks | `plugin/hooks/**` | Session housekeeping, steering, and the consent hook; no hook reads a Bash call's command text | Claude Code hook events |
| scope.js CLI | `plugin/scripts/scope.js` | The one run-state CLI, dispatching each verb to `lib/` | verbs, exit status, refusals on stderr |
| lib: foundation | `plugin/lib/` refusal, atomic-write, drive-path, options, printable, usage, release-version, md-sections, session-transcript, agent-sessions | Leaf utilities | `fail`, atomic write, `drivePath`, option parsing, section rules |
| lib: repo access and config | `plugin/lib/` git-spawn, main-work-tree, config-doc, config, deployment-doc, remote, operator-config, verification, siblings, section, moved-rules, local-paths, remote-ref | git calls, reads of a remote branch by its own name, readers of `docs/agents/*.md` and `.superdev/info.json`, and the placeholders for this machine's paths | `gitCall`, `mainWorkTree`, config readers, `localPathScrubber` |
| lib: run state | `plugin/lib/` ledger*, run-digest, run-check, trace-log, run-lock, pre-run-lock, run-roots, run-starts, plan-open, discard, candidates, status, tier, denial, consent*, docs-restart, design-sketch, interfaces, slice-merge, push-record, fetch-pending, handover-skip, review-log | The ledger, the run trace, the review log, the run lock, run lifecycle and verdict verbs, the consent record, the interface record, and the records a run keeps of its pushes and fetches | `withRunLock`, the trace writer and reader, lifecycle verbs |
| lib: DoD and routing | `plugin/lib/` dod-*, route, reviewed-tip, covered-tip, docs-fresh | Definition-of-Done edits and checks, the shipped-run route, coverage records | `dod-*`, `route`, `covered`, `reviewed` verbs |
| lib: store formats | `plugin/lib/` adf*, body-section | Converts Markdown to Atlassian Document Format (ADF) and back, edits single paragraphs of an ADF body, finds and replaces the run-state section of an ADF body, and replaces one section of an issue body | the ADF verbs, the `body-section` verb, the paragraph edit the `dod-*` verbs call |
| lib: branch and lifecycle | `plugin/lib/` containment, contained, push, branch-delete, prototype-branch, scope-branch, scope-checkout, run-state, revision*, revise-apply, slice-start, abandon*, merge, handover, fetch-run, follow, slice-branches, wip | Branch moves, pushes, the handover to and from another machine, work-in-progress commits, the merge verb, the published snapshot, the plan revision, abandoning a run | `push`, `handover`, `fetch-run`, `follow`, `slice-branches`, `wip`, `merge`, `branch`, `contained`, `publish`, `revise`, `abandon` verbs |
| lib: tree analysis | `plugin/lib/` run-tree, tree-hash, source-set, collisions, citations, after-step-check | Where a path lands, tree hashes, the after-step check | run-tree helpers, the tree hash, the baseline and check verbs |
| lib: test and CI | `plugin/lib/` test-verb, test-slots, prepare, child-run, run-supervision, ci, red-evidence, review-files, suite-base-get | Supervised test, prepare, and child runs, CI judging, suite and base records | `test`, `prepare`, `child`, `ci`, `red-evidence`, `review-files`, `suite` verbs |
| lib: knowledge base | `plugin/lib/` kb-*, md-to-storage; `plugin/scripts/publish-kb.js`, `plugin/scripts/kb-patch.js` | Staged knowledge-base pages and the backend command templates | `publish-kb.js`, the staged-page parser |
| lib: conduct and steering | `plugin/lib/` conduct-record, conduct-status, now-line, steering, afk-record, gate | The conduct record, steering, afk, gates | `conduct`, `afk`, `gate` verbs, the steering format |
| lib: design sketch | `plugin/lib/` sketch-*; `plugin/scripts/sketch-render.js`; `plugin/vendor/dagre/` | Parses and renders the design sketch | `sketch-render.js` |
| superdev-view mod | `mods/superdev-view/**` | A pane that shows `.superdev/`. Its one file change is the confirmed delete of a design sketch | the `.superdev/` file formats |
| Maintainer tooling | `scripts/**` | The test runner, drift checks, and the invariant check | `node scripts/run-tests.js` |

```mermaid
flowchart TD
  skills[Operator surfaces] --> steps[Step agents]
  skills --> workers[Worker agents]
  skills --> refs[Runtime references]
  skills --> cli[scope.js CLI]
  steps --> workers
  steps --> refs
  steps --> cli
  workers --> refs
  workers --> cli
  hooks[Hooks] --> cli
  hooks --> conduct[lib: conduct and steering]
  hooks --> repo[lib: repo access and config]
  hooks --> state[lib: run state]
  hooks --> branch[lib: branch and lifecycle]
  cli --> state
  cli --> dod[lib: DoD and routing]
  cli --> formats[lib: store formats]
  cli --> branch
  cli --> tree[lib: tree analysis]
  cli --> test[lib: test and CI]
  cli --> conduct
  kb[lib: knowledge base] --> state
  dod --> state
  dod --> formats
  dod --> tree
  branch --> state
  branch --> dod
  branch --> formats
  tree --> state
  test --> state
  test --> tree
  conduct --> state
  state --> repo
  repo --> found[lib: foundation]
  formats --> found
  sketch[lib: design sketch] --> found
  view[superdev-view mod] -.-> state
  tools[Maintainer tooling] -.-> skills
```

## Rules

INV-0001, INV-0066, INV-0068, INV-0153, INV-0255, INV-0277.

Inside `plugin/lib/` each module depends only on the modules below it in the diagram: foundation, then repo access and
config, then run state, then the rest. *lib: store formats* depends on foundation alone.

## Seams

| Seam | Module | Adapters | Why it is a seam |
|---|---|---|---|
| Slice store | Runtime references (`plan-contract.md`, `store-records.md`, `assignee.md`) | `issue-tracker-github.md`, `issue-tracker-forgejo.md`, `issue-tracker-jira.md` and their plan seeds | the transport, field mapping, and status workflow of each store |
| Code host | Step agents (submit-pr, ship, wrap-up) | `code-management-github.md`, `code-management-forgejo.md` | the pull-request calls, the commit convention, the degrade path |
| Merge script | lib: branch and lifecycle (`scope.js merge`) | each code-host seed's `## Merge` script | the host's pinned-merge call and merge strategy |
| Check-status read | lib: test and CI (`scope.js ci`) | each code-host seed's `## Check status` script | the host's check-status API |
| Knowledge-base backend | lib: knowledge base (`publish-kb.js`) | `knowledge-base-confluence.md`, `-forgejo.md`, `-github-wiki.md`, `-local.md` | the transport and page hierarchy of each knowledge base |
| Test command | lib: test and CI (`scope.js test`, `prepare`) | the consumer's `docs/agents/verification.md` | the runner, the selector, the prepare steps |
| Deploy targets | Step agents (ship, verify-ship) | the consumer's `docs/agents/deployment.md` | the posture, the deploy commands, the read-only reach |
| Documentation convention | Worker agents (doc-writer, doc-reader) | the consumer's `docs/agents/documentation.md` | the audited docs and the writing standard |
| Verify skill | Worker agents (implementer, reviewers) | the consumer's `## Verify skill` | how the app under test starts and stops |
| Run posture | Operator surfaces and step agents (`scope-mode.md`) | attended, `--unattended`, `--conducted` | whether a question is asked, blocked on, or relayed |
| Execution tier | Operator surfaces (`/superdev:implement`, `scope.js tier`) | `implement-lite.md`, `implement-full.md` | the execution loop for the tier the run records |

## Divergences

| Where | Target | Code today | Migrate by |
|---|---|---|---|
| `plugin/lib/ledger-lifecycle.js`, `plan-open.js` | run state depends on nothing above it | ledger-lifecycle requires dod-gate and prototype-branch, and plan-open requires containment | |
| `plugin/lib/status.js`, `abandon.js` | run state and branch reach the knowledge base only through its interface | both require kb-merge-stamp, and status also requires kb-staged-page | |
| `plugin/lib/md-sections.js` | foundation depends on nothing | it requires kb-frontmatter | |
| `plugin/lib/run-starts.js` | run state depends on nothing above it | it requires test-slots | |
| `plugin/lib/consent.js` | run state depends on nothing above it | it requires afk-record | |
| `plugin/lib/merge.js` | branch and lifecycle does not depend on conduct and steering | it requires steering | |
| `plugin/lib/revision.js` | branch and lifecycle does not depend on conduct and steering | it requires afk-record | |
| `plugin/lib/slice-start.js` | branch and lifecycle does not depend on test and CI | it requires suite-base-get | |
| `plugin/lib/body-section.js` | store formats depends on foundation alone | it requires dod-line, local-paths, and main-work-tree | |
| `plugin/lib/dod-line.js`, `dod-sync.js`, `dod-merge.js` | DoD and routing does not depend on branch and lifecycle | they require run-state | |
| `plugin/lib/afk-record.js`, `conduct-record.js` | conduct and steering does not depend on test and CI | both require child-run | |
| `plugin/lib/scope-branch.js`, `run-tree.js`, `tree-hash.js` | git runs through `git-spawn` | they spawn git themselves | |
| `plugin/skills/conduct/SKILL.md`, `plugin/skills/abandon/SKILL.md` | skills stay backend-agnostic | they name the Jira store and its Abandoned resolution | |
| `plugin/lib/kb-apply.js`, `kb-backend.js`, `kb-backend-config.js`, `md-to-storage.js` | knowledge-base backend specifics live in the seeds | Confluence storage conversion and folder handling sit in backend-neutral code | |
