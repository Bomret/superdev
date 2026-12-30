'use strict';

// local-paths.js: the placeholders that stand for this machine's paths in a note `scope.js` writes (INV-0276).

const fs = require('fs');
const path = require('path');
const { mainWorkTree } = require('./main-work-tree.js');
const { drivePath } = require('./drive-path.js');
const { localRead, refuseKilled } = require('./git-spawn.js');

const windows = () => process.platform === 'win32';
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// What a file name goes on with, so a path ending before one of these is another path's prefix.
const NAME = '\\p{L}\\p{M}\\p{N}_~+@-';
// What a longer path goes on with into the next part of it.
const LONGER = '\\p{L}\\p{M}\\p{N}.\\\\/-';
// Where a longer path is rooted: its first `/` starts the text or follows a space or an opening or separating character,
// with a quote between or none. A longer path after any other character, or one whose last directory is named `_`, `+`,
// `~`, or `@` alone, is split.
const ROOT = `(?:^|[\\s=:,;|(\\[{<])["'\`]?`;
// A literal `\n`, `\r`, or `\t`, or a terminal escape: a control sequence, with or without its escape character, a character
// set, or the terminator of a hyperlink.
const ESCAPED = `\\\\[nrt]|\\[[0-9;:?]{0,32}[A-Za-z]|\\x1b(?:\\[[0-?]{0,32}[ -/]{0,4}[@-~]|[()][A-Z0-9]|\\\\)`;
// A path starts the text or follows no part of a longer path. An escape, a `file://` URL, a glued flag such as `-I`, and
// the `a` or `b` of a diff header still start one. So does `_`, `+`, `~`, or `@`, except where it ends a directory name of
// a rooted longer path such as `/opt/c++`. Every repeat is bounded, so matching stays linear.
const START = `(?<!${ROOT}(?:/[.${NAME}]{1,255}){1,32}[_+~@])(?<=^|[^${LONGER}]|${ESCAPED}|file:///?|(?:^|[^${LONGER}])-\\p{L}{1,32}|(?:^|[\\s"'])[ab]/?)`;
const END = `(?![${NAME}]|\\.[${NAME}])`;
// A dash-encoded path starts a name, since `-` may go on with another one: it starts the text, follows no part of a
// name, or follows an escape. It ends where a path does, or before `--` and a letter or digit, which writes a separator
// and a dot directory, as in a Claude Code worktree of the checkout.
const DASHED_START = `(?<=^|[^.${NAME}]|${ESCAPED})`;
const DASHED_END = `(?:(?=--[A-Za-z0-9])|${END})`;
// A dash-encoded path inside another encoded name, as in the session folder of a temporary directory that is itself named
// for a session. The `-` before it ends a directory name there, and the `-` after it goes on with the longer path.
const INNER_START = '(?<=[A-Za-z0-9\\]]-)';
const INNER_END = `(?:(?=-)|${END})`;

function resolved(dir) {
  try {
    return fs.realpathSync(dir);
  } catch {
    return dir;
  }
}

// The checkout as the run root `dir`, `<checkout>/.superdev/scopes/<slug>`, spells it, which a symlink can make differ from
// git's spelling `main`. Null where `dir` is no run root of `main`.
function givenCheckout(dir, main) {
  const scopes = path.dirname(path.resolve(dir));
  const records = path.dirname(scopes);
  if (path.basename(scopes) !== 'scopes' || path.basename(records) !== '.superdev') return null;
  const given = path.dirname(records);
  return resolved(given) === resolved(main) ? given : null;
}

// The top level of the checkout `cwd` lies in, which for a linked worktree is no part of the main checkout: as git spells
// it, and as `cwd` spells it, which a symlink can make differ. Empty where `cwd` lies in no working tree.
function ownCheckout(cwd) {
  const r = localRead(['rev-parse', '--show-toplevel', '--show-cdup'], cwd);
  refuseKilled('rev-parse', r);
  if (r.status !== 0) return [];
  const [top, up = ''] = r.stdout.split('\n');
  const given = path.resolve(cwd, up);
  return resolved(given) === resolved(top) ? [top, given] : [top];
}

