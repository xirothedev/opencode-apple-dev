---
name: iOS App Intents
description: Use when adding, reviewing, or debugging App Intents, app entities, or App Shortcuts that expose an iOS app's actions to Siri, Shortcuts, Spotlight, widgets, or controls.
---

# iOS App Intents

App Intents is the app's public action layer for the system. Siri, Shortcuts, Spotlight, widgets, and controls all consume the same small surface, so design it from what people want to do outside the app rather than from the app's navigation tree.

## When to use

- Adding Siri, Shortcuts, Spotlight, widget, or control support to a feature.
- Reviewing an existing intents layer for scope creep, vague phrases, or fragile routing.
- Deciding whether an action should finish inline or open the app.

## Workflow

1. **Pick actions, not screens.** List the 1–3 highest-value things a person would want to do without opening the app (compose, find, filter, continue, inspect, start). Leave out anything that needs the full UI to make sense.
2. **Size the entity surface.** Add an `AppEntity` only for objects the system must understand, resolve, or route to (a project, list, account). Keep entities narrower than the persistence model and give each a clear `DisplayRepresentation`. Prefer `AppEnum` for fixed choices such as a tab, mode, or visibility.
3. **Add queries only where they help.** Use an `EntityQuery`, `suggestedEntities()`, or `defaultResult()` when the system must disambiguate or suggest; skip them when a plain parameter is enough.
4. **Choose the handoff.** Finish in place (`openAppWhenRun = false`, work inside `perform()`, optional dialog or snippet) when the action is small and self-contained. Open the app when the person must land in a specific workflow, and route through one explicit handoff path (a router service or a root payload) instead of scattered per-feature side channels. Ship both variants when both make sense, with matching parameter names.
5. **Make it discoverable.** Register the first high-value intents in an `AppShortcutsProvider` using `AppShortcut` entries with `\(.applicationName)` phrases. Keep titles verb-led, phrases short and task-oriented, and pick a precise `systemImageName`.
6. **Reuse across surfaces.** Widget and control configuration intents (`WidgetConfigurationIntent`) should share the same entity types and parameter semantics as the main intents.
7. **Validate invocation.** Build the intents target, run each shortcut from Shortcuts or Siri, and confirm the app opens or routes exactly where expected. Then summarize what is exposed, which entities back it, and how invocation is handled.

## Guidelines

- Keep intent types thin: parse parameters, call a domain service, shape the result. Business logic belongs in the app, not in `perform()`.
- Prefer one predictable routing surface in the main scene or root router over global mutable side effects.
- Use `@IntentParameterDependency` when one parameter's options depend on another, and `inputConnectionBehavior: .connectToPreviousIntentResult` to chain intents.
- Localize titles, descriptions, and phrases with `LocalizedStringResource` and `TypeDisplayRepresentation`.
- Treat App Intents as infrastructure for several system surfaces, not a Shortcuts-only feature.

## Example shape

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

The intent stays tiny: parameters in, one router call, a result out. The router owns navigation, the app owns the feature.

## Proof

- The intents target compiles.
- At least one inline intent and, if present, one open-app intent were run end to end.
- The app opened or routed to the expected destination, verified by observation, not by reading code.
- Report which actions and entities are exposed and anything left unverified.

## Pitfalls

- One intent per screen or tab with no real value outside the app.
- Mirroring the whole model graph as entities.
- Hidden handoff through global state, so the app opens somewhere unexpected.
- Generic titles or vague phrases that collide with other apps in Spotlight and Siri.

## References

- `references/example-patterns.md` - eight intent patterns, condensed, with when to use each.
- `references/code-templates.md` - generic Swift templates for open-app, inline, AppEnum, entity + query, dependent query, widget configuration, and shortcuts provider.
