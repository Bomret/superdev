'use strict';

// Suite for plugin/scripts/publish-kb.js: the `--read <title>` entry (ADR 0094) — it finds and reads
// one page, writes nothing, and refuses with the reason. The bounded-read case times its own healthy
// backend spawn and derives its hang bound from it (`hangBound()` in tests/publish-kb-setup.js,
// AGENTS.md, ADR 0086).

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { publishKbPath, hangBound, makeRepo, commandsDoc, writeKbDoc, call, withState, setKbTimeout, hangingVerbDoc } = require('./publish-kb-setup');
const { hashBody } = require(publishKbPath);

// The bound the read-timeout case below runs under, taken from this run's own healthy spawns.
const HANG_MS = hangBound();

// --- the --read entry (ADR 0094): finds and reads one page, writes nothing --------------------

test('an existing page prints its body and a hash; the read call writes nothing, moves nothing', () => {
  withState((stateFile) => {
    const repo = makeRepo();
    writeKbDoc(repo, commandsDoc('- **Backend:** Some Wiki.', ['find', 'read', 'create', 'update', 'delete']));
    fs.writeFileSync(stateFile, JSON.stringify({ 'Read Page': { id: 'id-1', body: 'live body.\n' } }));

    const res = call(['--read', 'Read Page'], repo);
    assert.ok(res.ok, `expected success, got: ${res.err}`);
    const out = JSON.parse(res.out);
    assert.equal(out.title, 'Read Page');
    assert.equal(out.exists, true);
    assert.equal(out.body, 'live body.\n');
    assert.equal(out.hash, hashBody('live body.\n'));
    assert.equal(
      JSON.parse(fs.readFileSync(stateFile, 'utf8'))['Read Page'].body,
      'live body.\n',
      'the read entry never writes to the backend',
    );
  });
});

test('two reads of an unchanged page agree, even across a CRLF/trailing-newline difference', () => {
  withState((stateFile) => {
    const repo = makeRepo();
    writeKbDoc(repo, commandsDoc('- **Backend:** Some Wiki.', ['find', 'read', 'create', 'update', 'delete']));
    fs.writeFileSync(stateFile, JSON.stringify({ 'Stable Page': { id: 'id-1', body: 'line one.\nline two.\n' } }));
    const first = JSON.parse(call(['--read', 'Stable Page'], repo).out);

    fs.writeFileSync(stateFile, JSON.stringify({ 'Stable Page': { id: 'id-1', body: 'line one.\r\nline two.' } }));
    const second = JSON.parse(call(['--read', 'Stable Page'], repo).out);

    assert.equal(first.hash, second.hash, 'a CRLF and trailing-newline difference alone does not change the hash');
  });
});

test('a page find does not find reads as not existing, and that is success, not a refusal', () => {
  withState(() => {
    const repo = makeRepo();
    writeKbDoc(repo, commandsDoc('- **Backend:** Some Wiki.', ['find', 'read', 'create', 'update', 'delete']));

    const res = call(['--read', 'Missing Page'], repo);
    assert.ok(res.ok, `expected success, got: ${res.err}`);
    const out = JSON.parse(res.out);
    assert.equal(out.title, 'Missing Page');
    assert.equal(out.exists, false);
  });
});

test('a backend with no read command refuses the read entry, naming why', () => {
  withState(() => {
    const repo = makeRepo();
    writeKbDoc(repo, commandsDoc('- **Backend:** Some Wiki.', ['find', 'create', 'update', 'delete']));

    const res = call(['--read', 'Any Page'], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, /no read command configured/);
  });
});

test('a `none` backend refuses the read entry, naming why', () => {
  withState(() => {
    const repo = makeRepo();
    writeKbDoc(repo, '# Knowledge base\n\n## Configuration\n\n- **Backend:** none.\n');

    const res = call(['--read', 'Any Page'], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, /nothing to publish/);
  });
});

test('a `local` backend refuses the read entry, naming why', () => {
  withState(() => {
    const repo = makeRepo();
    writeKbDoc(repo, '# Knowledge base\n\n## Configuration\n\n- **Backend:** local file storage.\n');

    const res = call(['--read', 'Any Page'], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, /nothing to publish/);
  });
});

test('a failed read call refuses the read entry, naming why', () => {
  withState(() => {
    const repo = makeRepo();
    const doc = `# KB\n\n## Configuration\n\n- **Backend:** Flaky Wiki.\n\n## Commands\n\n### find\n\n\`\`\`sh\necho '{"id": "id-1"}'\n\`\`\`\n\n### read\n\n\`\`\`sh\nexit 7\n\`\`\`\n`;
    writeKbDoc(repo, doc);

    const res = call(['--read', 'Flaky Page'], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, /read exited 7/);
  });
});

