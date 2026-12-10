import { describe, expect, it } from "vitest";
import { cleanWebsite, formatPhone, mapPracticeAreas, slugify, titleCaseName, toE164 } from "@/lib/normalize";
import { lookupCity, COUNTIES } from "@/data/idaho-geography";
import { TAXONOMY, RESERVED_SLUGS } from "@/data/taxonomy";

describe("normalize", () => {
  it("formats phones", () => {
    expect(toE164("208.555.0100")).toBe("+12085550100");
    expect(formatPhone("+12085550100")).toBe("(208) 555-0100");
    expect(toE164("not a phone")).toBeNull();
  });
  it("title-cases names with suffixes", () => {
    expect(titleCaseName("SMITH & JONES, PLLC")).toBe("Smith & Jones, PLLC");
    expect(titleCaseName("law offices of jane doe chtd")).toBe("Law Offices of Jane Doe Chtd.");
    expect(titleCaseName("McCall legal pa")).toBe("McCall Legal PA");
  });
  it("cleans websites", () => {
    expect(cleanWebsite("Example.com/?utm_source=x&gclid=1")).toBe("https://example.com");
    expect(cleanWebsite("http://example.com/about?id=2#x")).toBe("http://example.com/about?id=2");
  });
  it("maps practice areas via synonyms", () => {
    const { matched, unmatched } = mapPracticeAreas("DUI; water rights; Divorce Lawyer; basket weaving");
    expect(matched.map((m) => m.slug)).toEqual(["dui-defense", "water-law", "divorce"]);
    expect(unmatched).toEqual(["basket weaving"]);
  });
  it("slugifies Idaho names", () => {
    expect(slugify("Coeur d'Alene")).toBe("coeur-dalene");
    expect(slugify("St. Maries")).toBe("st-maries");
  });
});

describe("appendix data", () => {
  it("has all 44 counties", () => expect(COUNTIES).toHaveLength(44));
  it("resolves city aliases", () => expect(lookupCity("Coeur D Alene")?.county.name).toBe("Kootenai"));
  it("has no reserved or duplicate category slugs", () => {
    const slugs = TAXONOMY.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(RESERVED_SLUGS.has(s)).toBe(false);
  });
  it("has no city slug that collides with a county or region slug", () => {
    const citySlugs = COUNTIES.flatMap((c) => c.cities.map(slugify));
    expect(new Set(citySlugs).size).toBe(citySlugs.length);
    for (const s of citySlugs) expect(s.endsWith("-county")).toBe(false);
  });
});
