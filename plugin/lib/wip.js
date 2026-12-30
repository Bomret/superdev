'use strict';

// wip.js: the `wip` verb, which lists what each worktree of a run has uncommitted, and `wip commit`, which puts named paths of
// one of them on its branch as work in progress (ADR 0354).
//
// A run's worktrees are the ones git lists at `<run-root>/scopetree` and directly under `<run-root>/slicetrees/`, named
// `scopetree` and `slicetrees/<id>`. A directory git does not list is none of them: a git call in it would reach the
// checkout around the run root.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { listWorktrees, localRead, refuseKilled, resolveCommit } = require('./git-spawn.js');
const { fail, readPresent } = require('./refusal.js');
const { WIP_LINE, isWorkInProgress } = require('./interfaces.js');
const { takeOption } = require('./options.js');
const { drivePath } = require('./drive-path.js');
const { readLines, getHeader } = require('./ledger.js');
const { normalize } = require('./scope-checkout.js');
const { printable, visible } = require('./printable.js');

const OUTPUT_BOUND = 1 << 28;
// A blocked or refused commit exits with this status, apart from the 1 of a usage refusal.
const NO_COMMIT_EXIT = 3;

// A local read in a worktree that must answer: a call a signal ended or git failed refuses, so it never reads as "no change"
// (INV-0009).
function read(args, cwd) {
  const result = localRead(args, cwd, { maxBuffer: OUTPUT_BOUND });
  refuseKilled(args[0], result);
  if (result.status !== 0) fail(`git ${args[0]} failed (exit ${result.status})`);
  return result.stdout;
}

