#!/usr/bin/env bun
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { sh } from "../../src/lib/exec.ts";
import {
  diffSnapshots,
  evaluateAssertions,
  prepareFileAssertions,
  scoreResults,
  snapshotWorkspace,
} from "./assertions.ts";
import { createSandbox } from "./sandbox.ts";
import { parseTranscript } from "./transcript.ts";
import type { Scenario, ScenarioReport } from "./types.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

export interface RunOptions {
  scenarioId: string;
  repeat?: number;
  model?: string;
  agent?: string;
  keep?: boolean;
  outDir?: string;
  log?: (line: string) => void;
}

export async function runScenario(
  options: RunOptions
): Promise<ScenarioReport[]> {
  const log = options.log ?? ((line: string) => console.log(line));
  const scenarioPath = join(
    repoRoot,
    "evals",
    "scenarios",
    options.scenarioId,
    "scenario.json"
  );
  const scenario = JSON.parse(await readFile(scenarioPath, "utf8")) as Scenario;
  const fixture = scenario.fixture
    ? join(repoRoot, scenario.fixture)
    : undefined;
  const reports: ScenarioReport[] = [];

  for (let i = 0; i < (options.repeat ?? 1); i++) {
    const sandbox = await createSandbox({
      name: options.scenarioId,
      pluginPath: repoRoot,
      fixture,
      keep: options.keep,
    });
    try {
      for (const command of scenario.setup ?? []) {
        const setup = await sh("/bin/sh", ["-c", command], {
          cwd: sandbox.dir,
        });
        if (setup.code !== 0)
          throw new Error(
            "setup failed (" +
              setup.code +
              "): " +
              command +
              "\n" +
              setup.stderr
          );
      }
      const before = await snapshotWorkspace(sandbox.dir);
      const startedAt = new Date().toISOString();
      const start = Date.now();
      const args = [
        "run",
        "--standalone",
        "--archived",
        "--format",
        "json",
        "--auto",
        "--agent",
        options.agent ?? scenario.agent ?? "apple-dev",
        ...((options.model ?? scenario.model)
          ? ["--model", (options.model ?? scenario.model)!]
          : []),
        scenario.prompt,
      ];
      log(
        "[" +
          options.scenarioId +
          " #" +
          (i + 1) +
          "] opencode " +
          args.slice(0, 9).join(" ") +
          " ..."
      );
      let result = await sh("opencode", args, {
        cwd: sandbox.dir,
        timeoutMs: scenario.timeoutMs ?? 600_000,
      });
      // An empty transcript means the agent never started (infra flake, e.g. deps being reinstalled):
      // retry once instead of scoring it as agent behavior.
      if (result.code !== 0 && result.stdout.trim() === "") {
        log(
          "[" +
            options.scenarioId +
            " #" +
            (i + 1) +
            "] empty transcript (exit " +
            result.code +
            "), retrying once ..."
        );
        result = await sh("opencode", args, {
          cwd: sandbox.dir,
          timeoutMs: scenario.timeoutMs ?? 600_000,
        });
      }
      const durationMs = Date.now() - start;
      const after = await snapshotWorkspace(sandbox.dir);
      const transcript = parseTranscript(result.stdout);
      const changedPaths = diffSnapshots(before, after);
      const assertionResults = evaluateAssertions(scenario.assertions, {
        transcript,
        exitCode: result.code,
        changedPaths,
        workdir: sandbox.dir,
        fileContents: await prepareFileAssertions(
          scenario.assertions,
          sandbox.dir
        ),
      });
      const score = scoreResults(assertionResults);
      const reportDir = join(
        options.outDir ?? join(repoRoot, "evals", "results"),
        new Date().toISOString().replace(/[:.]/g, "-") +
          "-" +
          options.scenarioId +
          (i > 0 ? "-run" + (i + 1) : "")
      );
      await mkdir(reportDir, { recursive: true });
      const transcriptPath = join(reportDir, "transcript.jsonl");
      await writeFile(transcriptPath, result.stdout);
      if (result.stderr.trim())
        await writeFile(join(reportDir, "stderr.log"), result.stderr);
      const report: ScenarioReport = {
        scenario: options.scenarioId,
        startedAt,
        durationMs,
        exitCode: result.code,
        sessionID: transcript.sessionID,
        assertions: assertionResults,
        score,
        passed: assertionResults.every((r) => r.ok),
        tokens: transcript.tokens,
        cost: transcript.cost,
        toolCalls: transcript.tools.length,
        transcriptPath,
        workdir: sandbox.dir,
      };
      await writeFile(
        join(reportDir, "report.json"),
        JSON.stringify(report, null, 2) + "\n"
      );
      await writeFile(
        join(reportDir, "report.md"),
        renderMarkdown(report, scenario)
      );
      log(
        "[" +
          options.scenarioId +
          " #" +
          (i + 1) +
          "] score " +
          score.toFixed(2) +
          (report.passed ? " PASS" : " FAIL") +
          " - " +
          reportDir
      );
      reports.push(report);
    } finally {
      await sandbox.cleanup();
    }
  }
  return reports;
}

function markdownCell(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ");
}

export function renderMarkdown(
  report: ScenarioReport,
  scenario: Scenario
): string {
  const lines = [
    "# Eval: " + report.scenario,
    "",
    scenario.description ?? "",
    "",
    "- Started: " + report.startedAt,
    "- Duration: " + (report.durationMs / 1000).toFixed(1) + "s",
    "- Exit code: " + report.exitCode,
    "- Tool calls: " + report.toolCalls,
    "- Tokens: in " +
      report.tokens.input +
      ", out " +
      report.tokens.output +
      ", reasoning " +
      report.tokens.reasoning,
    "- Score: " +
      report.score.toFixed(2) +
      " (" +
      (report.passed ? "PASS" : "FAIL") +
      ")",
    "",
    "| Assertion | Result | Detail |",
    "| --- | --- | --- |",
    ...report.assertions.map(
      (r) =>
        "| " +
        markdownCell(JSON.stringify(r.assertion)) +
        " | " +
        (r.ok ? "pass" : "FAIL") +
        " | " +
        markdownCell(r.detail) +
        " |"
    ),
    "",
    "Transcript: " + report.transcriptPath,
  ];
  return lines.join("\n") + "\n";
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      scenario: { type: "string" },
      repeat: { type: "string" },
      model: { type: "string" },
      agent: { type: "string" },
      keep: { type: "boolean", default: false },
      out: { type: "string" },
    },
  });
  if (!values.scenario) {
    console.error(
      "usage: bun evals/src/runner.ts --scenario <id> [--repeat N] [--model provider/model] [--agent id] [--keep] [--out dir]"
    );
    process.exitCode = 2;
    return;
  }
  const reports = await runScenario({
    scenarioId: values.scenario,
    repeat: values.repeat ? Number(values.repeat) : 1,
    model: values.model,
    agent: values.agent,
    keep: values.keep,
    outDir: values.out,
  });
  if (reports.some((r) => !r.passed)) process.exitCode = 1;
}

if (import.meta.main) void main();
