'use strict';

// verification.js: the readers of a tree's `docs/agents/verification.md`: its full command, prepare command, complete selector, test runners, and test-path patterns.

const fs = require('fs');
const path = require('path');
const { fenceOpener, fenceCloses } = require('./md-sections.js');

// The fenced blocks of a document, read line by line through `md-sections.js`'s `fenceOpener` and
// `fenceCloses`. `blocks` holds each closed block's body, `outside` the text between blocks. An unclosed
// fence yields no block.
function fenceBlocks(raw) {
  const blocks = [];
  const outside = [];
  let open = null;
  let body = [];
  for (const line of raw.split(/\r?\n/)) {
    if (!open) {
      open = fenceOpener(line);
      if (open) body = []; else outside.push(line);
    } else if (fenceCloses(line, open)) {
      blocks.push(body.join('\n'));
      open = null;
    } else body.push(line);
  }
  return { blocks, outside: outside.join('\n') };
}

// A `verification.md` text split at its `## <title>` section: `section` holds the section's lines after its heading, or is
// null where the text has no such section, and `rest` every other line. The section runs to the next heading of level
// `endLevel` or above (any level by default). A heading inside a fenced block opens and ends no section. The `## Prepare
// command` (ADR 0218), `## CI` (ADR 0255), `## Complete selector`, and `## Test runners` sections are cut out this way, so no
// fence of theirs is the full command.
function sectionSplit(raw, title, endLevel = 6) {
  const section = [];
  const rest = [];
  const stops = new RegExp('^#{1,' + endLevel + '}\\s');
  let open = null;
  let inSection = false;
  let found = false;
  for (const line of raw.replace(/\r\n?/g, '\n').split('\n')) {
    let heading = false;
    if (!open) {
      if (stops.test(line)) {
        heading = true;
        inSection = new RegExp('^##\\s+' + title + '\\s*$').test(line);
        found = found || inSection;
      }
      open = fenceOpener(line);
    } else if (fenceCloses(line, open)) open = null;
    if (!inSection) rest.push(line);
    else if (!heading) section.push(line);
  }
  return { section: found ? section : null, rest: rest.join('\n') };
}

const prepareSection = (raw) => sectionSplit(raw, 'Prepare command');

// The **Prepare command** of a `verification.md` text (ADR 0218), in one of three states: `{ state: 'absent' }`,
// `{ state: 'none' }`, or `{ state: 'command', command }`. The command is the section's first backtick span outside a fence,
// read the way the `## Timing command` section is read; `none` is that span reading `none`, or, with no span, a line
// holding the bare word, lowercase. A section holding neither reads as absent.
function prepareCommandOf(raw) {
  const { section } = prepareSection(raw);
  if (!section) return { state: 'absent' };
  const text = fenceBlocks(section.join('\n')).outside;
  const span = /`([^`\n]+)`/.exec(text);
  const word = span ? span[1].trim() : null;
  if (word === 'none' || (!span && /^\s*none\s*$/m.test(text))) return { state: 'none' };
  return word ? { state: 'command', command: word } : { state: 'absent' };
}

// The **Named check**s of a `verification.md` text (ADR 0255), in one of three states: `{ state: 'none' }` where the text has
// no `## CI` section, the section reads `none`, or it holds neither a name nor `none`; `{ state: 'named', names }`, each
// name a backtick span outside a fence, trimmed, listed once in first-seen order; and `{ state: 'malformed' }` where the
// section holds both `none` and a name. `none` is a span reading `none`, or a line holding the bare word, lowercase.
function namedChecksOf(raw) {
  const { section } = sectionSplit(raw.replace(/\r\n?/g, '\n'), 'CI');
  if (!section) return { state: 'none' };
  const text = fenceBlocks(section.join('\n')).outside;
  const spans = [...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1].trim()).filter(Boolean);
  const none = spans.includes('none') || /^\s*none\s*$/m.test(text);
  const names = [...new Set(spans.filter((n) => n !== 'none'))];
  if (none && names.length) return { state: 'malformed' };
  return names.length ? { state: 'named', names } : { state: 'none' };
}

