import { describe, expect, test } from "bun:test";
import { render } from "../src/lib/exec.ts";

describe("render", () => {
  test("returns trimmed stdout on success", () => {
    expect(render({ stdout: " hello \n", stderr: "", code: 0 })).toEqual({
      content: "hello",
    });
  });

  test("reports the exit code and both streams on failure", () => {
    const { content } = render({ stdout: "partial", stderr: "boom", code: 65 });
    expect(content).toBe("exit 65\npartial\nboom");
  });

  test("falls back to a placeholder when there is no output", () => {
    expect(render({ stdout: "", stderr: "", code: 0 })).toEqual({
      content: "(no output)",
    });
    expect(render({ stdout: "", stderr: "", code: 1 })).toEqual({
      content: "exit 1\n(no output)",
    });
  });
});
