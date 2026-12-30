'use strict';

// options.js: the shared readers of one value-taking option, of a repeatable one, of one switch, and of `--root` through the Git Bash drive-path rule (ADR 0150).

const { fail } = require('./refusal.js');
const { drivePath } = require('./drive-path.js');

// Removes `flag` and its value from `args` and returns the value, or undefined where `flag` is absent. A missing or empty value, a value
// that starts with `--` (another option), and a second occurrence of `flag` refuse with one line naming `flag`, after `prefix`.
// `isFlag` replaces the test for a value that is another option, for an option whose value is free text that may start with `--`.
function takeOption(args, flag, prefix = '', isFlag = (v) => v.startsWith('--')) {
  const i = args.indexOf(flag);
  if (i < 0) return undefined;
  const value = args[i + 1];
  if (value === undefined || value === '' || isFlag(value)) fail(`${prefix}${flag} needs a value`);
  if (args.indexOf(flag, i + 2) >= 0) fail(`${prefix}${flag} given twice`);
  args.splice(i, 2);
  return value;
}

// Removes every occurrence of a repeatable `flag` with its value from `args` and returns the values, refusing a missing value as `takeOption` does.
function takeOptions(args, flag, prefix = '') {
  const values = [];
  for (let i = args.indexOf(flag); i >= 0; i = args.indexOf(flag)) {
    const [, value] = args.splice(i, 2);
    if (!value || value.startsWith('--')) fail(`${prefix}${flag} needs a value`);
    values.push(value);
  }
  return values;
}

// `takeOption` for `--root`: the value read as the path a Windows Node process reaches, so the run it names is the same run whichever shell spelled it.
function takeRootOption(args, prefix = '') {
  const value = takeOption(args, '--root', prefix);
  return value === undefined ? undefined : drivePath(value);
}

// Removes the value-less `flag` from `args` once and returns whether it stood there. A second occurrence stays for the caller to refuse.
function takeSwitch(args, flag) {
  const i = args.indexOf(flag);
  if (i >= 0) args.splice(i, 1);
  return i >= 0;
}

module.exports = { takeOption, takeOptions, takeRootOption, takeSwitch };
