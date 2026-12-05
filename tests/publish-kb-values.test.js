'use strict';

// Suite for plugin/scripts/publish-kb.js: the values file every backend command takes as `$1` (ADR 0207, INV-0180).
// A staged title reaches the backend byte for byte, the file is private and gone after every kind of spawn, the
// operator's `knowledge-base` section rides in it, and a command that still names the old variables is refused
// before any backend call. It also holds the configuration reading of docs/agents/knowledge-base.md (INV-0218): the
// Hierarchy and Body format values and the fenced text around them.

const { test } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { shq, FAKE_BACKEND, hangBound, makeRepo, commandsDoc, writeKbDoc, stagePage, call, withState, withCapture, captures, setKbTimeout, writeOperatorConfig, hangingVerbDoc, failingVerbDoc, linksDoc } = require('./publish-kb-setup');

const { classifyBackend } = require('../plugin/lib/kb-backend-config.js');

const HANG_MS = hangBound();
const staged = (repo, f) => fs.existsSync(path.join(repo, '.superdev', 'kb-pending', 'demo', f));

test('a title holding $(...), quotes, or a newline reaches the backend byte for byte and runs nothing', () => {
  withCapture((stateFile, dir) => {
    const repo = makeRepo();
    const ran = path.join(repo, 'ran');
    const title = `A $(touch ${ran}) \`touch ${ran}\` 'single' "double"\nsecond line`;
    writeKbDoc(repo, commandsDoc('- **Backend:** Some Wiki.'));
    stagePage(repo, 'demo', 'hostile.md', `title: ${JSON.stringify(title)}\naction: upsert`);

    const res = call(['--scope', 'demo'], repo);
    assert.ok(res.ok, `expected success, got: ${res.err}`);
    assert.equal(fs.existsSync(ran), false, 'no shell code in a title runs');
    for (const verb of ['find', 'create']) assert.equal(captures(dir, verb)[0].values.title, title, `${verb} receives the title byte for byte`);
    assert.ok(Object.hasOwn(JSON.parse(fs.readFileSync(stateFile, 'utf8')), title), 'the page landed under that title');
  });
});

test('the values file is private, outside the repository, and gone afterwards; it carries the operator section', () => {
  withCapture((stateFile, dir) => {
    const repo = makeRepo();
    writeOperatorConfig(repo, { 'knowledge-base': { timeoutMs: 600000, teaLogin: 'me' } });
    writeKbDoc(repo, commandsDoc('- **Backend:** Some Wiki.'));
    stagePage(repo, 'demo', 'a.md', 'title: A\naction: upsert');

    assert.ok(call(['--scope', 'demo'], repo).ok);
    const seen = ['find', 'create'].map((v) => captures(dir, v)[0]);
    for (const c of seen) {
      assert.equal(c.mode, 0o600, 'only the operator can read the file');
      assert.ok(c.valuesFile.startsWith(os.tmpdir()), 'the file lives outside the repository');
      assert.equal(fs.existsSync(c.valuesFile), false, 'the file is gone after a successful spawn');
      assert.deepEqual(c.values.operator, { timeoutMs: 600000, teaLogin: 'me' }, 'the knowledge-base section rides in the file');
    }
    assert.deepEqual(Object.keys(seen[1].values).sort(), ['bodyFile', 'operator', 'title'], 'create carries title, bodyFile, operator, and no parentId without a parent');
  });
});

test('with no knowledge-base section, operator is {}', () => {
  withCapture((stateFile, dir) => {
    const repo = makeRepo();
    writeOperatorConfig(repo, {});
    writeKbDoc(repo, commandsDoc('- **Backend:** Some Wiki.'));
    stagePage(repo, 'demo', 'a.md', 'title: A\naction: upsert');
    assert.ok(call(['--scope', 'demo'], repo).ok);
    assert.deepEqual(captures(dir, 'find')[0].values.operator, {});
  });
});

