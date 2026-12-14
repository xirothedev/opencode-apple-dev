import Darwin
import Foundation
import Observation
import SwiftUI

@main
struct FocusedPreviewApp: App {
    @State private var store = FocusedPreviewStore()

    var body: some Scene {
        WindowGroup {
            FocusedPreviewBrowser(store: store)
        }
    }
}

struct PreviewBrowserStatus: Codable {
    let pid: Int32
    let phase: String
    let lastToken: String?
    let lastError: String?
    var previewCount: Int?
    var firstPreviewName: String?
}

struct PreviewReloadPayload: Codable {
    let token: String
    let dylibPath: String
}

enum PreviewBrowserError: Error, CustomStringConvertible {
    case message(String)

    var description: String {
        switch self {
        case .message(let message): return message
        }
    }
}

@Observable
final class FocusedPreviewStore {
    var variants: [PreviewVariant]
    var selectedIndex = 0
    var lastError: String?

    let pid = ProcessInfo.processInfo.processIdentifier
    private var reloadObserver: DarwinNotificationObserver?

    init() {
        variants = MainActor.assumeIsolated { previewBrowserPreviewVariants() }
        writeStatus(phase: "launched")
    }

    @MainActor
    func startObservingReloads() {
        guard reloadObserver == nil else { return }
        reloadObserver = DarwinNotificationObserver(name: "dev.swiftui-preview-browser.reload") { [weak self] in
            self?.handleReloadNotification()
        }
    }

    @MainActor
    func handleReloadNotification() {
        var token: String?
        do {
            let directory = try Self.stateDirectory()
            let data = try Data(contentsOf: directory.appendingPathComponent("reload.json"))
            let payload = try JSONDecoder().decode(PreviewReloadPayload.self, from: data)
            token = payload.token
            guard let handle = dlopen(payload.dylibPath, RTLD_NOW | RTLD_LOCAL) else {
                throw PreviewBrowserError.message("dlopen failed: \(String(cString: dlerror()))")
            }
            let loaded = try HotReloadLoader.variants(from: handle)
            variants = loaded
            selectedIndex = min(selectedIndex, max(0, loaded.count - 1))
            lastError = nil
            writeStatus(phase: "reloaded", token: payload.token)
        } catch {
            lastError = String(describing: error)
            writeStatus(phase: "failed", token: token, error: lastError)
        }
    }

    private func writeStatus(phase: String, token: String? = nil, error: String? = nil) {
        do {
            let directory = try Self.stateDirectory()
            let status = PreviewBrowserStatus(
                pid: pid,
                phase: phase,
                lastToken: token,
                lastError: error,
                previewCount: variants.count,
                firstPreviewName: variants.first?.displayName
            )
            let data = try JSONEncoder().encode(status)
            try data.write(to: directory.appendingPathComponent("status.json"), options: .atomic)
        } catch {
            print("failed to write status.json: \(error)")
        }
    }

    static func stateDirectory() throws -> URL {
        let documents = try FileManager.default.url(
            for: .documentDirectory,
            in: .userDomainMask,
            appropriateFor: nil,
            create: true
        )
        let directory = documents.appendingPathComponent("swiftui-preview-browser", isDirectory: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        return directory
    }
}

final class DarwinNotificationObserver: @unchecked Sendable {
    private let name: String
    private let handler: @MainActor () -> Void

    init(name: String, handler: @escaping @MainActor () -> Void) {
        self.name = name
        self.handler = handler
        CFNotificationCenterAddObserver(
            CFNotificationCenterGetDarwinNotifyCenter(),
            Unmanaged.passUnretained(self).toOpaque(),
            { _, observer, _, _, _ in
                guard let observer else { return }
                let instance = Unmanaged<DarwinNotificationObserver>
                    .fromOpaque(observer)
                    .takeUnretainedValue()
                Task { @MainActor in
                    instance.handler()
                }
            },
            name as CFString,
            nil,
            .deliverImmediately
        )
    }

