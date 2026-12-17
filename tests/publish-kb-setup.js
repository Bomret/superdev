'use strict';

// Shared setup for the publish-kb suites (tests/publish-kb*.test.js). Not a suite: it builds fixture
// repositories, stages pages, calls `run()` and captures its output, and measures the healthy spawn
// a hang bound derives from (`hangBound()`) and the refused CLI spawn a help-case bound derives from (`cliBound()`).
// Requiring it spawns nothing; a suite that asserts a hang calls
// `hangBound()` itself, so every suite times its own spawn in its own run (AGENTS.md, ADR 0086).
//
// The backend is a real fake command (tests/fixtures/fake-kb-backend.js), never a mocked exec
// function: the contract under test is what publish-kb.js does to a real `sh -c` child
// process, so the module under test needs no seam of its own to make that observable.
//
// Every directory `makeRepo`, `withState`, `withCapture`, and `freshFindDoc` make is removed when the process
// exits, as `templateOnce` removes its template (tests/fixture-git.js), so a suite that calls them registers
// nothing for their cleanup. The removal walks this module's own registry and never lists the temporary
// directory, which suites running side by side share.

// Fixture repositories commit regardless of the maintainer's global git config: a global
// `commit.gpgsign` whose signer is unavailable would fail every fixture commit with status 128 (#780).
const { copyFixture, templateOnce } = require('./fixture-git');

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { assertSpawnDecided, boundFromSamples, shq, SPAWN_CEILING_MS } = require('./spawn-verdict');

const publishKbPath = require.resolve('../plugin/scripts/publish-kb.js');
const { run } = require(publishKbPath);

const FAKE_BACKEND = require.resolve('./fixtures/fake-kb-backend.js');

// Every directory a fixture helper below made in this process. One exit listener removes them all: a listener per
// directory would pass Node's limit of 10 listeners per event and print a MaxListenersExceededWarning.
const made = [];
const record = (dir) => {
  made.push(dir);
  return dir;
};
process.on('exit', () => {
  for (const dir of made) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // A directory that cannot be removed leaves the others to remove, and a throw here would change the exit code.
    }
  }
});

