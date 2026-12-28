'use strict';

// local-paths.js: the placeholders that stand for this machine's paths in a note `scope.js` writes (INV-0276).

const path = require('path');
const { mainWorkTree } = require('./main-work-tree.js');

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// What a file name goes on with, so a path ending before one of these is another path's prefix.
const NAME = '\\p{L}\\p{M}\\p{N}_~+@-';
// A path starts the text or follows no part of a longer path. A `file://` URL and a glued flag such as `-I` still start one.
const START = `(?<=^|[^.\\\\/${NAME}]|file:///?|(?:^|\\s)-\\p{L})`;
const END = `(?![${NAME}]|\\.[${NAME}])`;

// What follows the checkout's path in one of a run's own worktrees: its scopetree, or a slicetree. The path shape alone
// decides, so a removed worktree still matches.
const WORKTREE = '(?:/\\.superdev/scopes/[^/\\s]+/(?:scopetree|slicetrees/[A-Za-z0-9_-]+)' + END + ')?';

// The directory `raw` names, without a trailing separator, or null where it names none to replace: empty, unset, relative,
// or a filesystem root.
function directory(raw) {
  if (!raw || !path.isAbsolute(raw)) return null;
  const normal = path.normalize(raw);
  return normal === path.parse(normal).root ? null : normal.replace(/[\\/]+$/, '');
}

// A function replacing the main checkout of `cwd`'s repository, each run's own worktrees under it, and the home directory
// by their placeholders, the longest path first.
function localPathScrubber(cwd) {
  const rules = [[mainWorkTree(cwd), '[checkout]', WORKTREE], [process.env.HOME, '[home]', '']]
    .map(([raw, ...rest]) => [directory(raw), ...rest])
    .filter(([dir]) => dir)
    .sort((a, b) => b[0].length - a[0].length)
    .map(([dir, placeholder, suffix]) => [new RegExp(START + escape(dir) + suffix + END, 'gu'), placeholder]);
  return (text) => rules.reduce((t, [re, placeholder]) => t.replace(re, placeholder), text);
}

module.exports = { localPathScrubber };
