import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  COVERAGE_THRESHOLD,
  coverageFailures,
  parseLcovTotals,
} from "../src/lib/coverage.ts";

const coverageDir = mkdtempSync(join(tmpdir(), "opencode-apple-dev-coverage-"));
try {
  const result = spawnSync(
    process.execPath,
    [
      "test",
      "--coverage",
      "--coverage-reporter=lcov",
      `--coverage-dir=${coverageDir}`,
    ],
    { encoding: "utf8" }
  );
  process.stdout.write(result.stdout ?? "");
  process.stderr.write(result.stderr ?? "");

  if (result.status !== 0) process.exit(result.status ?? 1);

  const totals = parseLcovTotals(
    readFileSync(join(coverageDir, "lcov.info"), "utf8")
  );
  if (!totals) {
    console.error("coverage-gate: could not read totals from the lcov report");
    process.exit(1);
  }

  const failures = coverageFailures(totals);
  if (failures.length) {
    console.error(
      `coverage-gate: below threshold (${failures.join(", ")}); required ${COVERAGE_THRESHOLD.lines * 100}% lines and ${COVERAGE_THRESHOLD.functions * 100}% functions`
    );
    process.exit(1);
  }

  console.log(
    `coverage-gate: ok - ${(totals.lines * 100).toFixed(2)}% lines (${totals.lineCounts?.covered}/${totals.lineCounts?.total}), ${(totals.functions * 100).toFixed(2)}% functions (${totals.functionCounts?.covered}/${totals.functionCounts?.total})`
  );
} finally {
  rmSync(coverageDir, { recursive: true, force: true });
}
