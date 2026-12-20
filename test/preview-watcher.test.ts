import { describe, expect, test } from "bun:test";
import { shouldIgnorePath } from "../src/lib/preview/watcher.ts";

describe("package watcher path filter", () => {
  test("ignores build, git and swiftpm directories", () => {
    expect(shouldIgnorePath(".build/checkouts/App/Sources/View.swift")).toBe(
      true
    );
    expect(shouldIgnorePath("Sources/.git/objects/x.swift")).toBe(true);
    expect(shouldIgnorePath(".swiftpm/xcode/package.xcworkspace/x.swift")).toBe(
      true
    );
  });

  test("keeps ordinary package sources", () => {
    expect(shouldIgnorePath("Sources/App/ContentView.swift")).toBe(false);
    expect(shouldIgnorePath("Tests/AppTests/ContentViewTests.swift")).toBe(
      false
    );
  });
});
