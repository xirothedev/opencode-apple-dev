---
name: Apple App Workflow
description: Full product development loop for iOS and macOS apps - discover the project, plan, patch, build, test, capture visual QA, profile performance, and report evidence. Use for any Apple app change or when the user runs /apple.
---

# Apple App Workflow

Use this skill as the default loop for Apple platform work. The phases are ordered on purpose: correctness first, then visual proof, then performance.

## 1. Discover

- Read `AGENTS.md`, `CLAUDE.md`, `README.md` and project docs before touching code.
- Locate the project: `*.xcodeproj`, `*.xcworkspace`, or `Package.swift`.
- Find the project's own scripts first (for example `Tools/ios.sh`, `Makefile`, `Taskfile`). Prefer them over raw `xcodebuild`: they usually serialize builds, reuse DerivedData and cap jobs.
- Prefer the plugin's `apple_*` tools over raw shell: `apple_project_info` for discovery, `apple_build`/`apple_test` instead of `xcodebuild`, `apple_sim`/`apple_ui` instead of `simctl`, `apple_screenshot` instead of `simctl io screenshot`, `apple_compliance` before an App Store upload. Use shell only for what the tools do not cover.
- Check the environment: `xcrun simctl list devices available`, the project's build lock or status command, and whether a build is already running.
- Read recent history: `git log --oneline -10`, `git status`.

## 2. Plan

State before editing: the change, the files involved, the verification plan (unit test, UI test, screenshot), and acceptance criteria. Ask for approval unless the user asked to run autonomously. Prefer the smallest change that satisfies the request.

## 3. Implement

- Patch in small steps and match the surrounding style.
- Reuse existing components, design tokens and localization keys.
- Do not reformat unrelated code.

## 4. Verify

- Build with `apple_build` (it uses the project wrapper first), not raw `xcodebuild`.
- Run the narrowest tests that cover the change, then the wider suite when touching shared code.
- Only format and lint the files you changed:
  - `swift format lint --strict <files>`
  - `swiftlint lint --quiet --no-cache <files>`
- Parse `xcresult` with `xcresulttool` instead of reading raw logs when available.
- A test run counts as evidence only when you show the result summary.

## 5. Visual QA

- Boot one simulator with `apple_sim`, install and launch the app, and drive the exact flow the user cares about with `apple_ui`.
- Capture a screenshot for each state with `apple_screenshot`, or record a short video for motion.
- Compose a contact sheet before inspecting: extract frames with ffmpeg, tile them, and read the sheet.
- Compare against design references when the project keeps them.
- Store evidence where the project keeps QA artifacts; otherwise `docs/qa/<date>/`.

## 6. Performance

Only after correctness is proven:

- Start with a code-first review (invalidation storms, unstable identity, heavy body work, layout thrash, image decode cost).
- Then collect runtime evidence: ETTrace for launch/runtime latency, memgraph for leaks. Invasive profiling needs explicit consent and must be reverted.
- Report before/after numbers, not impressions.

## 7. Report

Close with: what changed, what passed (with evidence paths), what is unverified, and the remaining risks.