// The default test patterns, used where `docs/agents/verification.md` has no usable `## Test paths`.
const DEFAULT_TEST_PATHS = ['**/tests/', '**/test/', '**/__tests__/', '**/spec/', '**/*.Tests/', '**/*.Test/', '*.test.*', '*.spec.*', '*_test.*', 'test_*.py'];

// The dependency lock files: never a test path, wherever a test reads one as fixture data (ADR 0292, ADR 0295). A tool
// regenerates one with the manifests it derives from.
const LOCK_FILES = ['packages.lock.json', 'package-lock.json', 'bun.lock', 'bun.lockb', 'yarn.lock', 'pnpm-lock.yaml', 'Cargo.lock', 'poetry.lock', 'uv.lock', 'go.sum', 'Gemfile.lock', 'composer.lock',
  'npm-shrinkwrap.json', 'Pipfile.lock', 'gradle.lockfile', 'buildscript-gradle.lockfile', 'Podfile.lock', 'pubspec.lock', 'mix.lock', 'flake.lock', 'Package.resolved', 'deno.lock', 'pdm.lock', 'go.work.sum', '.terraform.lock.hcl', 'paket.lock', 'conan.lock', 'pixi.lock', 'MODULE.bazel.lock', 'renv.lock',
  'gems.locked', 'rebar.lock', 'shard.lock', 'stack.yaml.lock', 'Cartfile.resolved', 'Chart.lock', 'pylock.toml', 'conda-lock.yml', 'cabal.project.freeze'];
const NOT_LOCK = '^(?!(?:.*/)?(?:' + LOCK_FILES.map((n) => n.replace(/\./g, '\\.')).join('|') + ')$)';

// One glob entry -> a RegExp over a repo-relative path, or null for a malformed entry. `*` stays in a
// path segment, `**` crosses them, a trailing `/` names a directory. An entry holding a `/` is anchored
// at the repository root; one without matches a file name at any depth.
function globToRe(glob) {
  if (!glob || /\s/.test(glob) || glob.startsWith('/') || glob.split('/').includes('..')) return null;
  const dir = glob.endsWith('/');
  const body = dir ? glob.slice(0, -1) : glob;
  if (!body) return null;
  let re = '';
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '*' && body[i + 1] === '*') {
      if (body[i + 2] === '/') { re += '(?:.*/)?'; i += 2; } else { re += '.*'; i += 1; }
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  // `NOT_LOCK` carries the `^` anchor.
  const anchored = body.includes('/') || dir ? '' : '(?:.*/)?';
  return new RegExp(NOT_LOCK + anchored + re + (dir ? '/' : '$'));
}

