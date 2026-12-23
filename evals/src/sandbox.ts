import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface Sandbox {
  dir: string;
  cleanup: () => Promise<void>;
}

export interface SandboxOptions {
  name: string;
  pluginPath: string;
  fixture?: string;
  keep?: boolean;
}

/** Create an isolated project copy with this plugin enabled. */
export async function createSandbox(options: SandboxOptions): Promise<Sandbox> {
  const base = join(process.env.TMPDIR ?? tmpdir(), "opencode-evals");
  await mkdir(base, { recursive: true });
  const dir = await mkdtemp(
    join(base, options.name.replace(/[^a-zA-Z0-9_-]/g, "-") + "-")
  );
  if (options.fixture) await cp(options.fixture, dir, { recursive: true });
  await writeFile(
    join(dir, "opencode.json"),
    JSON.stringify(
      {
        $schema: "https://opencode.ai/config.json",
        plugins: [options.pluginPath],
      },
      null,
      2
    ) + "\n"
  );
  return {
    dir,
    cleanup: async () => {
      if (!options.keep) await rm(dir, { recursive: true, force: true });
    },
  };
}