test('an empty read body refuses the read entry, never reading as an empty page', () => {
  withState(() => {
    const repo = makeRepo();
    writeKbDoc(repo, `# KB\n\n## Configuration\n\n- **Backend:** Quiet Wiki.\n\n## Commands\n\n### find\n\n\`\`\`sh\necho '{"id": "id-1"}'\n\`\`\`\n\n### read\n\n\`\`\`sh\n:\n\`\`\`\n`);

    const res = call(['--read', 'Quiet Page'], repo);
    assert.equal(res.ok, false);
    assert.equal(res.err, 'read returned an empty body');
    assert.equal(res.out, '', 'nothing is printed');
  });
});

test('a read call that cannot run (output past maxBuffer kills it) refuses, naming the failure', () => {
  withState(() => {
    const repo = makeRepo();
    writeKbDoc(repo, `# KB\n\n## Configuration\n\n- **Backend:** Loud Wiki.\n\n## Commands\n\n### find\n\n\`\`\`sh\necho '{"id": "id-1"}'\n\`\`\`\n\n### read\n\n\`\`\`sh\nhead -c 11000000 /dev/zero\n\`\`\`\n`);

    const res = call(['--read', 'Loud Page'], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, /^read could not run \(/);
    assert.equal(res.out, '', 'nothing is printed');
  });
});

test('an unconfigured backend (no ## Commands) refuses the read entry, naming /superdev:setup', () => {
  withState(() => {
    const repo = makeRepo();
    writeKbDoc(repo, '# Knowledge base\n\n## Configuration\n\n- **Backend:** Some Wiki, old style.\n');

    const res = call(['--read', 'Any Page'], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, /carries no "## Commands" section — run \/superdev:setup/);
    assert.equal(res.out, '');
  });
});

test('an exhausted bound refuses the read entry, naming the timeout', () => {
  withState((stateFile) => {
    const repo = makeRepo();
    writeKbDoc(repo, hangingVerbDoc('- **Backend:** Some Wiki.', 'read', ['find', 'read']));
    fs.writeFileSync(stateFile, JSON.stringify({ 'Hung Page': { id: 'id-1', body: 'x.\n' } }));
    setKbTimeout(repo, HANG_MS);

    const res = call(['--read', 'Hung Page'], repo);
    assert.equal(res.ok, false);
    assert.match(res.err, new RegExp(`read timed out after ${HANG_MS}ms`));
  });
});


// --- the exit status that tells a configuration cause from any other read failure ------------------

const { spawnSync } = require('node:child_process');
const { cliBound } = require('./publish-kb-setup');
const { assertSpawnDecided } = require('./spawn-verdict');

// The CLI's exit status for `--read` against `doc`, spawned under twelve times the refused-spawn bound, which lets a backend spawn finish.
function readStatus(doc, title = 'Any Page') {
  const repo = makeRepo();
  writeKbDoc(repo, doc);
  const r = spawnSync(process.execPath, [publishKbPath, '--read', title], { cwd: repo, encoding: 'utf8', timeout: cliBound() * 12 });
  assertSpawnDecided(r, `publish-kb --read ${title}`);
  return r.status;
}
const readDoc = (readBody) => `# KB\n\n## Configuration\n\n- **Backend:** Some Wiki.\n\n## Commands\n\n### find\n\n\`\`\`sh\necho '{"id": "id-1"}'\n\`\`\`\n\n### read\n\n\`\`\`sh\n${readBody}\n\`\`\`\n`;

test('--read exits 3 for a configuration with no ### read subsection', () => {
  withState(() => {
    assert.equal(readStatus(commandsDoc('- **Backend:** Some Wiki.', ['find', 'create', 'update', 'delete'])), 3);
  });
});

test('--read exits 3 for an unrecognized Hierarchy value', () => {
  withState(() => {
    assert.equal(readStatus(commandsDoc('- **Backend:** Some Wiki.\n- **Hierarchy:** sideways', ['find', 'read', 'create'])), 3);
  });
});

test('--read exits 3 for a configured backend with no ## Commands section', () => {
  assert.equal(readStatus('# Knowledge base\n\n## Configuration\n\n- **Backend:** Some Wiki, old style.\n'), 3);
});

test('--read exits 3 for a command still naming SUPERDEV_KB_ variables', () => {
  assert.equal(readStatus(readDoc('echo "$SUPERDEV_KB_TOKEN"')), 3);
});

test('--read exits 3 for a fenced block left open', () => {
  assert.equal(readStatus('# KB\n\n- **Backend:** Some Wiki.\n\n## Commands\n\n### find\n\n```sh\necho hi\n'), 3);
});

test('--read exits 1 where the read command fails for a missing credential', () => {
  assert.equal(readStatus(readDoc('echo "no credential" >&2; exit 7')), 1);
});

test('--read exits 1 for a local backend', () => {
  assert.equal(readStatus('# Knowledge base\n\n## Configuration\n\n- **Backend:** local file storage.\n'), 1);
});
