# Async State

Load data with `.task` or `.task(id:)` and model the outcome explicitly. Ad hoc booleans (`isLoading`, `hasError`) drift out of sync; one state value cannot.

## .task vs .task(id:)

- `.task` runs when the view appears and is cancelled when it disappears.
- `.task(id:)` runs on appear and restarts whenever the id changes; the previous task is cancelled first.
- Both inherit the view's lifetime. Do not detach unless the work must outlive the screen.
- Use the actual input as the id (query text, filter, item id), not a counter.

```swift
.task(id: query) {
    await search(query)
}
```

## Debouncing a search

```swift
.task(id: query) {
    do {
        try await Task.sleep(for: .milliseconds(250))
    } catch {
        return // cancelled by a newer keystroke
    }
    await search(query)
}
```

`Task.sleep` throws on cancellation, which is exactly the debounce you want.

## State model

```swift
enum LoadState<Value> {
    case idle
    case loading
    case loaded(Value)
    case failed(Error)
}
```

Empty is not an error: `.loaded([])` renders `ContentUnavailableView`, while `.failed` renders a retry affordance. If the UX should keep stale content visible while refreshing, keep the last good value alongside the new loading state.

## Loading

```swift
@State private var state: LoadState<[Item]> = .idle

var body: some View {
    content
        .task(id: filter) { await load(filter) }
}

@ViewBuilder
private var content: some View {
    switch state {
    case .idle, .loading:
        ProgressView()
    case .loaded(let items) where items.isEmpty:
        ContentUnavailableView("No items", systemImage: "tray")
    case .loaded(let items):
        ItemList(items: items)
    case .failed(let error):
        ErrorView(error: error, retry: { Task { await load(filter) } })
    }
}

private func load(_ filter: Filter) async {
    state = .loading
    do {
        let items = try await service.items(matching: filter)
        guard !Task.isCancelled else { return }
        state = .loaded(items)
    } catch is CancellationError {
        // A newer task owns the state now; do not overwrite it.
    } catch {
        state = .failed(error)
    }
}
```

## Cancellation rules

- After every `await`, check `Task.isCancelled` before writing shared state.
- Treat `CancellationError` as "someone newer is in charge", not as a failure to show.
- Do not start work in `onAppear` with an unstructured `Task` unless it must survive navigation.
- `.refreshable` can call the same loader; it runs on its own task, so keep the loader cancellation-safe.