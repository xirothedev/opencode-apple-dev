import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { sh, type ExecResult } from "../exec.ts";
import type { PreviewBrowserOptions } from "./cli.ts";
import {
  loadPackageInfo,
  packageIdentity,
  previewScratchRoot,
  type CommandRunner,
} from "./package.ts";
import {
  createPackageProjectFile,
  createSharedScheme,
  HOST_BUNDLE_ID,
  HOST_TARGET_NAME,
  PLUGIN_TARGET_NAME,
  RELOAD_NOTIFICATION,
} from "./pbxproj.ts";
import { createReloadQueue } from "./reload-queue.ts";
import {
  CONFIGURATION_FILE,
  generatedPackageConfigurationSwiftSource,
  HOST_SOURCE_FILES,
  PLUGIN_SOURCE_FILES,
} from "./swift-sources.ts";
import { watchPackageSources } from "./watcher.ts";

export interface StartPreviewBrowserOptions extends PreviewBrowserOptions {
  log?: (line: string) => void;
}

export interface PreviewBrowserSession {
  udid: string;
  pid: number;
  appPath: string;
  scratchRoot: string;
  stop: () => Promise<void>;
}

interface PreviewHostStatus {
  pid: number;
  phase: string;
  lastToken?: string | null;
  lastError?: string | null;
  previewCount?: number;
  firstPreviewName?: string | null;
}

interface SimulatorDevice {
  udid: string;
  name: string;
  state: string;
}

const TEMPLATE_FILES = [
  "FocusedPreviewApp.swift",
  "PreviewBrowserEntries.swift",
  "FocusedPreviewHotReloadRuntime.swift",
];

const runCommand: CommandRunner = (command, args, options) =>
  sh(command, args, { cwd: options?.cwd, timeoutMs: options?.timeoutMs });

/** Resolve the package root from a Package.swift path or a package directory. */
export function resolvePackageRoot(path: string): string {
  const resolved = resolve(path);
  if (basename(resolved) === "Package.swift") return dirname(resolved);
  if (existsSync(join(resolved, "Package.swift"))) return resolved;
  throw new Error("no Package.swift at " + resolved);
}

