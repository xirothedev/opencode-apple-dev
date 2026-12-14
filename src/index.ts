import { Plugin, Skill } from "@opencode/plugin"
import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdir, readdir, readFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const skillsDir = fileURLToPath(new URL("../skills", import.meta.url))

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
].join("\n")

type ExecResult = { stdout: string; stderr: string; code: number }

function sh(cmd: string, args: string[], opts: { cwd?: string; timeoutMs?: number } = {}): Promise<ExecResult> {
  return new Promise((resolve) => {
    execFile(cmd, args, { cwd: opts.cwd, timeout: opts.timeoutMs, maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      const raw = error ? (error as NodeJS.ErrnoException).code : 0
      const code = typeof raw === "number" ? raw : error ? 1 : 0
      resolve({ stdout: String(stdout ?? ""), stderr: String(stderr ?? ""), code })
    })
  })
}

function render(r: ExecResult): { content: string } {
  const out = [r.stdout.trim(), r.stderr.trim()].filter(Boolean).join("\n")
  if (r.code === 0) return { content: out || "(no output)" }
  return { content: "exit " + r.code + "\n" + (out || "(no output)") }
}

async function findFiles(root: string, maxDepth: number, match: (name: string) => boolean): Promise<string[]> {
  const found: string[] = []
  const skip = new Set(["node_modules", "DerivedData", ".build", ".git", "references", "build"])
  const walk = async (dir: string, depth: number): Promise<void> => {
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue
      if (skip.has(entry.name)) continue
      const path = join(dir, entry.name)
      if (match(entry.name)) found.push(path)
      if (entry.isDirectory() && depth < maxDepth) await walk(path, depth + 1)
    }
  }
  await walk(root, 0)
  return found
}

interface ProjectInfo {
  root: string
  xcodeproj?: string
  xcworkspace?: string
  packageSwift?: string
  wrapper?: string
  qaDir?: string
}

async function detectProject(cwd: string): Promise<ProjectInfo> {
  const projects = await findFiles(cwd, 3, (n) => n.endsWith(".xcodeproj"))
  const workspaces = await findFiles(cwd, 3, (n) => n.endsWith(".xcworkspace") && !n.includes(".xcodeproj"))
  const packages = await findFiles(cwd, 2, (n) => n === "Package.swift")
  const wrapper = ["Tools/ios.sh", "tools/ios.sh", "scripts/ios.sh"].map((p) => join(cwd, p)).find((p) => existsSync(p))
  const qaDir = ["docs/qa", ".opencode/qa", "qa"].map((p) => join(cwd, p)).find((p) => existsSync(p))
  return {
    root: cwd,
    xcodeproj: projects[0],
    xcworkspace: workspaces[0],
    packageSwift: packages[0],
    wrapper,
    qaDir,
  }
}

async function bootedSim(): Promise<string | undefined> {
  const r = await sh("xcrun", ["simctl", "list", "devices", "booted", "--json"])
  if (r.code !== 0) return undefined
  try {
    const data = JSON.parse(r.stdout) as { devices: Record<string, Array<{ udid: string; state: string }>> }
    for (const list of Object.values(data.devices)) {
      for (const device of list) if (device.state === "Booted") return device.udid
    }
  } catch {
    return undefined
  }
  return undefined
}

async function loadSkills() {
  const entries = await readdir(skillsDir, { withFileTypes: true })
  const skills = []
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const path = join(skillsDir, entry.name, "SKILL.md")
    const raw = await readFile(path, "utf8")
    const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
    const meta = match?.[1] ?? ""
    const body = (match?.[2] ?? raw).trim()
    const name = meta.match(/^name:\s*(.+)$/m)?.[1]?.trim() ?? entry.name
    const description = meta.match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? ""
    skills.push({
      id: Skill.ID.make(entry.name),
      name: Skill.Name.make(name),
      description,
      autoinvoke: true,
      path: Skill.Info.fields.path.make(path),
      content: body,
    })
  }
  return skills
}

