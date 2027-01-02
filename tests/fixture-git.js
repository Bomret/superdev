'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Appends `commit.gpgsign=false`, `maintenance.auto=false`, and `gc.auto=0` to git's env-injected config, keeping any
// GIT_CONFIG_* entry the environment already carries (e.g. a CI-injected safe.directory). Idempotent across repeated
// requires. The last two stop a commit from starting a detached `git maintenance run --auto`, which can repack a
// template's loose objects while `copyFixture` copies it and fail the copy with ENOENT. Git drops that env-injected config
// from the receiving side of a push, which starts the same maintenance in the remote. `GIT_CONFIG_SYSTEM` reaches it, so
// it names `fixture.gitconfig`, which sets `receive.autogc=false`, in place of the machine's system config.
if (!process.env.GIT_FIXTURE_GPGSIGN) {
  let i = Number(process.env.GIT_CONFIG_COUNT || 0);
  for (const [key, value] of [['commit.gpgsign', 'false'], ['maintenance.auto', 'false'], ['gc.auto', '0']]) {
    process.env[`GIT_CONFIG_KEY_${i}`] = key;
    process.env[`GIT_CONFIG_VALUE_${i}`] = value;
    i++;
  }
  process.env.GIT_CONFIG_COUNT = String(i);
  process.env.GIT_CONFIG_SYSTEM = path.join(__dirname, 'fixture.gitconfig');
  process.env.GIT_FIXTURE_GPGSIGN = '1';
}

// `copyFixture(template, prefix)` copies the fixture directory `template` (built once by the suite) into a new
// directory under the temporary directory and returns that copy's real path, so a macOS `/var` to `/private/var`
// mapping compares equal to what git prints. A copy shares nothing with the template or another copy. Absolute
// paths a fixture records (a remote URL, a linked worktree, a submodule) still name the template: the caller
// rewrites or builds those after the copy.
//
// `templateOnce(build, prefix)` returns a function that yields a suite's fixture template, built once per process: the
// first call makes a new directory under the temporary directory, registers its removal for when the process exits, and
// hands its real path to `build`, which fills it. Every call returns that real path, the `template` argument of
// `copyFixture`.

// An `uploadpack` value for a remote that never answers. It keeps git's pipe open and ends once git is gone, so a call its
// bound ends leaves no process behind.
const SILENT_REMOTE = 'while read -r _; do :; done;';

module.exports = {
  SILENT_REMOTE, templateOnce(build, prefix = 'fixture-template-') {
    let template;
    return () => {
      if (!template) {
        const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
        process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
        build(dir);
        template = dir;
      }
      return template;
    };
  },
  copyFixture(template, prefix = 'fixture-copy-') {
    const dest = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
    fs.cpSync(template, dest, { recursive: true });
    return dest;
  },
};
