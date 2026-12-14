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
