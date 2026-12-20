import { describe, expect, test } from "bun:test";
import { firstBooted, parseSimDevices } from "../src/lib/sim.ts";

const sample = JSON.stringify({
  devices: {
    "com.apple.CoreSimulator.SimRuntime.iOS-26-0": [
      { udid: "AAA", state: "Shutdown", name: "iPhone 17" },
      { udid: "BBB", state: "Booted", name: "Tallylane Verify" },
    ],
  },
});

describe("sim parsing", () => {
  test("lists every device with its state", () => {
    expect(parseSimDevices(sample)).toEqual([
      { udid: "AAA", state: "Shutdown", name: "iPhone 17" },
      { udid: "BBB", state: "Booted", name: "Tallylane Verify" },
    ]);
  });

  test("finds the first booted device", () => {
    expect(firstBooted(sample)).toBe("BBB");
  });

  test("returns undefined for invalid json or no booted device", () => {
    expect(parseSimDevices("not json")).toEqual([]);
    expect(firstBooted(JSON.stringify({ devices: {} }))).toBeUndefined();
  });
});
