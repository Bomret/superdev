'use strict';

// session-transcript.js: the session id form, and the path of a Claude Code session's transcript found by its id, read-only (ADR 0318).

const fs = require('fs');
const os = require('os');
const path = require('path');

// The form of a Claude Code session id; a value outside it reaches no path.
const SESSION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The operator's Claude Code configuration directory: CLAUDE_CONFIG_DIR where set, else `.claude` under the home directory.
function configDir() {
  return process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
}

// Every `<config>/projects/<dir>/<id>.jsonl`, as absolute paths, empty where the id is outside the form or no project holds it.
// It lists directories and stats files, and opens nothing.
function findTranscripts(id) {
  if (typeof id !== 'string' || !SESSION_ID_RE.test(id)) return [];
  const projects = path.join(configDir(), 'projects');
  let dirs = [];
  try { dirs = fs.readdirSync(projects, { withFileTypes: true }); } catch { return []; }
  return dirs.filter((d) => d.isDirectory()).map((d) => path.join(projects, d.name, `${id.toLowerCase()}.jsonl`))
    .filter((file) => { try { return fs.statSync(file).isFile(); } catch { return false; } });
}

// The first of them, or null.
const findTranscript = (id) => findTranscripts(id)[0] || null;

module.exports = { SESSION_ID_RE, findTranscript, findTranscripts, configDir };
