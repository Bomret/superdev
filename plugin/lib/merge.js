'use strict';

// merge.js: the `merge` verb, the one way a scope's pull request reaches the base branch (ADR 0334, INV-0254). In one call it refuses
// a run that is not at `submitted` or is under a conductor's stop. It refuses a tip `covered-tip.js` reads as uncovered (ADR 0354, INV-0215). It reads the operator's consent for the scope as its last check. It marks
// in the run trace that its script starts (`merging`), and that an exit surely merged nothing (`unmerged`). It runs the pinned-merge script of the base branch's
// (the remote's default branch, `refs/remotes/<remote>/HEAD`, read at the fully qualified `refs/remotes/<remote>/<base>`, so a tag or a local branch of the base's name moves nothing) `docs/agents/code-management.md` `## Merge` section under `sh`, with the pull request number, the tested tip, and the title as
// `$1`, `$2`, and `$3`: data, never text of the script. The `Remote:` name is read from the main work tree's working copy: with one configured remote it can name no other, and with several an edit to the bullet selects among the configured remotes only. Exits: 0 merged; 3 the host refused (the script's exit 3, its stdout the host's
// message); 4 no answer (the script's exit 4, or a run a signal ended); 1 any other failure; 2 refused before the script ran.

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { fail } = require('./refusal.js');
const { takeOption } = require('./options.js');
const { drivePath } = require('./drive-path.js');
const { SESSION_ID_RE } = require('./session-transcript.js');
const { consentKind, conductedBy, conductorHolds } = require('./consent.js');
const { withRunLock } = require('./run-digest.js');
const { checkRun } = require('./run-check.js');
const { appendTrace } = require('./trace-log.js');
const { parseEntries } = require('./steering.js');
const { readLedgerHeader, splitLines, refuseUnderRevision } = require('./ledger.js');
const { readConfigDoc } = require('./config-doc.js');
const { spelledBase } = require('./config.js');
const { parseRemote, shownRemote } = require('./remote.js');
const { judge } = require('./covered-tip.js');
const { remotesFor, baseHome } = require('./remote-ref.js');
const { printable } = require('./printable.js');
const { mainWorkTree } = require('./main-work-tree.js');
const { resolveCommit, localRead, refuseKilled } = require('./git-spawn.js');
const { fenceOpener, fenceCloses, headingLevel, headingKeyOf, readLines } = require('./md-sections.js');

const REFUSED = 2;
const SCRIPT_BOUND_MS = 300000;
const OUTPUT_BOUND = 16 * 1024 * 1024;
const refuse = (msg) => fail(`merge: ${msg}`, { exitCode: REFUSED });
// The script's output holds the host's own text (INV-0216).
const oneLine = (text) => printable(text.replace(/\s+/g, ' ')).trim();

// The text of the first `sh` fence of the document's `## Merge` section, or null where the section or the fence is absent or the
// fence is unterminated. A heading or fence shown inside another fence is no section start or end.
function mergeScript(docText) {
  const lines = readLines(docText);
  let fence = null;
  let inSection = false;
  let body = null;
  for (const line of lines) {
    if (fence !== null) {
      if (!fenceCloses(line, fence)) {
        if (body !== null) body.push(line);
        continue;
      }
      fence = null;
      if (body !== null) return body.join('\n');
      continue;
    }
    const opener = fenceOpener(line);
    if (opener !== null) {
      fence = opener;
      if (inSection && body === null && line.trim().slice(opener.length).trim() === 'sh') body = [];
      continue;
    }
    if (headingLevel(line) > 0 && headingLevel(line) <= 2) inSection = headingKeyOf(line) === '## Merge';
  }
  return null;
}

// The default branch of `remote` as the remote-tracking `refs/remotes/<remote>/HEAD` names it, the one source of the base branch a
// scope tip and an edited working copy cannot move; null where the ref is absent or points outside the remote.
function remoteDefaultBranch(main, remote) {
  const read = localRead(['symbolic-ref', '--quiet', `refs/remotes/${remote}/HEAD`], main);
  refuseKilled('symbolic-ref', read);
  const prefix = `refs/remotes/${remote}/`;
  const ref = read.status === 0 ? read.stdout.trim() : '';
  return ref.startsWith(prefix) && ref.length > prefix.length ? ref.slice(prefix.length) : null;
}

