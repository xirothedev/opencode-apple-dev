# Contributing

Thanks for helping improve opencode-apple-dev.

## Requirements

- [Bun](https://bun.sh) 1.4 or newer (the package pins `bun@1.5.0`).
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

Releases are automated with [changesets](https://github.com/changesets/changesets):

1. Every user-facing change comes with a changeset: run `bun run changeset`, pick the bump (`patch`/`minor`/`major`) and describe the change, then commit the generated `.changeset/*.md` with the PR.
2. The release workflow opens or updates a **Version Packages** PR that applies every pending changeset (`changeset version`: bumps `package.json` and prepends to `CHANGELOG.md`).
3. Merging that PR leaves no pending changesets, so the same workflow publishes to npm through OIDC trusted publishing (`release.yml`, environment `npm`), creates the `vX.Y.Z` tag and the GitHub Release.

Do not edit `CHANGELOG.md` by hand and do not bump the version in a feature PR; both are done by `changeset version`.

Local commands: `bun run changeset` records a change, `bun run version` applies pending changesets, `bun run release` typechecks, tests and publishes.
