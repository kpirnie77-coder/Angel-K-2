import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "@/lib/csp";

const directive = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(name + " ")) ?? "";

describe("contentSecurityPolicy", () => {
  it("allows no third-party scripts, and only the YouTube player as a frame, when analytics and ads are off", () => {
    const csp = contentSecurityPolicy({ NODE_ENV: "production" });
    expect(directive(csp, "script-src")).toBe("script-src 'self' 'unsafe-inline'");
    expect(directive(csp, "frame-src")).toBe("frame-src https://www.youtube-nocookie.com");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("lets checkout, the billing portal and Google sign-in redirect after a form post", () => {
    const formAction = directive(contentSecurityPolicy({ NODE_ENV: "production" }), "form-action");
    for (const host of ["https://checkout.stripe.com", "https://billing.stripe.com", "https://accounts.google.com"]) expect(formAction).toContain(host);
  });

  it("adds Google hosts only for the features that are switched on", () => {
    const ga = contentSecurityPolicy({ NODE_ENV: "production", NEXT_PUBLIC_GA_ID: "G-X" });
    expect(directive(ga, "script-src")).toContain("https://www.googletagmanager.com");
    expect(ga).not.toContain("googlesyndication");
    const adsOffWithoutClient = contentSecurityPolicy({ NODE_ENV: "production", NEXT_PUBLIC_ADS_ENABLED: "true" });
    expect(adsOffWithoutClient).not.toContain("googlesyndication");
    const ads = contentSecurityPolicy({ NODE_ENV: "production", NEXT_PUBLIC_ADS_ENABLED: "true", NEXT_PUBLIC_ADSENSE_CLIENT: "ca-pub-1" });
    expect(directive(ads, "script-src")).toContain("https://pagead2.googlesyndication.com");
    expect(directive(ads, "frame-src")).toContain("https://*.doubleclick.net");
  });

  it("relaxes only what the dev server needs in development", () => {
    const dev = contentSecurityPolicy({ NODE_ENV: "development" });
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
    expect(directive(dev, "connect-src")).toContain("ws:");
    expect(dev).not.toContain("upgrade-insecure-requests");
  });
});
