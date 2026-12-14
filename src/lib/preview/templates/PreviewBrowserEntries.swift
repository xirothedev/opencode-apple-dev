import Foundation
import SnapshotPreviewsCore
import SwiftUI

struct PreviewVariant: Identifiable {
    let id: String
    let groupDisplayName: String
    let displayName: String
    let makeView: @MainActor () -> AnyView
}

@MainActor
func previewBrowserPreviewVariants() -> [PreviewVariant] {
    let previewTypes = FindPreviews.findPreviews(
        included: nil,
        excluded: nil,
        includedModules: previewBrowserIncludedModules,
        excludedModules: nil
    )

    // The host and the reload dylib can both contain the package's preview
    // registrations. dyld reports images in load order, so the last entry for a
    // type name is the newest one (the reload dylib after a hot reload).
    var newestByTypeName: [String: PreviewType] = [:]
    for previewType in previewTypes {
        newestByTypeName[previewType.typeName] = previewType
    }

    let filters: [NSRegularExpression] = previewBrowserFilters?
        .compactMap { pattern in
            do {
                return try NSRegularExpression(pattern: pattern, options: [.caseInsensitive])
            } catch {
                print("ignoring invalid preview filter \(pattern): \(error)")
                return nil
            }
        } ?? []

    func matches(_ candidate: String) -> Bool {
        guard !filters.isEmpty else { return true }
        let range = NSRange(candidate.startIndex..<candidate.endIndex, in: candidate)
        return filters.contains { $0.firstMatch(in: candidate, range: range) != nil }
    }

    // Re-enumerations (for example after a hot reload) must produce new ids so
    // SwiftUI recreates the pages instead of reusing the old views.
    let enumerationID = UUID().uuidString
    var variants: [PreviewVariant] = []
    for previewType in newestByTypeName.values.sorted(by: { $0.typeName < $1.typeName }) {
        for (index, preview) in previewType.previews.enumerated() {
            let displayName = preview.displayName ?? previewType.displayName
            guard
                matches(previewType.typeName)
                    || matches(previewType.displayName)
                    || matches(displayName)
            else { continue }
            variants.append(
                PreviewVariant(
                    id: "\(previewType.typeName)#\(index)-\(enumerationID)",
                    groupDisplayName: previewType.displayName,
                    displayName: displayName,
                    makeView: { AnyView(preview.view()) }
                )
            )
        }
    }
    return variants
}
