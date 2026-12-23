import { describe, expect, test } from "bun:test";
import {
  orcaEmulatorArgs,
  orcaFallbackHint,
  resolveOrcaCommand,
} from "../src/lib/orca.ts";

const has =
  (...names: string[]) =>
  (name: string) =>
    names.includes(name);

describe("resolveOrcaCommand", () => {
  test("prefers the command Orca exported for the session", () => {
    expect(
      resolveOrcaCommand({ ORCA_CLI_COMMAND: "/custom/orca" }, has("orca"))
    ).toBe("/custom/orca");
  });

  test("uses orca-dev in a dev checkout", () => {
    expect(
      resolveOrcaCommand(
        { ORCA_DEV_REPO_ROOT: "/repo" },
        has("orca-dev", "orca")
      )
    ).toBe("orca-dev");
  });

  test("uses the installed binary on macOS", () => {
    expect(resolveOrcaCommand({}, has("orca"), "darwin")).toBe("orca");
  });

  test("never uses a bare orca on linux (GNOME screen reader)", () => {
    expect(resolveOrcaCommand({}, has("orca"), "linux")).toBeUndefined();
    expect(
      resolveOrcaCommand({ ORCA_CLI_COMMAND: "orca-ide" }, has("orca"), "linux")
    ).toBe("orca-ide");
  });

  test("returns undefined when nothing is installed", () => {
    expect(resolveOrcaCommand({}, has())).toBeUndefined();
  });
});

describe("orcaEmulatorArgs", () => {
  test("tap needs coordinates", () => {
    expect(orcaEmulatorArgs({ action: "tap" })).toBeUndefined();
    expect(orcaEmulatorArgs({ action: "tap", x: 0.5, y: 0.8 })).toEqual([
      "emulator",
      "tap",
      "0.5",
      "0.8",
      "--json",
    ]);
  });

  test("passes the device before --json", () => {
    expect(orcaEmulatorArgs({ action: "ax", device: "iPhone 16 Pro" })).toEqual(
      ["emulator", "ax", "--device", "iPhone 16 Pro", "--json"]
    );
  });

  test("type, gesture, button, rotate", () => {
    expect(orcaEmulatorArgs({ action: "type", text: "hello" })).toEqual([
      "emulator",
      "type",
      "hello",
      "--json",
    ]);
    expect(orcaEmulatorArgs({ action: "gesture", gesture: "[]" })).toEqual([
      "emulator",
      "gesture",
      "[]",
      "--json",
    ]);
    expect(orcaEmulatorArgs({ action: "button", button: "home" })).toEqual([
      "emulator",
      "button",
      "home",
      "--json",
    ]);
    expect(
      orcaEmulatorArgs({ action: "rotate", orientation: "landscape_left" })
    ).toEqual(["emulator", "rotate", "landscape_left", "--json"]);
  });

  test("exec forwards the raw serve-sim command", () => {
    expect(
      orcaEmulatorArgs({ action: "exec", command: "ca-debug blended on" })
    ).toEqual([
      "emulator",
      "exec",
      "--command",
      "ca-debug blended on",
      "--json",
    ]);
  });

  test("rejects unknown actions and missing fields", () => {
    expect(orcaEmulatorArgs({ action: "nope" })).toBeUndefined();
    expect(orcaEmulatorArgs({ action: "exec" })).toBeUndefined();
    expect(orcaEmulatorArgs({ action: "attach" })).toBeUndefined();
  });
});

describe("orcaFallbackHint", () => {
  test("points UI actions at XcodeBuildMCP or XCUITest", () => {
    expect(orcaFallbackHint("tap")).toContain("XcodeBuildMCP");
    expect(orcaFallbackHint("ax")).toContain("describe_ui");
    expect(orcaFallbackHint("list")).toContain("apple_sim");
    expect(orcaFallbackHint("unknown")).toContain("Orca");
  });
});
