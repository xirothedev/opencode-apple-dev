---
name: SwiftUI View Refactor
description: Use when splitting a large SwiftUI view, tightening state ownership, or cleaning up Observation usage in an existing view file.
---

# SwiftUI View Refactor

Refactoring here means the same UI with a better structure: no layout or behavior changes unless the user asked for them. The default stance is vanilla SwiftUI: local state in the view, shared dependencies in the environment, logic in services and models, and a view model only when the existing code or the request clearly needs one.

## When to use

- A view file is large, hard to read, or mixes layout with imperative logic.
- State ownership or Observation usage is unclear.
- The user asks to split a screen or extract subviews.

## Workflow

1. **Read before editing.** Read the whole file and its neighbors; keep local conventions when they are stronger than these defaults.
2. **Reorder members** top to bottom: environment; `private`/`public` constants; `@State` and other stored properties; computed non-view properties; `init`; `body`; view builders and view helpers; helper and async functions.
3. **Thin the body.** Inline button actions and logic hidden in `.task`, `.onAppear`, `.onChange`, or `.refreshable` move into small private methods, and real logic moves into services or models. `body` should read as UI, not as a view controller.
4. **Extract dedicated subview types**, not a pile of computed `some View` helpers. Any section with its own state, async work, branching, or preview becomes a `View` type with small explicit inputs (data, bindings, callbacks). Move reused or independently meaningful subviews into their own files.
5. **Stabilize the tree.** Replace top-level `if`/`else` view swapping with one base view and local conditions inside modifiers or sections (`overlay`, `opacity`, `disabled`, `toolbar`).
6. **Settle state ownership.** Prefer `@State`, `@Environment`, `@Query`, `.task`, `.task(id:)`, and `onChange` before considering a view model. On iOS 17+, keep an `@Observable` model as `@State` in the owning view and pass it explicitly; on iOS 16-, use `@StateObject` at the owner and `@ObservedObject` when injected.
7. **Handle an existing view model** (only if present or requested): make it non-optional, inject dependencies through its `init`, and create it in the view's `init` with `_viewModel = State(initialValue: ...)`. Drop `bootstrapIfNeeded`-style delayed setup.
8. **Verify.** Build, run the same flow as before, and compare behavior.

## Guidelines

- MV first: a view is a lightweight expression of state plus orchestration. Do not add a view model to mirror local state, wrap environment values, duplicate `@Query`, or compensate for a long body; split the view instead.
- A view model may be justified for an explicit request, a codebase standard, a long-lived reference model, bridging a non-SwiftUI API, or shared presentation state that is not app-level environment data.
- Files over ~300 lines get split aggressively; `private` extensions with `// MARK: -` organize actions and helpers but do not replace real splitting.
- Prefer small explicit inputs over passing the parent's whole state object to a child.
- Test services, models, and transformations, not the view; do not invent a view model for testability alone.

## Prefer / avoid

```swift
// Prefer: dedicated subview types with explicit inputs
struct HeaderSection: View {
    let title: String
    let isFavorite: Bool
    let onToggleFavorite: () -> Void
}

// Avoid: a growing pile of computed fragments inside one giant view
private var header: some View { /* ... */ }
private var filters: some View { /* ... */ }
private var results: some View { /* ... */ }
```

Each extracted section should be readable on its own, previewable with fixture data, and cheap to pass state into.

## Proof

- Build passes.
- The refactored screen behaves identically: same navigation, same data, same edge states, exercised once in the simulator or previews.
- No unrelated formatting or logic changes in the diff.
- Report which views were extracted and which files changed.

## References

- `references/mv-patterns.md` - MV-first rationale, when a view model is justified, and a refactor checklist.
