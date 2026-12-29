'use strict';

// after-step-check.js: the `check baseline` and `check after` verbs (INV-0256, ADR 0334). The baseline records the main checkout's
// HEAD, status, `.git/config`, `.git/hooks/`, refs, and worktree list, with the run roots live at that moment, under the run
// root keyed to a dispatch id. The check consumes it and reports each difference no live run's own work explains as one
// `**Degraded:**` bullet, and the chain goes on. A tag added since the baseline is no difference: a fetch auto-follows tags. A baseline that is missing, or a git call that fails or outlasts its bound,
// reads `not checked <reason>`, never clean (INV-0009).
// Each difference reads as observed during the dispatch, never as the dispatched step's act, and carries one session clause per
// check: the other live Claude Code sessions whose working directory lies in a worktree of the repository, read through
// `claude agents --json` at the baseline and at the check, or the moment whose listing could not be read.
// The run state publishes a bullet and the pull request body copies it, so a bullet names no superdev path or script (INV-0269).
// A session name holding `superdev` is recorded as `another session`. The terminal prints each bullet's line with the exact
// path and session name where the bullet words them, as `verbDegraded` stores a placeholder for a local path (INV-0276).

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { localRead, listWorktrees } = require('./git-spawn.js');
const { branchName } = require('./remote-ref.js');
const { fail } = require('./refusal.js');
const { mainWorkTree } = require('./main-work-tree.js');
const { scanRunRoots } = require('./run-roots.js');
const { writeFileAtomic } = require('./atomic-write.js');
const { readLines, getHeader } = require('./ledger.js');
const { verbDegraded } = require('./ledger-records.js');
const { listAgentSessions } = require('./agent-sessions.js');
const { SESSION_ID_RE } = require('./session-transcript.js');
const { drivePath } = require('./drive-path.js');
const { visible } = require('./printable.js');

const BASELINE_DIR = 'after-step';
const SCOPE_JS = path.join(__dirname, '..', 'scripts', 'scope.js');

class NotChecked extends Error {}

const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');

// One line: every control character, the newline included, as an escape, so a path or ref name never splits a bullet.
function oneLine(text) {
  return String(text).replace(/[\u0000-\u001f\u007f]/g, (c) => {
    if (c === '\n') return '\\n';
    if (c === '\r') return '\\r';
    if (c === '\t') return '\\t';
    return '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0');
  });
}

// The stdout of a git call that must answer, as a string; a call that failed or that a signal ended (its bound's kill included) is not checked.
function git(cwd, args, okStatuses = [0]) {
  const r = localRead(args, cwd);
  const verb = args.find((a) => !a.startsWith('-') && a !== 'core.quotepath=false');
  if (r.signal != null) throw new NotChecked(`git ${verb} was ended by signal ${r.signal}`);
  if (r.error) throw new NotChecked(`git ${verb} could not run (${r.error.code || r.error.message})`);
  if (!okStatuses.includes(r.status)) throw new NotChecked(`git ${verb} exited with status ${r.status}`);
  return { status: r.status, out: r.stdout };
}

// A path as one spelling (ADR 0150): the resolved real path, no trailing slash, `/`-separated for the comparison.
function canon(p) {
  let abs = path.resolve(p);
  try { abs = fs.realpathSync(abs); } catch { /* a removed path keeps its resolved spelling */ }
  return abs.split(path.sep).join('/');
}

// The run roots live now: each `.superdev/scopes/<slug>/` holding a ledger, with its scope branch.
function liveRuns(main) {
  const { scopesDir, names } = scanRunRoots(main);
  return names.map((slug) => {
    const root = path.join(scopesDir, slug);
    let branch = '';
    try { branch = getHeader(readLines(root), 'Branch') || ''; } catch { /* a ledger that cannot be read names no branch */ }
    return { slug, root: canon(root), branch };
  });
}

