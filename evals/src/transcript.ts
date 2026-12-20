import type { NormalizedTranscript, ToolUse } from "./types.ts";

interface RawEvent {
  type?: string;
  sessionID?: string;
  part?: {
    type?: string;
    tool?: string;
    id?: string;
    state?: {
      status?: string;
      input?: { code?: string; [key: string]: unknown };
      output?: string;
      metadata?: {
        metadata?: { toolCalls?: Array<{ tool: string; status?: string }> };
      };
    };
    text?: string;
    cost?: number;
    tokens?: { input?: number; output?: number; reasoning?: number };
  };
}

/** Find tool references in a code-mode script: tools.ns.name, tools["ns"]["name"], tools["ns_name"]. */
export function toolsInCode(code: string): string[] {
  const found: string[] = [];
  const dotted = /tools\.([a-zA-Z0-9_]+)(?:\.([a-zA-Z0-9_]+))?/g;
  for (const m of code.matchAll(dotted))
    found.push(m[2] ? m[1] + "_" + m[2] : m[1]);
  const bracketed =
    /tools\[["']([a-zA-Z0-9_]+)["']\]\[["']([a-zA-Z0-9_]+)["']\]/g;
  for (const m of code.matchAll(bracketed)) found.push(m[1] + "_" + m[2]);
  const flat = /tools\[["']([a-zA-Z0-9_]+)["']\](?!\[)/g;
  for (const m of code.matchAll(flat)) found.push(m[1]);
  return [...new Set(found)];
}

export function normalizeEvent(event: RawEvent): {
  text?: string;
  tools: ToolUse[];
  tokens?: { input: number; output: number; reasoning: number };
  cost?: number;
} {
  const part = event.part;
  if (event.type === "text" && part?.text)
    return { text: part.text, tools: [] };
  if (event.type === "tool_use" && part?.tool) {
    const tools: ToolUse[] = [];
    const calls = part.state?.metadata?.metadata?.toolCalls;
    if (calls?.length) {
      for (const call of calls)
        tools.push({
          tool: call.tool.replace(/\./g, "_"),
          status: call.status,
        });
    } else if (part.tool !== "execute") {
      tools.push({
        tool: part.tool,
        callID: part.id,
        status: part.state?.status,
        output: part.state?.output,
      });
    }
    if (part.tool === "execute" && part.state?.input?.code) {
      for (const tool of toolsInCode(part.state.input.code)) {
        if (!tools.some((t) => t.tool === tool)) tools.push({ tool });
      }
    }
    return { tools };
  }
  if (event.type === "step_finish" && part) {
    return {
      tools: [],
      tokens: {
        input: part.tokens?.input ?? 0,
        output: part.tokens?.output ?? 0,
        reasoning: part.tokens?.reasoning ?? 0,
      },
      cost: part.cost ?? 0,
    };
  }
  return { tools: [] };
}

export function parseTranscript(jsonl: string): NormalizedTranscript {
  const result: NormalizedTranscript = {
    texts: [],
    finalText: "",
    tools: [],
    tokens: { input: 0, output: 0, reasoning: 0 },
    cost: 0,
    steps: 0,
  };
  for (const line of jsonl.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let event: RawEvent;
    try {
      event = JSON.parse(trimmed) as RawEvent;
    } catch {
      continue;
    }
    result.sessionID ??= event.sessionID;
    const normalized = normalizeEvent(event);
    if (normalized.text) result.texts.push(normalized.text);
    result.tools.push(...normalized.tools);
    if (normalized.tokens) {
      result.tokens.input += normalized.tokens.input;
      result.tokens.output += normalized.tokens.output;
      result.tokens.reasoning += normalized.tokens.reasoning;
      result.steps += 1;
    }
    if (normalized.cost) result.cost += normalized.cost;
  }
  result.finalText = result.texts.at(-1) ?? "";
  return result;
}
