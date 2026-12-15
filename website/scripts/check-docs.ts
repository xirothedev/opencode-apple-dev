/**
 * Structural checks for the docs content, following the perfect-docs standard:
 * links and anchors, reference coverage, cross-links and required frontmatter.
 *
 * Run with `bun run check:docs` from website/.
 */
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const contentRoot = fileURLToPath(new URL("../content/docs", import.meta.url));
const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

interface Page {
  file: string;
  route: string;
  anchors: Set<string>;
  source: string;
}

const errors: string[] = [];

function slugify(text: string): string {
  return stripTags(text)
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s+/g, "-");
}

/** Remove HTML tags until no tag remains, so nested fragments cannot leak. */
function stripTags(text: string): string {
  let result = text;
  let previous: string;
  do {
    previous = result;
    result = result.replace(/<[^>]+>/g, "");
  } while (result !== previous);
  return result;
}

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(path)));
    else if (entry.name.endsWith(".mdx")) files.push(path);
  }
  return files;
}

function routeFor(file: string): string {
  const rel = relative(contentRoot, file)
    .replace(/\\/g, "/")
    .replace(/\.mdx$/, "");
  const parts = rel.split("/");
  if (parts.at(-1) === "index") parts.pop();
  return "/docs" + (parts.length ? "/" + parts.join("/") : "");
}

function anchorsFor(source: string): Set<string> {
  const anchors = new Set<string>();
  let fenced = false;
  for (const line of source.split("\n")) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (fenced) continue;
    const match = /^(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (match) anchors.add(slugify(match[2]));
  }
  return anchors;
}

function frontmatter(source: string): Record<string, string> {
  const match = /^---\n([\s\S]*?)\n---/.exec(source);
  if (!match) return {};
  const fields: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const field = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (field) fields[field[1]] = field[2].trim();
  }
  return fields;
}

function bodyWithoutFences(source: string): string {
  let fenced = false;
  return source
    .split("\n")
    .filter((line) => {
      if (/^\s*```/.test(line)) {
        fenced = !fenced;
        return false;
      }
      return !fenced;
    })
    .join("\n");
}

const pages: Page[] = [];
for (const file of await walk(contentRoot)) {
  const source = await readFile(file, "utf8");
  pages.push({
    file,
    route: routeFor(file),
    anchors: anchorsFor(source),
    source,
  });
}

const byRoute = new Map(pages.map((page) => [page.route, page]));

// 1. Required frontmatter.
for (const page of pages) {
  const fields = frontmatter(page.source);
  for (const required of ["title", "description"]) {
    if (!fields[required]) {
      errors.push(
        `${relative(repoRoot, page.file)}: missing frontmatter "${required}"`
      );
    }
  }
}

// 2. Internal links and anchors.
const linkPattern = /\]\(([^)\s]+)\)|href="([^"]+)"/g;
for (const page of pages) {
  for (const match of bodyWithoutFences(page.source).matchAll(linkPattern)) {
    const target = match[1] ?? match[2];
    if (!target || /^(https?:|mailto:|#)/.test(target)) continue;

    const [pathname, rawAnchor] = target.split("#");
    const linked = byRoute.get(pathname);
    if (!linked) {
      errors.push(
        `${relative(repoRoot, page.file)}: link to unknown page ${target}`
      );
      continue;
    }
    if (rawAnchor && !linked.anchors.has(rawAnchor)) {
      errors.push(
        `${relative(repoRoot, page.file)}: link to unknown anchor ${target}`
      );
    }
  }
}

// 3. Reference coverage: every tool and skill has an entry.
const indexSource = await readFile(join(repoRoot, "src", "index.ts"), "utf8");
// The plugin registers tools under the "apple" namespace, so a defineTool name
// of "build" becomes callable as "apple_build".
const toolNames = [
  ...indexSource.matchAll(/defineTool<[^>]+>\(\{\s*name:\s*"([^"]+)"/g),
].map((match) => `apple_${match[1]}`);
const skillNames = (
  await readdir(join(repoRoot, "skills"), { withFileTypes: true })
)
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

const toolsEntry = byRoute.get("/docs/reference/tools");
const skillsEntry = byRoute.get("/docs/reference/skills");
if (!toolsEntry)
  errors.push("missing reference entry page /docs/reference/tools");
if (!skillsEntry)
  errors.push("missing reference entry page /docs/reference/skills");

for (const tool of toolNames) {
  if (!toolsEntry?.anchors.has(tool)) {
    errors.push(`reference/tools.mdx: no entry for tool "${tool}"`);
  }
}
for (const skill of skillNames) {
  if (!skillsEntry?.anchors.has(skill)) {
    errors.push(`reference/skills.mdx: no entry for skill "${skill}"`);
  }
}

// 4. Cross-links: every reference entry is linked from a non-reference page.
const inbound = new Set<string>();
for (const page of pages) {
  if (page.route.startsWith("/docs/reference")) continue;
  for (const match of bodyWithoutFences(page.source).matchAll(linkPattern)) {
    const target = match[1] ?? match[2];
    if (!target?.startsWith("/docs/")) continue;
    const [pathname, anchor] = target.split("#");
    if (anchor) inbound.add(`${pathname}#${anchor}`);
    else inbound.add(pathname);
  }
}
for (const tool of toolNames) {
  if (!inbound.has(`/docs/reference/tools#${tool}`)) {
    errors.push(
      `cross-link: no Learn or Guide links to /docs/reference/tools#${tool}`
    );
  }
}
for (const skill of skillNames) {
  if (!inbound.has(`/docs/reference/skills#${skill}`)) {
    errors.push(
      `cross-link: no Learn or Guide links to /docs/reference/skills#${skill}`
    );
  }
}

if (errors.length) {
  console.error(`check-docs: ${errors.length} problem(s)\n`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(
  `check-docs: ok - ${pages.length} pages, ${toolNames.length} tools, ${skillNames.length} skills`
);
