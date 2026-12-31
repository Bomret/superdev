'use strict';

// Selftest suite: the scanners over the base-branch, ship, and derive wording (`scanners/base-branch-ship.js`), the CI-wait
// forms in every spelling of a check or status word included. Run by ./index.js.

const {
  scanNoBaseBranchCommit,
  scanShipNoOpensPr,
  scanPastPrSkills,
  scanNoOfferStart,
  scanNoCiWait,
  scanDeriveNoDod,
  scanDeployRunnerExclusivity,
  scanConflictConclusionNoCommit,
  scanAgentToolAgnostic,
} = require('../scanners');

module.exports = ({ assert, fixture, found }) => {
  // --- no-base-branch-commit (INV-0001): no shipped file under skills/ or references/ instructs a commit,
  // a push, or a merge to the base branch ---

  const noBase = (files) => found(scanNoBaseBranchCommit(fixture(files)));

  // a base-branch commit instruction is flagged, by file and line
  const offenders5d = noBase({
    'skills/plan/SKILL.md':
      'Ask the interview questions first.\n' +
      '**Commit the durable design docs** you wrote — `CONTEXT.md`, any ADRs (`docs/adr/`) — to the base branch.\n',
  });
  assert.equal(offenders5d.length, 1, 'flags the base-branch commit instruction');
  assert.equal(offenders5d[0].source, 'skills/plan/SKILL.md', 'names plan.md');
  assert.equal(offenders5d[0].line, 2, 'names the line the instruction starts on');

  // a caution *against* committing onto the base branch is not a violation
  assert.equal(
    noBase({
      'references/prototype.md':
        'Commit the prototype itself to a throwaway branch off the base — never onto the base branch — ' +
        'and leave a pointer to that branch where the decision landed.\n',
    }).length,
    0,
    'a never-onto-base caution is not itself a violation',
  );

  // a `push-only` PR-posture value near an unrelated "base branch" config field is not a violation
  assert.equal(
    noBase({
      'skills/setup/SKILL.md':
        'Confirm the default PR posture (`draft` | `ready` | `push-only`) and the\n' +
        '**base branch** (default `main`).\n',
    }).length,
    0,
    'a `push-only` config value near an unrelated base-branch field is not flagged',
  );

  // a `never` negating something else entirely is a live bypass, not a caution
  assert.equal(
    noBase({ 'skills/plan/SKILL.md': 'Commit the docs now (never mind the formatting) directly to the base branch.\n' }).length,
    1,
    'a `never` far from "base branch" does not excuse the instruction',
  );

  // the base branch named by its own configured name is still a target
  const offenders5h = noBase({
    'docs/agents/code-management.md': '- **Base branch:** `main`.\n',
    'skills/ship/SKILL.md': 'Commit the design docs directly onto `main`.\n',
    'references/run-init.md': 'git push origin main\n',
  });
  assert.equal(offenders5h.length, 2, 'flags both the backtick-named and the `origin`-pushed base branch');
  assert.deepEqual(
    offenders5h.map((g) => g.source).sort(),
    ['references/run-init.md', 'skills/ship/SKILL.md'],
    'names both offending files',
  );

  // an ordinary, non-git use of the base branch's own name is not a violation
  assert.equal(
    noBase({
      'docs/agents/code-management.md': '- **Base branch:** `main`.\n',
      'skills/status/SKILL.md':
        'Resolve the checkout once, not per anchor: the main checkout is the PARENT of the scopetree, and ' +
        'a run root never commits anything there.\n',
    }).length,
    0,
    'the adjective "main" near an unrelated commit is not flagged',
  );

  // simplicity: the sliding window is 4 lines / 150 chars — a heuristic, not a parser
  assert.equal(
    noBase({ 'skills/plan/SKILL.md': 'Commit\nthe\ndurable\ndesign\ndocs to the base branch.\n' }).length,
    0,
    'known ceiling: a 5-line-split instruction is missed',
  );

  // a `never` that negates the verb itself is a caution too
  assert.equal(noBase({ 'references/prototype.md': 'Never commit prototype code to the base branch.\n' }).length, 0, 'a never-before-the-verb caution is not a violation');
  assert.equal(noBase({ 'references/prototype.md': 'Never push a prototype branch to the base branch.\n' }).length, 0, 'a never-before-the-verb push caution is not a violation');
  assert.equal(
    noBase({ 'references/prototype.md': 'Do the work. This is fine, but never\ncommit it to the base branch afterwards.\n' }).length,
    0,
    'a never-before-the-verb caution split across a line break is not a violation',
  );

  // a genuine violation later in the same file is still reported after an excused caution
  const offenders5lc = noBase({
    'references/prototype.md':
      'Do the work. This is fine, but never\n' +
      'commit it to the base branch afterwards.\n' +
      'Later, actually commit this straight to the base branch for real.\n',
  });
  assert.equal(offenders5lc.length, 1, 'the later real violation is reported, not masked by the earlier caution');
  assert.equal(offenders5lc[0].line, 3, 'names the line the real violation starts on');

  // an excused match earlier on the same line hides no later real one
  const sameLine = noBase({
    'references/prototype.md': 'Never commit to the base branch by hand; push to the base branch once review passes.\n',
  });
  assert.equal(sameLine.length, 1, 'the push after an excused commit on the same line is reported');
  assert.equal(sameLine[0].line, 1, 'names the line both sit on');
  // a verb inside an excused match's lazy span is tried on its own
  assert.equal(
    noBase({ 'references/prototype.md': 'Never commit the docs, and merge the scope branch to the base branch.\n' }).length,
    1,
    'a verb inside the excused match\'s span is tried as its own start',
  );
  // a `never` before a verb list excuses every verb in the list
  assert.equal(noBase({ 'references/prototype.md': 'Never commit or push to the base branch.\n' }).length, 0, 'a never before `commit or push` excuses both verbs');
  assert.equal(
    noBase({ 'references/prototype.md': 'Never commit, push, or merge to the base branch.\n' }).length,
    0,
    'a never before `commit, push, or merge` excuses every verb',
  );
  // several verbs aimed at one target are one instance
  assert.equal(noBase({ 'skills/plan/SKILL.md': 'Commit and push the docs to the base branch.\n' }).length, 1, 'two verbs on one target are reported once');
  // one physical instance, re-found by every window that holds it, is reported once
  assert.equal(
    noBase({ 'skills/plan/SKILL.md': 'One.\nTwo.\nThree.\nCommit the docs to the base branch.\nFive.\nSix.\n' }).length,
    1,
    'one physical instance is reported once',
  );

  // `merge` is a base-branch verb too (ADR 0096); ship's own merge through `scope.js merge` is an admitted site
  assert.equal(noBase({ 'skills/plan/SKILL.md': 'Merge the finished work straight into the base branch yourself.\n' }).length, 1, 'flags a merge-to-base instruction outside ship');
  assert.equal(
    noBase({ 'agents/ship-step.md': 'Then squash-merge it into the base branch through `scope.js merge`, pinned to that head.\n' }).length,
    0,
    "ship-step's own merge onto base through the verb is admitted",
  );
  assert.equal(
    noBase({ 'skills/ship/SKILL.md': 'Then squash-merge it into the base branch through `scope.js merge`, pinned to that head.\n' }).length,
    1,
    'the verb wording outside ship-step is no excuse',
  );
  assert.equal(
    noBase({ 'agents/ship-step.md': 'Then squash-merge it into the base branch through the host\'s merge API, pinned to that head.\n' }).length,
    1,
    'a host merge API call is no admitted wording',
  );
  assert.equal(
    noBase({ 'agents/ship-step.md': 'Merge the scope branch straight into the base branch yourself.\n' }).length,
    1,
    "ship-step's file is not itself an excuse — only the verb wording is",
  );
  assert.equal(
    noBase({ 'agents/other-step.md': 'Commit the docs to the base branch.\n' }).length,
    1,
    'an agent body is walked too',
  );
  assert.equal(
    noBase({ 'agents/other-step.md': 'Commit the docs to the default branch.\n' }).length,
    1,
    'the words "default branch" name the base too',
  );
  assert.equal(
    noBase({ 'agents/ship-step.md': 'Merge base into the scope branch, in the scope checkout, by its literal absolute path.\n' }).length,
    0,
    "ship's own base-into-scope-branch merge is never mistaken for a commit onto base",
  );
  const pushOffer = '- **Push to the current branch.** Commit in the checkout and push it, the base branch included.\n';
  assert.deepEqual(
    noBase({ 'skills/setup/SKILL.md': pushOffer }),
    [],
    "setup's push offer onto base is admitted by its label (ADR 0282)",
  );
  assert.deepEqual(
    noBase({ 'skills/setup/SKILL.md': `Commit the configuration straight onto the base branch.\n${pushOffer}Push the rest to the base branch.\n` }),
    [{ source: 'skills/setup/SKILL.md', line: 1 }, { source: 'skills/setup/SKILL.md', line: 3 }],
    "setup's file is not itself an excuse, and neither is the label on a neighboring line",
  );
  assert.equal(
    noBase({ 'skills/setup/SKILL.md': 'Commit and push it, the base branch included (INV-0001, ADR 0282).\n' }).length,
    1,
    'the ADR 0282 citation admits nothing',
  );
  assert.equal(
    noBase({ 'skills/plan/SKILL.md': pushOffer }).length,
    1,
    "the push offer's label outside setup is no excuse",
  );

  // --- ship-no-opens-pr: no shipped surface pairs `/superdev:ship` with opening the pull request
  // (ADR 0096) ---

  assert.equal(
    scanShipNoOpensPr(
      fixture({
        'skills/submit-pr/SKILL.md': '`/superdev:submit-pr` pushes the scope branch and opens the pull request.\n',
        'README.md':
          'Once the pull request is reviewed, `/superdev:ship` merges it, closes the scope anchor, and cleans up the run.\n',
      }),
    ).length,
    0,
    'ship paired with "merges" and submit-pr paired with "opens" are both clean',
  );
  for (const rel of ['skills/ship/SKILL.md', 'agents/doc-writer.md', 'references/scope-mode.md']) {
    const gaps = found(scanShipNoOpensPr(fixture({ [rel]: '`/superdev:ship` opens the pull request and merges it in one step.\n' })));
    assert.equal(gaps.length, 1, `catches the pairing in ${rel}`);
    assert.equal(gaps[0].source, rel, `names ${rel}`);
  }
  assert.equal(
    found(scanShipNoOpensPr(fixture({ 'docs/adr/0096-example.md': '`/superdev:ship` opens the pull request.\n' }))).length,
    0,
    'docs/adr/ is history, not a shipped surface',
  );
  assert.equal(
    scanShipNoOpensPr(
      fixture({
        'README.md': 'Once `/superdev:submit-pr` opens the pull request, `/superdev:ship` merges it and closes the anchor.\n',
      }),
    ).length,
    0,
    '`/superdev:submit-pr` opens it, `/superdev:ship` merely mentioned afterward, stays clean',
  );
  assert.deepEqual(
    scanShipNoOpensPr(fixture({ 'skills/ship/SKILL.md': '`/superdev:ship` merges the pull request.\n' })),
    [],
    'no README.md is no gap',
  );
  assert.deepEqual(
    scanShipNoOpensPr(fixture({ 'README.md': '`/superdev:ship` opens the pull request.\n' })),
    [],
    'a README.md is not read',
  );

  // --- no walker over shipped prose reads an AGENTS.md at any depth (ADR 0189) ---

  const agentsOffender = (text) => ({
    'skills/AGENTS.md': text,
    'skills/ship/deep/AGENTS.md': text,
    'agents/AGENTS.md': text,
    'references/AGENTS.md': text,
    'references/sub/AGENTS.md': text,
  });
  assert.deepEqual(
    scanShipNoOpensPr(fixture(agentsOffender('`/superdev:ship` opens the pull request.\n'))),
    [],
    'ship-no-opens-pr reads no AGENTS.md',
  );
  assert.deepEqual(
    noBase(agentsOffender('Merge the work straight into the base branch yourself.\n')),
    [],
    'no-base-branch-commit reads no AGENTS.md',
  );
  assert.deepEqual(
    found(scanDeployRunnerExclusivity(fixture(agentsOffender("Run the deploy target's command.\n")))),
    [],
    'deploy-runner-exclusivity reads no AGENTS.md',
  );
  assert.deepEqual(
    found(scanConflictConclusionNoCommit(fixture(agentsOffender('Conclude the resolved conflict with `git commit`.\n')))),
    [],
    'a proseDocuments walker reads no AGENTS.md',
  );
  assert.deepEqual(
    found(scanAgentToolAgnostic(fixture(agentsOffender('Run `bun run test` first.\n')))),
    [],
    'agent-tool-agnostic reads no AGENTS.md',
  );

  // --- derive-no-dod: plan's derive dispatch hands no Definition of Done, and final-reviewer's derive
  // mode reads none (INV-0158, ADR 0158) ---

  const derivePlan = (bullet) =>
    '- **Write the draft** to `.superdev/dod-draft-<slug>.md` in the invoking checkout.\n' +
    `- **Dispatch \`superdev:final-reviewer\` in derive mode** in the background. ${bullet}\n` +
    '  It returns every derived criterion.\n' +
    '- **Compare** the result against `.superdev/dod-draft-<slug>.md`, the drafted Definition of Done.\n';
  const deriveAgent = (body) =>
    `## Derive mode\n\n${body}\n\n## Read-only review\n\nOpen \`<run-root>/dod.md\` and the DoD path.\n`;
  const deriveFixture = (plan, agent) =>
    fixture({ 'skills/plan/SKILL.md': plan, 'agents/final-reviewer.md': agent });
  assert.deepEqual(
    scanDeriveNoDod(deriveFixture(derivePlan('Hand it the problem statement and no Definition of Done.'), deriveAgent('Read no Definition of Done by any route.'))),
    [],
    'the draft named outside the dispatch bullet, and dod.md named outside derive mode, are clean',
  );
  for (const bullet of [
    'Hand it the path `.superdev/dod-draft-<slug>.md`.',
    'Hand it the **path** of the drafted Definition of Done, never inlined.',
    'Hand it the DoD path.',
  ]) {
    const gaps = found(scanDeriveNoDod(deriveFixture(derivePlan(bullet), deriveAgent('Read no Definition of Done.'))));
    assert.equal(gaps.length, 1, `catches a dispatch bullet that hands a Definition of Done: ${bullet}`);
    assert.equal(gaps[0].source, 'skills/plan/SKILL.md', 'names plan');
  }
  for (const body of ['**Then** open the DoD path.', 'Read no other `dod.md`.', 'Then open the Definition of Done.']) {
    const gaps = found(scanDeriveNoDod(deriveFixture(derivePlan('Hand it no Definition of Done.'), deriveAgent(body))));
    assert.equal(gaps.length, 1, `catches derive mode reading a Definition of Done: ${body}`);
    assert.equal(gaps[0].source, 'agents/final-reviewer.md', 'names final-reviewer');
  }
  assert.equal(
    found(scanDeriveNoDod(deriveFixture('- **Write the draft** somewhere.\n', deriveAgent('Read no Definition of Done.')))).length,
    1,
    'a plan with no derive dispatch bullet is a gap, so a renamed bullet cannot pass vacuously',
  );
  assert.equal(
    found(scanDeriveNoDod(deriveFixture(derivePlan('Hand it no Definition of Done.'), '## Read-only review\n\nx\n'))).length,
    1,
    'a final-reviewer with no `## Derive mode` section is a gap',
  );

  // --- past-pr-skills (ADR 0253, INV-0066, INV-0093): every skill a chain start reaches, and publish-kb,
  // is model-invocable, verify-ship and wrap-up gate `--unattended` in a paragraph naming scope.js afk consent
  // (INV-0225), and no `--from-ship` remains ---

  const humanSkill = (extra) => ['---', 'name: x', 'disable-model-invocation: true', '---', '', extra, ''].join('\n');
  const openSkill = (extra) => ['---', 'name: x', '---', '', extra, ''].join('\n');
  const pastPr = (files) => found(scanPastPrSkills(fixture(files)));
  for (const name of ['review', 'document', 'submit-pr', 'ship', 'verify-ship', 'wrap-up', 'publish-kb']) {
    assert.equal(pastPr({ [`skills/${name}/SKILL.md`]: openSkill('Body.') }).length, 0, `${name} on the model-invocable surface is clean`);
    assert.equal(pastPr({ [`skills/${name}/SKILL.md`]: humanSkill('Body.') }).length, 1, `${name} off the model-invocable surface is caught`);
    assert.equal(
      pastPr({ [`skills/${name}/SKILL.md`]: openSkill('Body.\ndisable-model-invocation: true\n') }).length,
      0,
      `${name}: the key outside the frontmatter does not count`,
    );
  }
  assert.equal(
    pastPr({ 'skills/ship/SKILL.md': humanSkill('Body.').replace(/\n/g, '\r\n') }).length,
    1,
    'a skill with Windows line endings is held to the rule',
  );
  assert.equal(pastPr({ 'skills/ship/SKILL.md': openSkill('It refuses an `--unattended` argument.') }).length, 0, 'ship may name --unattended to refuse it');
  for (const name of ['verify-ship', 'wrap-up']) {
    const rel = `skills/${name}/SKILL.md`;
    assert.equal(pastPr({ [rel]: openSkill('Pass --unattended.') }).length, 1, `${name} naming --unattended with no gating paragraph is caught`);
    assert.equal(
      pastPr({ [rel]: openSkill('**An `--unattended` argument.** Take it out of `$ARGUMENTS`. Refuse it.') }).length,
      1,
      `${name}: an --unattended paragraph that names no scope.js afk consent is caught`,
    );
    assert.equal(
      pastPr({ [rel]: openSkill('**An `--unattended` argument.** Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" afk consent <scope>`.\n\nStart wrap-up with `--unattended`.') }).length,
      0,
      `${name}: a paragraph naming scope.js afk consent is clean, and other --unattended lines are not checked`,
    );
    assert.equal(
      pastPr({ [rel]: openSkill('Run scope.js afk consent <scope>. Pass --unattended.') }).length,
      1,
      `${name}: the verb outside the paragraph does not count`,
    );
    assert.equal(
      pastPr({ [rel]: openSkill('**An `--unattended` argument.** Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" consent <scope>`.') }).length,
      1,
      `${name}: the carried-consent verb scope.js consent is no afk consent`,
    );
  }
  for (const rel of ['skills/ship/SKILL.md', 'skills/verify-ship/SKILL.md', 'references/response-shapes.md']) {
    assert.equal(pastPr({ [rel]: openSkill('Add `--from-ship` to the call.') }).length, 1, `${rel} naming --from-ship is caught`);
  }
  // A start of ship from review or document names the consent verb on the same line (ADR 0268).
  for (const rel of ['references/review-scope-mode.md', 'references/document-procedure.md', 'skills/document/SKILL.md']) {
    assert.equal(pastPr({ [rel]: openSkill('- **Submitted** → start `/superdev:ship <scope>`.') }).length, 1, `${rel}: a ship start without scope.js consent is caught`);
    assert.equal(pastPr({ [rel]: openSkill('Start `/superdev:ship <scope>` next.') }).length, 1, `${rel}: a capitalized ship start without scope.js consent is caught`);
    assert.equal(
      pastPr({ [rel]: openSkill('- **Submitted** → ask `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" consent --root <run-root>` first. `carried` → start `/superdev:ship <scope>`.') }).length,
      0,
      `${rel}: a ship start beside scope.js consent is clean`,
    );
    assert.equal(pastPr({ [rel]: openSkill('- **Submitted** → print `/superdev:ship <scope>`.') }).length, 0, `${rel}: a printed ship is no start`);
  }
  // A step agent's ship start, in the agents directory, names the consent verb too (ADR 0333): its marker `step: next ship`
  // and a backticked start both count.
  assert.equal(pastPr({ 'agents/review-step.md': openSkill('- `step: next ship <scope>` at `submitted`.') }).length, 1, 'a step marker naming a ship next without scope.js consent is caught');
  assert.equal(pastPr({ 'agents/other-step.md': openSkill('At `submitted` start `/superdev:ship <scope>`.') }).length, 1, 'any agent body\'s ship start without scope.js consent is caught');
  assert.equal(
    pastPr({ 'agents/review-step.md': openSkill('- `step: next ship <scope>` when `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" consent --root <run-root>` prints `carried`.') }).length,
    0,
    'a step marker beside scope.js consent is clean',
  );
  assert.equal(pastPr({ 'agents/review-step.md': openSkill('Print `/superdev:ship <scope>`.') }).length, 0, 'a printed ship in an agent body is no start');
  assert.equal(
    pastPr({ 'agents/review-step.md': openSkill('- `step: next ship <scope>` when `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" afk consent <scope>` prints `consent`.') }).length,
    1,
    'an attended step marker that names only the afk consent verb is caught',
  );
  // Submit-pr's unattended ship start names the afk consent verb on the same line (INV-0225).
  const afkRel = 'agents/submit-pr-step.md';
  assert.equal(pastPr({ [afkRel]: openSkill('`scope.js consent` → start `/superdev:ship <scope> --unattended`.') }).length, 1, 'an unattended ship start without scope.js afk consent is caught');
  assert.equal(
    pastPr({ [afkRel]: openSkill('Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" afk consent <scope>`; `consent` → start `/superdev:ship <scope> --unattended`.') }).length,
    0,
    'an unattended ship start beside scope.js afk consent is clean',
  );
  assert.equal(pastPr({ [afkRel]: openSkill('`scope.js consent` → end `step: next ship <scope> --unattended`.') }).length, 1, 'an unattended step marker without scope.js afk consent is caught');
  assert.equal(
    pastPr({ [afkRel]: openSkill('Where `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" afk consent <scope>` prints `consent`, end `step: next ship <scope> --unattended`.') }).length,
    0,
    'an unattended step marker beside scope.js afk consent is clean',
  );
  assert.equal(pastPr({ [afkRel]: openSkill('The yes → start `/superdev:ship <scope>` per `scope.js consent` and the chain start.') }).length, 0, 'the attended ship start needs no afk consent verb');

  // --- no-offer-start (ADR 0253): no shipped file names the session tool or the offer's marker line;
  // the bare word "offer" stays free ---

  const noOffer = (files) => found(scanNoOfferStart(fixture(files)));
  assert.equal(
    noOffer({ 'plugin/references/response-shapes.md': 'Call `mcp__ccd_session__start_session` once.\n' }).length,
    1,
    'a shipped reference naming start_session is caught',
  );
  assert.equal(
    noOffer({ 'plugin/skills/ship/SKILL.md': 'The prompt ends with `A superdev offer started this session.`\n' }).length,
    1,
    'a shipped skill naming the offer marker line is caught',
  );
  assert.equal(
    noOffer({ 'plugin/skills/plan/SKILL.md': '**The intent offer.** Applies to every plan. Offer two sources together, in one offer.\n' }).length,
    0,
    "plan's intent offer passes: the bare word is no forbidden form",
  );

  // --- no-ci-wait (INV-0192): no shipped prose names a wait or a poll on CI ---

  const noWait = (files) => found(scanNoCiWait(fixture(files)));
  assert.equal(noWait({ 'plugin/skills/ship/SKILL.md': 'Run `gh pr checks 12 --watch` until it settles.\n' }).length, 1, 'gh pr checks --watch is caught');
  assert.equal(noWait({ 'plugin/references/code-management-github.md': 'Then `gh run watch <id>`.\n' }).length, 1, 'gh run watch is caught');
  assert.equal(noWait({ 'plugin/skills/review/SKILL.md': 'sleep 30 and read the check status again.\n' }).length, 1, 'a sleep-and-reread loop is caught');
  // A capitalized or plural check or status word is caught, the sleep before it and after it.
  for (const [label, text] of [
    ['Checks, the sleep before', 'sleep 30, then read the Checks again.\n'],
    ['Statuses, the sleep before', 'sleep 30, then read the Statuses again.\n'],
    ['Checks, the sleep after', 'Read the Checks, then sleep 30.\n'],
    ['Statuses, the sleep after', 'Read the Statuses, then sleep 30.\n'],
  ]) {
    assert.equal(noWait({ 'plugin/skills/ship/SKILL.md': text }).length, 1, `a wait over ${label} is caught`);
  }
  assert.equal(
    noWait({ 'plugin/skills/ship/SKILL.md': 'A named check still pending refuses, naming the SHA.\n', 'plugin/lib/run-digest.js': 'sleep(5); // status\n' }).length,
    0,
    'a pending refusal and shipped code pass',
  );
  assert.equal(
    noWait({ 'plugin/skills/ship/SKILL.md': '```sh\nuntil gh pr checks 12; do\n  sleep 30\ndone\n```\n' }).length,
    1,
    'a CI wait loop written over several lines is caught',
  );
  assert.equal(
    noWait({ 'plugin/skills/ship/SKILL.md': '```sh\nwhile ! gh pr checks 12; do\n\n  sleep 30\ndone\n```\n' }).length,
    1,
    'a CI wait loop whose loop and sleep lines a blank line separates is caught',
  );
  assert.equal(
    noWait({
      'plugin/references/test-selection.md':
        "wait with `timeout 170 sh -c 'until grep -q \"^exit=\" \"$f\"; do sleep 5;\ndone'`, repeated until the file holds the line.\n",
      'plugin/references/knowledge-base-forgejo.md':
        '```sh\nwhile :; do\n  status=$?\n  [ \"$status\" -eq 0 ] && exit 0\n  p=$((p + 1))\ndone\n```\n',
    }).length,
    0,
    'a local loop on a run file and a pagination loop pass',
  );
};
