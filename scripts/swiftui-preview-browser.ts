#!/usr/bin/env bun
import {
  parsePreviewBrowserArgs,
  previewBrowserUsage,
} from "../src/lib/preview/cli.ts";
import {
  errorMessage,
  startPreviewBrowser,
} from "../src/lib/preview/runner.ts";

async function main(): Promise<void> {
  const parsed = parsePreviewBrowserArgs(process.argv.slice(2));
  if (parsed === "help") {
    console.log(previewBrowserUsage);
    return;
  }

  const session = await startPreviewBrowser(parsed);
  if (!parsed.watch) return;

  await new Promise<void>((resolve) => {
    const stop = () => resolve();
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
  await session.stop();
}

main().catch((error) => {
  console.error(errorMessage(error));
  process.exitCode = 1;
});
