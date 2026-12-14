import { Plugin, Skill } from "@opencode/plugin"
import { execFile } from "node:child_process"
import { readdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

const run = promisify(execFile)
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
        name: "sim_list",
        description: "List available iOS simulators with name, UDID, state and runtime.",
        input: { type: "object", properties: {}, additionalProperties: false },
        options: { namespace: "apple", codemode: true },
        execute: async () => {
          const { stdout } = await run("xcrun", ["simctl", "list", "devices", "available", "--json"])
          return { content: stdout }
        },
      })
    })
  },
})