// The `## Test paths` entries of a `docs/agents/verification.md` text: list items, each one pattern
// optionally in a backtick span. Null where the section is absent or holds no usable entry.
function configuredTestPaths(text) {
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((l) => /^##\s+Test paths\s*$/.test(l));
  if (at < 0) return null;
  const res = [];
  for (let i = at + 1; i < lines.length && !/^#{1,6}\s/.test(lines[i]); i++) {
    const m = /^\s*[-*]\s+(?:`([^`]*)`|(\S+))\s*$/.exec(lines[i]);
    const re = m && globToRe(m[1] !== undefined ? m[1] : m[2]);
    if (re) res.push(re);
  }
  return res.length ? res : null;
}

// The compiled test-path patterns of a `verification.md` text ('' for no file): its configured ones, or the defaults.
// A caller classifying many paths compiles them once (`source-set`).
function testPathPatterns(text) {
  return configuredTestPaths(text) || DEFAULT_TEST_PATHS.map(globToRe);
}

// Whether repo-relative `rel` is a test path under the `verification.md` text given ('' for no file).
// The one classifier: lib/run-tree.js reads its tree's file, `suite reusable` reads a commit's (ADR 0128).
function isTestPath(text, rel) {
  return testPathPatterns(text).some((re) => re.test(rel));
}

// The test commands a tree's `docs/agents/verification.md` configures, read the way
// `references/test-selection.md` reads it: the first fenced block (`fenceBlocks`) outside the sections `sectionSplit` cuts out
// is the full command, the only fence that runs as a test command, and the first backtick span under `## Timing command`
// the timing one, read outside every fence (INV-0069). Each is whitespace-collapsed, or null when absent. The run-trace hook
// (ADR 0117) classes a Bash command against them.
function verificationCommands(tree, keepLines) {
  let raw;
  try { raw = fs.readFileSync(path.join(tree, 'docs', 'agents', 'verification.md'), 'utf8'); } catch { return { full: null, timing: null }; }
  return verificationCommandsOf(raw, keepLines);
}

// The same read over a `verification.md` text.
function verificationCommandsOf(raw, keepLines) {
  // `keepLines` keeps a fence's own newlines, for the runner that executes the command as written (ADR 0127).
  const norm = (t) => (t ? (keepLines ? t.trim() : t.replace(/\s+/g, ' ').trim()) || null : null);
  // The fences of the sections `sectionSplit` names are no test command, wherever the sections sit.
  const cut = ['Prepare command', 'CI'].reduce((text, title) => sectionSplit(text, title).rest, raw);
  const { blocks, outside } = fenceBlocks(['Complete selector', 'Test runners'].reduce((text, title) => sectionSplit(text, title, 2).rest, cut));
  const sec = new RegExp('^##\\s+Timing command\\s*$([\\s\\S]*?)(?=^#{1,6}\\s|(?![\\s\\S]))', 'm').exec(outside);
  const span = sec && /`([^`\n]+)`/.exec(sec[1]);
  return { full: norm(blocks[0]), timing: norm(span && span[1]) };
}

// The complete-selector declaration of a `verification.md` text (ADR 0175, ADR 0313): null where there is no
// `## Complete selector` section, else `{ command, files }`. `command` is the section's first fenced block, trimmed, the
// selector's own command carrying `{paths}`, or null where the section holds none. `files` are the selector's own files — the
// backtick spans of the section's list items (marker `-`, `*`, `+`, or an ordered `1.`), as root-relative paths. A list item names its
// first backtick span whatever text precedes or follows it, and a listed path covers itself and every path under it, a trailing `/` being optional.
// A span in a list item is a file and never the command. Fenced code is no heading and no list, and the section runs to
// the next heading of level 2 or above.
function completeSelector(text) {
  const { section } = sectionSplit(text, 'Complete selector', 2);
  if (!section) return null;
  const { blocks, outside } = fenceBlocks(section.join('\n'));
  return { command: blocks[0] ? blocks[0].trim() || null : null, files: listSpans(outside) };
}

// The first backtick span of each list item (marker `-`, `*`, `+`, or an ordered `N.`) of `text`, in order; an item with no span
// yields nothing, and a line that is no list item is a comment.
function listSpans(text) {
  const spans = [];
  for (const line of text.split('\n')) {
    const m = /^\s*(?:[-*+]|\d+\.)\s+[^`]*`([^`]+)`/.exec(line);
    if (m) spans.push(m[1]);
  }
  return spans;
}

// The runner texts of a `verification.md` text's `## Test runners` section: null where there is no such section, else the first backtick
// span of each list item (marker `-`, `*`, `+`, or an ordered `1.`), in order. The section runs from its level-2 heading to the
// next heading of level 2 or above and is read outside code fences; text outside list items is a comment, and an item with no span
// yields nothing.
function testRunnersOf(text) {
  const { section } = sectionSplit(text, 'Test runners', 2);
  if (!section) return null;
  return listSpans(fenceBlocks(section.join('\n')).outside);
}

module.exports = { prepareCommandOf, namedChecksOf, isTestPath, testPathPatterns, configuredTestPaths, verificationCommands, verificationCommandsOf, completeSelector, testRunnersOf };
