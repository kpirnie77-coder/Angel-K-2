/** Directory-export CSV format against a real Postgres. Uses clearly fake rows and cleans up. */
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { runCsvImport } from "@/lib/import/run";
import { slugify } from "@/lib/normalize";

const run = process.env.DATABASE_URL ? describe : describe.skip;
const T = `Vitest Dir ${Date.now()}`;
const S = slugify(T);
const header =
  "slug,name,entity_type,status,is_verified,featured_tier,primary_category,secondary_categories,description,address_line1,address_line2,city,county,state,postal_code,phone,phone_display,phone_alt,website,email,hours,languages,judicial_district,water_basins,latitude,longitude,practice_notes,source_name,source_url,retrieved_at,data_quality,rating,review_count";
const row = (slug: string, name: string, cat: string, phone: string, extra: Partial<Record<"city" | "website" | "sec" | "hours", string>> = {}) =>
  `${slug},${name},FIRM,PUBLISHED,FALSE,NONE,${cat},${extra.sec ?? ""},${name} is a law practice.,1 Test St,,${extra.city ?? "Boise"},Ada,ID,83702,${phone},,,${extra.website ?? ""},,${extra.hours ?? ""},English;Spanish,,,43.6,-116.2,inferred,Test index,https://example.test/${slug},2026-12-08,aggregator,4.9,120`;

run("directory CSV import", () => {
  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { name: { startsWith: T } } });
    await prisma.$disconnect();
  });

  it("maps categories, drops ratings, keeps slugs, holds realty and queues near-duplicates", async () => {
    const csv = [
      header,
      row(`${S}-a`, `${T} Gem Law`, "family-law-and-divorce", "+12085550170", { sec: "immigration;business-and-corporate", hours: "Mon-Fri 9-5" }),
      row(`${S}-b`, `${T} Realty Group`, "real-estate-law", "+12085550171"),
      row(`${S}-c`, `${T} Gem Law PLLC`, "general-practice", "+12085550170", { city: "Meridian" }),
      row(`${S}-d`, `${T} Mystery`, "astrology", "+12085550172"),
    ].join("\n");
    const r = await runCsvImport(prisma, csv);
    expect(r).toMatchObject({ adapter: "directory-csv", created: 4, heldUnpublished: 2, duplicatePairsQueued: 1 });

    const a = await prisma.organization.findUniqueOrThrow({ where: { slug: `${S}-a` }, include: { categories: { include: { category: true } }, sourceRecords: true } });
    expect(a.status).toBe("PUBLISHED");
    expect(a.categories.map((c) => c.category.slug).sort()).toEqual(["business-law", "divorce", "family-law", "immigration-law"]);
    expect(a.categories.find((c) => c.isPrimary)?.category.slug).toBe("family-law");
    expect(a.latitude).toBe(43.6);
    expect(a.hours).toEqual({ text: "Mon-Fri 9-5" });
    expect(a.languages).toEqual(["English", "Spanish"]);
    expect(a.aggregatedRating).toBeNull();
    expect(a.isVerified).toBe(false);
    const payload = a.sourceRecords[0].payload as Record<string, unknown>;
    expect(payload.rating).toBeUndefined();
    expect(payload.review_count).toBeUndefined();
    expect(a.sourceRecords[0]).toMatchObject({ sourceId: `${S}-a`, licenseNotes: "data quality: aggregator; inferred" });

    const realty = await prisma.organization.findUniqueOrThrow({ where: { slug: `${S}-b` } });
    expect(realty.status).toBe("UNPUBLISHED");
    const mystery = await prisma.organization.findUniqueOrThrow({ where: { slug: `${S}-d` } });
    expect(mystery.status).toBe("UNPUBLISHED");

    // Re-importing the same rows refreshes them instead of creating copies.
    const again = await runCsvImport(prisma, csv);
    expect(again).toMatchObject({ created: 0, updated: 4 });
    expect(await prisma.sourceRecord.count({ where: { organizationId: a.id } })).toBe(1);
  });
});
