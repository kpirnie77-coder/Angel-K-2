/** Census coordinates and population (Appendix A) and the nearest-city links built from them. */
import { describe, expect, it } from "vitest";
import { CENSUS_CITIES, CENSUS_COUNTIES } from "@/data/census-idaho";
import { COUNTIES } from "@/data/idaho-geography";
import { distanceKm, nearest } from "@/lib/geo";

// Idaho's bounding box, a little padded.
const inIdaho = (g: { lat: number; lng: number }) => g.lat > 41.9 && g.lat < 49.1 && g.lng > -117.3 && g.lng < -110.9;

describe("Census data", () => {
  it("covers every county and city in Appendix A, inside Idaho", () => {
    for (const c of COUNTIES) {
      const county = CENSUS_COUNTIES[c.name];
      expect(county, c.name).toBeDefined();
      expect(inIdaho(county)).toBe(true);
      expect(county.population).toBeGreaterThan(0);
      for (const city of c.cities) {
        const g = CENSUS_CITIES[city];
        expect(g, city).toBeDefined();
        expect(inIdaho(g), city).toBe(true);
        expect(g.geoid.startsWith("16")).toBe(true);
      }
    }
  });

  it("keeps known values and leaves unincorporated places without population", () => {
    expect(CENSUS_CITIES["Boise"].geoid).toBe("1608830"); // "Boise City city" in Census naming
    expect(CENSUS_CITIES["Murphy"].population).toBeNull(); // a Census Designated Place
    // A city sits within its county's general area (well under 150 km from the county's point).
    for (const c of COUNTIES)
      for (const city of c.cities) {
        const a = CENSUS_CITIES[city];
        const b = CENSUS_COUNTIES[c.name];
        expect(distanceKm({ latitude: a.lat, longitude: a.lng }, { latitude: b.lat, longitude: b.lng }), city).toBeLessThan(150);
      }
  });
});

describe("nearest cities", () => {
  const rows = Object.entries(CENSUS_CITIES).map(([name, g]) => ({ id: name, name, latitude: g.lat, longitude: g.lng }));
  const city = (n: string) => rows.find((r) => r.id === n)!;

  it("measures distance correctly", () => {
    // Boise to Idaho Falls is roughly 340 km in a straight line.
    const d = distanceKm(city("Boise"), city("Idaho Falls"));
    expect(d).toBeGreaterThan(320);
    expect(d).toBeLessThan(360);
  });

  it("lists the closest cities first, across county lines, within the limit", () => {
    const near = nearest(city("Idaho Falls"), rows)!.map((r) => r.name);
    expect(near[0]).toBe("Ammon");
    expect(near).toContain("Rigby"); // Jefferson County
    expect(near).not.toContain("Idaho Falls");
    expect(near.length).toBeLessThanOrEqual(8);
  });

  it("returns null without coordinates so the caller can fall back", () => {
    expect(nearest<{ id: string; latitude: number | null; longitude: number | null }>({ id: "x", latitude: null, longitude: null }, rows)).toBeNull();
  });
});