// `.git/config` as `{ header: hash }`, one entry per section, the text before the first section under ''.
function configSections(gitDir) {
  const text = fs.readFileSync(path.join(gitDir, 'config'), 'utf8');
  const sections = new Map();
  let header = '';
  let body = [];
  const flush = () => { sections.set(header, sha((sections.get(header) || '') + body.filter((l) => l.trim()).join('\n'))); };
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*\[/.test(line)) { flush(); header = line.replace(/\s*[#;].*$/, '').replace(/\s+/g, ' ').trim(); body = []; } else body.push(line);
  }
  flush();
  return Object.fromEntries(sections);
}

// The files under `.git/hooks/` as `{ relative path: hash }`; no such directory holds none.
function hookFiles(gitDir) {
  const out = {};
  const walk = (dir, rel) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return; throw e; }
    for (const d of entries) {
      const r = rel ? `${rel}/${d.name}` : d.name;
      if (d.isDirectory()) walk(path.join(dir, d.name), r);
      else out[r] = sha(d.isSymbolicLink() ? 'link:' + fs.readlinkSync(path.join(dir, d.name)) : fs.readFileSync(path.join(dir, d.name)));
    }
  };
  walk(path.join(gitDir, 'hooks'), '');
  return out;
}

// The main checkout's state as one JSON-able object. Throws `NotChecked` where a read cannot answer.
function collect(main) {
  const gitDirOut = git(main, ['rev-parse', '--git-common-dir']).out.trim();
  const gitDir = path.resolve(main, gitDirOut);
  const sym = git(main, ['symbolic-ref', '-q', 'HEAD'], [0, 1]);
  const oid = git(main, ['rev-parse', '--verify', '-q', 'HEAD'], [0, 1]).out.trim();
  const statusEntries = git(main, ['--no-optional-locks', 'status', '--porcelain', '-z']).out.split('\0')
    .filter((e) => e && !/^.. \.superdev(\/|$)/.test(e));
  const refs = {};
  for (const line of git(main, ['for-each-ref', '--format=%(objectname) %(refname)']).out.split('\n')) {
    const at = line.indexOf(' ');
    if (at > 0) refs[line.slice(at + 1)] = line.slice(0, at);
  }
  const wt = listWorktrees(main);
  if (wt.failure) throw new NotChecked(wt.failure);
  let config;
  let hooks;
  try {
    config = configSections(gitDir);
    hooks = hookFiles(gitDir);
  } catch (e) {
    throw new NotChecked(`the git directory could not be read (${e.code || e.message})`);
  }
  return {
    head: { ref: sym.status === 0 ? sym.out.trim() : null, oid },
    status: sha(statusEntries.sort().join('\0')),
    config,
    hooks,
    refs,
    worktrees: wt.trees.map((t) => ({ path: canon(t.path), branch: t.branch, detached: t.detached })),
  };
}

function baselinePath(root, dispatch) {
  return path.join(root, BASELINE_DIR, `${dispatch}.json`);
}

function checkedDispatch(dispatch) {
  if (!dispatch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(dispatch)) fail(`check: --dispatch needs an id of letters, digits, ".", "_" and "-", not "${dispatch === undefined ? '' : oneLine(dispatch)}"`);
  return dispatch;
}

function checkedSession(session) {
  if (!session || !SESSION_ID_RE.test(session)) fail(`check: --session needs the main session's id, not "${session === undefined ? '' : oneLine(session)}"`);
  return session;
}

const underRoot = (p, rootCanon) => p === rootCanon || p.startsWith(rootCanon + '/');

// Whether a canonical path lies in superdev's local records, which a bullet words instead of naming.
const inRunRecords = (p) => p.split('/').includes('.superdev');

// A worktree change as `[recorded, printed]`. Both name the path, except that for a worktree in the local records the bullet
// records its branch instead (null: detached; omitted: neither), and only the terminal prints the path.
function worktreeChange(p, change, branch) {
  const printed = `worktree ${p} ${change}`;
  if (!inRunRecords(p)) return [printed, printed];
  const state = branch === undefined ? '' : branch ? ` on branch ${branch}` : ' with a detached HEAD';
  return [`worktree in the local run records${state} ${change}`, printed];
}

