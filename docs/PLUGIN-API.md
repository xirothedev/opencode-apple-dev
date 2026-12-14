# Server plugin API reference

Accurate for the installed `@opencode/plugin` **2.5.1** (Promise API: `@opencode/plugin` resolves to `dist/promise/index.d.ts`) and `@opencode/schema` 2.5.1. Types live under `node_modules/@opencode/plugin/dist`.

A server plugin is `Plugin.define({ id, setup })`: `setup(ctx)` runs once, may be async, and may return a cleanup function. Each domain on `ctx` is either an API (direct calls) or a transform/hook domain (registrations).

## Capabilities

| Area               | On `ctx`                     | What a plugin can do with it                                                                                                                                                                       |
| ------------------ | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tools              | `tool`                       | Add, update or remove model-callable tools (Effect Schema, Standard Schema or JSON Schema input), group them in a namespace, mark them for Code Mode, list the effective tools, `reload()`.        |
| Skills             | `skill`                      | Add, update or remove skills (`id`, `name`, `description`, `path`, `content`, `autoinvoke`) the agent can load.                                                                                    |
| Agents             | `agent`                      | Update or remove agents and set the default one; edit model, system prompt, mode, permissions.                                                                                                     |
| Commands           | `command`                    | Register slash commands with their own `execute({ sessionID, prompt, delivery })`; list existing ones.                                                                                             |
| MCP servers        | `mcp`                        | Add, update or remove MCP server configs (local or remote, `codemode`, timeouts, auth); list them.                                                                                                 |
| Storage            | `storage`                    | `get`/`set`/`remove` JSON values by key and prefix-`scan` them: small persistent state for the plugin.                                                                                             |
| Tool hooks         | `tool.hook`                  | `execute.before` / `execute.after` around every tool call: inspect or rewrite input, see result or error, await async work.                                                                        |
| Shell hook         | `shell.hook`                 | `create.before`: inspect or rewrite `command`, `cwd`, `timeout`, `shell`, `env` before a shell runs.                                                                                               |
| Prompt admission   | `session.hook("prompt")`     | See or rewrite an incoming prompt (text, parts, delivery, metadata) before it enters the session.                                                                                                  |
| Context            | `session.hook("context")`    | Rewrite the system parts, messages, options and tool map assembled for one model request.                                                                                                          |
| Model request      | `session.hook`               | `model.request`, `experimental.model.resolve`, `http.request`, `http.response`, `experimental.ws.handshake/send/receive`, `retry`, `title`, `compaction`, `generate`, `fork`, `experimental.idle`. |
| Events             | `event`                      | `subscribe()` returns an async iterable of host events.                                                                                                                                            |
| Session            | `session`                    | Create, list, get, remove, move, update sessions; prompt, command, compact, synthetic input, interrupt, switch agent/model, read context and forms, `wait`, `instructions`.                        |
| Permissions        | `permission`                 | Hook `evaluate` to change allow/deny/ask; `assert(input)` runs the normal permission check (and user prompt) from a tool.                                                                          |
| References         | `reference`                  | Add or remove local/git reference directories shown to the agent; `reload()`.                                                                                                                      |
| VCS                | `vcs`                        | Register a VCS backend (init, info, base, branches, status, diff) and pick the default.                                                                                                            |
| Worktrees          | `worktree`                   | Register create/remove/list worktree strategies; the latest active one becomes the default.                                                                                                        |
| Providers / models | `provider`, `model`          | Add, update or remove providers and models; choose defaults.                                                                                                                                       |
| Integrations       | `integration`                | Register sign-in methods (OAuth, key, command, external, env) and inspect connections.                                                                                                             |
| AI SDK             | `aisdk.hook`                 | Replace or wrap the provider `sdk` or the `language` model for a request.                                                                                                                          |
| Experimental       | `experimental`               | Stateless `generate.text` / `generate.image`, terminal read, artifact providers, automations, phone `push`.                                                                                        |
| RPC                | `rpc`                        | `register(definition, handlers)` a portable RPC contract with events.                                                                                                                              |
| Web search         | `websearch`                  | Use the host's configured web search.                                                                                                                                                              |
| Plugin list        | `plugin.list()`              | See the other loaded plugins.                                                                                                                                                                      |
| Host info          | `app`, `location`, `options` | Name/version/channel, current location, and the options the plugin was configured with.                                                                                                            |

## What opencode-apple-dev uses today

All in `src/index.ts`:

