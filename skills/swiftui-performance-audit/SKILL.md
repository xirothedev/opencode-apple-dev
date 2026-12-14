---
name: SwiftUI Performance Audit
description: Audit SwiftUI performance from code first, then guide an Instruments capture when the code review cannot explain the symptom; use when diagnosing slow rendering, janky scrolling, expensive updates, hangs, or memory growth in a SwiftUI view.
---

# SwiftUI Performance Audit

Start with the code and a classified symptom; reach for Instruments only when static review leaves the cause uncertain. Pair with the `ios-debugger` skill to build, install, launch, and drive the interaction you profile.

## When to use

- A screen renders slowly, scrolls with dropped frames, or pegs the CPU.
- View updates look broader than the state change that triggered them.
- The app hangs or feels unresponsive during an interaction.
- You need a before/after report for a SwiftUI performance fix.

## Workflow

1. Classify the symptom: slow rendering, janky scrolling, high CPU, memory growth, hangs, or excessive view updates.
2. If code is available, review it against the smell catalog below before asking for traces.
3. If code is not available, ask for the smallest useful slice: the target view, its data flow, reproduction steps, and deployment target.
4. If the review is inconclusive or runtime evidence is required, run the Instruments intake.
5. Report likely causes, evidence, remediation, and validation with the metrics table.

### Smell catalog

Triage in this order: broad invalidation, then unstable identity, then main-thread work, then image cost, then layout/animation complexity.

| Smell | Why it hurts | Fix |
| --- | --- | --- |
| Expensive formatters or computed properties in `body` | Recomputed on every update | Cache in derived state or the model layer |
| Sorting/filtering inside `body` or inline in `ForEach` | Repeated O(n log n) work | Precompute when inputs change |
| `id: \.self` or changing ids in lists | Identity churn recreates views | Stable, value-semantic ids |
| Top-level `if`/`switch` swapping whole trees | Tears down state and layout | Keep branches small; use modifiers or overlays |
| Image decode/resize on the main thread | Blocks frames | Downsample off the main thread, render the prepared image |
| Broad `@Observable`/`ObservableObject` reads | Every change invalidates every reader | Narrow observation, small view models |
| `GeometryReader`/preference chains and deep hierarchies | Layout thrash | Fixed sizing, simpler hierarchy, derived geometry |
| Wide animations/transitions | Animates more than intended | Scope animations to the changing subtree |

`@State` is not a general cache, and `.equatable()` pays off only when equality is cheaper than recomputing the subtree and the inputs are truly value-semantic.

### Instruments intake

Request runtime evidence with this setup:
- A Release build, not Debug.
- The SwiftUI Instruments template plus Time Profiler.
- One interaction that reproduces the problem, nothing else.
- The device/simulator and OS version.
- An exported `.trace`, or screenshots of the SwiftUI timeline and the Time Profiler call tree.
- Before/after metrics when comparing a fix.

In the SwiftUI timeline, long view body updates are flagged orange above 500 µs and red above 1000 µs; start with the red ones. Map the evidence to a cause: invalidation storms, identity churn, layout thrash, main-thread work, image cost, or animation cost. Rank by impact, and state which findings are code-level suspicion versus trace-backed.

## Commands

Build Release for the simulator:

```bash
xcodebuild -scheme <Scheme> -configuration Release \
  -destination 'platform=iOS Simulator,id=<UDID>' \
  -derivedDataPath ./DerivedData build
```

Record the SwiftUI template with Time Profiler around the one interaction:

```bash
xcrun xctrace list templates
xcrun xctrace record --template 'SwiftUI' --instrument 'Time Profiler' \
  --device <UDID> --attach <AppName> --time-limit 2m \
  --output "$RUN_DIR/swiftui.trace"
```

Replace `--attach <AppName>` with `--launch -- <path-to-App.app>` to profile from launch. Inspect the trace contents when needed:

```bash
xcrun xctrace export --input "$RUN_DIR/swiftui.trace" --toc
```

In a Debug build, print what invalidates a view:

```swift
let _ = Self._printChanges()
```

## Proof

- The symptom was reproduced before the change with a defined interaction.
- Each finding is labeled suspicion (code review) or trace-backed (Instruments), with the evidence named.
- Metrics before and after:

| Metric | Before | After |
| --- | --- | --- |
| CPU / time in view body | | |
| Frame drops / hitches | | |
| Memory peak | | |

- The fix was re-measured with the same template, device, build configuration, and interaction.
- If profiling was insufficient, say what evidence would reduce the uncertainty instead of guessing.

## Pitfalls

- Debug builds distort SwiftUI performance; never compare Debug against Release.
- Simulator timings miss device GPU and memory behavior; prefer a device for final numbers.
- A trace that mixes several interactions proves nothing about one of them.
- Screenshots without reproduction notes cannot be matched to a cause.
- Do not present a fix as validated without a comparable recapture.

## References

- `references/code-smells.md` - smell catalog with fix guidance and triage order.
- `references/profiling-intake.md` - what to ask for, Instruments setup, common traps.
- `references/report-template.md` - Markdown report template for audit findings.
