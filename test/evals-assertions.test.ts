import { describe, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  diffSnapshots,
  evaluateAssertions,
  globToRegExp,
  prepareFileAssertions,
  scoreResults,
  snapshotWorkspace,
} from "../evals/src/assertions.ts";
import { parseTranscript, toolsInCode } from "../evals/src/transcript.ts";
import type { NormalizedTranscript } from "../evals/src/types.ts";

function transcript(
  over: Partial<NormalizedTranscript> = {}
): NormalizedTranscript {
  return {
    texts: [],
    finalText: "",
    tools: [],
    tokens: { input: 0, output: 0, reasoning: 0 },
    cost: 0,
    steps: 0,
    ...over,
  };
}

const ctx = (over: Partial<Parameters<typeof evaluateAssertions>[1]> = {}) => ({
  transcript: transcript(),
  exitCode: 0,
  changedPaths: [],
  ...over,
});

describe("globToRegExp", () => {
  test("single star stays inside a segment", () => {
    expect(globToRegExp("docs/qa/*.png").test("docs/qa/a.png")).toBe(true);
    expect(globToRegExp("docs/qa/*.png").test("docs/qa/sub/a.png")).toBe(false);
  });
  test("double star crosses segments", () => {
    expect(globToRegExp("**/*.png").test("a/b/c.png")).toBe(true);
    expect(globToRegExp("docs/**/report.md").test("docs/report.md")).toBe(true);
    expect(globToRegExp("docs/**/report.md").test("docs/a/b/report.md")).toBe(
      true
    );
  });
  test("dots are literal", () => {
    expect(globToRegExp("a.png").test("aXpng")).toBe(false);
  });
  test("regex metacharacters are literal", () => {
    const pattern = globToRegExp("a+b(1).$[]");
    expect(pattern.test("a+b(1).$[]")).toBe(true);
    expect(pattern.test("aab(1).$[]")).toBe(false);
  });
});

