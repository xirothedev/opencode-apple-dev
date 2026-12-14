import Darwin
import Foundation
import SnapshotPreviewsCore
import SwiftUI

// Compiled into the PreviewReloadPlugin dynamic library. The host resolves
// these C symbols with dlsym after dlopen and swaps its preview variants.

@MainActor private var hotReloadVariants: [PreviewVariant] = []
@MainActor private var hotReloadCStrings: [UnsafeMutablePointer<CChar>] = []

@MainActor
private func hotReloadCurrentVariants() -> [PreviewVariant] {
    if hotReloadVariants.isEmpty {
        hotReloadVariants = previewBrowserPreviewVariants()
    }
    return hotReloadVariants
}

@MainActor
private func hotReloadCString(_ value: String) -> UnsafePointer<CChar>? {
    guard let pointer = strdup(value) else { return nil }
    hotReloadCStrings.append(pointer)
    return UnsafePointer(pointer)
}

@_cdecl("focused_preview_hot_reload_preview_count")
public func focusedPreviewHotReloadPreviewCount() -> Int32 {
    MainActor.assumeIsolated {
        Int32(hotReloadCurrentVariants().count)
    }
}

/// MainActor.assumeIsolated requires a Sendable result; raw pointers are not
/// Sendable, so they cross the isolation boundary in this unchecked box.
private struct PointerBox<Value>: @unchecked Sendable {
    let value: Value
}

@_cdecl("focused_preview_hot_reload_preview_id")
public func focusedPreviewHotReloadPreviewID(_ index: Int32) -> UnsafePointer<CChar>? {
    let box: PointerBox<UnsafePointer<CChar>?> = MainActor.assumeIsolated {
        let variants = hotReloadCurrentVariants()
        guard variants.indices.contains(Int(index)) else { return PointerBox(value: nil) }
        return PointerBox(value: hotReloadCString(variants[Int(index)].id))
    }
    return box.value
}

@_cdecl("focused_preview_hot_reload_group_display_name")
public func focusedPreviewHotReloadGroupDisplayName(_ index: Int32) -> UnsafePointer<CChar>? {
    let box: PointerBox<UnsafePointer<CChar>?> = MainActor.assumeIsolated {
        let variants = hotReloadCurrentVariants()
        guard variants.indices.contains(Int(index)) else { return PointerBox(value: nil) }
        return PointerBox(value: hotReloadCString(variants[Int(index)].groupDisplayName))
    }
    return box.value
}

@_cdecl("focused_preview_hot_reload_preview_display_name")
public func focusedPreviewHotReloadPreviewDisplayName(_ index: Int32) -> UnsafePointer<CChar>? {
    let box: PointerBox<UnsafePointer<CChar>?> = MainActor.assumeIsolated {
        let variants = hotReloadCurrentVariants()
        guard variants.indices.contains(Int(index)) else { return PointerBox(value: nil) }
        return PointerBox(value: hotReloadCString(variants[Int(index)].displayName))
    }
    return box.value
}

@_cdecl("focused_preview_hot_reload_free_string")
public func focusedPreviewHotReloadFreeString(_ pointer: UnsafePointer<CChar>?) {
    guard let pointer else { return }
    let box = PointerBox(value: UnsafeMutablePointer(mutating: pointer))
    MainActor.assumeIsolated {
        guard let index = hotReloadCStrings.firstIndex(where: { $0 == box.value }) else { return }
        hotReloadCStrings.remove(at: index)
        free(box.value)
    }
}

@_cdecl("focused_preview_hot_reload_make_view")
public func focusedPreviewHotReloadMakeView(_ index: Int32) -> UnsafeMutableRawPointer? {
    let box: PointerBox<UnsafeMutableRawPointer?> = MainActor.assumeIsolated {
        let variants = hotReloadCurrentVariants()
        guard variants.indices.contains(Int(index)) else { return PointerBox(value: nil) }
        let viewBox = UnsafeMutablePointer<AnyView>.allocate(capacity: 1)
        viewBox.initialize(to: variants[Int(index)].makeView())
        return PointerBox(value: UnsafeMutableRawPointer(viewBox))
    }
    return box.value
}
