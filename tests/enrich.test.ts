import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { isAllowed, parseRobots } from "@/lib/enrich/robots";
import { extractFromHtml, enrichFromWebsite } from "@/lib/enrich/firm-website";
import { resetPoliteFetch } from "@/lib/enrich/http";
import { validateProfileUrl } from "@/lib/enrich/link-only";
import { matchPlace } from "@/lib/enrich/places";
import { matchYelp } from "@/lib/enrich/yelp";
import { recordBarCheck } from "@/lib/enrich/isb";
import { prisma } from "@/lib/db";

describe("robots.txt", () => {
  const r = parseRobots(["User-agent: *", "Disallow: /private", "Allow: /private/ok", "", "User-agent: IdahoLegalBot", "Disallow: /no-bots$", "Crawl-delay: 5"].join("\n"));
  it("uses the group for our agent, longest match wins", () => {
    expect(r.crawlDelay).toBe(5);
    expect(isAllowed(r, "/private")).toBe(true); // our group doesn't disallow it
    expect(isAllowed(r, "/no-bots")).toBe(false);
    expect(isAllowed(r, "/no-bots/x")).toBe(true);
    const star = parseRobots("User-agent: *\nDisallow: /private\nAllow: /private/ok\nDisallow: /*.pdf$");
    expect(isAllowed(star, "/private/x")).toBe(false);
    expect(isAllowed(star, "/private/ok/1")).toBe(true);
    expect(isAllowed(star, "/a/file.pdf")).toBe(false);
    expect(isAllowed(parseRobots("User-agent: *\nDisallow: /"), "/")).toBe(false);
    expect(isAllowed(parseRobots(""), "/anything")).toBe(true);
  });
});

const HTML = `<html><head><title>Gem Law &amp; Co</title><meta property="og:image" content="/img/og.png"><link rel="apple-touch-icon" href="/apple.png">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"LegalService","telephone":"(208) 555-0100","openingHours":["Mo-Fr 08:00-17:00"],"logo":{"url":"https://gem.example/logo.png"}}]}</script></head>
<body><nav><ul><li><a href="/pi">Personal Injury</a></li><li><a href="/dui">DUI Defense Lawyers</a></li><li><a href="/c">Contact us</a></li></ul></nav>
<h2>Our story</h2><p>We also handle divorce cases and many other things in a long paragraph that should not count.</p><h3>Estate Planning</h3></body></html>`;

describe("firm website extraction", () => {
  it("takes practice areas from headings and links only, plus schema.org facts", () => {
    const f = extractFromHtml(HTML, "https://gem.example/");
    expect(f.title).toBe("Gem Law & Co");
    expect(f.practiceAreaSlugs.sort()).toEqual(["dui-defense", "estate-planning", "personal-injury"]);
    expect(f.telephone).toBe("(208) 555-0100");
    expect(f.openingHours).toEqual(["Mo-Fr 08:00-17:00"]);
    expect(f.logoCandidates.map((l) => l.url)).toEqual(["https://gem.example/logo.png", "https://gem.example/img/og.png", "https://gem.example/apple.png"]);
  });
});

describe("link-only profiles", () => {
  it("accepts only the directory's own https domain", () => {
    expect(validateProfileUrl("Avvo", "https://www.avvo.com/attorneys/x.html")).toBeNull();
    expect(validateProfileUrl("Avvo", "https://avvo.com.evil.example/x")).toMatch(/isn.t an Avvo/);
    expect(validateProfileUrl("Avvo", "http://www.avvo.com/x")).toMatch(/https/);
    expect(validateProfileUrl("Nope", "https://x.com")).toMatch(/Choose/);
  });
});

const run = process.env.DATABASE_URL ? describe : describe.skip;
const T = `vitest-enrich-${Date.now()}`;

