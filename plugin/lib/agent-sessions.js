'use strict';

// agent-sessions.js: the reader of `claude agents --json`, Claude Code's list of live sessions (docs/known-issues.md), shared by
// `conduct alive` (lib/conduct-record.js), the run lock's liveness rule (lib/run-lock.js, INV-0244), and the after-step check's
// session clause (lib/after-step-check.js, INV-0256).

const { spawnSync } = require('child_process');

// The bound on one `claude agents --json` call; a call past it is killed and reaped and reads as unreadable.
const LIST_TIMEOUT_MS = 5000;

// `{ ids, names, cwds, statuses }`, the session ids of one `claude agents --json` output lowercased, a map from each id to its row's `name` (a row
// with no string `name` has no entry), and the same kind of map for its `cwd` and for its `status`, or `{ error }`
// holding `unreadable <reason>` where the output is no list of rows that each carry a `sessionId`. An empty list is readable and holds no ids.
function agentSessions(stdin) {
  if (!stdin.trim()) return { error: 'unreadable empty input' };
  let rows;
  try { rows = JSON.parse(stdin); } catch { return { error: 'unreadable input is not JSON' }; }
  if (!Array.isArray(rows)) return { error: 'unreadable input is not a JSON array' };
  if (rows.some((r) => !r || typeof r !== 'object' || typeof r.sessionId !== 'string')) return { error: 'unreadable a row has no sessionId' };
  const names = new Map();
  const cwds = new Map();
  const statuses = new Map();
  for (const r of rows) {
    if (typeof r.name === 'string' && r.name) names.set(r.sessionId.toLowerCase(), r.name);
    if (typeof r.cwd === 'string' && r.cwd) cwds.set(r.sessionId.toLowerCase(), r.cwd);
    if (typeof r.status === 'string' && r.status) statuses.set(r.sessionId.toLowerCase(), r.status);
  }
  return { ids: new Set(rows.map((r) => r.sessionId.toLowerCase())), names, cwds, statuses };
}

// Runs `claude agents --json` once, bounded, and returns `agentSessions` of its output, or `{ error }` where `claude` is missing, cannot
// start, ends on the bound or a signal, or exits non-zero.
function listAgentSessions() {
  const r = spawnSync('claude', ['agents', '--json'], {
    encoding: 'utf8', timeout: LIST_TIMEOUT_MS, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
  });
  if (r.error) return { error: `unreadable ${r.error.code || r.error.message}` };
  if (r.signal || r.status !== 0) return { error: 'unreadable the call failed' };
  return agentSessions(r.stdout);
}

module.exports = { agentSessions, listAgentSessions };
