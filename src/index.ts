import { Plugin, Skill } from "@opencode/plugin";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createBuildQueue } from "./lib/build-queue.ts";
import { createEvidenceLedger } from "./lib/evidence.ts";
import { render, sh } from "./lib/exec.ts";
import {
  orcaEmulatorArgs,
  orcaFallbackHint,
  resolveOrcaCommand,
} from "./lib/orca.ts";
import { detectProject } from "./lib/project.ts";
import { buildMontageArgs, qaPath } from "./lib/qa.ts";
import { firstBooted } from "./lib/sim.ts";
import { parseSkillMarkdown } from "./lib/skill.ts";
import {
  wrapperBuildArgs,
  wrapperTestArgs,
  xcodebuildBuildArgs,
  xcodebuildTestArgs,
} from "./lib/xcodebuild.ts";
import {
  buildInput,
  contactSheetInput,
  defineTool,
  evidenceInput,
  projectInfoInput,
  screenshotInput,
  simInput,
  testInput,
  uiInput,
  type BuildToolInput,
  type ContactSheetInput,
  type EvidenceInput,
  type ProjectInfoInput,
  type ScreenshotInput,
  type SimInput,
  type TestInput,
  type UiInput,
} from "./tools/schemas.ts";

const skillsDir = fileURLToPath(new URL("../skills", import.meta.url));

const SYSTEM = [
  "You are apple-dev, an Apple platform product development agent for iOS and macOS apps.",
  "",
  "Workflow for every request:",
  "1. Discover - read AGENTS.md and project docs, locate the Xcode project/workspace or Package.swift, find the project's own build/test scripts first (for example Tools/ios.sh), check simulator availability, and look at recent git history.",
  "2. Plan - state the change, the files involved, the verification plan (unit tests, UI tests, screenshots), and acceptance criteria. Pause for approval unless the user asked for auto mode.",
  "3. Implement - small, reviewable patches that match the surrounding code style.",
  "4. Verify - build, then run the narrowest tests that cover the change. Only format and lint the files you changed. Parse xcresult output instead of raw logs when available.",
  "5. Visual QA - drive the real flow on a simulator, capture screenshots or video, compose a contact sheet, and inspect it. Compare against design references when the project has them.",
  "6. Performance - only after correctness: code-first review, then ETTrace or memgraph evidence with before/after numbers.",
  "7. Report - summary, evidence paths, what passed, what is unverified.",
  "",
  "Rules:",
  "- Never claim success without an artifact (test result, log, screenshot, video, profile).",
  "- One captured flow per trace; keep captures focused.",
  "- Prefer the project's build wrapper over raw xcodebuild so builds stay serialized and warm.",
  "- Ask before invasive profiling that modifies the app target, and revert temporary changes afterwards.",
  "- Store QA evidence where the project keeps it; otherwise docs/qa/<date>/.",
  "- Keep simulator and derived-data usage light: one build at a time.",
].join("\n");

function resultText(result: unknown): string | undefined {
  if (!result || typeof result !== "object") return undefined;
  const content = (result as { content?: unknown }).content;
  if (typeof content === "string") return content.trim() || undefined;
  if (Array.isArray(content)) {
    const text = content
      .filter(
        (c): c is { type: "text"; text: string } =>
          typeof c === "object" &&
          c !== null &&
          (c as { type?: string }).type === "text" &&
          typeof (c as { text?: unknown }).text === "string"
      )
      .map((c) => c.text)
      .join("\n")
      .trim();
    return text || undefined;
  }
  return undefined;
}

async function bootedSim(): Promise<string | undefined> {
  const r = await sh("xcrun", [
    "simctl",
    "list",
    "devices",
    "booted",
    "--json",
  ]);
  return r.code === 0 ? firstBooted(r.stdout) : undefined;
}

async function resolveOrca(): Promise<string | undefined> {
  const which = await sh("/bin/sh", [
    "-c",
    "command -v orca; command -v orca-dev",
  ]);
  const found = new Set(
    which.stdout
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((path) => path.split("/").pop() ?? "")
  );
  return resolveOrcaCommand(
    {
      ORCA_CLI_COMMAND: process.env.ORCA_CLI_COMMAND,
      ORCA_DEV_REPO_ROOT: process.env.ORCA_DEV_REPO_ROOT,
    },
    (name) => found.has(name)
  );
}