// A path as one word of output: as it is, or as a JSON string with every character outside ASCII escaped where the terminal
// would not show it whole.
const shown = (p) => (printable(p) === p && p.trim() === p && !p.startsWith('"') ? p : JSON.stringify(p).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`));

// The run's worktrees as `{ name, dir, branch, expected }`, the scopetree first. An epic keeps the scopetree on
// `integration/<scope>` until its last slice, so there that branch is the expected one, and the ledger's branch otherwise.
function runTrees(cwd, root) {
  const scope = path.basename(root);
  const ledgerBranch = getHeader(readLines(root), 'Branch');
  if (!ledgerBranch) fail(`wip: the ledger under ${root} carries no **Branch:** line`);
  const listed = listWorktrees(cwd);
  if (listed.failure) fail(`wip: ${listed.failure}`);
  const at = normalize(root);
  const trees = [];
  for (const { path: listedPath, branch } of listed.trees) {
    const dir = normalize(listedPath);
    const integration = `integration/${scope}`;
    if (dir === path.join(at, 'scopetree')) trees.unshift({ name: 'scopetree', dir, branch, expected: branch === integration ? integration : ledgerBranch });
    else if (path.dirname(dir) === path.join(at, 'slicetrees')) trees.push({ name: `slicetrees/${path.basename(dir)}`, dir, branch, expected: `slice/${scope}/${path.basename(dir)}` });
  }
  return trees;
}

// Whether a path's name marks a credential or key file, by the list `references/scope-branch.md`'s `## Unfinished work at a
// stop` states. Letter case does not count. Source files such as `credentials.js` are no match.
const CREDENTIAL_NAMES = [
  /^\.env(rc|\..+)?$|\.env$/,
  /^(\.npmrc|\.pypirc|[._]netrc|\.pgpass|\.htpasswd|\.git-credentials|\.dockercfg|\.dockerconfigjson|kubeconfig)$/,
  /^id_(rsa|dsa|ecdsa|ed25519)(_sk)?$/,
  /\.(pem|key|p8|p12|pfx|jks|keystore|ppk|kdbx|tfvars|tfstate)$/,
  /(^|[-_.])(credentials?|secrets?)(\.(json|ya?ml|toml|ini|properties|xml|txt))?$/,
  /^(client[-_]secret|service[-_]account).*\.json$/,
];
const ENV_TEMPLATE_RE = /^\.env\.(example|sample|template|dist)$/;
function isCredential(p) {
  const parts = p.toLowerCase().split('/');
  const name = parts.pop();
  if (parts.some((d) => ['.ssh', '.aws', '.gnupg', '.kube'].includes(d))) return true;
  return !ENV_TEMPLATE_RE.test(name) && CREDENTIAL_NAMES.some((re) => re.test(name));
}

// The changed paths of a worktree as `{ path, kind }`, each file by itself. A rename is its two paths, so each can be
// committed or left alone. A path HEAD does not hold reads `credential` where its name marks one, staged or not.
function changes(dir) {
  const out = read(['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames'], dir);
  return out.split('\0').filter(Boolean).map((entry) => {
    const code = entry.slice(0, 2);
    const kind = code === '??' ? 'untracked'
      : code.includes('U') || code === 'AA' || code === 'DD' ? 'unmerged'
        : code.includes('D') ? 'deleted' : code.includes('A') ? 'added' : 'modified';
    const p = entry.slice(3);
    return { path: p, kind: (kind === 'untracked' || kind === 'added') && isCredential(p) ? 'credential' : kind };
  });
}

// What git leaves in a worktree's git directory while an operation is unfinished. A rebase also detaches HEAD, so it is named
// before the branch is judged. `sequencer/todo` alone is a cherry-pick or revert of several commits, one of them concluded by
// `git commit`, which removes the HEAD file and keeps the rest of the sequence.
const OPERATIONS = [['MERGE_HEAD', 'merge'], ['rebase-merge', 'rebase'], ['rebase-apply', 'rebase'], ['CHERRY_PICK_HEAD', 'cherry-pick'], ['REVERT_HEAD', 'revert'], ['sequencer/todo', 'cherry-pick or revert']];

// The worktree's changed paths and why it can take no commit, as `{ paths, reason }`, `reason` null where it can. A read that
// gave no answer is a reason of this worktree alone, so the others are still judged.
function inspect({ dir, branch, expected }) {
  if (!fs.existsSync(path.join(dir, '.git'))) return { paths: [], reason: 'its directory holds no worktree' };
  try {
    const paths = changes(dir);
    const files = read(['rev-parse', ...OPERATIONS.flatMap(([file]) => ['--git-path', file])], dir).split(/\r?\n/);
    const open = OPERATIONS.find((_, i) => fs.existsSync(path.resolve(dir, drivePath(files[i]))));
    if (open) return { paths, reason: `an unfinished ${open[1]}` };
    if (branch !== expected) return { paths, reason: `the tree is ${branch === null ? 'detached' : `on ${branch}`}, not on ${expected}` };
    return { paths, reason: paths.some((p) => p.kind === 'unmerged') ? 'unmerged paths' : null };
  } catch (e) {
    if (!e.isRefusal) throw e;
    return { paths: [], reason: `its changes could not be read: ${e.message}` };
  }
}

// Whether two names that differ only in letter case are one file in the worktree `dir`, by the setting git itself compares them
// with, or null where git gave no answer (INV-0009). Git exits 1 where the setting is absent.
function ignoresCase(dir) {
  const r = localRead(['config', '--type=bool', '--get', 'core.ignorecase'], dir);
  return r.status === 0 ? r.stdout.trim() === 'true' : r.status === 1 ? false : null;
}

// The key two spellings of one name in the worktree `dir` share: in lower case where `anyCase`, and in one Unicode form where
// the file system takes the composed and the decomposed spelling for one file, as it does where a path of `onDisk` is found
// under the other one.
function nameFold(dir, onDisk, anyCase) {
  const oneForm = onDisk.some((p) => ['NFC', 'NFD'].some((form) => p.normalize(form) !== p && fs.existsSync(path.join(dir, p.normalize(form)))));
  return (p) => {
    const spelled = oneForm ? p.normalize('NFC') : p;
    return anyCase ? spelled.toLowerCase() : spelled;
  };
}

function verbWip(cwd, root) {
  for (const tree of runTrees(cwd, root)) {
    const { paths, reason } = inspect(tree);
    const name = shown(tree.name);
    // A branch name, also one a reason holds, prints through `visible` (INV-0216).
    console.log(visible(reason ? `blocked ${name} ${reason}` : `${paths.length ? 'ready' : 'clean'} ${name} ${tree.branch}`));
    for (const p of paths) console.log(`  ${p.kind} ${shown(p.path)}`);
  }
}

// A call that writes, its output kept. A hook can run tests or a formatter, so the bound is far above a read's and stays below
// the 600000 ms a Bash call can last. SIGTERM lets git remove its own lock files.
const WRITE_TIMEOUT_MS = 540000;
const writing = (args, cwd, opts) => localRead(args, cwd, { stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: OUTPUT_BOUND, ...opts, timeout: WRITE_TIMEOUT_MS, killSignal: 'SIGTERM' });

// What a failed call left to say: how it ended, then its own output, one printable line each.
function failure(args, result) {
  const how = result.signal != null ? `was ended by signal ${result.signal}` : result.status === null ? `could not start (${result.error.code || result.error.message})` : `exited ${result.status}`;
  return [`git ${args[0]} ${how}`, ...`${result.stdout || ''}${result.stderr || ''}`.split(/\r?\n/).filter(Boolean).map(printable)];
}

// Brings the index `env` names to the working tree's state of `named`, and returns null or the `failure` lines. The paths go
// through stdin, where git reads each one literally.
function stage(dir, named, env) {
  const deleted = named.filter((p) => p.kind === 'deleted');
  const kept = named.filter((p) => p.kind !== 'deleted');
  for (const [flags, paths] of [[['--force-remove'], deleted], [['--add'], kept]]) {
    if (!paths.length) continue;
    const args = ['update-index', ...flags, '-z', '--stdin'];
    const result = writing(args, dir, { env, input: paths.map((p) => `${p.path}\0`).join('') });
    if (result.status !== 0) return failure(args, result);
  }
  return null;
}

// Commits `named` on top of HEAD from an index of its own, so a refused commit never touched the worktree's index. Returns
// `{ sha, notes }`, `{ unchanged }` where the paths hold no change against HEAD, or `{ refused }` with the lines that say why
// no commit was recorded.
function commitPaths(dir, named, messageFile) {
  const before = resolveCommit('HEAD', dir);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'superdev-wip-'));
  try {
    const env = { ...process.env, GIT_INDEX_FILE: path.join(tmp, 'index') };
    const seed = ['read-tree', 'HEAD'];
    const seeded = writing(seed, dir, { env });
    if (seeded.status !== 0) return { refused: failure(seed, seeded) };
    const unstaged = stage(dir, named, env);
    if (unstaged) return { refused: unstaged };
    // A file staged as new and then removed, or a staged edit taken back on disk, ends as HEAD holds it. Any exit but 0 and 1
    // is no verdict (INV-0009). `git commit` records a submodule commit whatever the submodule's `ignore` value says.
    const compare = ['diff', '--cached', '--quiet', '--ignore-submodules=none'];
    const compared = writing(compare, dir, { env });
    if (compared.status === 0) return { unchanged: true };
    if (compared.status !== 1) return { refused: failure(compare, compared) };
    // The named cleanup keeps a `#` line, such as a store reference, whatever `commit.cleanup` says.
    const args = ['commit', '--cleanup=whitespace', '-F', messageFile];
    const result = writing(args, dir, { env });
    // HEAD says whether the commit was recorded: a call ended during a post-commit hook recorded one (INV-0009).
    const sha = resolveCommit('HEAD', dir);
    if (sha === before) return { refused: failure(args, result) };
    const stale = stage(dir, named, process.env);
    return { sha, notes: stale ? ['the commit is recorded, and the index still holds the earlier state of its paths:', ...stale] : [] };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function verbWipCommit(cwd, root, args, stdin) {
  const name = takeOption(args, '--tree', 'wip commit: ');
  const messageFile = takeOption(args, '--message-file', 'wip commit: ');
  if (args.length) fail(`wip commit: unrecognized argument "${args[0]}"`);
  if (name === undefined) fail('wip commit needs --tree <tree>');
  if (messageFile === undefined) fail('wip commit needs --message-file <path>');
  const tree = runTrees(cwd, root).find((t) => t.name === name);
  if (!tree) fail(`wip commit: "${name}" is no worktree of this run; scope.js wip lists them`);
  const wanted = [...new Set(stdin.split('\0').filter(Boolean))];
  if (!wanted.length) return console.log('nothing no path was named');
  const message = path.resolve(cwd, drivePath(messageFile));
  if (!isWorkInProgress(readPresent(message, 'utf8') ?? '')) fail(`wip commit: the message in ${messageFile} needs the line "${WIP_LINE}"; nothing committed`);
  const { paths: changed, reason: blocked } = inspect(tree);
  if (blocked) {
    console.log(visible(`blocked ${shown(name)} ${blocked}`));
    process.exitCode = NO_COMMIT_EXIT;
    return;
  }
  // A staged removal whose file stays on disk is listed twice, the removal first: the name means the tracked change.
  const named = wanted.map((p) => changed.find((c) => c.path === p) || { path: p });
  const refuse = (paths, why) => {
    if (paths.length) fail(`wip commit: ${paths.map((p) => shown(p.path)).join(', ')}: ${why}; nothing committed`);
  };
  refuse(named.filter((p) => !p.kind), `no changed path of ${name}`);
  refuse(named.filter((p) => p.kind === 'credential'), 'a new file whose name marks a credential or key');
  // Git lists a repository inside the worktree as one untracked directory, and would commit none of its files.
  refuse(named.filter((p) => p.path.endsWith('/')), 'a repository of its own');
  // A file where a directory was, or the reverse, removes the tracked paths it replaces, so the call names those too. Git's index
  // compares them with their letter case, and would keep both names of what is one file here.
  const anyCase = ignoresCase(tree.dir);
  if (anyCase === null) fail('wip commit: git gave no answer on core.ignorecase; nothing committed');
  const fold = nameFold(tree.dir, named.map((p) => p.path), anyCase);
  const replaces = (p, gone) => fold(p.path).startsWith(fold(`${gone.path}/`)) || fold(gone.path).startsWith(fold(`${p.path}/`));
  refuse(changed.filter((c) => c.kind === 'deleted' && !named.includes(c) && named.some((p) => p.kind !== 'deleted' && replaces(p, c))), 'a named path replaces it, so name it too');
  const { sha, unchanged, refused, notes } = commitPaths(tree.dir, named, message);
  if (unchanged) return console.log('nothing the named paths are as the branch holds them');
  if (refused) {
    const [reason, ...output] = refused;
    console.log([`refused ${shown(name)} ${reason}`, ...output.map((l) => `  ${l}`)].join('\n'));
    process.exitCode = NO_COMMIT_EXIT;
    return;
  }
  console.log(`committed ${shown(name)} ${sha}`);
  for (const p of changes(tree.dir)) console.log(`  left-out ${p.kind} ${shown(p.path)}`);
  for (const line of notes) console.error(`wip commit: ${line}`);
}

module.exports = { verbWip, verbWipCommit, runTrees, inspect, ignoresCase, nameFold, shown };
