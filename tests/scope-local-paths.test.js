'use strict';

// Suite for the local paths in the notes a run writes (plugin/lib/local-paths.js, INV-0276): every ledger note and
// Definition-of-Done note `scope.js` writes holds `[checkout]` in place of the main checkout's path and of a run's own
// worktrees, and `[home]` in place of the home directory. The fixture is a repository and a home directory of the
// suite's own; `HOME` and `USERPROFILE` name that home for this process.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
require('./fixture-git');
const { call, sliceJson, writeDod, scopeRoot, scopePath, dated } = require('./scope-setup');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'local-paths-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const base = fs.realpathSync(tmp);
const home = path.join(base, 'ann');
const checkout = path.join(base, 'repo');
fs.mkdirSync(home);
fs.mkdirSync(checkout);
process.env.HOME = home;
process.env.USERPROFILE = home;
execFileSync('git', ['init', '-q'], { cwd: checkout });

let n = 0;
// A run of its own under the fixture checkout; returns its `--root` pair.
const freshRun = () => {
  const slug = `paths-${++n}`;
  const root = writeDod(scopeRoot(slug, checkout));
  const r = call(['init', `feat/${slug}`, 'implementing'], sliceJson, checkout);
  assert.ok(r.ok, 'init: ' + r.err);
  return ['--root', root];
};
const ok = (argv, stdin, cwd) => {
  const r = call(argv, stdin, cwd || checkout);
  assert.ok(r.ok, `${argv.join(' ')}: ${r.err}`);
  return r.out;
};
const bulletsUnder = (R, name) => {
  const lines = fs.readFileSync(path.join(R[1], 'ledger.md'), 'utf8').split('\n');
  const at = lines.indexOf(`**${name}:**`);
  const out = [];
  for (let i = at + 1; at >= 0 && i < lines.length && lines[i].startsWith('- '); i++) out.push(lines[i].slice(2));
  return out;
};
const raw = () => `saw ${checkout}/src/a.js and ${home}/notes.txt`;
const stored = 'saw [checkout]/src/a.js and [home]/notes.txt';

test('every bullet verb stores a path in the checkout as [checkout] and one in the home directory as [home]', () => {
  const R = freshRun();
  ok(['degraded', 'add', raw(), ...R]);
  ok(['degraded', 'add-denial', raw(), ...R]);
  ok(['degraded', 'reset-denials', '-', ...R], raw() + '\n');
  ok(['unresolved', 'add', raw(), ...R]);
  ok(['deferred', 'add', raw(), ...R]);
  ok(['related', 'add', raw(), ...R]);
  assert.deepStrictEqual(bulletsUnder(R, 'Degraded'), [dated(stored), dated('denied: ' + stored), dated('denials reset: ' + stored)]);
  for (const name of ['Unresolved', 'Deferred', 'Related']) assert.deepStrictEqual(bulletsUnder(R, name), [dated(stored)], name);
});

test('tier set stores its reason with placeholders, because the snapshot publishes it.', () => {
  const R = freshRun();
  ok(['tier', 'set', 'full', '--reason', raw(), ...R]);
  const record = fs.readFileSync(path.join(R[1], 'ledger.md'), 'utf8').split('\n').find((l) => l.startsWith('**Tier:**'));
  assert.strictEqual(record, `**Tier:** full — ${stored}`);
});

test('suite waive stores its bullet with placeholders for the failed files and the operator\'s words', () => {
  const R = freshRun();
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'c'], { cwd: checkout });
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: checkout, encoding: 'utf8' }).trim();
  ok(['suite', 'waive', 'ship', sha, '--ending', 'red', '--failed', `${checkout}/tests/a.test.js`, ...R], raw());
  assert.deepStrictEqual(bulletsUnder(R, 'Degraded'), [dated(`ship suite waiver for ${sha}: the local full suite ended red; `
    + `failed test files: [checkout]/tests/a.test.js; the operator's words: "${stored}"`)]);
});

