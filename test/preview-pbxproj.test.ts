import { describe, expect, test } from "bun:test";
import {
  createPackageProjectFile,
  createSharedScheme,
  HOST_BUNDLE_ID,
  HOST_TARGET_NAME,
  objectId,
  PLUGIN_TARGET_NAME,
  SNAPSHOT_PREVIEWS_REVISION,
  SNAPSHOT_PREVIEWS_URL,
  targetObjectId,
} from "../src/lib/preview/pbxproj.ts";

const project = createPackageProjectFile({
  packageRelativePath: "../../App",
  packageProduct: "DemoKit",
  deploymentTarget: "17.0",
  hostSources: [
    "FocusedPreviewApp.swift",
    "PreviewBrowserEntries.swift",
    "PreviewBrowserConfiguration.swift",
  ],
  pluginSources: [
    "FocusedPreviewHotReloadRuntime.swift",
    "PreviewBrowserEntries.swift",
    "PreviewBrowserConfiguration.swift",
  ],
});

describe("generated Xcode project", () => {
  test("declares the host app and the reload dylib targets", () => {
    expect(project).toContain(HOST_TARGET_NAME + " */ = {");
    expect(project).toContain(PLUGIN_TARGET_NAME + " */ = {");
    expect(project).toContain(
      'productType = "com.apple.product-type.application";'
    );
    expect(project).toContain(
      'productType = "com.apple.product-type.library.dynamic";'
    );
    expect(project).toContain("isa = PBXNativeTarget;");
    expect(project.match(/isa = PBXNativeTarget;/g)?.length).toBe(2);
  });

  test("links the local product and SnapshotPreviewsCore in both targets", () => {
    expect(project).toContain("productName = DemoKit;");
    expect(project).toContain("productName = SnapshotPreviewsCore;");
    expect(project.match(/productName = DemoKit;/g)?.length).toBe(2);
    expect(project.match(/productName = SnapshotPreviewsCore;/g)?.length).toBe(
      2
    );
    expect(project).toContain(
      'repositoryURL = "' + SNAPSHOT_PREVIEWS_URL + '";'
    );
    expect(project).toContain("revision = " + SNAPSHOT_PREVIEWS_REVISION + ";");
    expect(project).toContain("relativePath = ../../App;");
  });

  test("uses simulator-safe settings", () => {
    expect(project).toContain(
      'PRODUCT_BUNDLE_IDENTIFIER = "' + HOST_BUNDLE_ID + '";'
    );
    expect(project).toContain("IPHONEOS_DEPLOYMENT_TARGET = 17.0;");
    expect(project).toContain("SWIFT_VERSION = 6.0;");
    expect(project).toContain("ENABLE_PREVIEWS = NO;");
    expect(project).toContain("-all_load");
    expect(project).toContain("DEAD_CODE_STRIPPING = NO;");
  });

  test("has balanced braces and a deterministic root object", () => {
    const open = (project.match(/{/g) ?? []).length;
    const close = (project.match(/}/g) ?? []).length;
    expect(open).toBe(close);
    expect(project).toContain(
      "rootObject = " + objectId("project") + " /* Project object */;"
    );
    expect(objectId("file:A.swift")).toMatch(/^[0-9A-F]{24}$/);
  });

  test("writes shared schemes that point at the generated targets", () => {
    const scheme = createSharedScheme({
      targetName: HOST_TARGET_NAME,
      productName: HOST_TARGET_NAME + ".app",
      projectName: HOST_TARGET_NAME,
    });
    expect(scheme).toContain(
      'BlueprintIdentifier = "' + targetObjectId(HOST_TARGET_NAME) + '"'
    );
    expect(scheme).toContain('BuildableName = "PreviewHost.app"');
    expect(scheme).toContain(
      'ReferencedContainer = "container:PreviewHost.xcodeproj"'
    );
  });
});
