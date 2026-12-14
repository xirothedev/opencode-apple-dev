---
name: iOS Debugger
description: Build, run, and debug an iOS app on the Simulator - discover a booted device, drive its UI, capture screenshots and logs. Use when launching an app, inspecting simulator UI or logs, or diagnosing runtime behavior.
---

# iOS Debugger

## When to use

- The user asks to run, launch, tap through, or debug an iOS app on the Simulator.
- You need simulator UI state, a screenshot, or console output as evidence.
- Another skill needs device control (visual QA, profiling, leak hunting).

## Workflow

1. Find a booted simulator with `apple_sim` (`action: "list"` returns name, UDID, state, runtime). Pick one whose state is `Booted`. If none is booted, ask the user to boot one; boot it yourself only when asked.
   - Device-control backend, in order: **Orca** when installed (`apple_ui` forwards to `orca emulator`, which wraps serve-sim with device scoping), then **XcodeBuildMCP** when configured, then plain `xcrun simctl` (lifecycle, screenshot, logs) plus XCUITest for interaction.
2. Pin the session to the project: set defaults for the `.xcodeproj` or `.xcworkspace` path (whichever the repo uses), the scheme, and the simulator UDID. With XcodeBuildMCP installed, call `mcp__XcodeBuildMCP__session-set-defaults` with `projectPath`/`workspacePath`, `scheme`, `simulatorId`, and optionally `configuration: "Debug"` and `useLatestOS: true`.
3. Build and run. With XcodeBuildMCP: `mcp__XcodeBuildMCP__build_run_sim`. Without it, use the project's build wrapper, or `xcodebuild` then `xcrun simctl install` and `xcrun simctl launch`.
4. If the build fails, read the error output and retry (optionally with `preferXcodebuild: true`), or escalate to the user. Do not touch the UI until the build is green.
5. After a successful build, confirm the app really launched: `mcp__XcodeBuildMCP__describe_ui` or `mcp__XcodeBuildMCP__screenshot`, or `xcrun simctl io <udid> screenshot`.
6. Drive the UI (see Commands), describing the hierarchy before each new interaction.
7. Capture logs when behavior is wrong, then summarize the relevant lines.
8. Report the simulator, runtime, build configuration, and the evidence you captured.

## Commands

Discovery and lifecycle without XcodeBuildMCP:

```sh
xcrun simctl list devices available
xcrun simctl boot <udid>
xcrun simctl install <udid> <path/to/App.app>
xcrun simctl launch <udid> <bundle-id>
xcrun simctl terminate <udid> <bundle-id>
```

Build without XcodeBuildMCP (prefer the project's wrapper when it has one):

```sh
xcodebuild -project <App.xcodeproj> -scheme <scheme> \
  -destination 'platform=iOS Simulator,id=<udid>' \
  -derivedDataPath build/DerivedData build
```

UI with Orca, when installed (no browser needed - it is a JSON CLI):

- `apple_ui` with `action: "ax"` before any tap; it returns the serve-sim accessibility tree (frames normalized 0..1, top-left origin).
- `apple_ui` with `action: "tap"`, `x` and `y` normalized 0..1 - prefer it over a begin/end gesture for a single tap.
- `action: "type"` for text, `action: "gesture"` with a JSON point sequence, `action: "button"` for hardware keys, `action: "rotate"`.
- Attach a device first (`action: "attach"`, `device: "<name or udid>"`); Orca keeps one active session per worktree.
- Device Hub can block input (`emulator_input_blocked`): quit it when that error appears.

UI with XcodeBuildMCP, when installed:

- `mcp__XcodeBuildMCP__describe_ui` before any tap or swipe; re-run it after layout changes.
- `mcp__XcodeBuildMCP__tap` - prefer `id` or `label`; use coordinates only when nothing else matches.
- `mcp__XcodeBuildMCP__type_text` after focusing the field.
- `mcp__XcodeBuildMCP__gesture` for scrolls and edge swipes.
- `mcp__XcodeBuildMCP__screenshot` for visual confirmation.

Screenshot and logs without XcodeBuildMCP:

```sh
xcrun simctl io <udid> screenshot shot.png
xcrun simctl spawn <udid> log stream --level debug \
  --predicate 'processImagePath CONTAINS "<AppName>"'
```

Log capture with XcodeBuildMCP: start `mcp__XcodeBuildMCP__start_sim_log_cap` with the app bundle id, reproduce the flow, stop with `mcp__XcodeBuildMCP__stop_sim_log_cap`, then summarize. If console output is missing, set `captureConsole: true` and relaunch.

Launch-only and bundle id lookups:

- App already built, only launch needed: `mcp__XcodeBuildMCP__launch_app_sim`.
- Bundle id unknown: `mcp__XcodeBuildMCP__get_sim_app_path`, then `mcp__XcodeBuildMCP__get_app_bundle_id`.

## Proof

- A successful build is not a launch: show `describe_ui` output or a screenshot of the running app before claiming it started.
- Every claimed tap or typed input needs a screenshot (or a fresh UI description) showing the resulting state.
- For a fixed bug: the failing flow, the log excerpt, then the passing flow after the fix.
- State what you did not verify (other devices, other appearance modes, real hardware behavior).

## Pitfalls

- Interacting with the UI after a failed build produces misleading screenshots.
- The wrong app launches when the scheme and bundle id disagree - confirm both.
- Elements that moved are not hittable at stale coordinates: re-run `describe_ui` first.
- `type_text` goes nowhere unless a field has focus.
