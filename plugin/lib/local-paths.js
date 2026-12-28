'use strict';

// local-paths.js: the placeholders that stand for this machine's paths in a note `scope.js` writes (INV-0276).

const fs = require('fs');
const path = require('path');
const { mainWorkTree } = require('./main-work-tree.js');
const { drivePath } = require('./drive-path.js');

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
// A path starts the text or follows no part of a longer path. A literal `\n`, `\r`, or `\t` escape, a terminal
// escape, a `file://` URL, and a glued flag such as `-I` still start one. So does `_`, `+`, `~`, or `@`, except where it ends a directory name of a rooted longer path such as `/opt/c++`. Every repeat is bounded, so matching
// stays linear.
const START = `(?<!${ROOT}(?:/[.${NAME}]{1,255}){1,32}[_+~@])(?<=^|[^${LONGER}]|\\\\[nrt]|\\[[0-9;:?]{0,32}[A-Za-z]|file:///?|(?:^|[^${LONGER}])-\\p{L}{1,32})`;
const END = `(?![${NAME}]|\\.[${NAME}])`;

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

// A regular expression source matching `dir`. Windows takes either separator at each place, either drive-letter case, and the
// Git Bash form `/c/`.
function pattern(dir, sep) {
  const drive = windows() && /^([A-Za-z]):/.exec(dir);
  const letter = drive && `[${drive[1].toLowerCase()}${drive[1].toUpperCase()}]`;
  const rest = (drive ? dir.slice(2) : dir).split(windows() ? /[\\/]/ : '/').map(escape).join(sep);
  return drive ? `(?:${letter}:|[\\\\/]${letter})${rest}` : rest;
}

// A function replacing the main checkout of `cwd`'s repository, each run's own worktrees under it, and the home directory
// by their placeholders, the longest path first. `cwd` is a run root or any directory of the repository.
function localPathScrubber(cwd) {
  const sep = windows() ? '[\\\\/]' : '/';
  // What follows the checkout's path in one of a run's own worktrees: its scopetree, or a slicetree. The path shape alone
  // decides, so a removed worktree still matches.
  const worktree = `(?:${sep}\\.superdev${sep}scopes${sep}[^\\\\/\\s]+${sep}(?:scopetree|slicetrees${sep}[A-Za-z0-9_-]+)${END})?`;
  const main = mainWorkTree(cwd);
  const home = windows() ? [process.env.USERPROFILE, process.env.HOME] : [process.env.HOME];
  const rules = [
    ...spellings(main ? [main, givenCheckout(cwd, main)] : []).map((dir) => [dir, worktree, '[checkout]']),
    ...spellings(home).map((dir) => [dir, '', '[home]']),
  ]
    .sort((a, b) => b[0].length - a[0].length)
    .map(([dir, suffix, placeholder]) => [new RegExp(START + pattern(dir, sep) + suffix + END, 'gu'), placeholder]);
  return (text) => rules.reduce((t, [re, placeholder]) => t.replace(re, placeholder), text);
}

module.exports = { localPathScrubber };
