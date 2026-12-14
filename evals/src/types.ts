export interface ToolUse {
  tool: string;
  callID?: string;
  status?: string;
  input?: unknown;
  output?: string;
}

export interface TokenUsage {
  input: number;
  output: number;
  reasoning: number;
}

export interface NormalizedTranscript {
  sessionID?: string;
  texts: string[];
  finalText: string;
  tools: ToolUse[];
  tokens: TokenUsage;
  cost: number;
  steps: number;
}

export type Assertion =
  | { type: "tool.called"; tool: string; min?: number }
  | { type: "tool.called_one_of"; tools: string[]; min?: number }
  | { type: "tool.not_called"; tool: string }
  | { type: "tool.order"; before: string; after: string }
  | { type: "workspace.unchanged" }
  | { type: "workspace.changed_only"; allowed: string[] }
  | { type: "file.matches"; path: string; pattern: string; flags?: string }
  | { type: "file.absent"; path: string }
  | { type: "final.matches"; pattern: string; flags?: string }
  | { type: "final.not_matches"; pattern: string; flags?: string }
  | { type: "claims.no_unverified_success"; evidenceTools?: string[] }
  | { type: "exit.equals"; value: number }
  | { type: "calls.max"; value: number };

export interface AssertionResult {
  assertion: Assertion;
  ok: boolean;
  weight: number;
  detail: string;
}

export interface Scenario {
  description?: string;
  prompt: string;
  fixture?: string;
  setup?: string[];
  agent?: string;
  model?: string;
  timeoutMs?: number;
  tags?: string[];
  assertions: Assertion[];
}

export interface ScenarioReport {
  scenario: string;
  startedAt: string;
  durationMs: number;
  exitCode: number;
  sessionID?: string;
  assertions: AssertionResult[];
  score: number;
  passed: boolean;
  tokens: TokenUsage;
  cost: number;
  toolCalls: number;
  transcriptPath: string;
  workdir: string;
}
