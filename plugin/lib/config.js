'use strict';

// config.js: the `config` verb, one configuration value of `docs/agents/*.md` per call (INV-0213, INV-0196): the remote, the
// base branch, the deploy posture, the unattended-deploy opt-in, or which test commands are configured, each read the way the plugin's own code reads it.
// It prints one line, the value or `absent`, and writes nothing.

const { fail } = require('./refusal.js');
const { readConfigDoc } = require('./config-doc.js');
const { bulletValue, parseRemote } = require('./remote.js');
const { branchName, remotesFor } = require('./remote-ref.js');
const { readPosture } = require('./deployment-doc.js');
const { verificationCommandsOf } = require('./verification.js');

// The `Base branch:` bullet's value as spelled: a leading backtick span, trimmed, or else the whole value where it is one bare
// token once trailing `.,;:` is stripped. Null where the bullet is absent, opens with prose, or holds an empty span. The seeds'
// unfilled value opens with prose, so it reads as absent. `baseHome` of `remote-ref.js` takes this spelling, because a stripped
// `origin/upstream/main` reads as the branch of a remote `upstream`.
function spelledBase(docText) {
  const raw = bulletValue(docText, 'Base branch') || '';
  const span = /^`([^`\n]*)`/.exec(raw);
  const value = span ? span[1].trim() : raw.replace(/[.,;:]+$/, '');
  return !value || (!span && /\s/.test(value)) ? null : value;
}

// The same value as the branch name alone: `refs/heads/` and a prefix naming the document's own remote go. A name that then opens
// with a configured remote's prefix, as `upstream/main` of `origin/upstream/main` does, keeps the document's remote in front:
// alone it would read as the branch of a remote `upstream`.
function parseBase(docText, cwd) {
  const value = spelledBase(docText);
  if (value === null) return null;
  const remote = parseRemote(docText);
  const name = branchName(value, remote ? [remote] : []);
  if (name === value) return value;
  const remotes = remotesFor(cwd, name, 'config');
  return remotes.includes(remote) && remotes.some((r) => name.startsWith(`${r}/`)) ? `${remote}/${name}` : name;
}

// Whether `verification.md` fills the full test-command slot: `full` or `none`.
function commandsOf(docText) {
  return verificationCommandsOf(docText).full ? 'full' : 'none';
}

// The unattended-deploy opt-in: `allowed` where any line of `deployment.md` reads `Unattended deploy: allowed` (the value plain or
// in backticks), read as `posture` is read (INV-0228). Any other value, the seed's placeholder included, is no opt-in.
const UNATTENDED_RE = /^Unattended deploy:\s*`?allowed`?\s*$/m;

// A key's reader over one document: the document's text at `at`, or at the top level, parsed, or null where it is absent. `parse`
// also takes the caller's directory.
const fromDoc = (doc, parse) => (cwd, at) => {
  const text = readConfigDoc(cwd, doc, at, 'config');
  return text === null ? null : parse(text, cwd);
};

// Each key's reader, taking the caller's directory and `--at` and answering the value, or null for absent. `option` marks a
// value git would take as an argument, so one that starts with `-` is refused.
const KEYS = {
  remote: { read: fromDoc('code-management.md', parseRemote), option: true },
  base: { read: fromDoc('code-management.md', parseBase), option: true },
  posture: { read: (cwd, at) => readPosture(cwd, at, 'config') },
  'unattended-deploy': { read: fromDoc('deployment.md', (text) => (UNATTENDED_RE.test(text) ? 'allowed' : null)) },
  commands: { read: fromDoc('verification.md', commandsOf) },
};
const NAMES = Object.keys(KEYS);
const listed = (conj) => `${NAMES.slice(0, -1).join(', ')}, ${conj} ${NAMES[NAMES.length - 1]}`;

// `config <key> [--at <commit>]`.
function verbConfig(cwd, args) {
  let key;
  let at;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--at') {
      if (at !== undefined) fail('config: --at given twice');
      at = args[i + 1];
      if (at === undefined || at === '') fail('config: --at needs a commit');
      i += 1;
    } else if (key === undefined && !arg.startsWith('-')) key = arg;
    else fail(`config: unrecognized argument "${arg}"`);
  }
  if (key === undefined) fail(`config needs a key: ${listed('or')}`);
  if (!Object.hasOwn(KEYS, key)) fail(`config: unknown key "${key}"; the keys are ${listed('and')}`);
  const value = KEYS[key].read(cwd, at);
  if (value && KEYS[key].option && value.startsWith('-')) fail(`config: the configured ${key} "${value}" starts with "-"; git would read it as an option`);
  console.log(value || 'absent');
}

module.exports = { verbConfig, spelledBase };
