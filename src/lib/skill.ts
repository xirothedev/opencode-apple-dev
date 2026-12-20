export interface ParsedSkill {
  meta: string;
  body: string;
  name?: string;
  description?: string;
}

export function parseSkillMarkdown(raw: string): ParsedSkill {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const meta = match?.[1] ?? "";
  const body = (match?.[2] ?? raw).trim();
  const name = meta.match(/^name:\s*(.+)$/m)?.[1]?.trim();
  const description = meta.match(/^description:\s*(.+)$/m)?.[1]?.trim();
  return { meta, body, name, description };
}
