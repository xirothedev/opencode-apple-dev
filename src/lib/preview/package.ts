import { createHash } from "node:crypto";
import { join } from "node:path";

export interface SwiftPackageProduct {
  name?: string;
  type?: unknown;
  targets?: string[];
}

export interface SwiftPackageManifest {
  name?: string;
  platforms?: Array<{ platformName?: string; version?: string }>;
  products?: SwiftPackageProduct[];
  targets?: Array<{ name?: string; type?: string }>;
}

export interface SwiftPackageDescription {
  name?: string;
  products?: SwiftPackageProduct[];
  targets?: Array<{
    name?: string;
    c99name?: string;
    module_name?: string;
    type?: string;
  }>;
}

export interface PackageInfo {
  packageName: string;
  moduleName: string;
  productName: string;
  deploymentTarget: string;
}

export interface CommandResult {
  stdout: string;
  stderr: string;
  code: number;
}

export type CommandRunner = (
  command: string,
  args: string[],
  options?: { cwd?: string; timeoutMs?: number }
) => Promise<CommandResult>;

/** Resolve a target's Swift module name from "swift package describe --type json". */
export function resolvePackageModule(
  description: SwiftPackageDescription,
  targetName: string
): string {
  const target = (description.targets ?? []).find(
    (candidate) => candidate.name === targetName
  );
  if (!target) {
    const known = (description.targets ?? [])
      .map((candidate) => candidate.name)
      .filter(Boolean);
    throw new Error(
      "target " +
        targetName +
        " not found in package (targets: " +
        (known.join(", ") || "none") +
        ")"
    );
  }
  const moduleName = target.module_name ?? target.c99name;
  if (!moduleName)
    throw new Error(
      "target " +
        targetName +
        " has no module name in swift package describe output"
    );
  return moduleName;
}

type LibraryKind = "dynamic" | "static" | "automatic";

function libraryKind(product: SwiftPackageProduct): LibraryKind | undefined {
  const type = product.type;
  if (!type || typeof type !== "object") return undefined;
  const library = (type as { library?: unknown }).library;
  if (!Array.isArray(library)) return undefined;
  const values = library.filter(
    (value): value is string => typeof value === "string"
  );
  if (values.includes("dynamic")) return "dynamic";
  if (values.includes("static")) return "static";
  if (values.length > 0) return "automatic";
  return undefined;
}

/**
 * Pick the library product that exports the target:
 * a product named like the target wins, then the smallest product that exports
 * it, then alphabetical order. Dynamic library products are rejected.
 */
export function selectLibraryProduct(
  manifest: SwiftPackageManifest,
  targetName: string
): string {
  const exporting = (manifest.products ?? []).filter(
    (product) => product.name && (product.targets ?? []).includes(targetName)
  );
  if (exporting.length === 0) {
    throw new Error("no product exports target " + targetName);
  }

  const candidates = exporting.filter(
    (product) => libraryKind(product) !== "dynamic"
  );
  if (candidates.length === 0) {
    throw new Error(
      "only dynamic library products export target " +
        targetName +
        " (" +
        exporting.map((product) => product.name).join(", ") +
        "); the preview host needs a static or automatic library product"
    );
  }

  const named =
    candidates.find((product) => product.name === targetName) ??
    candidates.find(
      (product) => product.name?.toLowerCase() === targetName.toLowerCase()
    );
  if (named?.name) return named.name;

  const sorted = [...candidates].sort((left, right) => {
    const size = (left.targets ?? []).length - (right.targets ?? []).length;
    if (size !== 0) return size;
    return (left.name ?? "").localeCompare(right.name ?? "");
  });
  return sorted[0]!.name!;
}

/** iOS deployment target from the manifest, defaulting to 17.0 and never below 17. */
export function resolveDeploymentTarget(
  manifest: SwiftPackageManifest
): string {
  const ios = (manifest.platforms ?? []).find(
    (platform) => (platform.platformName ?? "").toLowerCase() === "ios"
  );
  const raw = ios?.version ?? "17.0";
  const [majorText, minorText] = raw.split(".");
  const major = Number.parseInt(majorText ?? "", 10);
  const minor = Number.parseInt(minorText ?? "0", 10);
  if (!Number.isFinite(major))
    throw new Error("invalid iOS platform version: " + raw);
  const normalized = major + "." + (Number.isFinite(minor) ? minor : 0);
  return major < 17 ? "17.0" : normalized;
}

/** Run SwiftPM's manifest queries without touching the package's build products. */
export async function loadPackageInfo(
  packageRoot: string,
  targetName: string,
  run: CommandRunner,
  scratchPath?: string
): Promise<PackageInfo> {
  const scratchArgs = scratchPath ? ["--scratch-path", scratchPath] : [];
  const manifestResult = await run(
    "swift",
    ["package", "dump-package", "--package-path", packageRoot, ...scratchArgs],
    {
      timeoutMs: 120_000,
    }
  );
  if (manifestResult.code !== 0) {
    throw new Error(
      "swift package dump-package failed:\n" +
        (manifestResult.stderr || manifestResult.stdout)
    );
  }
  const descriptionResult = await run(
    "swift",
    [
      "package",
      "--package-path",
      packageRoot,
      ...scratchArgs,
      "describe",
      "--type",
      "json",
    ],
    { timeoutMs: 120_000 }
  );
  if (descriptionResult.code !== 0) {
    throw new Error(
      "swift package describe failed:\n" +
        (descriptionResult.stderr || descriptionResult.stdout)
    );
  }

  const manifest = parseJson<SwiftPackageManifest>(
    manifestResult.stdout,
    "swift package dump-package"
  );
  const description = parseJson<SwiftPackageDescription>(
    descriptionResult.stdout,
    "swift package describe"
  );

  const target = (manifest.targets ?? []).find(
    (candidate) => candidate.name === targetName
  );
  if (!target)
    throw new Error("target " + targetName + " not found in " + packageRoot);
  if (target.type && target.type !== "regular") {
    throw new Error(
      "target " +
        targetName +
        " is a " +
        target.type +
        " target; --package-target needs a regular target"
    );
  }

  return {
    packageName: manifest.name ?? description.name ?? "package",
    moduleName: resolvePackageModule(description, targetName),
    productName: selectLibraryProduct(manifest, targetName),
    deploymentTarget: resolveDeploymentTarget(manifest),
  };
}

export interface ScratchIdentity {
  packageSwiftPath: string;
  packageModule: string;
  previewFilters: string[];
}

/** Stable scratch-directory hash for one package module and preview filter set. */
export function packageIdentity(identity: ScratchIdentity): string {
  return JSON.stringify({
    packageSwiftPath: identity.packageSwiftPath,
    packageModule: identity.packageModule,
    previewFilters:
      identity.previewFilters.length > 0 ? identity.previewFilters : null,
  });
}

export function previewScratchRoot(
  temporaryDirectory: string,
  identity: string
): string {
  const digest = createHash("sha256")
    .update(identity)
    .digest("hex")
    .slice(0, 12);
  return join(temporaryDirectory, "swiftui-preview-browser", digest);
}

function parseJson<T>(text: string, source: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(source + " returned invalid JSON");
  }
}
