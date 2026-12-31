'use strict';

// The drift-check registry: every check, keyed by its own `id`. One entry is one check — what it scans
// (`run`), what the ok line says when it passes (`ok`), and how one gap is printed (`format`).
// `scripts/drift-check.js` walks this array and does nothing else.
//
// A check tests a mechanical fact (a link or section target resolves, a number is unique, a file or
// command exists, a property of code or configuration holds) or forbids a form in shipped prose or in the
// root AGENTS.md (ADR 0153). `scripts/AGENTS.md` carries one table row per check, keyed by its `id`.

const { scanContract } = require('./lib');
const {
  scan,
  scanRunRootPaths,
  scanScopetreeRunRootPaths,
  scanAdrStatus,
  scanAdrNumbers,
  scanAdrRelations,
  scanCommandRefs,
  scanHeadingCitations,
  scanGovernedSkillFiles,
  scanKbNoBackendCall,
  scanAgentToolAgnostic,
  scanUnmappedPathsForms,
  scanHookLedgerParsers,
  scanShellSpawn,
  scanWorktreeListParsers,
  scanTestSeams,
  scanNoForceMerge,
  scanPrTitleHeredoc,
  scanConflictConclusionNoCommit,
  scanBackgroundRuleNamesLimit,
  scanDodBoxRule,
  scanPluginRootQuoted,
  scanMergeMessageRequired,
  scanCommitFormatOwner,
  scanPluginPrefixPath,
  scanTeaOnly,
  scanGithubWikiGhOnly,
  scanDeployRunnerExclusivity,
  scanDocSetupNoTestRun,
  scanImplementNoFullRun,
  scanObservationNoSuiteRun,
  scanScopeReviewNoFullRun,
  scanMarketplaceSource,
  scanAuditSetGlobs,
  scanNoBaseBranchCommit,
  scanShipNoOpensPr,
  scanPastPrSkills,
  scanNoOfferStart,
  scanRetiredScopeTerms,
  scanObservationCausation,
  scanNoCiWait,
  scanConductPermissionModes,
  scanHeadlessBgWait,
  scanHeadlessDeadline,
  scanDeriveNoDod,
  scanInvariantRegisterJoin,
  scanRootNoInventory,
  scanUnterminatedFences,
  scanCallCitations,
  scanNoFailToPass,
  scanNoRetiredTrace,
  scanNoToolNamedStoreText,
  scanNoToolNamedTemplate,
  scanShippedCitations,
} = require('./scanners');
const {
  ADR_STATUSES,
  CHANGE_TYPE_CONTRACTS,
  SOURCE_SECTION_CONTRACTS,
  UNREAD_LINE_CONTRACTS,
} = require('./contracts');

// The printer most checks share. A gap is `{ source, expectation }`.
const contractGap = (g) => `${g.source} no longer meets its contract — expected it to ${g.expectation}`;

// A table-driven check: the whole assertion is a table of `[document, pattern, expectation]` rows, a row
// optionally carrying `{ fenced: true }`, run through scanContract().
const table = (id, contracts, ok) => ({
  id,
  contracts,
  ok,
  run: (root) => scanContract(root, contracts),
  format: contractGap,
});

