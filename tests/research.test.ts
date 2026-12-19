import { describe, expect, it } from "vitest";
import { RESEARCHED_AREAS } from "@/data/practice-area-research";
import { TAXONOMY } from "@/data/taxonomy";

describe("researched practice areas", () => {
  const slugs = new Set(TAXONOMY.map((t) => t.slug));
  it("only uses practice areas the site has", () => {
    for (const r of RESEARCHED_AREAS) for (const a of r.areas) expect(slugs.has(a), `${r.name}: ${a}`).toBe(true);
  });
  it("gives every entry a source link and at least one area", () => {
    for (const r of RESEARCHED_AREAS) {
      expect(r.areas.length).toBeGreaterThan(0);
      expect(r.source).toMatch(/^https:\/\//);
    }
  });
  it("has one entry per listing", () => {
    const keys = RESEARCHED_AREAS.map((r) => `${r.name}|${r.city}`.toLowerCase());
    expect(new Set(keys).size).toBe(keys.length);
  });
});