- **Skills** (`src/index.ts:79`): reads `skills/*/SKILL.md` (`src/lib/skill.ts` parses the frontmatter) and registers each with `autoinvoke: true`.
- **Agent** (`src/index.ts:83`): updates `apple-dev`, sets `mode = "primary"` and the seven-phase `SYSTEM` prompt.
- **Command** (`src/index.ts:91`): adds `/apple`, which rewrites the prompt and re-enters the session through `ctx.session.prompt`.
- **Tool namespace** (`src/index.ts:106`): declares the `apple` namespace and adds nine Code Mode tools - `project_info`, `sim`, `ui`, `screenshot`, `contact_sheet`, `build`, `test`, `evidence`, `compliance` - backed by `src/lib/project.ts`, `src/lib/sim.ts`, `src/lib/orca.ts`, `src/lib/qa.ts`, `src/lib/xcodebuild.ts`, `src/lib/evidence.ts` and `src/lib/compliance.ts`.

## What it could use next

- **Serialize Xcode builds with tool hooks.** `apple_build` and `apple_test` can overlap when the model issues two calls. `tool.hook("execute.before")` / `("execute.after")` can acquire and release a lock so builds queue instead of running twice at once (today this relies on the project's `Tools/ios.sh` wrapper).
- **Storage-backed evidence ledger.** `ctx.storage` is a JSON key-value store with prefix scans; the plugin could record every screenshot, test result and profile under `qa/<date>/...`, so the agent can prove what it ran without rereading the filesystem.
- **MCP transform for XcodeBuildMCP.** If the user already configured `xcodebuildmcp`, `ctx.mcp.transform` can enable `codemode` or adjust timeouts instead of asking them to re-add it; the plugin's `ui` tool only needs it for richer UI automation.
- **Session context injection for project detection.** `detectProject` currently runs inside tools. A `session.hook("context")` (or `"prompt"`) can run it once per request and add a system part with workspace, scheme, wrapper and QA directory, so the model plans with the right paths before calling a tool.

## Snippets

Skill registration, trimmed from `src/index.ts`:

```ts
const skills = await loadSkills();
await ctx.skill.transform((editor) => {
  for (const skill of skills) editor.add(skill);
});
```

Tool registration with a namespace, trimmed from `src/index.ts`:

```ts
await ctx.tool.transform((editor) => {
  editor.namespace({
    name: "apple",
    description: "Apple platform development tools",
  });
  editor.add({
    name: "project_info",
    description: "Detect the Apple project in the working directory.",
    input: { type: "object", properties: {}, additionalProperties: false },
    options: { namespace: "apple", codemode: true },
    execute: async () => ({
      content: JSON.stringify(await detectProject(process.cwd()), null, 2),
    }),
  });
});
```

Command that re-enters the session, trimmed from `src/index.ts`:

```ts
await ctx.command.transform((editor) => {
  editor.add({
    name: "apple",
    execute: async ({ sessionID, prompt, delivery }) => {
      await ctx.session.prompt({
        ...prompt,
        sessionID,
        text: "Use the apple-dev workflow:\n\n" + prompt.text,
        delivery,
      });
    },
  });
});
```

Sketch, not wired in `src/index.ts`, using its tool names - serialize build and test:

```ts
let tail: Promise<void> = Promise.resolve();
const held = new Map<string, () => void>();
const acquire = async () => {
  const previous = tail;
  let release!: () => void;
  tail = new Promise((resolve) => (release = resolve));
  await previous;
  return release;
};
await ctx.tool.hook("execute.before", async (call) => {
  if (call.tool === "apple_build" || call.tool === "apple_test")
    held.set(call.id, await acquire());
});
await ctx.tool.hook("execute.after", async (call) => {
  held.get(call.id)?.();
  held.delete(call.id);
});
```

Sketch, not wired in `src/index.ts` - project detection in the request context:

```ts
await ctx.session.hook("context", async (request) => {
  const info = await detectProject(process.cwd());
  request.system.push(
    SystemPart.make(
      `Apple project at ${info.root}; wrapper: ${info.wrapper ?? "none"}`
    )
  );
});
```

## Gotchas

- **Transforms are synchronous.** The callback is `(input) => void`; do async work (read skills, check the filesystem) before registering, then apply the result inside.
- **Call `reload()` after external state changes.** Transforms run against the state at registration; if the plugin's data changes later (`skills/` edited, MCP config discovered), call that domain's `reload()` to re-run them.
- **Registrations dispose on unload.** `hook` and `transform` return a `Registration` with `dispose()`; registrations created in `setup` are attached to the plugin scope and removed when the plugin unloads.
- **Tool snapshots are captured per model request.** The tool list is fixed into `SessionContext.tools` when a request is assembled; `tool.transform` or `reload()` changes the next request, not one already in flight.
- **Storage values are `Schema.Json`.** Only JSON-serializable data; no class instances or `undefined`.
- **Per-model hooks can be scoped.** `session.hook` and `aisdk.hook` accept `{ providerID }` for hooks whose input carries a `model`.
- **`experimental.*` is unstable.** The docs mark these entries as experimental: may change without compatibility guarantees.
