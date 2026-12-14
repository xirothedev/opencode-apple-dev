import { describe, expect, test } from "bun:test";
import { BROWSER_CANDIDATES, findBrowser } from "../scripts/render-diagrams.ts";

describe("findBrowser", () => {
  test("returns the first existing candidate", () => {
    const exists = (path: string) => path === BROWSER_CANDIDATES[1];
    expect(findBrowser(BROWSER_CANDIDATES, exists)).toBe(BROWSER_CANDIDATES[1]);
  });

  test("returns undefined when no browser exists", () => {
    expect(findBrowser(BROWSER_CANDIDATES, () => false)).toBeUndefined();
  });
});
