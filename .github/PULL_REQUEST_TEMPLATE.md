## What

<!-- What changes, and for whom? -->

## Why

<!-- The problem, issue or spec this addresses. Link it. -->

## Verification

<!-- Commands you actually ran, and their results. -->

- [ ] `bun run typecheck`
- [ ] `bun test`
- [ ] Eval run (when the change affects agent behavior): `bun evals/src/runner.ts --scenario <id>`

## Evidence

<!-- Screenshot, eval report path or transcript excerpt when behavior changes. Delete if not applicable. -->

## Checklist

- [ ] One focused change; no unrelated refactors
- [ ] Tests added or updated for behavior changes
- [ ] No generated artifacts under `evals/results/`
- [ ] Docs updated when user-facing behavior changed
