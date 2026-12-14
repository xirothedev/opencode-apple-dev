import { describe, expect, test } from "bun:test";
import {
  COVERAGE_THRESHOLD,
  coverageFailures,
  parseCoverageTotals,
} from "../src/lib/coverage.ts";

const report = `
---------------------------------|---------|---------|-------------------
File                             | % Funcs | % Lines | Uncovered Line #s
---------------------------------|---------|---------|-------------------
 All files                       |   92.20 |   86.98 |
 src/lib/exec.ts                 |   50.00 |   38.46 | 10-17
---------------------------------|---------|---------|-------------------
`;

describe("parseCoverageTotals", () => {
  test("reads the All files row as fractions", () => {
    expect(parseCoverageTotals(report)).toEqual({
      functions: 0.922,
      lines: 0.8698,
    });
  });

  test("ignores the empty trailing cell and uncovered line numbers", () => {
    const totals = parseCoverageTotals(" All files | 100.00 | 90.00 | 12-14\n");
    expect(totals).toEqual({ functions: 1, lines: 0.9 });
  });

  test("returns undefined without the All files row", () => {
    expect(
      parseCoverageTotals(" src/lib/exec.ts | 50.00 | 38.46 | 10-17")
    ).toBe(undefined);
  });

  test("returns undefined when the row has too few numbers", () => {
    expect(parseCoverageTotals(" All files | n/a | n/a |")).toBe(undefined);
  });
});

describe("coverageFailures", () => {
  test("passes totals at or above the threshold", () => {
    expect(coverageFailures(COVERAGE_THRESHOLD)).toEqual([]);
  });

  test("reports each metric below its threshold", () => {
    const failures = coverageFailures({
      functions: 0.5,
      lines: 0.5,
    });
    expect(failures).toHaveLength(2);
    expect(failures[0]).toContain("functions 50.00%");
    expect(failures[1]).toContain("lines 50.00%");
  });

  test("reports only the failing metric", () => {
    const failures = coverageFailures({
      functions: 0.95,
      lines: 0.5,
    });
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain("lines");
  });
});
