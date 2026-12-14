# Contributing

Thanks for helping improve opencode-apple-dev.

## Requirements

- [Bun](https://bun.sh) 1.4 or newer (the package pins `bun@1.4.5`).
- macOS with Xcode for the fixture app, simulator tools and evals that need a simulator. Portable TypeScript work runs anywhere.

## Setup

```sh
bun install
```

This also installs the Husky hooks; the pre-commit hook runs Prettier on staged files through lint-staged.

## Checks

```sh
bun run typecheck   # tsc --noEmit for src and test
bun test            # unit tests for the helpers
```

Both must pass before a pull request is ready. CI runs the same commands plus `actionlint` on the workflows, and builds the fixture app on macOS when `fixture/`, `src/` or the CI workflow change.

## Evals

Evals measure what the agent does, not just what the helpers do. The harness, assertions and scenarios are documented in [docs/EVALS.md](docs/EVALS.md):

```sh
bun evals/src/runner.ts --scenario inspect-project
bun evals/src/bench.ts --tag static --repeat 2
```

Run the relevant scenario when a change affects agent behavior (tool selection, prompts, skills). Results are written to `evals/results/`, which is gitignored - attach the report to the pull request instead of committing it.

## Documentation

The user documentation is a Fumadocs site in `website/`, with content in `website/content/docs`:

```sh
cd website
bun install
bun run check:docs   # links, anchors, reference coverage, cross-links, frontmatter
bun run build
```

Keep the structure: a quick start first, Learn for concepts in learning order, Guides for one task per page, and Reference for every tool, skill, agent, command and environment variable. Put a fact in one home and link to it from everywhere else.

## Commit conventions

Use [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary`, in the imperative mood. Common types are `feat`, `fix`, `docs`, `test`, `refactor`, `chore` and `ci`.

```text
feat(tools): add apple_sim appearance toggle
fix(evals): count Code Mode tool calls in transcripts
```

Keep commits focused; a pull request may contain several logical commits.

## Pull requests

- Keep pull requests small and focused on one change.
- Add or update tests for behavior changes.
- Include evidence when behavior changes: a screenshot, an eval report or a transcript excerpt.
- Do not commit generated artifacts under `evals/results/` (or any other gitignored output).
- State what you verified and what you could not verify (for example, simulator-only paths on a Linux machine).

## Releasing

Releases are automated with [release-please](https://github.com/googleapis/release-please):

1. Merge changes to `main` with Conventional Commit messages (`feat:`, `fix:`, ...).
2. The bot opens a release PR that updates `CHANGELOG.md`, `package.json` and `.release-please-manifest.json`.
3. Merging that PR creates the `vX.Y.Z` tag and GitHub Release; the same workflow then publishes to npm through OIDC trusted publishing.

The release PR is auto-merged when the repo allows auto-merge. Because a merge performed with `GITHUB_TOKEN` does not trigger new workflow runs, follow it with:

```sh
gh workflow run release.yml --ref main
```

A repository-scoped token (a `RELEASE_TOKEN` secret used by the auto-merge step) removes that manual step.

Local helpers: `bun run changelog add <type> "<message>"` appends to Unreleased, `bun run changelog check` validates the file, and `bun scripts/release.ts <patch|minor|major>` is an offline manual fallback.
