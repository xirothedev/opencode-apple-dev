# App Intent Code Templates

Adapt these; keep the structure: thin intents, small entities, queries that own fetching, one router for open-app handoffs.

## Open-app handoff intent + router
```swift
struct OpenComposerIntent: AppIntent {
    static let title: LocalizedStringResource = "New Note"
    static var openAppWhenRun = true
    @Parameter(title: "Project") var project: ProjectEntity?
    @MainActor
    func perform() async throws -> some IntentResult {
        AppIntentRouter.shared.route(.compose(project?.id))
        return .result()
    }
}
@MainActor @Observable
final class AppIntentRouter {
    struct HandledIntent: Equatable { let id = UUID(); let action: Action }
    enum Action: Equatable { case compose(UUID?), openSection(SectionIntentValue) }
    private(set) var pending: HandledIntent?
    func route(_ action: Action) { pending = HandledIntent(action: action) }
    func clear() { pending = nil }
}
```

The root view watches `pending`, routes into the same path and sheet state the UI uses, then clears it.

## Inline action intent
```swift
struct CreateItemIntent: AppIntent {
    static let title: LocalizedStringResource = "Create Item"
    @Parameter(title: "Title") var title: String
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let item = try await ItemService.shared.create(title: title)
        return .result(dialog: "Created \(item.title).")
    }
}
```

## Fixed selection with AppEnum
```swift
enum SectionIntentValue: String, AppEnum {
    case home, library, settings
    static let typeDisplayRepresentation = TypeDisplayRepresentation(name: "Section")
    static let caseDisplayRepresentations: [SectionIntentValue: DisplayRepresentation] = [
        .home: .init(title: "Home"), .library: .init(title: "Library"), .settings: .init(title: "Settings"),
    ]
}

struct OpenSectionIntent: AppIntent {
    static let title: LocalizedStringResource = "Open Section"
    static var openAppWhenRun = true
    @Parameter(title: "Section") var section: SectionIntentValue
    func perform() async throws -> some IntentResult {
        AppIntentRouter.shared.route(.openSection(section))
        return .result()
    }
}
```

## Entity + query
```swift
struct WorkspaceEntity: AppEntity {
    static let typeDisplayRepresentation = TypeDisplayRepresentation(name: "Workspace")
    static let defaultQuery = WorkspaceQuery()
    let id: UUID
    let name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}
struct WorkspaceQuery: EntityQuery {
    func entities(for ids: [UUID]) async throws -> [WorkspaceEntity] {
        try await WorkspaceStore.shared.workspaces(ids: ids)
    }
    func suggestedEntities() async throws -> [WorkspaceEntity] {
        try await WorkspaceStore.shared.recentWorkspaces()
    }
    func defaultResult() async -> WorkspaceEntity? {
        try? await WorkspaceStore.shared.current
    }
}
```

## Dependent query + widget configuration
```swift
struct ProjectSelectionIntent: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Choose Project"
    @Parameter(title: "Workspace") var workspace: WorkspaceEntity?
    @Parameter(title: "Project") var project: ProjectEntity?
}
struct ProjectQuery: EntityQuery {
    @IntentParameterDependency<ProjectSelectionIntent>(\.$workspace)
    var selection
    func entities(for ids: [UUID]) async throws -> [ProjectEntity] {
        try await ProjectStore.shared.projects(ids: ids)
    }
    func suggestedEntities() async throws -> [ProjectEntity] {
        guard let workspace = selection.workspace else { return [] }
        return try await ProjectStore.shared.projects(in: workspace.id)
    }
}
struct ActivityWidgetConfiguration: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Activity"
    @Parameter(title: "Project") var project: ProjectEntity?
    @Parameter(title: "Show Completed") var showCompleted: Bool = false
}
```

## Shortcuts provider
```swift
struct AppShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: OpenComposerIntent(),
            phrases: ["New note in \(.applicationName)"],
            shortTitle: "New Note",
            systemImageName: "square.and.pencil"
        )
    }
}
```