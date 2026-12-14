# opencode-apple-dev

[![CI](https://github.com/xirothedev/opencode-apple-dev/actions/workflows/ci.yml/badge.svg)](https://github.com/xirothedev/opencode-apple-dev/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![npm](https://img.shields.io/npm/v/opencode-apple-dev.svg)](https://www.npmjs.com/package/opencode-apple-dev)

An OpenCode plugin for Apple platform product development: a complete loop for iOS (and later macOS) apps - discover, plan, implement, build, test, visual QA, performance and report.

## Install

Install the published package into your global OpenCode V2 configuration:

```sh
opencode plugin add opencode-apple-dev
```

To scope it to one project, add it to that project's `opencode.jsonc` instead:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-apple-dev"],
}
```

Pin a version with `"opencode-apple-dev@0.3.1"`, or point at a local checkout with an absolute path. `plugins` is the V2 field name.

## Update and uninstall

```sh
opencode plugin check                    # is a newer version available?
opencode plugin update                   # update installed package plugins
opencode plugin remove opencode-apple-dev # uninstall from global config
```

For a project-scoped install, edit the `plugins` entry instead. See the [install guide](website/content/docs/guides/install.mdx), [update guide](website/content/docs/guides/update.mdx) and [uninstall guide](website/content/docs/guides/uninstall.mdx).

Optional: install XcodeBuildMCP for richer simulator UI automation (`opencode mcp add xcodebuildmcp --global -- bunx xcodebuildmcp@latest mcp`). The plugin works without it.

## Use

- `/apple <request>` - run the full workflow for a request.
- `/apple-submit <request>` - pre-submission App Store compliance workflow.
- Agent `apple-dev` - the same workflow as a primary agent.
- Tools under the `apple` namespace:

| Tool                  | What it does                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apple_project_info`  | Detects Xcode project/workspace, `Package.swift`, build wrapper and QA directory                                                                        |
| `apple_sim`           | Lists/boots/shuts down simulators, installs, launches, terminates apps, opens URLs                                                                      |
| `apple_screenshot`    | Captures the simulator into the project's QA directory                                                                                                  |
| `apple_ui`            | UI driving: AX tree, tap, type, gesture, button, rotate via Orca when installed; `open_url`/`appearance` via simctl                                     |
| `apple_contact_sheet` | Tiles images into one review sheet (ImageMagick)                                                                                                        |
| `apple_build`         | Builds via the project wrapper (e.g. `Tools/ios.sh build`) or `xcodebuild`                                                                              |
| `apple_test`          | Runs tests via the wrapper or `xcodebuild test`                                                                                                         |
| `apple_compliance`    | Scans for App Store submission risks (purpose strings, privacy manifest, account deletion, purchases, metadata) and writes a report to the QA directory |

## Documentation

User documentation lives in [`website/`](website) and is built with [Fumadocs](https://fumadocs.dev) on Next.js: a quick start, Learn concepts, Guides (install, update, uninstall, visual QA, performance, pre-submission compliance, troubleshooting) and a Reference for every tool, skill, agent, command and environment variable.

Published at <https://xirothedev.github.io/opencode-apple-dev/> by the `Deploy docs` workflow.

```sh
cd website && bun install && bun run dev   # http://localhost:3000
```

## Architecture

Module dependencies, generated from the source tree:

![Modules](docs/diagrams/modules.svg)

How the plugin is put together at runtime:

![Plugin flow](docs/diagrams/plugin-flow.svg)

The seven-phase workflow the `apple-dev` agent follows:

![Workflow](docs/diagrams/workflow.svg)

How the eval harness measures agent behavior:

![Evals](docs/diagrams/evals.svg)

Release automation:

![Release](docs/diagrams/release.svg)

Diagram sources live in `docs/diagrams/*.mmd`; regenerate the images with `bun run diagrams`.

## Skills

- `apple-dev` - the core seven-phase workflow.
- `ios-debugger` - simulator build/run/UI/logs.
- `ios-preview-browser` - simulator mirror and SwiftUI package previews.
- `ios-visual-qa` - capture, compose and inspect visual evidence.
- `ios-ettrace-performance` - ETTrace profiles with dSYM discipline.
- `ios-memgraph-leaks` - leak evidence that proves a retaining edge is gone.
- `swiftui-performance-audit` - code-first audit, then Instruments.
- `swiftui-ui-patterns` - navigation, sheets, lists, forms, search, theming.
- `swiftui-view-refactor` - MV-first restructuring of large views.
- `ios-app-intents` - expose the smallest useful action surface to system surfaces.
- `swiftui-liquid-glass` - iOS 26 glass APIs with availability fallbacks.
- `ios-app-store-compliance` - submission readiness, rejection causes and the upstream playbook.

## Layout

```text
src/index.ts        server part: registers skills, agent, command, tools
src/lib/            pure helpers: project detection, simulator parsing, QA paths, xcodebuild args
test/               bun tests for the helpers
skills/             workflow skills registered into OpenCode at setup
fixture/            minimal SwiftUI app to exercise the plugin independently
website/            Fumadocs documentation site (content in website/content/docs)
```

## Development

```sh
bun install
bun run typecheck
bun test
```

## Design

- Evidence-gated: no success claim without an artifact.
- Generic first: detects the project's conventions instead of hardcoding paths.
- Light on the machine: prefers the project's serialized build wrapper.
- Optional integrations: XcodeBuildMCP, ETTrace and other upstream tools are enhancements, not requirements.

## License

[MIT](LICENSE) © 2026 xirothedev
