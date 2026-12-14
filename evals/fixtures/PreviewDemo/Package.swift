// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "PreviewDemo",
    platforms: [.iOS(.v17)],
    products: [.library(name: "PreviewDemo", targets: ["PreviewDemo"])],
    targets: [.target(name: "PreviewDemo")]
)
