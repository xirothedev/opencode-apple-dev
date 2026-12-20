import { afterEach, describe, expect, test } from "bun:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { detectProject, findFiles } from "../src/lib/project.ts";

const dirs: string[] = [];

async function fixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "opencode-apple-dev-"));
  dirs.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(
    dirs.splice(0).map((d) => rm(d, { recursive: true, force: true }))
  );
});

describe("findFiles", () => {
  test("matches at depth and skips noise directories", async () => {
    const root = await fixture();
    await mkdir(join(root, "app", "Nested.xcodeproj"), { recursive: true });
    await mkdir(join(root, "node_modules", "junk.xcodeproj"), {
      recursive: true,
    });
    expect(await findFiles(root, 3, (n) => n.endsWith(".xcodeproj"))).toEqual([
      join(root, "app", "Nested.xcodeproj"),
    ]);
  });
});

describe("detectProject", () => {
  test("finds project, wrapper and qa directory", async () => {
    const root = await fixture();
    await mkdir(join(root, "apps", "ios", "App.xcodeproj"), {
      recursive: true,
    });
    await mkdir(join(root, "Tools"), { recursive: true });
    await writeFile(join(root, "Tools", "ios.sh"), "#!/bin/sh\n");
    await mkdir(join(root, "docs", "qa"), { recursive: true });

    const info = await detectProject(root);
    expect(info.xcodeproj).toBe(join(root, "apps", "ios", "App.xcodeproj"));
    expect(info.wrapper).toBe(join(root, "Tools", "ios.sh"));
    expect(info.qaDir).toBe(join(root, "docs", "qa"));
    expect(info.packageSwift).toBeUndefined();
  });

  test("detects Swift packages without an Xcode project", async () => {
    const root = await fixture();
    await writeFile(
      join(root, "Package.swift"),
      "// swift-tools-version:6.0\n"
    );
    const info = await detectProject(root);
    expect(info.packageSwift).toBe(join(root, "Package.swift"));
    expect(info.xcodeproj).toBeUndefined();
  });
});