// A fake `claude` first on PATH answers `agents --json` for the after-step check, which reads the session list.
const SESSION = '11111111-2222-4333-8444-555555555555';
const bin = path.join(base, 'bin');
fs.mkdirSync(bin);
fs.writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\necho '[{"sessionId":"${SESSION}","pid":1,"kind":"interactive","status":"busy"}]'\n`, { mode: 0o755 });
process.env.PATH = bin + path.delimiter + process.env.PATH;

test('check after records a worktree added in the home directory with [home], and prints its exact path', () => {
  const R = freshRun();
  const dispatch = ['--dispatch', 'd1', '--session', SESSION, ...R];
  ok(['check', 'baseline', ...dispatch]);
  const outside = path.join(home, 'outside');
  execFileSync('git', ['worktree', 'add', '-q', '--detach', outside], { cwd: checkout });
  const printed = ok(['check', 'after', ...dispatch]);
  execFileSync('git', ['worktree', 'remove', '--force', outside], { cwd: checkout });
  assert.ok(printed.includes(outside), printed);
  const recorded = bulletsUnder(R, 'Degraded').join('\n');
  assert.match(recorded, /worktree \[home\]\/outside added/);
  assert.ok(!recorded.includes(base), recorded);
});

// `fn` with `HOME` and `USERPROFILE` naming `value`, or unset for `undefined`.
const withHome = (value, fn) => {
  for (const key of ['HOME', 'USERPROFILE']) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return fn();
  } finally {
    process.env.HOME = home;
    process.env.USERPROFILE = home;
  }
};
// The bullet `unresolved add <text>` records on a run of its own, its date stripped.
const recordedFor = (text) => {
  const R = freshRun();
  ok(['unresolved', 'add', text, ...R]);
  return bulletsUnder(R, 'Unresolved')[0].replace(/ \(\d{4}-\d{2}-\d{2}\)$/, '');
};

test('a path is replaced at a path boundary only', () => {
  for (const same of [`${home}a/x`, `${home}.bak`, `${home}-old/x`, `/mnt${home}/x`, `${checkout}2/x`]) {
    const text = `see ${same}`;
    assert.strictEqual(recordedFor(text), text, same);
  }
  assert.strictEqual(recordedFor(`in ${home}.`), 'in [home].');
  assert.strictEqual(recordedFor(`"${home}", (${home}:3) HOME=${home}`), '"[home]", ([home]:3) HOME=[home]');
  assert.strictEqual(recordedFor(`file://${home}/x and -I${home}/inc`), 'file://[home]/x and -I[home]/inc');
});

test('a path glued to a character that continues no path is replaced', () => {
  assert.strictEqual(recordedFor(`body=@${home}/b.md and @${checkout}/x`), 'body=@[home]/b.md and @[checkout]/x');
  assert.strictEqual(recordedFor(`_${home}/x_ +${home} ~${home}`), '_[home]/x_ +[home] ~[home]');
  assert.strictEqual(recordedFor(`\\n${home}/a \\r${home} \\t${checkout}`), '\\n[home]/a \\r[home] \\t[checkout]');
  assert.strictEqual(recordedFor(`"-I${home}/inc" (-L${home})`), '"-I[home]/inc" (-L[home])');
});

test('a path inside a rooted longer path whose directory name ends in _, +, ~, or @ stays', () => {
  const text = ['/opt/c++', '/mnt/bk_', '/srv/a~', '/srv/pkg@'].map((d) => `${d}${home}/x`).join(' ');
  assert.strictEqual(recordedFor(text), text);
  assert.strictEqual(recordedFor(`__${home}/a -d@${home}/b \\n@${home}/c`), '__[home]/a -d@[home]/b \\n@[home]/c');
});

