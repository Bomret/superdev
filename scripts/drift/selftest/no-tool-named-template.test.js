'use strict';

// Selftest suite: the no-tool-named-template scanner (`scanners/no-tool-named-template.js`). It reports a tool name in
// any line of a backend seed, and in a fenced line of a file that holds document templates setup writes. Run by
// ./index.js.

const { scanNoToolNamedTemplate } = require('../scanners');

module.exports = ({ assert, fixture, realRoot }) => {
  const INDEX = '| Reference | Owns |\n|---|---|\n| `plan-contract.md` | x |\n| `deployment.md` | x |\n| `documentation.md` | x |\n| `verify-skill.md` | x |\n';
  const tree = (files) => fixture({
    'plugin/references/AGENTS.md': INDEX,
    'plugin/references/plan-contract.md': '# A runtime reference names superdev and passes.\n',
    'plugin/references/deployment.md': '# Deployment\n',
    'plugin/references/documentation.md': '# Documentation\n',
    'plugin/references/code-management-x.md': '# Code\n',
    'plugin/references/verify-skill.md': '# Verify\n',
    'plugin/references/agent-skills-block.md': '# Block\n',
    'plugin/skills/setup/SKILL.md': '# Setup\n',
    'plugin/scripts/scope.js': '',
    ...files,
  });
  const at = (gaps) => gaps.map((g) => `${g.source}:${g.line} ${g.name}`);
  const planted = ['/superdev:ship', 'scope.js', 'plan-contract.md', '${CLAUDE_PLUGIN_ROOT}', 'SUPERDEV_X', 'ADR 0107', 'INV-0001', 'SuperDev', 'references/deployment.md'];
  const names = ['superdev', 'scope.js', 'plan-contract.md', 'CLAUDE_PLUGIN_ROOT', 'SUPERDEV', 'ADR 0107', 'INV-0001', 'SuperDev', 'references/deployment.md'];

  assert.deepEqual(
    at(scanNoToolNamedTemplate(tree({ 'plugin/references/code-management-x.md': planted.map((p) => `Run ${p} here.`).join('\n') + '\n' }))),
    names.map((n, i) => `plugin/references/code-management-x.md:${i + 1} ${n}`),
    'no-tool-named-template: every planted tool name in a seed fails, naming file and line',
  );
  assert.deepEqual(
    scanNoToolNamedTemplate(tree({ 'plugin/references/code-management-x.md': 'See `docs/agents/deployment.md` and `documentation.md`, my-scope.js, scope.json, ADR 7.\n' })),
    [],
    'no-tool-named-template: a consumer document name and a look-alike pass',
  );

  console.log('drift-check selftest (no-tool-named-template) ok');
};
