import { describe, expect, test } from "bun:test";
import {
  COVERAGE_THRESHOLD,
  coverageFailures,
  parseLcovTotals,
} from "../src/lib/coverage.ts";

const lcov = `TN:
SF:src/lib/exec.ts
FNF:2
FNH:1
LF:10
LH:8
end_of_record
SF:src/lib/sim.ts
FNF:8
FNH:7
LF:90
LH:80
end_of_record
`;

describe("parseLcovTotals", () => {
  test("sums line and function counts across records", () => {
    expect(parseLcovTotals(lcov)).toEqual({
      functions: 0.8,
      lines: 88 / 100,
      functionCounts: { covered: 8, total: 10 },
      lineCounts: { covered: 88, total: 100 },
    });
  });

  test("is weighted by count, not by file", () => {
    const totals = parseLcovTotals(lcov);
    expect(totals?.lines).toBe(0.88);
    // The mean of the per-file percentages would be (80 + 88.89) / 2.
    expect(totals?.lines).not.toBeCloseTo((0.8 + 80 / 90) / 2, 4);
  });

  test("treats a report without functions as fully covered", () => {
    const totals = parseLcovTotals("SF:a.ts\nLF:4\nLH:2\nend_of_record\n");
    expect(totals?.functions).toBe(1);
    expect(totals?.lines).toBe(0.5);
  });

  test("returns undefined without records", () => {
    expect(parseLcovTotals("")).toBe(undefined);
  });

  test("returns undefined without line counts", () => {
    expect(parseLcovTotals("SF:a.ts\nend_of_record\n")).toBe(undefined);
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
