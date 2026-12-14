# opencode-apple-dev

An OpenCode plugin for Apple platform product development: a complete loop for iOS (and later macOS) apps - discover, plan, implement, build, test, visual QA, performance and report.

## Install

```sh
opencode plugin add /path/to/opencode-apple-dev
```

or in `opencode.jsonc`:

```jsonc
{ "plugins": ["/Users/xirothedev/workspace/opencode-apple-dev"] }
```

Optional: install XcodeBuildMCP for richer simulator UI automation (`opencode mcp add xcodebuildmcp -- npx -y xcodebuildmcp@latest mcp`). The plugin works without it.

## Use

- `/apple <request>` - run the full workflow for a request.
- Agent `apple-dev` - the same workflow as a primary agent.
- Tools under the `apple` namespace (for example `apple_sim_list`).

## Layout

```text
src/index.ts        server part: registers skills, agent, command, tools
skills/             workflow skills loaded into OpenCode at setup
```

## Design

- Evidence-gated: no success claim without an artifact.
- Generic first: detects the project's conventions instead of hardcoding paths.
- Light on the machine: prefers the project's serialized build wrapper.
- Optional integrations: XcodeBuildMCP, ETTrace and other upstream tools are enhancements, not requirements.