// The bound every hanging-verb block runs under, taken from this run rather than fixed (AGENTS.md,
// ADR 0086). `hangingVerbDoc` hangs one verb and leaves every other verb a real `node` spawn of the fake
// backend, which the same bound would kill if it ran slower than the bound — and a loaded machine starts
// `node` slowly. So `hangBound()` times that spawn, in the shape `publish-kb.js` runs it (`sh -c`), through
// tests/spawn-verdict.js's `boundFromSamples`: three times, bounding every backend command at ten times the
// slowest, never below 1000ms. A healthy verb then clears the bound however busy the machine is, and only the hung verb
// reaches it. A sample that fails to start, hits the shared spawn ceiling (`SPAWN_CEILING_MS`), or answers other than not-found timed
// nothing healthy, so it stops the suite with its reason (INV-0009).
function healthySpawn(i) {
  const valuesFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kb-sample-')), 'values.json');
  fs.writeFileSync(valuesFile, JSON.stringify({ title: 'sample' }));
  const sample = spawnSync('sh', ['-c', `node ${shq(FAKE_BACKEND)} find "$1"`, 'sh', valuesFile], { encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL' });
  fs.rmSync(path.dirname(valuesFile), { recursive: true, force: true });
  assertSpawnDecided(sample, `healthy-spawn sample ${i + 1}`);
  // With no state file, `find` answers 3 (not found): any other status means the sample timed something else.
  if (sample.status !== 3) throw new Error(`healthy-spawn sample ${i + 1} exited ${sample.status}, not 3: ${sample.stderr}`);
}

// The elapsed ceiling of a hanging-verb block. Everything else the block does — git, the healthy verbs — slows with the
// machine too, so a ceiling counted in bounds still trips under load. The ceiling therefore answers only the qualitative question, whether the bound ended the hang at all (AGENTS.md,
// ADR 0086): it sits well below the time the hung verb sleeps, so a bound that failed still fails the block.
// The reported "<verb> timed out after <bound>ms" line is what proves the bound fired, and the batch's
// one-bound-not-one-per-page property is asserted by the untried count and the absent backend state.
const HUNG_CEILING_MS = 600000;
// The hung verb. `exec` makes the bound's SIGKILL land on the sleep itself rather than on its shell, so no sleeper
// outlives its case holding the output pipe open. A run whose measured bound leaves a batch of a few bounds no
// room under the ceiling proves nothing, so it stops here instead.
const HUNG_CMD = 'exec sleep 900';

function hangBound() {
  const hangMs = boundFromSamples(healthySpawn);
  if (hangMs * 8 >= HUNG_CEILING_MS) {
    throw new Error(
      `measured bound ${hangMs}ms leaves no room for a batch under the ${HUNG_CEILING_MS}ms ceiling: ` +
        'the machine is too loaded for the timeout cases to prove anything',
    );
  }
  return hangMs;
}

// The bound every publish-kb CLI spawn of the help cases runs under, taken from this run rather than fixed (AGENTS.md,
// ADR 0086). `cliBound()` times a refused `--scope -h` outside any repository through tests/spawn-verdict.js's
// `boundFromSamples`: three times, bounding each help-case spawn at ten times the slowest, never below 1000ms. The
// refusal is the costliest healthy call those cases make, because it runs the repository lookup a help request skips,
// so its bound covers the help requests as well. A sample that fails to start, hits the shared spawn ceiling (`SPAWN_CEILING_MS`), or answers other
// than a refusal with empty stdout timed nothing healthy, so it stops the case with its reason (INV-0009).
function cliSample(i) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-cli-sample-'));
  let sample;
  try {
    sample = spawnSync(process.execPath, [publishKbPath, '--scope', '-h'], { cwd: dir, encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assertSpawnDecided(sample, `cli-bound sample ${i + 1}`);
  if (sample.status !== 1 || sample.stdout !== '') {
    throw new Error(`cli-bound sample ${i + 1} exited ${sample.status}, not a refusal with empty stdout: ${sample.stderr}`);
  }
}

const cliBound = () => boundFromSamples(cliSample);

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

// The fixture repository is built once per process, on first use, and every case gets a copy of it.
const repoTemplate = templateOnce((dir) => {
  git(['init', '-q', '-b', 'main'], dir);
  git(['config', 'user.email', 'test@example.com'], dir);
  git(['config', 'user.name', 'test'], dir);
  fs.writeFileSync(path.join(dir, 'base.txt'), 'x\n');
  git(['add', '.'], dir);
  git(['commit', '-q', '-m', 'base'], dir);
  fs.mkdirSync(path.join(dir, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'docs', 'agents', 'code-management.md'),
    '# Code host\n\n- **Base branch:** `main`.\n',
  );
}, 'kb-repo-template-');
// A case that expects every command to succeed runs under the ceiling no healthy command reaches, however loaded the machine;
// a timeout case overwrites it with its own bound (`setKbTimeout`).
function makeRepo() {
  const repo = record(copyFixture(repoTemplate(), 'kb-repo-'));
  setKbTimeout(repo, HUNG_CEILING_MS);
  return repo;
}

function commandsDoc(backendLine, verbs = ['find', 'create', 'update', 'delete']) {
  const sections = verbs
    .map((v) => `### ${v}\n\n\`\`\`sh\n${v === 'create' ? ': parentId\n' : ''}node ${shq(FAKE_BACKEND)} ${v} "$1"\n\`\`\``)
    .join('\n\n');
  return `# Knowledge base\n\n## Configuration\n\n${backendLine}\n\n## Commands\n\n${sections}\n`;
}

function writeKbDoc(repo, text) {
  fs.mkdirSync(path.join(repo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'docs', 'agents', 'knowledge-base.md'), text);
}

function stagePage(repo, scope, filename, frontmatter, body = 'body text.\n') {
  const dir = path.join(repo, '.superdev', 'kb-pending', scope);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, filename), `---\n${frontmatter}\n---\n${body}`);
}

// The knowledge-base time bound of `repo`, written where the operator configuration holds it (ADR 0207).
function setKbTimeout(repo, ms) {
  writeOperatorConfig(repo, { 'knowledge-base': { timeoutMs: ms } });
}

function writeOperatorConfig(repo, content) {
  fs.mkdirSync(path.join(repo, '.superdev'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.superdev', 'info.json'), typeof content === 'string' ? content : JSON.stringify(content));
}

// Runs the CLI entry in-process from `cwd`.
function call(argv, cwd) {
  const logged = [];
  const orig = console.log;
  console.log = (s) => logged.push(String(s));
  try {
    run(argv, cwd);
    return { ok: true, out: logged.join('\n') };
  } catch (e) {
    if (e.isRefusal) return { ok: false, err: e.message, out: logged.join('\n'), configRefusal: e.configRefusal === true };
    throw e;
  } finally {
    console.log = orig;
  }
}

// Isolate the fake backend's persistent state (and, where used, its env-capture directory) per
// scenario, restoring the ambient env afterwards.
function withState(fn) {
  const stateFile = path.join(record(fs.mkdtempSync(path.join(os.tmpdir(), 'kb-state-'))), 'state.json');
  const prevState = process.env.FAKE_KB_STATE_FILE;
  const prevCapture = process.env.FAKE_KB_CAPTURE_DIR;
  process.env.FAKE_KB_STATE_FILE = stateFile;
  delete process.env.FAKE_KB_CAPTURE_DIR;
  // A set environment variable of the removed name changes nothing.
  process.env.SUPERDEV_PUBLISH_KB_TIMEOUT_MS = '1';
  try {
    fn(stateFile);
  } finally {
    if (prevState === undefined) delete process.env.FAKE_KB_STATE_FILE;
    else process.env.FAKE_KB_STATE_FILE = prevState;
    if (prevCapture === undefined) delete process.env.FAKE_KB_CAPTURE_DIR;
    else process.env.FAKE_KB_CAPTURE_DIR = prevCapture;
    delete process.env.SUPERDEV_PUBLISH_KB_TIMEOUT_MS;
  }
}

// The calls the fake backend recorded for `verb` in the capture directory `dir`.
function captures(dir, verb) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
    .filter((c) => c.verb === verb);
}

// `withState`, with the fake backend also recording every call's values file in a fresh
// capture directory that `fn` receives.
function withCapture(fn) {
  withState((stateFile) => {
    const dir = record(fs.mkdtempSync(path.join(os.tmpdir(), 'kb-capture-')));
    process.env.FAKE_KB_CAPTURE_DIR = dir;
    fn(stateFile, dir);
  });
}

// A `## Commands` doc where exactly one verb hangs past the bound and every other verb is the real
// fake backend. `sleep` is the cheapest fixture that reproduces a host which accepts the call and
// never answers — no socket, no listener, and nothing for the harness to tear down.
function hangingVerbDoc(backendLine, hangingVerb, verbs = ['find', 'read', 'create', 'update', 'delete']) {
  const sections = verbs
    .map((v) => {
      const cmd = v === hangingVerb ? HUNG_CMD : `node ${shq(FAKE_BACKEND)} ${v} "$1"`;
      return `### ${v}\n\n\`\`\`sh\n${cmd}\n\`\`\``;
    })
    .join('\n\n');
  return `# Knowledge base\n\n## Configuration\n\n${backendLine}\n\n## Commands\n\n${sections}\n`;
}

// The same doc with `failingVerb` exiting non-zero at once instead of hanging: for a behavior that
// needs the call to fail after publish-kb wrote its retry marker, not the time bound.
function failingVerbDoc(backendLine, failingVerb, verbs) {
  return hangingVerbDoc(backendLine, failingVerb, verbs).replace(HUNG_CMD, 'exit 1');
}

// --- The parent link under `- **Hierarchy:** links` (ADR 0168): fixtures the publish-kb-parent-link-* suites share.
const PATCH_VERBS = ['find', 'read', 'create', 'update', 'delete'];
const LINKS_LINE = '- **Backend:** Some Wiki.\n- **Hierarchy:** links';
const linksDoc = (verbs = PATCH_VERBS) => commandsDoc(LINKS_LINE, verbs).replace(': parentId\n', '');
const HOME = 'Intro.\n\n## How it works\n\n- [A](A)\n- [B](B)\n\n## Other\n\n- [Z](Z)\n';
const HOME_ID = 'id-home';
function stageLinked(repo, file, title, link = `- [${title}](${title}) — desc`, extra = '') {
  stagePage(repo, 'demo', file, `title: ${title}\naction: upsert\nparent: Home\nparent-section: How it works\nparent-link: ${link}${extra}`);
}
const readState = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const isStaged = (repo, f) => fs.existsSync(path.join(repo, '.superdev', 'kb-pending', 'demo', f));
const putHome = (stateFile, body = HOME, more = {}) => fs.writeFileSync(stateFile, JSON.stringify({ Home: { id: HOME_ID, body }, ...more }));

// a `{sub_url}` placeholder in the parent-link target is filled with the sub_url the child's own find returns
const SUB_LINK = '- [Child](https://x/wiki/{sub_url}): d';
function withNewSubUrl(value, fn) {
  process.env.FAKE_KB_NEW_SUB_URL = value;
  try {
    fn();
  } finally {
    delete process.env.FAKE_KB_NEW_SUB_URL;
  }
}

// the fresh find after a create: `then` answers every find for Child after the first, which routes the create
function freshFindDoc(then) {
  const seen = path.join(record(fs.mkdtempSync(path.join(os.tmpdir(), 'kb-find-'))), 'seen');
  const fake = `node ${shq(FAKE_BACKEND)} find "$1"`;
  return linksDoc().replace(fake, `if grep -q '"title":"Child"' "$1"; then [ -e ${shq(seen)} ] && { ${then}; }; : > ${shq(seen)}; fi\n${fake}`);
}

// an `action: patch` page that names the parent
const stagePatchLinked = (repo, file, title, section, extra = '') =>
  stagePage(repo, 'demo', file, `title: ${title}\naction: patch\nparent: Home\nparent-section: How it works\nparent-link: - [${title}](${title}) — desc${extra}`, `## ${section}\n\nnew ${section}.\n`);

const stageDelete = (repo, title = 'Child') =>
  stagePage(repo, 'demo', 'child.md', `title: ${title}\naction: delete\nparent: Home\nparent-section: How it works\nparent-link: - [${title}](${title}) — desc`);
const HOME_WITH_CHILD = HOME.replace('- [B](B)\n', '- [B](B)\n- [Child](Child) — desc\n');

module.exports = {
  shq,
  PATCH_VERBS,
  LINKS_LINE,
  linksDoc,
  HOME,
  HOME_ID,
  stageLinked,
  readState,
  isStaged,
  putHome,
  SUB_LINK,
  withNewSubUrl,
  freshFindDoc,
  stagePatchLinked,
  stageDelete,
  HOME_WITH_CHILD,
  publishKbPath,
  FAKE_BACKEND,
  HUNG_CEILING_MS,
  HUNG_CMD,
  hangBound,
  cliBound,
  git,
  makeRepo,
  commandsDoc,
  writeKbDoc,
  stagePage,
  call,
  setKbTimeout,
  writeOperatorConfig,
  withState,
  captures,
  withCapture,
  hangingVerbDoc,
  failingVerbDoc,
};
