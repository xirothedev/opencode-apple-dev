/** Extract relative import specifiers from TypeScript source. */
export function parseImports(source: string): string[] {
  const specifiers: string[] = [];
  const pattern = /(?:from\s+|import\s*\(\s*)["'](\.[^"']+)["']/g;
  for (const match of source.matchAll(pattern)) specifiers.push(match[1]);
  return [...new Set(specifiers)];
}

/** Resolve a relative import against a repo-relative file path; undefined when it leaves the tree. */
export function resolveImport(
  from: string,
  specifier: string
): string | undefined {
  if (!specifier.startsWith(".")) return undefined;
  const parts = from.split("/").slice(0, -1);
  for (const segment of specifier.split("/")) {
    if (segment === "." || segment === "") continue;
    if (segment === "..") {
      if (parts.length === 0) return undefined;
      parts.pop();
    } else {
      parts.push(segment);
    }
  }
  return parts.join("/");
}

export interface ModuleGraph {
  nodes: string[];
  edges: Array<{ from: string; to: string }>;
}

export function buildModuleGraph(files: Record<string, string[]>): ModuleGraph {
  const nodes = Object.keys(files).sort();
  const known = new Set(nodes);
  const edges: Array<{ from: string; to: string }> = [];
  for (const from of nodes) {
    for (const to of files[from]) {
      if (known.has(to) && to !== from) edges.push({ from, to });
    }
  }
  edges.sort((a, b) => (a.from + a.to).localeCompare(b.from + b.to));
  return { nodes, edges };
}

export function groupOf(path: string): string {
  const parts = path.split("/");
  return parts.length > 2 ? parts.slice(0, -1).join("/") : parts[0];
}

function nodeId(path: string): string {
  return path.replace(/[^a-zA-Z0-9]/g, "_");
}

/** Deterministic Mermaid flowchart with one subgraph per directory. */
export function toMermaid(graph: ModuleGraph): string {
  const groups = new Map<string, string[]>();
  for (const node of graph.nodes) {
    const group = groupOf(node);
    groups.set(group, [...(groups.get(group) ?? []), node]);
  }
  const lines = ["flowchart LR"];
  for (const [group, members] of [...groups.entries()].sort()) {
    lines.push('  subgraph "' + group + '"');
    for (const member of members) {
      lines.push(
        "    " + nodeId(member) + '["' + member.split("/").slice(-1)[0] + '"]'
      );
    }
    lines.push("  end");
  }
  for (const edge of graph.edges) {
    lines.push("  " + nodeId(edge.from) + " --> " + nodeId(edge.to));
  }
  return lines.join("\n") + "\n";
}
