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

SwiftUI preview host for an importable Swift package:

```bash
bun <plugin-root>/scripts/swiftui-preview-browser.ts \
  /absolute/path/to/Package.swift \
  --package-target "<target>" \
  --device "<simulator-udid>" \
  [--preview-filter "<regex>[,<regex>]"] \
  [--no-watch]
```

- The launcher never edits the package. It reads `swift package dump-package` and `swift package describe --type json`, resolves the target's module name and the library product that exports it (dynamic-only products are rejected), and uses the package's iOS deployment target floored at 17.
- It generates a disposable Xcode host project in `$TMPDIR/swiftui-preview-browser/<hash>/GeneratedPreviewHost` with a `PreviewHost` app (bundle id `dev.swiftui-preview-browser.host`) and a `PreviewReloadPlugin` dynamic library. Both link the local package product and `SnapshotPreviewsCore` from `https://github.com/EmergeTools/SnapshotPreviews-iOS` pinned to a revision.
- It builds with `xcodebuild` (`CODE_SIGNING_ALLOWED=NO`, DerivedData inside the scratch root), then installs and launches with `xcrun simctl`.
- Previews are enumerated with `FindPreviews`; `--preview-filter <regex[, ...]>` limits which are shown, matching type names, group display names and display names case-insensitively (for example `StatusRowView_Previews`). The host pages through every variant of the selected target with a `TabView` page style and in-simulator prev/next controls.
- Watch mode (default): after a package source edit the launcher rebuilds the reload dylib, copies it into the host's data container, writes `reload.json`, and posts the Darwin notification `dev.swiftui-preview-browser.reload`. The running host `dlopen`s the dylib and swaps its preview variants - no app relaunch. Success prints `hot reloaded package preview <name> in pid <pid>`; a changed PID means the host relaunched and the reload failed. Pass `--no-watch` to launch once and exit.
- Once the launcher prints the selected UDID, start `serve-sim` for that same UDID and open its URL.
- Requirements: Xcode with an iOS 17+ simulator runtime, a regular package target, and a static or automatic library product exporting it.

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