test('a path glued to a relative longer path by _, +, ~, or @ is replaced', () => {
  assert.strictEqual(recordedFor(`npm i @scope/pkg@${home}/pkg and/or_${home}/x`), 'npm i @scope/pkg@[home]/pkg and/or_[home]/x');
  assert.strictEqual(recordedFor(`./a+${home} \${DIR}/b~${home} "$D"/c_${home}`), './a+[home] ${DIR}/b~[home] "$D"/c_[home]');
  const rooted = `"/opt/c++${home}" p=/mnt/bk_${home} at:/srv/a~${home},/srv/pkg@${home}`;
  assert.strictEqual(recordedFor(rooted), rooted);
});

test('a path after a terminal escape is replaced', () => {
  const ESC = String.fromCharCode(0x1b);
  assert.strictEqual(recordedFor(`${ESC}[31m${home}/x [0m${home} [1;32m${checkout}/a`), `${ESC}[31m[home]/x [0m[home] [1;32m[checkout]/a`);
  assert.strictEqual(recordedFor(`${ESC}[35m${ESC}[K${home}/f ${ESC}[38:5:1m${home}/x`), `${ESC}[35m${ESC}[K[home]/f ${ESC}[38:5:1m[home]/x`);
  assert.strictEqual(recordedFor(`${ESC}[2J${home} ${ESC}[?25l${home}/x`), `${ESC}[2J[home] ${ESC}[?25l[home]/x`);
});

test('a path after a hyperlink terminator, a character set, or an escape with other parameters is replaced', () => {
  const ESC = String.fromCharCode(0x1b);
  assert.strictEqual(recordedFor(`${ESC}]8;;file://${home}/x${ESC}\\${home}/x`), `${ESC}]8;;file://[home]/x${ESC}\\[home]/x`);
  assert.strictEqual(recordedFor(`${ESC}(B${home} ${ESC}[>4;1m${home}/x ${ESC}[0 q${checkout}`), `${ESC}(B[home] ${ESC}[>4;1m[home]/x ${ESC}[0 q[checkout]`);
  assert.strictEqual(recordedFor(`${ESC}(B${dashed(home)}/x`), `${ESC}(B[home]/x`);
});

test('a path after the a or b prefix of a diff header is replaced, and one under a longer path that ends in a or b stays', () => {
  assert.strictEqual(recordedFor(`diff --git a${home}/x "b${checkout}/y"`), 'diff --git a[home]/x "b[checkout]/y"');
  const longer = `/mnt/a${home}/x data${home}/x`;
  assert.strictEqual(recordedFor(longer), longer);
});

test('a path glued to a flag of several letters is replaced', () => {
  assert.strictEqual(recordedFor(`-isystem${home}/inc`), '-isystem[home]/inc');
});

test('a home that is empty, unset, relative, or a filesystem root replaces nothing', () => {
  const text = `see ${home}/x and /usr/lib`;
  for (const value of ['', undefined, '/', 'ann']) {
    assert.strictEqual(withHome(value, () => recordedFor(text)), text, String(value));
  }
});

test("a run's own worktrees become [checkout], present or removed, and another linked worktree stays under the home rule", () => {
  const scopetree = path.join(checkout, '.superdev', 'scopes', 'w', 'scopetree');
  const slicetree = path.join(checkout, '.superdev', 'scopes', 'w', 'slicetrees', '02');
  assert.strictEqual(recordedFor(`${scopetree}/a and ${slicetree}/b and ${slicetree}`), '[checkout]/a and [checkout]/b and [checkout]');
  assert.strictEqual(recordedFor(`${scopetree}-old/a`), '[checkout]/.superdev/scopes/w/scopetree-old/a');
  assert.strictEqual(recordedFor(`${checkout}/.superdev/scopes/w/reports`), '[checkout]/.superdev/scopes/w/reports');
  assert.strictEqual(recordedFor(`${home}/wt/a`), '[home]/wt/a');
});

