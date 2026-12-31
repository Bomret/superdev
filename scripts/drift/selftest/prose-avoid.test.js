'use strict';

// Selftest suite: the scanners that forbid a form in shipped prose (`scanners/prose-avoid.js`) — a toolchain
// command, a force merge, a deploy-run claim, a backend call. Run by ./index.js.

const {
  scanKbNoBackendCall,
  scanAgentToolAgnostic,
  scanUnmappedPathsForms,
  scanNoForceMerge,
  scanPrTitleHeredoc,
  scanConflictConclusionNoCommit,
  scanTeaOnly,
  scanGithubWikiGhOnly,
  scanDeployRunnerExclusivity,
  scanDocSetupNoTestRun,
  scanImplementNoFullRun,
  scanObservationNoSuiteRun,
  scanScopeReviewNoFullRun,
  scanBackgroundRuleNamesLimit,
  scanDodBoxRule,
  scanPluginRootQuoted,
  scanPluginPrefixPath,
  scanMergeMessageRequired,
  scanCommitFormatOwner,
  scanRetiredScopeTerms,
  scanObservationCausation,
  scanConductPermissionModes,
  scanHeadlessBgWait,
  scanHeadlessDeadline,
} = require('../scanners');

module.exports = ({ assert, path, fixture, found, realRoot }) => {
  // --- agent-tool-agnostic: shipped agent prose names no concrete toolchain command ---

  assert.equal(
    scanAgentToolAgnostic(
      fixture({
        'agents/implementer.md':
          'Pipe noisy commands (`<test command> 2>&1 | tail -20`). Read `references/test-selection.md` ' +
          'and run the command it selects.\n',
      }),
    ).length,
    0,
    'the neutral placeholder yields no gap',
  );
  assert.equal(
    scanAgentToolAgnostic(fixture({ 'skills/setup/SKILL.md': 'e.g. `npm test`, `pytest -q`, `cargo test`\n' })).length,
    0,
    'skills/ examples stay out of scope',
  );
  const taGaps = scanAgentToolAgnostic(fixture({ 'agents/implementer.md': 'Pipe noisy commands (`bun run test 2>&1 | tail -20`).\n' }));
  assert.equal(taGaps.length, 1, 'flags a maintainer toolchain command in agent prose');
  assert.equal(taGaps[0].source, path.join('agents', 'implementer.md'), 'names the agent file');
  assert.match(taGaps[0].expectation, /bun run test/, 'the gap quotes the command it found');
  assert.equal(
    scanAgentToolAgnostic(fixture({ 'agents/new-agent.md': 'Re-run with `pytest -q`.\n' })).length,
    1,
    'a new agent file and a bare runner name are both caught',
  );

  // --- code-management-no-force (#683, INV-0092) ---

  const noForce = (files) => found(scanNoForceMerge(fixture(files)));
  const forceMergeGaps = noForce({ 'references/code-management-forgejo.md': 'POST .../merge with `{ "force_merge": true }`\n' });
  assert.equal(forceMergeGaps.length, 1, 'catches an actual `force_merge: true` invocation');
  assert.match(forceMergeGaps[0].expectation, /force_merge: true/, 'names the option');
  assert.equal(noForce({ 'references/code-management-forgejo.md': '{ "force_merge": true }\n' }).length, 1, 'catches `"force_merge": true` in JSON');
  assert.equal(noForce({ 'references/code-management-github.md': '`gh pr merge --squash --admin 42`\n' }).length, 1, 'catches an actual `--admin` invocation');
  assert.equal(
    noForce({ 'references/code-management-forgejo.md': 'Never send `force_merge` — this seed never sets it.\n' }).length,
    0,
    'a caution naming the forbidden option is not an invocation',
  );
  assert.equal(
    noForce({ 'references/code-management-github.md': 'Never pass `--admin` — this seed never sends it.\n' }).length,
    0,
    'the same caution shape passes for the GitHub option',
  );
  // a fenced invocation is an invocation; a fenced caution is still a caution
  assert.equal(
    noForce({ 'docs/agents/code-management.md': '```sh\ngh pr merge 42 --squash --admin\n```\n' }).length,
    1,
    'catches a fenced `--admin` invocation',
  );
  assert.equal(
    noForce({ 'docs/agents/code-management.md': '```json\n{"force_merge": true}\n```\n' }).length,
    1,
    'catches a fenced `"force_merge": true`',
  );
  assert.equal(
    noForce({ 'docs/agents/code-management.md': '```sh\n# never pass --admin\n```\n' }).length,
    0,
    'a fenced caution is not an invocation',
  );

  // --- pr-title-heredoc (ADR 0284) ---

  const prTitle = (files) => found(scanPrTitleHeredoc(fixture(files)));
  const inlineTitleGaps = prTitle({ 'references/code-management-github.md': '`gh pr create --base main --title "<title>" --body-file f`\n' });
  assert.equal(inlineTitleGaps.length, 1, 'catches an inline `--title "<title>"`');
  assert.match(inlineTitleGaps[0].expectation, /--title "<title>"/, 'the gap quotes the inline title');
  assert.equal(
    prTitle({ 'references/code-management-forgejo.md': 'tea pulls create\n  --title "feat: add it" --description-file -\n' }).length,
    1,
    'catches an inline literal title after a line break',
  );
  assert.equal(prTitle({ 'docs/agents/code-management.md': '```sh\ngh pr create --title=$title\n```\n' }).length, 1, 'catches a fenced unquoted `$title`');
  assert.equal(
    prTitle({
      'references/code-management-github.md': '`gh pr create --title "$title" --body-file <file>`\n',
      'references/code-management-forgejo.md': '`tea pulls create\n  --title "${title}" --description-file -`\n',
      'docs/agents/code-management.md': 'pass `--title "$title"`, set from a quoted heredoc; the `--title` flag takes it\n',
    }).length,
    0,
    'a quoted `$title` or `${title}`, and a bare `--title` mention, pass',
  );
  assert.equal(prTitle({ 'references/code-management-github.md': '`gh pr create --title "$title-x"`\n' }).length, 1, 'a quoted variable with text after it is inline text');

  // --- conflict-conclusion-no-commit (ADR 0123) ---

  const conclusionLine = 'conclude a resolved conflict with `git -C <run-root>/scopetree merge --continue`';
  for (const [rel, body] of [
    ['references/implement-full.md', `${conclusionLine}, or \`git -C <run-root>/scopetree commit --no-edit\`.\n`],
    ['references/merge-conflicts.md', 'Stage the files, then run `git commit --no-edit`.\n'],
    ['skills/implement/SKILL.md', 'Once resolved, conclude it with\n`git -C <run-root>/scopetree commit`.\n'],
    ['agents/implementer.md', 'To conclude the merge, run `git commit` in the scopetree.\n'],
    ['references/implement-full.md', `${conclusionLine}. Or commit the merge with \`git -C <run-root>/scopetree commit\`.\n`],
    ['skills/implement/SKILL.md', 'Then commit the merge with `git commit`.\n'],
  ]) {
    const gaps = scanConflictConclusionNoCommit(fixture({ [rel]: body }));
    assert.equal(gaps.length, 1, `catches a commit conclusion in ${rel}`);
    assert.equal(gaps[0].source, path.join(...rel.split('/')), 'names the document');
    assert.match(gaps[0].expectation, /conclude a resolved conflict with `merge --continue`/, 'names the rule');
  }
  assert.equal(
    scanConflictConclusionNoCommit(
      fixture({
        'references/merge-conflicts.md': `${conclusionLine}.\n`,
        'references/scope-mode.md': "Plan's design-docs commit lands first; a `git commit` there is fine.\n",
      }),
    ).length,
    0,
    '`merge --continue`, and a `git commit` that concludes nothing, pass',
  );

  // --- forgejo-tea-only (ADR 0111, #794) ---

  const teaOnly = (files) => found(scanTeaOnly(fixture(files)));
  for (const [name, body] of [
    ['a token env var', 'Send it with `Authorization`-free calls, token from $GITEA_TOKEN.\n'],
    ['a FORGEJO token env var', 'export FORGEJO_TOKEN=abc\n'],
    ['an Authorization header', 'curl-free but: -H "Authorization: token x"\n'],
    ['a fenced curl at command position', '```bash\ncurl -s "$URL"\n```\n'],
    ['a piped curl', 'run `x | curl https://codeberg.org/api/v1/repos`\n'],
    ['curl with a flag mid-prose', 'call it with curl -X POST on the endpoint\n'],
  ]) {
    assert.equal(teaOnly({ 'docs/agents/issue-tracker.md': body }).length, 1, `catches ${name}`);
  }
  assert.equal(teaOnly({ 'references/code-management-forgejo.md': '  curl -X PUT "$U"\n' }).length, 1, 'catches a seed document too');
  assert.equal(
    teaOnly({
      'docs/agents/code-management.md':
        'Do not fall back to a token or a raw HTTP call (curl). Never fall back to a token, a raw HTTP call (curl), or another login.\n' +
        'No token env var, header, or raw HTTP call (curl) appears in this document.\n',
    }).length,
    0,
    'prohibition prose naming curl and a token is not an invocation',
  );

  // --- github-wiki-gh-only ---

  const ghOnly = (files) => found(scanGithubWikiGhOnly(fixture(files)));
  for (const [name, body] of [
    ['GH_TOKEN', 'export GH_TOKEN=abc\n'],
    ['GITHUB_TOKEN', 'use $GITHUB_TOKEN here\n'],
    ['GH_ENTERPRISE_TOKEN', 'set GH_ENTERPRISE_TOKEN first\n'],
    ['an Authorization header', '-H "Authorization: Bearer x"\n'],
    ['a lowercase authorization header', 'authorization : x\n'],
  ]) {
    for (const doc of ['references/knowledge-base-github-wiki.md', 'docs/agents/knowledge-base.md']) {
      assert.equal(ghOnly({ [doc]: body }).length, 1, `catches ${name} in ${doc}`);
    }
  }
  assert.equal(
    ghOnly({
      'references/knowledge-base-github-wiki.md': 'No token environment variable is read, and no header carries credentials.\n',
      'docs/agents/knowledge-base.md': 'Never send an authorization header.\n',
    }).length,
    0,
    'prohibition prose passes',
  );

  // --- deploy-runner-exclusivity (ADR 0101, INV-0098) ---

  const deployRunnerGaps = scanDeployRunnerExclusivity(fixture({ 'skills/document/SKILL.md': 'This command runs each target\'s deploy command itself.\n' }));
  assert.equal(deployRunnerGaps.length, 1, 'flags a non-ship document claiming to run a target\'s command');
  assert.equal(deployRunnerGaps[0].source, 'skills/document/SKILL.md', 'names the offending document');
  const claim = "This command runs each target's deploy command itself.\n";
  assert.equal(scanDeployRunnerExclusivity(fixture({ 'agents/ship-step.md': claim })).length, 0, 'agents/ship-step.md is exempt');
  assert.equal(scanDeployRunnerExclusivity(fixture({ 'references/deployment.md': claim })).length, 1, 'the deployment seed is scanned like any reference');
  assert.equal(scanDeployRunnerExclusivity(fixture({ 'references/other.md': claim })).length, 1, 'the same text in another reference is flagged');
  assert.equal(scanDeployRunnerExclusivity(fixture({ 'skills/ship/SKILL.md': claim })).length, 1, 'the ship exemption is bound to agents/ship-step.md');
  assert.equal(
    scanDeployRunnerExclusivity(fixture({ 'skills/verify-ship/SKILL.md': "It runs no deploy target's command, and never runs a target's command.\n" })).length,
    0,
    'a denied run is not flagged',
  );
  assert.equal(
    scanDeployRunnerExclusivity(fixture({ 'skills/document/SKILL.md': "This command runs no deploy target's command.\n" })).length,
    0,
    'a denial in a document other than verify-ship is not flagged',
  );
  assert.equal(
    scanDeployRunnerExclusivity(fixture({ 'skills/document/SKILL.md': "Remember not to run a deploy target's command.\n" })).length,
    0,
    'a denial with an infinitive to before the run is not flagged',
  );
  assert.equal(
    scanDeployRunnerExclusivity(fixture({ 'skills/verify-ship/SKILL.md': "It runs each target's deploy command itself.\n" })).length,
    1,
    'a non-denial in verify-ship is flagged',
  );
  assert.equal(
    scanDeployRunnerExclusivity(fixture({ 'skills/setup/SKILL.md': 'Only `/superdev:ship` runs each target\'s command, and only under `auto`.\n' })).length,
    0,
    'a mention attributed to ship is not a claim to run one itself',
  );
  assert.equal(
    scanDeployRunnerExclusivity(fixture({ 'skills/setup/SKILL.md': 'Only ship runs a target\'s command.\n' })).length,
    0,
    'ship as the subject running the deploy passes',
  );
  assert.equal(
    scanDeployRunnerExclusivity(fixture({ 'skills/setup/SKILL.md': "Before you ship, run each deploy target's command yourself.\n" })).length,
    1,
    'a ship mention that is not the subject running the deploy excuses nothing',
  );
  assert.equal(
    scanDeployRunnerExclusivity(fixture({ 'skills/setup/SKILL.md': "Then ship merges. Run each target's command.\n" })).length,
    1,
    'a ship mention in a prior sentence does not excuse the next sentence',
  );
  assert.equal(
    scanDeployRunnerExclusivity(fixture({ 'skills/document/SKILL.md': '```\nThis command runs each target\'s deploy command itself.\n```\n' })).length,
    0,
    'a fenced example is not flagged',
  );
  assert.equal(
    scanDeployRunnerExclusivity(fixture({ 'skills/document/SKILL.md': 'This command runs the test suite itself.\n' })).length,
    0,
    'a sentence about an unrelated command is not flagged',
  );

  // --- kb-no-backend-call (ADR 0023): no document but publish-kb reaches a knowledge-base backend ---

  const kbCall = (files) => found(scanKbNoBackendCall(fixture(files)));
  const kbGaps2 = kbCall({
    'agents/doc-writer.md':
      'Write each page under the staging path, the one `scope.js staging <scope>` printed.\n' +
      'Then POST it to `/api/v1/repos/o/r/wiki/new` with `content_base64`.\n',
  });
  assert.ok(kbGaps2.length >= 1, 'a wiki call path is caught even beside a staging instruction');
  assert.equal(kbGaps2[0].source, path.join('agents', 'doc-writer.md'), 'names doc-writer.md');
  assert.equal(
    kbCall({ 'skills/document/SKILL.md': 'Stage under `.superdev/kb-pending/<scope>/`. The credential env var is `$CONFLUENCE_API_TOKEN`.\n' }).length,
    0,
    'naming a credential env var alone is not a call',
  );
  assert.equal(
    kbCall({ 'skills/publish-kb/SKILL.md': 'POST `/wiki/new` with `content_base64`, or PUT `<base>/api/v2/pages`.\n' }).length,
    0,
    'publish-kb may reach the backend — that is its job',
  );
  assert.ok(
    kbCall({
      'agents/doc-writer.md':
        'Publishing to a **KB/wiki** host via its API is not integration and is allowed.\n' +
        "Software backend (e.g. Confluence): find the existing page and update it (don't duplicate); " +
        'create pages only for genuinely new outline entries.\n',
    }).length >= 1,
    'the pre-ADR-0023 doc-writer.md text reads as a regression',
  );
  assert.ok(
    kbCall({ 'skills/document/SKILL.md': 'Publish each page to the backend, following docs/agents/knowledge-base.md.\n' }).length >= 1,
    'a "publish each page" instruction is caught',
  );
  assert.ok(
    kbCall({ 'agents/doc-writer.md': 'curl -X POST -H "Authorization: token $GITEA_TOKEN" "$KB_BASE/pages"\n' }).length >= 1,
    'a generic POST-to-pages call is caught with no backend literal',
  );
  assert.equal(
    kbCall({ 'skills/document/SKILL.md': 'A staged page waits until a human runs `/superdev:publish-kb`, once the feature reaches its readers.\n' }).length,
    0,
    'pointing the reader at /superdev:publish-kb is not a call',
  );
  assert.ok(kbCall({ 'skills/document/SKILL.md': 'Upsert each page at the backend.\n' }).length >= 1, 'an "upsert" instruction is caught');
  for (const [text, label] of [
    ['Each page is published to the wiki as part of the pass.\n', 'the passive "is published to the wiki"'],
    ['When updating the wiki page, keep the outline order.\n', 'the gerund "updating the wiki page"'],
    ['Creating pages for genuinely new outline entries is allowed.\n', 'the gerund "creating pages"'],
    ['Pages are created on the wiki during the pass.\n', 'the passive "are created on the wiki"'],
  ]) {
    assert.ok(kbCall({ 'skills/document/SKILL.md': text }).length >= 1, `${label} is caught`);
  }

  // --- unmapped-paths-form (ADR 0074): a `{paths}` form belongs to a runner that maps a source file to
  // the tests covering it ---

  const unmapped = (files) => found(scanUnmappedPathsForms(fixture(files)));
  const upGaps1 = unmapped({ 'skills/setup/SKILL.md': 'Derive the focused command, for example `pytest -- {paths}`.\n' });
  assert.equal(upGaps1.length, 1, 'flags a `pytest -- {paths}` proposal');
  assert.equal(upGaps1[0].source, path.join('skills', 'setup', 'SKILL.md'), 'names the proposing document');
  assert.match(upGaps1[0].expectation, /maps a source file/, 'the gap names the mapping requirement');
  for (const [form, label] of [
    ['`pytest {paths}`', 'a bare `pytest {paths}`'],
    ['`go test ./... {paths}`', 'a `{paths}` form carrying a path argument'],
    ['`pytest --rootdir=. {paths}`', 'a `{paths}` form whose flag carries a `=value`'],
    ['`PYTEST {paths}`', 'a `{paths}` form naming the runner in a different case'],
  ]) {
    assert.equal(unmapped({ 'references/test-selection.md': `For example ${form}.\n` }).length, 1, `flags ${label}`);
  }
  assert.equal(
    unmapped({ 'skills/setup/SKILL.md': 'Derive `npx vitest related --passWithNoTests {paths}`.\n' }).length,
    0,
    "a mapping runner's `{paths}` form stays silent",
  );
  assert.equal(
    unmapped({ 'skills/setup/SKILL.md': 'pytest maps no source file to its tests, so it takes no `{paths}` form at all.\n' }).length,
    0,
    'prose naming a non-mapping runner and `{paths}` in one sentence stays silent',
  );

  // --- doc-setup-no-test-run (ADR 0189, INV-0175): neither skill, nor document's doc agents and doc-pass reference, instructs a test run ---

  const noRun = (files) => found(scanDocSetupNoTestRun(fixture(files)));
  const noRunDocs = [
    'skills/document/SKILL.md',
    'references/document-procedure.md',
    'skills/setup/SKILL.md',
    'agents/doc-writer.md',
    'agents/doc-reader.md',
    'references/doc-pass.md',
  ];
  for (const rel of noRunDocs) {
    for (const [text, label] of [
      ['Then run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" test focused <paths>`.\n', 'a `scope.js test` call'],
      ['Run the full command over the changed paths.\n', 'run the full command'],
      ['Then it runs the focused test command once.\n', 'runs the focused test command'],
      ['Run the whole-repo command before writing.\n', 'run the whole-repo command'],
      ['Start by running the affected form.\n', 'running the affected form'],
      ['Then run the test command.\n', 'run the test command'],
      ['It runs the configured test suite.\n', 'runs the configured test suite'],
    ]) {
      const gaps = noRun({ [rel]: text });
      assert.equal(gaps.length, 1, `${rel}: flags ${label}`);
      assert.equal(gaps[0].source, rel, `${rel}: names the skill`);
    }
    assert.equal(noRun({ [rel]: 'This command runs no test command (ADR 0189).\n' }).length, 0, `${rel}: a statement that no test runs passes`);
    assert.equal(noRun({ [rel]: 'It never runs the full command and does not run the affected form.\n' }).length, 0, `${rel}: a negated run passes`);
    assert.equal(noRun({ [rel]: 'If no focused command exists, run the full command.\n' }).length, 1, `${rel}: a distant no does not excuse a run`);
    assert.equal(noRun({ [rel]: 'Without asking, run the affected form.\n' }).length, 1, `${rel}: a distant without does not excuse a run`);
    assert.equal(noRun({ [rel]: 'Setup never calls `scope.js test`.\n' }).length, 0, `${rel}: a negated backticked scope.js call passes`);
    assert.equal(noRun({ [rel]: 'Setup never runs the full command.\n' }).length, 0, `${rel}: a negated run of the full command passes`);
    assert.equal(noRun({ [rel]: 'Setup never runs the test command.\n' }).length, 0, `${rel}: a negated run of the test command passes`);
    assert.equal(noRun({ [rel]: 'Do not forget to run the full command.\n' }).length, 1, `${rel}: a negated other verb does not excuse a run`);
    assert.equal(noRun({ [rel]: 'Remember not to run the full command.\n' }).length, 0, `${rel}: a negated infinitive run passes`);
    assert.equal(noRun({ [rel]: 'Without fail run the full command.\n' }).length, 1, `${rel}: a negation of another word does not excuse a run`);
    assert.equal(noRun({ [rel]: 'Do not skip running the full command.\n' }).length, 1, `${rel}: a negated skip does not excuse a run`);
    assert.equal(noRun({ [rel]: 'Never, ever run the full command.\n' }).length, 0, `${rel}: an intensified negation of the run passes`);
    assert.equal(noRun({ [rel]: '```\nscope.js test full\n```\n' }).length, 0, `${rel}: a fenced example is masked`);
  }
  assert.equal(
    noRun({ 'skills/plan/SKILL.md': 'Run the full command.\n', 'agents/implementer.md': 'Run the full command.\n' }).length,
    0,
    'other documents are not read',
  );
  assert.equal(
    noRun({ 'agents/doc-writer.md': 'Then run the focused command over the changed paths.\n' }).length,
    1,
    'the doc-writer agent body is read',
  );
  assert.deepEqual(
    scanDocSetupNoTestRun(
      fixture(Object.fromEntries(noRunDocs.filter((rel) => rel !== 'skills/document/SKILL.md').map((rel) => [rel, 'Runs no test.\n']))),
    ),
    [{ source: path.join('skills', 'document', 'SKILL.md'), missing: true }],
    'a missing skill is a missing-document gap',
  );

  // --- implement-no-full-run (ADR 0192, INV-0128): implement's base step, run handoff, and both playbooks instruct no full or whole-repo run ---

  const noFull = (files) => found(scanImplementNoFullRun(fixture(files)));
  const baseStep = (body) => '# Scope branch work\n\n## Bringing the scope branch to base\n\n' + body + '\n## The scope\'s range base\n\nDone.\n';
  const fullDocs = [
    'references/run-handoff.md',
    'references/implement-full.md',
    'references/implement-full-resume.md',
    'references/implement-full-fix-cycle.md',
    'references/implement-full-denied.md',
    'references/implement-lite.md',
  ];
  const hits = [
    ['Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" test full` in the scopetree.\n', 'a `scope.js test full` call'],
    ['Then run `scope.js test whole` once.\n', 'a `scope.js test whole` call'],
    ['Then run `scope.js test timing` once.\n', 'a `scope.js test timing` call'],
    ['Record it, then run `test timing`.\n', 'a bare `test timing` span'],
    ['Then run `scope.js test focused` once.\n', 'a pathless `scope.js test focused` call'],
    ['Gate the branch: run the full command from `docs/agents/verification.md`.\n', 'run the full command'],
    ['It runs the configured whole-repo command once.\n', 'runs the whole-repo command'],
    ['Then run the full suite in the scope checkout.\n', 'run the full suite'],
    ['Then execute the full suite in the scope checkout.\n', 'execute the full suite'],
    ['It invokes the whole-repo command once.\n', 'invokes the whole-repo command'],
    ['Then rerun the full suite in the scope checkout.\n', 'rerun the full suite'],
    ['It re-runs the whole-repo command once.\n', 're-runs the whole-repo command'],
    ['Gate on the full suite before review.\n', 'gate on the full suite'],
    ['The step gates on the whole-repo command.\n', 'gates on the whole-repo command'],
    ['Then the full suite run-handoff runs once.\n', 'a subject-first full suite run'],
    ['The whole-repo command runs here.\n', 'a subject-first whole-repo run'],
    ['With no delay, run the full suite.\n', 'a run after a comma-separated no'],
    ['With no delay run the full suite.\n', 'a run a word past a no'],
  ];
  for (const rel of fullDocs) {
    for (const [text, label] of hits) {
      if (rel === 'references/run-handoff.md' && label === 'a `scope.js test full` call') continue; // admitted once, asserted below
      const gaps = noFull({ [rel]: text });
      assert.equal(gaps.length, 1, `${rel}: flags ${label}`);
      assert.equal(gaps[0].source, rel, `${rel}: names the document`);
    }
    assert.equal(noFull({ [rel]: 'Run `scope.js test focused <changed paths>` with at least one path.\n' }).length, 0, `${rel}: a focused run with a path passes`);
    assert.equal(noFull({ [rel]: 'Run `scope.js test focused --since main` once.\n' }).length, 0, `${rel}: a focused run given a ref passes as a path-given run`);
    assert.equal(noFull({ [rel]: 'Run no test suite here (ADR 0192).\n' }).length, 0, `${rel}: a statement that no suite runs passes`);
    assert.equal(noFull({ [rel]: 'It never runs the full command.\n' }).length, 0, `${rel}: a negated run passes`);
    assert.equal(noFull({ [rel]: 'The step runs no full suite.\n' }).length, 0, `${rel}: a run of no full suite passes`);
    assert.equal(noFull({ [rel]: 'Here no full suite runs.\n' }).length, 0, `${rel}: a negated subject-first run passes`);
    assert.equal(noFull({ [rel]: 'The loop never calls `scope.js test full`.\n' }).length, 0, `${rel}: a negated scope.js call passes`);
    assert.equal(noFull({ [rel]: 'The loop never calls `scope.js test timing`.\n' }).length, 0, `${rel}: a negated timing call passes`);
    assert.equal(
      noFull({ [rel]: 'Tell it to run only its own tests, and never `test full`, `test whole`, or a `test focused` with no path.\n' }).length,
      0,
      `${rel}: a list-form negation passes`,
    );
    assert.equal(
      noFull({ [rel]: 'It runs never `scope.js test full`, nor `scope.js test whole`, nor a `scope.js test focused` with no path.\n' }).length,
      0,
      `${rel}: a nor-list negation passes`,
    );
    assert.equal(noFull({ [rel]: 'If no record is green, run the full command.\n' }).length, 1, `${rel}: a distant no does not excuse a run`);
    assert.equal(noFull({ [rel]: 'Without fail run the full command.\n' }).length, 1, `${rel}: a negation of another word does not excuse a run`);
    assert.equal(noFull({ [rel]: 'Do not skip running the full command.\n' }).length, 1, `${rel}: a negated skip does not excuse a run`);
    assert.equal(noFull({ [rel]: 'Do not forget to run the full command.\n' }).length, 1, `${rel}: a negated other verb does not excuse a run`);
    assert.equal(noFull({ [rel]: 'Remember not to run the full command.\n' }).length, 0, `${rel}: a negated infinitive run passes`);
    assert.equal(noFull({ [rel]: 'Never, ever run the full command.\n' }).length, 0, `${rel}: an intensified negation of the run passes`);
    assert.equal(noFull({ [rel]: 'Never mind the record: run `test full` now.\n' }).length, 1, `${rel}: a negation before a colon break does not excuse a run`);
    assert.equal(noFull({ [rel]: '```\nscope.js test full\n```\n' }).length, 0, `${rel}: a fenced example is masked`);
  }
  const handoffRun = 'Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" test full` once on the tip.\n';
  assert.equal(noFull({ 'references/run-handoff.md': handoffRun }).length, 0, 'run-handoff.md: its one `scope.js test full` passes (ADR 0313)');
  assert.equal(noFull({ 'references/run-handoff.md': handoffRun + handoffRun }).length, 1, 'run-handoff.md: a second `scope.js test full` is flagged');
  assert.equal(noFull({ 'references/run-handoff.md': handoffRun + 'Then run `scope.js test whole`.\n' }).length, 1, 'run-handoff.md: `test whole` is flagged beside its full run');
  assert.equal(noFull({ 'references/run-handoff.md': handoffRun + 'Then run the full command.\n' }).length, 1, 'run-handoff.md: the full command in prose is flagged beside its full run');
  for (const rel of fullDocs.filter((doc) => doc !== 'references/run-handoff.md')) {
    const gaps = noFull({ [rel]: handoffRun });
    assert.equal(gaps.length, 1, `${rel}: a fixture adding \`test full\` is flagged`);
    assert.equal(gaps[0].source, rel, `${rel}: the fixture's gap names the document`);
  }
  for (const [text, label] of hits) {
    assert.equal(noFull({ 'references/scope-branch.md': baseStep(text) }).length, 1, `scope-branch base step: flags ${label}`);
  }
  assert.equal(
    noFull({ 'references/scope-branch.md': baseStep('The step runs no test suite.\n') + '## Review\n\nThe review runs `scope.js test full` at its exit.\n' }).length,
    0,
    'scope-branch text outside the base-step section stays unscanned',
  );
  assert.equal(
    noFull({ 'references/review-scope-mode.md': 'Run `scope.js test full`.\n', 'skills/ship/SKILL.md': 'Run the full command.\n' }).length,
    0,
    'other documents are not read',
  );
  assert.deepEqual(
    scanImplementNoFullRun(fixture({ 'references/scope-branch.md': '# Scope branch work\n\n## Other\n\nText.\n' })).filter((g) => g.source === path.join('references', 'scope-branch.md')),
    [{ source: path.join('references', 'scope-branch.md'), expectation: 'carry a `## Bringing the scope branch to base` section for implement-no-full-run to scan' }],
    'a scope-branch.md without the base-step section is a gap',
  );
  assert.deepEqual(
    scanImplementNoFullRun(
      fixture({
        'references/scope-branch.md': baseStep('No run.\n'),
        'references/implement-full.md': 'x\n',
        'references/implement-full-resume.md': 'x\n',
        'references/implement-full-fix-cycle.md': 'x\n',
        'references/implement-full-denied.md': 'x\n',
        'references/implement-lite.md': 'x\n',
      }),
    ),
    [{ source: path.join('references', 'run-handoff.md'), missing: true }],
    'a missing document is a missing-document gap',
  );

  // --- observation-no-suite-run (INV-0157): the scope review's observation concept names no suite run as a source ---

  const reviewScope = path.join('references', 'review-scope-mode.md');
  const observations = (body) =>
    '# Review in scope mode\n\n### 4.2 The suite gate\n\nA failing run is a Critical finding.\n\n' +
    '### 4.3 Observations\n\n' + body + '\n### 4.4 The fix boundary\n\nA failing test is a finding.\n';
  const noSuiteRun = (body) => scanObservationNoSuiteRun(fixture({ 'references/review-scope-mode.md': observations(body) }));
  for (const [text, label] of [
    ['Applies to a defect a suite run of §4.2 surfaces. It never joins the fix list.\n', 'a suite run'],
    ['Applies to a defect the exit run surfaces.\n', 'the exit run'],
    ['Applies to a defect the entry run or a focused run surfaces.\n', 'the entry run'],
    ['Applies to a defect §4.2 surfaces.\n', 'a §4.2 citation'],
    ['Applies to a failing test the scope did not cause.\n', 'a failing test'],
  ]) {
    const gaps = noSuiteRun(text);
    assert.ok(gaps.length >= 1, `observation-no-suite-run: flags ${label}`);
    assert.equal(gaps[0].source, reviewScope, `observation-no-suite-run: names the document for ${label}`);
  }
  assert.deepEqual(
    noSuiteRun("Applies to a defect `final-reviewer`'s report surfaces, or a fix cycle meets. It never joins the fix list.\n"),
    [],
    'observation-no-suite-run: a concept naming only the report and a fix cycle passes, and the sections around it stay unscanned',
  );
  // A fenced `## ` line inside the section neither ends it, and a fenced copy of the heading does not start it.
  assert.ok(
    noSuiteRun('```sh\n## a shell comment\n```\n\nApplies to a defect a suite run surfaces.\n').length >= 1,
    'observation-no-suite-run: a fenced `## ` line does not end the section before the text after it',
  );
  assert.deepEqual(
    scanObservationNoSuiteRun(
      fixture({ 'references/review-scope-mode.md': '# Review in scope mode\n\n```markdown\n### 4.3 Observations\n```\n\nA suite run.\n' }),
    ),
    [{ source: reviewScope, expectation: 'carry a `### 4.3 Observations` section for observation-no-suite-run to scan' }],
    'observation-no-suite-run: a heading shown only inside a fence is no section',
  );
  assert.deepEqual(
    scanObservationNoSuiteRun(fixture({ 'references/review-scope-mode.md': '# Review in scope mode\n\n### 4.2 The suite gate\n\nText.\n' })),
    [{ source: reviewScope, expectation: 'carry a `### 4.3 Observations` section for observation-no-suite-run to scan' }],
    'observation-no-suite-run: a missing section is a gap',
  );
  assert.deepEqual(
    scanObservationNoSuiteRun(fixture({ '.keep': '' })),
    [{ source: reviewScope, missing: true }],
    'observation-no-suite-run: a missing document is a missing-document gap',
  );

  // --- scope-review-no-full-run (ADR 0255, INV-0193): review prose instructs no full or whole-repo run ---

  const reviewSkill = path.join('skills', 'review', 'SKILL.md');
  const finalReviewer = path.join('agents', 'final-reviewer.md');
  const fullRun = (files) =>
    scanScopeReviewNoFullRun(fixture({ 'skills/review/SKILL.md': 'x\n', 'agents/final-reviewer.md': 'x\n', 'agents/test-reviewer.md': 'x\n', ...files }));
  for (const [text, label] of [
    ['Then run `node scope.js test full` in the scope checkout.\n', 'scope.js test full'],
    ['Record it, then run `test whole`.\n', 'test whole'],
    ['Then run `node scope.js test timing` on the tip.\n', 'scope.js test timing'],
    ['Run `scope.js test focused` once.\n', 'a pathless test focused'],
    ['At the exit, run the full suite on the tip.\n', 'running the full suite'],
  ]) {
    const gaps = fullRun({ 'references/review-scope-mode.md': text });
    assert.equal(gaps.length, 1, `scope-review-no-full-run: flags ${label}`);
    assert.equal(gaps[0].source, path.join('references', 'review-scope-mode.md'), `scope-review-no-full-run: names the document for ${label}`);
  }
  assert.deepEqual(
    fullRun({ 'skills/review/SKILL.md': 'Run `scope.js test full` here.\n', 'agents/final-reviewer.md': 'Run the full suite first.\n' }).map((g) => g.source),
    [reviewSkill, finalReviewer],
    'scope-review-no-full-run: the review skill and final-reviewer are read',
  );
  assert.deepEqual(
    fullRun({
      'skills/review/SKILL.md': '- **The operator asks for the full suite** in the arguments → run `test full` in place of the file run.\n',
      'references/review-scope-mode.md':
        'The review starts no full-suite or whole-repo run, and never runs `test full`.\n```\nscope.js test full\n```\n' +
        '  - **A result that names no failed test file** closes by one passing `scope.js test full` run at the cycle\'s tip.\n',
      'references/review-scope-base.md': 'Run `scope.js test focused <paths>` over the cycle.\n',
      'references/scope-mode.md': 'Run `scope.js test full`.\n',
    }),
    [],
    'scope-review-no-full-run: the no-file closer, a negation, a fenced example, a focused run with paths, and a document outside the set pass',
  );
  assert.equal(
    fullRun({ 'references/review-scope-mode.md': '  - **A result that names failed test files** closes by one passing `scope.js test full` run.\n' }).length,
    1,
    'scope-review-no-full-run: a `test full` on any other list item is flagged',
  );
  assert.equal(
    fullRun({ 'skills/review/SKILL.md': '- **A result that names no failed test file** closes by one passing `scope.js test full` run.\n' }).length,
    1,
    'scope-review-no-full-run: the no-file closer excuses a hit only in review-scope-mode.md',
  );
  assert.equal(
    fullRun({ 'skills/review/SKILL.md': '- **The operator asks for the full suite** in the arguments → run `test full` here.\n' }).length,
    0,
    'scope-review-no-full-run: the ad-hoc operator-asked clause still passes',
  );
  assert.deepEqual(
    scanScopeReviewNoFullRun(fixture({ 'skills/review/SKILL.md': 'x\n' })),
    [
      { source: finalReviewer, missing: true },
      { source: path.join('agents', 'test-reviewer.md'), missing: true },
    ],
    'scope-review-no-full-run: a missing document is a missing-document gap',
  );

  // --- background-rule-names-limit (ADR 0232): the background rule names the Bash ceiling, never an unnamed limit ---

  const agentsDoc = { 'references/AGENTS.md': '# References\n' };
  const limit = (files) => found(scanBackgroundRuleNamesLimit(fixture({ ...agentsDoc, ...files })));
  assert.deepEqual(
    scanBackgroundRuleNamesLimit(fixture({ 'references/x.md': 'Text.\n' })),
    [{ source: 'an AGENTS.md under skills/, agents/, or references/', missing: true }],
    'background-rule-names-limit: no shipped AGENTS.md at all is one gap',
  );
  assert.equal(
    limit({ 'references/sub/AGENTS.md': 'run in the background when a suite outlasts the Bash tool\'s time limit\n' }).length,
    1,
    'background-rule-names-limit: a nested AGENTS.md under a shipped tree is read',
  );
  assert.equal(
    found(scanBackgroundRuleNamesLimit(fixture({ 'agents/sub/AGENTS.md': '# Agents\n' }))).length,
    0,
    'background-rule-names-limit: one AGENTS.md anywhere under a shipped tree is enough; no fixed name is required',
  );
  for (const [text, label] of [
    ['A suite longer than the Bash tool\'s time limit runs in the background.\n', 'one line'],
    ['A suite longer than the Bash tool\'s time\nlimit runs in the background.\n', 'wrapped after "time"'],
    ['A suite longer than the Bash tool\'s\ntime limit runs in the background.\n', 'wrapped after "tool\'s"'],
    ['A suite longer than the Bash tool\'s   time   limit runs in the background.\n', 'a run of spaces'],
    ['Run it in the background when the suite outlasts the tool\'s limit.\n', 'the tool\'s limit'],
    ['A verb the tool’s limit kills writes no outcome line.\n', 'a typographic apostrophe'],
  ]) {
    const gaps = limit({ 'references/test-selection.md': text, 'agents/implementer.md': text });
    assert.equal(gaps.length, 2, `background-rule-names-limit: flags ${label} in a reference and an agent`);
  }
  assert.equal(
    limit({ 'skills/review/SKILL.md': 'A suite that outlasts the Bash tool\'s time limit runs in the background.\n' }).length,
    1,
    'background-rule-names-limit: a skill is read',
  );
  assert.equal(
    limit({
      'references/test-selection.md': 'Pass the Bash `timeout` at its ceiling, 600000 ms unless `BASH_MAX_TIMEOUT_MS` raises it, and run in the background only a run that can outlast the ceiling.\n',
    }).length,
    0,
    'background-rule-names-limit: the named ceiling passes',
  );
  assert.equal(limit({ 'references/AGENTS.md': 'run in the background when a suite outlasts the Bash tool\'s time\nlimit\n' }).length, 1, 'background-rule-names-limit: the shipped references/AGENTS.md is read');
  assert.equal(limit({ 'references/x.md': '```\nthe Bash tool\'s time limit\n```\n' }).length, 0, 'background-rule-names-limit: a fenced example is masked');
  // --- dod-box-rule (ADR 0247, INV-0190): no shipped prose judges a Definition-of-Done line by its box ---

  const boxRule = (files) => found(scanDodBoxRule(fixture(files)));
  for (const [text, label] of [
    ['Its listed lines are the `dod.md` lines that are neither ticked nor `accepted:`.\n', 'neither ticked nor `accepted:`'],
    ['It observes the lines that are neither ticked nor accepted.\n', 'neither ticked nor accepted, no backticks'],
    ['Its line counts as neither ticked nor `accepted:`, so it routes on.\n', 'counts as neither ticked nor'],
    ['Wrap-up: every line ticked or `accepted:`.\n', 'ticked or `accepted:`'],
    ['Wrap-up: every line ticked or noted `accepted:`.\n', 'ticked or noted `accepted:`'],
    ['- **Settled line**: a ticked line or an `accepted:` line.\n', 'a ticked line or an `accepted:` line'],
    ['A settled line is ticked with no `ceiling:` or `not met:` note.\n', 'ticked with no `ceiling:`'],
    ['A ticked or `accepted:` line is never rewritten.\n', 'A ticked or `accepted:` line'],
    ['A ticked, `ceiling:`, or `accepted:` line makes no candidate.\n', 'A ticked, `ceiling:`, or `accepted:` line'],
    ['The gate treats it as settled the same way a `ceiling:` line already is.\n', 'settled the same way a `ceiling:` line'],
    ['A `ceiling:` line is settled before the merge.\n', 'a `ceiling:` line is settled'],
    ['A criterion noted `accepted:` or `ceiling:`. It is settled and no defect.\n', '`ceiling:`. It is settled'],
    ['A `holds` verdict on an already-ticked line changes nothing.\n', 'already-ticked line changes nothing'],
  ]) {
    assert.equal(boxRule({ 'references/dod-ticks.md': text }).length, 1, `dod-box-rule: flags ${label}`);
  }
  const anyDir = 'Its listed lines are the `dod.md` lines that are neither ticked nor `accepted:`.\n';
  assert.deepEqual(
    boxRule({ 'references/dod-ticks.md': anyDir, 'agents/final-reviewer.md': anyDir, 'skills/wrap-up/SKILL.md': anyDir })
      .map((gap) => gap.source)
      .sort(),
    ['agents/final-reviewer.md', 'references/dod-ticks.md', 'skills/wrap-up/SKILL.md'],
    'dod-box-rule: a reference, an agent, and a skill are each read',
  );
  assert.match(
    boxRule({ 'references/dod-ticks.md': 'lines neither ticked nor `accepted:`\n' })[0].expectation,
    /neither ticked nor `accepted/,
    'dod-box-rule: the gap quotes the form it found',
  );
  assert.equal(
    boxRule({ 'references/doc-pass.md': 'every `docs` line neither\n  ticked nor `accepted:`, verbatim.\n' }).length,
    1,
    'dod-box-rule: a form broken across a line end is caught',
  );
  assert.equal(
    boxRule({
      'references/dod-ticks.md':
        'A line is settled when its note is `met:` or `accepted:`; a `ceiling:` line stays an open line and holds no stage.\n',
      'references/test-cost.md': 'A ticked cost finding joins the intent record.\n',
      'skills/review-tests/SKILL.md': 'Tick it, or untick it, in the multi-select.\n',
    }).length,
    0,
    'dod-box-rule: clean prose and prose that describes ticking pass',
  );
  assert.equal(
    boxRule({ 'references/plan-contract.md': '```\n- [x] <criterion> — met: <evidence> neither ticked nor `accepted:`\n```\n' }).length,
    0,
    'dod-box-rule: a fenced line-format example is masked',
  );

  // --- plugin-root-quoted: every shipped interpreter call keeps the plugin-root path one argument ---

  const rootQuoted = (files) => found(scanPluginRootQuoted(fixture(files)));
  for (const [text, label] of [
    ['Run `node ${CLAUDE_PLUGIN_ROOT}/scripts/scope.js state`.\n', 'an unquoted ${CLAUDE_PLUGIN_ROOT} path'],
    ['Run `node\n${CLAUDE_PLUGIN_ROOT}/scripts/scope.js state`.\n', 'a line break inside the backticks'],
    ['Run `node`\n`${CLAUDE_PLUGIN_ROOT}/scripts/scope.js state`.\n', 'a line break between two backtick spans'],
    ['Run `node $CLAUDE_PLUGIN_ROOT/scripts/scope.js state`.\n', 'an unquoted $CLAUDE_PLUGIN_ROOT path'],
    ['```sh\nnode ${CLAUDE_PLUGIN_ROOT}/scripts/kb-patch.js a b\n```\n', 'a fenced command'],
    ['Run `node --no-warnings ${CLAUDE_PLUGIN_ROOT}/scripts/scope.js state`.\n', 'one option before the path'],
    ['Run `node --no-warnings\n--max-old-space-size=512 $CLAUDE_PLUGIN_ROOT/scripts/scope.js`.\n', 'several options across a line break'],
    ...['bash', 'sh', 'zsh', 'bun', 'python', 'python3'].map((name) => [`Run \`${name} \${CLAUDE_PLUGIN_ROOT}/scripts/x\`.\n`, `a ${name} call`]),
    ['Run `bash -e ${CLAUDE_PLUGIN_ROOT}/scripts/x.sh`.\n', 'an option of another interpreter'],
  ]) {
    assert.equal(rootQuoted({ 'references/run-state.md': text }).length, 1, `plugin-root-quoted: flags ${label}`);
  }
  assert.equal(
    rootQuoted({
      'references/run-state.md': 'Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" state`, then `node\n"${CLAUDE_PLUGIN_ROOT}/scripts/kb-patch.js"`.\n',
      'skills/plan/SKILL.md': 'The plugin root is `${CLAUDE_PLUGIN_ROOT}`, and Node runs every hook.\n',
      'skills/ship/SKILL.md': 'Run `node --no-warnings "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js"`, then `bash "${CLAUDE_PLUGIN_ROOT}/scripts/x.sh"`.\n',
    }).length,
    0,
    'plugin-root-quoted: a quoted path and a bare mention pass',
  );
  assert.deepEqual(
    rootQuoted({
      'references/AGENTS.md': 'Run `node ${CLAUDE_PLUGIN_ROOT}/scripts/scope.js`.\n',
      'agents/implementer.md': 'Run `node ${CLAUDE_PLUGIN_ROOT}/scripts/scope.js`.\n',
      'skills/ship/SKILL.md': 'Run `node ${CLAUDE_PLUGIN_ROOT}/scripts/scope.js`.\n',
    }).map((gap) => gap.source).sort(),
    ['agents/implementer.md', 'references/AGENTS.md', 'skills/ship/SKILL.md'],
    'plugin-root-quoted: references/AGENTS.md, an agent, and a skill are each read',
  );

  // --- merge-message-required: every local merge commit shipped prose instructs carries a message (INV-0209) ---

  const mergeGaps = (files) => found(scanMergeMessageRequired(fixture(files)));
  for (const [text, label] of [
    ['Run `git merge <ref>`.\n', 'a bare git merge <ref>'],
    ['Run `git merge --no-ff slice/s/01`.\n', 'a --no-ff merge'],
    ['Run `git -C <run-root>/scopetree merge <tip>`.\n', 'a -C <path> merge'],
    ['```sh\ngit -C "$tree" merge "$sha"\n```\n', 'a fenced merge'],
    ['Run `git -C <run-root>/scopetree\nmerge --no-ff <branch>`.\n', 'a merge wrapped across a line break'],
    ['Run `git -c x.y=z merge <ref>`.\n', 'a -c <key=value> merge'],
  ]) {
    assert.equal(mergeGaps({ 'references/scope-branch.md': text }).length, 1, `merge-message-required: flags ${label}`);
  }
  assert.equal(
    mergeGaps({ 'references/implement-full.md': 'First `git merge <a>`, then `git merge --no-ff <b>`, then `git -C <t> merge <c>`.\n' }).length,
    3,
    'merge-message-required: every hit in one document is reported',
  );
  assert.equal(
    mergeGaps({
      'references/merge-conflicts.md':
        'Run `git merge-base <a> <b>`, `git merge-tree --write-tree <a> <b>`, `git merge --abort`, ' +
        '`git -c commit.cleanup=scissors -C <t> merge --continue`, `git merge --quit`, `git merge --ff-only <base>`, ' +
        '`gh pr merge <n> --squash`, `tea pr merge <n>`, `scope.js route --merge`, and `scope.js dod-merge`.\n',
      'references/scope-branch.md':
        'Run `git -C <t> merge --no-ff -F <file> <ref>`, `git merge -m "<message>" <branch>`, ' +
        '`git merge --message=<m> <ref>`, `git merge --file <f> <ref>`, and `git log --no-merges`.\n',
    }).length,
    0,
    'merge-message-required: the exemptions and a merge carrying -m, --message, -F, or --file pass',
  );
  assert.equal(
    mergeGaps({
      'skills/review/SKILL.md': '- `git merge`, `git push`, `git rebase`, `git pull`, or `git subtree push`;\n',
      'agents/doc-reader.md': 'A hook blocks `git merge`, `push`, `rebase`, and `pull`.\n',
      'agents/simplicity-reviewer.md': 'A hook blocks `git merge`, `push`, and `rebase`.\n',
    }).length,
    0,
    'merge-message-required: a git merge mention naming no ref, the hook-blocked lists, passes',
  );
  assert.deepEqual(
    mergeGaps({
      'references/AGENTS.md': 'Run `git merge <ref>`.\n',
      'agents/implementer.md': 'Run `git merge <ref>`.\n',
      'skills/ship/SKILL.md': 'Run `git merge <ref>`.\n',
    }).map((gap) => gap.source).sort(),
    ['agents/implementer.md', 'references/AGENTS.md', 'skills/ship/SKILL.md'],
    'merge-message-required: references/AGENTS.md, an agent, and a skill are each read',
  );

  // --- commit-format-owner: no shipped writer prose fixes the commit format (ADR 0284) ---

  const formatGaps = (files) => found(scanCommitFormatOwner(fixture(files)));
  for (const [text, label] of [
    ['Commit on your branch (Conventional Commits).\n', 'the parenthetical'],
    ['Commit on your branch (Conventional\nCommits).\n', 'a parenthetical wrapped across a line break'],
    ['The title must be a Conventional Commits header.\n', 'a Conventional Commits header instruction'],
    ['Write a Conventional Commits title for the pull request.\n', 'a Conventional Commits title instruction'],
    ['Each commit takes a Conventional Commits message.\n', 'a Conventional Commits message instruction'],
  ]) {
    assert.equal(formatGaps({ 'agents/implementer.md': text }).length, 1, `commit-format-owner: flags ${label}`);
  }
  assert.equal(
    formatGaps({
      'references/scope-mode.md': '`<type>` is the **change type**: the Conventional Commits type of the work.\n',
      'references/commit-messages.md': 'No section → the rule is Conventional Commits, as the seeds state it.\n',
      'references/code-management-github.md': '## Commit messages\n\n- **Rule**: Conventional Commits. A header `type(scope): subject`.\n',
    }).length,
    0,
    "commit-format-owner: a change-type definition, commit-messages.md's fallback, and a seed's rule pass",
  );

  // --- plugin-prefix-path: shipped prose names a shipped path without the repository's plugin/ prefix ---

  const prefixed = (files) => found(scanPluginPrefixPath(fixture(files)));
  for (const dir of ['hooks/steer.js', 'references/doc-pass.md', 'scripts/publish-kb.js', 'skills/ship/SKILL.md', 'agents/implementer.md', 'lib/route.js']) {
    assert.equal(prefixed({ 'skills/review/SKILL.md': `The guard is \`plugin/${dir}\`.\n` }).length, 1, `plugin-prefix-path: flags plugin/${dir}`);
  }
  assert.equal(
    prefixed({
      'skills/review/SKILL.md':
        'The manifest is `.claude-plugin/plugin.json`. See https://github.com/Bomret/superdev/blob/main/plugin/references/x.md and `hooks/steer.js`.\n',
    }).length,
    0,
    'plugin-prefix-path: .claude-plugin/plugin.json, a URL, and an unprefixed path pass',
  );
  assert.equal(
    prefixed({ 'references/AGENTS.md': 'Each lens lives in `plugin/references/x.md`.\n' }).length,
    1,
    'plugin-prefix-path: references/AGENTS.md is read',
  );

  // --- retired-scope-terms (ADR 0289): no shipped Markdown names MLP, "Minimal Lovable Product", or "rejected direction" ---

  const retired = (files) => found(scanRetiredScopeTerms(fixture(files)));
  assert.deepEqual(
    retired({
      'plugin/skills/brainstorm/SKILL.md': '# Brainstorm\n\nFind the MLP first.\n',
      'plugin/references/x.md': 'Step one.\nFind the Minimal Lovable\nProduct of the idea.\n',
      'plugin/references/AGENTS.md': 'Route the Rejected directions here.\n',
      'plugin/skills/plan/SKILL.md': 'Before.\n\n```md\n## MLP\n```\n',
    }).map((g) => `${g.source}:${g.line}`),
    ['references/AGENTS.md:1', 'references/x.md:2', 'skills/brainstorm/SKILL.md:3', 'skills/plan/SKILL.md:4'],
    'retired-scope-terms: MLP in a skill, a wrapped phrase, Rejected directions in an AGENTS.md, and MLP in a fence are each caught, by file and line',
  );
  assert.equal(
    retired({
      'plugin/skills/brainstorm/SKILL.md': 'The mlp and the MLPs pass, and so does a `rejected` direction.\n',
      'plugin/references/y.md': 'Find the smallest version that reaches the run goal. Drop a direction with its horizon.\n',
      'plugin/lib/z.js': '// MLP\n',
    }).length,
    0,
    'retired-scope-terms: lowercase mlp, the plural MLPs, a backticked rejected, clean prose, and shipped code pass',
  );

  // --- observation-causation (ADR 0325, INV-0010): no shipped file decides an observation by causation ---

  const causation = (files) => found(scanObservationCausation(fixture(files)));
  assert.deepEqual(
    causation({
      'plugin/skills/implement/SKILL.md': '# Implement\n\nA defect that no slice covers and the scope did not cause.\n',
      'plugin/references/issue-tracker-x.md': 'Why:\nthat no slice of the scope covers it and the scope did not\ncause it.\n',
      'plugin/agents/AGENTS.md': 'Before.\n\n```md\nno slice covers it and the scope did not cause it\n```\n',
    }).map((g) => `${g.source}:${g.line}`),
    ['agents/AGENTS.md:4', 'references/issue-tracker-x.md:2', 'skills/implement/SKILL.md:3'],
    'observation-causation: the form in a skill, a wrapped form in a seed, and the form in a fence are each caught, by file and line',
  );
  assert.equal(
    causation({
      'plugin/agents/implementer.md': '## A failing test your slice did not cause\n\nA failing test the scope did not cause is a Critical finding.\n',
      'plugin/references/scope-findings.md': 'A defect the relation test finds unrelated to the scope is an observation.\n',
      'plugin/lib/z.js': '// no slice covers it and the scope did not cause it\n',
    }).length,
    0,
    'observation-causation: the inherited-failing-test wording, the relation test, and shipped code pass',
  );

  // --- conduct-permission-modes (INV-0224): the conduct skill names neither bypassPermissions nor dontAsk ---

  const conductModes = (body) => found(scanConductPermissionModes(fixture({ 'plugin/skills/conduct/SKILL.md': body })));
  assert.deepEqual(
    conductModes('Pass `--permission-mode bypassPermissions` to the session.\n').map((g) => g.line),
    [1],
    'conduct-permission-modes: bypassPermissions is caught, by line',
  );
  assert.deepEqual(
    conductModes('Offer the modes.\nPass `--permission-mode dontAsk`.\n').map((g) => g.line),
    [2],
    'conduct-permission-modes: dontAsk is caught, by line',
  );
  assert.equal(
    conductModes('Offer `auto`, `acceptEdits`, and `default` only. Pass `--permission-mode <mode>`.\n').length,
    0,
    'conduct-permission-modes: a skill naming only the three offered modes passes',
  );
  assert.equal(
    found(scanConductPermissionModes(fixture({ 'plugin/skills/plan/SKILL.md': 'bypassPermissions\n' }))).length,
    0,
    'conduct-permission-modes: another skill is outside the check',
  );
  const afkModes = (body) => found(scanConductPermissionModes(fixture({ 'plugin/skills/afk/SKILL.md': body })));
  assert.deepEqual(
    afkModes('Offer the modes.\nPass `--permission-mode bypassPermissions`.\n').map((g) => [g.source, g.line]),
    [['skills/afk/SKILL.md', 2]],
    'conduct-permission-modes: the afk skill naming bypassPermissions is caught, by file and line',
  );
  assert.deepEqual(
    afkModes('Pass `--permission-mode dontAsk`.\n').map((g) => g.line),
    [1],
    'conduct-permission-modes: the afk skill naming dontAsk is caught',
  );
  assert.equal(
    afkModes('Offer `auto`, `acceptEdits`, and `default` only. Pass `--permission-mode <mode>`.\n').length,
    0,
    'conduct-permission-modes: an afk skill naming only the three offered modes passes',
  );
  assert.equal(
    found(scanConductPermissionModes(realRoot)).length,
    0,
    'conduct-permission-modes: the shipped conduct skill and afk skill pass',
  );

  // --- headless-bg-wait (INV-0232): every `claude -p --` line in the conduct and afk skills sets the wait ceiling to 0 ---

  const bgWait = (files) => found(scanHeadlessBgWait(fixture(files)));
  const bothSkills = (conduct, afk) => ({ 'plugin/skills/conduct/SKILL.md': conduct, 'plugin/skills/afk/SKILL.md': afk });
  assert.deepEqual(
    bgWait(bothSkills("Start it.\ncd '<path>' && claude -p --output-format json\n", '')).map((g) => [g.source, g.line]),
    [['skills/conduct/SKILL.md', 2]],
    'headless-bg-wait: a conduct start without the variable is caught, by file and line',
  );
  assert.deepEqual(
    bgWait(bothSkills('', "cd '<main>' && CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=600000 claude -p --session-id x\n")).map((g) => g.source),
    ['skills/afk/SKILL.md'],
    'headless-bg-wait: an afk start with a nonzero ceiling is caught',
  );
  assert.equal(
    bgWait(
      bothSkills(
        "cd '<path>' && CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 claude -p --resume '<s>'\nEach headless `claude -p` session relays.\n",
        "cd '<main>' && CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 claude -p --session-id x\n",
      ),
    ).length,
    0,
    'headless-bg-wait: starts setting the variable to 0 and a prose mention pass',
  );
  assert.equal(
    bgWait(
      bothSkills(
        "cd '<path>' && SUPERDEV_STEER_FILE='<f>' CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 node \"${CLAUDE_PLUGIN_ROOT}/scripts/scope.js\" child --deadline <deadline> -- claude -p --resume '<s>'\n",
        "cd '<main>' && CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 node \"${CLAUDE_PLUGIN_ROOT}/scripts/scope.js\" child --deadline <deadline> -- claude -p --session-id x\n",
      ),
    ).length,
    0,
    'headless-bg-wait: a start that sets the variable to 0 earlier on the line, before the child verb, passes',
  );
  assert.deepEqual(
    bgWait(bothSkills('', "cd '<main>' && node scope.js child --deadline 60 -- claude -p --session-id x\n")).map((g) => g.source),
    ['skills/afk/SKILL.md'],
    'headless-bg-wait: a child-verb start without the variable is caught',
  );
  assert.deepEqual(
    bgWait(bothSkills('', "cd '<main>' && X=CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 true; node \"${CLAUDE_PLUGIN_ROOT}/scripts/scope.js\" child --deadline 60 -- claude -p --session-id x\n")).map((g) => g.source),
    ['skills/afk/SKILL.md'],
    'headless-bg-wait: a variable set on an earlier command of the line does not cover the start',
  );
  assert.equal(
    found(scanHeadlessBgWait(fixture({ 'plugin/skills/conduct/SKILL.md': '', 'plugin/skills/afk/SKILL.md': '', 'plugin/skills/plan/SKILL.md': 'claude -p --x\n' }))).length,
    0,
    'headless-bg-wait: another skill is outside the check',
  );
  assert.equal(found(scanHeadlessBgWait(realRoot)).length, 0, 'headless-bg-wait: the shipped conduct skill and afk skill pass');

  // --- headless-deadline (INV-0259): every `claude -p --` line in the conduct and afk skills runs it under `scope.js child --deadline` ---

  const deadline = (files) => found(scanHeadlessDeadline(fixture(files)));
  const verb = 'node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" child --deadline <deadline> --';
  assert.deepEqual(
    deadline(bothSkills("Start it.\ncd '<path>' && CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 claude -p --session-id x\n", '')).map((g) => [g.source, g.line]),
    [['skills/conduct/SKILL.md', 2]],
    'headless-deadline: a start without the verb is caught, by file and line',
  );
  assert.deepEqual(
    deadline(bothSkills('', `cd '<main>' && ${verb} true && claude -p --session-id x\n`)).map((g) => g.source),
    ['skills/afk/SKILL.md'],
    'headless-deadline: a claude -p after && outside the verb is caught',
  );
  assert.deepEqual(
    deadline(bothSkills(`cd '<path>' && node "\${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" child -- claude -p --resume '<s>'\n`, '')).map((g) => g.source),
    ['skills/conduct/SKILL.md'],
    'headless-deadline: a verb without --deadline is caught',
  );
  assert.deepEqual(
    deadline(bothSkills('', `cd '<main>' && ${verb} claude -p --session-id x; claude -p --resume y\n`)).map((g) => g.source),
    ['skills/afk/SKILL.md'],
    'headless-deadline: a second claude -p after ; on a line whose first runs under the verb is caught',
  );
  assert.equal(
    deadline(
      bothSkills(
        `cd '<path>' && SUPERDEV_STEER_FILE='<steer>' CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 ${verb} claude -p --resume '<s>' < '<dir>/prompt' > '<dir>/out'; echo $? > '<dir>/exit'\nEach headless \`claude -p\` session relays.\n`,
        `cd '<main>' && CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 ${verb} claude -p --session-id x\n`,
      ),
    ).length,
    0,
    'headless-deadline: starts under the verb and a prose mention pass',
  );
  assert.equal(
    found(scanHeadlessDeadline(fixture({ 'plugin/skills/conduct/SKILL.md': '', 'plugin/skills/afk/SKILL.md': '', 'plugin/skills/plan/SKILL.md': 'claude -p --x\n' }))).length,
    0,
    'headless-deadline: another skill is outside the check',
  );
  assert.equal(found(scanHeadlessDeadline(realRoot)).length, 0, 'headless-deadline: the shipped conduct skill and afk skill pass');
};
