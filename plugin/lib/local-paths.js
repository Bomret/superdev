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

// The directory `raw` names, without a trailing separator, or null where it names none to replace: empty, unset, relative,
// or a filesystem root.
function directory(raw) {
  if (!raw || !path.isAbsolute(raw)) return null;
  const normal = path.normalize(raw);
  return normal === path.parse(normal).root ? null : normal.replace(/[\\/]+$/, '');
}

// A function replacing the main checkout of `cwd`'s repository by `[checkout]` and the home directory by `[home]`.
function localPathScrubber(cwd) {
  const rules = [[mainWorkTree(cwd), '[checkout]'], [process.env.HOME, '[home]']]
    .map(([raw, placeholder]) => [directory(raw), placeholder])
    .filter(([dir]) => dir)
    .sort((a, b) => b[0].length - a[0].length)
    .map(([dir, placeholder]) => [new RegExp(START + escape(dir) + END, 'gu'), placeholder]);
  return (text) => rules.reduce((t, [re, placeholder]) => t.replace(re, placeholder), text);
}

module.exports = { localPathScrubber };
