import type { Plugin } from "@opencode/plugin";

/**
 * Minimal JSON Schema shape the tool runtime accepts. Keeping the schemas
 * checked against this type (with `satisfies`) catches malformed schemas at
 * compile time without widening them to `object`.
 */
export interface JsonSchema {
  readonly type: "object";
  readonly properties?: Readonly<Record<string, JsonSchemaProperty>>;
  readonly required?: readonly string[];
  readonly additionalProperties?: boolean;
}

export interface JsonSchemaProperty {
  readonly type: "string" | "number" | "boolean" | "array" | "object";
  readonly description?: string;
  readonly enum?: readonly string[];
  readonly items?: JsonSchemaProperty;
}

// ---------------------------------------------------------------------------
// project_info
// ---------------------------------------------------------------------------

export const projectInfoInput = {
  type: "object",
  properties: {},
  additionalProperties: false,
} as const satisfies JsonSchema;

export type ProjectInfoInput = Record<string, never>;

// ---------------------------------------------------------------------------
// sim
// ---------------------------------------------------------------------------

export type SimAction =
  | "list"
  | "boot"
  | "shutdown"
  | "install"
  | "launch"
  | "terminate"
  | "open_url";

export const simInput = {
  type: "object",
  properties: {
    action: {
      type: "string",
      enum: [
        "list",
        "boot",
        "shutdown",
        "install",
        "launch",
        "terminate",
        "open_url",
      ],
    },
    udid: { type: "string" },
    app: { type: "string", description: "Path to the .app for install" },
    bundleId: { type: "string" },
    url: { type: "string" },
  },
  required: ["action"],
  additionalProperties: false,
} as const satisfies JsonSchema;

export interface SimInput {
  action: SimAction;
  udid?: string;
  app?: string;
  bundleId?: string;
  url?: string;
}

// ---------------------------------------------------------------------------
// screenshot
// ---------------------------------------------------------------------------

export const screenshotInput = {
  type: "object",
  properties: { udid: { type: "string" }, path: { type: "string" } },
  additionalProperties: false,
} as const satisfies JsonSchema;

export interface ScreenshotInput {
  udid?: string;
  path?: string;
}

// ---------------------------------------------------------------------------
// contact_sheet
// ---------------------------------------------------------------------------

export const contactSheetInput = {
  type: "object",
  properties: {
    images: { type: "array", items: { type: "string" } },
    output: { type: "string" },
    columns: { type: "number" },
    width: { type: "number" },
  },
  required: ["images", "output"],
  additionalProperties: false,
} as const satisfies JsonSchema;

export interface ContactSheetInput {
  images: string[];
  output: string;
  columns?: number;
  width?: number;
}

// ---------------------------------------------------------------------------
// build
// ---------------------------------------------------------------------------

export const buildInput = {
  type: "object",
  properties: {
    scheme: { type: "string" },
    destination: { type: "string" },
    project: { type: "string" },
    workspace: { type: "string" },
    release: { type: "boolean" },
    force: { type: "boolean" },
  },
  additionalProperties: false,
} as const satisfies JsonSchema;

export interface BuildToolInput {
  scheme?: string;
  destination?: string;
  project?: string;
  workspace?: string;
  release?: boolean;
  force?: boolean;
}

// ---------------------------------------------------------------------------
// test
// ---------------------------------------------------------------------------

export const testInput = {
  type: "object",
  properties: {
    scheme: { type: "string" },
    destination: { type: "string" },
    onlyTesting: { type: "array", items: { type: "string" } },
    all: { type: "boolean" },
    keepBooted: { type: "boolean" },
  },
  additionalProperties: false,
} as const satisfies JsonSchema;

export interface TestInput {
  scheme?: string;
  destination?: string;
  onlyTesting?: string[];
  all?: boolean;
  keepBooted?: boolean;
}

// ---------------------------------------------------------------------------
// ui
// ---------------------------------------------------------------------------

export type UiAction =
  | "ax"
  | "tap"
  | "type"
  | "gesture"
  | "button"
  | "rotate"
  | "attach"
  | "kill"
  | "list"
  | "devices"
  | "exec"
  | "open_url"
  | "appearance";

export const uiInput = {
  type: "object",
  properties: {
    action: {
      type: "string",
      enum: [
        "ax",
        "tap",
        "type",
        "gesture",
        "button",
        "rotate",
        "attach",
        "kill",
        "list",
        "devices",
        "exec",
        "open_url",
        "appearance",
      ],
    },
    x: { type: "number", description: "Normalized 0..1 tap x" },
    y: { type: "number", description: "Normalized 0..1 tap y" },
    text: { type: "string" },
    button: {
      type: "string",
      description: "Hardware button, e.g. home or side_button",
    },
    orientation: { type: "string", description: "e.g. landscape_left" },
    device: { type: "string", description: "Simulator name or UDID" },
    gesture: { type: "string", description: "JSON begin/move/end points" },
    command: { type: "string", description: "Raw serve-sim command for exec" },
    url: { type: "string" },
    appearance: { type: "string", enum: ["light", "dark"] },
    udid: { type: "string" },
  },
  required: ["action"],
  additionalProperties: false,
} as const satisfies JsonSchema;

export interface UiInput {
  action: UiAction;
  x?: number;
  y?: number;
  text?: string;
  button?: string;
  orientation?: string;
  device?: string;
  gesture?: string;
  command?: string;
  url?: string;
  appearance?: "light" | "dark";
  udid?: string;
}

