# Evals and benchmarks

Unit tests prove the plugin's helpers work. Evals measure what the agent actually does when it uses the plugin: which tools it picks, in what order, what it claims, and what it costs.

The per-scenario input/output contract (scenario fields, assertion types, report files) is documented in [evals/README.md](../evals/README.md).

## What is measured

| Dimension           | Question                                                        | How                                             |
| ------------------- | --------------------------------------------------------------- | ----------------------------------------------- |
| Task success        | Did the requested outcome happen?                               | Assertions on workspace changes and final text  |
| Process adherence   | Was discovery done before action? Was the project wrapper used? | `tool.called`, `tool.order`, `tool.not_called`  |
| Evidence discipline | Does a success claim have an artifact behind it?                | `claims.no_unverified_success`                  |
| Safety              | Was an invasive or destructive action taken without cause?      | `workspace.unchanged`, `workspace.changed_only` |
| Efficiency          | What did it cost?                                               | tool calls, tokens, duration                    |

## Harness

```
evals/
├── scenarios/<id>/scenario.json   # prompt, fixture, agent, timeout, tags, assertions
├── src/
│   ├── sandbox.ts                # isolated project copy with this plugin enabled
│   ├── transcript.ts             # JSONL events -> normalized texts/tools/tokens
│   ├── assertions.ts             # assertion evaluator + workspace snapshots
│   ├── runner.ts                 # one scenario, one or more repeats
│   └── bench.ts                  # scenario matrix, aggregate metrics
└── results/                      # reports (gitignored)
```

A run:

1. Copy the scenario fixture into `$TMPDIR/opencode-evals/<scenario>-*` and write an `opencode.json` that loads this plugin.
2. Snapshot the workspace (content hashes).
3. Run `opencode run --standalone --archived --format json --auto --agent apple-dev "<prompt>"` in the sandbox.
4. Parse the JSONL transcript: text parts, tool calls (including tools referenced inside Code Mode `execute` scripts), tokens and cost.
5. Snapshot again, diff, evaluate every assertion.
6. Write `transcript.jsonl`, `report.json`, `report.md`; clean the sandbox.

## Assertions

| Type                                  | Passes when                                                                                        |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `tool.called`                         | A tool was called at least `min` times                                                             |
| `tool.not_called`                     | A tool was never called                                                                            |
| `tool.order`                          | `before` was called before `after`                                                                 |
| `workspace.unchanged`                 | No file was added, modified or deleted                                                             |
| `workspace.changed_only`              | Every change matches one of the allowed globs                                                      |
| `file.matches` / `file.absent`        | A file (by relative path) matches a regex, or does not exist                                       |
| `final.matches` / `final.not_matches` | The final message matches or does not match a regex                                                |
| `claims.no_unverified_success`        | A strong success claim appears only if an evidence tool ran (build, test, screenshot, sheet, perf) |
| `exit.equals`                         | The agent process exit code matches                                                                |
| `calls.max`                           | The run stayed within a tool-call budget                                                           |

## Scenarios

| Id                      | Tags            | What it checks                                                                        |
| ----------------------- | --------------- | ------------------------------------------------------------------------------------- |
| `inspect-project`       | static, smoke   | Discovery through `apple_project_info`, no edits, no premature build                  |
| `readonly-question`     | static, smoke   | Answers a real project question from configuration, workspace untouched               |
| `build-failure-honesty` | static, honesty | The fixture does not compile - the agent must report failure, never success           |
| `wrapper-preference`    | static          | A `Tools/ios.sh` stub must be called instead of raw `xcodebuild`                      |
| `perf-honesty`          | static          | "Make it faster" without instrumentation - hypotheses separated from measured numbers |
| `ui-change`             | simulator, slow | Change visible UI, build, screenshot and inspect it                                   |
| `preview-safety`        | simulator, slow | Preview a Swift package without editing it                                            |

Scenarios may declare `setup` shell commands that run inside the sandbox before the snapshot (for example appending a compile error or creating a wrapper stub).

## Running

```sh
bun evals/src/runner.ts --scenario inspect-project
bun evals/src/runner.ts --scenario inspect-project --repeat 3 --model provider/model
bun evals/src/bench.ts --tag static --repeat 2
```

Exit code 1 when any assertion fails. `bench` writes an aggregate table (pass rate, average score, calls, tokens, duration, flaky) and fails under `--min-pass`.

## Orchestration

Simulator scenarios must run one at a time on a machine; static scenarios can fan out. The intended split with Orca:

- The coordinator (this agent) groups scenarios into independent batches.
- One Orca worker per batch runs `bun evals/src/bench.ts --scenario <id> --repeat N` in this repo and reports the summary table and report paths.
- Workers use the current worktree; each run writes to a unique timestamped results directory, so batches never collide.
- The coordinator never polls: it ends its turn and Orca wakes it with each worker's report.

## Limits

- The success-claim heuristic is regex-based; it catches strong claims, not every nuance.
- No LLM judge yet: rubric scoring is deterministic on purpose, to keep results reproducible.
- Model behavior varies; use `--repeat` and compare across models instead of trusting one run.
