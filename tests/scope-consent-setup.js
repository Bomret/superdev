'use strict';

// Shared setup of the consent suites (`tests/scope-consent-{quote,terms,withdraw}.test.js`); it is no suite. Requiring it creates the suite's temporary
// directory, points CLAUDE_CONFIG_DIR into it, and removes it when the process exits. It gives the session id, a `git` with a test identity, a run
// root with its ledger, the path of a session's transcript as Claude Code names it, a file holding a text, and the `consent quote` arguments.

require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-consent-')));
process.env.CLAUDE_CONFIG_DIR = path.join(dir, 'claude-config');
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));

const SESSION = '11111111-2222-4333-8444-555555555555';
let n = 0;
// A number no earlier call returned, for a directory, file, or entry name.
const next = () => n++;

const git = (cwd, ...args) => cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, stdio: 'pipe', encoding: 'utf8' }).trim();

// The run root of `slug` under `top`, with a ledger at `stage` on the branch `feat/<slug>`.
function runRoot(top, slug, stage) {
  const root = path.join(top, '.superdev', 'scopes', slug);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'ledger.md'), `# Ledger — ${slug}\n\n**Stage:** ${stage}\n**Branch:** feat/${slug}\n**Anchor:** #7 — Title\n`);
  return root;
}

const transcriptPath = (project, session = SESSION) =>
  path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', project.replace(/[^a-zA-Z0-9]/g, '-'), `${session}.jsonl`);

function file(text) {
  const f = path.join(dir, `file${next()}.txt`);
  fs.writeFileSync(f, text);
  return f;
}

// The arguments of `consent quote` for `message`, the deploy line handed over in its file.
const quoteArgs = (root, message, { session = SESSION, deploy = 'none' } = {}) =>
  ['consent', 'quote', '--root', root, '--session', session, '--message-file', file(message), '--deploy-file', file(deploy)];

const ok = (r) => {
  assert.ok(r.ok, r.err);
  return r.out;
};

module.exports = { dir, SESSION, next, git, runRoot, transcriptPath, file, quoteArgs, ok };
