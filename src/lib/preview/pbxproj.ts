import { createHash } from "node:crypto";

export const HOST_TARGET_NAME = "PreviewHost";
export const PLUGIN_TARGET_NAME = "PreviewReloadPlugin";
export const HOST_BUNDLE_ID = "dev.swiftui-preview-browser.host";
export const PLUGIN_BUNDLE_ID = "dev.swiftui-preview-browser.reload-plugin";
export const RELOAD_NOTIFICATION = "dev.swiftui-preview-browser.reload";
export const SNAPSHOT_PREVIEWS_URL =
  "https://github.com/EmergeTools/SnapshotPreviews-iOS.git";
export const SNAPSHOT_PREVIEWS_REVISION =
  "d42446f0439217941a4e3a2ca58a643c1ac328c4";

export interface PreviewProjectOptions {
  packageRelativePath: string;
  packageProduct: string;
  deploymentTarget: string;
  hostSources: string[];
  pluginSources: string[];
}

/** Deterministic 24 character hex object identifier for a pbxproj label. */
export function objectId(label: string): string {
  return createHash("sha256")
    .update(label)
    .digest("hex")
    .slice(0, 24)
    .toUpperCase();
}

export function targetObjectId(targetName: string): string {
  return objectId("target:" + targetName);
}

/**
 * The generated Xcode project: a PreviewHost app plus a PreviewReloadPlugin
 * dynamic library, both linking the local package product and
 * SnapshotPreviewsCore pinned to a revision.
 */
