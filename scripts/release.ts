#!/usr/bin/env bun
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { nextVersion, updateChangelog } from "../src/lib/release.ts";
import { sh } from "../src/lib/exec.ts";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const kind = process.argv[2];
if (!kind) {
  console.error("usage: bun scripts/release.ts <patch|minor|major|x.y.z>");
  process.exit(2);
}

const status = await sh("git", ["status", "--porcelain"], { cwd: repoRoot });
if (status.stdout.trim()) {
  console.error("working tree is not clean:\n" + status.stdout);
  process.exit(1);
}
const branch = await sh("git", ["branch", "--show-current"], { cwd: repoRoot });
if (branch.stdout.trim() !== "main") {
  console.error("release from main, currently on " + branch.stdout.trim());
  process.exit(1);
}

const packagePath = join(repoRoot, "package.json");
const pkg = JSON.parse(await readFile(packagePath, "utf8")) as {
  version: string;
};
const version = nextVersion(pkg.version, kind);
const tag = "v" + version;
pkg.version = version;
await writeFile(packagePath, JSON.stringify(pkg, null, 2) + "\n");

const changelogPath = join(repoRoot, "CHANGELOG.md");
const changelog = await readFile(changelogPath, "utf8").catch(
  () => "# Changelog\n"
);
await writeFile(
  changelogPath,
  updateChangelog(changelog, version, new Date().toISOString().slice(0, 10))
);

await sh("git", ["add", "package.json", "CHANGELOG.md"], { cwd: repoRoot });
await sh("git", ["commit", "-m", "chore(release): " + tag], { cwd: repoRoot });
await sh("git", ["tag", "-a", tag, "-m", tag], { cwd: repoRoot });
console.log("tagged " + tag + " - push with:");
console.log("  git push origin main && git push origin " + tag);
