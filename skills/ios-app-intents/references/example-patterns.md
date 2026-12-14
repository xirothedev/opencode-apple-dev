# App Intent Patterns

Eight patterns that cover most first-pass intent surfaces. Each entry says when to use it and the shape to keep. Names are generic; adapt them to the app's vocabulary.

## 1. Open-app handoff

**Use when:** the action needs the full app UI (an editor, a detail screen) and the intent only picks the starting point.

**Shape:** `openAppWhenRun = true`; the intent parses parameters and sends one payload to a central router. The router, not the intent, owns navigation.

```swift
struct OpenComposerIntent: AppIntent {
    static let title: LocalizedStringResource = "New Note"
    static var openAppWhenRun = true
    @Parameter var project: ProjectEntity?

    func perform() async throws -> some IntentResult {
        await AppIntentRouter.shared.route(.compose(project?.id))
        return .result()
    }
}
```

## 2. Inline background action

**Use when:** the action can finish without UI: create, toggle, log, filter, or fetch a value.

**Shape:** `openAppWhenRun = false` (the default); do the work in `perform()`, return a dialog or snippet for feedback, and never bounce the user into the app just to say "done".

```swift
struct CreateItemIntent: AppIntent {
    static let title: LocalizedStringResource = "Create Item"
    @Parameter var title: String

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let item = try await ItemService.shared.create(title: title)
        return .result(dialog: "Created \(item.title).")
    }
}
```

## 3. Paired open-app and inline variants

**Use when:** both outcomes make sense: quick inline capture and "continue in app".

**Shape:** two intents with matching parameter names and types, both registered; the open-app one routes the created id, the inline one returns a dialog.

## 4. Fixed choice via AppEnum

**Use when:** the parameter is one of a small fixed set: a tab, mode, theme, or visibility.

**Shape:** `AppEnum` over a `String` raw value with `typeDisplayRepresentation` and `caseDisplayRepresentations`; map the case to app state in one function.

```swift
enum SectionIntentValue: String, AppEnum {
    case home, library, settings
    static let typeDisplayRepresentation = TypeDisplayRepresentation(name: "Section")
    static let caseDisplayRepresentations: [SectionIntentValue: DisplayRepresentation] = [
        .home: DisplayRepresentation(title: "Home"),
        .library: DisplayRepresentation(title: "Library"),
        .settings: DisplayRepresentation(title: "Settings"),
    ]
}
```

## 5. Entity-backed selection

**Use when:** the system must resolve a real object: a project, list, account, or note.

**Shape:** a small `AppEntity` (id plus display fields only), an `EntityQuery` with `entities(for:)`, `suggestedEntities()` for recent values, and `defaultResult()` for the current one. Fetch inside the query type; do not expose the persistence model.

## 6. Query dependency between parameters

**Use when:** one parameter's valid options depend on another (projects within a workspace).

**Shape:** `@IntentParameterDependency<IntentType>(\.$firstParameter)` in the second parameter's query; return an empty list until the first parameter resolves.

## 7. Widget configuration intent

**Use when:** a widget, Live Activity, or control needs the same choices as the main intents.

**Shape:** `WidgetConfigurationIntent` reusing the same `AppEntity`/`AppEnum` types and query types, with widget-specific defaults.

## 8. Shortcut phrase design

**Use when:** registering intents in `AppShortcutsProvider`.

**Shape:** short, verb-led phrases that include `\(.applicationName)`; one canonical phrase per intent plus at most one or two variants; precise `shortTitle` and `systemImageName` so Spotlight and Siri read well. Avoid generic phrases that collide with other apps.

## Choosing between them

- Needs full UI -> 1 or 3.
- Completes on the spot -> 2 or 3.
- Fixed set of options -> 4.
- Real object -> 5, plus 6 when options depend on another parameter.
- Same choices in a widget -> 7.
- Finish by registering the high-value intents with 8.