# Changelog

## 0.5.1

### Patch Changes

- 959242d: Replace the manual changelog and release helpers with changesets. Releases now come from a Version Packages PR, and the published tarball no longer ships the retired helper scripts.

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.5.0](https://github.com/xirothedev/opencode-apple-dev/compare/v0.4.0...v0.5.0) (2026-12-14)

### Added

- add App Store compliance scan and submit guard ([8138239](https://github.com/xirothedev/opencode-apple-dev/commit/8138239c7ce5cfe9506457d56e71dc2c5350ced7))

### Fixed

- keep preview queries out of the package and prefer apple tools ([7a12784](https://github.com/xirothedev/opencode-apple-dev/commit/7a12784f3cb5aae89546291e52e25ab2762b4eb4))

## [0.4.0](https://github.com/xirothedev/opencode-apple-dev/compare/v0.3.2...v0.4.0) (2026-12-14)

### Added

- **docs:** deploy the documentation site to GitHub Pages ([932cc3b](https://github.com/xirothedev/opencode-apple-dev/commit/932cc3bd4661329cbd228f5eee6b313ec9efb3aa))

## [0.3.2](https://github.com/xirothedev/opencode-apple-dev/compare/v0.3.1...v0.3.2) (2026-12-14)

### Fixed

- **ci:** enforce coverage thresholds globally ([7fbef27](https://github.com/xirothedev/opencode-apple-dev/commit/7fbef278fe65a77e9447a22ec61faee18d50c19f))

## [0.3.1](https://github.com/xirothedev/opencode-apple-dev/compare/v0.3.0...v0.3.1) (2026-12-14)

### Fixed

- **ci:** publish idempotently from the release tag ([9ce4258](https://github.com/xirothedev/opencode-apple-dev/commit/9ce425875b5f69e897d80e18f2b4185533110912))

## [0.3.0](https://github.com/xirothedev/opencode-apple-dev/compare/v0.2.0...v0.3.0) (2026-12-14)

### Added

- add ios-debugger and ios-preview-browser skills ([2f4d6ff](https://github.com/xirothedev/opencode-apple-dev/commit/2f4d6ffec567203f0560d0de7f3ac4eb379a657a))
- add minimal SwiftUI fixture app ([489a1bd](https://github.com/xirothedev/opencode-apple-dev/commit/489a1bd89f416f0ce4ca7455f33555e1c3ac98fb))
- add profiling skills (ETTrace, memgraph leaks, SwiftUI perf audit) ([5804602](https://github.com/xirothedev/opencode-apple-dev/commit/5804602f51c45513f39025594e65286f2d8855c4))
- add simulator, capture, review and build/test tools ([bbf3eeb](https://github.com/xirothedev/opencode-apple-dev/commit/bbf3eeb002406be9d7ae1a9d0a30960f50212163))
- add SwiftUI knowledge skills (patterns, refactor, intents, liquid glass) ([81a9866](https://github.com/xirothedev/opencode-apple-dev/commit/81a9866faa9709648da301b069bbb1470011cd47))
- build queue and evidence ledger modules ([0faaa71](https://github.com/xirothedev/opencode-apple-dev/commit/0faaa71d060d04d7babc94003f7d1aea7ecb6c56))
- diagram tooling, changelog tool and release automation ([72d0da3](https://github.com/xirothedev/opencode-apple-dev/commit/72d0da3df66de97961137713ff9887c457d50553))
- eval and benchmark harness for agent behavior ([31f7141](https://github.com/xirothedev/opencode-apple-dev/commit/31f71415d31e6a474a05d532a84250d54c1ed9e4))
- optional Orca adapter for simulator UI control ([52b1237](https://github.com/xirothedev/opencode-apple-dev/commit/52b1237b1a01c9331d238088b09137d58da11193))
- scaffold apple-dev opencode plugin ([abdd990](https://github.com/xirothedev/opencode-apple-dev/commit/abdd990c46ef68d2dfb9dbe36d06a07bbc788eb8))
- ship the SwiftUI preview browser launcher ([f56f570](https://github.com/xirothedev/opencode-apple-dev/commit/f56f5704c0eae0eb52eb46925d6d1c038d7195b6))
- tag-based release flow and richer eval scenarios ([f1e8a9a](https://github.com/xirothedev/opencode-apple-dev/commit/f1e8a9ab6a0c16c4a253885cc0282bf73b284d26))
- type-safe tool layer, serialized builds and evidence ledger ([1ccd2f5](https://github.com/xirothedev/opencode-apple-dev/commit/1ccd2f5a8d3ac914f4cc40a73a81c1ae38a526bc))

### Fixed

- **ci:** let the release bot open PRs and parse the PR number safely ([08e71d2](https://github.com/xirothedev/opencode-apple-dev/commit/08e71d2b28c278292a684dc1c043c586977b00bf))
- **evals:** judge the behavior, not the tool path ([baaf99a](https://github.com/xirothedev/opencode-apple-dev/commit/baaf99a689a8d0a824ef7c679f399137012676e9))
- **evals:** retry once when a run produces an empty transcript ([d6c41ce](https://github.com/xirothedev/opencode-apple-dev/commit/d6c41ceeab1fe3aa60d98778fe3d7410d89d917e))

### Changed

- split plugin into testable modules with unit tests ([39363fd](https://github.com/xirothedev/opencode-apple-dev/commit/39363fdcb8278929dd16364dfb418c0a0d3e3c65))

## [0.2.0](https://github.com/xirothedev/opencode-apple-dev/compare/opencode-apple-dev-v0.1.1...opencode-apple-dev-v0.2.0) (2026-12-14)

### Added

- add ios-debugger and ios-preview-browser skills ([2f4d6ff](https://github.com/xirothedev/opencode-apple-dev/commit/2f4d6ffec567203f0560d0de7f3ac4eb379a657a))
- add minimal SwiftUI fixture app ([489a1bd](https://github.com/xirothedev/opencode-apple-dev/commit/489a1bd89f416f0ce4ca7455f33555e1c3ac98fb))
- add profiling skills (ETTrace, memgraph leaks, SwiftUI perf audit) ([5804602](https://github.com/xirothedev/opencode-apple-dev/commit/5804602f51c45513f39025594e65286f2d8855c4))
- add simulator, capture, review and build/test tools ([bbf3eeb](https://github.com/xirothedev/opencode-apple-dev/commit/bbf3eeb002406be9d7ae1a9d0a30960f50212163))
- add SwiftUI knowledge skills (patterns, refactor, intents, liquid glass) ([81a9866](https://github.com/xirothedev/opencode-apple-dev/commit/81a9866faa9709648da301b069bbb1470011cd47))
- build queue and evidence ledger modules ([0faaa71](https://github.com/xirothedev/opencode-apple-dev/commit/0faaa71d060d04d7babc94003f7d1aea7ecb6c56))
- diagram tooling, changelog tool and release automation ([72d0da3](https://github.com/xirothedev/opencode-apple-dev/commit/72d0da3df66de97961137713ff9887c457d50553))
- eval and benchmark harness for agent behavior ([31f7141](https://github.com/xirothedev/opencode-apple-dev/commit/31f71415d31e6a474a05d532a84250d54c1ed9e4))
- optional Orca adapter for simulator UI control ([52b1237](https://github.com/xirothedev/opencode-apple-dev/commit/52b1237b1a01c9331d238088b09137d58da11193))
- scaffold apple-dev opencode plugin ([abdd990](https://github.com/xirothedev/opencode-apple-dev/commit/abdd990c46ef68d2dfb9dbe36d06a07bbc788eb8))
- ship the SwiftUI preview browser launcher ([f56f570](https://github.com/xirothedev/opencode-apple-dev/commit/f56f5704c0eae0eb52eb46925d6d1c038d7195b6))
- tag-based release flow and richer eval scenarios ([f1e8a9a](https://github.com/xirothedev/opencode-apple-dev/commit/f1e8a9ab6a0c16c4a253885cc0282bf73b284d26))
- type-safe tool layer, serialized builds and evidence ledger ([1ccd2f5](https://github.com/xirothedev/opencode-apple-dev/commit/1ccd2f5a8d3ac914f4cc40a73a81c1ae38a526bc))

### Fixed

- **ci:** let the release bot open PRs and parse the PR number safely ([08e71d2](https://github.com/xirothedev/opencode-apple-dev/commit/08e71d2b28c278292a684dc1c043c586977b00bf))
- **evals:** judge the behavior, not the tool path ([baaf99a](https://github.com/xirothedev/opencode-apple-dev/commit/baaf99a689a8d0a824ef7c679f399137012676e9))
- **evals:** retry once when a run produces an empty transcript ([d6c41ce](https://github.com/xirothedev/opencode-apple-dev/commit/d6c41ceeab1fe3aa60d98778fe3d7410d89d917e))

### Changed

- split plugin into testable modules with unit tests ([39363fd](https://github.com/xirothedev/opencode-apple-dev/commit/39363fdcb8278929dd16364dfb418c0a0d3e3c65))

## [Unreleased]

## [0.1.1] - 2026-12-14

### Changed

- Release workflow publishes with npm OIDC trusted publishing instead of a long-lived token.

## [0.1.0] - 2026-12-14

### Added

- OpenCode plugin entry point that registers the `apple-dev` agent, the `/apple` command and the workflow skills.
- Workflow skills for the seven-phase Apple development loop: simulator debugging, previews, visual QA, ETTrace and memory-graph profiling, SwiftUI performance audits and UI patterns, view refactors, App Intents and Liquid Glass.
- `apple` tool namespace: project detection, simulator control, screenshots, UI driving, contact sheets, builds and tests, with serialized builds and an evidence ledger.
- Eval harness with sandboxed runs, transcript parsing, deterministic assertions and benchmark aggregation (see `docs/EVALS.md`).
- Fixture SwiftUI app for exercising the plugin independently.
- CI for typecheck, tests, `actionlint` and the fixture build, plus a tag-driven release workflow that publishes to npm.
