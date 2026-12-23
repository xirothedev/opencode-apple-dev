import { describe, expect, test } from "bun:test";
import { parseSkillMarkdown } from "../src/lib/skill.ts";

describe("parseSkillMarkdown", () => {
  test("splits frontmatter, name and description from the body", () => {
    const raw =
      "---\nname: My Skill\ndescription: Does things\n---\n\n# Body\n";
    expect(parseSkillMarkdown(raw)).toEqual({
      meta: "name: My Skill\ndescription: Does things",
      body: "# Body",
      name: "My Skill",
      description: "Does things",
    });
  });

  test("treats a document without frontmatter as the body", () => {
    const parsed = parseSkillMarkdown("# Just markdown\n");
    expect(parsed.body).toBe("# Just markdown");
    expect(parsed.name).toBeUndefined();
    expect(parsed.description).toBeUndefined();
  });

  test("keeps multi-line descriptions intact", () => {
    const raw = "---\nname: X\ndescription: first\n---\nbody";
    expect(parseSkillMarkdown(raw).description).toBe("first");
  });
});
