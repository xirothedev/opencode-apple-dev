import { spawnSync } from "node:child_process";
import {
  COVERAGE_THRESHOLD,
  coverageFailures,
  parseCoverageTotals,
} from "../src/lib/coverage.ts";

const result = spawnSync(process.execPath, ["test", "--coverage"], {
  encoding: "utf8",
});
process.stdout.write(result.stdout ?? "");
process.stderr.write(result.stderr ?? "");

if (result.status !== 0) process.exit(result.status ?? 1);

const totals = parseCoverageTotals(`${result.stdout}${result.stderr}`);
if (!totals) {
  console.error("coverage-gate: could not find the All files row");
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
  `coverage-gate: ok - ${(totals.lines * 100).toFixed(2)}% lines, ${(totals.functions * 100).toFixed(2)}% functions`
);
