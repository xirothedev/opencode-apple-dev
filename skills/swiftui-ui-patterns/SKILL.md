---
name: SwiftUI UI Patterns
description: Use when building or refactoring SwiftUI screens with established patterns for navigation, sheets, lists, forms, search, theming, async state, and previews.
---

# SwiftUI UI Patterns

A pattern library for composing SwiftUI screens. Read the closest local example first, then apply the relevant pattern instead of inventing a new structure.

## When to use

- Building a new screen, tab, sheet, list, form, or search experience.
- Refactoring a view that mixes layout, routing, and state.
- Scaffolding a new app shell (tabs, navigation stack, sheets).

## Workflow

### Existing project

1. Identify the feature and its primary interaction model: list, detail, editor, settings, or tabbed shell.
2. Find a nearby example (`rg "TabView\("`, `rg "\.sheet\("`) and read the closest SwiftUI view fully. Match its naming, file layout, and state conventions before applying anything below.
3. Keep state as local as possible; inject shared dependencies through the environment only when several screens need them.
4. Pick the matching pattern from the component index and follow it.
5. Build with small focused subviews and native data flow, and verify the build after each meaningful step.

### New project

1. Wire the shell first: `TabView` + one `NavigationStack` per tab + a sheet layer.
2. Add a minimal `AppTab` enum and `RouterPath` for destinations, then expand as screens appear.
3. Continue with the next component reference for the first real UI.

## Component index (high level)

- **Navigation**: one `NavigationStack` per tab, typed path, `navigationDestination(for:)`, centralized router; deep links handled in one place.
- **Sheets**: enum-driven `SheetDestination` with `.sheet(item:)`; child views own their actions and call `dismiss()`.
- **Lists**: `List` with sections, stable identity, `.refreshable`, and the appropriate list style.
- **Forms**: `Form` + `Section`, grouped style, `@FocusState` for field flow.
- **Search**: `.searchable`, optional `.searchScopes`, debounced `.task(id:)` for the query.
- **Controls and input**: native `Toggle`/`Slider`/`Picker`; segmented pickers only for 2–4 options; keyboard-aware toolbars.
- **Theming**: an `@Observable` theme injected through the environment, semantic colors, Dynamic Type safe.
- **Async state**: `.task`/`.task(id:)` with explicit loading, error, and empty states; cancellation respected.
- **Overlays**: toasts and transient banners through one centralized presenter.
- **Previews**: `#Preview` for primary and edge states with fixtures, not live services.

## State ownership

| State | Owner |
| --- | --- |
| Local UI state (selection, toggle, field text) | `@State` in the view |
| Child mutating parent-owned value | `@Binding` |
| Root-owned `@Observable` reference model (iOS 17+) | `@State` |
| Injected `@Observable` dependency (iOS 17+) | Stored property passed explicitly |
| Shared app service or configuration | `@Environment(Type.self)` |
| Legacy reference model (iOS 16-) | `@StateObject` at root, `@ObservedObject` when injected |

## Rules

- Use `@State`, `@Binding`, `@Observable`, and `@Environment`; avoid a view model when the view alone can own the state.
- Prefer `.sheet(item:)` over `.sheet(isPresented:)` when the state is a selected model; never `if let` inside the sheet body.
- Use the newest API that fits the deployment target and state the minimum OS.
- Keep legacy wrappers in legacy files only.
- One boolean per concept: replace mutually exclusive boolean flags with a single enum.

## Proof

- The project builds with no compiler errors.
- Previews render for the primary state and one edge state.
- The flow was exercised in the simulator when behavior changed, not just compiled.

## References

- `references/components-index.md` - index of UI patterns and when to use each.
- `references/navigationstack.md` - one stack per tab, typed path, router, deep links.
- `references/sheets.md` - enum-driven sheet destinations, item-based presentation, ownership rules.
- `references/async-state.md` - `.task`/`.task(id:)`, cancellation, loading/error/empty states.
- `references/performance.md` - stable identity, narrow observation, lazy containers, moving work out of `body`.
- `references/previews.md` - `#Preview` fixtures, mock environments, preview checklist.
