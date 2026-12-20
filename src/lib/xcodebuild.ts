export interface BuildInput {
  scheme?: string;
  destination?: string;
  project?: string;
  workspace?: string;
  release?: boolean;
}

export interface DetectedTargets {
  xcodeproj?: string;
  xcworkspace?: string;
}

export function buildTargetArgs(
  input: BuildInput,
  detected: DetectedTargets
): string[] | undefined {
  const workspace = input.workspace ?? detected.xcworkspace;
  if (workspace) return ["-workspace", workspace];
  const project = input.project ?? detected.xcodeproj;
  if (project) return ["-project", project];
  return undefined;
}

export function xcodebuildBuildArgs(
  input: BuildInput,
  detected: DetectedTargets
): string[] | undefined {
  const target = buildTargetArgs(input, detected);
  if (!target || !input.scheme) return undefined;
  const args = [
    ...target,
    "-scheme",
    input.scheme,
    "-configuration",
    input.release ? "Release" : "Debug",
  ];
  if (input.destination) args.push("-destination", input.destination);
  args.push("build");
  return args;
}

export function xcodebuildTestArgs(
  input: { scheme?: string; destination?: string; onlyTesting?: string[] },
  detected: DetectedTargets
): string[] | undefined {
  if (!input.scheme) return undefined;
  const target = buildTargetArgs(input, detected);
  if (!target) return undefined;
  const args = [...target, "-scheme", input.scheme];
  if (input.destination) args.push("-destination", input.destination);
  args.push("test");
  for (const id of input.onlyTesting ?? []) args.push("-only-testing:" + id);
  return args;
}

export function wrapperBuildArgs(input: {
  release?: boolean;
  force?: boolean;
}): string[] {
  const args = ["build"];
  if (input.force) args.push("--force");
  if (input.release) args.push("--release");
  return args;
}

export function wrapperTestArgs(input: {
  all?: boolean;
  onlyTesting?: string[];
  keepBooted?: boolean;
}): string[] | undefined {
  const onlyTesting = input.onlyTesting ?? [];
  if (!input.all && onlyTesting.length === 0) return undefined;
  const args = ["test"];
  if (input.all) args.push("--all");
  for (const id of onlyTesting) args.push("--only-testing", id);
  if (input.keepBooted) args.push("--keep-booted");
  return args;
}
