import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { join } from "node:path";
import {
  loadPackageInfo,
  packageIdentity,
  previewScratchRoot,
  resolveDeploymentTarget,
  resolvePackageModule,
  selectLibraryProduct,
} from "../src/lib/preview/package.ts";

const manifest = {
  name: "Demo",
  platforms: [{ platformName: "ios", version: "16.4" }],
  products: [
    { name: "DemoKit", type: { library: ["automatic"] }, targets: ["Demo"] },
    { name: "Demo", type: { library: ["automatic"] }, targets: ["Demo"] },
    {
      name: "Everything",
      type: { library: ["automatic"] },
      targets: ["Demo", "Other"],
    },
    { name: "DemoDynamic", type: { library: ["dynamic"] }, targets: ["Demo"] },
  ],
  targets: [
    { name: "Demo", type: "regular" },
    { name: "DemoTests", type: "test" },
  ],
};

describe("package introspection", () => {
  test("resolves the target's module name from swift package describe", () => {
    expect(
      resolvePackageModule(
        {
          targets: [
            { name: "Demo", c99name: "DemoModule" },
            { name: "Other", module_name: "OtherModule" },
          ],
        },
        "Demo"
      )
    ).toBe("DemoModule");
    expect(() => resolvePackageModule({ targets: [] }, "Missing")).toThrow(
      "not found"
    );
  });

  test("prefers a product named like the target and rejects dynamic-only products", () => {
    expect(selectLibraryProduct(manifest, "Demo")).toBe("Demo");
    expect(
      selectLibraryProduct(
        {
          products: [
            { name: "Small", targets: ["Demo"] },
            { name: "Bigger", targets: ["Demo", "X"] },
          ],
        },
        "Demo"
      )
    ).toBe("Small");
    expect(
      selectLibraryProduct(
        {
          products: [
            { name: "Zeta", targets: ["Demo"] },
            { name: "Alpha", targets: ["Demo"] },
          ],
        },
        "Demo"
      )
    ).toBe("Alpha");
    expect(() =>
      selectLibraryProduct(
        {
          products: [
            {
              name: "OnlyDynamic",
              type: { library: ["dynamic"] },
              targets: ["Demo"],
            },
          ],
        },
        "Demo"
      )
    ).toThrow("only dynamic library products");
  });

  test("resolves the deployment target with a floor of 17", () => {
    expect(resolveDeploymentTarget(manifest)).toBe("17.0");
    expect(
      resolveDeploymentTarget({
        platforms: [{ platformName: "ios", version: "18.2" }],
      })
    ).toBe("18.2");
    expect(resolveDeploymentTarget({})).toBe("17.0");
    expect(
      resolveDeploymentTarget({
        platforms: [{ platformName: "macos", version: "14.0" }],
      })
    ).toBe("17.0");
  });

  test("hashes the scratch identity deterministically", () => {
    const identity = packageIdentity({
      packageSwiftPath: "/tmp/App/Package.swift",
      packageModule: "App",
      previewFilters: [],
    });
    expect(identity).toBe(
      packageIdentity({
        packageSwiftPath: "/tmp/App/Package.swift",
        packageModule: "App",
        previewFilters: [],
      })
    );
    expect(identity).not.toBe(
      packageIdentity({
        packageSwiftPath: "/tmp/App/Package.swift",
        packageModule: "App",
        previewFilters: ["Detail"],
      })
    );
    const root = previewScratchRoot("/tmp", identity);
    const digest = createHash("sha256")
      .update(identity)
      .digest("hex")
      .slice(0, 12);
    expect(root).toBe(join("/tmp", "swiftui-preview-browser", digest));
  });

  test("loads package info through swift package dump-package and describe", async () => {
    const calls: string[][] = [];
    const info = await loadPackageInfo(
      "/tmp/App",
      "Demo",
      async (command, args) => {
        calls.push([command, ...args]);
        if (args.includes("dump-package"))
          return { code: 0, stdout: JSON.stringify(manifest), stderr: "" };
        return {
          code: 0,
          stdout: JSON.stringify({
            name: "Demo",
            targets: [{ name: "Demo", c99name: "DemoModule" }],
          }),
          stderr: "",
        };
      }
    );
    expect(info).toEqual({
      packageName: "Demo",
      moduleName: "DemoModule",
      productName: "Demo",
      deploymentTarget: "17.0",
    });
    expect(calls[0]).toEqual([
      "swift",
      "package",
      "dump-package",
      "--package-path",
      "/tmp/App",
    ]);
    expect(calls[1]).toEqual([
      "swift",
      "package",
      "--package-path",
      "/tmp/App",
      "describe",
      "--type",
      "json",
    ]);
  });

  test("keeps SwiftPM scratch artifacts out of the package when a scratch path is given", async () => {
    const calls: string[][] = [];
    await loadPackageInfo(
      "/tmp/App",
      "Demo",
      async (command, args) => {
        calls.push([command, ...args]);
        if (args.includes("dump-package"))
          return { code: 0, stdout: JSON.stringify(manifest), stderr: "" };
        return {
          code: 0,
          stdout: JSON.stringify({
            name: "Demo",
            targets: [{ name: "Demo", c99name: "DemoModule" }],
          }),
          stderr: "",
        };
      },
      "/tmp/scratch"
    );
    expect(calls[0]).toEqual([
      "swift",
      "package",
      "dump-package",
      "--package-path",
      "/tmp/App",
      "--scratch-path",
      "/tmp/scratch",
    ]);
    expect(calls[1]).toEqual([
      "swift",
      "package",
      "--package-path",
      "/tmp/App",
      "--scratch-path",
      "/tmp/scratch",
      "describe",
      "--type",
      "json",
    ]);
  });

  test("surfaces swift package failures", async () => {
    await expect(
      loadPackageInfo("/tmp/App", "Demo", async () => ({
        code: 1,
        stdout: "",
        stderr: "boom",
      }))
    ).rejects.toThrow("dump-package failed");
  });
});
