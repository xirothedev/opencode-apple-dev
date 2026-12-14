# SwiftUI Performance Patterns

Most SwiftUI slowness comes from four places: identity churn, overly broad observation, eager containers, and work repeated in `body`. Fix those before reaching for Instruments.

## Stable identity

- `ForEach` over `Identifiable` models, or an explicit stable `id:` - never array indices or `id: \.self` for mutable values.
- Keep one view type per element: no `AnyView` rows, no inline filtering, no conditional row types.
- Avoid top-level `if`/`switch` swapping whole trees; localize conditions in modifiers or sections.
- Changing ids recreates state and views; a stable id lets SwiftUI diff instead.

```swift
// Avoid
ForEach(items.filter { $0.isActive }, id: \.self) { ... }

// Prefer
ForEach(activeItems) { item in ItemRow(item: item) }
```

## Narrow observation

- With `@Observable`, SwiftUI tracks the properties a `body` actually reads. Reading a big model in a big view invalidates that whole view.
- Pass the smallest value a child needs; do not hand every subview the whole store.
- Split large views so only the part that reads a changing property re-renders.
- On iOS 16- with `ObservableObject`, every `objectWillChange` invalidates every observer; keep models small and views narrower.

```swift
// Avoid: the row depends on the whole store
struct Row: View {
    @Environment(Store.self) private var store
}

// Prefer: explicit, narrow input
struct Row: View {
    let item: Item
}
```

## Lazy containers

- `List` and `LazyVStack`/`LazyHStack`/`LazyVGrid` create rows on demand; a plain `VStack` in a `ScrollView` builds everything.
- Do not wrap a lazy stack in something that forces all rows to measure, and give rows stable sizes when possible.
- Use `.id` changes sparingly; a new id on the container throws away all row state.

## Move work out of body

- Format dates and numbers once, not per render; keep formatters outside `body`.
- Sort, filter, group, and parse when inputs change, not in `body` or inside `ForEach`.
- Precompute derived values in the model layer or in `onChange`, storing them in `@State`.

```swift
@State private var sortedItems: [Item] = []

var body: some View {
    List(sortedItems) { item in ItemRow(item: item) }
        .onChange(of: items, initial: true) { _, newValue in
            sortedItems = newValue.sorted { $0.date > $1.date }
        }
}
```

- Downsample images before rendering; do not decode full-size data on the main thread.
- Use `Self._printChanges()` in a Debug build to see what invalidated a view.
- `.equatable()` only pays off when equality is cheaper than recomputing the subtree and inputs are value-semantic. `@State` is not a general-purpose cache.