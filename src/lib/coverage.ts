export interface CoverageTotals {
  /** Fraction 0..1 of functions covered. */
  functions: number;
  /** Fraction 0..1 of lines covered. */
  lines: number;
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
 * Read the "All files" totals from Bun's text coverage report.
 *
 * Bun's own `coverageThreshold` is applied per file, so one weakly covered
 * file fails the run even when the suite total is healthy. The gate parses the
 * totals and enforces them globally instead.
 */
export function parseCoverageTotals(
  output: string
): CoverageTotals | undefined {
  for (const line of output.split("\n")) {
    const cells = line.split("|").map((cell) => cell.trim());
    if (cells[0] !== "All files") continue;
    const numbers = cells
      .slice(1)
      .filter((cell) => /^\d+(\.\d+)?$/.test(cell))
      .map(Number);
    if (numbers.length < 2) return undefined;
    return { functions: numbers[0] / 100, lines: numbers[1] / 100 };
  }
  return undefined;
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
