'use strict';

// Selftest suite: the no-retired-trace scanner (`scanners/no-retired-trace.js`). It reports each line of a file under
// `plugin/`, or of `docs/known-issues.md`, that names a retired run-trace hook, module, reference, verb, flag, kind, or
// finding, case-sensitively. Run by ./index.js. The forms are built from parts so this file names none of them.

const { scanNoRetiredTrace } = require('../scanners');

module.exports = ({ assert, fixture, realRoot }) => {
  const j = (...p) => p.join('');
  const forms = [
    j('run-trace', '.js'), j('shell-write', '-note'), j('tree-', 'snapshot'), j('untraced-writes', '.md'),
    j('scope.js ', 'untraced'), j('scope.js ', 'windows'), j('--', 'window'), j('dispatch', '-end'), j('Implementer suite', ' run'),
  ];
  const scan = (files) => scanNoRetiredTrace(fixture(files));

  assert.deepEqual(
    scan({ 'plugin/references/x.md': forms.map((f) => `Read ${f} here.`).join('\n') + '\n' }).map((g) => g.line),
    forms.map((_, i) => i + 1),
    'no-retired-trace: every retired form in a file under plugin/ is caught, by line',
  );
  assert.deepEqual(
    scan({ 'docs/known-issues.md': `ok\nNames ${forms[3]}.\n`, 'plugin/lib/y.js': `// ${forms[0]}\n` }).map((g) => `${g.source}:${g.line}`),
    ['docs/known-issues.md:2', 'plugin/lib/y.js:1'],
    'no-retired-trace: docs/known-issues.md and code comments are read',
  );
  assert.equal(
    scan({
      'plugin/skills/setup/SKILL.md': '- `test (windows-latest)`\nOn Windows and windows alike.\n',
      'plugin/lib/discard.js': `const RUN_FILES = ['${forms[2]}s'];\n`,
      'plugin/references/y.md': `${forms[0].toUpperCase()} ${forms[8].toLowerCase()}\n`,
      'docs/adr/0001-x.md': `${forms[0]}\n`,
      'tests/x.test.js': `// ${forms[1]}\n`,
      'plugin/node_modules/z/index.js': `${forms[7]}\n`,
    }).length,
    0,
    'no-retired-trace: a plain windows word, the tree-snapshots directory, another case, and files outside plugin/ and known-issues pass',
  );
  assert.deepEqual(scanNoRetiredTrace(realRoot), [], 'no-retired-trace: the repository names no retired run-trace form under plugin/ or in known-issues');
};