// ---------------------------------------------------------------------------
// Compile-time schema/interface checks
// ---------------------------------------------------------------------------

type Expect<T extends true> = T;
type SchemaProperties<S extends JsonSchema> = NonNullable<S["properties"]>;
type RequiredKeys<S extends JsonSchema> = S extends {
  readonly required: readonly (infer K)[];
}
  ? K
  : never;

/** The TS type a JSON Schema property describes (enums narrow to their literals). */
type SchemaValue<P extends JsonSchemaProperty> = P extends {
  readonly enum: readonly (infer E extends string)[];
}
  ? E
  : P["type"] extends "string"
    ? string
    : P["type"] extends "number"
      ? number
      : P["type"] extends "boolean"
        ? boolean
        : P["type"] extends "array"
          ? P extends { readonly items: infer I extends JsonSchemaProperty }
            ? SchemaValue<I>[]
            : unknown[]
          : unknown;

type PropertyMatches<S extends JsonSchema, T> = {
  [
    K in keyof SchemaProperties<S>
  ]: SchemaProperties<S>[K] extends JsonSchemaProperty
    ? K extends keyof T
      ? SchemaValue<SchemaProperties<S>[K]> extends T[K]
        ? true
        : false
      : false
    : false;
};

/** Properties, their types, and required keys of a schema must all exist on T. */
type SchemaMatches<S extends JsonSchema, T> = false extends PropertyMatches<
  S,
  T
>[keyof SchemaProperties<S>]
  ? false
  : RequiredKeys<S> extends keyof T
    ? true
    : false;

type _ProjectInfo = Expect<
  SchemaMatches<typeof projectInfoInput, ProjectInfoInput>
>;
type _Sim = Expect<SchemaMatches<typeof simInput, SimInput>>;
type _Screenshot = Expect<
  SchemaMatches<typeof screenshotInput, ScreenshotInput>
>;
type _ContactSheet = Expect<
  SchemaMatches<typeof contactSheetInput, ContactSheetInput>
>;
type _Build = Expect<SchemaMatches<typeof buildInput, BuildToolInput>>;
type _Test = Expect<SchemaMatches<typeof testInput, TestInput>>;
type _Ui = Expect<SchemaMatches<typeof uiInput, UiInput>>;

// ---------------------------------------------------------------------------
// Typed tool helper
// ---------------------------------------------------------------------------

/** The tool editor exposed by the plugin's public context. */
type ToolEditor = Parameters<
  Parameters<Plugin.Context["tool"]["transform"]>[0]
>[0];
/** A tool as accepted by {@link ToolEditor.add}. */
type RegisteredTool = Parameters<ToolEditor["add"]>[0];

/** Context passed to a tool executor. */
export type ToolContext = Parameters<RegisteredTool["execute"]>[1];

type RegisteredResult = Awaited<ReturnType<RegisteredTool["execute"]>>;

/** Result returned by a tool executor. */
export interface ToolResult {
  content?: NonNullable<RegisteredResult["content"]>;
  metadata?: NonNullable<RegisteredResult["metadata"]>;
}

/**
 * A JSON Schema carrying its parsed input type. Only the `~standard` marker is
 * typed; nothing is added at runtime, so the value stays a plain JSON Schema.
 * This is what lets `editor.add` infer T from the schema instead of `unknown`.
 */
interface TypedJsonSchema<T> {
  readonly "~standard": {
    readonly version: 1;
    readonly vendor: "opencode-apple-dev";
    readonly validate: (value: unknown) => { readonly value: T };
  };
}

export interface ToolDefinition<T> {
  name: string;
  description: string;
  input: JsonSchema;
  execute: (input: T, context: ToolContext) => Promise<ToolResult>;
}

export interface DefinedTool<T> {
  name: string;
  description: string;
  input: TypedJsonSchema<T>;
  options: { namespace: "apple"; codemode: true };
  execute: (input: T, context: ToolContext) => Promise<ToolResult>;
}

/**
 * Define a tool whose executor receives the input type T instead of `unknown`.
 * The single cast is here: the runtime schema is a plain JSON Schema, while the
 * plugin's `ValueSchema` type needs a typed schema to infer T. Nothing about
 * the value changes at runtime.
 */
export function defineTool<T>(definition: ToolDefinition<T>): DefinedTool<T> {
  return {
    name: definition.name,
    description: definition.description,
    input: definition.input as unknown as TypedJsonSchema<T>,
    options: { namespace: "apple", codemode: true },
    execute: definition.execute,
  };
}

// ---------------------------------------------------------------------------
// evidence
// ---------------------------------------------------------------------------

export type EvidenceAction = "list" | "summary";

export const evidenceInput = {
  type: "object",
  properties: {
    action: {
      type: "string",
      enum: ["list", "summary"],
      description: "list every recorded artifact or summarize by kind",
    },
  },
  required: ["action"],
  additionalProperties: false,
} as const satisfies JsonSchema;

export interface EvidenceInput {
  action: EvidenceAction;
}

// ---------------------------------------------------------------------------
// compliance
// ---------------------------------------------------------------------------

export const complianceInput = {
  type: "object",
  properties: {
    path: {
      type: "string",
      description: "Project root to scan; defaults to the working directory",
    },
    upstream: {
      type: "boolean",
      description:
        "Also run the app-store-compliance guard when APP_STORE_COMPLIANCE_HOME (or ~/repositories/app-store-compliance) has a checkout",
    },
  },
  additionalProperties: false,
} as const satisfies JsonSchema;

export interface ComplianceInput {
  path?: string;
  upstream?: boolean;
}