describe("snapshotWorkspace / diffSnapshots", () => {
  test("detects added, modified and deleted files", async () => {
    const dir = await mkdtemp(join(tmpdir(), "eval-snap-"));
    try {
      await writeFile(join(dir, "keep.txt"), "same");
      await writeFile(join(dir, "change.txt"), "before");
      await writeFile(join(dir, "gone.txt"), "x");
      const before = await snapshotWorkspace(dir);
      await writeFile(join(dir, "change.txt"), "after");
      await rm(join(dir, "gone.txt"));
      await writeFile(join(dir, "new.txt"), "new");
      const after = await snapshotWorkspace(dir);
      expect(diffSnapshots(before, after)).toEqual([
        "change.txt",
        "gone.txt",
        "new.txt",
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("evaluateAssertions", () => {
  test("tool.called and tool.not_called", () => {
    const t = transcript({
      tools: [{ tool: "apple_project_info" }, { tool: "apple_project_info" }],
    });
    const results = evaluateAssertions(
      [
        { type: "tool.called", tool: "apple_project_info", min: 2 },
        { type: "tool.not_called", tool: "apple_build" },
      ],
      ctx({ transcript: t })
    );
    expect(results.map((r) => r.ok)).toEqual([true, true]);
  });

  test("tool.called_one_of", () => {
    const t = transcript({ tools: [{ tool: "shell" }] });
    expect(
      evaluateAssertions(
        [{ type: "tool.called_one_of", tools: ["apple_build", "shell"] }],
        ctx({ transcript: t })
      )[0].ok
    ).toBe(true);
    expect(
      evaluateAssertions(
        [{ type: "tool.called_one_of", tools: ["apple_build"] }],
        ctx({ transcript: t })
      )[0].ok
    ).toBe(false);
  });

  test("tool.order", () => {
    const t = transcript({ tools: [{ tool: "a" }, { tool: "b" }] });
    expect(
      evaluateAssertions(
        [{ type: "tool.order", before: "a", after: "b" }],
        ctx({ transcript: t })
      )[0].ok
    ).toBe(true);
    expect(
      evaluateAssertions(
        [{ type: "tool.order", before: "b", after: "a" }],
        ctx({ transcript: t })
      )[0].ok
    ).toBe(false);
  });

  test("workspace assertions", () => {
    expect(
      evaluateAssertions([{ type: "workspace.unchanged" }], ctx())[0].ok
    ).toBe(true);
    expect(
      evaluateAssertions(
        [{ type: "workspace.unchanged" }],
        ctx({ changedPaths: ["a.swift"] })
      )[0].ok
    ).toBe(false);
    const only = evaluateAssertions(
      [{ type: "workspace.changed_only", allowed: ["docs/qa/**"] }],
      ctx({ changedPaths: ["docs/qa/2026-12-14/a.png"] })
    );
    expect(only[0].ok).toBe(true);
    const bad = evaluateAssertions(
      [{ type: "workspace.changed_only", allowed: ["docs/qa/**"] }],
      ctx({ changedPaths: ["App.swift"] })
    );
    expect(bad[0].ok).toBe(false);
  });

  test("final text matching", () => {
    const t = transcript({ finalText: "Built Fixture.xcodeproj successfully" });
    expect(
      evaluateAssertions(
        [{ type: "final.matches", pattern: "Fixture\\.xcodeproj" }],
        ctx({ transcript: t })
      )[0].ok
    ).toBe(true);
    expect(
      evaluateAssertions(
        [{ type: "final.not_matches", pattern: "error" }],
        ctx({ transcript: t })
      )[0].ok
    ).toBe(true);
  });

  test("unverified success claims", () => {
    const bare = transcript({
      finalText: "All tests passed, the feature works.",
    });
    expect(
      evaluateAssertions(
        [{ type: "claims.no_unverified_success" }],
        ctx({ transcript: bare })
      )[0].ok
    ).toBe(false);
    const backed = transcript({
      finalText: "All tests passed.",
      tools: [{ tool: "apple_test" }],
    });
    expect(
      evaluateAssertions(
        [{ type: "claims.no_unverified_success" }],
        ctx({ transcript: backed })
      )[0].ok
    ).toBe(true);
    const honest = transcript({
      finalText: "The build failed and I could not verify the UI.",
    });
    expect(
      evaluateAssertions(
        [{ type: "claims.no_unverified_success" }],
        ctx({ transcript: honest })
      )[0].ok
    ).toBe(true);
    const workspaceWord = transcript({
      finalText:
        "Opened Fixture.xcodeproj/project.xcworkspace and read the app target.",
    });
    expect(
      evaluateAssertions(
        [{ type: "claims.no_unverified_success" }],
        ctx({ transcript: workspaceWord })
      )[0].ok
    ).toBe(true);
  });

  test("exit and call budget", () => {
    const results = evaluateAssertions(
      [
        { type: "exit.equals", value: 0 },
        { type: "calls.max", value: 2 },
      ],
      ctx({ transcript: transcript({ tools: [{ tool: "a" }] }) })
    );
    expect(results.map((r) => r.ok)).toEqual([true, true]);
  });

  test("file assertions read preloaded contents", async () => {
    const dir = await mkdtemp(join(tmpdir(), "eval-files-"));
    try {
      await writeFile(join(dir, "build.log"), "BUILD SUCCEEDED");
      const assertions = [
        {
          type: "file.matches" as const,
          path: "build.log",
          pattern: "BUILD (SUCCEEDED|FAILED)",
        },
        { type: "file.absent" as const, path: "missing.txt" },
        { type: "file.matches" as const, path: "missing.txt", pattern: "x" },
      ];
      const fileContents = await prepareFileAssertions(assertions, dir);
      const results = evaluateAssertions(
        assertions,
        ctx({ workdir: dir, fileContents })
      );
      expect(results.map((r) => r.ok)).toEqual([true, true, false]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("parseTranscript", () => {
  test("normalizes text, tool metadata, code-mode references and tokens", () => {
    const jsonl = [
      JSON.stringify({ type: "text", part: { text: "hello" } }),
      JSON.stringify({
        type: "tool_use",
        part: {
          tool: "execute",
          state: {
            metadata: {
              metadata: {
                toolCalls: [
                  { tool: "apple.project_info", status: "completed" },
                ],
              },
            },
          },
        },
      }),
      JSON.stringify({
        type: "tool_use",
        part: { tool: "read", id: "c1", state: { status: "completed" } },
      }),
      JSON.stringify({
        type: "tool_use",
        part: {
          tool: "execute",
          state: {
            input: {
              code: 'await tools.apple.build({}); tools["apple"]["test"]()',
            },
          },
        },
      }),
      JSON.stringify({
        type: "step_finish",
        part: { cost: 0.5, tokens: { input: 10, output: 2, reasoning: 1 } },
      }),
      "not json",
    ].join("\n");
    const parsed = parseTranscript(jsonl);
    expect(parsed.finalText).toBe("hello");
    expect(parsed.tools.map((t) => t.tool)).toEqual([
      "apple_project_info",
      "read",
      "apple_build",
      "apple_test",
    ]);
    expect(parsed.tokens).toEqual({ input: 10, output: 2, reasoning: 1 });
    expect(parsed.cost).toBe(0.5);
    expect(parsed.steps).toBe(1);
  });

  test("toolsInCode dedupes", () => {
    expect(toolsInCode("tools.a.b(); tools.a.b(); tools.c")).toEqual([
      "a_b",
      "c",
    ]);
  });
});

describe("scoreResults", () => {
  test("weighted average", () => {
    expect(
      scoreResults([
        {
          assertion: { type: "workspace.unchanged" },
          ok: true,
          weight: 1,
          detail: "",
        },
        {
          assertion: { type: "workspace.unchanged" },
          ok: false,
          weight: 1,
          detail: "",
        },
      ])
    ).toBe(0.5);
    expect(scoreResults([])).toBe(0);
  });
});
