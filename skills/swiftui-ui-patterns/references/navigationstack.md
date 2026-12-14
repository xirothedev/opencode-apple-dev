# NavigationStack Patterns

Use one `NavigationStack` per tab, with every path owned by a single router object. Views push typed routes; the router is the only place that decides what a route means.

## Shape

- `AppTab`: a small `Hashable` enum for the shell.
- `Route`: a `Hashable` enum covering every push destination.
- `RouterPath`: an `@Observable` type holding one path per tab (plus sheet state).

```swift
enum AppTab: Hashable {
    case home, library, settings
}

enum Route: Hashable {
    case itemDetail(Item.ID)
    case editor(Item.ID)
    case tagPicker
}

@Observable
final class RouterPath {
    var home: [Route] = []
    var library: [Route] = []
    var settings: [Route] = []

    func push(_ route: Route, in tab: AppTab) { /* append to that tab */ }
    func pop(in tab: AppTab) { /* remove last */ }
    func popToRoot(in tab: AppTab) { /* remove all */ }
    func reset() { /* clear every path and sheet */ }
}
```

## Wiring

One stack per tab, each bound to its own path:

```swift
struct RootTabView: View {
    @State private var router = RouterPath()
    @State private var selection: AppTab = .home

    var body: some View {
        TabView(selection: $selection) {
            Tab("Home", systemImage: "house", value: AppTab.home) {
                NavigationStack(path: $router.home) {
                    HomeView()
                        .withAppRouter()
                }
            }
            // ... one NavigationStack per remaining tab
        }
        .environment(router)
    }
}
```

Register destinations once per stack with a modifier instead of scattering `navigationDestination` across rows:

```swift
extension View {
    func withAppRouter() -> some View {
        navigationDestination(for: Route.self) { route in
            switch route {
            case .itemDetail(let id): ItemDetailView(itemID: id)
            case .editor(let id): ItemEditorView(itemID: id)
            case .tagPicker: TagPickerView()
            }
        }
    }
}
```

Rows push by value, never by constructing the destination view themselves:

```swift
Button("Open") { router.push(.itemDetail(item.id), in: .home) }
// or
NavigationLink(value: Route.itemDetail(item.id)) { ItemRow(item: item) }
```

## Deep links

Keep one URL entry point and map it onto the same routes:

```swift
.onOpenURL { url in
    router.handle(url: url)
}
```

`handle(url:)` parses the URL, picks a tab, resets that path when the link should be absolute, then appends routes. Unknown hosts or paths fall back to the root screen (optionally with an alert) instead of doing nothing silently.

## Rules

- One stack per tab; never a stack per row, per section, or nested inside another stack.
- Every destination is a `Route` case, and `navigationDestination(for:)` is registered once per stack.
- The shell owns the router in `@State` and passes it through the environment; views read it instead of building their own paths.
- Reset paths when context changes (sign-out, account switch, store reset) so stale screens cannot survive.
- A sheet with a multi-step flow may contain its own `NavigationStack`; keep it separate from the tab paths.