export async function startPreviewBrowser(
  options: StartPreviewBrowserOptions
): Promise<PreviewBrowserSession> {
  const log = options.log ?? ((line: string) => console.log(line));
  const packageRoot = resolvePackageRoot(options.packagePath);

  const manifestScratch = previewScratchRoot(
    process.env.TMPDIR ?? tmpdir(),
    "manifest:" + packageRoot
  );
  const packageInfo = await loadPackageInfo(
    packageRoot,
    options.packageTarget,
    runCommand,
    manifestScratch
  );
  log(
    "package: " +
      packageInfo.packageName +
      " (module " +
      packageInfo.moduleName +
      ")"
  );
  log("product: " + packageInfo.productName);
  log("deployment target: iOS " + packageInfo.deploymentTarget);

  const device = await resolveSimulator(options.device, log);
  log("Simulator: " + device.udid + " (" + device.name + ")");

  const identity = packageIdentity({
    packageSwiftPath: join(packageRoot, "Package.swift"),
    packageModule: packageInfo.moduleName,
    previewFilters: options.previewFilters,
  });
  const scratchRoot = previewScratchRoot(
    process.env.TMPDIR ?? tmpdir(),
    identity
  );
  const generatedRoot = join(scratchRoot, "GeneratedPreviewHost");
  const sourcesRoot = join(generatedRoot, "Sources");
  const buildRoot = join(scratchRoot, "build");
  const logRoot = join(buildRoot, "logs");
  const projectPath = join(generatedRoot, HOST_TARGET_NAME + ".xcodeproj");

  await mkdir(sourcesRoot, { recursive: true, mode: 0o700 });
  await mkdir(logRoot, { recursive: true, mode: 0o700 });
  await mkdir(join(projectPath, "xcshareddata", "xcschemes"), {
    recursive: true,
    mode: 0o700,
  });

  for (const name of TEMPLATE_FILES) {
    const source = await readFile(
      new URL("./templates/" + name, import.meta.url),
      "utf8"
    );
    await writeFile(join(sourcesRoot, name), source, { mode: 0o600 });
  }
  await writeFile(
    join(sourcesRoot, CONFIGURATION_FILE),
    generatedPackageConfigurationSwiftSource({
      packageModule: packageInfo.moduleName,
      previewFilters: options.previewFilters,
    }),
    { mode: 0o600 }
  );

  await writeFile(
    join(projectPath, "project.pbxproj"),
    createPackageProjectFile({
      packageRelativePath: relative(generatedRoot, packageRoot),
      packageProduct: packageInfo.productName,
      deploymentTarget: packageInfo.deploymentTarget,
      hostSources: HOST_SOURCE_FILES,
      pluginSources: PLUGIN_SOURCE_FILES,
    }),
    { mode: 0o600 }
  );
  await writeFile(
    join(
      projectPath,
      "xcshareddata",
      "xcschemes",
      HOST_TARGET_NAME + ".xcscheme"
    ),
    createSharedScheme({
      targetName: HOST_TARGET_NAME,
      productName: HOST_TARGET_NAME + ".app",
      projectName: HOST_TARGET_NAME,
    }),
    { mode: 0o600 }
  );
  await writeFile(
    join(
      projectPath,
      "xcshareddata",
      "xcschemes",
      PLUGIN_TARGET_NAME + ".xcscheme"
    ),
    createSharedScheme({
      targetName: PLUGIN_TARGET_NAME,
      productName: "lib" + PLUGIN_TARGET_NAME + ".dylib",
      projectName: HOST_TARGET_NAME,
    }),
    { mode: 0o600 }
  );

  log("scratch project: " + projectPath);
  await buildScheme(
    projectPath,
    HOST_TARGET_NAME,
    device.udid,
    buildRoot,
    join(logRoot, "preview-host.log"),
    log
  );

  const appPath = join(
    buildRoot,
    "Build",
    "Products",
    "Debug-iphonesimulator",
    HOST_TARGET_NAME + ".app"
  );
  if (!existsSync(appPath))
    throw new Error("preview host app was not built at " + appPath);

  await sh("xcrun", ["simctl", "terminate", device.udid, HOST_BUNDLE_ID]);
  await must("xcrun", ["simctl", "install", device.udid, appPath]);
  const launch = await must("xcrun", [
    "simctl",
    "launch",
    device.udid,
    HOST_BUNDLE_ID,
  ]);
  const pid = Number.parseInt(
    launch.stdout.trim().split(/\s+/).at(-1) ?? "",
    10
  );
  if (!Number.isFinite(pid))
    throw new Error(
      "could not parse preview host pid from: " + launch.stdout.trim()
    );

  const container = (
    await must("xcrun", [
      "simctl",
      "get_app_container",
      device.udid,
      HOST_BUNDLE_ID,
      "data",
    ])
  ).stdout.trim();
  const stateDir = join(container, "Documents", "swiftui-preview-browser");

  const launched = await waitForHostStatus(
    stateDir,
    (status) =>
      status.pid === pid &&
      (status.phase === "launched" || status.phase === "reloaded"),
    120_000
  );
  log(
    "preview host launched: pid " +
      pid +
      ", " +
      (launched.previewCount ?? 0) +
      " preview" +
      ((launched.previewCount ?? 0) === 1 ? "" : "s")
  );

  let previousDylib: string | undefined;

  const reload = async (): Promise<void> => {
    const token = randomBytes(8).toString("hex");
    log("rebuilding preview reload plugin (token " + token + ")");
    await buildScheme(
      projectPath,
      PLUGIN_TARGET_NAME,
      device.udid,
      buildRoot,
      join(logRoot, "preview-reload.log"),
      log
    );
    const builtDylib = join(
      buildRoot,
      "Build",
      "Products",
      "Debug-iphonesimulator",
      "lib" + PLUGIN_TARGET_NAME + ".dylib"
    );
    if (!existsSync(builtDylib))
      throw new Error("reload plugin was not built at " + builtDylib);

    const installedDylib = join(
      stateDir,
      "libPreviewReloadPlugin-" + token + ".dylib"
    );
    await copyFile(builtDylib, installedDylib);
    await writeFile(
      join(stateDir, "reload.json"),
      JSON.stringify({ token, dylibPath: installedDylib })
    );
    await must("xcrun", [
      "simctl",
      "spawn",
      device.udid,
      "notifyutil",
      "-p",
      RELOAD_NOTIFICATION,
    ]);

    const status = await waitForReload(stateDir, token, pid, 120_000);
    log(
      "hot reloaded package preview " +
        (status.firstPreviewName ?? "preview") +
        " in pid " +
        status.pid
    );

    if (previousDylib && previousDylib !== installedDylib) {
      await unlink(previousDylib).catch(() => {});
    }
    previousDylib = installedDylib;
  };

  let stop = async (): Promise<void> => {};

  if (options.watch) {
    const queue = createReloadQueue(reload, 250, undefined, (error) =>
      log("reload failed: " + errorMessage(error))
    );
    const stopWatching = watchPackageSources(packageRoot, {
      onChange: (files) => {
        log(
          "changed: " +
            files.slice(0, 5).join(", ") +
            (files.length > 5 ? " ..." : "")
        );
        queue.trigger();
      },
    });
    stop = async () => {
      stopWatching();
      queue.stop();
      await sh("xcrun", ["simctl", "terminate", device.udid, HOST_BUNDLE_ID]);
    };
    log("watching " + packageRoot + " for changes (Ctrl-C to stop)");
  }

  return { udid: device.udid, pid, appPath, scratchRoot, stop };
}