// Each spelling of the directories `raws` names, as given and resolved, without a trailing separator. A value that is empty,
// unset, relative, or a filesystem root names none.
function spellings(raws) {
  const found = new Set();
  for (const raw of raws) {
    if (!raw || !path.isAbsolute(drivePath(raw))) continue;
    for (const spelled of [drivePath(raw), resolved(drivePath(raw))]) {
      const normal = path.normalize(spelled);
      if (normal !== path.parse(normal).root) found.add(normal.replace(/[\\/]+$/, ''));
    }
  }
  return [...found];
}

// A regular expression source matching `dir`. Windows takes either separator at each place, repeated as quoted output
// doubles it, and the Git Bash form `/c/`, whose leading separator stays single so that a file URL keeps its `file://`.
function pattern(dir, sep) {
  const drive = windows() && /^([A-Za-z]):/.exec(dir);
  const rest = (drive ? dir.slice(2) : dir).split(windows() ? /[\\/]/ : '/').map(escape).join(sep);
  return drive ? `(?:${drive[1]}:|[\\\\/]${drive[1]})${rest}` : rest;
}

// The name Claude Code gives `dir`'s session folder, every character but a letter or digit written as `-`
// (https://code.claude.com/docs/en/sessions.md#where-transcripts-are-stored). Null for a directory of one name, whose
// form, such as `-root`, reads as ordinary text.
function dashed(dir) {
  const names = dir.slice(path.parse(dir).root.length).split(windows() ? /[\\/]/ : '/');
  return names.length > 1 ? dir.replace(/[^A-Za-z0-9]/g, '-') : null;
}

// A function replacing the main checkout of `cwd`'s repository, each run's own worktrees under it, the checkout `cwd`
// lies in, and the home directory by their placeholders, the longest path first, in each directory's own spelling and its
// dash-encoded one. Windows ignores letter case. `cwd` is a run root or any directory of the repository.
function localPathScrubber(cwd) {
  const sep = windows() ? '[\\\\/]{1,8}' : '/';
  // What follows the checkout's path in one of a run's own worktrees: its scopetree, or a slicetree. The path shape alone
  // decides, so a removed worktree still matches.
  const worktree = `(?:${sep}\\.superdev${sep}scopes${sep}[^\\\\/\\s]+${sep}(?:scopetree|slicetrees${sep}[A-Za-z0-9_-]+)${END})?`;
  const main = mainWorkTree(cwd);
  const home = windows() ? [process.env.USERPROFILE, process.env.HOME] : [process.env.HOME];
  // The same worktrees in a dash-encoded name.
  const dashedWorktree = '(?:--superdev-scopes-[A-Za-z0-9-]{1,200}?-(?:scopetree|slicetrees-[A-Za-z0-9-]{1,64}))?';
  const rules = [
    ...spellings(main ? [main, givenCheckout(cwd, main), ...ownCheckout(cwd)] : []).map((dir) => [dir, worktree, dashedWorktree, '[checkout]']),
    ...spellings(home).map((dir) => [dir, '', '', '[home]']),
  ]
    .sort((a, b) => b[0].length - a[0].length)
    .flatMap(([dir, suffix, dashedSuffix, placeholder]) => {
      const name = dashed(dir);
      const sources = [START + pattern(dir, sep) + suffix + END];
      if (name) sources.push(DASHED_START + name + dashedSuffix + DASHED_END, INNER_START + name + dashedSuffix + INNER_END);
      return sources.map((source) => [new RegExp(source, windows() ? 'giu' : 'gu'), placeholder]);
    });
  return (text) => rules.reduce((t, [re, placeholder]) => t.replace(re, placeholder), text);
}

module.exports = { localPathScrubber };
