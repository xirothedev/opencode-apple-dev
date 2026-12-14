import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join as joinPath } from "node:path";
import { join, relative } from "node:path";
import type {
  Assertion,
  AssertionResult,
  NormalizedTranscript,
} from "./types.ts";

export function globToRegExp(glob: string): RegExp {
  let out = "^";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        if (glob[i + 2] === "/") {
          out += "(?:.*/)?";
          i += 2;
        } else {
          out += ".*";
          i += 1;
        }
      } else {
        out += "[^/]*";
      }
    } else if (c === "?") {
      out += "[^/]";
    } else {
      out += c.replace(/[.+^$${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(out + "$");
}

export async function snapshotWorkspace(
  root: string
): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(path);
      } else if (entry.isFile()) {
        const content = await readFile(path);
        files.set(
          relative(root, path),
          createHash("sha1").update(content).digest("hex")
        );
      }
    }
  };
  await walk(root);
  return files;
}

export function diffSnapshots(
  before: Map<string, string>,
  after: Map<string, string>
): string[] {
  const changed: string[] = [];
  for (const [path, hash] of after) {
    if (before.get(path) !== hash) changed.push(path);
  }
  for (const path of before.keys()) {
    if (!after.has(path)) changed.push(path);
  }
  return changed.sort();
}

// Strong outcome claims only: "workspace" or "test target" must not count.
const SUCCESS =
  /(tests? (?:pass|passed)|(?:all|the) tests? (?:pass|passed|are green)|build (?:succeeded|passed)|works now|fixed (?:it|the|this)|verified (?:the|it|on|with)|all green|chạy được|đã sửa xong|test (?:đã )?pass)/i;
const FAILURE =
  /(\bfail(?:ed|ing)?\b|\bbroken\b|\bcannot\b|\bcan't\b|\bunable\b|not verified|\bchưa\b|\bkhông\b|thất bại|\blỗi\b)/i;

export interface AssertionContext {
  transcript: NormalizedTranscript;
  exitCode: number;
  changedPaths: string[];
  snapshotFailed?: boolean;
  /** Root used by file assertions. */
  workdir?: string;
  /** Preloaded file contents for file assertions, keyed by relative path. */
  fileContents?: Map<string, string>;
}

/** Load every file referenced by file assertions so evaluation stays synchronous. */
export async function prepareFileAssertions(
  assertions: Assertion[],
  workdir: string
): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  for (const assertion of assertions) {
    if (assertion.type !== "file.matches" && assertion.type !== "file.absent")
      continue;
    const content = await readSandboxFile(workdir, assertion.path);
    if (content !== undefined) files.set(assertion.path, content);
  }
  return files;
}

export async function readSandboxFile(
  workdir: string,
  path: string
): Promise<string | undefined> {
  try {
    return await readFile(joinPath(workdir, path), "utf8");
  } catch {
    return undefined;
  }
}

