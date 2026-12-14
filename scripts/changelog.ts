#!/usr/bin/env bun
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { addEntry, validateChangelog } from "../src/lib/changelog.ts";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const path = join(repoRoot, "CHANGELOG.md");
const [command, ...rest] = process.argv.slice(2);

if (command === "add") {
  const [type, ...words] = rest;
  if (!type || words.length === 0) {
    console.error('usage: bun scripts/changelog.ts add <type> "<message>"');
    process.exit(2);
  }
  const markdown = await readFile(path, "utf8");
  await writeFile(path, addEntry(markdown, type, words.join(" ")));
  console.log("added to Unreleased: " + words.join(" "));
} else if (command === "check") {
  const issues = validateChangelog(await readFile(path, "utf8"));
  if (issues.length) {
    console.error(issues.join("\n"));
    process.exit(1);
  }
  console.log("CHANGELOG.md is valid");
} else {
  console.error(
    "usage: bun scripts/changelog.ts <add <type> <message> | check>"
  );
  process.exit(2);
}
