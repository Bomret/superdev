# Toolchain

## `.`: Markdown and JS plugin (Bun and Node)

- Package manager: **Bun** (`bun.lock`). A dev-only toolchain, not published to npm.
- Commands:
  - Tests: see docs/agents/verification.md. `node scripts/run-tests.js` runs every `tests/*.test.js` suite, the superdev-view mod's suites (`claude plugin test mods/superdev-view`), then the tail: `scripts/invariant-check.js --root .` against this repository's register, `drift-check.js`'s own `--selftest`, `drift-check.js`, and `claude plugin validate ./plugin`. It prints one wall-clock line per step.
  - Focused tests: `node scripts/run-tests.js --related <path>...` runs the tail plus only the suites the changed paths reach. An empty list runs the tail alone, and a code path no rule places runs every suite, except the repository-root release tooling (`release.config.cjs`, `package.json`, `bun.lock`). Each path is repository-relative, and a backslash reads as a forward slash. An absolute path, a path outside the repository, or a folder is refused with exit 2 before any step starts.
  - One suite: `node tests/<suite>.test.js` runs that suite alone, with no tail.
  - `package.json` carries no test script (ADR 0166). Bun runs installs and releases only.
  - Release: `bun run release` runs semantic-release from clean `main`. It needs `GH_TOKEN` or `GITHUB_TOKEN` (see RELEASING.md).
- Runtime: **Node** runs the hooks in production (`hooks.json` invokes `node`). Node is a prerequisite on the user's PATH, which Claude Code does not install. Bun is maintainer-only.
- Maintainer Node version: `.node-version` pins the major, `26`, for a version manager such as fnm (`fnm install` in the repository root).
- No linter or formatter configs. There is no `.editorconfig`, `.prettierrc`, or `.eslintrc`. The plugin ships as prose plus CommonJS hooks, with no build step.
- Style prose: `AGENTS.md` "Working rules". Hooks are CommonJS, every shipped executable has a suite in `tests/` named for it, the version lives only in `plugin.json`, and backends stay pluggable.

## `mods/superdev-view`: TypeScript Claude Code mod

- Package manager: none. `tsconfig.json` extends the engine's `.claude-plugin/types/tsconfig.json`.
- Commands:
  - Tests: `claude plugin test mods/superdev-view`, also run by `node scripts/run-tests.js`.
  - Type check: `npx -y -p typescript@5.6.3 tsc --noEmit -p mods/superdev-view/tsconfig.json`, after the types copy `mods/superdev-view/AGENTS.md` describes. No CI job or run-tests step runs it.
- Style prose: `mods/superdev-view/AGENTS.md`.
