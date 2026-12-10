/** Phase 5: redirect map hygiene, ad-slot rules, consent defaults and the first-party review lifecycle. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db";
import { normalizePath, saveRedirect } from "@/lib/redirects";
import { hubAdSlots } from "@/lib/ads";
import { consentInitScript, consentState } from "@/lib/consent";
import { createReview, moderateReview, purgeStaleReviews, respondToReview, verifyReview } from "@/lib/reviews";

const T = "zz-p5-test";

describe("redirects", () => {
  afterAll(async () => {
    await prisma.redirect.deleteMany({ where: { fromPath: { startsWith: `/${T}` } } });
  });

  it("accepts only same-site paths", () => {
    expect(normalizePath("/old/")).toBe("/old");
    expect(normalizePath(`${process.env.NEXT_PUBLIC_SITE_URL ?? "https://idaholegal.org"}/x`)).toBe("/x");
    expect(normalizePath("https://evil.example/x")).toBeNull();
    expect(normalizePath("//evil.example")).toBeNull();
    expect(normalizePath("/a?b=1")).toBeNull();
  });

  it("refuses protected paths and loops, and collapses chains", async () => {
    expect((await saveRedirect(prisma, "/admin/x", "/y")).ok).toBe(false);
    expect((await saveRedirect(prisma, "/", "/y")).ok).toBe(false);
    expect((await saveRedirect(prisma, `/${T}-a`, `/${T}-b`)).ok).toBe(true);
    // b -> c: a must now point straight at c.
    expect((await saveRedirect(prisma, `/${T}-b`, `/${T}-c`)).ok).toBe(true);
    expect((await prisma.redirect.findUnique({ where: { fromPath: `/${T}-a` } }))?.toPath).toBe(`/${T}-c`);
    // c -> a would loop.
    const loop = await saveRedirect(prisma, `/${T}-c`, `/${T}-a`);
    expect(loop.ok).toBe(false);
  });
});

describe("ad slots", () => {
  it("shows nothing when ads are off", () => {
    vi.stubEnv("NEXT_PUBLIC_ADS_ENABLED", "false");
    expect(hubAdSlots(20).size).toBe(0);
    vi.unstubAllEnvs();
  });
  it("needs 3 listings and never outnumbers them", () => {
    vi.stubEnv("NEXT_PUBLIC_ADS_ENABLED", "true");
    expect(hubAdSlots(2).size).toBe(0);
    for (let n = 3; n <= 12; n++) expect(hubAdSlots(n).size).toBeLessThan(n);
    expect([...hubAdSlots(8)].sort()).toEqual(["footer", "in-article", "leaderboard", "sidebar"]);
    vi.unstubAllEnvs();
  });
});

describe("consent", () => {
  it("denies by default in consent regions and maps choices", () => {
    expect(consentInitScript).toContain('"GB"');
    expect(consentInitScript).toContain("wait_for_update:500");
    expect(consentInitScript.indexOf("'consent','default'")).toBeLessThan(consentInitScript.indexOf("'consent','update'"));
    expect(consentState({ analytics: true, ads: false })).toEqual({ analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
  });
});

describe("reviews", () => {
  let orgId = "";
  let ownerId = "";
  beforeAll(async () => {
    const owner = await prisma.user.create({ data: { email: `${T}@example.test` } });
    ownerId = owner.id;
    const org = await prisma.organization.create({ data: { slug: `${T}-org`, name: `${T} Law`, entityType: "FIRM", city: "Boise", county: "Ada", status: "PUBLISHED", isClaimed: true, claimedByUserId: owner.id } });
    orgId = org.id;
  });
  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { slug: { startsWith: T } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: T } } });
  });

  const input = (email: string) => ({ name: "Sam", email, rating: 4, body: "x".repeat(60) });

  it("runs submit → verify → moderate → respond, once each", async () => {
    const c = await createReview(prisma, orgId, input(`${T}-a@example.test`), `${T}-ip1`);
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect((await createReview(prisma, orgId, input(`${T}-a@example.test`), `${T}-ip1`)).ok).toBe(false); // one per email
    await expect(moderateReview(prisma, c.review.id, ownerId, "approve", null)).rejects.toThrow(); // must verify first
    expect((await verifyReview(prisma, c.verifyToken))?.expired).toBe(false);
    expect(await verifyReview(prisma, c.verifyToken)).toBeNull(); // single use
    const m = await moderateReview(prisma, c.review.id, ownerId, "approve", null);
    expect(m.moderationStatus).toBe("APPROVED");
    expect(m.publishedAt).not.toBeNull();
    expect(m.body).toBe("x".repeat(60)); // never edited
    expect((await respondToReview(prisma, c.review.id, "someone-else", "Thanks for the kind words.")).ok).toBe(false);
    expect((await respondToReview(prisma, c.review.id, ownerId, "Thanks for the kind words.")).ok).toBe(true);
    expect((await respondToReview(prisma, c.review.id, ownerId, "A second response.")).ok).toBe(false);
  });

  it("rate-limits by IP and expires stale tokens", async () => {
    for (let i = 0; i < 2; i++) expect((await createReview(prisma, orgId, input(`${T}-r${i}@example.test`), `${T}-ip2`)).ok).toBe(true);
    const third = await createReview(prisma, orgId, input(`${T}-r2@example.test`), `${T}-ip2`);
    expect(third.ok).toBe(true);
    expect((await createReview(prisma, orgId, input(`${T}-r3@example.test`), `${T}-ip2`)).ok).toBe(false);
    if (!third.ok) return;
    const later = new Date(Date.now() + 8 * 864e5);
    expect((await verifyReview(prisma, third.verifyToken, later))?.expired).toBe(true);
    const purged = await purgeStaleReviews(prisma, later);
    expect(purged.unconfirmedDeleted).toBeGreaterThanOrEqual(3);
    expect(await prisma.review.count({ where: { organizationId: orgId, verifiedAt: null } })).toBe(0);
  });
});
