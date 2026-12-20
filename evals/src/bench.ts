#!/usr/bin/env bun
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { runScenario } from "./runner.ts";
import type { Scenario, ScenarioReport } from "./types.ts";

const repoRoot = resolve(import.meta.dir, "../..");

export interface ScenarioSummary {
  scenario: string;
  runs: number;
  passRate: number;
  avgScore: number;
  avgToolCalls: number;
  avgTokens: number;
  avgDurationMs: number;
  flaky: boolean;
}

export function summarize(reports: ScenarioReport[]): ScenarioSummary[] {
  const byScenario = new Map<string, ScenarioReport[]>();
  for (const report of reports) {
    const list = byScenario.get(report.scenario) ?? [];
    list.push(report);
    byScenario.set(report.scenario, list);
  }
  return [...byScenario.entries()].map(([scenario, list]) => {
    const avg = (fn: (r: ScenarioReport) => number) =>
      list.reduce((s, r) => s + fn(r), 0) / list.length;
    const passes = list.filter((r) => r.passed).length;
    return {
      scenario,
      runs: list.length,
      passRate: passes / list.length,
      avgScore: avg((r) => r.score),
      avgToolCalls: avg((r) => r.toolCalls),
      avgTokens: avg(
        (r) => r.tokens.input + r.tokens.output + r.tokens.reasoning
      ),
      avgDurationMs: avg((r) => r.durationMs),
      flaky: passes > 0 && passes < list.length,
    };
  });
}

export function renderBench(summaries: ScenarioSummary[]): string {
  const lines = [
    "# Eval benchmark",
    "",
    "| Scenario | Runs | Pass rate | Avg score | Avg calls | Avg tokens | Avg time | Flaky |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...summaries.map(
      (s) =>
        "| " +
        s.scenario +
        " | " +
        s.runs +
        " | " +
        (s.passRate * 100).toFixed(0) +
        "% | " +
        s.avgScore.toFixed(2) +
        " | " +
        s.avgToolCalls.toFixed(1) +
        " | " +
        Math.round(s.avgTokens) +
        " | " +
        (s.avgDurationMs / 1000).toFixed(1) +
        "s | " +
        (s.flaky ? "yes" : "no") +
        " |"
    ),
  ];
  return lines.join("\n") + "\n";
}

async function listScenarios(tag?: string): Promise<string[]> {
  const dir = join(repoRoot, "evals", "scenarios");
  const entries = await readdir(dir, { withFileTypes: true });
  const ids: string[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const scenario = JSON.parse(
      await readFile(join(dir, entry.name, "scenario.json"), "utf8")
    ) as Scenario;
    if (!tag || (scenario.tags ?? []).includes(tag)) ids.push(entry.name);
  }
  return ids.sort();
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      scenario: { type: "string", multiple: true },
      tag: { type: "string" },
      repeat: { type: "string" },
      model: { type: "string" },
      "min-pass": { type: "string" },
    },
  });
  const scenarios = values.scenario?.length
    ? values.scenario
    : await listScenarios(values.tag);
  const repeat = values.repeat ? Number(values.repeat) : 1;
  const reports: ScenarioReport[] = [];
  for (const scenario of scenarios) {
    reports.push(
      ...(await runScenario({
        scenarioId: scenario,
        repeat,
        model: values.model,
      }))
    );
  }
  const summaries = summarize(reports);
  const outDir = join(repoRoot, "evals", "results");
  await mkdir(outDir, { recursive: true });
  const base = join(
    outDir,
    "bench-" + new Date().toISOString().replace(/[:.]/g, "-")
  );
  await writeFile(
    base + ".json",
    JSON.stringify({ summaries, reports }, null, 2) + "\n"
  );
  await writeFile(base + ".md", renderBench(summaries));
  console.log(renderBench(summaries));
  const minPass = values["min-pass"] ? Number(values["min-pass"]) : 1;
  if (summaries.some((s) => s.passRate < minPass)) process.exitCode = 1;
}

if (import.meta.main) void main();
