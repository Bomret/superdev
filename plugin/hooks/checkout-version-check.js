#!/usr/bin/env node
'use strict';

// checkout-version-check: SessionStart notice when the session's project is a superdev checkout.
// The notice appears when the checkout's plugin version differs from the version of the running superdev.
// The running version comes from $CLAUDE_PLUGIN_ROOT/.claude-plugin/plugin.json.
// The checkout's `name` and `version` come from $CLAUDE_PROJECT_DIR/plugin/.claude-plugin/plugin.json.
// The hook reports only when all of these conditions hold.
// Both variables are set and non-empty, and both manifests parse as JSON objects.
// The checkout's `name` is exactly `superdev`.
// Both versions are strings of the shape major.minor.patch, with 1-9 digits in each segment.
// That shape is the RELEASE pattern of lib/release-version.js, which update-check also uses.
// The two versions differ, in either direction.
// A report is one JSON object on stdout.
// Its `systemMessage` is for the operator, and its `hookSpecificOutput.additionalContext` is for the model.
// Each names both versions and the remedies as information.
// Every other case prints nothing.
// The hook always exits 0, makes no network request, writes no file, spawns no process, and requires only Node built-ins and lib/release-version.js.
// Platform facts come from code.claude.com/docs/en/hooks.md, plugins-reference.md, and plugins/loading.md.
// They were checked on 2026-11-30.
// A plugin hook's process receives CLAUDE_PROJECT_DIR and CLAUDE_PLUGIN_ROOT.
// A hook's `systemMessage` is shown to the user.
// A SessionStart hook's `additionalContext` is added to Claude's context.
// A `--plugin-dir` plugin replaces a same-named installed marketplace plugin.
// Under `claude --plugin-dir ./plugin` the running plugin is therefore the checkout's working tree, and the versions match.

const fs = require('node:fs');
const path = require('node:path');
const { RELEASE } = require('../lib/release-version.js');

// The manifest at `file` as a plain object, or null when it cannot be read or parsed as one.
function manifest(file) {
  try {
    const m = JSON.parse(fs.readFileSync(file, 'utf8'));
    return m && typeof m === 'object' && !Array.isArray(m) ? m : null;
  } catch {
    return null;
  }
}

const isRelease = (v) => typeof v === 'string' && RELEASE.test(v);

// The report for this environment, or null when the check stays silent.
function report(env) {
  const root = env.CLAUDE_PLUGIN_ROOT;
  const dir = env.CLAUDE_PROJECT_DIR;
  if (!root || !dir) return null;
  const running = manifest(path.join(root, '.claude-plugin', 'plugin.json'));
  const checkout = manifest(path.join(dir, 'plugin', '.claude-plugin', 'plugin.json'));
  if (!running || !checkout || checkout.name !== 'superdev') return null;
  if (!isRelease(running.version) || !isRelease(checkout.version) || running.version === checkout.version) return null;
  const text =
    `This session runs superdev ${running.version}, and this superdev checkout's plugin is at version ` +
    `${checkout.version}. The two are brought in line by loading the working tree with \`claude --plugin-dir ./plugin\`, ` +
    'by bringing the install up to date with `/superdev:upgrade` then `/reload-plugins`, or by updating the checkout.';
  return {
    systemMessage: text,
    hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text },
  };
}

function main() {
  const out = report(process.env);
  if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
}

if (require.main === module) {
  main();
}
