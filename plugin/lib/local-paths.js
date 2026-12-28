'use strict';

// local-paths.js: the placeholders that stand for this machine's paths in a note `scope.js` writes (INV-0276).

const os = require('os');
const path = require('path');
const { mainWorkTree } = require('./main-work-tree.js');

function localPathScrubber(cwd) {
  const main = mainWorkTree(cwd);
  const rules = [[main, '[checkout]'], [os.homedir(), '[home]']]
    .filter(([p]) => p)
    .sort((a, b) => b[0].length - a[0].length);
  return (text) => rules.reduce((t, [p, placeholder]) => t.split(p).join(placeholder), text);
}

module.exports = { localPathScrubber };