async function resolveSimulator(
  udid: string,
  log: (line: string) => void
): Promise<SimulatorDevice> {
  const result = await must("xcrun", ["simctl", "list", "devices", "--json"]);
  const parsed = JSON.parse(result.stdout) as {
    devices: Record<
      string,
      Array<{ udid: string; name: string; state: string }>
    >;
  };
  let device: SimulatorDevice | undefined;
  for (const list of Object.values(parsed.devices)) {
    const match = list.find((candidate) => candidate.udid === udid);
    if (match) {
      device = match;
      break;
    }
  }
  if (!device) {
    throw new Error(
      "simulator " +
        udid +
        " not found; list devices with: xcrun simctl list devices available"
    );
  }
  if (device.state !== "Booted") {
    log("booting simulator " + device.name + " (" + udid + ")");
    await sh("xcrun", ["simctl", "boot", udid]);
    await must("xcrun", ["simctl", "bootstatus", udid, "-b"], {
      timeoutMs: 180_000,
    });
  }
  return device;
}

async function buildScheme(
  projectPath: string,
  scheme: string,
  udid: string,
  buildRoot: string,
  logPath: string,
  log: (line: string) => void
): Promise<void> {
  await mkdir(dirname(logPath), { recursive: true, mode: 0o700 });
  log("building " + scheme + " ...");
  const started = Date.now();
  const result = await sh(
    "xcodebuild",
    [
      "-project",
      projectPath,
      "-scheme",
      scheme,
      "-configuration",
      "Debug",
      "-destination",
      "id=" + udid,
      "-sdk",
      "iphonesimulator",
      "-derivedDataPath",
      buildRoot,
      "CODE_SIGNING_ALLOWED=NO",
      "build",
    ],
    { timeoutMs: 900_000 }
  );
  await writeFile(logPath, result.stdout + "\n" + result.stderr, {
    mode: 0o600,
  });
  if (result.code !== 0) {
    throw new Error(
      "xcodebuild " +
        scheme +
        " failed (exit " +
        result.code +
        "); log: " +
        logPath +
        "\n" +
        tail(result.stdout + "\n" + result.stderr, 30)
    );
  }
  log(
    "built " + scheme + " in " + Math.round((Date.now() - started) / 1000) + "s"
  );
}

async function waitForHostStatus(
  stateDir: string,
  predicate: (status: PreviewHostStatus) => boolean,
  timeoutMs: number
): Promise<PreviewHostStatus> {
  const deadline = Date.now() + timeoutMs;
  let last: PreviewHostStatus | undefined;
  while (Date.now() < deadline) {
    last = await readStatus(stateDir);
    if (last && predicate(last)) return last;
    await sleep(500);
  }
  throw new Error(
    "timed out waiting for the preview host to report ready" +
      (last
        ? " (last status: " + JSON.stringify(last) + ")"
        : " (no status.json)")
  );
}

async function waitForReload(
  stateDir: string,
  token: string,
  pid: number,
  timeoutMs: number
): Promise<PreviewHostStatus> {
  const deadline = Date.now() + timeoutMs;
  let last: PreviewHostStatus | undefined;
  while (Date.now() < deadline) {
    last = await readStatus(stateDir);
    if (last) {
      if (last.pid !== pid) {
        throw new Error(
          "preview host pid changed from " +
            pid +
            " to " +
            last.pid +
            "; the host relaunched instead of hot reloading"
        );
      }
      if (last.lastToken === token) {
        if (last.phase === "reloaded") return last;
        if (last.phase === "failed") {
          throw new Error(
            "hot reload failed: " + (last.lastError ?? "unknown error")
          );
        }
      }
    }
    await sleep(500);
  }
  throw new Error(
    "timed out waiting for hot reload " +
      token +
      (last ? " (last status: " + JSON.stringify(last) + ")" : "")
  );
}

async function readStatus(
  stateDir: string
): Promise<PreviewHostStatus | undefined> {
  try {
    const data = await readFile(join(stateDir, "status.json"), "utf8");
    return JSON.parse(data) as PreviewHostStatus;
  } catch {
    return undefined;
  }
}

async function must(
  command: string,
  args: string[],
  options: { timeoutMs?: number } = {}
): Promise<ExecResult> {
  const result = await sh(command, args, options);
  if (result.code !== 0) {
    throw new Error(
      command +
        " " +
        args.join(" ") +
        " failed (exit " +
        result.code +
        ")\n" +
        tail(result.stdout + "\n" + result.stderr, 20)
    );
  }
  return result;
}

function tail(text: string, lines: number): string {
  const all = text.trim().split("\n");
  return all.slice(Math.max(0, all.length - lines)).join("\n");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
