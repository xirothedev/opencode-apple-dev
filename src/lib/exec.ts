import { execFile } from "node:child_process";

export type ExecResult = { stdout: string; stderr: string; code: number };

export interface ExecOptions {
  cwd?: string;
  timeoutMs?: number;
}

export function sh(
  cmd: string,
  args: string[],
  opts: ExecOptions = {}
): Promise<ExecResult> {
  return new Promise((resolve) => {
    execFile(
      cmd,
      args,
      { cwd: opts.cwd, timeout: opts.timeoutMs, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout, stderr) => {
        const raw = error ? (error as NodeJS.ErrnoException).code : 0;
        const code = typeof raw === "number" ? raw : error ? 1 : 0;
        resolve({
          stdout: String(stdout ?? ""),
          stderr: String(stderr ?? ""),
          code,
        });
      }
    );
  });
}

export function render(r: ExecResult): { content: string } {
  const out = [r.stdout.trim(), r.stderr.trim()].filter(Boolean).join("\n");
  if (r.code === 0) return { content: out || "(no output)" };
  return { content: "exit " + r.code + "\n" + (out || "(no output)") };
}
