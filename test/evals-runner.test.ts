import { describe, expect, test } from "bun:test";
import { renderMarkdown } from "../evals/src/runner.ts";
import type { Scenario, ScenarioReport } from "../evals/src/types.ts";

const scenario: Scenario = {
  prompt: "do it",
  description: "desc",
  assertions: [],
};

const report: ScenarioReport = {
  scenario: "table",
  startedAt: "2026-12-15T00:00:00Z",
  durationMs: 1000,
  exitCode: 0,
  assertions: [
    {
      assertion: { type: "workspace.unchanged" },
      ok: false,
      weight: 1,
      detail: "a|b \\ c\nd",
    },
  ],
  score: 0,
  passed: false,
  tokens: { input: 1, output: 2, reasoning: 0 },
  cost: 0,
  toolCalls: 0,
  transcriptPath: "/tmp/transcript.jsonl",
  workdir: "/tmp/work",
};

describe("renderMarkdown", () => {
  test("keeps assertion detail in one escaped table cell", () => {
    const markdown = renderMarkdown(report, scenario);
    const row = markdown
      .split("\n")
      .find(
        (line) => line.startsWith("| ") && line.includes("workspace.unchanged")
      );
    expect(row).toBeDefined();
    expect(row).toContain("a\\|b \\\\ c d");
  });
});
