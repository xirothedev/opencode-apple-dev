export interface OrcaEnv {
  ORCA_CLI_COMMAND?: string;
  ORCA_DEV_REPO_ROOT?: string;
}

/**
 * Resolve the Orca executable for this session.
 * On Linux a bare `orca` can be the GNOME screen reader, so it is only used
 * when Orca itself supplied the command or a dev checkout is active.
 */
export function resolveOrcaCommand(
  env: OrcaEnv,
  hasBinary: (name: string) => boolean,
  platform: string = process.platform
): string | undefined {
  if (env.ORCA_CLI_COMMAND) return env.ORCA_CLI_COMMAND;
  if (env.ORCA_DEV_REPO_ROOT && hasBinary("orca-dev")) return "orca-dev";
  if (platform !== "linux" && hasBinary("orca")) return "orca";
  return undefined;
}

export interface EmulatorInput {
  action: string;
  x?: number;
  y?: number;
  text?: string;
  button?: string;
  orientation?: string;
  device?: string;
  command?: string;
  gesture?: string;
}

/** Build `orca emulator ...` arguments, or undefined when required fields are missing. */
export function orcaEmulatorArgs(input: EmulatorInput): string[] | undefined {
  const device = input.device ? ["--device", input.device] : [];
  const withJson = (...base: string[]) => [...base, ...device, "--json"];
  switch (input.action) {
    case "list":
      return withJson("emulator", "list");
    case "devices":
      return withJson("emulator", "devices");
    case "attach":
      if (!input.device) return undefined;
      return withJson("emulator", "attach", input.device);
    case "ax":
      return withJson("emulator", "ax");
    case "tap":
      if (input.x === undefined || input.y === undefined) return undefined;
      return withJson("emulator", "tap", String(input.x), String(input.y));
    case "type":
      if (!input.text) return undefined;
      return withJson("emulator", "type", input.text);
    case "gesture":
      if (!input.gesture) return undefined;
      return withJson("emulator", "gesture", input.gesture);
    case "button":
      if (!input.button) return undefined;
      return withJson("emulator", "button", input.button);
    case "rotate":
      if (!input.orientation) return undefined;
      return withJson("emulator", "rotate", input.orientation);
    case "kill":
      return withJson("emulator", "kill");
    case "shutdown":
      return withJson("emulator", "shutdown");
    case "exec":
      if (!input.command) return undefined;
      return withJson("emulator", "exec", "--command", input.command);
    default:
      return undefined;
  }
}

export function orcaFallbackHint(action: string): string {
  switch (action) {
    case "ax":
      return "Install Orca, or use XcodeBuildMCP describe_ui when that MCP server is configured, or add an XCUITest that dumps the accessibility hierarchy.";
    case "tap":
    case "type":
    case "gesture":
    case "button":
    case "rotate":
      return "Install Orca, or use XcodeBuildMCP UI tools when configured, or cover this interaction with an XCUITest.";
    case "list":
    case "devices":
      return "Use apple_sim with action list for the simulator inventory.";
    case "attach":
    case "kill":
    case "shutdown":
      return "Not needed without Orca; manage devices with apple_sim.";
    default:
      return "This action is only available through Orca.";
  }
}
