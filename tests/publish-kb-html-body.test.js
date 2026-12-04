'use strict';

// Suite for plugin/scripts/publish-kb.js: an upsert whose body opens with an HTML element is left staged
// before any backend call, under every body format, with the markdown reason; a delete or a patch takes
// no such check (INV-0109). Shared fixtures live in tests/publish-kb-setup.js.

const { test } = require('node:test');
const assert = require('node:assert');
const {
  makeRepo,
  commandsDoc,
  writeKbDoc,
  stagePage,
  call,
  captures,
  withCapture,
  isStaged,
  putHome,
  readState,
  PATCH_VERBS,
} = require('./publish-kb-setup');

const PLAIN = '- **Backend:** Some Wiki.';
const STORAGE = '- **Backend:** Confluence.\n- **Body format:** storage';

const opens = ['<p>x</p>\n', '</div>\n', '<ac:layout>\n', '<ac:structured-macro ac:name="toc"/>\n', '\n\n  <p>x\n', '<br/>\n', '<h1\n'];
const plain = ['<!-- note -->\nbody\n', '<https://example.com>\n', '<user@example.com>\n', '<tel:123>\n', '<urn:isbn:0451>\n', '    <p>\n', '<!DOCTYPE html>\n', '<?xml version="1.0"?>\n', '<![CDATA[x]]>\n', 'text <p>\n'];

for (const format of [PLAIN, STORAGE]) {
  for (const body of opens) {
    test(`an upsert opening with an element is left staged, no backend call (${format.includes('storage') ? 'storage' : 'markdown'}: ${JSON.stringify(body)})`, () => {
      withCapture((stateFile, dir) => {
        const repo = makeRepo();
        writeKbDoc(repo, commandsDoc(format));
        stagePage(repo, 'demo', 'a.md', 'title: Alpha\naction: upsert', body);
        const res = call(['--scope', 'demo'], repo);
        assert.match(res.out, /left staged: Alpha — .*staged bodies are markdown.*\/superdev:document/, res.out);
        assert.equal(captures(dir, 'create').length + captures(dir, 'find').length, 0, 'no backend call');
        assert.ok(isStaged(repo, 'a.md'));
      });
    });
  }
}

for (const body of plain) {
  test(`an upsert opening with ${JSON.stringify(body)} publishes`, () => {
    withCapture(() => {
      const repo = makeRepo();
      writeKbDoc(repo, commandsDoc(PLAIN));
      stagePage(repo, 'demo', 'a.md', 'title: Alpha\naction: upsert', body);
      const res = call(['--scope', 'demo'], repo);
      assert.match(res.out, /published \(created\): Alpha/, res.out);
    });
  });
}

test('a delete whose body opens with <p> deletes', () => {
  withCapture((stateFile) => {
    const repo = makeRepo();
    writeKbDoc(repo, commandsDoc(PLAIN));
    putHome(stateFile, 'x', { Alpha: { id: 'id-a', body: 'a\n' } });
    stagePage(repo, 'demo', 'a.md', 'title: Alpha\naction: delete', '<p>old</p>\n');
    const res = call(['--scope', 'demo'], repo);
    assert.match(res.out, /deleted: Alpha/, res.out);
    assert.ok(!isStaged(repo, 'a.md'));
  });
});

test('under links with storage, a parented upsert opening with <p> reports left staged with the markdown reason, not not-linked', () => {
  withCapture((stateFile, dir) => {
    const repo = makeRepo();
    writeKbDoc(repo, commandsDoc(`${STORAGE}\n- **Hierarchy:** links`, PATCH_VERBS));
    putHome(stateFile);
    stagePage(repo, 'demo', 'child.md', 'title: Child\naction: upsert\nparent: Home\nparent-section: How it works\nparent-link: - [Child](Child) — desc', '<p>x</p>\n');
    const res = call(['--scope', 'demo'], repo);
    assert.match(res.out, /left staged: Child — .*staged bodies are markdown/, res.out);
    assert.doesNotMatch(res.out, /not linked/);
    assert.equal(captures(dir, 'find').length, 0);
  });
});

test('a preflight refusal still reports not linked (a parented page missing parent-section)', () => {
  withCapture((stateFile, dir) => {
    const repo = makeRepo();
    writeKbDoc(repo, commandsDoc('- **Backend:** Some Wiki.\n- **Hierarchy:** links', PATCH_VERBS).replace(': parentId\n', ''));
    putHome(stateFile);
    stagePage(repo, 'demo', 'child.md', 'title: Child\naction: upsert\nparent: Home\nparent-link: - [Child](Child) — desc');
    const res = call(['--scope', 'demo'], repo);
    assert.match(res.out, /not linked: Child — .*no parent-section.* — fix: /, res.out);
    assert.equal(captures(dir, 'create').length, 0, 'no create call');
    assert.equal(readState(stateFile).Child, undefined);
  });
});