// Whether the steering file `SUPERDEV_STEER_FILE` names holds a stop entry: a conductor's stop is in force.
function stopInForce() {
  const given = process.env.SUPERDEV_STEER_FILE;
  if (!given) return false;
  try {
    const entries = parseEntries(fs.readFileSync(path.resolve(drivePath(given)), 'utf8'));
    return entries !== null && entries.some((e) => e.kind === 'stop');
  } catch {
    return false;
  }
}

// `merge --root <run-root> --session <uuid> --sha <tested-tip> --title-file <path> [--unattended]`. `--unattended` reads no quoted consent (ADR 0345).
function verbMerge(cwd, root, args) {
  const unattended = args.includes('--unattended');
  if (unattended) args.splice(args.indexOf('--unattended'), 1);
  const session = takeOption(args, '--session', 'merge: ');
  const sha = takeOption(args, '--sha', 'merge: ');
  const titleFile = takeOption(args, '--title-file', 'merge: ');
  if (args.length) refuse(`unrecognized argument "${args[0]}"`);
  if (session === undefined || !SESSION_ID_RE.test(session)) refuse('--session needs the main session\'s id');
  if (sha === undefined || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(sha)) refuse('--sha needs the tested tip as a full commit');
  if (titleFile === undefined) refuse('--title-file needs the path of the pull request title');
  const scope = path.basename(root);

  if (stopInForce()) refuse(`a conductor's stop is in force for scope ${scope}; nothing merged`);

  let ledger;
  try { ledger = fs.readFileSync(path.join(root, 'ledger.md'), 'utf8'); } catch { refuse(`${root} holds no readable ledger`); }
  refuseUnderRevision(splitLines(ledger), 'merge', { exitCode: REFUSED });
  const stage = readLedgerHeader(ledger, 'Stage');
  if (stage !== 'submitted') refuse(`scope ${scope} is at stage ${stage || 'none'}, and a pull request merges only at submitted; nothing merged`);
  const branch = readLedgerHeader(ledger, 'Branch');
  const pr = /^#?(\d+)$/.exec(readLedgerHeader(ledger, 'PR') || '');
  if (!branch) refuse('the ledger names no scope branch');
  if (!pr) refuse('the ledger records no pull request (**PR:**)');

  const main = mainWorkTree(cwd);
  if (main === null) refuse(`${cwd} is no git repository`);
  // Fully qualified: a tag of the branch's name would win the short name.
  const tip = resolveCommit(`refs/heads/${branch}`, main);
  if (tip === null) refuse(`scope branch ${branch} resolves to no commit`);
  if (tip !== sha) refuse(`--sha ${sha} is not the local tip of ${branch} (${tip}); nothing merged`);

  const remote = parseRemote(readConfigDoc(main, 'code-management.md', undefined, 'merge'));
  if (!remote) refuse('docs/agents/code-management.md names no remote');
  const base = remoteDefaultBranch(main, remote);
  // A remote may be a URL that holds a login, so a message names it through `shownRemote`.
  const shown = shownRemote(remote);
  if (!base) refuse(`remote ${shown} names no default branch (refs/remotes/${shown}/HEAD); nothing merged. Resolve it with git remote set-head ${shown} --auto`);
  const landedDoc = readConfigDoc(main, 'code-management.md', `refs/remotes/${remote}/${base}`, 'merge') || '';
  const script = mergeScript(landedDoc);
  if (!script || !script.trim()) {
    refuse(`docs/agents/code-management.md at refs/remotes/${shown}/${base} holds no merge script in its \`## Merge\` section; nothing merged. The script must reach ${shown}/${base}: re-run /superdev:setup, which offers the seed's script as a seed gap, commit its change, merge it into ${base} by hand, then run /superdev:ship ${scope} again`);
  }

  let title;
  try { title = fs.readFileSync(path.resolve(cwd, drivePath(titleFile)), 'utf8').replace(/\r?\n$/, ''); } catch { refuse(`--title-file "${titleFile}" cannot be read`); }
  if (title.includes('\0')) refuse('the title holds a NUL byte');

  // The commit judged is the one the script is pinned to, so a branch that moves meanwhile lands nothing unjudged. No consent kind passes this.
  // The base ref comes from the landed document's `Base branch:` value, an absent one reading as `main`, so neither the scope tip nor an edited
  // working copy chooses which merges count as merges of base. Ship's covered-tip gate reads the working copy's value, so the two refs differ only
  // while a changed value has not landed. A value with another configured remote's prefix names that remote's tracking ref.
  const named = spelledBase(landedDoc) || 'main';
  let home;
  try {
    home = baseHome(named, remote, remotesFor(main, named, 'merge'));
  } catch (e) {
    if (!e.noVerdict && !e.isRefusal) throw e;
    refuse(`${e.message}; nothing merged`);
  }
  const coverage = judge(main, root, { sha }, `refs/remotes/${home.remote}/${home.name}`);
  if (!coverage.covered) {
    const why = coverage.commits.length ? 'holds commits no scope review or doc pass covered' : `reads uncovered (${coverage.reason})`;
    refuse([`the tip ${sha} of ${branch} ${why}; nothing merged. Run /superdev:review ${scope}`, ...coverage.commits].join('\n'));
  }

  // The consent read and the mark that the script starts share one hold of the run lock, which a withdrawal takes too. A withdrawal that lands
  // before the read makes this refuse. One that lands after the mark says that the merge may have landed.
  withRunLock(root, () => {
    const kind = consentKind(cwd, root, session, { quoted: !unattended });
    if (kind === 'none') {
      refuse(`no recorded consent for scope ${scope}; nothing merged. Give consent with /superdev:ship ${scope}`);
    }
    // Residual (INV-0221): this judges the kind alone. That the yes is one no earlier ship step used rests on the ship step's `consent --conducted` read.
    if (kind !== 'yes' && (conductedBy(root, session) || (kind === 'quoted' && conductorHolds(root)))) {
      refuse(`a conducted run merges only on the operator's relayed yes to its ship question, and scope ${scope} reads ${kind}; nothing merged`);
    }
    // The digest check reseals an edited trace, so it follows the consent read, which gives an edited trace no consent.
    checkRun(root);
    if (!appendTrace(root, { kind: 'consent', op: 'merging' })) refuse('the run trace cannot be written; nothing merged');
  });
  const unmerged = () => appendTrace(root, { kind: 'consent', op: 'unmerged' });

  const ran = spawnSync('sh', ['-c', script, 'sh', pr[1], sha, title], {
    cwd: main, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: SCRIPT_BOUND_MS, maxBuffer: OUTPUT_BOUND, killSignal: 'SIGKILL', windowsHide: true,
  });
  // A child that started and was ended (timeout, output past the bound) carries no verdict: it reads as no answer below.
  if (ran.error && !ran.pid) {
    unmerged();
    fail(`merge: failed: the script could not start (${ran.error.code || ran.error.message})`, { exitCode: 1 });
  }
  const said = oneLine(ran.stdout || '');
  const err = oneLine(ran.stderr || '');
  if (ran.status === 0) {
    console.log(`merge: merged #${pr[1]} at ${sha}`);
    return;
  }
  if (ran.status === 3) {
    unmerged();
    fail(`merge: host-refused #${pr[1]}: ${said || err || 'no message'}`, { exitCode: 3 });
  }
  if (ran.status === null || ran.status === 4) fail(`merge: no-answer for #${pr[1]}: the host did not answer; read the pull request's merged state${said ? ` (${said})` : ''}`, { exitCode: 4 });
  fail(`merge: failed #${pr[1]}: the script exited ${ran.status}${said || err ? `: ${said || err}` : ''}`, { exitCode: 1 });
}

module.exports = { verbMerge };
