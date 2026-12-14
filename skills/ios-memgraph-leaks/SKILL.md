---
name: iOS Memgraph Leaks
description: Capture a leaks memgraph from a running iOS Simulator app, summarize leaked types, and prove a retain-cycle fix by showing the same ownership path disappears; use when debugging leaked objects, memory growth, or retain cycles.
---

# iOS Memgraph Leaks

Turn "memory keeps growing" into an ownership path you can explain, then show it gone. Pair with the `ios-debugger` skill for build, install, launch, UI driving, logs, and screenshots.

## When to use

- Objects survive the flow that should have released them.
- A retain cycle is suspected in a screen, coordinator, task, or closure.
- You need before/after evidence that a memory fix actually works.
- Not for CPU hotspots (use `ios-ettrace-performance`) or for a code-only SwiftUI review (start with `swiftui-performance-audit`).

## Workflow

1. Build, install, launch, and drive the exact flow that should release the objects.
2. Return to a stable screen, then find the app's PID in the simulator.
3. Capture a memgraph from the running process with `leaks --outputGraph=`.
4. Summarize leaks: totals, top types, top images.
5. For each app-owned leaked type, read its ownership path with `leaks --traceTree=<address> <file.memgraph>` and grouped evidence.
6. Decide the intended lifetime (process, session, account, view, request, task) and make the smallest patch that removes the retaining edge.
7. Recapture the same flow on the same simulator.
8. Report before/after counts, the disappeared type or path, remaining leaks, and build/test results.

Do not claim a leak fix because the memgraph got smaller. A credible fix names the edge that kept the object alive and shows that the same type or path is gone afterwards.

## Commands

Keep captures in a run-specific directory, never inside the skill folder:

```bash
SIM="<simulator-udid>"
BUNDLE_ID="<app.bundle.identifier>"
MEMGRAPH_DIR="$(mktemp -d "${TMPDIR:-/tmp}/ios-memgraph.XXXXXX")"
```

Find the process (labels are the bundle id, or `UIKitApplication:<bundle-id>[<hash>]`):

```bash
xcrun simctl spawn "$SIM" launchctl list | grep -E "(^| )${BUNDLE_ID}\$|UIKitApplication:${BUNDLE_ID}\["
PID="<pid from the matching line>"
```

Capture, then summarize and inspect ownership:

```bash
leaks "--outputGraph=$MEMGRAPH_DIR/app.memgraph" "$PID"

leaks --list "$MEMGRAPH_DIR/app.memgraph"
leaks --groupByType "$MEMGRAPH_DIR/app.memgraph"
leaks --traceTree=<leaked-address> "$MEMGRAPH_DIR/app.memgraph"
leaks --diffFrom=<baseline.memgraph> "$MEMGRAPH_DIR/app.memgraph"   # new leaks only
```

Record the date, simulator UDID, bundle id, PID, app build, and the exact flow next to each capture.

## Proof

- Before and after leak counts for the specific app-owned type, with memgraph paths.
- The retaining edge explained in words: who holds the object and why it never releases.
- The same type or ownership path gone after the patch, shown from a recapture of the same flow.
- Remaining leaks listed and separated into real app-owned issues versus framework/runtime noise.
- Build and test results for the patched code.

## Pitfalls

- A lower total leak count is not proof; an unrelated leak may have disappeared.
- Moving work to lazy or deferred allocation only narrows scope; it is a real fix only if the original eager allocation itself broke the intended lifetime.
- When `traceTree` reports `Found 0 roots referencing`, the block is likely unreachable or self-retained; fall back to `--groupByType` and read the source for the edge that keeps it alive.
- If the memgraph contains only framework/runtime noise, say so and recommend a narrower capture instead of inventing an app leak.
- The skill folder is not inside the app repo; resolve it from the installed skill path, not from `pwd`.
- Confirm the bundle identifier when the process is not found.
