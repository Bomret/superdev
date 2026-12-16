'use strict';

// Suite for plugin/lib/verification.js: the readers of a `docs/agents/verification.md` text. The full command is the first fence
// outside the sections the reader cuts out, a leftover `## Test runners` section included, and the complete selector holds its own
// command and files (ADR 0313).

const { test } = require('node:test');
const assert = require('node:assert');
const { verificationCommandsOf, completeSelector } = require('../plugin/lib/verification.js');

test('A second fence, a fence under `## Complete selector`, and a fence under `## Test runners` leave the first fence as the full command.', () => {
  const raw = [
    '# Verification',
    '',
    '```sh',
    'node all.js',
    '```',
    '',
    '```sh',
    'node second.js',
    '```',
    '',
    '## Complete selector',
    '',
    '```sh',
    'node sel.js {paths}',
    '```',
    '',
    '- `tools/sel.js`',
    '',
    '## Test runners',
    '',
    '```sh',
    'node runner.js',
    '```',
    '',
    '- `node`',
    '',
  ].join('\n');
  assert.deepEqual(verificationCommandsOf(raw), { full: 'node all.js', timing: null });
  const selectorFirst = raw.split('## Complete selector')[1].replace(/^/, '# V\n\n## Complete selector') + '\n## Other\n\n```sh\nnode other.js\n```\n';
  assert.equal(verificationCommandsOf(selectorFirst).full, 'node other.js', 'a fence in the cut sections is never the full command, wherever they sit');
});

test('A level-3 heading inside `## Complete selector` or `## Test runners` leaves its fence cut out, and the next level-2 heading ends the cut.', () => {
  const raw = '# V\n\n## Complete selector\n\n### Detail\n\n```sh\nnode sel.js {paths}\n```\n\n## Test runners\n\n### More\n\n```sh\nnode r.js\n```\n\n## Run\n\n```sh\nnode all.js\n```\n';
  assert.equal(verificationCommandsOf(raw).full, 'node all.js');
});

test('The `## Whole-repo command` and `## Affected form` sections are read by nothing.', () => {
  const raw = '# V\n\n```sh\nnode all.js\n```\n\n## Whole-repo command\n\n`node whole.js`\n\n## Affected form\n\n`node affected.js {paths}`\n';
  assert.deepEqual(verificationCommandsOf(raw), { full: 'node all.js', timing: null });
  assert.equal(completeSelector(raw), null);
});

test('`## Complete selector` yields its own command and its listed files, and no span is read as both.', () => {
  const raw = [
    '# V',
    '',
    '## Complete selector',
    '',
    'The selector command `node not-a-command.js {paths}` is prose.',
    '',
    '```sh',
    'node scripts/sel.js --related {paths}',
    '```',
    '',
    '- `scripts/sel.js` — the selector',
    '1. the other `lib/`',
    '',
    '## Next',
    '',
    '- `after.js`',
  ].join('\n');
  assert.deepEqual(completeSelector(raw), { command: 'node scripts/sel.js --related {paths}', files: ['scripts/sel.js', 'lib/'] });
  assert.deepEqual(completeSelector('# V\n\n## Complete selector\n\n- `a.js`\n'), { command: null, files: ['a.js'] }, 'a section with no fence has no command');
  assert.equal(completeSelector('# V\n\nNo section.\n'), null);
  assert.deepEqual(completeSelector('# V\n\n## Complete selector\n\n1) `a.js`\n2. `b.js`\n'), { command: null, files: ['b.js'] }, 'a `1)` item is no listed file');
});