test('a second degraded add of the same raw text adds no bullet, the first from the scopetree and the second from the checkout', () => {
  const R = freshRun();
  const scopetree = path.join(R[1], 'scopetree');
  execFileSync('git', ['worktree', 'add', '-q', '--detach', scopetree], { cwd: checkout });
  const text = `saw ${scopetree}/src/a.js`;
  ok(['degraded', 'add', text, ...R], '', scopetree);
  ok(['degraded', 'add', text, ...R]);
  ok(['degraded', 'add', `saw ${checkout}/src/a.js`, ...R]);
  execFileSync('git', ['worktree', 'remove', '--force', scopetree], { cwd: checkout });
  assert.deepStrictEqual(bulletsUnder(R, 'Degraded'), [dated('saw [checkout]/src/a.js')]);
});

// Writes `bullets` under `**<name>:**` as an earlier release stored them, their paths included.
const storeBullets = (R, name, bullets) => {
  const file = path.join(R[1], 'ledger.md');
  const text = fs.readFileSync(file, 'utf8').replace(/^(\*\*Stage:\*\*.*)$/m, `$1\n**${name}:**\n${bullets.map((b) => `- ${b}`).join('\n')}`);
  fs.writeFileSync(file, text);
};

for (const name of ['Deferred', 'Related']) {
  const verb = name.toLowerCase();
  test(`${verb} resolve removes a bullet given the first text, the stored text, or a bullet stored with its path`, () => {
    const R = freshRun();
    for (const given of [() => raw(), () => dated(stored), () => dated(raw())]) {
      ok([verb, 'add', raw(), ...R]);
      ok([verb, 'resolve', '-', ...R], given() + '\n');
      assert.deepStrictEqual(bulletsUnder(R, name), [], given());
    }
    for (const given of [raw(), dated(stored), dated(raw())]) {
      storeBullets(R, name, [dated(raw()), 'another (2026-01-01)']);
      ok([verb, 'resolve', given, ...R]);
      assert.deepStrictEqual(bulletsUnder(R, name), ['another (2026-01-01)'], given);
      ok([verb, 'resolve', 'another (2026-01-01)', ...R]);
    }
    ok([verb, 'add', 'plain text', ...R]);
    assert.ok(!call([verb, 'resolve', 'plain text', ...R], '', checkout).ok, 'a text without a path still needs the date');
  });
}

test('degraded add matches a bullet stored with its path', () => {
  const R = freshRun();
  storeBullets(R, 'Degraded', [dated(raw())]);
  ok(['degraded', 'add', raw(), ...R]);
  assert.deepStrictEqual(bulletsUnder(R, 'Degraded'), [dated(raw())]);
});

test('get denials counts a denial whose text held a path, and publish prints no local path', () => {
  const R = freshRun();
  ok(['degraded', 'add-denial', raw(), ...R]);
  ok(['unresolved', 'add', raw(), ...R]);
  assert.strictEqual(ok(['get', 'denials', ...R]).trim(), '1');
  const published = ok(['publish', ...R]);
  assert.ok(published.includes(stored), published);
  assert.ok(!published.includes(base), published);
});

test('dod-line replaces a path in the note alone, in each of its modes, from the checkout and from a scopetree', () => {
  const R = freshRun();
  const criterion = `The file ${checkout}/a.js under ${home} is read`;
  const line = `- [ ] ${criterion} — 01`;
  const judged = `- [x] ${criterion} — 01 — met: ${stored}`;
  const matchFile = path.join(base, 'match.txt');
  const noteFile = path.join(base, 'note.txt');
  fs.writeFileSync(matchFile, criterion);
  fs.writeFileSync(noteFile, raw());
  const args = ['dod-line', '--match-file', matchFile, '--verdict', 'met', '--note-file', noteFile];
  fs.writeFileSync(path.join(R[1], 'dod.md'), line + '\n');
  ok([...args, ...R]);
  assert.strictEqual(fs.readFileSync(path.join(R[1], 'dod.md'), 'utf8'), judged + '\n', '--root');
  const scopetree = path.join(R[1], 'scopetree');
  execFileSync('git', ['worktree', 'add', '-q', '--detach', scopetree], { cwd: checkout });
  for (const cwd of [checkout, scopetree]) {
    const doc = { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: line.slice(2) }] }] };
    const written = JSON.parse(ok([...args, '--adf', '--checkout', cwd], JSON.stringify(doc), cwd)).content[0].content;
    assert.strictEqual(written.map((n) => n.text).join(''), judged.slice(2), '--adf');
    assert.strictEqual(ok(args, line + '\n', cwd), judged + '\n', 'body');
  }
  execFileSync('git', ['worktree', 'remove', '--force', scopetree], { cwd: checkout });
});