run("adapters against the database", () => {
  let orgId = "";
  beforeEach(async () => {
    resetPoliteFetch();
    await prisma.organization.deleteMany({ where: { slug: { startsWith: T } } });
    const [pi] = await prisma.category.findMany({ where: { slug: "personal-injury" } });
    const o = await prisma.organization.create({
      data: { slug: `${T}-gem`, name: "Gem Law PLLC", entityType: "FIRM", city: "Boise", county: "Ada", status: "PUBLISHED", phone: "+12085550100", postalCode: "83702", website: "https://gem.example", addressLine1: "1 Main St", categories: { create: { categoryId: pi.id, isPrimary: true } } },
    });
    orgId = o.id;
  });
  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { slug: { startsWith: T } } });
    await prisma.$disconnect();
  });

  const site = (robots: string) => async (url: string) => {
    if (url.endsWith("/robots.txt")) return new Response(robots, { status: 200 });
    return new Response(HTML, { status: 200, headers: { "content-type": "text/html" } });
  };

  it("reads the website when robots.txt allows, then respects the 90-day cache", async () => {
    const r = await enrichFromWebsite(prisma, orgId, { fetcher: site("User-agent: *\nAllow: /"), minDelayMs: 0 });
    expect(r.status).toBe("updated");
    expect(r.addedCategories?.sort()).toEqual(["dui-defense", "estate-planning"]);
    const o = await prisma.organization.findUniqueOrThrow({ where: { id: orgId }, include: { sourceRecords: true, categories: true } });
    expect(o.hours).toEqual({ text: "Mo-Fr 08:00-17:00" });
    expect(o.categories.filter((c) => c.isPrimary)).toHaveLength(1);
    expect(o.sourceRecords[0]).toMatchObject({ sourceType: "FIRM_WEBSITE", ttlDays: 90 });
    expect((await enrichFromWebsite(prisma, orgId, { fetcher: site(""), minDelayMs: 0 })).status).toBe("fresh");
  });

  it("does not read a site whose robots.txt disallows it", async () => {
    const r = await enrichFromWebsite(prisma, orgId, { fetcher: site("User-agent: *\nDisallow: /"), minDelayMs: 0 });
    expect(r).toMatchObject({ status: "skipped", reason: "disallowed by robots.txt" });
  });

  it("stores only the Google Place ID, and only for a confident match", async () => {
    const calls: RequestInit[] = [];
    const google = async (_url: string, init?: RequestInit) => {
      calls.push(init!);
      return Response.json({ places: [{ id: "ChIJx", displayName: { text: "Gem Law" }, formattedAddress: "1 Main St, Boise, ID 83702, USA", internationalPhoneNumber: "+1 208-555-0100" }] });
    };
    const r = await matchPlace(prisma, orgId, { fetcher: google, apiKey: "k" });
    expect(r).toMatchObject({ status: "matched", placeId: "ChIJx" });
    expect(String((calls[0].headers as Record<string, string>)["X-Goog-FieldMask"])).not.toMatch(/review|rating/i);
    const p = await prisma.externalProfile.findFirstOrThrow({ where: { organizationId: orgId, sourceName: "Google" } });
    expect(p).toMatchObject({ sourceId: "ChIJx", kind: "official-api" });
    const o = await prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
    expect(o.aggregatedRating).toBeNull();

    const miss = async () => Response.json({ places: [{ id: "other", displayName: { text: "Totally Different Bakery" } }] });
    expect((await matchPlace(prisma, orgId, { fetcher: miss, apiKey: "k" })).status).toBe("no-match");
    expect((await matchPlace(prisma, orgId, { apiKey: "" })).status).toBe("skipped");
  });

  it("stores the Yelp id and link", async () => {
    const yelp = async (url: string) => {
      expect(url).toContain("state=ID");
      return Response.json({ businesses: [{ id: "y1", alias: "gem-law-boise" }] });
    };
    expect(await matchYelp(prisma, orgId, { fetcher: yelp, apiKey: "k" })).toMatchObject({ status: "matched" });
    expect(await prisma.externalProfile.findFirstOrThrow({ where: { organizationId: orgId, sourceName: "Yelp" } })).toMatchObject({ url: "https://www.yelp.com/biz/gem-law-boise" });
  });

  it("records an Idaho State Bar check with its source", async () => {
    const a = await prisma.attorney.create({ data: { slug: `${T}-pat`, fullName: "Pat Example", organizationId: orgId } });
    await recordBarCheck(prisma, a.id, { barNumber: "12345", status: "ACTIVE", admissionYear: 2010, actorId: null });
    const after = await prisma.attorney.findUniqueOrThrow({ where: { id: a.id }, include: { sourceRecords: true } });
    expect(after).toMatchObject({ barNumber: "12345", barStatus: "ACTIVE", barAdmissionYear: 2010 });
    expect(after.licenseVerifiedAt).not.toBeNull();
    expect(after.sourceRecords).toHaveLength(1);
    expect(after.sourceRecords[0]).toMatchObject({ sourceType: "PUBLIC_RECORD", ttlDays: 30 });
    await prisma.attorney.delete({ where: { id: a.id } });
  });
});
