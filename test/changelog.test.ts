import { describe, expect, test } from "bun:test";
import {
  addEntry,
  normalizeType,
  validateChangelog,
} from "../src/lib/changelog.ts";

const base = [
  "# Changelog",
  "",
  "## [Unreleased]",
  "",
  "## [0.1.0] - 2026-12-14",
  "",
  "### Added",
  "- first",
].join("\n");

describe("normalizeType", () => {
  test("maps conventional commit types", () => {
    expect(normalizeType("feat")).toBe("Added");
    expect(normalizeType("fix")).toBe("Fixed");
    expect(normalizeType("security")).toBe("Security");
    expect(normalizeType("nope")).toBeUndefined();
  });
});

describe("addEntry", () => {
  test("creates the section under Unreleased", () => {
    const updated = addEntry(base, "feat", "a new tool");
    expect(updated).toContain(
      "## [Unreleased]\n\n### Added\n- a new tool\n\n## [0.1.0]"
    );
  });

  test("appends to an existing section and keeps entries ordered", () => {
    const once = addEntry(base, "fix", "first fix");
    const twice = addEntry(once, "fix", "second fix");
    expect(twice.indexOf("first fix")).toBeLessThan(
      twice.indexOf("second fix")
    );
    expect(twice.match(/### Fixed/g)?.length).toBe(1);
  });

  test("adds Unreleased when missing and rejects unknown types", () => {
    const updated = addEntry("# Changelog\n\n## [1.0.0]\n", "added", "x");
    expect(updated.indexOf("## [Unreleased]")).toBeLessThan(
      updated.indexOf("## [1.0.0]")
    );
    expect(() => addEntry(base, "nope", "x")).toThrow();
  });
});

describe("validateChangelog", () => {
  test("accepts a well-formed changelog", () => {
    expect(validateChangelog(base)).toEqual([]);
  });
  test("reports malformed headings and sections", () => {
    const issues = validateChangelog("# Changelog\n## [1.0]\n### Stuff\n- x");
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.join("\n")).toContain("invalid version heading");
    expect(issues.join("\n")).toContain("unknown section");
    expect(issues.join("\n")).toContain("Unreleased");
  });
  test("reports duplicates", () => {
    const issues = validateChangelog(base + "\n## [0.1.0] - 2026-12-14\n");
    expect(issues.join("\n")).toContain("duplicate heading");
  });
});
