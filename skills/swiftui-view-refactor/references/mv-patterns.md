# Model-View Patterns

Why this skill defaults to plain SwiftUI Model-View (MV) instead of MVVM, when a view model is actually justified, and the checklist to use when refactoring.

## The MV-first stance

A SwiftUI view is already a state machine: it declares state, reads the environment, and recomputes `body` when something it depends on changes. `@State`, `@Binding`, `@Environment`, `@Query`, and lifecycle modifiers cover the responsibilities a view model usually takes in other UI frameworks. Adding one on top often duplicates that machinery instead of simplifying it.

MV keeps:

- Ownership visible: the view that creates state is the view that holds it.
- Previews cheap: no view model to construct and stub.
- Logic testable where it belongs: services and models, not presentation wrappers.
- Fewer layers to keep in sync.

## When to avoid a view model

Do not add one when it would:

- Mirror local view state (`isShowingSheet`, field text, selection).
- Wrap environment values just to re-expose them.
- Duplicate what `@Query`, `@State`, or `@Binding` already do.
- Exist only because `body` is long - split the view instead.
- Hold one-off async loading that fits `.task` or `.task(id:)`.

## When a view model is justified

- The user or codebase standard explicitly requires one.
- A long-lived reference model outlives the view that created it (an editor session, a playback controller).
- Bridging a non-SwiftUI API: delegate-based, callback-based, or `NSObject`-based frameworks.
- Shared presentation state that is not app-level environment data and must coordinate several screens.
- A genuinely complex state machine whose transitions deserve isolated tests.

When one exists, make it non-optional, inject dependencies through `init`, and create it in the view's `init`:

```swift
struct EditorView: View {
    @State private var model: EditorModel

    init(document: Document, service: DocumentService) {
        _model = State(initialValue: EditorModel(document: document, service: service))
    }
}
```

## Preferred patterns

- Local state + environment: `@State` for view-owned values, `@Environment` for shared services and configuration.
- Modifiers as orchestration: `.task(id:)`, `.onChange`, `.refreshable`, `.searchable` instead of hand-written lifecycle code.
- Small subviews with explicit inputs: data, bindings, and callbacks instead of the parent's whole state object.
- SwiftData views read `@Query` and `modelContext` directly; a view model around them adds nothing.

## Testing

Test services, models, and transformations. Do not add a view model just to create a testable seam; if the logic is worth testing, move it to a service or model where the view can call it too.

## Refactor checklist

- [ ] Members ordered: environment, constants, stored state, computed non-view vars, `init`, `body`, view builders, helpers.
- [ ] Inline button actions and logic in lifecycle modifiers moved into small private methods.
- [ ] Business logic moved to services or models.
- [ ] Long body split into dedicated `View` types with explicit inputs.
- [ ] No top-level conditional swapping; conditions localized.
- [ ] State ownership confirmed (`@State`, `@Binding`, `@Environment`, `@Query`).
- [ ] `@Observable` model held as `@State` by its owner (iOS 17+), passed explicitly.
- [ ] Existing view model (if any) non-optional, dependency-injected, initialized in `init`.
- [ ] Build passes and the same flow behaves identically.

## Bottom line

The default stack is `@State` + `@Environment` + `@Query` + lifecycle modifiers + services and models. A view model is the exception you can justify, not the starting point.