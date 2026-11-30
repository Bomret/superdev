#!/usr/bin/env node
'use strict';

// checkout-version-check: SessionStart notice when the session's project is a superdev checkout whose plugin version
// differs from the version of the superdev the session is running.
// Reads the running version from $CLAUDE_PLUGIN_ROOT/.claude-plugin/plugin.json, and the checkout's `name` and
// `version` from $CLAUDE_PROJECT_DIR/plugin/.claude-plugin/plugin.json. It reports only when both variables are set
// and non-empty, both manifests parse as JSON objects, the checkout's `name` is exactly `superdev`, both versions are
// strings of the shape major.minor.patch, each segment 1-9 digits (update-check's RELEASE bar), and the two differ, in
// either direction. A report is one JSON object on stdout: `systemMessage` for the operator and
// `hookSpecificOutput.additionalContext` for the model, each naming both versions and the remedies as information.
// Every other case prints nothing. It always exits 0, makes no network request, writes no file, spawns no process,
// and requires only Node built-ins.
// Platform facts (code.claude.com/docs/en/hooks.md, plugins-reference.md, plugins/loading.md, checked 2026-11-30):
// a plugin hook's process receives CLAUDE_PROJECT_DIR and CLAUDE_PLUGIN_ROOT; a hook's `systemMessage` is shown to
// the user, and a SessionStart hook's `additionalContext` is added to Claude's context; a `--plugin-dir` plugin
// replaces a same-named installed marketplace plugin, so under `claude --plugin-dir ./plugin` the running plugin is
// the checkout's working tree and the versions match.

const fs = require('node:fs');
const path = require('node:path');

const RELEASE = /^\d{1,9}\.\d{1,9}\.\d{1,9}$/;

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
  process.exitCode = 0;
}

if (require.main === module) {
  main();
}