for (const [what, doc, bound] of [
  ['failing', (rec) => failingVerbDoc('- **Backend:** Some Wiki.', 'find'), undefined],
  ['timed-out', (rec) => hangingVerbDoc('- **Backend:** Some Wiki.', 'find'), HANG_MS],
]) {
  test(`the file is gone after a failing and after a timed-out command (${what})`, () => {
    withState(() => {
      const repo = makeRepo();
      if (bound) setKbTimeout(repo, bound);
      const rec = path.join(repo, 'values-path');
      const text = doc(rec);
      writeKbDoc(repo, text.replace(/exit 1|exec sleep 900/, (hung) => `printf '%s' "$1" > ${shq(rec)}; ${hung}`));
      stagePage(repo, 'demo', 'a.md', 'title: A\naction: upsert');
      const res = call(['--scope', 'demo'], repo);
      assert.ok(res.ok, `expected a report, got: ${res.err}`);
      assert.match(res.out, /left staged: A/);
      const valuesFile = fs.readFileSync(rec, 'utf8');
      assert.ok(valuesFile.length > 0, `${what}: the command saw its file`);
      assert.equal(fs.existsSync(valuesFile), false, `${what}: the file is gone`);
    });
  });
}

test('a command that still names the old variables is refused before any backend call', () => {
  const OLD = 'SUPERDEV_KB_';
  function oldContractCase(label, doc, run) {
    withCapture((stateFile, dir) => {
      const repo = makeRepo();
      writeKbDoc(repo, doc);
      stagePage(repo, 'demo', 'a.md', 'title: A\naction: upsert');
      stagePage(repo, 'demo', 'b.md', 'title: B\naction: upsert');
      const res = run(repo);
      assert.equal(res.ok, false, `${label}: refused (nonzero exit)`);
      assert.match(res.err, new RegExp(OLD), `${label}: names the old variables`);
      assert.match(res.err, /\/superdev:setup/, `${label}: names /superdev:setup`);
      assert.equal(captures(dir, 'find').length + captures(dir, 'create').length, 0, `${label}: no backend call`);
      assert.ok(!fs.existsSync(stateFile), `${label}: nothing published`);
      assert.ok(staged(repo, 'a.md') && staged(repo, 'b.md'), `${label}: every staged page kept`);
    });
  }
  const stale = (verb) => commandsDoc('- **Backend:** Some Wiki.', ['find', 'read', 'create', 'update', 'delete']).replace(
    new RegExp(`(### ${verb}\\n\\n\`\`\`sh\\n)`),
    `$1: "$${OLD}TITLE"\n`,
  );
  for (const verb of ['find', 'read', 'create', 'update', 'delete']) {
    oldContractCase(`publish, old ${verb}`, stale(verb), (repo) => call(['--scope', 'demo'], repo));
  }
  oldContractCase('--read', stale('read'), (repo) => call(['--read', 'A'], repo));
  // the parent-link edit runs `read` and `update` on the parent; a stale `update` stops the whole publish before it
  oldContractCase('parent-link edit', linksDoc().replace('### update\n\n```sh\n', `### update\n\n\`\`\`sh\n: "$${OLD}ID"\n`), (repo) => call(['--scope', 'demo'], repo));
});


// --- Configuration values and fenced text in docs/agents/knowledge-base.md (INV-0218)
const BACKEND = '- **Backend:** Some Wiki.';
const configCase = (label, doc, run, check) => {
  withCapture((stateFile, dir) => {
    const repo = makeRepo();
    writeKbDoc(repo, doc);
    stagePage(repo, 'demo', 'a.md', 'title: A\naction: upsert');
    stagePage(repo, 'demo', 'b.md', 'title: B\naction: upsert');
    const res = run(repo);
    check(res, repo, { stateFile, dir });
    assert.equal(captures(dir, 'find').length + captures(dir, 'create').length + captures(dir, 'read').length, 0, `${label}: no backend call`);
    assert.ok(staged(repo, 'a.md') && staged(repo, 'b.md'), `${label}: every staged page kept`);
  });
};
const refused = (setting, value, accepted) => (res) => {
  assert.equal(res.ok, false);
  assert.ok(res.configRefusal, 'a configuration refusal carries configRefusal');
  assert.ok(res.err.includes(`the ${setting} setting reads "${value}"`), res.err);
  assert.ok(res.err.includes(`accepted: ${accepted}`), res.err);
};
const publish = (repo) => call(['--scope', 'demo'], repo);
const withBullet = (bullet) => commandsDoc(`${BACKEND}\n${bullet}`);

