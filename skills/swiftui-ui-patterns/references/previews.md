# Previews

Previews are the fastest feedback loop for layout, state, and edge cases. Write them with fixtures and mocks so they render deterministically and offline.

## One preview per meaningful state

```swift
#Preview("Loaded") { ItemListView(state: .loaded(Item.samples)) }
#Preview("Empty") { ItemListView(state: .loaded([])) }
#Preview("Loading") { ItemListView(state: .loading) }
#Preview("Error") {
    ItemListView(state: .failed(URLError(.notConnectedToInternet)))
}
```

Name previews by state; the name is what you scan for in the canvas and what filters can match.

## Fixtures

- Put sample data in one place (`Item.samples`, `Project.fixture`) instead of rebuilding it inline.
- Make fixtures small but representative: two or three items with long and short titles, plus an empty case.
- Use fixed dates and ids so diffs and screenshots stay stable.

## Mock environments

- Inject dependencies through initializers or the environment with mock implementations; never call the network from a preview.
- For `@Observable` dependencies, construct a preview instance with canned values.
- For SwiftData views, build an in-memory `ModelContainer` with sample models.
- For `@AppStorage` or user defaults, set values on a preview-specific defaults suite when the view reads them.

```swift
#Preview("With store") {
    let store = ItemStore(client: .mock(items: Item.samples))
    ItemListView().environment(store)
}
```

## Checklist

- Primary state renders without crashing.
- Empty, loading, and error states each have a preview.
- Long content: a very long title and a large Dynamic Type size (`\.dynamicTypeSize`).
- Dark mode (`.preferredColorScheme(.dark)`) and a narrow width.
- Interactive variants: disabled controls, a focused field, a selected row.
- No live services, no timers left running, no real location or network.
- Previews stay fast; if one is slow, the view is probably doing work in `body` or `init`.

## Debugging a crashing preview

Isolate the subview, confirm every dependency and state value it needs is initialized, then re-run. A crashing preview is usually a force-unwrap, a missing environment value, or an index out of range in fixture data.