module.exports = [
  {
    id: 'reference',
    ok: 'references resolve',
    run: scan,
    format: (m) => `missing ${m.reference} — referenced by ${m.source}`,
  },
  {
    id: 'heading-citation',
    ok: "every \"`<file>.md`'s `## Heading`\" citation and every section map entry names a heading the file carries",
    run: scanHeadingCitations,
    format: (c) =>
      c.unresolved
        ? `${c.source} cites ${c.cited}, which resolves to no file`
        : c.unterminated
        ? `${c.source} cites ${c.cited}, which holds an unterminated code fence, so its headings cannot be read`
        : `${c.source} cites ${c.cited}'s \`${c.heading}\`, which ${c.cited} does not carry at that level`,
  },
  table(
    'source-sections',
    SOURCE_SECTION_CONTRACTS,
    'every canonical reference and every cited agent body still carries the sections its readers are sent to',
  ),
  table(
    'unread-line',
    UNREAD_LINE_CONTRACTS,
    'final-reviewer, test-reviewer, doc-reader, test-auditor, and test-gap-auditor each carry their report\'s `Unread:` line',
  ),
  {
    id: 'command-resolution',
    ok: 'commands resolve',
    run: scanCommandRefs,
    format: (d) => `${d.source} names \`${d.command}\`, which has no file under skills/`,
  },
  {
    id: 'governed-skill-files',
    ok: "every path CONTEXT.md's **Prompt concept** entry lists names a file (ADR 0190)",
    run: scanGovernedSkillFiles,
    format: contractGap,
  },
  {
    id: 'audit-set-globs',
    ok: 'every audit-set pattern resolves to at least one file',
    run: scanAuditSetGlobs,
    format: contractGap,
  },
  {
    id: 'marketplace-source',
    ok: 'the marketplace source resolves to the shipped plugin tree',
    run: scanMarketplaceSource,
    format: contractGap,
  },
  {
    id: 'adr-numbers',
    ok: 'no two ADRs share a number',
    run: scanAdrNumbers,
    format: contractGap,
  },
  {
    id: 'adr-status',
    ok: 'every ADR states a status',
    run: scanAdrStatus,
    format: (g) =>
      `${g.source} states no status — expected \`**Status:** <${ADR_STATUSES.join(' | ')}>\` on its ` +
      `own line, so a decision nothing implements cannot read as one the code honours`,
  },
  {
    id: 'adr-relations',
    ok: 'every ADR relation header pairs with the reverse header on its target',
    run: scanAdrRelations,
    format: contractGap,
  },
  {
    id: 'invariant-register-join',
    ok: "every drift id a register `Check:` line names is registered, and every invariant a contract row cites covers the row's document in its `Paths:` (ADR 0156)",
    run: (root) => scanInvariantRegisterJoin(root),
    format: (g) => g.message,
  },
  {
    id: 'run-root',
    ok: 'run-root paths are absolute',
    run: scanRunRootPaths,
    format: (o) => `checkout-relative run-root path \`${o.match}\` in ${o.source} — use \`<run-root>/…\``,
  },
  {
    id: 'scopetree-run-root',
    ok: 'the scopetree-addressing documents use the absolute run-root path',
    run: scanScopetreeRunRootPaths,
    format: (o) => `checkout-relative scopetree path \`${o.match}\` in ${o.source} — use \`<run-root>/scopetree\``,
  },
  table('change-type', CHANGE_TYPE_CONTRACTS, 'change-type set matches references/scope-mode.md, CONTEXT.md, and lib/ledger.js'),
  {
    id: 'no-second-reader',
    ok: 'no hook parses a ledger header itself',
    run: scanHookLedgerParsers,
    format: contractGap,
  },
  {
    id: 'shell-spawn',
    ok: 'no shipped executable starts a shell by absolute path, starts bash, or uses the default shell',
    run: scanShellSpawn,
    format: contractGap,
  },
  {
    id: 'worktree-list-one-parser',
    ok: 'no shipped executable other than lib/git-spawn.js spawns `git worktree list` (INV-0198)',
    run: scanWorktreeListParsers,
    format: contractGap,
  },
  {
    id: 'test-seams',
    ok: 'no shipped JavaScript names a superdev test file, reads an environment variable no shipped document names (outside CLAUDE_), or reads or sets a SUPERDEV_ one, and no shipped Markdown names one (ADR 0207), except SUPERDEV_TEXT_EOF (the quoted-heredoc delimiter shipped references use) and SUPERDEV_STEER_FILE (ADR 0316)',
    run: scanTestSeams,
    format: contractGap,
  },
  {
    id: 'past-pr-skills',
    ok: 'review, document, submit-pr, ship, verify-ship, wrap-up, and publish-kb carry no `disable-model-invocation: true`, a verify-ship or wrap-up that names `--unattended` carries an **An `--unattended` argument.** paragraph whose opening line names `scope.js afk consent`, no `--from-ship` remains, and every start of ship in review-scope-mode.md, document, and every agent body, a `step: next ship` marker included, names `scope.js consent`, and every line of submit-pr that starts `/superdev:ship` with `--unattended` names `scope.js afk consent` (INV-0066, INV-0093, INV-0225, ADR 0268, ADR 0333)',
    run: scanPastPrSkills,
    format: contractGap,
  },
  {
    id: 'no-offer-start',
    ok: 'no shipped file names `start_session` or the offer marker line (ADR 0253)',
    run: scanNoOfferStart,
    format: (g) => `${g.source}:${g.line} names \`start_session\` or the offer marker line — superdev starts no session and makes no offer (ADR 0253)`,
  },
  {
    id: 'retired-scope-terms',
    ok: 'no shipped Markdown names `MLP`, "Minimal Lovable Product", or "rejected direction" (ADR 0289)',
    run: scanRetiredScopeTerms,
    format: (g) => `plugin/${g.source}:${g.line} names \`MLP\`, "Minimal Lovable Product", or "rejected direction" — write the run goal, and lead each cut with its horizon (ADR 0289)`,
  },
  {
    id: 'observation-causation',
    ok: 'no shipped Markdown decides an observation by whether the scope caused the defect (ADR 0325)',
    run: scanObservationCausation,
    format: (g) => `plugin/${g.source}:${g.line} decides an observation by whether the scope caused the defect — apply the relation test (scope-findings.md \`## Related defects\`, ADR 0325)`,
  },
  {
    id: 'no-ci-wait',
    ok: 'no shipped prose names a wait or a poll on CI: no `--watch`, no `gh run watch`, no sleep over a check or a status (INV-0192)',
    run: scanNoCiWait,
    format: (g) => `plugin/${g.source}:${g.line} names a wait or a poll on CI — the only wait on a check is \`scope.js ci --wait\`, bounded (INV-0192, ADR 0280)`,
  },
  {
    id: 'conduct-permission-modes',
    ok: 'the conduct skill and the afk skill name neither `bypassPermissions` nor `dontAsk` (INV-0224, INV-0226)',
    run: scanConductPermissionModes,
    format: (g) => `plugin/${g.source}:${g.line} names \`bypassPermissions\` or \`dontAsk\` — the conductor and the afk driver offer only \`auto\`, \`acceptEdits\`, and \`default\` (INV-0224, INV-0226)`,
  },
  {
    id: 'headless-bg-wait',
    ok: 'every `claude -p --` command line in the conduct skill and the afk skill sets `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0` (INV-0232)',
    run: scanHeadlessBgWait,
    format: (g) => `plugin/${g.source}:${g.line} starts \`claude -p\` without \`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0\` — the session would stop its background subagents ten minutes after its last turn (INV-0232)`,
  },
  {
    id: 'headless-deadline',
    ok: 'every `claude -p --` in the conduct skill and the afk skill is the command `scope.js child --deadline <…> --` runs (INV-0259)',
    run: scanHeadlessDeadline,
    format: (g) => `plugin/${g.source}:${g.line} starts \`claude -p\` outside \`scope.js child --deadline <…> --\` — a hung child would hold its driver without limit (INV-0259)`,
  },
  {
    id: 'no-base-branch-commit',
    ok: 'no shipped prose instructs a commit, a push, or a merge to the base branch, other than ship-step\'s `scope.js merge` and setup\'s push offer (INV-0001, ADR 0282)',
    run: scanNoBaseBranchCommit,
    format: (g) => `${g.source}:${g.line} instructs a commit, a push, or a merge to the base branch — no superdev command reaches the base branch that way (INV-0001, docs/invariants.md)`,
  },
  {
    id: 'conflict-conclusion-no-commit',
    ok: 'no shipped prose concludes a resolved merge conflict with `git commit`',
    run: scanConflictConclusionNoCommit,
    format: contractGap,
  },
  {
    id: 'dod-box-rule',
    ok: 'no shipped prose judges a Definition-of-Done line by its checkbox or calls a `ceiling:` line settled (INV-0190)',
    run: scanDodBoxRule,
    format: contractGap,
  },
  {
    id: 'plugin-root-quoted',
    ok: 'every shipped `node` call quotes the plugin-root path',
    run: scanPluginRootQuoted,
    format: contractGap,
  },
  {
    id: 'plugin-prefix-path',
    ok: "no shipped prose names a path with the repository's `plugin/` prefix",
    run: scanPluginPrefixPath,
    format: contractGap,
  },
  {
    id: 'merge-message-required',
    ok: 'no shipped prose instructs a local merge commit without a message (INV-0209)',
    run: scanMergeMessageRequired,
    format: contractGap,
  },
  {
    id: 'commit-format-owner',
    ok: 'no shipped prose writes `(Conventional Commits)` or `Conventional Commits` directly before header, title, message, or format (ADR 0284)',
    run: scanCommitFormatOwner,
    format: contractGap,
  },
  {
    id: 'code-management-no-force',
    ok: 'no code-management document invokes a force or bypass option on a merge call',
    run: scanNoForceMerge,
    format: contractGap,
  },
  {
    id: 'pr-title-heredoc',
    ok: 'no code-management document writes a pull-request title inline after `--title` (ADR 0284)',
    run: scanPrTitleHeredoc,
    format: contractGap,
  },
  {
    id: 'forgejo-tea-only',
    ok: 'no Forgejo backend document names a token env var, an `Authorization` header, or a curl call (ADR 0111)',
    run: scanTeaOnly,
    format: contractGap,
  },
  {
    id: 'github-wiki-gh-only',
    ok: 'neither the GitHub wiki seed nor the knowledge-base document names a token env var or an `Authorization` header',
    run: scanGithubWikiGhOnly,
    format: contractGap,
  },
  {
    id: 'kb-no-backend-call',
    ok: 'no document but publish-kb reaches a backend',
    run: scanKbNoBackendCall,
    format: contractGap,
  },
  {
    id: 'agent-tool-agnostic',
    ok: 'shipped agent prose names no concrete toolchain command',
    run: scanAgentToolAgnostic,
    format: contractGap,
  },
  {
    id: 'deploy-runner-exclusivity',
    ok: "no skill, agent, or reference but ship's own names a deploy target's command as something it runs (INV-0098)",
    run: scanDeployRunnerExclusivity,
    format: contractGap,
  },
  {
    id: 'ship-no-opens-pr',
    ok: 'no shipped surface pairs `/superdev:ship` with opening the pull request — submit-pr opens it, ship only merges',
    run: scanShipNoOpensPr,
    format: contractGap,
  },
  {
    id: 'derive-no-dod',
    ok: "plan's derive dispatch hands final-reviewer no Definition of Done, and derive mode reads none (INV-0158)",
    run: scanDeriveNoDod,
    format: contractGap,
  },
  {
    id: 'unmapped-paths-form',
    ok: 'no shipped document proposes a `{paths}` form to a runner that maps nothing',
    run: scanUnmappedPathsForms,
    format: contractGap,
  },
  {
    id: 'doc-setup-no-test-run',
    ok: 'neither /superdev:document nor /superdev:setup instructs a test run (INV-0175)',
    run: scanDocSetupNoTestRun,
    format: contractGap,
  },
  {
    id: 'implement-no-full-run',
    ok: "neither implement's base step, run handoff, nor either execution playbook instructs a full or whole-repo run (INV-0128)",
    run: scanImplementNoFullRun,
    format: contractGap,
  },
  {
    id: 'background-rule-names-limit',
    ok: "no shipped prose states the background rule against an unnamed Bash limit, so it names the ceiling (ADR 0232)",
    run: scanBackgroundRuleNamesLimit,
    format: contractGap,
  },
  {
    id: 'observation-no-suite-run',
    ok: "the scope review's observation concept names no suite run as a source, so a failing test in one joins the fix list (INV-0157)",
    run: scanObservationNoSuiteRun,
    format: contractGap,
  },
  {
    id: 'scope-review-no-full-run',
    ok: 'no scope-review document instructs a full or whole-repo run outside the ad-hoc clause the operator asks for: ship takes the full-suite evidence (ADR 0255, INV-0193)',
    run: scanScopeReviewNoFullRun,
    format: contractGap,
  },
  {
    id: 'root-no-inventory',
    ok: 'the root AGENTS.md names no lib module, test suite, or superdev agent: it describes each growing set by its rule',
    run: scanRootNoInventory,
    format: contractGap,
  },
  {
    id: 'unterminated-fence',
    ok: 'every fenced code block in the Markdown below plugin/, the ADRs, docs/invariants.md, and CONTEXT.md closes, so no fence-masking check reads past a fence that runs to end of file',
    run: scanUnterminatedFences,
    format: (g) => `${g.source}:${g.line} opens a fenced code block that never closes — every fence-masking drift check reads nothing below it`,
  },
  {
    id: 'call-citations',
    ok: 'every shipped citation of a store or code-host call names a `## ` heading that holds the call in every seed of its family, a call whose heading differs between seeds excepted',
    run: scanCallCitations,
    format: (g) =>
      `${g.source}:${g.line} cites the **${g.call}** call ${g.named.length ? `under ${g.named.map((h) => `\`## ${h}\``).join(', ')}, which no seed family holds it under in every seed` : 'with no `## ` heading'} — name the seed heading that holds it, so \`scope.js section\` fetches it`,
  },
  {
    id: 'no-fail-to-pass',
    ok: 'no file under plugin/ or mods/superdev-view/ names the removed fail-to-pass run, its verbs, its outcomes, or its findings (INV-0237)',
    run: scanNoFailToPass,
    format: (g) => `${g.source}:${g.line} names the removed fail-to-pass run, a verb, an outcome, or a finding — the run is gone, and a reviewer judges whether a test detects its change (INV-0237)`,
  },
  {
    id: 'no-retired-trace',
    ok: 'neither a file under plugin/ nor docs/known-issues.md names a retired run-trace hook, module, reference, verb, flag, record kind, or finding (ADR 0328)',
    run: scanNoRetiredTrace,
    format: (g) => `${g.source}:${g.line} names a retired run-trace hook, module, reference, verb, flag, record kind, or finding — the hook-written half of the run trace is gone (ADR 0328)`,
  },
  {
    id: 'no-tool-named-store-text',
    ok: 'no file under plugin/ holds a removed store text that names superdev (INV-0269)',
    run: scanNoToolNamedStoreText,
    format: (g) => `${g.source}:${g.line} holds a removed store text that names superdev — write the tool-neutral text \`references/neutral-text.md\` states (INV-0269)`,
  },
  {
    id: 'no-tool-named-template',
    ok: 'no backend seed and no document template setup writes names superdev, its script, hook, agent, module, skill, or reference files, or a decision or invariant id (INV-0269)',
    run: scanNoToolNamedTemplate,
    format: (g) => {
      if (g.noSeeds) return `${g.source} leaves no backend seed — the \`no-tool-named-template\` check would read none`;
      if (g.noFence) return `${g.source} holds no fenced line — the \`no-tool-named-template\` check would read no template there`;
      return `${g.source}:${g.line} names \`${g.name}\` in a document template — write the tool-neutral text \`references/neutral-text.md\` states (INV-0269)`;
    },
  },
  {
    id: 'shipped-citations',
    ok: "no listed installed instruction points to superdev's own glossary for a term or cites a superdev ADR, invariant, or known issue (INV-0286)",
    // `runChecks` passes the root alone; the scanner reads its own list of documents.
    run: (root) => scanShippedCitations(root),
    format: (g) => `${g.source}:${g.line} cites a document an install lacks: ${g.text} — state the rule, or name the installed file and section that defines the term (INV-0286)`,
  },
];