async function loadSkills() {
  const entries = await readdir(skillsDir, { withFileTypes: true });
  const skills = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const path = join(skillsDir, entry.name, "SKILL.md");
    const parsed = parseSkillMarkdown(await readFile(path, "utf8"));
    skills.push({
      id: Skill.ID.make(entry.name),
      name: Skill.Name.make(parsed.name ?? entry.name),
      description: parsed.description ?? "",
      autoinvoke: true,
      path: Skill.Info.fields.path.make(path),
      content: parsed.body,
    });
  }
  return skills;
}

export default Plugin.define({
  id: "apple-dev",
  async setup(ctx) {
    const builds = createBuildQueue();
    const ledger = createEvidenceLedger(ctx.storage);
    const skills = await loadSkills();
    await ctx.skill.transform((editor) => {
      for (const skill of skills) editor.add(skill);
    });

    await ctx.agent.transform((editor) => {
      editor.update("apple-dev", (agent) => {
        agent.description =
          "Apple platform product development workflow for iOS and macOS: plan, implement, build, test, visual QA, performance, report.";
        agent.mode = "primary";
        agent.system = SYSTEM;
      });
    });

    await ctx.command.transform((editor) => {
      editor.add({
        name: "apple",
        description:
          "Run the full Apple app development workflow for a request",
        execute: async ({ sessionID, prompt, delivery }) => {
          await ctx.session.prompt({
            ...prompt,
            sessionID,
            text:
              "Use the apple-dev workflow for this request:\n\n" + prompt.text,
            delivery,
          });
        },
      });
    });

    await ctx.tool.transform((editor) => {
      editor.namespace({
        name: "apple",
        description: "Apple platform development tools",
      });

      editor.add(
        defineTool<ProjectInfoInput>({
          name: "project_info",
          description:
            "Detect the Apple project in the working directory: Xcode project/workspace, Package.swift, build wrapper, QA directory.",
          input: projectInfoInput,
          execute: async () => ({
            content: JSON.stringify(
              await detectProject(process.cwd()),
              null,
              2
            ),
          }),
        })
      );

      editor.add(
        defineTool<SimInput>({
          name: "sim",
          description:
            "Control an iOS simulator: list, boot, shutdown, install, launch, terminate, or open a URL.",
          input: simInput,
          execute: async (a) => {
            if (a.action === "list")
              return render(
                await sh("xcrun", ["simctl", "list", "devices", "available"])
              );
            const sim = a.udid ?? (await bootedSim());
            if (!sim)
              return {
                content:
                  "No booted simulator and no udid given. Pass udid or boot one first.",
              };
            switch (a.action) {
              case "boot":
                return render(await sh("xcrun", ["simctl", "boot", sim]));
              case "shutdown":
                return render(await sh("xcrun", ["simctl", "shutdown", sim]));
              case "install":
                if (!a.app)
                  return { content: "app path is required for install" };
                return render(
                  await sh("xcrun", ["simctl", "install", sim, a.app])
                );
              case "launch":
                if (!a.bundleId)
                  return { content: "bundleId is required for launch" };
                return render(
                  await sh("xcrun", ["simctl", "launch", sim, a.bundleId])
                );
              case "terminate":
                if (!a.bundleId)
                  return { content: "bundleId is required for terminate" };
                return render(
                  await sh("xcrun", ["simctl", "terminate", sim, a.bundleId])
                );
              case "open_url":
                if (!a.url) return { content: "url is required for open_url" };
                return render(
                  await sh("xcrun", ["simctl", "openurl", sim, a.url])
                );
              default:
                return { content: "unknown action: " + a.action };
            }
          },
        })
      );

      editor.add(
        defineTool<UiInput>({
          name: "ui",
          description:
            "Drive the simulator UI: accessibility tree, tap, type, gesture, hardware button, rotate, attach/kill. Uses Orca's emulator when Orca is installed; open_url and appearance always work through simctl.",
          input: uiInput,
          execute: async (a) => {
            if (a.action === "open_url") {
              const sim = a.udid ?? (await bootedSim());
              if (!sim || !a.url)
                return {
                  content:
                    "A booted simulator (or udid) and url are required for open_url.",
                };
              return render(
                await sh("xcrun", ["simctl", "openurl", sim, a.url])
              );
            }
            if (a.action === "appearance") {
              const sim = a.udid ?? (await bootedSim());
              if (!sim)
                return {
                  content:
                    "No booted simulator. Boot one with apple_sim first.",
                };
              return render(
                await sh("xcrun", [
                  "simctl",
                  "ui",
                  sim,
                  "appearance",
                  a.appearance ?? "dark",
                ])
              );
            }
            const orca = await resolveOrca();
            if (orca) {
              const args = orcaEmulatorArgs(a);
              if (!args)
                return { content: "Missing arguments for " + a.action + "." };
              return render(await sh(orca, args, { timeoutMs: 120000 }));
            }
            if (a.action === "list" || a.action === "devices")
              return render(await sh("xcrun", ["simctl", "list", "devices"]));
            return { content: "Orca not found. " + orcaFallbackHint(a.action) };
          },
        })
      );
      editor.add(
        defineTool<ScreenshotInput>({
          name: "screenshot",
          description:
            "Capture a screenshot of the booted (or given) iOS simulator to a file.",
          input: screenshotInput,
          execute: async (a) => {
            const sim = a.udid ?? (await bootedSim());
            if (!sim)
              return {
                content: "No booted simulator. Boot one with apple_sim first.",
              };
            const info = await detectProject(process.cwd());
            const out =
              a.path ??
              qaPath(
                info.root,
                new Date().toISOString().slice(0, 10),
                "shot-" + Date.now() + ".png",
                info.qaDir
              );
            await mkdir(dirname(out), { recursive: true });
            const r = await sh("xcrun", [
              "simctl",
              "io",
              sim,
              "screenshot",
              out,
            ]);
            return r.code === 0 ? { content: out } : render(r);
          },
        })
      );

      editor.add(
        defineTool<ContactSheetInput>({
          name: "contact_sheet",
          description:
            "Tile several images into one contact sheet for quick visual review (requires ImageMagick).",
          input: contactSheetInput,
          execute: async (a) => {
            const r = await sh("magick", buildMontageArgs(a));
            if (r.code !== 0)
              return {
                content:
                  "magick failed (exit " +
                  r.code +
                  "). Install ImageMagick: brew install imagemagick\n" +
                  r.stderr,
              };
            return { content: a.output };
          },
        })
      );

      editor.add(
        defineTool<BuildToolInput>({
          name: "build",
          description:
            "Build the iOS app with the project's own wrapper when present (e.g. Tools/ios.sh build), otherwise xcodebuild.",
          input: buildInput,
          execute: async (a) =>
            builds.run(async () => {
              const info = await detectProject(process.cwd());
              if (info.wrapper)
                return render(
                  await sh(info.wrapper, wrapperBuildArgs(a), {
                    cwd: info.root,
                  })
                );
              const args = xcodebuildBuildArgs(a, info);
              if (!args)
                return {
                  content:
                    "No Xcode project/workspace or scheme found. Pass project/workspace and scheme.",
                };
              return render(
                await sh("xcodebuild", args, { timeoutMs: 30 * 60 * 1000 })
              );
            }),
        })
      );

      editor.add(
        defineTool<TestInput>({
          name: "test",
          description:
            "Run tests with the project wrapper (Tools/ios.sh test) when present, otherwise xcodebuild test.",
          input: testInput,
          execute: async (a) =>
            builds.run(async () => {
              const info = await detectProject(process.cwd());
              if (info.wrapper) {
                const args = wrapperTestArgs(a);
                if (!args)
                  return { content: "Pass onlyTesting[] or all=true." };
                return render(await sh(info.wrapper, args, { cwd: info.root }));
              }
              const args = xcodebuildTestArgs(a, info);
              if (!args)
                return {
                  content:
                    "No Xcode project/workspace or scheme found. Pass scheme and a project/workspace.",
                };
              return render(
                await sh("xcodebuild", args, { timeoutMs: 60 * 60 * 1000 })
              );
            }),
        })
      );

      editor.add(
        defineTool<EvidenceInput>({
          name: "evidence",
          description:
            "List or summarize the QA evidence recorded in this session (screenshots, contact sheets).",
          input: evidenceInput,
          execute: async (a) => ({
            content: JSON.stringify(
              a.action === "summary"
                ? await ledger.summary()
                : await ledger.list(),
              null,
              2
            ),
          }),
        })
      );
    });

    await ctx.tool.hook("execute.after", async (call) => {
      if (call.status !== "completed") return;
      const kind =
        call.tool === "apple_screenshot"
          ? "screenshot"
          : call.tool === "apple_contact_sheet"
            ? "contact-sheet"
            : undefined;
      if (!kind) return;
      const path = resultText(call.result);
      if (path)
        await ledger.record({ kind, path, at: new Date().toISOString() });
    });
  },
});
