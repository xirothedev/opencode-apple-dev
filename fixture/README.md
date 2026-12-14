# Fixture app

A minimal SwiftUI iOS app used to exercise the plugin without touching a real project.

- `Fixture.xcodeproj` - one app target, bundle id `dev.apple.fixture`, iOS 17 deployment target.
- `Fixture/` - two Swift files, including a `#Preview`.

Build it from this directory:

```sh
xcodebuild -project Fixture.xcodeproj -scheme Fixture \
  -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath "$TMPDIR/fixture-dd" CODE_SIGNING_ALLOWED=NO build
```
