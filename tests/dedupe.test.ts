import { describe, expect, it } from "vitest";
import { canAutoMerge, comparableName, dedupeScore, namedBranches, trigramSimilarity } from "@/lib/dedupe";

describe("dedupe scoring", () => {
  it("ignores entity suffixes and punctuation when comparing names", () => {
    expect(comparableName("Martelle Law Offices P.A.")).toBe(comparableName("Martelle Law Offices PA"));
    expect(trigramSimilarity("Smith & Jones, PLLC", "Smith and Jones")).toBe(1);
    expect(trigramSimilarity("Alpha", "Omega")).toBeLessThan(0.2);
  });

  it("weights phone 0.5, name 0.3, ZIP 0.1 and domain 0.1", () => {
    const a = { name: "Gem State Law PLLC", phone: "+12085550100", postalCode: "83702", website: "https://gemstate.example" };
    expect(dedupeScore(a, { ...a, name: "Gem State Law" }).score).toBe(1);
    expect(dedupeScore(a, { name: "Gem State Law", phone: null, postalCode: null, website: null }).score).toBe(0.3);
    expect(dedupeScore(a, { name: "Unrelated Name", phone: "+12085550100", postalCode: "83702", website: null }).score).toBeLessThan(0.65);
  });

  it("auto-merges only within one city and only when the names are close", () => {
    const firm = { name: "Daines Thomas & Smith LLP", phone: "+12085550100", postalCode: "83263", website: "https://dts.example" };
    const lawyer = { ...firm, name: "Tyler Olson | Attorney at Daines, Thomas & Smith, LLP" };
    const s = dedupeScore(firm, lawyer);
    expect(s.score).toBeGreaterThanOrEqual(0.65);
    expect(canAutoMerge(s, true)).toBe(false);
    const same = dedupeScore(firm, { ...firm, name: "Daines, Thomas & Smith" });
    expect(canAutoMerge(same, true)).toBe(true);
    expect(canAutoMerge(same, false)).toBe(false);
  });

  it("treats offices named after their own cities as branches", () => {
    expect(namedBranches({ name: "Legal Aid - Boise", city: "Boise" }, { name: "Legal Aid - Twin Falls", city: "Twin Falls" })).toBe(true);
    expect(namedBranches({ name: "Martelle Law", city: "Star" }, { name: "Martelle Law", city: "Garden City" })).toBe(false);
  });
});
