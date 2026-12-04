'use strict';

// kb-read.js: the read-only `--read <title>` entry, which finds and reads one page and prints its
// body and hash, writing nothing and moving no staged file.
//
// `--read <title>` is a read-only entry point (ADR 0094, INV-0091): `find` then `read`, under the
// same time bound as every other call. It prints `{"title","exists","body","hash"}` on stdout, where
// `hash` is the sha256 of `read`'s stdout normalised for CRLF and a trailing newline, so two reads
// of an unchanged page agree.
//
// A refusal caused by the configuration document (a configured backend with no `## Commands` section or no
// `### read` subsection, a command still naming `SUPERDEV_KB_` variables, an unrecognized setting value, an
// open fenced block) exits with `CONFIG_EXIT_STATUS`. Every other refusal exits 1, so the doc pass tells a
// configuration the operator fixes with `/superdev:setup` from a missing credential, an unreachable host, or a timeout.

const path = require('path');
const { fail, readPresent } = require('./refusal.js');
const { resolveMainCheckout } = require('./kb-staging.js');
const { classifyBackend, liveTemplates } = require('./kb-backend-config.js');
const { runFind, runVerb, spawnFailure, exited, hashBody } = require('./kb-backend.js');

const CONFIG_EXIT_STATUS = 3;

// A read-only invocation for one page title: `find` then `read`, under the same bound as every
// other backend call. Writes nothing to the backend and moves no staged file. A page `find` does
// not find reads as not existing, and that is a success (exit 0), not a refusal.
function readPage(title, templates) {
  if (!templates.read) return { ok: false, reason: 'no read command configured', configRefusal: true };
  const found = runFind(title, templates);
  if (found.verdict === 'unknown') return { ok: false, reason: found.reason, timedOut: found.timedOut };
  if (found.verdict === 'absent') return { ok: true, exists: false };
  const res = runVerb(templates, 'read', { title, found: found.fields });
  if (res.error) return { ok: false, ...spawnFailure('read', res) };
  if (res.status !== 0) return { ok: false, reason: exited('read', res) };
  if (!res.stdout) return { ok: false, reason: 'read returned an empty body' };
  return { ok: true, exists: true, body: res.stdout, hash: hashBody(res.stdout) };
}

// Resolves the backend the same way `run()` does, then runs the read entry and prints its JSON
// report on stdout. Refuses (via `fail`, caught by `main()`) the same way `run()`'s own backend
// resolution does, plus every reason `readPage` names.
function runReadEntry(cwd, title) {
  try {
    readEntry(cwd, title);
  } catch (e) {
    if (e.isRefusal && e.configRefusal) e.exitStatus = CONFIG_EXIT_STATUS;
    throw e;
  }
}

function readEntry(cwd, title) {
  const mainCheckout = resolveMainCheckout(cwd);
  const docPath = path.join(mainCheckout, 'docs', 'agents', 'knowledge-base.md');
  const docText = readPresent(docPath, 'utf8');
  const backend = classifyBackend(docText);
  if (backend.kind === 'local' || backend.kind === 'none') fail(backend.reason);
  if (backend.kind === 'unconfigured') {
    fail(
      `docs/agents/knowledge-base.md carries no "## Commands" section — run /superdev:setup to configure the backend`,
      { configRefusal: true },
    );
  }
  const result = readPage(title, liveTemplates(backend.templates, cwd));
  if (!result.ok) fail(result.reason, result.configRefusal ? { configRefusal: true } : undefined);
  const out = result.exists
    ? { title, exists: true, body: result.body, hash: result.hash }
    : { title, exists: false, body: null, hash: null };
  console.log(JSON.stringify(out));
}

module.exports = { runReadEntry };
