'use strict';

// Suite for `scope.js abandon` (ADR 0288, INV-0211, INV-0009), one topic: the targets beside a run root: a design sketch, an
// intent file, and prototype branches. `tests/scope-abandon-setup.js` builds the fixtures.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { scopePath } = require('./scope-setup');
const { SCOPE, git, commit, fixture, inv, find, apply, refExists, lineFor, detour, abandonCall, shimEnv } = require('./scope-abandon-setup');

function designPair(f, name) {
  const page = path.join(f.repo, '.superdev', 'design', `${name}.html`);
  const src = path.join(f.repo, '.superdev', 'design', 'src', name);
  fs.mkdirSync(src, { recursive: true });
  fs.writeFileSync(page, '<html></html>\n');
  fs.writeFileSync(path.join(src, 'a.md'), 'a\n');
  return { page, src };
}

test('the design sketch and its source directory of the feature are listed with no hash and no loss mark, and apply removes both', () => {
  const f = fixture();
  const d = designPair(f, SCOPE);
  const r = inv(f);
  assert.deepStrictEqual(find(r, 'design-sketch').slice(2), ['-']);
  assert.deepStrictEqual(find(r, 'design-source').slice(2), ['-']);
  const a = apply(f, r.token);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(a.lines.some((l) => l.startsWith(`design-sketch deleted ${d.page}`)), a.out);
  assert.ok(a.lines.some((l) => l.startsWith(`design-source deleted ${d.src}`)), a.out);
  assert.ok(!fs.existsSync(d.page) && !fs.existsSync(d.src));
});

test('a design source that is a link leading elsewhere is refused and its target stays', () => {
  const f = fixture();
  const d = designPair(f, SCOPE);
  fs.rmSync(d.src, { recursive: true });
  const elsewhere = path.join(f.copy, 'elsewhere');
  fs.mkdirSync(elsewhere);
  fs.writeFileSync(path.join(elsewhere, 'keep.md'), 'keep\n');
  fs.symlinkSync(elsewhere, d.src);
  const a = apply(f, inv(f).token);
  assert.strictEqual(a.status, 4, a.out + a.err);
  assert.ok(a.lines.some((l) => l.startsWith(`design-source failed ${d.src}`)), a.out);
  assert.ok(fs.existsSync(path.join(elsewhere, 'keep.md')));
  assert.ok(fs.existsSync(f.root), 'the run root stays while an item failed');
});

test('a design/src directory that is itself a link leading elsewhere is refused and its target stays', () => {
  const f = fixture();
  const d = designPair(f, SCOPE);
  const srcRoot = path.dirname(d.src);
  const elsewhere = path.join(f.copy, 'elsewhere-src');
  fs.mkdirSync(path.join(elsewhere, SCOPE), { recursive: true });
  fs.writeFileSync(path.join(elsewhere, SCOPE, 'keep.md'), 'keep\n');
  fs.rmSync(srcRoot, { recursive: true });
  fs.symlinkSync(elsewhere, srcRoot);
  const a = apply(f, inv(f).token);
  assert.strictEqual(a.status, 4, a.out + a.err);
  assert.ok(a.lines.some((l) => l.startsWith(`design-source failed ${d.src}`)), a.out);
  assert.ok(fs.existsSync(path.join(elsewhere, SCOPE, 'keep.md')));
  assert.ok(fs.existsSync(f.root), 'the run root stays while an item failed');
});

test('a regular file at .superdev/design or .superdev/design/src lists no design item and crashes nothing', () => {
  for (const atSrc of [false, true]) {
    const f = fixture();
    const design = path.join(f.repo, '.superdev', 'design');
    if (atSrc) {
      fs.mkdirSync(design, { recursive: true });
      fs.writeFileSync(path.join(design, 'src'), 'x\n');
    } else {
      fs.writeFileSync(design, 'x\n');
    }
    const r = inv(f);
    assert.strictEqual(r.status, 0, r.err);
    assert.ok(!find(r, 'design-source'), r.out);
    assert.ok(!find(r, 'design-sketch'), r.out);
    const a = apply(f, r.token);
    assert.strictEqual(a.status, 0, a.out + a.err);
  }
});

test('a design sketch file that is a link is unlinked and its target stays', () => {
  const f = fixture();
  const d = designPair(f, SCOPE);
  const target = path.join(f.copy, 'elsewhere-page.html');
  fs.writeFileSync(target, 'keep\n');
  fs.rmSync(d.page);
  fs.symlinkSync(target, d.page);
  const a = apply(f, inv(f).token);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(a.lines.some((l) => l.startsWith(`design-sketch deleted ${d.page}`)), a.out);
  assert.strictEqual(fs.lstatSync(d.page, { throwIfNoEntry: false }), undefined);
  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'keep\n');
});

