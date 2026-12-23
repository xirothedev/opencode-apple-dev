import { describe, expect, test } from "bun:test";
import { parsePreviewBrowserArgs } from "../src/lib/preview/cli.ts";

describe("preview browser cli", () => {
  test("parses the required arguments with watch on by default", () => {
    expect(
      parsePreviewBrowserArgs([
        "/tmp/App/Package.swift",
        "--package-target",
        "App",
        "--device",
        "UDID",
      ])
    ).toEqual({
      packagePath: "/tmp/App/Package.swift",
      packageTarget: "App",
      device: "UDID",
      previewFilters: [],
      watch: true,
    });
  });

  test("accepts -d, comma separated filters, repeated filters and --no-watch", () => {
    expect(
      parsePreviewBrowserArgs([
        "Package.swift",
        "--package-target",
        "App",
        "-d",
        "UDID",
        "--preview-filter",
        "StatusRow, Detail",
        "--preview-filter",
        "Empty_Previews",
        "--no-watch",
      ])
    ).toEqual({
      packagePath: "Package.swift",
      packageTarget: "App",
      device: "UDID",
      previewFilters: ["StatusRow", "Detail", "Empty_Previews"],
      watch: false,
    });
  });

  test("returns help for -h and --help", () => {
    expect(parsePreviewBrowserArgs(["-h"])).toBe("help");
    expect(parsePreviewBrowserArgs(["--help"])).toBe("help");
  });

  test("rejects missing values, unknown flags and invalid regexes", () => {
    expect(() =>
      parsePreviewBrowserArgs(["Package.swift", "--package-target", "App"])
    ).toThrow("--device");
    expect(() =>
      parsePreviewBrowserArgs(["--package-target", "App", "--device", "U"])
    ).toThrow("Package.swift");
    expect(() =>
      parsePreviewBrowserArgs([
        "Package.swift",
        "--package-target",
        "App",
        "--device",
        "U",
        "--wat",
      ])
    ).toThrow("unknown option: --wat");
    expect(() =>
      parsePreviewBrowserArgs([
        "Package.swift",
        "--package-target",
        "App",
        "--device",
        "U",
        "--preview-filter",
        "[unclosed",
      ])
    ).toThrow("invalid --preview-filter");
  });
});
