# Sheets and Presentation

Model every modal as a case in one enum and present it from one place. Boolean flags multiply; an enum keeps the possible destinations finite and mutually exclusive.

## Destination enum

```swift
enum SheetDestination: Identifiable, Hashable {
    case composer(projectID: UUID?)
    case settings
    case share(Item.ID)

    var id: String {
        switch self {
        case .composer(let projectID): "composer-\(projectID?.uuidString ?? "none")"
        case .settings: "settings"
        case .share(let id): "share-\(id)"
        }
    }
}
```

`Identifiable` is what `.sheet(item:)` needs; make `id` stable for the same logical destination.

## One presentation layer

```swift
extension View {
    func withSheetDestinations() -> some View {
        sheet(item: $router.sheet) { destination in
            SheetDestinationView(destination: destination)
        }
    }
}

struct SheetDestinationView: View {
    let destination: SheetDestination

    var body: some View {
        switch destination {
        case .composer(let projectID): ComposerView(projectID: projectID)
        case .settings: SettingsView()
        case .share(let id): ShareView(itemID: id)
        }
    }
}
```

Apply the modifier once at the shell. Children request presentation by setting `router.sheet = .composer(...)`.

## Item-based presentation

- Prefer `.sheet(item:)` when the state is a selected model or a parameterized destination.
- Use `.sheet(isPresented:)` only for a payload-free boolean (a one-off onboarding card).
- Never `if let` inside the sheet body: the sheet is already built for a non-optional value.
- Alerts follow the same rule: one enum for mutually exclusive alerts, not two booleans.

## Ownership rules

- The presenter owns the destination state; the sheet owns its actions and dismisses itself with `dismiss()`.
- A sheet does not reach back into the parent to mutate navigation; if it needs to route, it sets a router value and dismisses.
- A sheet that saves data updates the shared model or store, and the list behind it re-renders from that change.
- Present from the shell, not from a row: a row can disappear (list reload, filter change) and take the sheet's state with it.

## Pitfalls

- Two booleans for two sheets, or a boolean plus an optional item, leading to double presentation and ghost sheets.
- Setting a new destination while the old sheet is still animating out; dismiss first, then present, or drive both from one state value.
- Heavy work in the sheet's `onAppear`; use `.task` so it cancels when the sheet closes.
- Capturing a stale item in the sheet; pass the id and read the current value from the store.
- Sheet content with its own `NavigationStack` fighting the shell; keep modal flows inside the sheet.