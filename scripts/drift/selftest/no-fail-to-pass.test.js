'use strict';

// Selftest suite: the no-fail-to-pass scanner (`scanners/no-fail-to-pass.js`). It reports each line of a file under
// `plugin/` or `mods/superdev-view/` that names the removed fail-to-pass run, exempting the legacy-kind list line. Run by ./index.js.

const { scanNoFailToPass } = require('../scanners');

module.exports = ({ assert, fixture, realRoot }) => {
  const word = ['fail', 'to', 'pass'].join('-');
  const scan = (files) => scanNoFailToPass(fixture(files));

  assert.deepEqual(
    scan({
      'plugin/skills/x/SKILL.md': `Intro.\nRun \`scope.js ${word}\` here.\n`,
      'plugin/lib/y.js': `// the ${['pass', 'to', 'pass'].join('-')} outcome\nconst failToPass = 1;\n`,
      'mods/superdev-view/hooks/parse.ts': `const f2p = '';\nconst k = '${word.toUpperCase()}';\n`,
      'mods/superdev-view/hooks/fixture.ts': `a ${word.replace(/-/g, ' ')} b\n`,
    }).map((g) => `${g.source}:${g.line}`),
    [
      'mods/superdev-view/hooks/fixture.ts:1',
      'mods/superdev-view/hooks/parse.ts:1',
      'mods/superdev-view/hooks/parse.ts:2',
      'plugin/lib/y.js:1',
      'plugin/lib/y.js:2',
      'plugin/skills/x/SKILL.md:2',
    ],
    'no-fail-to-pass: a spelling of the run, outcome, or finding in prose or code under plugin/ or the mod is caught, by file and line',
  );
  assert.deepEqual(
    scan({
      'plugin/scripts/scope.js': `const LEGACY_TRACE_KINDS = ['verdict', '${word}'];\nconst other = '${word}';\n`,
      'plugin/lib/other.js': `const LEGACY_TRACE_KINDS = ['${word}'];\n`,
    }).map((g) => `${g.source}:${g.line}`),
    ['plugin/lib/other.js:1', 'plugin/scripts/scope.js:2'],
    'no-fail-to-pass: only the legacy-kind list line of plugin/scripts/scope.js is exempt',
  );
  assert.equal(
    scan({
      'plugin/skills/x/SKILL.md': 'Run the tests once and judge their strength in review.\n',
      'tests/x.test.js': `// ${word}\n`,
      'docs/adr/0001-x.md': `${word}\n`,
      'plugin/node_modules/z/index.js': `${word}\n`,
    }).length,
    0,
    'no-fail-to-pass: clean prose passes, and files outside plugin/ and the mod, and node_modules, are not read',
  );
  assert.deepEqual(scanNoFailToPass(realRoot), [], 'no-fail-to-pass: the repository names no fail-to-pass run under plugin/ or the mod');
};