    deinit {
        CFNotificationCenterRemoveObserver(
            CFNotificationCenterGetDarwinNotifyCenter(),
            Unmanaged.passUnretained(self).toOpaque(),
            CFNotificationName(name as CFString),
            nil
        )
    }
}

enum HotReloadLoader {
    typealias CountFunction = @convention(c) () -> Int32
    typealias StringFunction = @convention(c) (Int32) -> UnsafePointer<CChar>?
    typealias FreeStringFunction = @convention(c) (UnsafePointer<CChar>?) -> Void
    typealias MakeViewFunction = @convention(c) (Int32) -> UnsafeMutableRawPointer?

    @MainActor
    static func variants(from handle: UnsafeMutableRawPointer) throws -> [PreviewVariant] {
        func symbol<T>(_ name: String) throws -> T {
            guard let pointer = dlsym(handle, name) else {
                throw PreviewBrowserError.message("reload dylib is missing symbol \(name)")
            }
            return unsafeBitCast(pointer, to: T.self)
        }

        let count: CountFunction = try symbol("focused_preview_hot_reload_preview_count")
        let previewID: StringFunction = try symbol("focused_preview_hot_reload_preview_id")
        let groupName: StringFunction = try symbol("focused_preview_hot_reload_group_display_name")
        let displayName: StringFunction = try symbol("focused_preview_hot_reload_preview_display_name")
        let freeString: FreeStringFunction = try symbol("focused_preview_hot_reload_free_string")
        let makeView: MakeViewFunction = try symbol("focused_preview_hot_reload_make_view")

        func string(_ function: StringFunction, _ index: Int32) -> String {
            guard let pointer = function(index) else { return "" }
            defer { freeString(pointer) }
            return String(cString: pointer)
        }

        var result: [PreviewVariant] = []
        for index in 0..<count() {
            result.append(
                PreviewVariant(
                    id: string(previewID, index),
                    groupDisplayName: string(groupName, index),
                    displayName: string(displayName, index),
                    makeView: {
                        guard let box = makeView(index) else { return AnyView(EmptyView()) }
                        let pointer = box.assumingMemoryBound(to: AnyView.self)
                        let view = pointer.move()
                        pointer.deallocate()
                        return view
                    }
                )
            )
        }
        return result
    }
}

struct FocusedPreviewBrowser: View {
    @Bindable var store: FocusedPreviewStore

    var body: some View {
        ZStack {
            Color(uiColor: .systemBackground).ignoresSafeArea()
            if store.variants.isEmpty {
                ContentUnavailableView(
                    "No SwiftUI previews",
                    systemImage: "rectangle.on.rectangle.slash",
                    description: Text(
                        store.lastError
                            ?? "Add a #Preview or PreviewProvider to the selected package target."
                    )
                )
            } else {
                TabView(selection: $store.selectedIndex) {
                    ForEach(Array(store.variants.enumerated()), id: \.element.id) { index, variant in
                        variant.makeView()
                            .tag(index)
                    }
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
                .ignoresSafeArea(edges: .bottom)
            }
            VStack {
                controls
                Spacer()
            }
        }
        .task {
            store.startObservingReloads()
        }
    }

    private var controls: some View {
        HStack(spacing: 12) {
            Button {
                store.selectedIndex = max(0, store.selectedIndex - 1)
            } label: {
                Image(systemName: "chevron.left")
            }
            .disabled(store.selectedIndex <= 0)

            Text("\(min(store.selectedIndex + 1, max(store.variants.count, 1))) / \(store.variants.count)")
                .monospacedDigit()

            Button {
                store.selectedIndex = min(store.variants.count - 1, store.selectedIndex + 1)
            } label: {
                Image(systemName: "chevron.right")
            }
            .disabled(store.selectedIndex >= store.variants.count - 1)

            if let variant = store.variants[safe: store.selectedIndex] {
                Text(variant.displayName)
                    .lineLimit(1)
                    .truncationMode(.middle)
            }
        }
        .font(.footnote)
        .padding(.horizontal, 14)
        .padding(.vertical, 8)
        .background(.thinMaterial, in: Capsule())
        .padding(.top, 8)
        .opacity(store.variants.isEmpty ? 0 : 1)
    }
}

extension Array {
    subscript(safe index: Int) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}