export function createPackageProjectFile(
  options: PreviewProjectOptions
): string {
  const host = HOST_TARGET_NAME;
  const plugin = PLUGIN_TARGET_NAME;
  const sourceFiles = [
    ...new Set([...options.hostSources, ...options.pluginSources]),
  ];

  const buildFiles: string[] = [];
  const fileReferences: string[] = [];
  const frameworksPhases: string[] = [];
  const groups: string[] = [];
  const nativeTargets: string[] = [];
  const sourcePhases: string[] = [];
  const buildConfigurations: string[] = [];
  const configurationLists: string[] = [];
  const localPackageReferences: string[] = [];
  const remotePackageReferences: string[] = [];
  const productDependencies: string[] = [];

  for (const file of sourceFiles) {
    fileReferences.push(
      "\t\t" +
        objectId("file:" + file) +
        " /* " +
        file +
        " */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = " +
        pbxValue(file) +
        '; sourceTree = "<group>"; };'
    );
  }
  fileReferences.push(
    "\t\t" +
      objectId("product:host") +
      " /* " +
      host +
      ".app */ = {isa = PBXFileReference; explicitFileType = wrapper.application; includeInIndex = 0; path = " +
      host +
      ".app; sourceTree = BUILT_PRODUCTS_DIR; };",
    "\t\t" +
      objectId("product:plugin") +
      " /* lib" +
      plugin +
      ".dylib */ = {isa = PBXFileReference; explicitFileType = compiled.mach-o.dylib; includeInIndex = 0; path = lib" +
      plugin +
      ".dylib; sourceTree = BUILT_PRODUCTS_DIR; };"
  );

  const targetSpecs = [
    {
      name: host,
      product: options.packageProduct,
      sources: options.hostSources,
      productRef: objectId("product:host"),
    },
    {
      name: plugin,
      product: options.packageProduct,
      sources: options.pluginSources,
      productRef: objectId("product:plugin"),
    },
  ];

  for (const spec of targetSpecs) {
    const targetSources = spec.sources.map((file) => {
      const buildFileId = objectId("build:" + spec.name + ":" + file);
      buildFiles.push(
        "\t\t" +
          buildFileId +
          " /* " +
          file +
          " in Sources */ = {isa = PBXBuildFile; fileRef = " +
          objectId("file:" + file) +
          " /* " +
          file +
          " */; };"
      );
      return "\t\t\t\t" + buildFileId + " /* " + file + " in Sources */,";
    });

    const frameworkBuildFiles: string[] = [];
    const frameworkEntries = [
      {
        productName: options.packageProduct,
        productRef: objectId(
          "product:" + spec.name + ":" + options.packageProduct
        ),
        package: objectId("package:local"),
      },
      {
        productName: "SnapshotPreviewsCore",
        productRef: objectId("product:" + spec.name + ":SnapshotPreviewsCore"),
        package: objectId("package:snapshotpreviews"),
      },
    ];
    for (const entry of frameworkEntries) {
      buildFiles.push(
        "\t\t" +
          objectId("build:framework:" + spec.name + ":" + entry.productName) +
          " /* " +
          entry.productName +
          " in Frameworks */ = {isa = PBXBuildFile; productRef = " +
          entry.productRef +
          " /* " +
          entry.productName +
          " */; };"
      );
      frameworkBuildFiles.push(
        "\t\t\t\t" +
          objectId("build:framework:" + spec.name + ":" + entry.productName) +
          " /* " +
          entry.productName +
          " in Frameworks */,"
      );
      productDependencies.push(
        [
          "\t\t" + entry.productRef + " /* " + entry.productName + " */ = {",
          "\t\t\tisa = XCSwiftPackageProductDependency;",
          "\t\t\tpackage = " + entry.package + ";",
          "\t\t\tproductName = " + pbxValue(entry.productName) + ";",
          "\t\t};",
        ].join("\n")
      );
    }

    const sourcesPhaseId = objectId("phase:sources:" + spec.name);
    const frameworksPhaseId = objectId("phase:frameworks:" + spec.name);
    sourcePhases.push(
      [
        "\t\t" + sourcesPhaseId + " /* Sources */ = {",
        "\t\t\tisa = PBXSourcesBuildPhase;",
        "\t\t\tbuildActionMask = 2147483647;",
        "\t\t\tfiles = (",
        ...targetSources,
        "\t\t\t);",
        "\t\t\trunOnlyForDeploymentPostprocessing = 0;",
        "\t\t};",
      ].join("\n")
    );
    frameworksPhases.push(
      [
        "\t\t" + frameworksPhaseId + " /* Frameworks */ = {",
        "\t\t\tisa = PBXFrameworksBuildPhase;",
        "\t\t\tbuildActionMask = 2147483647;",
        "\t\t\tfiles = (",
        ...frameworkBuildFiles,
        "\t\t\t);",
        "\t\t\trunOnlyForDeploymentPostprocessing = 0;",
        "\t\t};",
      ].join("\n")
    );

    nativeTargets.push(
      [
        "\t\t" + targetObjectId(spec.name) + " /* " + spec.name + " */ = {",
        "\t\t\tisa = PBXNativeTarget;",
        "\t\t\tbuildConfigurationList = " +
          objectId("config-list:target:" + spec.name) +
          ' /* Build configuration list for PBXNativeTarget "' +
          spec.name +
          '" */;',
        "\t\t\tbuildPhases = (",
        "\t\t\t\t" + sourcesPhaseId + " /* Sources */,",
        "\t\t\t\t" + frameworksPhaseId + " /* Frameworks */,",
        "\t\t\t);",
        "\t\t\tbuildRules = (",
        "\t\t\t);",
        "\t\t\tdependencies = (",
        "\t\t\t);",
        "\t\t\tname = " + spec.name + ";",
        "\t\t\tpackageProductDependencies = (",
        "\t\t\t\t" +
          objectId("product:" + spec.name + ":" + options.packageProduct) +
          " /* " +
          options.packageProduct +
          " */,",
        "\t\t\t\t" +
          objectId("product:" + spec.name + ":SnapshotPreviewsCore") +
          " /* SnapshotPreviewsCore */,",
        "\t\t\t);",
        "\t\t\tproductName = " + spec.name + ";",
        "\t\t\tproductReference = " +
          spec.productRef +
          " /* " +
          (spec.name === host ? host + ".app" : "lib" + plugin + ".dylib") +
          " */;",
        "\t\t\tproductType = " +
          pbxValue(
            spec.name === host
              ? "com.apple.product-type.application"
              : "com.apple.product-type.library.dynamic"
          ) +
          ";",
        "\t\t};",
      ].join("\n")
    );

    const targetSettings: Record<string, string | string[]> =
      spec.name === host
        ? {
            CURRENT_PROJECT_VERSION: "1",
            DEAD_CODE_STRIPPING: "NO",
            ENABLE_PREVIEWS: "NO",
            GENERATE_INFOPLIST_FILE: "YES",
            INFOPLIST_KEY_UILaunchScreen_Generation: "YES",
            INFOPLIST_KEY_UIApplicationSupportsIndirectInputEvents: "YES",
            IPHONEOS_DEPLOYMENT_TARGET: options.deploymentTarget,
            LD_RUNPATH_SEARCH_PATHS: [
              "$(inherited)",
              "@executable_path/Frameworks",
            ],
            MARKETING_VERSION: "1.0",
            OTHER_LDFLAGS: ["$(inherited)", "-all_load"],
            PRODUCT_BUNDLE_IDENTIFIER: HOST_BUNDLE_ID,
            PRODUCT_NAME: "$(TARGET_NAME)",
            SUPPORTED_PLATFORMS: "iphoneos iphonesimulator",
            SWIFT_EMIT_LOC_STRINGS: "YES",
            SWIFT_VERSION: "6.0",
            TARGETED_DEVICE_FAMILY: "1,2",
          }
        : {
            CURRENT_PROJECT_VERSION: "1",
            DEAD_CODE_STRIPPING: "NO",
            ENABLE_PREVIEWS: "NO",
            EXECUTABLE_PREFIX: "lib",
            GENERATE_INFOPLIST_FILE: "YES",
            IPHONEOS_DEPLOYMENT_TARGET: options.deploymentTarget,
            LD_RUNPATH_SEARCH_PATHS: [
              "$(inherited)",
              "@executable_path/Frameworks",
              "@loader_path/Frameworks",
            ],
            MACH_O_TYPE: "mh_dylib",
            MARKETING_VERSION: "1.0",
            OTHER_LDFLAGS: ["$(inherited)", "-all_load"],
            PRODUCT_BUNDLE_IDENTIFIER: PLUGIN_BUNDLE_ID,
            PRODUCT_NAME: "$(TARGET_NAME)",
            SKIP_INSTALL: "YES",
            SUPPORTED_PLATFORMS: "iphoneos iphonesimulator",
            SWIFT_VERSION: "6.0",
            TARGETED_DEVICE_FAMILY: "1,2",
          };

    for (const configuration of ["Debug", "Release"]) {
      buildConfigurations.push(
        [
          "\t\t" +
            objectId("config:target:" + spec.name + ":" + configuration) +
            " /* " +
            configuration +
            " */ = {",
          "\t\t\tisa = XCBuildConfiguration;",
          "\t\t\tbuildSettings = {",
          renderSettings(targetSettings),
          "\t\t\t};",
          "\t\t\tname = " + configuration + ";",
          "\t\t};",
        ].join("\n")
      );
    }
    configurationLists.push(
      [
        "\t\t" +
          objectId("config-list:target:" + spec.name) +
          ' /* Build configuration list for PBXNativeTarget "' +
          spec.name +
          '" */ = {',
        "\t\t\tisa = XCConfigurationList;",
        "\t\t\tbuildConfigurations = (",
        "\t\t\t\t" +
          objectId("config:target:" + spec.name + ":Debug") +
          " /* Debug */,",
        "\t\t\t\t" +
          objectId("config:target:" + spec.name + ":Release") +
          " /* Release */,",
        "\t\t\t);",
        "\t\t\tdefaultConfigurationIsVisible = 0;",
        "\t\t\tdefaultConfigurationName = Release;",
        "\t\t};",
      ].join("\n")
    );
  }

  for (const configuration of ["Debug", "Release"]) {
    const settings: Record<string, string | string[]> =
      configuration === "Debug"
        ? {
            ALWAYS_SEARCH_USER_PATHS: "NO",
            CLANG_ENABLE_MODULES: "YES",
            CLANG_ENABLE_OBJC_ARC: "YES",
            COPY_PHASE_STRIP: "NO",
            DEBUG_INFORMATION_FORMAT: "dwarf",
            ENABLE_TESTABILITY: "YES",
            GCC_OPTIMIZATION_LEVEL: "0",
            IPHONEOS_DEPLOYMENT_TARGET: options.deploymentTarget,
            MTL_ENABLE_DEBUG_INFO: "INCLUDE_SOURCE",
            ONLY_ACTIVE_ARCH: "YES",
            SDKROOT: "iphoneos",
            SWIFT_ACTIVE_COMPILATION_CONDITIONS: "DEBUG $(inherited)",
            SWIFT_OPTIMIZATION_LEVEL: "-Onone",
          }
        : {
            ALWAYS_SEARCH_USER_PATHS: "NO",
            CLANG_ENABLE_MODULES: "YES",
            CLANG_ENABLE_OBJC_ARC: "YES",
            COPY_PHASE_STRIP: "NO",
            DEBUG_INFORMATION_FORMAT: "dwarf-with-dsym",
            ENABLE_NS_ASSERTIONS: "NO",
            IPHONEOS_DEPLOYMENT_TARGET: options.deploymentTarget,
            MTL_ENABLE_DEBUG_INFO: "NO",
            SDKROOT: "iphoneos",
            SWIFT_COMPILATION_MODE: "wholemodule",
            SWIFT_OPTIMIZATION_LEVEL: "-O",
            VALIDATE_PRODUCT: "YES",
          };
    buildConfigurations.push(
      [
        "\t\t" +
          objectId("config:project:" + configuration) +
          " /* " +
          configuration +
          " */ = {",
        "\t\t\tisa = XCBuildConfiguration;",
        "\t\t\tbuildSettings = {",
        renderSettings(settings),
        "\t\t\t};",
        "\t\t\tname = " + configuration + ";",
        "\t\t};",
      ].join("\n")
    );
  }
  configurationLists.push(
    [
      "\t\t" +
        objectId("config-list:project") +
        ' /* Build configuration list for PBXProject "PreviewHost" */ = {',
      "\t\t\tisa = XCConfigurationList;",
      "\t\t\tbuildConfigurations = (",
      "\t\t\t\t" + objectId("config:project:Debug") + " /* Debug */,",
      "\t\t\t\t" + objectId("config:project:Release") + " /* Release */,",
      "\t\t\t);",
      "\t\t\tdefaultConfigurationIsVisible = 0;",
      "\t\t\tdefaultConfigurationName = Release;",
      "\t\t};",
    ].join("\n")
  );

  localPackageReferences.push(
    [
      "\t\t" +
        objectId("package:local") +
        ' /* XCLocalSwiftPackageReference "Package.swift" */ = {',
      "\t\t\tisa = XCLocalSwiftPackageReference;",
      "\t\t\trelativePath = " + pbxValue(options.packageRelativePath) + ";",
      "\t\t};",
    ].join("\n")
  );
  remotePackageReferences.push(
    [
      "\t\t" +
        objectId("package:snapshotpreviews") +
        ' /* XCRemoteSwiftPackageReference "SnapshotPreviews-iOS" */ = {',
      "\t\t\tisa = XCRemoteSwiftPackageReference;",
      "\t\t\trepositoryURL = " + pbxValue(SNAPSHOT_PREVIEWS_URL) + ";",
      "\t\t\trequirement = {",
      "\t\t\t\tkind = revision;",
      "\t\t\t\trevision = " + SNAPSHOT_PREVIEWS_REVISION + ";",
      "\t\t\t};",
      "\t\t};",
    ].join("\n")
  );

  const sourceGroupEntries = sourceFiles.map(
    (file) => "\t\t\t\t" + objectId("file:" + file) + " /* " + file + " */,"
  );
  groups.push(
    [
      "\t\t" + objectId("group:main") + " = {",
      "\t\t\tisa = PBXGroup;",
      "\t\t\tchildren = (",
      "\t\t\t\t" + objectId("group:sources") + " /* Sources */,",
      "\t\t\t\t" + objectId("group:products") + " /* Products */,",
      "\t\t\t);",
      '\t\t\tsourceTree = "<group>";',
      "\t\t};",
    ].join("\n"),
    [
      "\t\t" + objectId("group:sources") + " /* Sources */ = {",
      "\t\t\tisa = PBXGroup;",
      "\t\t\tchildren = (",
      ...sourceGroupEntries,
      "\t\t\t);",
      "\t\t\tpath = Sources;",
      '\t\t\tsourceTree = "<group>";',
      "\t\t};",
    ].join("\n"),
    [
      "\t\t" + objectId("group:products") + " /* Products */ = {",
      "\t\t\tisa = PBXGroup;",
      "\t\t\tchildren = (",
      "\t\t\t\t" + objectId("product:host") + " /* " + host + ".app */,",
      "\t\t\t\t" +
        objectId("product:plugin") +
        " /* lib" +
        plugin +
        ".dylib */,",
      "\t\t\t);",
      "\t\t\tname = Products;",
      '\t\t\tsourceTree = "<group>";',
      "\t\t};",
    ].join("\n")
  );

  const projectObject = [
    "\t\t" + objectId("project") + " /* Project object */ = {",
    "\t\t\tisa = PBXProject;",
    "\t\t\tattributes = {",
    "\t\t\t\tBuildIndependentTargetsInParallel = 1;",
    "\t\t\t\tLastSwiftUpdateCheck = 1500;",
    "\t\t\t\tLastUpgradeCheck = 1500;",
    "\t\t\t\tTargetAttributes = {",
    "\t\t\t\t\t" + targetObjectId(host) + " = {",
    "\t\t\t\t\t\tCreatedOnToolsVersion = 15.0;",
    "\t\t\t\t\t};",
    "\t\t\t\t\t" + targetObjectId(plugin) + " = {",
    "\t\t\t\t\t\tCreatedOnToolsVersion = 15.0;",
    "\t\t\t\t\t};",
    "\t\t\t\t};",
    "\t\t\t};",
    "\t\t\tbuildConfigurationList = " +
      objectId("config-list:project") +
      ' /* Build configuration list for PBXProject "PreviewHost" */;',
    '\t\t\tcompatibilityVersion = "Xcode 14.0";',
    "\t\t\tdevelopmentRegion = en;",
    "\t\t\thasScannedForEncodings = 0;",
    "\t\t\tknownRegions = (",
    "\t\t\t\ten,",
    "\t\t\t\tBase,",
    "\t\t\t);",
    "\t\t\tmainGroup = " + objectId("group:main") + ";",
    "\t\t\tminimizedProjectReferenceProxies = 1;",
    "\t\t\tpackageReferences = (",
    "\t\t\t\t" +
      objectId("package:local") +
      ' /* XCLocalSwiftPackageReference "Package.swift" */,',
    "\t\t\t\t" +
      objectId("package:snapshotpreviews") +
      ' /* XCRemoteSwiftPackageReference "SnapshotPreviews-iOS" */,',
    "\t\t\t);",
    "\t\t\tpreferredProjectObjectVersion = 56;",
    "\t\t\tproductRefGroup = " +
      objectId("group:products") +
      " /* Products */;",
    '\t\t\tprojectDirPath = "";',
    '\t\t\tprojectRoot = "";',
    "\t\t\ttargets = (",
    "\t\t\t\t" + targetObjectId(host) + " /* " + host + " */,",
    "\t\t\t\t" + targetObjectId(plugin) + " /* " + plugin + " */,",
    "\t\t\t);",
    "\t\t};",
  ].join("\n");

  const sections = [
    section("PBXBuildFile", buildFiles),
    section("PBXFileReference", fileReferences),
    section("PBXFrameworksBuildPhase", frameworksPhases),
    section("PBXGroup", groups),
    section("PBXNativeTarget", nativeTargets),
    section("PBXProject", [projectObject]),
    section("PBXSourcesBuildPhase", sourcePhases),
    section("XCBuildConfiguration", buildConfigurations),
    section("XCConfigurationList", configurationLists),
    section("XCLocalSwiftPackageReference", localPackageReferences),
    section("XCRemoteSwiftPackageReference", remotePackageReferences),
    section("XCSwiftPackageProductDependency", productDependencies),
  ].filter(Boolean);

  return [
    "// !$*UTF8*$!",
    "{",
    "\tarchiveVersion = 1;",
    "\tclasses = {",
    "\t};",
    "\tobjectVersion = 56;",
    "\tobjects = {",
    "",
    sections.join("\n\n"),
    "",
    "\t};",
    "\trootObject = " + objectId("project") + " /* Project object */;",
    "}",
    "",
  ].join("\n");
}