export default Plugin.define({
  id: "apple-dev",
  async setup(ctx) {
    const skills = await loadSkills()
    await ctx.skill.transform((editor) => {
      for (const skill of skills) editor.add(skill)
    })

    await ctx.agent.transform((editor) => {
      editor.update("apple-dev", (agent) => {
        agent.description = "Apple platform product development workflow for iOS and macOS: plan, implement, build, test, visual QA, performance, report."
        agent.mode = "primary"
        agent.system = SYSTEM
      })
    })

    await ctx.command.transform((editor) => {
      editor.add({
        name: "apple",
        description: "Run the full Apple app development workflow for a request",
        execute: async ({ sessionID, prompt, delivery }) => {
          await ctx.session.prompt({
            ...prompt,
            sessionID,
            text: "Use the apple-dev workflow for this request:\n\n" + prompt.text,
            delivery,
          })
        },
      })
    })

    await ctx.tool.transform((editor) => {
      editor.namespace({ name: "apple", description: "Apple platform development tools" })

      editor.add({
        name: "project_info",
        description: "Detect the Apple project in the working directory: Xcode project/workspace, Package.swift, build wrapper, QA directory.",
        input: { type: "object", properties: {}, additionalProperties: false },
        options: { namespace: "apple", codemode: true },
        execute: async () => ({ content: JSON.stringify(await detectProject(process.cwd()), null, 2) }),
      })

      editor.add({
        name: "sim",
        description: "Control an iOS simulator: list, boot, shutdown, install, launch, terminate, or open a URL.",
        input: {
          type: "object",
          properties: {
            action: { type: "string", enum: ["list", "boot", "shutdown", "install", "launch", "terminate", "open_url"] },
            udid: { type: "string" },
            app: { type: "string", description: "Path to the .app for install" },
            bundleId: { type: "string" },
            url: { type: "string" },
          },
          required: ["action"],
          additionalProperties: false,
        },
        options: { namespace: "apple", codemode: true },
        execute: async (input) => {
          const a = input as { action: string; udid?: string; app?: string; bundleId?: string; url?: string }
          if (a.action === "list") return render(await sh("xcrun", ["simctl", "list", "devices", "available"]))
          const sim = a.udid ?? (await bootedSim())
          if (!sim) return { content: "No booted simulator and no udid given. Pass udid or boot one first." }
          switch (a.action) {
            case "boot":
              return render(await sh("xcrun", ["simctl", "boot", sim]))
            case "shutdown":
              return render(await sh("xcrun", ["simctl", "shutdown", sim]))
            case "install":
              if (!a.app) return { content: "app path is required for install" }
              return render(await sh("xcrun", ["simctl", "install", sim, a.app]))
            case "launch":
              if (!a.bundleId) return { content: "bundleId is required for launch" }
              return render(await sh("xcrun", ["simctl", "launch", sim, a.bundleId]))
            case "terminate":
              if (!a.bundleId) return { content: "bundleId is required for terminate" }
              return render(await sh("xcrun", ["simctl", "terminate", sim, a.bundleId]))
            case "open_url":
              if (!a.url) return { content: "url is required for open_url" }
              return render(await sh("xcrun", ["simctl", "openurl", sim, a.url]))
            default:
              return { content: "unknown action: " + a.action }
          }
        },
      })

      editor.add({
        name: "screenshot",
        description: "Capture a screenshot of the booted (or given) iOS simulator to a file.",
        input: {
          type: "object",
          properties: { udid: { type: "string" }, path: { type: "string" } },
          additionalProperties: false,
        },
        options: { namespace: "apple", codemode: true },
        execute: async (input) => {
          const a = input as { udid?: string; path?: string }
          const sim = a.udid ?? (await bootedSim())
          if (!sim) return { content: "No booted simulator. Boot one with apple_sim first." }
          const out = a.path ?? join(process.cwd(), "docs", "qa", new Date().toISOString().slice(0, 10), "shot-" + Date.now() + ".png")
          await mkdir(dirname(out), { recursive: true })
          const r = await sh("xcrun", ["simctl", "io", sim, "screenshot", out])
          return r.code === 0 ? { content: out } : render(r)
        },
      })

      editor.add({
        name: "contact_sheet",
        description: "Tile several images into one contact sheet for quick visual review (requires ImageMagick).",
        input: {
          type: "object",
          properties: {
            images: { type: "array", items: { type: "string" } },
            output: { type: "string" },
            columns: { type: "number" },
            width: { type: "number" },
          },
          required: ["images", "output"],
          additionalProperties: false,
        },
        options: { namespace: "apple", codemode: true },
        execute: async (input) => {
          const a = input as { images: string[]; output: string; columns?: number; width?: number }
          const args = ["montage", ...a.images, "-tile", String(a.columns ?? 4) + "x", "-geometry", String(a.width ?? 320) + "x+4+4", "-background", "#666666", a.output]
          const r = await sh("magick", args)
          if (r.code !== 0) return { content: "magick failed (exit " + r.code + "). Install ImageMagick: brew install imagemagick\n" + r.stderr }
          return { content: a.output }
        },
      })

      editor.add({
        name: "build",
        description: "Build the iOS app with the project's own wrapper when present (e.g. Tools/ios.sh build), otherwise xcodebuild.",
        input: {
          type: "object",
          properties: {
            scheme: { type: "string" },
            destination: { type: "string" },
            project: { type: "string" },
            workspace: { type: "string" },
            release: { type: "boolean" },
            force: { type: "boolean" },
          },
          additionalProperties: false,
        },
        options: { namespace: "apple", codemode: true },
        execute: async (input) => {
          const a = input as { scheme?: string; destination?: string; project?: string; workspace?: string; release?: boolean; force?: boolean }
          const info = await detectProject(process.cwd())
          if (info.wrapper) {
            const args = ["build"]
            if (a.force) args.push("--force")
            if (a.release) args.push("--release")
            return render(await sh(info.wrapper, args, { cwd: info.root }))
          }
          const target = a.workspace ?? info.xcworkspace ? ["-workspace", a.workspace ?? info.xcworkspace!] : a.project ?? info.xcodeproj ? ["-project", a.project ?? info.xcodeproj!] : undefined
          if (!target) return { content: "No Xcode project/workspace found. Pass project or workspace." }
          const scheme = a.scheme
          if (!scheme) return { content: "scheme is required for xcodebuild" }
          const args = [...target, "-scheme", scheme, "-configuration", a.release ? "Release" : "Debug"]
          if (a.destination) args.push("-destination", a.destination)
          args.push("build")
          return render(await sh("xcodebuild", args, { timeoutMs: 30 * 60 * 1000 }))
        },
      })

      editor.add({
        name: "test",
        description: "Run tests with the project wrapper (Tools/ios.sh test) when present, otherwise xcodebuild test.",
        input: {
          type: "object",
          properties: {
            scheme: { type: "string" },
            destination: { type: "string" },
            onlyTesting: { type: "array", items: { type: "string" } },
            all: { type: "boolean" },
            keepBooted: { type: "boolean" },
          },
          additionalProperties: false,
        },
        options: { namespace: "apple", codemode: true },
        execute: async (input) => {
          const a = input as { scheme?: string; destination?: string; onlyTesting?: string[]; all?: boolean; keepBooted?: boolean }
          const info = await detectProject(process.cwd())
          if (info.wrapper) {
            const args = ["test"]
            if (a.all) args.push("--all")
            for (const id of a.onlyTesting ?? []) args.push("--only-testing", id)
            if (a.keepBooted) args.push("--keep-booted")
            if (!a.all && (a.onlyTesting ?? []).length === 0) return { content: "Pass onlyTesting[] or all=true." }
            return render(await sh(info.wrapper, args, { cwd: info.root }))
          }
          if (!a.scheme) return { content: "scheme is required for xcodebuild test" }
          const args = ["-scheme", a.scheme]
          if (a.destination) args.push("-destination", a.destination)
          args.push("test")
          for (const id of a.onlyTesting ?? []) args.push("-only-testing:" + id)
          return render(await sh("xcodebuild", args, { timeoutMs: 60 * 60 * 1000 }))
        },
      })
    })
  },
})