test('a design sketch re-rendered between inventory and apply is removed with no token mismatch', () => {
  const f = fixture();
  const d = designPair(f, SCOPE);
  const r = inv(f);
  fs.writeFileSync(d.page, '<html>re-rendered</html>\n');
  fs.writeFileSync(path.join(d.src, 'b.md'), 'b\n');
  const a = apply(f, r.token);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(!a.out.includes('token-mismatch'));
  assert.ok(!fs.existsSync(d.page) && !fs.existsSync(d.src));
});

test('--design-sketch draft-foo alone lists and removes that draft sketch and source, and joins an intent file', () => {
  const f = fixture();
  const d = designPair(f, 'draft-foo');
  const keep = designPair(f, 'draft-bar');
  const args = ['--base', 'main', '--design-sketch', 'draft-foo'];
  const r = abandonCall(f, 'inventory', args);
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(r.items.map((i) => i[0]), ['design-sketch', 'design-source']);
  const a = abandonCall(f, 'apply', [...args, '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(!fs.existsSync(d.page) && !fs.existsSync(d.src));
  assert.ok(fs.existsSync(keep.page) && fs.existsSync(keep.src));
  detour(f);
  const both = abandonCall(f, 'inventory', ['--base', 'main', '--intent-file', '.superdev/brainstorm/x.md', '--design-sketch', 'draft-bar', '--prototype', 'prototype/y']);
  assert.deepStrictEqual(both.items.map((i) => i[0]), ['intent-file', 'design-sketch', 'design-source', 'prototype-worktree', 'prototype-branch']);
});

test('--intent-file, --design-sketch, and --prototype together are applied: each target goes and a sibling page stays', () => {
  const f = fixture();
  const d = detour(f);
  const page = designPair(f, 'draft-bar');
  const keep = designPair(f, 'draft-keep');
  const args = ['--base', 'main', '--intent-file', '.superdev/brainstorm/x.md', '--design-sketch', 'draft-bar', '--prototype', 'prototype/y'];
  const r = abandonCall(f, 'inventory', args);
  assert.strictEqual(r.status, 0, r.err);
  const a = abandonCall(f, 'apply', [...args, '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(lineFor(a, 'design-sketch deleted '), a.out);
  assert.ok(lineFor(a, 'design-source deleted '), a.out);
  assert.ok(!fs.existsSync(d.intent) && !fs.existsSync(d.tree) && !fs.existsSync(page.page) && !fs.existsSync(page.src));
  assert.ok(!refExists(f.repo, 'refs/heads/prototype/y'));
  assert.ok(fs.existsSync(keep.page) && fs.existsSync(keep.src));
});

test('--design-sketch with no value, or followed by another flag, exits as a mistaken call', () => {
  const f = fixture();
  for (const args of [['--design-sketch'], ['--design-sketch', '--prototype', 'prototype/y'], ['--design-sketch', '']]) {
    const r = abandonCall(f, 'inventory', ['--base', 'main', ...args]);
    assert.strictEqual(r.status, 1, args.join(' '));
    assert.strictEqual(r.out, '');
    assert.match(r.err, /--design-sketch needs a value/);
  }
});

test('--design-sketch ../x, living-x, a duplicate, and --root with --design-sketch exit as mistaken calls naming --design-sketch', () => {
  const f = fixture();
  for (const args of [['--design-sketch', '../x'], ['--design-sketch', 'living-x'], ['--design-sketch', 'draft-'], ['--design-sketch', 'draft-a', '--design-sketch', 'draft-a'], ['--root', f.root, '--design-sketch', 'draft-foo']]) {
    const r = abandonCall(f, 'inventory', ['--base', 'main', ...args]);
    assert.strictEqual(r.status, 1, args.join(' '));
    assert.strictEqual(r.out, '');
    assert.match(r.err, /--design-sketch/, args.join(' '));
  }
});

test('the retired sketch flag is refused as an unknown flag', () => {
  const f = fixture();
  const r = abandonCall(f, 'inventory', ['--base', 'main', '--design-' + 'page', 'draft-foo']);
  assert.strictEqual(r.status, 1, r.out + r.err);
  assert.strictEqual(r.out, '');
  assert.ok(r.err.includes('unrecognized argument "--design-' + 'page"'), r.err);
});

test('abandon apply without its options and an unknown subverb refuse', () => {
  const f = fixture();
  for (const sub of ['apply', 'bogus']) {
    const r = spawnSync(process.execPath, [scopePath, 'abandon', sub], { cwd: f.repo, encoding: 'utf8' });
    assert.strictEqual(r.status, 1);
    assert.strictEqual(r.stdout, '');
  }
});

test('an intent file and a prototype branch are inventoried with tip and dirty worktree, and apply removes all three', () => {
  const f = fixture();
  const d = detour(f);
  const args = ['--base', 'main', '--intent-file', '.superdev/brainstorm/x.md', '--prototype', 'prototype/y'];
  const r = abandonCall(f, 'inventory', args);
  assert.strictEqual(r.status, 0, r.err);
  const tip = git(['rev-parse', 'refs/heads/prototype/y'], f.repo);
  assert.strictEqual(find(r, 'intent-file')[1], fs.realpathSync(d.intent));
  assert.deepStrictEqual(find(r, 'prototype-branch').slice(1, 4), ['refs/heads/prototype/y', tip, 'uncontained 1']);
  assert.ok(find(r, 'prototype-worktree').includes('dirty'));
  const a = abandonCall(f, 'apply', [...args, '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(lineFor(a, 'intent-file deleted '), a.out);
  assert.ok(lineFor(a, 'prototype-worktree deleted '), a.out);
  assert.ok(a.lines.includes(`prototype-branch deleted prototype/y was ${tip}`), a.out);
  assert.ok(!fs.existsSync(d.intent) && !fs.existsSync(d.tree) && !refExists(f.repo, 'refs/heads/prototype/y'));
  assert.ok(fs.existsSync(f.root), 'the run is no target here');
});

test('an intent file outside .superdev/brainstorm, or a symlink leading out of it, refuses with nothing deleted', () => {
  const f = fixture();
  detour(f);
  const outside = path.join(f.copy, 'outside.md');
  fs.writeFileSync(outside, 'keep\n');
  fs.symlinkSync(outside, path.join(f.repo, '.superdev', 'brainstorm', 'link.md'));
  for (const target of [outside, '.superdev/brainstorm/link.md', 'README.md', '.superdev/brainstorm/../scopes/demo/ledger.md']) {
    for (const sub of ['inventory', 'apply']) {
      const r = abandonCall(f, sub, ['--base', 'main', '--intent-file', target, ...(sub === 'apply' ? ['--token', 'x'] : [])]);
      assert.strictEqual(r.status, 1, `${sub} ${target}`);
      assert.match(r.err, /no intent file/);
    }
  }
  assert.strictEqual(fs.readFileSync(outside, 'utf8'), 'keep\n');
  assert.ok(fs.existsSync(path.join(f.root, 'ledger.md')));
});

test('--prototype main, prototype/../x, and feat/other refuse before any git call', () => {
  const f = fixture();
  const shim = path.join(f.copy, 'shim');
  fs.mkdirSync(shim, { recursive: true });
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  fs.writeFileSync(path.join(shim, 'git'), `#!/bin/sh\n: > "${shim}/called"\nexec '${real}' "$@"\n`, { mode: 0o755 });
  const env = { ...process.env, PATH: `${shim}${path.delimiter}${process.env.PATH}` };
  for (const name of ['main', 'prototype/../x', 'feat/other', 'prototype/', 'prototype/a/b']) {
    const r = abandonCall(f, 'inventory', ['--base', 'main', '--prototype', name], { env });
    assert.strictEqual(r.status, 1, name);
    assert.match(r.err, /no prototype branch/);
  }
  assert.ok(!fs.existsSync(path.join(shim, 'called')), 'no git process ran');
});

test('--root with --intent-file refuses, and an absent target refuses', () => {
  const f = fixture();
  assert.strictEqual(abandonCall(f, 'inventory', ['--root', f.root, '--base', 'main', '--intent-file', 'a.md']).status, 1);
  assert.match(abandonCall(f, 'inventory', ['--base', 'main']).err, /needs --root/);
  assert.match(abandonCall(f, 'inventory', ['--prototype', 'prototype/y']).err, /needs --base/);
});

test('a prototype branch that gained a commit after the inventory is kept as kept-moved', () => {
  const f = fixture();
  const d = detour(f);
  const args = ['--base', 'main', '--prototype', 'prototype/y'];
  const r = abandonCall(f, 'inventory', args);
  git(['-C', d.tree, 'add', 'dirty.txt'], f.repo);
  git(['-C', d.tree, 'commit', '-q', '-m', 'late'], f.repo);
  const moved = git(['rev-parse', 'refs/heads/prototype/y'], f.repo);
  // The commit moves the worktree's status, so the stale token mismatches. A fresh inventory then a move after it is the case.
  assert.strictEqual(abandonCall(f, 'apply', [...args, '--token', r.token]).status, 3);
  const fresh = abandonCall(f, 'inventory', args);
  const shim = path.join(f.copy, 'shim');
  fs.mkdirSync(shim, { recursive: true });
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  const body = `if [ "$1" = worktree ] && [ "$2" = prune ] && [ ! -e "${shim}/done" ]; then : > "${shim}/done"; '${real}' -C '${f.repo}' commit-tree -p ${moved} -m late2 ${moved}^{tree} > "${shim}/new" 2>/dev/null; '${real}' -C '${f.repo}' update-ref refs/heads/prototype/y "$(cat ${shim}/new)"; fi\n`;
  fs.writeFileSync(path.join(shim, 'git'), `#!/bin/sh\n${body}exec '${real}' "$@"\n`, { mode: 0o755 });
  const a = abandonCall(f, 'apply', [...args, '--token', fresh.token], { env: { ...process.env, PATH: `${shim}${path.delimiter}${process.env.PATH}` } });
  assert.strictEqual(a.status, 4, a.out + a.err);
  assert.ok(lineFor(a, 'prototype-branch kept-moved prototype/y'), a.out);
  assert.ok(refExists(f.repo, 'refs/heads/prototype/y'));
});

test('--root with --prototype removes the named prototype after the run\'s own items and before the run root', () => {
  const f = fixture();
  detour(f);
  const base = ['--root', f.root, '--base', 'main', '--remote', 'origin', '--prototype', 'prototype/y'];
  const r = abandonCall(f, 'inventory', base);
  const kinds = r.items.map((i) => i[0]);
  assert.ok(kinds.indexOf('kb-pending') < kinds.indexOf('prototype-worktree') && kinds.indexOf('prototype-branch') < kinds.indexOf('run-root'), kinds.join());
  const a = abandonCall(f, 'apply', [...base, '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  const kinds2 = a.lines.map((l) => l.split(' ')[0]);
  assert.ok(kinds2.lastIndexOf('local') < kinds2.indexOf('prototype-worktree') && kinds2.indexOf('prototype-branch') < kinds2.indexOf('run-root'), a.out);
  assert.ok(!refExists(f.repo, 'refs/heads/prototype/y') && !fs.existsSync(f.root));
});

test('--prototype naming the base through --base refuses before any git call', () => {
  const f = fixture();
  const env = shimEnv(f, `: > "${path.join(f.copy, 'called')}"`);
  for (const sub of ['inventory', 'apply']) {
    const r = abandonCall(f, sub, ['--base', 'prototype/y', '--prototype', 'prototype/y', ...(sub === 'apply' ? ['--token', 'x'] : [])], { env });
    assert.strictEqual(r.status, 1, sub);
    assert.match(r.err, /names the base branch/);
  }
  assert.ok(!fs.existsSync(path.join(f.copy, 'called')), 'no git process ran');
});

test('a --prototype whose branch does not exist lists nothing and apply removes nothing', () => {
  const f = fixture();
  const args = ['--base', 'main', '--prototype', 'prototype/nope'];
  const r = abandonCall(f, 'inventory', args);
  assert.strictEqual(r.status, 0, r.err);
  assert.deepStrictEqual(r.items, []);
  const a = abandonCall(f, 'apply', [...args, '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.strictEqual(a.out.trim(), '');
});

test('a prototype branch checked out outside .superdev/prototypes lists no worktree and reads prototype-branch failed on apply', () => {
  const f = fixture();
  const elsewhere = path.join(f.copy, 'elsewhere');
  git(['worktree', 'add', '-q', '-b', 'prototype/z', elsewhere, 'main'], f.repo);
  const args = ['--base', 'main', '--prototype', 'prototype/z'];
  const r = abandonCall(f, 'inventory', args);
  assert.ok(!find(r, 'prototype-worktree'), r.out);
  assert.ok(find(r, 'prototype-branch'), r.out);
  const a = abandonCall(f, 'apply', [...args, '--token', r.token]);
  assert.strictEqual(a.status, 4, a.out + a.err);
  assert.ok(lineFor(a, 'prototype-branch failed prototype/z'), a.out);
  assert.ok(refExists(f.repo, 'refs/heads/prototype/z'));
  assert.ok(fs.existsSync(elsewhere));
});

test('a stale prototype worktree registration reads gone, is pruned, and its branch goes', () => {
  const f = fixture();
  const d = detour(f);
  fs.rmSync(d.tree, { recursive: true, force: true });
  const args = ['--base', 'main', '--prototype', 'prototype/y'];
  const r = abandonCall(f, 'inventory', args);
  assert.ok(find(r, 'prototype-worktree').includes('stale'), r.out);
  const a = abandonCall(f, 'apply', [...args, '--token', r.token]);
  assert.strictEqual(a.status, 0, a.out + a.err);
  assert.ok(lineFor(a, 'prototype-worktree gone '), a.out);
  assert.ok(lineFor(a, 'prototype-branch deleted prototype/y'), a.out);
  assert.ok(!refExists(f.repo, 'refs/heads/prototype/y'));
  assert.ok(!git(['worktree', 'list'], f.repo).includes('prototypes'));
});
