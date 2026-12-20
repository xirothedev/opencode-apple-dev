import { describe, expect, test } from "bun:test";
import {
  buildTargetArgs,
  wrapperBuildArgs,
  wrapperTestArgs,
  xcodebuildBuildArgs,
  xcodebuildTestArgs,
} from "../src/lib/xcodebuild.ts";

describe("buildTargetArgs", () => {
  test("prefers an explicit workspace", () => {
    expect(
      buildTargetArgs(
        { workspace: "/w.xcworkspace" },
        { xcodeproj: "/p.xcodeproj" }
      )
    ).toEqual(["-workspace", "/w.xcworkspace"]);
  });

  test("falls back to a detected project", () => {
    expect(buildTargetArgs({}, { xcodeproj: "/p.xcodeproj" })).toEqual([
      "-project",
      "/p.xcodeproj",
    ]);
  });

  test("returns undefined without any target", () => {
    expect(buildTargetArgs({}, {})).toBeUndefined();
  });
});

describe("xcodebuild args", () => {
  test("builds with scheme, configuration and destination", () => {
    const args = xcodebuildBuildArgs(
      {
        scheme: "App",
        destination: "platform=iOS Simulator,id=BBB",
        release: true,
      },
      { xcodeproj: "/p" }
    );
    expect(args).toEqual([
      "-project",
      "/p",
      "-scheme",
      "App",
      "-configuration",
      "Release",
      "-destination",
      "platform=iOS Simulator,id=BBB",
      "build",
    ]);
  });

  test("requires a scheme", () => {
    expect(xcodebuildBuildArgs({}, { xcodeproj: "/p" })).toBeUndefined();
  });

  test("adds only-testing filters", () => {
    const args = xcodebuildTestArgs(
      { scheme: "App", onlyTesting: ["AppTests/Foo"] },
      { xcodeproj: "/p" }
    );
    expect(args).toEqual([
      "-project",
      "/p",
      "-scheme",
      "App",
      "test",
      "-only-testing:AppTests/Foo",
    ]);
  });
});

describe("wrapper args", () => {
  test("build flags", () => {
    expect(wrapperBuildArgs({ force: true, release: true })).toEqual([
      "build",
      "--force",
      "--release",
    ]);
    expect(wrapperBuildArgs({})).toEqual(["build"]);
  });

  test("test requires a selection", () => {
    expect(wrapperTestArgs({})).toBeUndefined();
    expect(wrapperTestArgs({ all: true, keepBooted: true })).toEqual([
      "test",
      "--all",
      "--keep-booted",
    ]);
    expect(wrapperTestArgs({ onlyTesting: ["A/B", "C/D"] })).toEqual([
      "test",
      "--only-testing",
      "A/B",
      "--only-testing",
      "C/D",
    ]);
  });
});