test('a symlinked home and checkout are replaced in the given spelling and in the resolved one', (t) => {
  const homeLink = path.join(base, 'home-link');
  const repoLink = path.join(base, 'repo-link');
  try {
    fs.symlinkSync(home, homeLink, 'junction');
    fs.symlinkSync(checkout, repoLink, 'junction');
  } catch (e) {
    return t.skip(`no symlink here: ${e.code}`);
  }
  const R = freshRun();
  const linked = ['--root', path.join(repoLink, path.relative(checkout, R[1]))];
  withHome(homeLink, () => ok(['unresolved', 'add', `${homeLink}/a ${home}/b ${repoLink}/c ${checkout}/d`, ...linked]));
  assert.deepStrictEqual(bulletsUnder(R, 'Unresolved'), [dated('[home]/a [home]/b [checkout]/c [checkout]/d')]);
});

// A Windows `scope.js` process on any platform: it reads `win32` as its platform, and local-paths.js gets the `path` it has
// there.
const windowsPreload = path.join(base, 'windows.js');
fs.writeFileSync(windowsPreload, `
const path = require('path');
const Module = require('module');
const load = Module._load;
Object.defineProperty(process, 'platform', { value: 'win32' });
Module._load = function (request, parent, ...rest) {
  const local = parent && parent.filename.endsWith('local-paths.js');
  if (local && request === './main-work-tree.js') return { mainWorkTree: () => 'C:/Users/ann/repo' };
  return local && request === 'path' ? path.win32 : load.call(this, request, parent, ...rest);
};
`);

test('on Windows a path with repeated separators or another letter case is replaced, and a file URL keeps its file://', () => {
  const matchFile = path.join(base, 'win-repeat-match.txt');
  const noteFile = path.join(base, 'win-repeat-note.txt');
  fs.writeFileSync(matchFile, 'A');
  fs.writeFileSync(noteFile, '"C:\\\\Users\\\\ann\\\\a" C:\\\\\\\\Users\\\\\\\\ann c:\\users\\ann\\a C:/USERS/Ann file:///c/Users/ann/b C:\\\\Users\\\\ann\\\\repo\\\\.superdev\\\\scopes\\\\w\\\\scopetree\\\\a c:\\users\\ann\\REPO\\b C:\\\\Users\\\\anna c--users-ann-repo C--Users-ann C--Users-anna');
  const env = { ...process.env, HOME: 'C:\\Users\\ann', USERPROFILE: 'C:\\Users\\ann' };
  const argv = ['-r', windowsPreload, scopePath, 'dod-line', '--match-file', matchFile, '--verdict', 'met', '--note-file', noteFile];
  const out = execFileSync(process.execPath, argv, { cwd: checkout, env, input: '- [ ] A', encoding: 'utf8' });
  assert.strictEqual(out.trim(), '- [x] A — met: "[home]\\\\a" [home] [home]\\a [home] file://[home]/b [checkout]\\\\a [checkout]\\b C:\\\\Users\\\\anna [checkout] [home] C--Users-anna');
});

// The name Claude Code gives a directory's session folder.
const dashed = (dir) => dir.replace(/[^A-Za-z0-9]/g, '-');

