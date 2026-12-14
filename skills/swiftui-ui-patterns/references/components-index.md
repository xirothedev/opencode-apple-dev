# SwiftUI Components Index

Where to start when building or refactoring a screen. Read the closest example in the project first; this index only points at the pattern that fits the interaction you are shaping. Patterns with a reference file in this skill are linked - for the rest, follow the nearest view in the repo.

## Cross-cutting

| Reference | Read it when |
| --- | --- |
| [async-state.md](async-state.md) | A screen loads, searches, or refreshes data; work depends on changing input; cancellation matters. |
| [performance.md](performance.md) | A list is long, a screen updates often, or scrolling feels heavy. |
| [previews.md](previews.md) | You need fixtures, mock environments, or a preview that covers more than the happy path. |

## Navigation and presentation

- **Tab shell** - top-level destinations that stay alive side by side. One `TabView`, one `NavigationStack` per tab.
- **Navigation stack** - push-based detail flows inside a tab: [navigationstack.md](navigationstack.md).
- **Sheets and modals** - anything presented on top of the current screen: [sheets.md](sheets.md).
- **Deep links** - URLs and intents that must land on a specific screen: parse in one router, then mutate the same path and sheet state the UI already uses.
- **Split views** - iPad/Mac multi-column layouts. Prefer `NavigationSplitView`; drop to manual `HStack` columns only for custom widths or a non-standard column count.

## Lists and collections

- **List** - settings, grouped rows, and editable collections. `List` with `Section`, stable ids, `.listStyle(.plain/.grouped/.insetGrouped)`, and `.refreshable` for pull-to-refresh.
- **ScrollView** - free-form content. Pair with `LazyVStack`, `LazyHStack`, or `LazyVGrid` for anything that can grow.
- **Grid** - galleries and tiles. `LazyVGrid` with adaptive or flexible columns; a fixed aspect ratio usually beats a `GeometryReader` per cell.
- **Scroll reveal** - secondary content that appears as the primary content scrolls away. Derive one normalized progress value from the scroll offset before adding gestures.
- **Loading placeholders** - keep the layout and show redacted rows (3-6) instead of a spinner; `ContentUnavailableView` for real empty states.

## Forms and input

- **Form** - editors and settings. `Form` + `Section`, `.formStyle(.grouped)`, and `.scrollContentBackground(.hidden)` when a custom theme sits behind it.
- **Controls** - `Toggle`, `Slider`, `Picker`. Segmented pickers only for 2-4 mutually exclusive options; a menu or list for more.
- **Input toolbar** - a keyboard-adjacent bar. `safeAreaInset(edge: .bottom)` plus `@FocusState`, and `.scrollDismissesKeyboard(.interactively)`.
- **Focus** - field-to-field flow. One `@FocusState` enum, `.onSubmit` to advance, dynamic cases when fields appear conditionally.
- **Search** - `.searchable`, optional `.searchScopes`, and a debounced `.task(id:)` so keystrokes do not fire a request each.

## Chrome and feedback

- **Top bar** - large titles, inline navigation, custom bars. Prefer `safeAreaBar(edge: .top)` on iOS 26+, fall back to `safeAreaInset` with a hidden toolbar background.
- **Title menus** - contextual actions on a title. `ToolbarTitleMenu`, or a principal item with title and subtitle.
- **Overlay** - toasts and transient banners. One presenter (`ToastCenter`), transitions, auto-dismiss; no ad hoc stacked overlays.
- **Haptics** - success, warning, selection. Centralize in one manager and gate by a user preference.
- **Matched transitions** - hero animation between list and detail. `matchedTransitionSource` + `.navigationTransition(.zoom(...))` on iOS 26+, `matchedGeometryEffect` earlier.

## Media and theming

- **Media** - remote images and shared viewers. One `LazyImage`/`AsyncImage` entry point, one `QuickLook` presentation state, caching outside `body`.
- **Theming** - semantic colors, typography, spacing. An `@Observable` theme through the environment; always check Dynamic Type.
- **Menu bar** - macOS/iPadOS commands. `.commands`, `CommandMenu`, `CommandGroup(before:after:replacing:)`, `FocusedValue` for the active scene.

## Adding a pattern

Create `references/<component>.md`, keep it short and actionable, link the concrete views it came from, and add a row here.