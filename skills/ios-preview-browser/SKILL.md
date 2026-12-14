---
name: iOS Preview Browser
description: Mirror an iOS Simulator into the in-app browser and render SwiftUI package previews with hot reload. Use when the user wants to watch or interact with the simulator in the browser, see a SwiftUI preview outside Xcode Canvas, or capture browser-visible simulator proof.
---

# iOS Preview Browser

## When to use

- The user wants to watch or interact with a running iOS app in the in-app browser.
- You need a SwiftUI preview without opening Xcode Canvas.
- You are iterating live on a preview and want edits to appear without relaunching.
- You need browser-visible proof of simulator output.

## Workflow

1. Get an explicit simulator UDID from the build/run flow, `apple_sim` (`action: "list"`), or `xcrun simctl list devices available`.
2. In a long-running terminal, start the mirror pinned to that UDID, with cleanup in a trap (see Commands). Clear any stale helper for this UDID first.
3. Open the exact local preview URL printed by `serve-sim` in the in-app browser.
4. Verify that a real frame renders before reporting success. A loaded page alone does not mean the stream is healthy.
5. For a SwiftUI package preview, run the preview host launcher instead (see Commands), optionally filtering previews, then mirror the UDID it prints.
6. Keep the terminal alive while the mirror is in use. When finished, stop it and wait for it to exit so the trap runs.

## Commands

Serve-sim mirror with scoped cleanup:

```bash
SIM="<simulator-udid>"
cleanup_serve_sim() {
  npx --yes serve-sim@latest --kill "$SIM" >/dev/null 2>&1 || true
}
trap cleanup_serve_sim EXIT INT TERM HUP
cleanup_serve_sim
npx --yes serve-sim@latest "$SIM"
```

SwiftUI preview host for an importable Swift package (status: planned, the launcher script is not shipped yet):

- The launcher generates a disposable Xcode host project outside the user's source tree, builds it, installs and launches it in the simulator, and watches the package for edits.
- `--preview-filter <regex[, ...]>` limits which previews are shown; filters match display names and code identifiers (for example `StatusRowView_Previews`).
- Watch mode: after a package source edit the launcher rebuilds a generated dylib, swaps it into the running host, and posts the Darwin notification `dev.swiftui-preview-browser.reload` - no app relaunch.
- The generated host pages through every preview variant in the selected target with in-simulator controls.
- Once the launcher prints the selected UDID, start `serve-sim` for that same UDID and open its URL.
- Until the launcher ships, use `serve-sim` on the app's simulator and Xcode Previews for package-level iteration.

Cleanup rules:

- Stop the mirror terminal and wait for exit; the trap then kills only this simulator's helper.
- If the terminal disappeared or did not exit cleanly, run `npx --yes serve-sim@latest --kill "$SIM"` before starting another mirror.
- Never run an unscoped `serve-sim --kill`: another session may be mirroring a different simulator.

## Support boundary

- Support Swift Package-backed `PreviewProvider` and `#Preview` declarations through the generated host.
- Never edit the user's `.xcodeproj`, `.xcworkspace`, `Package.swift`, schemes, or build settings to force preview support. If the package cannot preview as-is, report that instead.

## Proof

- For browser or preview QA: a browser screenshot showing the simulator frame.
- For hot reload QA: the launcher's `hot reloaded package preview <name> in pid <pid>` line plus the changed frame after the edit.
- Say which previews were shown, which filters were active, and what was not verified.

## Pitfalls

- A loaded page is not a rendering stream; check for an actual frame.
- Do not leave orphaned `serve-sim` helpers around - always scope kills to one UDID.
- Hot reload does not restart the app; if the host crashed or the PID changed, the reload failed.