test("the dash-encoded name of the checkout, of a run's own worktree, and of the home directory is replaced", () => {
  assert.strictEqual(recordedFor(`/private/tmp/claude-501/${dashed(checkout)}/t ${home}/.claude/projects/${dashed(checkout)}/x`),
    '/private/tmp/claude-501/[checkout]/t [home]/.claude/projects/[checkout]/x');
  assert.strictEqual(recordedFor(`in "${dashed(home)}", \\n${dashed(checkout)}.`), 'in "[home]", \\n[checkout].');
  const trees = ['w-scopetree', 'my-run-slicetrees-02'].map((tail) => `p/${dashed(checkout)}--superdev-scopes-${tail}/y`);
  assert.strictEqual(recordedFor(trees.join(' ')), 'p/[checkout]/y p/[checkout]/y');
});

test('a dash-encoded directory is replaced where a dot directory follows it, and a second pass changes nothing', () => {
  const [c, h] = [dashed(checkout), dashed(home)];
  const once = recordedFor(`${c}--claude-worktrees-a/x ${h}--claude-spares p/${c}--superdev-scopes-w-scopetree-tests `
    + `${c}--superdev-scopes-w-scopetree--claude ${c}--${h.slice(1)}`);
  assert.strictEqual(once, '[checkout]--claude-worktrees-a/x [home]--claude-spares p/[checkout]--superdev-scopes-w-scopetree-tests '
    + '[checkout]--claude [checkout]-[home]');
  assert.strictEqual(recordedFor(once), once);
});

test('a dash-encoded directory inside another encoded name is replaced', () => {
  const [c, h] = [dashed(checkout), dashed(home)];
  assert.strictEqual(recordedFor(`-private-tmp-claude-501-${h}-notes-scratchpad p/-private-tmp-claude-501-${c}/x claude-501-${h}`),
    '-private-tmp-claude-501-[home]-notes-scratchpad p/-private-tmp-claude-501-[checkout]/x claude-501-[home]');
});

test('a name that only holds a dash-encoded directory stays', () => {
  const text = [`${dashed(home)}-old`, `${dashed(home)}.bak`, `x${dashed(home)}`,
    `${dashed(checkout)}2`, `claude-501-${dashed(home)}2`, `${dashed(home)}--`].join(' ');
  assert.strictEqual(recordedFor(`see ${text}`), `see ${text}`);
});

test('a directory of one name has no dash-encoded form to replace', () => {
  assert.strictEqual(withHome('/root', () => recordedFor('run x -root /root/a')), 'run x -root [home]/a');
});

test('on Windows the backslash, forward-slash, and /c/ forms are replaced, with either drive-letter case', () => {
  const matchFile = path.join(base, 'win-match.txt');
  const noteFile = path.join(base, 'win-note.txt');
  fs.writeFileSync(matchFile, 'A');
  fs.writeFileSync(noteFile, 'C:\\Users\\ann\\a c:/Users/ann/b /c/Users/ann/c /C/Users/ann C:\\Users/ann\\d @C:\\Users\\ann \\nC:\\Users\\ann C:\\Users\\anna D:\\Users\\ann C:\\Users\\ann\\repo\\.superdev\\scopes\\w\\scopetree\\a /c/Users/ann/repo/.superdev/scopes/w/slicetrees/02/a a/C:/Users/ann/e');
  const argv = [scopePath, 'dod-line', '--match-file', matchFile, '--verdict', 'met', '--note-file', noteFile];
  for (const spelling of ['C:\\Users\\ann', '/c/Users/ann']) {
    const env = { ...process.env, HOME: spelling, USERPROFILE: spelling };
    const out = execFileSync(process.execPath, ['-r', windowsPreload, ...argv], { cwd: checkout, env, input: '- [ ] A', encoding: 'utf8' });
    assert.strictEqual(out.trim(), '- [x] A — met: [home]\\a [home]/b [home]/c [home] [home]\\d @[home] \\n[home] C:\\Users\\anna D:\\Users\\ann [checkout]\\a [checkout]/a a/[home]/e', spelling);
  }
});
