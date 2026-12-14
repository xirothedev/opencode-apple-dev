import { describe, expect, test } from "bun:test";
import {
  buildModuleGraph,
  groupOf,
  parseImports,
  resolveImport,
  toMermaid,
} from "../src/lib/module-graph.ts";

describe("parseImports", () => {
  test("keeps relative specifiers only, deduped", () => {
    const source =
      'import { a } from "./a.ts";\nimport type { B } from "../lib/b.ts";\nimport x from "node:fs";\nconst y = await import("./c.ts");\nimport { a2 } from "./a.ts";';
    expect(parseImports(source)).toEqual(["./a.ts", "../lib/b.ts", "./c.ts"]);
  });
});

describe("resolveImport", () => {
  test("resolves within the tree", () => {
    expect(resolveImport("src/lib/a.ts", "./b.ts")).toBe("src/lib/b.ts");
    expect(resolveImport("src/lib/a.ts", "../tools/c.ts")).toBe(
      "src/tools/c.ts"
    );
  });
  test("ignores package imports and paths leaving the tree", () => {
    expect(resolveImport("src/a.ts", "node:fs")).toBeUndefined();
    expect(resolveImport("src/a.ts", "../../outside.ts")).toBeUndefined();
  });
});

describe("buildModuleGraph", () => {
  test("keeps known nodes and sorts edges", () => {
    const graph = buildModuleGraph({
      "src/b.ts": ["src/c.ts"],
      "src/a.ts": ["src/c.ts", "src/missing.ts"],
      "src/c.ts": [],
    });
    expect(graph.nodes).toEqual(["src/a.ts", "src/b.ts", "src/c.ts"]);
    expect(graph.edges).toEqual([
      { from: "src/a.ts", to: "src/c.ts" },
      { from: "src/b.ts", to: "src/c.ts" },
    ]);
  });
});

describe("toMermaid", () => {
  test("groups by directory and emits edges", () => {
    const graph = buildModuleGraph({
      "src/index.ts": ["src/lib/a.ts"],
      "src/lib/a.ts": [],
    });
    const mermaid = toMermaid(graph);
    expect(mermaid).toContain('subgraph "src"');
    expect(mermaid).toContain('subgraph "src/lib"');
    expect(mermaid).toContain("src_index_ts --> src_lib_a_ts");
    expect(groupOf("src/lib/preview/x.ts")).toBe("src/lib/preview");
  });
});
