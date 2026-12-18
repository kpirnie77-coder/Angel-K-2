import { describe, expect, it } from "vitest";
import { autoAdsAllowed } from "@/lib/ads";

describe("auto ads", () => {
  it("runs on directory and article pages", () => {
    for (const p of ["/", "/lawyers/boise", "/divorce", "/listing/smith-law", "/blog/some-post", "/search"]) expect(autoAdsAllowed(p)).toBe(true);
  });
  it("stays off checkout, account, claim and policy pages", () => {
    for (const p of ["/advertise", "/advertise/checkout/success", "/dashboard", "/claim/abc", "/admin/listings", "/signin", "/contact", "/privacy", "/terms", "/dmca", "/affiliate-disclaimer", "/advertising-disclosure"]) expect(autoAdsAllowed(p)).toBe(false);
  });
  it("matches whole path segments only", () => {
    expect(autoAdsAllowed("/termsandmore")).toBe(true);
  });
});
