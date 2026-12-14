#!/usr/bin/env bun
import { readFile } from "node:fs/promises";
import { extractChangelogSection } from "../src/lib/release.ts";

const version = process.argv[2]?.replace(/^v/, "");
if (!version) {
  console.error("usage: bun scripts/changelog-section.ts <version>");
  process.exit(2);
}
const markdown = await readFile("CHANGELOG.md", "utf8").catch(() => "");
const section = extractChangelogSection(markdown, version);
if (!section) process.exit(1);
console.log(section);
