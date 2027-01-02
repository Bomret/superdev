'use strict';

// Suite for plugin/scripts/scope.js's `publish` and `adopt` verbs: the anchor's published run-state snapshot
// (ADR 0042), its markers, the refusals, and the real fold into an anchor body, and the same for an ADF document and its
// sections per Repository component, with the `published` verb that reads either form (ADR 0368). The shared directory,
// `call`, and the init payload come from tests/scope-setup.js, the ADF nodes from tests/adf-nodes.js.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { tmp, call, cli, sliceJson, scopePath, run, writeDod } = require('./scope-setup');
const { publishText } = require(scopePath);
const { br, card, doc, heading, link, node, p, text } = require('./adf-nodes');

let r;

// --- publish / adopt: the anchor's published snapshot (ADR 0042) ---

let minimalRoot, minimalOriginal, minimalPublished, openAt, closeAt, adoptMinimalRoot;
test('publish|adopt round trip on a minimal ledger — Stage, Branch, Anchor, and a slice table only, the shape a fresh init leaves behind before any of Degraded/Unresolved/Deferred/Docs exist.', () => {
  assert.ok(call(['init', 'feat/publish-minimal', 'planned'], sliceJson).ok);
  minimalRoot = path.join(tmp, '.superdev', 'scopes', 'publish-minimal');
  minimalOriginal = fs.readFileSync(path.join(minimalRoot, 'ledger.md'), 'utf8');
  minimalPublished = publishText(minimalRoot);
  assert.ok(minimalPublished.startsWith('## Run state\n'), 'publish output opens with the Run state heading');
  assert.strictEqual(
    (minimalPublished.match(/^#{1,6} /gm) || []).length,
    1,
    'publish output carries no other heading'
  );
  openAt = minimalPublished.indexOf('<!-- scope-run-state -->');
  closeAt = minimalPublished.indexOf('<!-- /scope-run-state -->');
  assert.ok(openAt > 0 && closeAt > openAt, 'publish output wraps its payload between the two markers');
  // A different location, same basename as the slug — adopt checks the run-root directory name
  // against the branch slug, so the adopted copy cannot sit under .superdev/scopes/ beside the
  // original without colliding on that same name.
  adoptMinimalRoot = path.join(tmp, 'adopted-elsewhere', 'publish-minimal');
  fs.mkdirSync(path.dirname(adoptMinimalRoot), { recursive: true });
  run(['adopt', '--root', adoptMinimalRoot], tmp, minimalPublished);
  assert.strictEqual(
    fs.readFileSync(path.join(adoptMinimalRoot, 'ledger.md'), 'utf8'),
    minimalOriginal,
    'adopt reproduces a minimal ledger byte-for-byte'
  );
});

test('The same round trip on a ledger carrying the Stage, Branch, Anchor, Degraded, Unresolved, Deferred, Minors, Docs, PR, and Deploy header lines, plus a slice table.', () => {
  assert.ok(call(['init', 'feat/publish-full', 'planned'], sliceJson).ok);
  const fullRoot = path.join(tmp, '.superdev', 'scopes', 'publish-full');
  const F = ['--root', fullRoot];
  assert.ok(call(['degraded', 'add', 'a denied pass', ...F]).ok);
  assert.ok(call(['unresolved', 'add', 'suite still red', ...F]).ok);
  assert.ok(call(['deferred', 'add', 'a deferred finding', ...F]).ok);
  assert.ok(call(['minors', 'add', '02', ...F]).ok);
  assert.ok(call(['docs', 'set', 'inline', ...F]).ok);
  assert.ok(call(['pr', 'set', '789', ...F]).ok);
  assert.ok(call(['deploy', 'set', 'pve', 'deployed', ...F]).ok);
  assert.ok(call(['deploy', 'set', 'proxy', 'failed', '--exit', '2', ...F]).ok);
  const fullOriginal = fs.readFileSync(path.join(fullRoot, 'ledger.md'), 'utf8');
  const fullPublished = publishText(fullRoot);
  const adoptFullRoot = path.join(tmp, 'adopted-elsewhere', 'publish-full');
  fs.mkdirSync(path.dirname(adoptFullRoot), { recursive: true });
  run(['adopt', '--root', adoptFullRoot], tmp, fullPublished);
  assert.strictEqual(
    fs.readFileSync(path.join(adoptFullRoot, 'ledger.md'), 'utf8'),
    fullOriginal,
    'adopt reproduces a fully-populated ledger byte-for-byte'
  );
  assert.strictEqual(call(['get', 'minors', '--root', adoptFullRoot]).out, '02', 'the adopted ledger keeps the Minor queue');
  assert.strictEqual(
    call(['get', 'pr', '--root', adoptFullRoot]).out,
    '#789',
    'the adopted ledger still reads the PR number'
  );
  assert.strictEqual(
    call(['deploy', 'get', '--root', adoptFullRoot]).out,
    'pve deployed\nproxy failed exit 2',
    'the adopted ledger still reads the deploy record'
  );
});

test('The same round trip at stage `submitted` (issue #682) — the snapshot preserves the stage rather than dropping or renaming it.', () => {
  assert.ok(call(['init', 'feat/publish-submitted', 'planned'], sliceJson).ok);
  const submittedRoot = path.join(tmp, '.superdev', 'scopes', 'publish-submitted');
  assert.ok(call(['stage', 'set', 'reviewed', '--root', submittedRoot]).ok);
  assert.ok(call(['stage', 'set', 'submitted', '--root', submittedRoot]).ok);
  const submittedOriginal = fs.readFileSync(path.join(submittedRoot, 'ledger.md'), 'utf8');
  const submittedPublished = publishText(submittedRoot);
  const adoptSubmittedRoot = path.join(tmp, 'adopted-elsewhere', 'publish-submitted');
  writeDod(adoptSubmittedRoot);
  run(['adopt', '--root', adoptSubmittedRoot], tmp, submittedPublished);
  assert.strictEqual(
    fs.readFileSync(path.join(adoptSubmittedRoot, 'ledger.md'), 'utf8'),
    submittedOriginal,
    'adopt reproduces a submitted ledger byte-for-byte'
  );
  assert.strictEqual(
    call(['get', 'stage', '--root', adoptSubmittedRoot]).out,
    'submitted',
    'the adopted ledger still reads stage submitted'
  );
});

test('publish: a run root holding no ledger.md refuses, one line on stderr, nothing written.', () => {
  const noLedgerRoot = path.join(tmp, '.superdev', 'scopes', 'no-such-scope');
  r = call(['publish', '--root', noLedgerRoot]);
  assert.ok(!r.ok && /no ledger at/.test(r.err), 'publish with no ledger.md refused, naming the path: ' + (r.err || ''));
  assert.ok(!fs.existsSync(noLedgerRoot), 'publish creates nothing on refusal');
});

test('adopt: no opening marker at all refuses, and writes nothing.', () => {
  const noOpenRoot = path.join(tmp, 'adopted-elsewhere', 'no-open-marker');
  fs.mkdirSync(path.dirname(noOpenRoot), { recursive: true });
  r = call(['adopt', '--root', noOpenRoot], '# Some anchor\n\nJust a description, no run-state markers at all.\n');
  assert.ok(!r.ok && /no ".*scope-run-state.*" marker/.test(r.err), 'adopt with no opening marker refused: ' + (r.err || ''));
  assert.ok(!fs.existsSync(path.join(noOpenRoot, 'ledger.md')), 'adopt writes nothing on that refusal');
});

test('adopt: a body carrying only the retired `superdev:run-state` pair refuses naming the opening marker.', () => {
  const retiredRoot = path.join(tmp, 'adopted-elsewhere', 'publish-minimal-retired');
  fs.mkdirSync(path.dirname(retiredRoot), { recursive: true });
  const retiredBody = minimalPublished.replaceAll('scope-run-state', 'superdev:run-state');
  r = call(['adopt', '--root', retiredRoot], retiredBody);
  assert.ok(!r.ok && r.err.includes('no "<!-- scope-run-state -->" marker'), 'adopt refused, naming the marker it reads: ' + (r.err || ''));
  assert.ok(!fs.existsSync(path.join(retiredRoot, 'ledger.md')), 'adopt writes nothing on that refusal');
});

test('adopt: an opening marker with no closing marker refuses.', () => {
  const noCloseRoot = path.join(tmp, 'adopted-elsewhere', 'no-close-marker');
  fs.mkdirSync(path.dirname(noCloseRoot), { recursive: true });
  const noCloseBody = '## Run state\n\n<!-- scope-run-state -->\n\n**Branch:** feat/no-close-marker\n';
  r = call(['adopt', '--root', noCloseRoot], noCloseBody);
  assert.ok(!r.ok && /no ".*\/scope-run-state.*" marker/.test(r.err), 'adopt with no closing marker refused: ' + (r.err || ''));
  assert.ok(!fs.existsSync(path.join(noCloseRoot, 'ledger.md')), 'adopt writes nothing on that refusal');
});

test('adopt: a closing marker that appears before the opening one refuses.', () => {
  const reversedRoot = path.join(tmp, 'adopted-elsewhere', 'reversed-markers');
  fs.mkdirSync(path.dirname(reversedRoot), { recursive: true });
  const reversedBody =
    '<!-- /scope-run-state -->\n\n# Some anchor\n\n<!-- scope-run-state -->\n\n**Branch:** feat/reversed-markers\n';
  r = call(['adopt', '--root', reversedRoot], reversedBody);
  assert.ok(!r.ok && /appears before its/.test(r.err), 'adopt with a closing marker before the opening one refused: ' + (r.err || ''));
  assert.ok(!fs.existsSync(path.join(reversedRoot, 'ledger.md')), 'adopt writes nothing on that refusal');
});

test('adopt: more than one opening marker refuses — which payload to adopt cannot be resolved.', () => {
  const dupOpenRoot = path.join(tmp, 'adopted-elsewhere', 'dup-open-marker');
  fs.mkdirSync(path.dirname(dupOpenRoot), { recursive: true });
  const dupOpenBody =
    '<!-- scope-run-state -->\n**Branch:** feat/dup-open-marker\n<!-- /scope-run-state -->\n\n' +
    '<!-- scope-run-state -->\n**Branch:** feat/dup-open-marker\n<!-- /scope-run-state -->\n';
  r = call(['adopt', '--root', dupOpenRoot], dupOpenBody);
  assert.ok(!r.ok && /2 times/.test(r.err), 'adopt with a duplicated opening marker refused: ' + (r.err || ''));
  assert.ok(!fs.existsSync(path.join(dupOpenRoot, 'ledger.md')), 'adopt writes nothing on that refusal');
});

test('adopt: a payload with no **Branch:** line fails the schema — the heading is reconstructed from that line, so its absence is the case that matters.', () => {
  const noBranchRoot = path.join(tmp, 'adopted-elsewhere', 'no-branch');
  fs.mkdirSync(path.dirname(noBranchRoot), { recursive: true });
  const noBranchBody =
    '## Run state\n\n<!-- scope-run-state -->\n\n**Stage:** implementing\n**Anchor:** #1 — anchor\n\n' +
    '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n' +
    '<!-- /scope-run-state -->\n';
  r = call(['adopt', '--root', noBranchRoot], noBranchBody);
  assert.ok(!r.ok && /no \*\*Branch:\*\* line/.test(r.err), 'adopt with no Branch line refused: ' + (r.err || ''));
  assert.ok(!fs.existsSync(path.join(noBranchRoot, 'ledger.md')), 'adopt writes nothing on a schema failure');
});

test('adopt: a `**Minors:**` bullet that is no id in the payload\'s slice table refuses, and writes nothing — the anchor body is editable by anyone with issue access, and the controller derives `reports/<id>/progress.md` from it.', () => {
  const badMinorRoot = path.join(tmp, 'adopted-elsewhere', 'bad-minor');
  fs.mkdirSync(path.dirname(badMinorRoot), { recursive: true });
  const badMinorBody = (bullet) =>
    '## Run state\n\n<!-- scope-run-state -->\n\n**Stage:** implementing\n**Minors:**\n' + bullet + '\n**Branch:** feat/bad-minor\n**Anchor:** #1 — anchor\n\n' +
    '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n' +
    '| 01 | #2 | one | behavior | — | merged | a..b |\n' +
    '<!-- /scope-run-state -->\n';
  r = call(['adopt', '--root', badMinorRoot], badMinorBody('- ../x'));
  assert.ok(!r.ok && /Minors/.test(r.err) && /\.\.\/x/.test(r.err), 'adopt with a non-id Minors bullet refused: ' + (r.err || ''));
  assert.ok(!fs.existsSync(path.join(badMinorRoot, 'ledger.md')), 'adopt writes nothing on a bad Minors bullet');
  r = call(['adopt', '--root', badMinorRoot], badMinorBody('- 99'));
  assert.ok(!r.ok && /99/.test(r.err), 'adopt with a Minors bullet the slice table lacks refused: ' + (r.err || ''));
  writeDod(badMinorRoot);
  assert.ok(call(['adopt', '--root', badMinorRoot], badMinorBody('- 01')).ok, 'adopt with a Minors bullet naming a table id succeeds');
});

test('adopt: a damaged tier record refuses, and writes nothing; a recorded and an unjudged one reach the adopting machine.', () => {
  const root = path.join(tmp, 'adopted-elsewhere', 'tiers');
  const body = (tier) =>
    `## Run state\n\n<!-- scope-run-state -->\n\n**Stage:** implementing\n**Branch:** feat/tiers\n**Anchor:** #1 — anchor\n${tier}\n\n` +
    '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n' +
    '| 01 | #2 | one | behavior | — | todo | — |\n<!-- /scope-run-state -->\n';
  writeDod(root);
  for (const tier of ['**Tier:** medium — r', '**Tier:** full', '**Tier:** full — ', '**Tier:**', '**Tier:** full — a\u2028b', '**Tier:** full — a\n**Tier:** full — a']) {
    r = call(['adopt', '--root', root], body(tier));
    assert.ok(!r.ok && /tier record|more than one \*\*Tier:\*\* line/.test(r.err), `${tier}: ${r.err}`);
    assert.ok(!fs.existsSync(path.join(root, 'ledger.md')), tier);
  }
  assert.ok(call(['adopt', '--root', root], body('**Tier:** full — one slice rewrites the login')).ok);
  assert.strictEqual(call(['tier', '--root', root]).out, 'tier: full\nsimplicity: skip\nreason: one slice rewrites the login');
  const unjudged = writeDod(path.join(tmp, 'adopted-unjudged', 'tiers'));
  assert.ok(call(['adopt', '--root', unjudged], body('**Tier:** unjudged — a plan revision changed a slice')).ok);
  assert.strictEqual(call(['get', 'tier', '--root', unjudged]).out, 'unknown — unjudged: a plan revision changed a slice');
});

test('adopt: the adopting machine holds the published list of slices built at lite, and a list with an id outside the slice table refuses and writes nothing.', () => {
  const root = path.join(tmp, 'adopted-elsewhere', 'built');
  const body = (list) =>
    `## Run state\n\n<!-- scope-run-state -->\n\n**Stage:** implementing\n**Branch:** feat/built\n**Anchor:** #1 — anchor\n**Tier:** full — one large slice\n${list}\n\n` +
    '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n' +
    '| 01 | #2 | one | behavior | — | merged | — |\n| 02 | #3 | two | behavior | — | in-progress | — |\n<!-- /scope-run-state -->\n';
  writeDod(root);
  for (const list of ['**Built at lite:** 99', '**Built at lite:** 01, ../x', '**Built at lite:**', '**Built at lite:** 01\n**Built at lite:** 02']) {
    r = call(['adopt', '--root', root], body(list));
    assert.ok(!r.ok && /\*\*Built at lite:\*\* line/.test(r.err), `${list}: ${r.err}`);
    assert.ok(!fs.existsSync(path.join(root, 'ledger.md')), list);
  }
  assert.ok(call(['adopt', '--root', root], body('**Built at lite:** 01, 02')).ok);
  assert.strictEqual(call(['get', 'built-at-lite', '--root', root]).out, '01, 02');
});

let existingRoot, existingBefore, validBody;
test('adopt: a refusal shows no control or bidirectional character of the payload it quotes.', () => {
  const root = path.join(tmp, 'adopt-printable', 'publish-minimal');
  const body = ['<!-- scope-run-state -->', '**Stage:** planned', '**Branch:** feat/publish-minimal', '',
    '| id | issue | title | type | depends-on | status | range |', '|---|---|---|---|---|---|---|',
    '| a/\u009b\u202eb | #1 | t | behavior | — | todo | — |', '<!-- /scope-run-state -->', ''].join('\n');
  const r = call(['adopt', '--root', root], body);
  assert.ok(!r.ok && /slice id "a\/\\u\{9b\}\\u\{202e\}b" is refused/.test(r.err), JSON.stringify(r.err));
});

test('adopt: a run root whose ledger.md already exists refuses, and leaves that ledger untouched.', () => {
  existingRoot = path.join(tmp, 'adopted-elsewhere', 'already-there');
  fs.mkdirSync(existingRoot, { recursive: true });
  fs.writeFileSync(path.join(existingRoot, 'ledger.md'), '# Ledger — already-there\n\n**Stage:** merged\n', 'utf8');
  existingBefore = fs.readFileSync(path.join(existingRoot, 'ledger.md'), 'utf8');
  validBody =
    '## Run state\n\n<!-- scope-run-state -->\n\n**Stage:** implementing\n**Branch:** feat/already-there\n**Anchor:** #1 — anchor\n\n' +
    '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n' +
    '<!-- /scope-run-state -->\n';
  r = call(['adopt', '--root', existingRoot], validBody);
  assert.ok(!r.ok && /already exists/.test(r.err), 'adopt with an existing ledger.md refused: ' + (r.err || ''));
  assert.strictEqual(
    fs.readFileSync(path.join(existingRoot, 'ledger.md'), 'utf8'),
    existingBefore,
    'the existing ledger is left untouched'
  );
});

test('adopt: a run root whose directory name does not match the Branch line\'s slug refuses.', () => {
  const mismatchRoot = path.join(tmp, 'adopted-elsewhere', 'wrong-name');
  fs.mkdirSync(path.dirname(mismatchRoot), { recursive: true });
  r = call(['adopt', '--root', mismatchRoot], validBody); // validBody's Branch slug is already-there
  assert.ok(!r.ok && /does not match the branch slug/.test(r.err), 'adopt with a mismatched run root refused: ' + (r.err || ''));
  assert.ok(!fs.existsSync(path.join(mismatchRoot, 'ledger.md')), 'adopt writes nothing on a slug mismatch');
});

// `shipped` is terminal (`## The stage never moves backwards`), so adopting one would write dod.md, name the run kind
// `resumed`, and cut a scopetree — only to have every later `stage set` then refuse the ledger it just built.
let shippedRoot, shippedBody;
test('adopt: a payload whose Stage reads "shipped" refuses.', () => {
  shippedRoot = path.join(tmp, 'adopted-elsewhere', 'shipped-snapshot');
  fs.mkdirSync(path.dirname(shippedRoot), { recursive: true });
  shippedBody =
    '## Run state\n\n<!-- scope-run-state -->\n\n**Stage:** shipped\n**Branch:** feat/shipped-snapshot\n**Anchor:** #1 — anchor\n\n' +
    '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n' +
    '<!-- /scope-run-state -->\n';
  r = call(['adopt', '--root', shippedRoot], shippedBody);
  assert.ok(!r.ok && /shipped/.test(r.err), 'adopt with a shipped snapshot refused: ' + (r.err || ''));
  assert.ok(!fs.existsSync(path.join(shippedRoot, 'ledger.md')), 'adopt writes nothing on that refusal');
});

test('adopt: a `closed` snapshot refuses the same way (ADR 0106).', () => {
  const closedRoot = path.join(tmp, 'adopted-elsewhere', 'closed-snapshot');
  r = call(['adopt', '--root', closedRoot], shippedBody.replace('Stage:** shipped', 'Stage:** closed').replace('shipped-snapshot', 'closed-snapshot'));
  assert.ok(!r.ok && /closed/.test(r.err), 'adopt with a closed snapshot refused: ' + (r.err || ''));
  assert.ok(!fs.existsSync(path.join(closedRoot, 'ledger.md')), 'adopt writes nothing on that refusal');
});

test('adopt: a payload with no Stage line refuses as `--shipped` does, since a ledger adopted without one could never move its stage again.', () => {
  const stagelessRoot = path.join(tmp, 'adopted-elsewhere', 'stageless-snapshot');
  r = call(['adopt', '--root', stagelessRoot], shippedBody.replace('**Stage:** shipped\n', '').replace('shipped-snapshot', 'stageless-snapshot'));
  assert.ok(!r.ok && /no \*\*Stage:\*\* line/.test(r.err), 'adopt with a stage-less snapshot refused, naming the line: ' + (r.err || ''));
  assert.ok(!fs.existsSync(path.join(stagelessRoot, 'ledger.md')), 'adopt writes nothing on a stage-less payload');
});

test('adopt --shipped: the explicit opt-in recreates a shipped original\'s run root from its anchor\'s snapshot (shipped-run.md\'s `## Adopting a shipped original`, ADR 0124), where plain adopt refuses.', () => {
  const shippedOptRoot = path.join(tmp, 'adopted-elsewhere', 'shipped-opt-in');
  r = call(['adopt', '--shipped', '--root', shippedOptRoot], shippedBody.replace('shipped-snapshot', 'shipped-opt-in'));
  assert.ok(r.ok, 'adopt --shipped adopts a shipped snapshot: ' + (r.err || ''));
  assert.strictEqual(call(['get', 'stage', '--root', shippedOptRoot]).out, 'shipped', 'the adopted ledger reads shipped');
});

for (const [stageLine, name] of [
  ['**Stage:** implementing\n', 'shipped-opt-in-live'],
  ['**Stage:** closed\n', 'shipped-opt-in-closed'],
  ['', 'shipped-opt-in-stageless'],
]) {
  test(`adopt --shipped accepts \`shipped\` and only \`shipped\`: a live, a closed, or a stage-less payload refuses and writes nothing, so the opt-in never adopts what run init's own adopt path owns. (${stageLine})`, () => {
    const optRoot = path.join(tmp, 'adopted-elsewhere', name);
    r = call(['adopt', '--shipped', '--root', optRoot], shippedBody.replace('**Stage:** shipped\n', stageLine).replace('shipped-snapshot', name));
    assert.ok(!r.ok && /--shipped adopts only/.test(r.err), `adopt --shipped refuses ${name}: ` + (r.err || ''));
    assert.ok(!fs.existsSync(path.join(optRoot, 'ledger.md')), `adopt --shipped writes nothing for ${name}`);
    if (!stageLine) {
      assert.ok(/carries no \*\*Stage:\*\* line/.test(r.err), 'a stage-less refusal names the missing Stage line: ' + r.err);
    }
  });
}

test('adopt disregards every heading in the body: a bare `#`-led line and a fenced `#`-led line sitting *inside* the payload, between two slice-table rows, neither end the payload early nor trigger a refusal — the markers alone decide where it starts and stops, so heading-shaped content between them is just more payload text.', () => {
  const headingsInsideRoot = path.join(tmp, 'adopted-elsewhere', 'headings-inside-payload');
  writeDod(headingsInsideRoot);
  const headingsInsideBody =
    '## Run state\n\n<!-- scope-run-state -->\n\n**Stage:** implementing\n**Branch:** feat/headings-inside-payload\n**Anchor:** #1 — anchor\n\n' +
    '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n' +
    '| 01 | #1 | one | behavior | — | merged | — |\n' +
    '# a bare heading sitting between two rows\n' +
    '```bash\n# a fenced heading-shaped line, also between two rows\nnpm i\n```\n' +
    '| 02 | #2 | two | behavior | 01 | merged | — |\n' +
    '<!-- /scope-run-state -->\n';
  r = call(['adopt', '--root', headingsInsideRoot], headingsInsideBody);
  assert.ok(r.ok, 'adopt with heading-shaped lines inside the payload should pass: ' + (r.err || ''));
  assert.strictEqual(
    call(['get', 'slices', '--root', headingsInsideRoot]).out,
    '01\t#1\tone\tbehavior\t—\tmerged\t—\n02\t#2\ttwo\tbehavior\t01\tmerged\t—',
    'neither row is dropped — the headings inside the payload never truncated it'
  );
});

test('adopt takes only what sits between the markers from a body carrying other sections around them — the shape a real anchor issue body has (a description, then the snapshot, then comments or other content the code host renders around it) — including sections whose own content reuses ledger vocabulary (an unrelated table, prose mentioning "**Degraded:**"/"**Unresolved:**"/ "**Deferred:**"): none of that plays any part in bounding the payload, so none of it triggers a refusal the way the inferred-boundary rule this replaced did.', () => {
  const sectionedRoot = path.join(tmp, 'adopted-elsewhere', 'sectioned');
  writeDod(sectionedRoot);
  const sectionedBody =
    '# Add a widget\n\nSome description of the feature.\n\n' +
    '## Run state\n\n<!-- scope-run-state -->\n\n**Stage:** merged\n**Branch:** feat/sectioned\n**Anchor:** #1 — anchor\n\n' +
    '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n' +
    '| 01 | #1 | one | behavior | — | merged | — |\n' +
    '<!-- /scope-run-state -->\n\n' +
    '## Non-goals\n\n- Not covering X\n\n' +
    '## Comments\n\nsomeone commented, "**Degraded:** a pass here too" and pasted an unrelated table:\n\n' +
    '| left | right |\n|---|---|\n| a | b |\n';
  r = call(['adopt', '--root', sectionedRoot], sectionedBody);
  assert.ok(r.ok, 'adopt with other sections, including ledger-shaped prose, around Run state should pass: ' + (r.err || ''));
  const sectionedLedger = fs.readFileSync(path.join(sectionedRoot, 'ledger.md'), 'utf8');
  assert.ok(sectionedLedger.startsWith('# Ledger — sectioned'), 'the ledger heading is reconstructed');
  assert.ok(!sectionedLedger.includes('Some description'), 'the section before Run state is not carried in');
  assert.ok(!sectionedLedger.includes('someone commented') && !sectionedLedger.includes('left | right'), 'the section after Run state is not carried in either');
  assert.strictEqual(call(['get', 'stage', '--root', sectionedRoot]).out, 'merged', 'the adopted ledger reads correctly through the normal verbs');
});

// Hand-built fixtures are exactly what let both the truncation and the false-refusal through the last two review
// cycles, so this one uses the real output instead.
let realRoot, RS, realOriginal, realPublished, realBodyRunStateLast, realAdoptRoot;
test('adopt round-trips a real `publish --root` result (the actual CLI, spawned as a subprocess, not the in-process pure function) spliced into a realistic multi-section anchor body — Definition of Done checkboxes, Non-goals bullets, and a Slice graph mermaid fence — with the Run state section placed last.', () => {
  assert.ok(call(['init', 'feat/real-publish-splice', 'planned'], sliceJson).ok);
  realRoot = path.join(tmp, '.superdev', 'scopes', 'real-publish-splice');
  RS = ['--root', realRoot];
  assert.ok(call(['degraded', 'add', 'a denied pass', ...RS]).ok);
  assert.ok(call(['unresolved', 'add', 'suite still red', ...RS]).ok);
  realOriginal = fs.readFileSync(path.join(realRoot, 'ledger.md'), 'utf8');
  realPublished = execFileSync(process.execPath, [scopePath, 'publish', '--root', realRoot], { encoding: 'utf8' });
  realBodyRunStateLast =
    '# Add a widget\n\nSome description of the feature.\n\n' +
    '## Definition of Done\n\n- [x] one thing\n- [ ] another thing\n\n' +
    '## Non-goals\n\n- Not covering X\n\n' +
    '## Slice graph\n\n```mermaid\ngraph TD\n  01 --> 02\n```\n\n' +
    realPublished;
  realAdoptRoot = path.join(tmp, 'adopted-elsewhere', 'real-publish-splice');
  writeDod(realAdoptRoot);
  run(['adopt', '--root', realAdoptRoot], tmp, realBodyRunStateLast);
  assert.strictEqual(
    fs.readFileSync(path.join(realAdoptRoot, 'ledger.md'), 'utf8'),
    realOriginal,
    'adopt reproduces the ledger byte-for-byte from a real publish output, Run state placed last'
  );
});

test('The same real published payload, placed *before* Definition of Done instead of after it — the markers bound the payload regardless of where among the other sections it sits.', () => {
  const realBodyRunStateFirst =
    '# Add a widget\n\nSome description of the feature.\n\n' +
    realPublished + '\n\n' +
    '## Definition of Done\n\n- [x] one thing\n- [ ] another thing\n\n' +
    '## Non-goals\n\n- Not covering X\n\n' +
    '## Slice graph\n\n```mermaid\ngraph TD\n  01 --> 02\n```\n';
  const realAdoptFirstRoot = path.join(tmp, 'adopted-elsewhere', 'real-publish-splice-first');
  fs.mkdirSync(path.dirname(realAdoptFirstRoot), { recursive: true });
  // Adopting into the same slug at a second location — the run root's basename, not its parent
  // directory, is what adopt checks against the Branch slug.
  writeDod(path.join(tmp, 'adopted-elsewhere', 'real-publish-splice-second-parent', 'real-publish-splice'));
  run(
    ['adopt', '--root', path.join(tmp, 'adopted-elsewhere', 'real-publish-splice-second-parent', 'real-publish-splice')],
    tmp,
    realBodyRunStateFirst,
  );
  assert.strictEqual(
    fs.readFileSync(
      path.join(tmp, 'adopted-elsewhere', 'real-publish-splice-second-parent', 'real-publish-splice', 'ledger.md'),
      'utf8',
    ),
    realOriginal,
    'adopt reproduces the ledger byte-for-byte from a real publish output placed before Definition of Done'
  );
});

// The fence is masked before the marker scan runs, so it is neither mistaken for the real payload nor counted as a
// second opening marker.
test('A fenced illustrative example of the marker syntax — the only way to *show* an HTML comment to a human, since it renders invisibly otherwise — sits elsewhere in the body alongside the real payload.', () => {
  const fencedExampleRoot = path.join(tmp, 'adopted-elsewhere', 'fenced-example');
  writeDod(fencedExampleRoot);
  const fencedExampleBody =
    '# Anchor\n\n' +
    'Here is what the snapshot looks like:\n\n' +
    '```markdown\n<!-- scope-run-state -->\n**Stage:** shipped\n**Branch:** feat/wrong-slug\n<!-- /scope-run-state -->\n```\n\n' +
    '## Run state\n\n<!-- scope-run-state -->\n\n**Stage:** implementing\n**Branch:** feat/fenced-example\n**Anchor:** #1 — anchor\n\n' +
    '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n' +
    '| 01 | #1 | one | behavior | — | merged | — |\n' +
    '<!-- /scope-run-state -->\n';
  r = call(['adopt', '--root', fencedExampleRoot], fencedExampleBody);
  assert.ok(r.ok, 'adopt with a fenced illustrative example alongside the real payload should pass: ' + (r.err || ''));
  assert.strictEqual(call(['get', 'stage', '--root', fencedExampleRoot]).out, 'implementing', 'the real payload, not the fenced example, was adopted');
});

test('A body whose *only* marker pair sits inside a fence carries no real payload at all — the markers are masked away before the scan, so this reads exactly as "no opening marker" and refuses, rather than silently adopting the fenced example as live state.', () => {
  const onlyFencedRoot = path.join(tmp, 'adopted-elsewhere', 'only-fenced-markers');
  fs.mkdirSync(path.dirname(onlyFencedRoot), { recursive: true });
  const onlyFencedBody =
    '# Anchor\n\nOnly a fenced illustrative example, no real payload:\n\n' +
    '```markdown\n<!-- scope-run-state -->\n**Stage:** shipped\n**Branch:** feat/only-fenced-markers\n<!-- /scope-run-state -->\n```\n';
  r = call(['adopt', '--root', onlyFencedRoot], onlyFencedBody);
  assert.ok(!r.ok && r.err.includes('no "<!-- scope-run-state -->" marker'), 'adopt with only a fenced example and no real payload refuses rather than fabricating control flow: ' + JSON.stringify(r));
  assert.ok(!fs.existsSync(path.join(onlyFencedRoot, 'ledger.md')), 'adopt writes nothing on that refusal');
});

test('An unterminated fence in the body refuses outright, the same posture kb-patch.js\'s merge() already takes: guessing where the fence would have closed risks masking real markers past it.', () => {
  const unterminatedFenceRoot = path.join(tmp, 'adopted-elsewhere', 'unterminated-fence');
  fs.mkdirSync(path.dirname(unterminatedFenceRoot), { recursive: true });
  const unterminatedFenceBody =
    '# Anchor\n\n```markdown\nan opened fence that never closes\n\n' +
    '## Run state\n\n<!-- scope-run-state -->\n\n**Branch:** feat/unterminated-fence\n\n' +
    '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n' +
    '<!-- /scope-run-state -->\n';
  r = call(['adopt', '--root', unterminatedFenceRoot], unterminatedFenceBody);
  assert.ok(!r.ok && /unterminated fenced code block/.test(r.err), 'adopt with an unterminated fence refuses, naming it: ' + (r.err || ''));
  assert.ok(!fs.existsSync(path.join(unterminatedFenceRoot, 'ledger.md')), 'adopt writes nothing on that refusal');
});

// Every fixture above builds its anchor body by hand, splicing scope.js's own publish output straight into a string.
// Production never does that: run-state.md's `## Publishing run state` mechanism pipes the fetched anchor body to `publish`
// and adopts what it prints, so the cases below do too.
let foldRoot;
const publishInto = (body) => execFileSync(process.execPath, [scopePath, 'publish', '--root', foldRoot], { encoding: 'utf8', input: body });
test('the real fold: publish into an anchor body → adopt', () => {
  assert.ok(call(['init', 'feat/publish-fold', 'planned'], sliceJson).ok);
  foldRoot = path.join(tmp, '.superdev', 'scopes', 'publish-fold');
});

let merged1;
test('Append: a fresh anchor body carrying no `## Run state` section yet.', () => {
  merged1 = publishInto('# Add a widget\n\nSome description.\n\n## Non-goals\n\n- Not covering X\n');
  assert.ok(merged1.includes('## Run state'), 'the fold appends the Run state section to a body carrying none');
  assert.ok(merged1.startsWith('# Add a widget'), 'the section ahead of it survives untouched');
  assert.ok(merged1.includes('## Non-goals'), 'the section after it survives untouched');
});

let merged2, stripRunState;
test('Replace: a further ledger write, then a second publish folded into the body the first fold just produced — the shape a later command\'s publish under run-state.md\'s `## Publishing run state` takes.', () => {
  assert.ok(call(['degraded', 'add', 'a denied pass', '--root', foldRoot]).ok);
  merged2 = publishInto(merged1);
  assert.strictEqual((merged2.match(/^## Run state$/gm) || []).length, 1, 'the second fold replaces the section rather than appending a second one');
  assert.ok(merged2.includes('a denied pass'), 'the replaced section carries the later write');
  assert.ok(merged2.startsWith('# Add a widget'), 'the surrounding body still survives the replace');
  // Splice the `## Run state` section (through the next heading of level 1 or 2, or EOF) out of
  // each body, the section merge's own boundary rule, and compare what's left byte-for-byte —
  // the DoD's "every byte outside the section identical" criterion, not just a prefix check.
  stripRunState = (text) => {
    const lines = text.split('\n');
    const start = lines.findIndex((l) => /^## Run state\s*$/.test(l));
    if (start === -1) return text;
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i++) {
      if (/^#{1,2}(\s|$)/.test(lines[i])) {
        end = i;
        break;
      }
    }
    lines.splice(start, end - start);
    return lines.join('\n');
  };
  assert.strictEqual(
    stripRunState(merged2),
    stripRunState(merged1),
    'the replace leaves every byte outside the ## Run state section identical'
  );
});

test('Round trip: adopting the published body reproduces the ledger byte-for-byte.', () => {
  const foldedOriginal = fs.readFileSync(path.join(foldRoot, 'ledger.md'), 'utf8');
  const foldAdoptRoot = path.join(tmp, 'adopted-elsewhere', 'publish-fold');
  writeDod(foldAdoptRoot);
  run(['adopt', '--root', foldAdoptRoot], tmp, merged2);
  assert.strictEqual(
    fs.readFileSync(path.join(foldAdoptRoot, 'ledger.md'), 'utf8'),
    foldedOriginal,
    'adopting the published body reproduces the ledger byte-for-byte'
  );
});

for (const name of ['run-state', 'dod-line']) {
  test(`Pin: the modules holding scope.js's fence-aware readers (the run-state adopt and the dod-line edit) share kb-patch.js's fence-masking rule, which lives in lib/md-sections.js, via \`require\` rather than growing a private copy that could silently diverge (ADR 0022's second-reader lesson). (${name})`, () => {
    const src = fs.readFileSync(path.join(path.dirname(scopePath), '..', 'lib', `${name}.js`), 'utf8');
    assert.ok(
      /const\s*\{[^}]*\bmaskFencedLines\b[^}]*\}\s*=\s*require\(['"]\.\/md-sections\.js['"]\)/.test(src),
      `${name}.js requires maskFencedLines from md-sections.js`
    );
    assert.strictEqual(
      (src.match(/function\s+maskFencedLines\s*\(/g) || []).length,
      0,
      `${name}.js defines no private maskFencedLines of its own`
    );
  });
}

test('A slice id that would lead outside reports/<id>/ is refused everywhere a reports path is built (triage #1342).', () => {
  const badIds = ['../x', 'a/b', '/abs', 'a\\b', '..', ''];
  const row01 = /^\| 01 \|/m;
  assert.ok(row01.test(minimalPublished), 'fixture snapshot holds an `01` row');
  let n = 0;
  for (const bad of badIds) {
    const body = minimalPublished.replace(row01, `| ${bad} |`);
    const ghost = path.join(tmp, `bad-${n++}`, 'publish-minimal');
    fs.mkdirSync(path.dirname(ghost), { recursive: true });
    r = call(['adopt', '--root', ghost], body);
    assert.ok(!r.ok && r.err.includes(`"${bad}"`) && /slice id/.test(r.err), `adopt refuses table id ${JSON.stringify(bad)}: ${r.err}`);
    assert.ok(!fs.existsSync(path.join(ghost, 'ledger.md')), 'no ledger written');
  }
  for (const good of ['S1', 'api-auth']) {
    const ghost = path.join(tmp, `good-${n++}`, 'publish-minimal');
    fs.mkdirSync(path.dirname(ghost), { recursive: true });
    r = call(['adopt', '--root', ghost], minimalPublished.replace(row01, `| ${good} |`));
    assert.ok(r.ok, `adopt accepts table id ${good}: ${r.err}`);
  }
  for (const bad of badIds.filter(Boolean)) {
    const ghost = path.join(tmp, `badm-${n++}`, 'publish-minimal');
    fs.mkdirSync(path.dirname(ghost), { recursive: true });
    const body = minimalPublished.replace('**Branch:**', `**Minors:**\n- ${bad}\n\n**Branch:**`);
    r = call(['adopt', '--root', ghost], body);
    assert.ok(!r.ok && r.err.includes(`"${bad}"`), `adopt refuses Minors id ${JSON.stringify(bad)}: ${r.err}`);
    assert.ok(!fs.existsSync(path.join(ghost, 'ledger.md')), 'no ledger written for Minors');
  }
  for (const bad of badIds) {
    r = call(['init', 'feat/badid', 'planned'], JSON.stringify({ anchor: '#1', slices: [{ id: bad || ' ', issue: '#1', title: 't', type: 'behavior' }] }));
    assert.ok(!r.ok, `init refuses id ${JSON.stringify(bad)}`);
  }
  assert.ok(call(['init', 'feat/okid', 'planned'], JSON.stringify({ anchor: '#1', slices: [{ id: 'api-auth', issue: '#1', title: 't', type: 'behavior' }] })).ok, 'api-auth inits');
  const okRoot = path.join(tmp, '.superdev', 'scopes', 'okid');
  for (const bad of badIds.filter(Boolean)) {
    r = call(['slice', bad, 'done', '--root', okRoot]);
    assert.ok(!r.ok && /slice id/.test(r.err), `slice verb refuses ${JSON.stringify(bad)}: ${r.err}`);
    r = call(['minors', 'add', bad, '--root', okRoot]);
    assert.ok(!r.ok && /slice id/.test(r.err), `minors add refuses ${JSON.stringify(bad)}: ${r.err}`);
  }
  // adopt refuses what the ledger's own writers refuse (#380): a status outside the slice lifecycle, a repeated
  // slice id, a PR, Docs, or Deploy value its writer refuses, and a repeated header line. Nothing is written.
  const payloadFor = (name, { head = '', rows = ['| 01 | #1 | one | behavior | — | merged | — |'] } = {}) =>
    '## Run state\n\n<!-- scope-run-state -->\n\n**Stage:** planned\n' + `**Branch:** feat/${name}\n` + head + '**Anchor:** #1 — anchor\n\n' +
    '| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n' + rows.join('\n') + '\n<!-- /scope-run-state -->\n';
  const refusals = [
    ['badstatus', { rows: ['| 01 | #1 | one | behavior | — | done | — |'] }, /01.*done|done.*01/],
    ['dupid', { rows: ['| 01 | #1 | one | behavior | — | merged | — |', '| 01 | #2 | two | behavior | — | todo | — |'] }, /slice id "01" in more than one row/],
    ['prurl', { head: '**PR:** https://x/pull/3\n' }, /pr set value/],
    ['prword', { head: '**PR:** three\n' }, /pr set value/],
    ['prparen', { head: '**PR:** #3 (merged)\n' }, /pr set value/],
    ['docsws', { head: '**Docs:** inline pass\n' }, /whitespace/],
    ['deploybad', { head: '**Deploy:** pve gone\n' }, /deploy record/],
    ['deployexit', { head: '**Deploy:** pve deployed exit 2\n' }, /--exit belongs only with failed/],
    ['deploydup', { head: '**Deploy:** pve deployed, pve failed\n' }, /deploy record names target "pve" more than once/],
    ['deploycomma', { head: '**Deploy:** a,b deployed\n' }, /target "a,b" must be one word/],
    ['dupstage', { head: '**Stage:** planned\n' }, /more than one \*\*Stage:\*\* line/],
  ];
  for (const [name, opts, re] of refusals) {
    const refRoot = path.join(tmp, 'adopted-elsewhere', name);
    r = call(['adopt', '--root', refRoot], payloadFor(name, opts));
    assert.ok(!r.ok && re.test(r.err), `adopt refuses ${name}: ` + (r.err || ''));
    assert.ok(!fs.existsSync(path.join(refRoot, 'ledger.md')), `adopt writes nothing for ${name}`);
  }
  const okPayloads = [['okpr', '**PR:** #3\n'], ['okpr2', '**PR:** 3\n'], ['okdocs', '**Docs:** inline\n'], ['okdeploy', '**Deploy:** pve deployed, proxy failed exit 2\n']];
  for (const [name, head] of okPayloads) {
    const okRoot2 = path.join(tmp, 'adopted-elsewhere', name);
    r = call(['adopt', '--root', okRoot2], payloadFor(name, { head }));
    assert.ok(r.ok, `adopt accepts ${name}: ` + (r.err || ''));
  }
  const shippedDupRoot = path.join(tmp, 'adopted-elsewhere', 'shipped-dup');
  r = call(['adopt', '--shipped', '--root', shippedDupRoot], shippedBody.replace('shipped-snapshot', 'shipped-dup').replace('**Anchor:**', '**PR:** three\n**Anchor:**'));
  assert.ok(!r.ok && /pr set value/.test(r.err), 'adopt --shipped applies the same checks: ' + (r.err || ''));
});

// Text no refusal may carry (INV-0216): an escape sequence, a C1 control, and a zero-width space.
const EVIL = '\u001b[31m\u009b\u200b';
const evilBody = ({ stage = 'implementing', branch = 'feat/evil', header = '', rows = '' }) =>
  `## Run state\n\n<!-- scope-run-state -->\n\n**Stage:** ${stage}\n**Branch:** ${branch}\n**Anchor:** #1 — anchor\n${header}\n` +
  `| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n${rows}<!-- /scope-run-state -->\n`;
const row = (id, status = 'todo') => `| ${id} | #2 | one | behavior | — | ${status} | — |\n`;
const PRINTED = {
  'an unknown stage': [{ stage: `x${EVIL}y` }, 'unknown stage "xy"'],
  'an unknown step': [{ header: `**Step:** x${EVIL}y\n` }, 'unknown step "xy"'],
  'an unknown slice status': [{ rows: row('0\u009b\u200b1', `x${EVIL}y`) }, 'slice row "01" has unknown status "xy"'],
  'a slice id named twice': [{ rows: row(`0\u009b1`) + row(`0\u009b1`) }, 'slice id "01" in more than one row'],
  'a refused slice id': [{ rows: row(`a/${EVIL}b`) }, 'slice id "a/\\x1b[31m\\u{9b}\\u{200b}b" is refused'],
  'a label with no slash': [{ branch: `x${EVIL}y` }, 'label "xy" has no "/"'],
  'a label type': [{ branch: `x${EVIL}y/evil` }, 'label type "xy"'],
  'a label slug': [{ branch: `feat/x${EVIL}y` }, 'label slug "xy"'],
  'an empty slug': [{ branch: `x${EVIL}y/` }, 'label "xy/" has an empty slug'],
  'an empty type': [{ branch: `/x${EVIL}y` }, 'label "/xy" has an empty type'],
  'a PR value': [{ header: `**PR:** x${EVIL}y\n` }, 'got "xy"'],
  'an unreadable deploy entry': [{ header: `**Deploy:** x${EVIL}y\n` }, 'entry: "xy"'],
  'a deploy target': [{ header: `**Deploy:** a,${EVIL}b failed\n` }, 'target "a,b" must be one word'],
  'a deploy target named twice': [{ header: `**Deploy:** a\u009b deployed, a\u009b deployed\n` }, 'target "a" more than once'],
  'a Minors bullet': [{ header: `**Minors:**\n- 9${EVIL}9\n` }, 'slice id "9\\x1b[31m\\u{9b}\\u{200b}9" is refused'],
  'a Minors bullet no row names': [{ header: '**Minors:**\n- 9\u009b\u200b9\n' }, 'bullet "99" is no id'],
  'a Prototypes bullet with a foreign branch': [{ header: `**Prototypes:**\n- x${EVIL}y abc\n` }, 'bullet "xy abc" names no branch'],
  'a Prototypes bullet with no commit': [{ header: `**Prototypes:**\n- prototype/evil/a x${EVIL}y\n` }, 'bullet "prototype/evil/a xy" carries no full commit id'],
};
for (const [label, [parts, want]] of Object.entries(PRINTED)) {
  test(`adopt: a refusal quoting ${label} from the anchor body prints it with no control or invisible character.`, () => {
    const root = path.join(tmp, 'adopted-elsewhere', `printed-${label.replaceAll(' ', '-')}`, 'evil');
    r = cli(['adopt', '--root', root], evilBody(parts));
    assert.ok(!r.ok && r.err.includes(want), JSON.stringify(r.err));
    assert.ok(!/[\u0000-\u001f\u007f-\u009f\u200b]/.test(r.err), JSON.stringify(r.err));
    assert.ok(!fs.existsSync(path.join(root, 'ledger.md')), 'adopt writes nothing on that refusal');
  });
}

// --- an ADF anchor body (ADR 0368) ---

const ledgerOf = (root) => fs.readFileSync(path.join(root, 'ledger.md'), 'utf8');
const ok = (result) => { assert.ok(result.ok, result.err); return result.out; };
// A run of its own on a fresh branch `feat/<slug>`, its ledger with a note in every list.
const adfRun = (slug) => {
  const root = path.join(tmp, '.superdev', 'scopes', slug);
  ok(call(['init', `feat/${slug}`, 'planned'], sliceJson));
  for (const list of ['degraded', 'unresolved', 'deferred', 'related']) ok(call([list, 'add', `${list}: "q" \\d+ \\\\ a|b \`code\` \`\`\` ä→🎉`, '--root', root]));
  return root;
};
// The document `publish` prints for the run at `root` from the document `body`.
const publishAdf = (root, body, ...args) => JSON.parse(ok(call(['publish', '--root', root, ...args], JSON.stringify(body))));
let adopts = 0;
// Adopts `body` into an empty run root named for `slug`: the call's result and the root.
const adoptInto = (slug, body, ...args) => {
  const root = writeDod(path.join(tmp, `adf-adopted-${adopts++}`, slug));
  return { root, r: call(['adopt', '--root', root, ...args], typeof body === 'string' ? body : JSON.stringify(body)) };
};
const adopted = (slug, body, ...args) => { const { root, r: result } = adoptInto(slug, body, ...args); ok(result); return ledgerOf(root); };

const code = (value, attrs) => ({ type: 'codeBlock', ...(attrs ? { attrs } : {}), content: [text(value)] });
// An anchor description with the node types an edit must leave alone.
const around = () => [
  p('Intro ', { type: 'mention', attrs: { id: '712020:x', text: '@Ann' } }, br, card('https://x.example/browse/AB-1')),
  node('panel', p(text('A ', 'strong'), text('site', link('https://x.example')))),
  { type: 'futureNode', attrs: { a: [1, null] }, content: [{ type: 'unknownInline', attrs: {} }] },
  heading(2, 'Definition of Done'),
  p('[ ] One — 01'),
];

test('ADF: a ledger with the Stage, Branch, Anchor, Degraded, Unresolved, Deferred, Related, Minors, Docs, PR, Deploy, and Step headers makes the trip through an ADF body as through a Markdown one.', () => {
  const root = adfRun('adf-trip');
  for (const args of [['minors', 'add', '02'], ['docs', 'set', 'inline'], ['pr', 'set', '789'], ['deploy', 'set', 'pve', 'deployed'], ['step', 'set', 'implement']]) {
    ok(call([...args, '--root', root]));
  }
  const body = publishAdf(root, doc(...around()));
  assert.deepStrictEqual(body.content.slice(0, -2), around(), 'every other node stays');
  assert.deepStrictEqual(body.content.at(-2), heading(2, 'Run state'));
  const markdown = adopted('adf-trip', ok(call(['publish', '--root', root], '# Anchor\n')));
  assert.match(markdown, /a\|b `code` ``` ä→🎉/);
  assert.strictEqual(adopted('adf-trip', body), markdown);
});

test('ADF: two components publish in turn onto one document, each adopts its own section alone, and a name matches only itself.', () => {
  const [web, api] = [adfRun('adf-web'), adfRun('adf-api')];
  ok(call(['step', 'set', 'implement', '--root', api]));
  const names = ['Web', 'Web API'];
  let body = doc(...around());
  for (const _ of [1, 2]) {
    body = publishAdf(web, body, '--component', names[0]);
    body = publishAdf(api, body, '--component', names[1]);
  }
  assert.strictEqual(body.content.length, around().length + 4, 'one section each');
  const [own, plain] = [adopted('adf-web', publishAdf(web, doc())), adopted('adf-api', publishAdf(api, doc()))];
  assert.strictEqual(adopted('adf-web', body, '--component', 'Web'), own);
  assert.strictEqual(adopted('adf-api', body, '--component', 'Web API'), plain);
  // Pattern characters in a name are text.
  const { r: refused } = adoptInto('adf-web', body, '--component', 'W.*');
  assert.match(refused.err, /no "Run state \(W\.\*\)" section, only "Run state \(Web\)", "Run state \(Web API\)"/);
  // The section with no name is another one too.
  assert.match(adoptInto('adf-web', body).r.err, /no "Run state" section, only /);
  assert.match(adoptInto('adf-web', doc(...around())).r.err, /no "Run state" section$/);
  assert.strictEqual(adopted('adf-web', publishAdf(web, body, '--component', '(a|b)+'), '--component', '(a|b)+'), own);
});

test('ADF: a damaged, a `shipped`, or a `closed` section of another component changes no result of the own one.', () => {
  const root = adfRun('adf-beside');
  const own = ['--component', 'Web'];
  const body = publishAdf(root, doc(...around()), ...own);
  const expected = adopted('adf-beside', body, ...own);
  const payload = body.content.at(-1).content[0].text;
  const others = {
    'no block': [], 'no closing marker': [code('<!-- scope-run-state -->')], 'the heading twice': [heading(2, 'Run state (API)')],
    shipped: [code(payload.replace('**Stage:** planned', '**Stage:** shipped'))], closed: [code(payload.replace('**Stage:** planned', '**Stage:** closed'))],
  };
  for (const [label, rest] of Object.entries(others)) {
    for (const where of ['before', 'after']) {
      const section = [heading(2, 'Run state (API)'), ...rest];
      const both = doc(...(where === 'before' ? [...section, ...body.content] : [...body.content, ...section]));
      assert.strictEqual(adopted('adf-beside', both, ...own), expected, `${label}, ${where}`);
      assert.deepStrictEqual(publishAdf(root, both, ...own), both, `${label}, ${where}: a second publish changes nothing`);
    }
  }
});

test('ADF: publish names the other sections on stderr only where it got no component.', () => {
  const root = adfRun('adf-names');
  const body = JSON.stringify(publishAdf(root, doc(), '--component', 'Web\u202e'));
  const publish = (...args) => require('./spawn-verdict').spawnDecided(process.execPath, [scopePath, 'publish', '--root', root, ...args], { input: body, encoding: 'utf8' }, 'publish');
  const plain = publish();
  assert.strictEqual(plain.status, 0, plain.stderr);
  assert.match(plain.stderr, /"Run state \(Web\)"/);
  assert.strictEqual(JSON.parse(plain.stdout).content.length, 4);
  assert.strictEqual(publish('--component', 'API').stderr, '');
});

// `published` through the real CLI: its exit status and both streams.
const published = (body, ...args) => require('./spawn-verdict').spawnDecided(process.execPath, [scopePath, 'published', ...args],
  { cwd: tmp, input: typeof body === 'string' ? body : JSON.stringify(body), encoding: 'utf8' }, 'scope.js published');
const facts = (body, ...args) => { const run = published(body, ...args); assert.strictEqual(run.status, 0, run.stderr); return run.stdout; };

test('ADF: published and publish name on stderr a root-level run-state block that no run-state section owns.', () => {
  const root = adfRun('adf-unowned');
  const [head, block] = publishAdf(root, doc(), '--component', 'Web').content;
  const note = /holds a run-state block that no run-state section owns/;
  const publish = (body) => require('./spawn-verdict').spawnDecided(process.execPath, [scopePath, 'publish', '--root', root, '--component', 'Web'],
    { input: JSON.stringify(body), encoding: 'utf8' }, 'publish');
  const unowned = {
    'a heading at another level': doc(heading(3, 'Run state (Web)'), block),
    'a trailing space': doc(heading(2, 'Run state (Web) '), block),
    'no heading': doc(block),
    'after a level-1 heading': doc(heading(2, 'Run state (API)'), heading(1, 'After'), block),
  };
  for (const [label, body] of Object.entries(unowned)) {
    const read = published(body, '--component', 'Web');
    assert.deepStrictEqual([read.status, read.stdout], [0, 'none\n'], label);
    assert.match(read.stderr, note, label);
    const written = publish(body);
    assert.strictEqual(written.status, 0, written.stderr);
    assert.match(written.stderr, note, label);
    assert.deepStrictEqual(JSON.parse(written.stdout), doc(...body.content, head, block), label);
  }
  for (const body of [doc(heading(2, 'Run state (API)'), heading(3, 'Log'), block), doc(head, block), doc(code('npm i'))]) {
    assert.doesNotMatch(published(body, '--component', 'Web').stderr + publish(body).stderr, note);
  }
});

test('published prints the stage, the step, and the anchor of a Markdown and an ADF body, and `none` where no run state stands.', () => {
  const root = adfRun('adf-facts');
  const both = () => [ok(call(['publish', '--root', root], '# Anchor\n')), publishAdf(root, doc(...around()))];
  for (const body of both()) assert.strictEqual(facts(body), 'stage: planned\nstep: none\nanchor: #187\n');
  ok(call(['step', 'set', 'implement', '--root', root]));
  for (const body of both()) assert.strictEqual(facts(body), 'stage: planned\nstep: implement\nanchor: #187\n');
  const [markdown, adf] = both().map((b) => (typeof b === 'string' ? b : JSON.stringify(b)));
  for (const body of [markdown, adf]) {
    assert.match(facts(body.replace('**Stage:** planned', '**Stage:** shipped')), /^stage: shipped\n/);
    // A closed run's payload is read whatever schema it follows.
    const closed = body.replace('**Stage:** planned', '**Stage:** closed').replace('| todo |', '| gone |').replace(/\*\*Anchor:\*\* #187[^\n\\]*/, '');
    assert.strictEqual(facts(closed), 'stage: closed\nstep: implement\nanchor: none\n');
  }
  for (const body of ['', '# Anchor\n\nText.\n', doc(...around()), doc()]) assert.strictEqual(facts(body), 'none\n');
  const other = published(publishAdf(root, doc(), '--component', 'Web'), '--component', 'API');
  assert.deepStrictEqual([other.status, other.stdout], [0, 'none\n']);
  assert.match(other.stderr, /"Run state \(Web\)"/);
});

test('Each damaged form of the own section is refused by adopt and published, and a publish puts it right, except the heading twice.', () => {
  const root = adfRun('adf-damaged');
  const good = publishAdf(root, doc());
  const [head, block] = good.content;
  const payload = block.content[0].text;
  const [open, close] = ['<!-- scope-run-state -->', '<!-- /scope-run-state -->'];
  const forms = {
    'no block': [[head, p('gone')], /holds no code block/],
    'an unmarked block alone': [[head, code('npm i')], /holds no code block/],
    'two blocks': [[head, block, block], /holds 2 code blocks/],
    'no opening marker': [[head, code(payload.replace(`${open}\n`, ''))], /no "<!-- scope-run-state -->" marker/],
    'no closing marker': [[head, code(payload.replace(`\n${close}`, ''))], /no "<!-- \/scope-run-state -->" marker/],
    'the opening marker twice': [[head, code(`${open}\n${payload}`)], /2 times/],
    'the closing marker twice': [[head, code(`${payload}\n${close}`)], /2 times/],
    'the markers reversed': [[head, code(`${close}\n**Stage:** planned\n${open}`)], /appears before/],
    'an unknown slice status': [[head, code(payload.replace('| todo |', '| gone |'))], /unknown status "gone"/],
    'no stage': [[head, code(payload.replace('**Stage:** planned\n', ''))], /no \*\*Stage:\*\* line/],
    'no branch': [[head, code(payload.replace(/\*\*Branch:.*\n/, ''))], /no \*\*Branch:\*\* line/],
    'the heading twice': [[head, block, head, block], /heading "Run state" 2 times/],
  };
  for (const [label, [nodes, reason]] of Object.entries(forms)) {
    const body = doc(p('before'), ...nodes, heading(1, 'After'), block);
    const { root: into, r: refused } = adoptInto('adf-damaged', body);
    assert.match(refused.err || '', reason, label);
    assert.ok(!fs.existsSync(path.join(into, 'ledger.md')), `${label}: nothing is written`);
    const read = published(body);
    assert.ok(read.status !== 0 && read.stdout === '' && reason.test(read.stderr), `${label}: ${read.stdout}${read.stderr}`);
    if (label === 'the heading twice') {
      const again = call(['publish', '--root', root], JSON.stringify(body));
      assert.ok(!again.ok && reason.test(again.err) && again.out === '', label);
      continue;
    }
    const kept = nodes.slice(1).filter((n) => n.type === 'paragraph' || n.content[0].text === 'npm i');
    assert.deepStrictEqual(publishAdf(root, body), doc(p('before'), head, block, ...kept, heading(1, 'After'), block), label);
  }
  // On Markdown, a heading with no marker under it is damaged too.
  const bare = published('# Anchor\n\n## Run state\n\nlost\n');
  assert.ok(bare.status !== 0 && bare.stdout === '' && /no "<!-- scope-run-state -->" marker/.test(bare.stderr), bare.stderr);
});

test('ADF: a text paragraph and an unmarked code block in the section stay, split text nodes and unknown attributes are read, and markers elsewhere are no run state.', () => {
  const root = adfRun('adf-healthy');
  const [head, block] = publishAdf(root, doc()).content;
  const payload = block.content[0].text;
  const split = { type: 'codeBlock', attrs: { language: null, localId: 'x' }, content: [text(payload.slice(0, 40)), text(payload.slice(40))] };
  const body = doc(...around(), head, p('Read me'), code('npm i'), split, p('**Anchor:** x'), heading(3, 'Sub'));
  assert.strictEqual(adopted('adf-healthy', body), ledgerOf(root));
  assert.match(facts(body), /^stage: planned\n/);
  assert.deepStrictEqual(publishAdf(root, body), doc(...around(), head, block, p('Read me'), code('npm i'), p('**Anchor:** x'), heading(3, 'Sub')));
  const elsewhere = doc(block, node('panel', head, block), heading(3, 'Run state'), block);
  assert.strictEqual(facts(elsewhere), 'none\n');
  assert.deepStrictEqual(publishAdf(root, elsewhere), doc(...elsewhere.content, head, block));
});

test('ADF: a publish over an anchor that shows a plan revision this run lacks is refused and prints no document.', () => {
  const root = adfRun('adf-newer');
  const body = JSON.stringify(publishAdf(root, doc(), '--component', 'Web'));
  const newer = body.replace('**Branch:**', '**Revisions:** begun 0a1b2c3d, finished 0a1b2c3d\\n**Branch:**');
  assert.notStrictEqual(newer, body);
  const refused = call(['publish', '--root', root, '--component', 'Web'], newer);
  assert.ok(!refused.ok && /shows a plan revision/.test(refused.err) && refused.out === '', JSON.stringify(refused));
  // Another component's newer plan is none of this run's.
  ok(call(['publish', '--root', root, '--component', 'API'], newer));
});

test('publish, adopt, and published refuse JSON that is no ADF document, a component on Markdown, and an unknown argument, and take every other text as Markdown.', () => {
  const root = adfRun('adf-input');
  const calls = (body, ...args) => [
    call(['publish', '--root', root, ...args], body), adoptInto('adf-input', body, ...args).r,
    call(['published', ...args], body),
  ];
  const json = ['null', '[]', '[1]', '{}', '{"type":"doc"}', '{"type":"doc","version":1,"content":[{"ty', ' {\n  "type": "doc",', '{"errorMessages":["Issue does not exist"],"errors":{}}'];
  for (const body of json) {
    for (const result of calls(body)) assert.ok(!result.ok && /no ADF document/.test(result.err) && result.out === '', `${body}: ${JSON.stringify(result)}`);
  }
  for (const result of calls('# Anchor\n', '--component', 'Web')) assert.ok(!result.ok && /--component/.test(result.err), JSON.stringify(result));
  for (const body of ['# Anchor\n', '{"type":"doc","version":1,"content":[]}']) {
    for (const args of [['--component', ''], ['--component', ' '], ['--component'], ['--frob'], ['extra']]) {
      for (const result of calls(body, ...args)) assert.ok(!result.ok && /--component|unrecognized argument/.test(result.err), `${args}: ${JSON.stringify(result)}`);
    }
  }
  for (const lead of ['[a link](https://x.example)', '[ ] a checkbox', '{braces}', '42', '"quoted"']) {
    const body = ok(call(['publish', '--root', root], `${lead}\n`));
    assert.ok(body.startsWith(`${lead}\n`), body);
    assert.match(ok(call(['published'], body)), /^stage: planned/);
    assert.strictEqual(adopted('adf-input', body), ledgerOf(root));
  }
});
