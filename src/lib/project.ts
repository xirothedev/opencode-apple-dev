import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";

export interface ProjectInfo {
  root: string;
  xcodeproj?: string;
  xcworkspace?: string;
  packageSwift?: string;
  wrapper?: string;
  qaDir?: string;
}

const SKIP = new Set([
  "node_modules",
  "DerivedData",
  ".build",
  ".git",
  "references",
  "build",
]);

export async function findFiles(
  root: string,
  maxDepth: number,
  match: (name: string) => boolean
): Promise<string[]> {
  const found: string[] = [];
  const walk = async (dir: string, depth: number): Promise<void> => {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".") || SKIP.has(entry.name)) continue;
      const path = join(dir, entry.name);
      if (match(entry.name)) found.push(path);
      if (entry.isDirectory() && depth < maxDepth) await walk(path, depth + 1);
    }
  };
  await walk(root, 0);
  return found;
}

export async function detectProject(cwd: string): Promise<ProjectInfo> {
  const projects = await findFiles(cwd, 3, (n) => n.endsWith(".xcodeproj"));
  const workspaces = await findFiles(cwd, 3, (n) => n.endsWith(".xcworkspace"));
  const packages = await findFiles(cwd, 2, (n) => n === "Package.swift");
  const wrapper = ["Tools/ios.sh", "tools/ios.sh", "scripts/ios.sh"]
    .map((p) => join(cwd, p))
    .find((p) => existsSync(p));
  const qaDir = ["docs/qa", ".opencode/qa", "qa"]
    .map((p) => join(cwd, p))
    .find((p) => existsSync(p));
  return {
    root: cwd,
    xcodeproj: projects[0],
    xcworkspace: workspaces[0],
    packageSwift: packages[0],
    wrapper,
    qaDir,
  };
}
