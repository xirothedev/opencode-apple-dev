export interface CoverageTotals {
  /** Fraction 0..1 of functions covered. */
  functions: number;
  /** Fraction 0..1 of lines covered. */
  lines: number;
  /** Raw function counts, for reporting. */
  functionCounts?: Counts;
  /** Raw line counts, for reporting. */
  lineCounts?: Counts;
}

export interface Counts {
  covered: number;
  total: number;
}

export interface CoverageThreshold {
  functions: number;
  lines: number;
}

/** Global minimums for the whole suite. */
export const COVERAGE_THRESHOLD: CoverageThreshold = {
  functions: 0.9,
  lines: 0.85,
};

/**
 * Sum the counts in an lcov report into suite-wide totals.
 *
 * Bun's text report "All files" row is the unweighted mean of the per-file
 * percentages, so one tiny weakly covered file drags it down even when the
 * suite total is healthy. The gate reads lcov instead and enforces weighted
 * totals. Bun's own `coverageThreshold` is applied per file, which is why the
 * gate exists at all.
 */
export function parseLcovTotals(lcov: string): CoverageTotals | undefined {
  let lines = { covered: 0, total: 0 };
  let functions = { covered: 0, total: 0 };
  let records = 0;
  for (const line of lcov.split("\n")) {
    if (line === "end_of_record") {
      records++;
      continue;
    }
    const separator = line.indexOf(":");
    if (separator < 0) continue;
    const key = line.slice(0, separator);
    const value = Number(line.slice(separator + 1));
    if (!Number.isFinite(value)) continue;
    switch (key) {
      case "LF":
        lines.total += value;
        break;
      case "LH":
        lines.covered += value;
        break;
      case "FNF":
        functions.total += value;
        break;
      case "FNH":
        functions.covered += value;
        break;
    }
  }
  if (records === 0 || lines.total === 0) return undefined;
  return {
    functions: functions.total ? functions.covered / functions.total : 1,
    lines: lines.covered / lines.total,
    functionCounts: functions,
    lineCounts: lines,
  };
}

/** Human-readable failures, empty when the totals meet the threshold. */
export function coverageFailures(
  totals: CoverageTotals,
  threshold: CoverageThreshold = COVERAGE_THRESHOLD
): string[] {
  const failures: string[] = [];
  if (totals.functions < threshold.functions) {
    failures.push(
      `functions ${(totals.functions * 100).toFixed(2)}% < ${(threshold.functions * 100).toFixed(2)}%`
    );
  }
  if (totals.lines < threshold.lines) {
    failures.push(
      `lines ${(totals.lines * 100).toFixed(2)}% < ${(threshold.lines * 100).toFixed(2)}%`
    );
  }
  return failures;
}
