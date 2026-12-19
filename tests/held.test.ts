import { describe, expect, it } from "vitest";
import { practiceAreasFromName } from "@/lib/import/held";
import { mapPracticeAreas } from "@/lib/normalize";
import { lookupCity } from "@/data/idaho-geography";

describe("held import rows", () => {
  it("reads practice areas a firm's name states", () => {
    expect(practiceAreasFromName("Litster Frost Injury Lawyers")).toEqual(["personal-injury"]);
    expect(practiceAreasFromName("Idaho Divorce Law Firm")).toEqual(["family-law", "divorce"]);
    expect(practiceAreasFromName("Dui Attorney Jared W. Sommer")).toEqual(["criminal-defense", "dui-defense"]);
    expect(practiceAreasFromName("Riverstone Estate Planning and Probate")).toEqual(["estate-planning", "probate"]);
    expect(practiceAreasFromName("Elam & Burke")).toEqual([]);
  });
  it("maps the source's practice-area labels that didn't match before", () => {
    const { matched, unmatched } = mapPracticeAreas("Securities; IP and Patents; Workers Injury; Arbitration & Mediation; Native American; Health Care");
    expect(unmatched).toEqual([]);
    expect(matched.map((m) => m.slug)).toEqual(["business-law", "intellectual-property", "workers-compensation", "mediation-arbitration", "tribal-law", "health-care-law"]);
  });
  it("knows the towns that were missing", () => {
    expect(lookupCity("Dalton Gardens")?.county.name).toBe("Kootenai");
    expect(lookupCity("Tetonia")?.county.name).toBe("Teton");
    expect(lookupCity("Sagle")?.city).toBe("Sandpoint");
  });
});
