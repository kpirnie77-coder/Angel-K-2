import { describe, expect, it } from "vitest";
import { emptyAnswers, SPECIFIC, SUBJECTS, validate } from "@/lib/tools/poa-form";

describe("Idaho statutory POA form", () => {
  it("has the statute's 13 subjects plus All Preceding Subjects, and 8 specific powers", () => {
    expect(SUBJECTS).toHaveLength(14);
    expect(SUBJECTS.at(-1)?.label).toBe("All Preceding Subjects");
    expect(SPECIFIC).toHaveLength(8);
  });

  it("requires a principal and an agent who is someone else", () => {
    expect(Object.keys(validate(emptyAnswers()))).toEqual(["principal-name", "agent-name"]);
    const a = emptyAnswers();
    a.principal.name = "Jane Doe";
    a.agent.name = "jane doe";
    expect(validate(a)).toHaveProperty("agent-name");
    a.agent.name = "John Doe";
    expect(validate(a)).toEqual({});
    a.secondSuccessor.name = "Sam Doe";
    expect(validate(a)).toHaveProperty("successor-name");
  });
});
