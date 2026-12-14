#!/usr/bin/env bun
import { existsSync } from "node:fs";
import { mkdtemp, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sh } from "../src/lib/exec.ts";

/**
 * Browser search order for mermaid-cli (puppeteer). macOS and Linux paths.
 */
export const BROWSER_CANDIDATES = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];

export function findBrowser(
  candidates: readonly string[],
  exists: (path: string) => boolean
): string | undefined {
  return candidates.find((candidate) => exists(candidate));
}

async function main(): Promise<void> {
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
  const diagrams = join(repoRoot, "docs", "diagrams");
  const browser = findBrowser(BROWSER_CANDIDATES, existsSync);
  if (!browser) {
    console.error(
      "No Chrome/Chromium/Edge found. Install one, or point PUPPETEER_EXECUTABLE_PATH at a browser."
    );
    process.exit(1);
  }
  const scratch = await mkdtemp(join(tmpdir(), "mermaid-"));
  const puppeteerConfig = join(scratch, "puppeteer.json");
  await writeFile(
    puppeteerConfig,
    JSON.stringify({ executablePath: browser, args: ["--no-sandbox"] })
  );

  const sources = (await readdir(diagrams))
    .filter((file) => file.endsWith(".mmd"))
    .sort();
  let failed = 0;
  for (const file of sources) {
    const input = join(diagrams, file);
    const output = join(diagrams, basename(file, ".mmd") + ".svg");
    process.env.PUPPETEER_SKIP_DOWNLOAD = "1";
    const result = await sh(
      "bunx",
      [
        "@mermaid-js/mermaid-cli",
        "-i",
        input,
        "-o",
        output,
        "-p",
        puppeteerConfig,
        "-b",
        "transparent",
      ],
      { timeoutMs: 300_000 }
    );
    if (result.code === 0) {
      console.log("rendered " + output);
    } else {
      failed += 1;
      console.error("failed " + file + "\n" + result.stderr.slice(-800));
    }
  }
  if (failed > 0) process.exit(1);
}

if (import.meta.main) void main();
