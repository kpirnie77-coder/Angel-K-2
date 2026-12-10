/** Yelp's branded star images: one per half step, and every file referenced exists. */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { yelpStars } from "@/lib/ratings";

describe("yelpStars", () => {
  it("rounds to Yelp's half steps and clamps to 0–5", () => {
    expect(yelpStars(4.5).src).toBe("/brand/yelp/stars_4_5@1x.png");
    expect(yelpStars(4.3).value).toBe(4.5);
    expect(yelpStars(4.2).value).toBe(4);
    expect(yelpStars(5).src2x).toBe("/brand/yelp/stars_5@2x.png");
    expect(yelpStars(7).value).toBe(5);
    expect(yelpStars(-1).value).toBe(0);
  });

  it("has an image for every half step", () => {
    for (let r = 0; r <= 5; r += 0.5) {
      const s = yelpStars(r);
      for (const f of [s.src, s.src2x]) expect(existsSync(join(process.cwd(), "public", f))).toBe(true);
    }
  });

  it("ships the official logos", () => {
    for (const f of ["brand/yelp/yelp_logo.svg", "brand/yelp/yelp_logo_dark_bg.svg", "brand/google-maps/GoogleMaps_Logo_DarkGray.svg", "brand/google-maps/GoogleMaps_Logo_White.svg"])
      expect(existsSync(join(process.cwd(), "public", f))).toBe(true);
  });
});
