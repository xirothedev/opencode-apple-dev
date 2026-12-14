---
name: iOS ETTrace Performance
description: Profile an iOS Simulator app with ETTrace to find CPU-heavy stacks in launch or one focused runtime flow from symbolicated processed output; use when measuring latency, comparing traces, or investigating a slow interaction.
---

# iOS ETTrace Performance

Capture one trace per user-visible flow, symbolicate it against dSYMs from the exact installed build, and analyze only the processed flamegraph JSON. Pair with the `ios-debugger` skill when you also need to build, install, launch, drive the UI, read logs, or take screenshots.

## When to use

- Measuring launch, first render, or the latency of one specific interaction.
- Comparing the same flow before and after a change.
- Finding which first-party stacks dominate CPU time.
- Not for leaks or memory growth (use `ios-memgraph-leaks`), and not for a code-only review of SwiftUI update cost (start with `swiftui-performance-audit`).

## Workflow

1. Pick one focused flow and write down its start and stop points, for example "tap Save until the detail screen finishes rendering". A trace must cover one flow, never an open-ended session.
2. Build the exact simulator app that will be installed and profiled; dSYMs must come from this build.
3. Temporarily link ETTrace into the app target for the simulator debug build. Link the app target itself, not only tests, resources, or a nested launcher target.
4. Collect UUID-matched dSYMs for the app executable and every embedded first-party dynamic framework after the final build.
5. Capture one trace with the Homebrew runner and an app-side `ETTrace.xcframework` from the matching tag.
6. Preserve the processed `output_<thread>.json` files immediately, then analyze them.
7. Report the flow, artifacts, hotspots, and caveats.
8. Revert the temporary app-target wiring unless the user asked to keep it.

Keep a single ETTrace-instrumented simulator app running: simulator mode binds a fixed localhost port, so parallel profiles collide.

## Commands

Prepare a run directory and the host runner:

```bash
RUN_DIR="$(mktemp -d "${TMPDIR:-/tmp}/ios-ettrace.XXXXXX")"
brew install emergetools/homebrew-tap/ettrace
```

The app must link a simulator-slice `ETTrace.xcframework`. Reuse one the project already has; otherwise clone the upstream tag that matches the runner (validated with v1.1.0) and build a simulator archive:

```bash
ETTRACE_TAG="${ETTRACE_TAG:-v1.1.0}"
git clone --depth 1 --branch "$ETTRACE_TAG" https://github.com/EmergeTools/ETTrace "$RUN_DIR/ETTrace-src"
# archive ETTrace for iphonesimulator (generic/platform=iOS Simulator), then:
xcodebuild -create-xcframework \
  -framework "$RUN_DIR/ETTrace-iphonesimulator.xcarchive/Products/Library/Frameworks/ETTrace.framework" \
  -output "$RUN_DIR/ETTrace.xcframework"
```

For Xcode projects, add the simulator framework to the app target's Link Binary With Libraries and Embed Frameworks phases for the debug simulator build only. For Bazel apps, use a temporary `apple_dynamic_xcframework_import` rule.

Gather dSYMs before every capture and check their UUIDs:

```bash
APP="<path-to-built-simulator-App.app>"
DSYMS="$RUN_DIR/dsyms"
mkdir -p "$DSYMS"
dwarfdump --uuid "$APP/$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$APP/Info.plist")"
find "$(dirname "$APP")" -maxdepth 3 -type d -name '*.dSYM' -print -exec dwarfdump --uuid {} \;
# copy the .dSYM bundles whose UUIDs match into "$DSYMS"
```

Capture a launch trace (`--launch` is only for startup or first render):

```bash
cd "$RUN_DIR"
find . -maxdepth 1 \( -name 'output.json' -o -name 'output_*.json' \) -delete
ettrace --simulator --launch --verbose --dsyms "$DSYMS"
```

For a first launch after install, temporarily set `ETTraceRunAtStartup=YES` in the app Info.plist, run `ettrace --simulator`, and launch from the home screen.

Capture a runtime flow:

```bash
ettrace --simulator --verbose --dsyms "$DSYMS"
```

Start on a stable screen, run exactly one flow, wait until visible work is done, then stop the runner. Add `--multi-thread` for wider attribution; otherwise start with the main thread. Run `ettrace` in a terminal session so its prompts can be answered; without a TTY it can exit without a useful trace.

Preserve processed output before anything can overwrite it:

```bash
PRESERVED="$RUN_DIR/run-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$PRESERVED"
cp "$RUN_DIR"/output_*.json "$PRESERVED"/
```

## Proof

- The preserved `output_<thread>.json` paths, each with a top-level `nodes` tree.
- Symbolication is complete for app-owned binaries: no meaningful first-party "have library but no symbol" buckets. Unsymbolicated system-framework or ETTrace-internal buckets are usually acceptable noise.
- The exact flow, app build, simulator model/runtime, and run count.
- Top active leaves and inclusive first-party stacks with sample weights or percentages.
- Caveats: simulator-only cost, first-run setup, network variance, low sample count.
- Before/after deltas only when both traces used the same flow and comparable setup.

## Pitfalls

- `output.json` is not a processed artifact: the ETTrace viewer route shares that filename, and raw `emerge-output/output.json` is capture data, not a flamegraph.
- Legacy `threadNodes` JSON is rejected. Recapture with the Homebrew runner and a matching app-side framework tag instead of interpreting it.
- dSYMs from an earlier build will not match; check UUIDs first.
- Launching from Xcode during a `--launch` capture can force-quit the app; relaunch from the home screen if prompted.
- Leaving ETTrace linked into the target silently changes the app you ship.
