#!/usr/bin/env node
'use strict';

// publish-kb.js: the backend-independent half of publishing a repo's staged knowledge-base pages
// (ADR 0069). Carries `action: upsert`, `action: delete`, and `action: patch` end to end.
// `action: patch` merges one aggregate-page section by heading, via `lib/md-sections.js`'s `merge()`
// (ADR 0027): the live body comes from `read`, never from `find`, and a backend declaring no
// `read` template leaves every `patch` page staged instead.
//
// This file is the CLI: it reads the arguments, wires the `lib/kb-*.js` modules together, and prints
// the report. The staging root, the backend configuration, the staged page, the template runner,
// the per-file application, the parent-link edit, the publish gate, the read entry, and the
// report each live in their own module there.
//
// `--read <title>` is a read-only entry point (ADR 0094, INV-0091): see `lib/kb-read.js`. A staged
// `upsert` may carry the hash it was built from as a `live-hash` frontmatter key; before an upsert
// replaces an existing page, that recorded hash is checked against the live page, and the upsert is
// refused (staying staged, with the refusal reported per page) when it differs or is absent — unless
// the staged file instead carries a `created-by-publish` marker (ADR 0094, ADR 0130), written just
// before this same run sent it as a `create`: a page found existing under that marker is this run's
// own create landing, and is sent as an `update` with no live-hash check. A recorded `live-hash`
// always wins over the marker: the marker only ever substitutes for a live-hash that was never
// recorded, never overrides one that was.
//
// After the ledger gate and before any backend call, `lib/kb-staleness.js` counts the base commits past the scope's Merge
// stamp and stops the run, with every page kept, on any such commit or on a comparison it cannot make; `--allow-stale`
// lifts that stop (ADR 0302, INV-0219).
//
// `--help` / `-h` prints the usage and exits 0, reading no repository and calling no backend, except as the
// value of `--read` or `--scope`, where it is data. The argument after `--read` or `--scope` is always that flag's
// value, another flag's name included, so `--scope --read` selects the scope `--read`. Any other argument it does
// not take, or a flag missing its value, refuses with the usage before the repository is read.

const fs = require('fs');
const path = require('path');
const { fail, readPresent } = require('../lib/refusal.js');
const { resolveMainCheckout, listPendingScopes, resolveScope } = require('../lib/kb-staging.js');
const { parseCommandsTemplates, classifyBackend, liveTemplates } = require('../lib/kb-backend-config.js');
const { parseStagedPage } = require('../lib/kb-staged-page.js');
const { hashBody, timeoutMs, runFind } = require('../lib/kb-backend.js');
const { processStagedFiles } = require('../lib/kb-apply.js');
const { addParentLink, removeParentLink } = require('../lib/kb-parent-link.js');
const { checkGate } = require('../lib/kb-gate.js');
const { printableLines } = require('../lib/printable.js');
const { runReadEntry } = require('../lib/kb-read.js');
const { renderReport } = require('../lib/kb-report.js');
const { removeStampIfEmptied } = require('../lib/kb-merge-stamp.js');
const { checkStaleness } = require('../lib/kb-staleness.js');

// --- CLI ---------------------------------------------------------------------------------------

const USAGE = [
  'usage: node publish-kb.js [--scope <slug>] [--allow-unmerged] [--allow-stale]',
  '       node publish-kb.js --read <title>',
  '  (no flag)          publishes the staged pages of the one pending scope to the configured backend',
  '  --scope <slug>     publishes that pending scope; needed when more than one scope is pending',
  '  --allow-unmerged   publishes a scope whose ledger does not record it as shipped or closed',
  '  --allow-stale      publishes a scope whose merge stamp the base has moved past, or that cannot be compared with the base',
  '  --read <title>     prints {"title","exists","body","hash"} for one live page; writes nothing',
  '                     exits 3 when the configuration in docs/agents/knowledge-base.md caused the refusal (fix it with',
  '                     /superdev:setup), and 1 for any other refusal (a missing credential, no reach, a timeout)',
  '  --help, -h         this text; reads and publishes nothing',
].join('\n');

