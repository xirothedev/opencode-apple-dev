# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
