#!/usr/bin/env bun
import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildModuleGraph,
  parseImports,
  resolveImport,
  toMermaid,
} from "../src/lib/module-graph.ts";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcRoot = join(repoRoot, "src");

async function listSources(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listSources(path)));
    else if (entry.name.endsWith(".ts")) out.push(path);
  }
  return out;
}

const files: Record<string, string[]> = {};
for (const path of await listSources(srcRoot)) {
  const relativePath = path.slice(repoRoot.length + 1);
  const source = await readFile(path, "utf8");
  const imports = parseImports(source)
    .map((specifier) => resolveImport(relativePath, specifier))
    .filter((resolved): resolved is string => resolved !== undefined)
    .sort();
  files[relativePath] = imports;
}

const mermaid = toMermaid(buildModuleGraph(files));
const out = join(repoRoot, "docs", "diagrams", "modules.mmd");
await writeFile(out, mermaid);
console.log("wrote " + out);
