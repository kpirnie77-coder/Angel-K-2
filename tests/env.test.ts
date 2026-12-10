import { describe, expect, it } from "vitest";
import { assertProductionEnv, checkEnv } from "@/lib/env";

const good = {
  DATABASE_URL: "postgresql://u:p@db.example.com:5432/app",
  NEXT_PUBLIC_SITE_URL: "https://idaholegal.org",
  AUTH_SECRET: "x".repeat(40),
  ADMIN_EMAILS: "owner@example.com, editor@example.com",
  RESEND_API_KEY: "re_123",
  CONTACT_EMAIL: "hello@example.com",
  STRIPE_SECRET_KEY: "sk_live_abc",
  STRIPE_WEBHOOK_SECRET: "whsec_abc",
  STRIPE_PRICE_FEATURED_MONTHLY: "price_abc",
  CRON_SECRET: "c".repeat(32),
};
const keys = (env: Record<string, string>, prod = true) => checkEnv(env, prod).map((p) => `${p.level}:${p.key}`);

describe("checkEnv", () => {
  it("accepts a complete production configuration", () => {
    expect(checkEnv(good, true)).toEqual([]);
  });

  it("flags malformed values by name only", () => {
    const problems = checkEnv({ ...good, NEXT_PUBLIC_SITE_URL: "http://idaholegal.org/", AUTH_SECRET: "short", STRIPE_WEBHOOK_SECRET: "abc", NEXT_PUBLIC_GA_ID: "UA-1", GA4_PROPERTY_ID: "G-ABC" }, true);
    expect(problems.filter((p) => p.level === "error").map((p) => p.key).sort()).toEqual(["AUTH_SECRET", "GA4_PROPERTY_ID", "NEXT_PUBLIC_GA_ID", "NEXT_PUBLIC_SITE_URL", "STRIPE_WEBHOOK_SECRET"]);
    for (const p of problems) expect(p.message).not.toContain("short");
  });

  it("treats a half-configured optional service as a warning and a fully absent one as fine", () => {
    expect(keys({ ...good, R2_BUCKET: "logos" })).toEqual(expect.arrayContaining(["warning:R2_ACCOUNT_ID", "warning:NEXT_PUBLIC_IMAGE_HOST"]));
    expect(keys(good).some((k) => k.includes("R2_"))).toBe(false);
  });

  it("allows localhost for local production checks with a warning", () => {
    expect(keys({ ...good, NEXT_PUBLIC_SITE_URL: "http://localhost:3000" })).toEqual(["warning:NEXT_PUBLIC_SITE_URL"]);
  });

  it("refuses to start only when a critical setting is broken", () => {
    const quiet = { ...console };
    console.error = console.warn = () => {};
    try {
      expect(() => assertProductionEnv({ ...good, STRIPE_SECRET_KEY: "" })).not.toThrow();
      expect(() => assertProductionEnv({ ...good, AUTH_SECRET: "" })).toThrow(/AUTH_SECRET/);
    } finally {
      Object.assign(console, quiet);
    }
  });
});
