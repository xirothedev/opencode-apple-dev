export const CHANGELOG_SECTIONS = [
  "Added",
  "Changed",
  "Deprecated",
  "Removed",
  "Fixed",
  "Security",
] as const;

export type ChangelogSection = (typeof CHANGELOG_SECTIONS)[number];

const TYPE_ALIASES: Record<string, ChangelogSection> = {
  feat: "Added",
  feature: "Added",
  added: "Added",
  fix: "Fixed",
  fixed: "Fixed",
  perf: "Changed",
  refactor: "Changed",
  chore: "Changed",
  docs: "Changed",
  changed: "Changed",
  deprecate: "Deprecated",
  deprecated: "Deprecated",
  remove: "Removed",
  removed: "Removed",
  security: "Security",
};

export function normalizeType(type: string): ChangelogSection | undefined {
  return TYPE_ALIASES[type.trim().toLowerCase()];
}

/** Insert "- message" under Unreleased/<Section>, creating Unreleased or the section when needed. */
export function addEntry(
  markdown: string,
  type: string,
  message: string
): string {
  const section = normalizeType(type);
  if (!section) throw new Error("unknown changelog type: " + type);
  const entry = "- " + message.trim();
  const lines = markdown.split("\n");

  let unreleased = lines.findIndex((line) => /^## \[Unreleased\]/.test(line));
  if (unreleased === -1) {
    const firstSection = lines.findIndex((line) => /^## /.test(line));
    const at = firstSection === -1 ? lines.length : firstSection;
    lines.splice(at, 0, "## [Unreleased]", "");
    unreleased = at;
  }

  let end = lines.length;
  for (let i = unreleased + 1; i < lines.length; i++) {
    if (/^## /.test(lines[i])) {
      end = i;
      break;
    }
  }

  let heading = -1;
  for (let i = unreleased + 1; i < end; i++) {
    if (lines[i].trim() === "### " + section) {
      heading = i;
      break;
    }
  }

  if (heading === -1) {
    if (end > 0 && lines[end - 1].trim() !== "") {
      lines.splice(end, 0, "");
      end += 1;
    }
    lines.splice(end, 0, "### " + section, entry, "");
    return lines.join("\n");
  }

  let insertAt = heading + 1;
  for (let i = heading + 1; i < end; i++) {
    if (/^### /.test(lines[i])) break;
    if (lines[i].trim()) insertAt = i + 1;
  }
  lines.splice(insertAt, 0, entry);
  return lines.join("\n");
}

const VERSION_HEADING =
  /^## \[(Unreleased|\d+\.\d+\.\d+)\](?: - \d{4}-\d{2}-\d{2})?$/;

/** Return structural problems; an empty list means the changelog is valid. */
export function validateChangelog(markdown: string): string[] {
  const issues: string[] = [];
  const lines = markdown.split("\n");
  if (!lines.some((line) => /^# Changelog/.test(line))) {
    issues.push("missing '# Changelog' title");
  }
  const seen = new Set<string>();
  for (const line of lines) {
    if (/^## /.test(line)) {
      if (!VERSION_HEADING.test(line)) {
        issues.push("invalid version heading: " + line);
        continue;
      }
      if (seen.has(line)) issues.push("duplicate heading: " + line);
      seen.add(line);
    }
    if (/^### /.test(line)) {
      const name = line.slice(4).trim();
      if (!(CHANGELOG_SECTIONS as readonly string[]).includes(name)) {
        issues.push("unknown section: " + line);
      }
    }
  }
  if (![...seen].some((line) => line.startsWith("## [Unreleased]"))) {
    issues.push("missing '## [Unreleased]' section");
  }
  return issues;
}
