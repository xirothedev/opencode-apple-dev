# Profiling Intake

What to collect before an Instruments run, how to set it up, and the traps that make a trace useless.

## Ask for

- The target view or feature code (or the smallest slice that reproduces it).
- The symptom and the exact interaction: "scroll the feed for 5 seconds", not "feels slow".
- Data flow: which state wrappers own what, environment dependencies, observable models.
- Device or simulator, OS version, and Debug vs Release.
- A baseline: before/after metrics when a fix is being compared.

If code is not available, ask for the slice above before asking for a trace; a trace without a repro proves nothing.

## Default profiling request

> Please profile in a **Release** build on a device (simulator only if a device is unavailable), using the **SwiftUI** Instruments template with **Time Profiler**. Reproduce only the problematic interaction, capture the SwiftUI timeline together with the call tree, and export the `.trace` (or send screenshots of the timeline and the hottest stacks). Include the device, OS version, and exact steps.

## Instruments setup

1. Build Release, not Debug.
2. Open Instruments and choose the SwiftUI template (SwiftUI + Time Profiler + Hangs/Hitches when available).
3. Attach to the running app or launch it, then perform exactly one interaction.
4. Stop, inspect the SwiftUI timeline for Long View Body Updates (orange above roughly 500 us, red above 1000 us), then the Time Profiler call tree for main-thread stacks.
5. Export the trace, or screenshot the timeline and top stacks with repro notes.

## What evidence answers what

- Long View Body Updates -> invalidation or expensive body work.
- Many medium updates -> identity churn or broad observation.
- Heavy main-thread stacks outside SwiftUI -> image decode, layout, formatting, I/O.
- Hangs -> synchronous work or lock contention on the main thread.
- Memory growth -> images, caches, leaks (pair with a memgraph capture).

## Common traps

- **Debug distortion:** Debug builds are much slower; never compare Debug to Release.
- **Simulator numbers:** the simulator misses device GPU and memory behavior; use it to find causes, not final numbers.
- **Mixed interactions:** a trace that includes launch, scrolling, and a sheet cannot attribute cost to one of them.
- **Screenshots without notes:** a frame image with no repro steps cannot be matched to a cause.
- **Unsorted evidence:** export the whole trace when possible; one flamegraph picture hides the call tree.
- **No baseline:** without a comparable before capture, a fix cannot be called validated.
- **Recording too long:** minutes of idle time dilute the profile; capture the seconds that hurt.

## When to ask for more

If the timeline is clean but the interaction still janks, suspect main-thread work outside SwiftUI (image decode, layout, disk) and ask for a Time Profiler-only capture of that flow. If memory grows, ask for Allocations/Leaks or a memgraph capture. If the app hangs, ask for the Hangs instrument or a spindump of the hang.