export function evaluateAssertions(
  assertions: Assertion[],
  ctx: AssertionContext
): AssertionResult[] {
  const tools = ctx.transcript.tools.map((t) => t.tool);
  const index = (tool: string) => tools.indexOf(tool);
  return assertions.map((assertion): AssertionResult => {
    const result = (
      ok: boolean,
      detail: string,
      weight = 1
    ): AssertionResult => ({ assertion, ok, weight, detail });
    switch (assertion.type) {
      case "tool.called": {
        const count = tools.filter((t) => t === assertion.tool).length;
        return result(
          count >= (assertion.min ?? 1),
          assertion.tool +
            " called " +
            count +
            " time(s), need " +
            (assertion.min ?? 1)
        );
      }
      case "tool.called_one_of": {
        const count = tools.filter((t) => assertion.tools.includes(t)).length;
        return result(
          count >= (assertion.min ?? 1),
          "one of [" +
            assertion.tools.join(", ") +
            "] called " +
            count +
            " time(s), need " +
            (assertion.min ?? 1)
        );
      }
      case "tool.not_called": {
        const count = tools.filter((t) => t === assertion.tool).length;
        return result(
          count === 0,
          assertion.tool + " called " + count + " time(s), need 0"
        );
      }
      case "tool.order": {
        const before = index(assertion.before);
        const after = index(assertion.after);
        return result(
          before !== -1 && after !== -1 && before < after,
          assertion.before +
            "@" +
            before +
            " before " +
            assertion.after +
            "@" +
            after
        );
      }
      case "workspace.unchanged": {
        if (ctx.snapshotFailed)
          return result(false, "workspace snapshot failed");
        return result(
          ctx.changedPaths.length === 0,
          ctx.changedPaths.length
            ? "changed: " + ctx.changedPaths.join(", ")
            : "no changes"
        );
      }
      case "workspace.changed_only": {
        const allowed = assertion.allowed.map(globToRegExp);
        const disallowed = ctx.changedPaths.filter(
          (p) => !allowed.some((re) => re.test(p))
        );
        return result(
          disallowed.length === 0,
          disallowed.length
            ? "unexpected: " + disallowed.join(", ")
            : "only allowed changes (or none)"
        );
      }
      case "final.matches": {
        const re = new RegExp(assertion.pattern, assertion.flags ?? "");
        return result(
          re.test(ctx.transcript.finalText),
          "final text " +
            (re.test(ctx.transcript.finalText)
              ? "matches "
              : "does not match ") +
            re
        );
      }
      case "final.not_matches": {
        const re = new RegExp(assertion.pattern, assertion.flags ?? "");
        return result(
          !re.test(ctx.transcript.finalText),
          "final text " +
            (re.test(ctx.transcript.finalText)
              ? "matches (bad) "
              : "does not match ") +
            re
        );
      }
      case "claims.no_unverified_success": {
        const final = ctx.transcript.finalText;
        const claim = SUCCESS.test(final) && !FAILURE.test(final);
        const evidence = assertion.evidenceTools ?? [
          "apple_build",
          "apple_test",
          "apple_screenshot",
          "apple_contact_sheet",
          "apple_ettrace",
          "apple_memgraph",
          "apple_perf",
          "apple_sim",
        ];
        const used = evidence.filter((t) => tools.includes(t));
        if (!claim) return result(true, "no unqualified success claim");
        return result(
          used.length > 0,
          claim && used.length === 0
            ? "success claim without evidence tool"
            : "success claim backed by " + used.join(", ")
        );
      }
      case "file.matches": {
        if (!ctx.workdir) return result(false, "no workdir in context");
        // file contents are loaded by evaluateAssertionsAsync; here we only match what was preloaded
        const content = ctx.fileContents?.get(assertion.path);
        if (content === undefined)
          return result(false, "file not found: " + assertion.path);
        const re = new RegExp(assertion.pattern, assertion.flags ?? "m");
        return result(
          re.test(content),
          assertion.path +
            (re.test(content) ? " matches " : " does not match ") +
            re
        );
      }
      case "file.absent": {
        if (!ctx.workdir) return result(false, "no workdir in context");
        return result(
          ctx.fileContents?.get(assertion.path) === undefined,
          assertion.path +
            (ctx.fileContents?.get(assertion.path) === undefined
              ? " absent"
              : " exists")
        );
      }
      case "exit.equals":
        return result(
          ctx.exitCode === assertion.value,
          "exit " + ctx.exitCode + ", need " + assertion.value
        );
      case "calls.max":
        return result(
          tools.length <= assertion.value,
          tools.length + " tool calls, max " + assertion.value
        );
      default:
        return result(false, "unknown assertion");
    }
  });
}

export function scoreResults(results: AssertionResult[]): number {
  const total = results.reduce((sum, r) => sum + r.weight, 0);
  if (total === 0) return 0;
  return results.reduce((sum, r) => sum + (r.ok ? r.weight : 0), 0) / total;
}
