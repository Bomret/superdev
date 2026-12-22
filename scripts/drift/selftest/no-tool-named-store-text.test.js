'use strict';

// Selftest suite: the no-tool-named-store-text scanner (`scanners/no-tool-named-store-text.js`). It reports each fixed
// store text that named superdev in a file under `plugin/`, on one line or wrapped, with the line the form starts on.
// Run by ./index.js. The forms are built from parts so this file names none of them.

const fs = require('node:fs');
const path = require('node:path');
const { scanNoToolNamedStoreText } = require('../scanners');

module.exports = ({ assert, fixture, realRoot }) => {
  const j = (...p) => p.join('');
  const abandon = j('via /super', 'dev:abandon');
  const plan = j('/super', 'dev:plan');
  const forms = [
    j('superdev:', 'run-state'), `Abandoned ${abandon}`, abandon, `${plan} "<the finding>"`, `\`${plan} "…"\` line`,
    `copy-pasteable \`${plan}`, `copy-pasteable ${plan}`,
  ];
  const scan = (files) => scanNoToolNamedStoreText(fixture(files));
  const at = (gaps) => gaps.map((g) => `${g.source}:${g.line}`);

  assert.deepEqual(
    scan({ 'plugin/references/x.md': forms.map((f) => `Write ${f} here.`).join('\n') + '\n' }).map((g) => g.line),
    forms.map((_, i) => i + 1),
    'no-tool-named-store-text: every removed form is caught once, by line',
  );
  for (const form of forms.filter((f) => f.includes(' '))) {
    assert.deepEqual(
      at(scan({ 'plugin/skills/x/SKILL.md': `ok\n  Write ${form.replaceAll(' ', '\n   ')} here.\n` })),
      ['plugin/skills/x/SKILL.md:2'],
      `no-tool-named-store-text: a form wrapped at every space is caught at its first line (${form})`,
    );
  }
  assert.deepEqual(
    at(scan({ 'plugin/lib/y.js': `// ok\n// <!-- ${forms[0]} -->\n`, 'plugin/a.md': `${forms[2]}\r\n\r\n${forms[3]}\r\n` })),
    ['plugin/a.md:1', 'plugin/a.md:3', 'plugin/lib/y.js:2'],
    'no-tool-named-store-text: code comments and CRLF files are read, and gaps sort by file, then line',
  );
  assert.deepEqual(
    scan({
      'plugin/skills/status/SKILL.md': `| #402 | retry storms | needs planning | triage record → \`${plan} "retry storms"\` |\n`,
      'plugin/references/z.md': 'Comment `Closed as abandoned.` and `<!-- scope-run-state -->`.\n',
      'plugin/bin.dat': `\u0000${forms[0]}\n`,
      'plugin/node_modules/z/index.js': `${forms[0]}\n`,
      'docs/adr/0001-x.md': `${forms[1]}\n`,
    }),
    [],
    'no-tool-named-store-text: a titled plan suggestion, the neutral texts, a binary file, and files outside plugin/ pass',
  );

  const root = fixture({ 'plugin/locked.md': 'ok\n' });
  const locked = path.join(root, 'plugin/locked.md');
  fs.chmodSync(locked, 0o000);
  try {
    // A superuser reads any mode, so the case holds only where the mode denies the read.
    if (process.getuid?.() !== 0 && process.platform !== 'win32') {
      assert.throws(() => scanNoToolNamedStoreText(root), /EACCES/, 'no-tool-named-store-text: an unreadable file throws');
    }
  } finally {
    fs.chmodSync(locked, 0o600);
  }
  assert.deepEqual(scanNoToolNamedStoreText(realRoot), [], 'no-tool-named-store-text: the repository holds no removed form under plugin/');
};
