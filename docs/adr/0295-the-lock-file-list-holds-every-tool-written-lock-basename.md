# 0295: The lock-file list holds every tool-written lock basename

**Status:** Accepted

**Amends:** [ADR 0292](0292-a-lock-file-is-never-a-test-path.md), whose fixed list it widens.

**Context.** ADR 0292's list held only the reported cases. A test project locked by another ecosystem's lock file,
such as `Pipfile.lock` or `npm-shrinkwrap.json`, still classified as a test path, so a pin bump read `unknown`
(triage #650).

**Decision.** A basename joins the list when a dependency tool writes it from the project's manifests, under that
exact, tool-specific name. The list also holds `npm-shrinkwrap.json`, `Pipfile.lock`, `gradle.lockfile`,
`buildscript-gradle.lockfile`, `Podfile.lock`, `pubspec.lock`, `mix.lock`, `flake.lock`, `Package.resolved`,
`deno.lock`, `pdm.lock`, `go.work.sum`, `.terraform.lock.hcl`, `paket.lock`, `conan.lock`, `pixi.lock`,
`MODULE.bazel.lock`, `renv.lock`, `gems.locked`, `rebar.lock`, `shard.lock`, `stack.yaml.lock`, `Cartfile.resolved`,
`Chart.lock`, `pylock.toml`, `conda-lock.yml`, and `cabal.project.freeze`. A generic name a non-lock file can share,
such as Julia's `Manifest.toml`, stays off the list, and so does a name pattern such as PEP 751's
`pylock.<name>.toml`. The match stays exact and case-sensitive.