// `--help` / `-h` asks for usage unless it is the value of `--read` or `--scope`.
function asksForHelp(argv) {
  return argv.some((a, i) => (a === '--help' || a === '-h') && argv[i - 1] !== '--read' && argv[i - 1] !== '--scope');
}

function run(argv, cwd) {
  if (asksForHelp(argv)) {
    console.log(USAGE);
    return;
  }
  // Every argument is a known flag or the value of one; anything else refuses before the repository is read.
  // The first `--read` and the first `--scope` win on a repeat.
  let read = null;
  let scope = null;
  let allowUnmerged = false;
  let allowStale = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--read' || a === '--scope') {
      const value = argv[++i];
      if (!value) fail(`${a} needs ${a === '--read' ? 'a title' : 'a value'}\n${USAGE}`);
      if (a === '--read') read ??= value;
      else scope ??= value;
    } else if (a === '--allow-unmerged') allowUnmerged = true;
    else if (a === '--allow-stale') allowStale = true;
    else fail(`unrecognized argument "${a}"\n${USAGE}`);
  }
  if (read !== null) return runReadEntry(cwd, read);

  const mainCheckout = resolveMainCheckout(cwd);
  const stagingRoot = path.join(mainCheckout, '.superdev', 'kb-pending');
  const pending = listPendingScopes(stagingRoot);
  const resolvedScope = resolveScope(pending, scope, stagingRoot);

  const docPath = path.join(mainCheckout, 'docs', 'agents', 'knowledge-base.md');
  const docText = readPresent(docPath, 'utf8');
  // A configuration refusal names its cause only; on a publish run it also says what the run kept.
  const kept = (read) => {
    try {
      return read();
    } catch (e) {
      if (e.isRefusal && e.configRefusal) e.message += ' — nothing published, every staged page kept';
      throw e;
    }
  };
  const backend = kept(() => classifyBackend(docText));
  if (backend.kind === 'local' || backend.kind === 'none') fail(backend.reason);
  if (backend.kind === 'unconfigured') {
    fail(
      `docs/agents/knowledge-base.md carries no "## Commands" section — run /superdev:setup to configure the backend`,
    );
  }

  const templates = kept(() => liveTemplates(backend.templates, cwd));

  let unmerged = false;
  const gate = checkGate(mainCheckout, resolvedScope);
  if (!gate.ok) {
    if (!gate.overridable) fail(`${gate.message} — nothing published`);
    if (!allowUnmerged) fail(`${gate.message} — nothing published (pass --allow-unmerged to publish anyway)`);
    unmerged = true;
  }

  const scopeDir = path.join(stagingRoot, resolvedScope);
  if (!allowStale) {
    const stop = checkStaleness(mainCheckout, scopeDir);
    if (stop) fail(`${stop}\nnothing published, every page kept (pass --allow-stale to publish anyway)`);
  }
  const files = fs.readdirSync(scopeDir)
    .filter((f) => f.endsWith('.md'))
    .sort();
  const results = processStagedFiles(
    files.map((f) => path.join(scopeDir, f)),
    templates,
  );

  removeStampIfEmptied(scopeDir);
  try {
    if (fs.readdirSync(scopeDir).length === 0) fs.rmdirSync(scopeDir);
  } catch {
    // non-empty (a left-staged file, or a stray non-.md file) — leave it
  }

  console.log(renderReport(resolvedScope, backend.kind, results, unmerged));
}

function main() {
  try {
    run(process.argv.slice(2), process.cwd());
  } catch (e) {
    if (!e.isRefusal) throw e;
    process.stderr.write(`publish-kb: ${printableLines(e.message)}\n`);
    process.exit(e.exitStatus ?? 1);
  }
}

module.exports = {
  resolveMainCheckout,
  classifyBackend,
  parseCommandsTemplates,
  parseStagedPage,
  runFind,
  addParentLink,
  removeParentLink,
  timeoutMs,
  hashBody,
  run,
};

if (require.main === module) main();
