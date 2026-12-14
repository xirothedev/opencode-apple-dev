export type ReleaseKind = "patch" | "minor" | "major";

/** Compute the next semantic version. A literal version is validated and returned as-is. */
export function nextVersion(
  current: string,
  kind: ReleaseKind | string
): string {
  const match = current.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) throw new Error("not a semver version: " + current);
  if (/^\d+\.\d+\.\d+$/.test(kind)) return kind;
  const [major, minor, patch] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];
  if (kind === "major") return major + 1 + ".0.0";
  if (kind === "minor") return major + "." + (minor + 1) + ".0";
  if (kind === "patch") return major + "." + minor + "." + (patch + 1);
  throw new Error("unknown release kind: " + kind);
}

/** Pull the Keep-a-Changelog section for one version, without its heading. */
export function extractChangelogSection(
  markdown: string,
  version: string
): string | undefined {
  const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const heading = new RegExp("^## \\[?" + escaped + "\\]?[^\\n]*$", "m");
  const start = markdown.search(heading);
  if (start === -1) return undefined;
  const rest = markdown.slice(start);
  const body = rest.slice(rest.indexOf("\n") + 1);
  const next = body.search(/^## /m);
  const section = (next === -1 ? body : body.slice(0, next)).trim();
  return section || undefined;
}

/** Move Unreleased into a dated version section and reopen Unreleased. */
export function updateChangelog(
  markdown: string,
  version: string,
  date: string
): string {
  const unreleased = /^## \[Unreleased\]\s*$/m;
  if (!unreleased.test(markdown)) {
    return markdown.replace(
      /^# .*$/m,
      "$&\n\n## [Unreleased]\n\n## [" + version + "] - " + date
    );
  }
  const body = markdown.replace(unreleased, "## [" + version + "] - " + date);
  const insertAt = body.search(/^## \[/m);
  const head = body.slice(0, insertAt);
  const tail = body.slice(insertAt);
  return head + "## [Unreleased]\n\n" + tail;
}
