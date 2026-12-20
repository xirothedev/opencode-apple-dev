export interface PreviewBrowserOptions {
  packagePath: string;
  packageTarget: string;
  device: string;
  previewFilters: string[];
  watch: boolean;
}

export const previewBrowserUsage = `Usage: swiftui-preview-browser <Package.swift> --package-target <target> --device <udid> [options]

Generates a disposable SwiftUI preview host for an importable Swift package,
builds it, installs it in the given iOS Simulator, and (by default) watches the
package sources for edits.

Options:
  --package-target <target>   Package target whose SwiftUI previews are shown (required)
  --device, -d <udid>         iOS Simulator UDID (required)
  --preview-filter <regex>    Only show previews whose type name, group name or
                              display name matches. Comma-separated and repeatable.
  --no-watch                  Launch once and exit instead of watching for edits
  --help, -h                  Show this help

The launcher never edits the package: the Xcode host project lives in
$TMPDIR/swiftui-preview-browser/.
`;

export function parsePreviewBrowserArgs(
  argv: string[]
): PreviewBrowserOptions | "help" {
  let packagePath: string | undefined;
  let packageTarget: string | undefined;
  let device: string | undefined;
  let watch = true;
  const previewFilters: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    switch (argument) {
      case "--help":
      case "-h":
        return "help";
      case "--package-target":
        packageTarget = requireValue(argv, ++index, argument);
        break;
      case "--device":
      case "-d":
        device = requireValue(argv, ++index, argument);
        break;
      case "--preview-filter": {
        const value = requireValue(argv, ++index, argument);
        for (const filter of value.split(",")) {
          const trimmed = filter.trim();
          if (!trimmed) continue;
          try {
            new RegExp(trimmed);
          } catch {
            throw new Error(
              "invalid --preview-filter regular expression: " + trimmed
            );
          }
          previewFilters.push(trimmed);
        }
        break;
      }
      case "--no-watch":
        watch = false;
        break;
      default:
        if (argument.startsWith("-"))
          throw new Error("unknown option: " + argument);
        if (packagePath !== undefined)
          throw new Error("unexpected extra argument: " + argument);
        packagePath = argument;
    }
  }

  if (!packagePath) throw new Error("missing <Package.swift> path");
  if (!packageTarget) throw new Error("missing --package-target");
  if (!device) throw new Error("missing --device <udid>");
  return { packagePath, packageTarget, device, previewFilters, watch };
}

function requireValue(argv: string[], index: number, flag: string): string {
  const value = argv[index];
  if (!value || value.startsWith("-"))
    throw new Error("missing value for " + flag);
  return value;
}