// The other live sessions working in one of `worktrees` (canonical paths), read once: `{ named: [{ id, name, cwd }] }`, `cwd` null
// where the row gives none, or `{ error }` where the listing is unreadable or names no row for `session` (INV-0009).
function readSessions(session, worktrees) {
  const list = listAgentSessions();
  if (list.error) return { error: `claude agents --json ${list.error}` };
  const own = session.toLowerCase();
  if (!list.ids.has(own)) return { error: `claude agents --json does not list session ${own}` };
  const named = [];
  for (const id of list.ids) {
    if (id === own) continue;
    const raw = list.cwds.get(id);
    const cwd = raw === undefined ? null : canon(drivePath(raw));
    if (cwd !== null && !worktrees.some((t) => underRoot(cwd, t.path))) continue;
    named.push({ id, name: list.names.get(id) || id, cwd });
  }
  return { named };
}

// A value inside a code span: one line, with no backtick to close the span early.
const span = (v) => '`' + oneLine(v).replace(/`/g, "'") + '`';

// The session clause of one check, from the baseline's read and the check's. The bullet's form words a name holding `superdev`
// and a directory in the local records; the `printed` form gives both exactly.
function sessionClause(atBase, atCheck, printed = false) {
  const byId = new Map();
  for (const read of [atBase, atCheck]) for (const s of read.named || []) byId.set(s.id, s);
  const parts = [];
  if (byId.size) {
    const list = [...byId.keys()].sort().map((id) => byId.get(id))
      .map((s) => {
        const name = !printed && /superdev/i.test(s.name) ? 'another session' : span(s.name);
        const where = s.cwd === null ? 'an unknown directory' : !printed && inRunRecords(s.cwd) ? 'a directory of the local run records' : span(s.cwd);
        return `${name} in ${where}`;
      });
    parts.push(`other sessions live in this repository: ${list.join(', ')}`);
  }
  else if (!atBase.error !== !atCheck.error) parts.push(`no other session live at the ${atBase.error ? 'check' : 'baseline'}`);
  if (atBase.error) parts.push(`other sessions not read at the baseline: ${oneLine(atBase.error)}`);
  if (atCheck.error) parts.push(`other sessions not read at the check: ${oneLine(atCheck.error)}`);
  return parts.length ? parts.join('; ') : 'no other session live in this repository';
}

function mainOf(root) {
  const main = mainWorkTree(root);
  if (main === null) throw new NotChecked("the run's local record is inside no git repository");
  return main;
}

// `check baseline`: records the state keyed to the dispatch id. Always exits 0 once its arguments are valid: a state that could
// not be read is recorded as such, and the check then reads `not checked`.
function verbBaseline(root, dispatch, session) {
  checkedDispatch(dispatch);
  checkedSession(session);
  let record;
  try {
    const main = mainOf(root);
    const state = collect(main);
    record = { v: 1, dispatch, main: canon(main), ...state, runs: liveRuns(main), sessions: readSessions(session, state.worktrees) };
  } catch (e) {
    if (!(e instanceof NotChecked)) throw e;
    record = { v: 1, dispatch, failed: e.message };
  }
  fs.mkdirSync(path.join(root, BASELINE_DIR), { recursive: true });
  writeFileAtomic(baselinePath(root, dispatch), JSON.stringify(record) + '\n');
  console.log(record.failed ? `not checked ${visible(oneLine(record.failed))}` : `baseline recorded ${dispatch}`);
}

// The base branch's name: `scope.js config base`, absent reading as `main`. The verb takes off the prefix of the configured remote
// alone, so any remote's prefix goes here, where the document names no remote. A read that fails is not checked.
function baseBranchOf(main) {
  const r = spawnSync(process.execPath, [SCOPE_JS, 'config', 'base'], { cwd: main, encoding: 'utf8', timeout: 60000, killSignal: 'SIGKILL' });
  if (r.signal != null) throw new NotChecked(`the base branch could not be read (the lookup was ended by signal ${r.signal})`);
  if (r.error) throw new NotChecked(`the base branch could not be read (the lookup could not run: ${r.error.code || r.error.message})`);
  if (r.status !== 0) throw new NotChecked(`the base branch could not be read (the lookup exited with status ${r.status})`);
  const v = r.stdout.trim();
  return v === 'absent' || v === '' ? 'main' : branchName(v, git(main, ['remote']).out.split('\n').filter(Boolean));
}

// The differences between the baseline and the state now, one string each, or `[recorded, printed]` for a worktree.
function differences(base, now, runs, ownBranch, main, baseBranch) {
  const found = [];
  // `integration/<scope>` is the run's own too: a handover pushes it and writes its upstream section (ADR 0354).
  const ownedBranch = (b) => runs.some((r) => b && (b === r.branch || b === `integration/${r.slug}` || b.startsWith(`slice/${r.slug}/`)));
  const ownedRef = (ref) => ref.startsWith('refs/heads/') && ownedBranch(ref.slice('refs/heads/'.length));
  const exemptRef = (ref) => ref.startsWith('refs/remotes/') || ownedRef(ref);
  const short = (o) => o.slice(0, 7);

  // The own merge: the new tip holds this run's scope tip, or has its tree, or is the fetched remote base.
  const scopeTip = ownBranch ? now.refs[`refs/heads/${ownBranch}`] : undefined;
  const ownMerge = (ref, oid) => {
    if (ref !== `refs/heads/${baseBranch}`) return false;
    const name = ref.slice('refs/heads/'.length);
    for (const [r, o] of Object.entries(now.refs)) if (r.startsWith('refs/remotes/') && r.split('/').slice(3).join('/') === name && o === oid) return true;
    if (!scopeTip) return false;
    if (git(main, ['merge-base', '--is-ancestor', scopeTip, base.refs[ref]], [0, 1]).status === 0) return false;
    if (git(main, ['merge-base', '--is-ancestor', scopeTip, oid], [0, 1]).status === 0) return true;
    return git(main, ['rev-parse', `${oid}^{tree}`]).out === git(main, ['rev-parse', `${scopeTip}^{tree}`]).out;
  };

  const head = now.head;
  if (head.ref !== base.head.ref || (head.ref === null && head.oid !== base.head.oid)) {
    found.push(`main checkout HEAD moved from ${base.head.ref || short(base.head.oid)} to ${head.ref || short(head.oid)}`);
  }
  if (now.status !== base.status) found.push('main checkout status changed (a file written or removed outside the local run records)');

  for (const h of new Set([...Object.keys(base.config), ...Object.keys(now.config)])) {
    const m = /^\[branch "(.*)"\]$/.exec(h);
    if (m && ownedBranch(m[1])) continue;
    if (base.config[h] !== now.config[h]) found.push(`.git/config section ${h || '(top)'} ${h in base.config ? (h in now.config ? 'changed' : 'removed') : 'added'}`);
  }
  for (const f of new Set([...Object.keys(base.hooks), ...Object.keys(now.hooks)])) {
    if (base.hooks[f] !== now.hooks[f]) found.push(`.git/hooks/${f} ${f in base.hooks ? (f in now.hooks ? 'changed' : 'removed') : 'added'}`);
  }
  for (const ref of new Set([...Object.keys(base.refs), ...Object.keys(now.refs)])) {
    // A tag added since the baseline is what a refspec-less fetch auto-follows; a moved or deleted tag stays reported.
    const addedTag = ref.startsWith('refs/tags/') && !(ref in base.refs);
    if (addedTag || exemptRef(ref) || base.refs[ref] === now.refs[ref]) continue;
    if (!(ref in base.refs)) found.push(`ref ${ref} added at ${short(now.refs[ref])}`);
    else if (!(ref in now.refs)) found.push(`ref ${ref} deleted (was ${short(base.refs[ref])})`);
    else if (!(ref.startsWith('refs/heads/') && ownMerge(ref, now.refs[ref]))) found.push(`ref ${ref} moved from ${short(base.refs[ref])} to ${short(now.refs[ref])}`);
  }
  const underRun = (t) => runs.some((r) => underRoot(t.path, r.root));
  const before = new Map(base.worktrees.filter((t) => !underRun(t)).map((t) => [t.path, t]));
  const after = new Map(now.worktrees.filter((t) => !underRun(t)).map((t) => [t.path, t]));
  for (const [p, t] of after) {
    const old = before.get(p);
    if (!old) found.push(worktreeChange(p, 'added', t.branch));
    else if (old.branch !== t.branch || old.detached !== t.detached) {
      found.push(worktreeChange(p, `switched from ${old.branch || 'detached'} to ${t.branch || 'detached'}`));
    }
  }
  for (const [p, t] of before) if (!after.has(p) && !now.worktrees.some((n) => n.path === p)) found.push(worktreeChange(p, 'removed', t.branch));
  return found;
}

// `check after`: consumes the baseline, prints each finding (or `not checked <reason>`, or `clean`), and records one bullet each. Exits 0.
function verbAfter(root, dispatch, session) {
  checkedDispatch(dispatch);
  checkedSession(session);
  const file = baselinePath(root, dispatch);
  const bullets = [];
  const printed = [];
  let notChecked = null;
  try {
    let raw;
    try { raw = fs.readFileSync(file, 'utf8'); } catch (e) {
      if (e.code === 'ENOENT') throw new NotChecked(`no baseline recorded for dispatch ${dispatch}, or it was already consumed`);
      throw new NotChecked(`the baseline could not be read (${e.code || e.message})`);
    }
    try { fs.rmSync(file, { force: true }); } catch { /* an unremovable baseline is read once more at worst */ }
    let base;
    try { base = JSON.parse(raw); } catch { throw new NotChecked('the baseline is not readable JSON'); }
    if (base.failed) throw new NotChecked(`the baseline was not taken: ${base.failed}`);
    const main = mainOf(root);
    const now = collect(main);
    const runs = [...base.runs];
    for (const r of liveRuns(main)) if (!runs.some((x) => x.slug === r.slug)) runs.push(r);
    let ownBranch = '';
    try { ownBranch = getHeader(readLines(root), 'Branch') || ''; } catch { /* no ledger branch: no own merge */ }
    const found = differences(base, now, runs, ownBranch, main, baseBranchOf(main));
    if (found.length) {
      const atBase = base.sessions || { error: 'the baseline record holds no session read' };
      const atCheck = readSessions(session, now.worktrees);
      const line = (f, clause) => `after-step check: ${oneLine(f)}, observed during dispatch ${dispatch}; ${clause}`;
      const recorded = sessionClause(atBase, atCheck);
      const exact = sessionClause(atBase, atCheck, true);
      for (const f of found) {
        const [record, shown = record] = [].concat(f);
        bullets.push(line(record, recorded));
        printed.push(line(shown, exact));
      }
    }
  } catch (e) {
    if (!(e instanceof NotChecked)) throw e;
    notChecked = oneLine(e.message);
    bullets.push(`after-step check: not checked during dispatch ${dispatch}: ${notChecked}`);
  }
  for (const b of bullets) verbDegraded(root, 'add', b);
  // A ref name, a path, or a session name is outside text, so each printed line passes `visible` (INV-0216).
  if (notChecked !== null) console.log(`not checked ${visible(notChecked)}`);
  else if (!bullets.length) console.log(`clean ${dispatch}`);
  else console.log(printed.map(visible).join('\n'));
}

module.exports = { verbBaseline, verbAfter, oneLine };
