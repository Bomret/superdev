'use strict';

// Suite for plugin/lib/verification.js: the readers of a `docs/agents/verification.md` text. The full command is the first fence
// outside the sections the reader cuts out, the complete selector holds its own command and files, and `## Test runners` lists
// runner texts (ADR 0313).

const { test } = require('node:test');
const assert = require('node:assert');
const { verificationCommandsOf, completeSelector, testRunnersOf } = require('../plugin/lib/verification.js');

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

test('`## Test runners` yields exactly the list items\' first spans, whatever the marker, outside fences, with prose as comment.', () => {
  const raw = [
    '# V',
    '',
    '## Test runners',
    '',
    'Prose with `a-span-in-prose`.',
    '',
    '- `node tests/` first, `ignored`',
    '* `node scripts/run-tests.js`',
    '+ the runner `node --test`',
    '1. `bun test`',
    '- an item with no span',
    '',
    '```',
    '- `in-a-fence`',
    '```',
    '',
    '### Detail',
    '',
    '- `under-a-subheading`',
    '',
    '## After',
    '',
    '- `after-the-section`',
  ].join('\n');
  assert.deepEqual(testRunnersOf(raw), ['node tests/', 'node scripts/run-tests.js', 'node --test', 'bun test', 'under-a-subheading']);
  assert.equal(testRunnersOf('# V\n\nNo section.\n'), null);
  assert.deepEqual(testRunnersOf('# V\n\n## Test runners\n\nNothing listed.\n'), []);
});

test('`## Test runners` takes no `1)` marker, ends at a level-1 heading, and survives a heading inside a fence.', () => {
  assert.deepEqual(testRunnersOf('# V\n\n## Test runners\n\n1) `paren-marker`\n2. `dot-marker`\n'), ['dot-marker']);
  assert.deepEqual(testRunnersOf('# V\n\n## Test runners\n\n- `before`\n\n# Top\n\n- `after-level-one`\n'), ['before']);
  assert.deepEqual(testRunnersOf('# V\n\n## Test runners\n\n- `before`\n\n```\n## Not a heading\n# Nor this\n```\n\n- `after-fence`\n'), ['before', 'after-fence']);
});
