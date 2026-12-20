import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { buildMontageArgs, qaPath } from "../src/lib/qa.ts";

describe("qaPath", () => {
  test("defaults to docs/qa/<date>", () => {
    expect(qaPath("/repo", "2026-12-14", "shot.png")).toBe(
      join("/repo", "docs", "qa", "2026-12-14", "shot.png")
    );
  });

  test("honors a project QA directory", () => {
    expect(qaPath("/repo", "2026-12-14", "shot.png", "/repo/qa")).toBe(
      join("/repo/qa", "2026-12-14", "shot.png")
    );
  });
});

describe("buildMontageArgs", () => {
  test("uses defaults for columns and width", () => {
    expect(
      buildMontageArgs({ images: ["a.png", "b.png"], output: "out.jpg" })
    ).toEqual([
      "montage",
      "a.png",
      "b.png",
      "-tile",
      "4x",
      "-geometry",
      "320x+4+4",
      "-background",
      "#666666",
      "out.jpg",
    ]);
  });

  test("passes explicit columns and width", () => {
    const args = buildMontageArgs({
      images: ["a.png"],
      output: "out.jpg",
      columns: 2,
      width: 500,
    });
    expect(args).toContain("2x");
    expect(args).toContain("500x+4+4");
  });
});
