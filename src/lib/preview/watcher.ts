import { watch } from "node:fs";

export const IGNORED_PATH_SEGMENTS = [".build", ".git", ".swiftpm"];

export function shouldIgnorePath(path: string): boolean {
  const segments = path.split(/[\\/]+/);
  return segments.some((segment) => IGNORED_PATH_SEGMENTS.includes(segment));
}

export interface PackageWatcherOptions {
  debounceMs?: number;
  onChange: (files: string[]) => void;
}

/**
 * Watch Swift sources under a package root with a debounce. Returns a stop
 * function. Non-Swift files and build/checkout directories are ignored.
 */
export function watchPackageSources(
  root: string,
  options: PackageWatcherOptions
): () => void {
  const pending = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const watcher = watch(root, { recursive: true }, (_event, filename) => {
    if (!filename) return;
    const path = String(filename);
    if (!path.endsWith(".swift")) return;
    if (shouldIgnorePath(path)) return;
    pending.add(path);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      const files = [...pending];
      pending.clear();
      options.onChange(files);
    }, options.debounceMs ?? 250);
  });

  watcher.on("error", (error) => {
    console.error("package watcher error: " + String(error));
  });

  return () => {
    if (timer) clearTimeout(timer);
    timer = undefined;
    watcher.close();
  };
}
