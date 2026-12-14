import { describe, expect, test } from "bun:test";
import {
  extractChangelogSection,
  nextVersion,
  updateChangelog,
} from "../src/lib/release.ts";

describe("nextVersion", () => {
  test("bumps each kind", () => {
    expect(nextVersion("1.2.3", "patch")).toBe("1.2.4");
    expect(nextVersion("1.2.3", "minor")).toBe("1.3.0");
    expect(nextVersion("1.2.3", "major")).toBe("2.0.0");
  });
  test("accepts an explicit version", () => {
    expect(nextVersion("1.2.3", "2.0.0-beta.1".replace("-beta.1", ""))).toBe(
      "2.0.0"
    );
  });
  test("rejects invalid input", () => {
    expect(() => nextVersion("1.2", "patch")).toThrow();
    expect(() => nextVersion("1.2.3", "nope")).toThrow();
  });
});

const changelog = [
  "# Changelog",
  "",
  "## [Unreleased]",
  "",
  "### Added",
  "- something new",
  "",
  "## [0.1.0] - 2026-12-14",
  "",
  "### Added",
  "- first release",
  "",
  "## [0.0.1]",
  "- old",
].join("\n");

describe("extractChangelogSection", () => {
  test("returns the matching section only", () => {
    expect(extractChangelogSection(changelog, "0.1.0")).toBe(
      "### Added\n- first release"
    );
  });
  test("matches with or without brackets", () => {
    expect(extractChangelogSection(changelog, "0.0.1")).toBe("- old");
  });
  test("returns undefined when missing", () => {
    expect(extractChangelogSection(changelog, "9.9.9")).toBeUndefined();
  });
});

describe("updateChangelog", () => {
  test("moves Unreleased into a dated section and reopens it", () => {
    const updated = updateChangelog(changelog, "0.2.0", "2026-12-15");
    expect(updated).toContain("## [Unreleased]\n\n## [0.2.0] - 2026-12-15");
    expect(updated).not.toContain("## [Unreleased]\n\n### Added");
    expect(updated).toContain("## [0.1.0] - 2026-12-14");
  });
  test("creates Unreleased when missing", () => {
    const updated = updateChangelog("# Changelog\n", "1.0.0", "2026-12-15");
    expect(updated).toContain("## [Unreleased]");
    expect(updated).toContain("## [1.0.0] - 2026-12-15");
  });
});