test('an unrecognized Hierarchy value refuses before any backend call, naming the setting, the value, and the accepted values', () => {
  configCase('hierarchy', withBullet('- **Hierarchy:** link'), publish, refused('Hierarchy', 'link', 'nested, links'));
});

test('an unrecognized Body format value refuses the same way', () => {
  configCase('body format', withBullet('- **Body format:** storag'), publish, refused('Body format', 'storag', 'markdown, storage'));
});

test('an empty Hierarchy bullet refuses as an empty value, also when the next line is another bullet', () => {
  configCase('empty', withBullet('- **Hierarchy:**\n- **Body format:** markdown'), publish, refused('Hierarchy', '', 'nested, links'));
});

test('publish-kb.js --read refuses an unrecognized value the same way', () => {
  configCase('read', withBullet('- **Hierarchy:** link'), (repo) => call(['--read', 'A'], repo), refused('Hierarchy', 'link', 'nested, links'));
});

test('a configuration refusal claims nothing published and every staged page kept on a publish run only, never on --read', () => {
  const unterminated = `${commandsDoc(BACKEND)}\n\`\`\`sh\nopen\n`;
  const oldContract = commandsDoc(BACKEND, ['find', 'read', 'create', 'update', 'delete']).replace(/(### read\n\n```sh\n)/, '$1: "$SUPERDEV_KB_TITLE"\n');
  for (const [label, doc] of [['hierarchy', withBullet('- **Hierarchy:** link')], ['unterminated fence', unterminated], ['old contract', oldContract]]) {
    configCase(`${label}, publish`, doc, publish, (res) => {
      assert.equal(res.ok, false);
      assert.match(res.err, /nothing published, every staged page kept/, `${label}: ${res.err}`);
    });
    configCase(`${label}, --read`, doc, (repo) => call(['--read', 'A'], repo), (res) => {
      assert.equal(res.ok, false);
      assert.doesNotMatch(res.err, /published|kept/, `${label}: ${res.err}`);
    });
  }
});

for (const [what, bullet] of [
  ['trailing prose', '- **Hierarchy:** links. A Forgejo wiki nests no pages.'],
  ['backticks', '- **Hierarchy:** `links`'],
  ['backticks and a period', '- **Hierarchy:** `links`.'],
  ['upper case', '- **Hierarchy:** Links'],
]) {
  test(`a Hierarchy bullet with ${what} reads as links`, () => {
    const doc = commandsDoc(`${BACKEND}\n${bullet}`).replace(': parentId\n', '');
    assert.equal(classifyBackend(doc).templates.hierarchy, 'links');
    withCapture((stateFile) => {
      const repo = makeRepo();
      writeKbDoc(repo, doc);
      stagePage(repo, 'demo', 'a.md', 'title: A\naction: upsert');
      fs.writeFileSync(stateFile, JSON.stringify({}));
      const res = publish(repo);
      assert.ok(res.ok, res.err);
    });
  });
}

test('a bogus Hierarchy bullet inside a fenced example above the real bullet is ignored', () => {
  withCapture(() => {
    const repo = makeRepo();
    const doc = commandsDoc(`${BACKEND}\n\n\`\`\`\n- **Hierarchy:** bogus\n\`\`\`\n\n- **Hierarchy:** links`).replace(': parentId\n', '');
    assert.equal(classifyBackend(doc).templates.hierarchy, 'links', 'the bullet inside the fence is skipped');
    writeKbDoc(repo, doc);
    stagePage(repo, 'demo', 'a.md', 'title: A\naction: upsert');
    assert.ok(publish(repo).ok);
  });
});

test('no Hierarchy or Body format bullet publishes under nested and markdown', () => {
  withCapture((stateFile) => {
    const repo = makeRepo();
    const doc = commandsDoc(BACKEND);
    const { hierarchy, bodyFormat } = classifyBackend(doc).templates;
    assert.deepEqual([hierarchy, bodyFormat], ['nested', 'markdown']);
    writeKbDoc(repo, doc);
    stagePage(repo, 'demo', 'a.md', 'title: A\naction: upsert');
    const res = publish(repo);
    assert.ok(res.ok, res.err);
    assert.ok(Object.hasOwn(JSON.parse(fs.readFileSync(stateFile, 'utf8')), 'A'));
  });
});

for (const kind of ['local', 'none']) {
  test(`a ${kind} backend keeps its outcome whatever its bullets and fences hold`, () => {
    const repo = makeRepo();
    writeKbDoc(repo, `- **Backend:** ${kind}\n- **Hierarchy:** bogus\n- **Body format:** bogus\n\n\`\`\`\nnever closed\n`);
    stagePage(repo, 'demo', 'a.md', 'title: A\naction: upsert');
    const res = publish(repo);
    assert.equal(res.ok, false);
    assert.match(res.err, new RegExp(`backend is ${kind}`));
    assert.ok(!res.configRefusal);
  });
}

test('a document with no ## Commands validates no bullet', () => {
  const repo = makeRepo();
  writeKbDoc(repo, '- **Backend:** Some Wiki.\n- **Hierarchy:** bogus\n');
  stagePage(repo, 'demo', 'a.md', 'title: A\naction: upsert');
  const res = publish(repo);
  assert.equal(res.ok, false);
  assert.match(res.err, /carries no "## Commands" section/);
});

test('a template holding ### and ## lines reads whole, and the next verb keeps its own template', () => {
  withCapture((stateFile, dir) => {
    const repo = makeRepo();
    const doc = commandsDoc(BACKEND, ['find', 'create']).replace(/### find\n\n```sh\n/, (m) => `${m}: <<'X'\n### x\n## y\nX\n`);
    writeKbDoc(repo, doc);
    stagePage(repo, 'demo', 'a.md', 'title: A\naction: upsert');
    assert.ok(call(['--scope', 'demo'], repo).ok);
    assert.equal(captures(dir, 'find').length, 1, 'find ran whole');
    assert.equal(captures(dir, 'create').length, 1, 'create kept its own template');
  });
});

test('a ## Commands or ### create heading inside an earlier fenced example is no section', () => {
  withCapture((stateFile, dir) => {
    const repo = makeRepo();
    const example = '## Example\n\n```md\n## Commands\n\n### create\n\n```sh\nexit 7\n```\n';
    writeKbDoc(repo, commandsDoc(BACKEND).replace('## Configuration', `${example.replace('```sh\nexit 7\n```\n', 'exit 7\n')}\`\`\`\n\n## Configuration`));
    stagePage(repo, 'demo', 'a.md', 'title: A\naction: upsert');
    const res = publish(repo);
    assert.ok(res.ok, res.err);
    assert.equal(captures(dir, 'create').length, 1);
  });
});

test('a fenced block left open refuses naming the document, with or without a ## Commands section', () => {
  for (const [label, doc] of [
    ['with commands', `${commandsDoc(BACKEND)}\n\`\`\`sh\nopen\n`],
    ['without commands', `${BACKEND}\n\n\`\`\`sh\nopen\n`],
  ]) {
    configCase(label, doc, publish, (res) => {
      assert.equal(res.ok, false);
      assert.ok(res.configRefusal);
      assert.match(res.err, /docs\/agents\/knowledge-base\.md has an unterminated fenced code block/);
    });
  }
});