export interface SharedSchemeOptions {
  targetName: string;
  productName: string;
  projectName: string;
}

/** A shared scheme so "xcodebuild -scheme <target>" works from a scratch project. */
export function createSharedScheme(options: SharedSchemeOptions): string {
  const reference = [
    "            <BuildableReference",
    '               BuildableIdentifier = "primary"',
    '               BlueprintIdentifier = "' +
      targetObjectId(options.targetName) +
      '"',
    '               BuildableName = "' + options.productName + '"',
    '               BlueprintName = "' + options.targetName + '"',
    '               ReferencedContainer = "container:' +
      options.projectName +
      '.xcodeproj">',
    "            </BuildableReference>",
  ].join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<Scheme",
    '   LastUpgradeVersion = "1500"',
    '   version = "1.7">',
    "   <BuildAction",
    '      parallelizeBuildables = "YES"',
    '      buildImplicitDependencies = "YES">',
    "      <BuildActionEntries>",
    "         <BuildActionEntry",
    '            buildForTesting = "YES"',
    '            buildForRunning = "YES"',
    '            buildForProfiling = "YES"',
    '            buildForArchiving = "YES"',
    '            buildForAnalyzing = "YES">',
    reference,
    "         </BuildActionEntry>",
    "      </BuildActionEntries>",
    "   </BuildAction>",
    "   <TestAction",
    '      buildConfiguration = "Debug"',
    '      selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB"',
    '      selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB"',
    '      shouldUseLaunchSchemeArgsEnv = "YES">',
    "      <Testables>",
    "      </Testables>",
    "   </TestAction>",
    "   <LaunchAction",
    '      buildConfiguration = "Debug"',
    '      selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB"',
    '      selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB"',
    '      launchStyle = "0"',
    '      useCustomWorkingDirectory = "NO"',
    '      ignoresPersistentStateOnLaunch = "NO"',
    '      debugDocumentVersioning = "YES"',
    '      debugServiceExtension = "internal"',
    '      allowLocationSimulation = "YES">',
    "      <BuildableProductRunnable",
    '         runnableDebuggingMode = "0">',
    reference,
    "      </BuildableProductRunnable>",
    "   </LaunchAction>",
    "   <ProfileAction",
    '      buildConfiguration = "Release"',
    '      shouldUseLaunchSchemeArgsEnv = "YES"',
    '      savedToolIdentifier = ""',
    '      useCustomWorkingDirectory = "NO"',
    '      debugDocumentVersioning = "YES">',
    "   </ProfileAction>",
    "   <AnalyzeAction",
    '      buildConfiguration = "Debug">',
    "   </AnalyzeAction>",
    "   <ArchiveAction",
    '      buildConfiguration = "Release"',
    '      revealArchiveInOrganizer = "YES">',
    "   </ArchiveAction>",
    "</Scheme>",
    "",
  ].join("\n");
}

function section(name: string, entries: string[]): string {
  if (entries.length === 0) return "";
  return (
    "/* Begin " +
    name +
    " section */\n" +
    entries.join("\n") +
    "\n/* End " +
    name +
    " section */"
  );
}

function renderSettings(settings: Record<string, string | string[]>): string {
  const lines: string[] = [];
  for (const key of Object.keys(settings).sort()) {
    const value = settings[key];
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      lines.push("\t\t\t\t" + key + " = (");
      for (const item of value) lines.push("\t\t\t\t\t" + pbxValue(item) + ",");
      lines.push("\t\t\t\t);");
    } else {
      lines.push("\t\t\t\t" + key + " = " + pbxValue(value) + ";");
    }
  }
  return lines.join("\n");
}

function pbxValue(value: string): string {
  if (value !== "" && /^[A-Za-z0-9_./$]+$/.test(value)) return value;
  return '"' + value.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}
