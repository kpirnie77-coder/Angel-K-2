/** Reversible merges against a real Postgres. Uses clearly fake rows and cleans up. */
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { mergeOrganizations, unmergeOrganization } from "@/lib/merge";

const run = process.env.DATABASE_URL ? describe : describe.skip;
const T = `vitest-merge-${Date.now()}`;

run("listing merge", () => {
  afterAll(async () => {
    await prisma.redirect.deleteMany({ where: { fromPath: { contains: T } } });
    await prisma.organization.deleteMany({ where: { slug: { startsWith: T } } });
    await prisma.$disconnect();
  });

  it("moves data, redirects, and undoes cleanly", async () => {
    const [cat1, cat2] = await prisma.category.findMany({ where: { kind: "PRACTICE_AREA" }, take: 2, orderBy: { slug: "asc" } });
    const base = { entityType: "FIRM" as const, city: "Boise", county: "Ada", status: "PUBLISHED" as const };
    const keep = await prisma.organization.create({ data: { ...base, slug: `${T}-keep`, name: `${T} Keep`, categories: { create: { categoryId: cat1.id, isPrimary: true } } } });
    const drop = await prisma.organization.create({
      data: {
        ...base,
        slug: `${T}-drop`,
        name: `${T} Drop`,
        website: "https://drop.example",
        languages: ["Spanish"],
        categories: { create: [{ categoryId: cat1.id, isPrimary: true }, { categoryId: cat2.id, isPrimary: false }] },
        sourceRecords: { create: { sourceName: "Test", sourceType: "MANUAL", sourceUrl: "https://example.test/x", payload: {}, retrievedAt: new Date() } },
      },
    });
    await prisma.duplicateCandidate.create({ data: { aId: keep.id, bId: drop.id, score: 0.8, reasons: ["test"] } });

    await mergeOrganizations(prisma, keep.id, drop.id, null);
    const k = await prisma.organization.findUniqueOrThrow({ where: { id: keep.id }, include: { categories: true, sourceRecords: true } });
    expect(k.website).toBe("https://drop.example");
    expect(k.languages).toEqual(["Spanish"]);
    expect(k.categories.map((c) => c.categoryId).sort()).toEqual([cat1.id, cat2.id].sort());
    expect(k.categories.filter((c) => c.isPrimary)).toHaveLength(1);
    expect(k.sourceRecords).toHaveLength(1);
    expect(await prisma.organization.findUniqueOrThrow({ where: { id: drop.id } })).toMatchObject({ status: "DUPLICATE", mergedIntoId: keep.id });
    expect(await prisma.redirect.findUnique({ where: { fromPath: `/listing/${T}-drop` } })).toMatchObject({ toPath: `/listing/${T}-keep` });
    expect(await prisma.duplicateCandidate.findFirst({ where: { aId: keep.id } })).toMatchObject({ status: "COMPLETED" });

    await unmergeOrganization(prisma, drop.id, null);
    const k2 = await prisma.organization.findUniqueOrThrow({ where: { id: keep.id }, include: { categories: true, sourceRecords: true } });
    const d2 = await prisma.organization.findUniqueOrThrow({ where: { id: drop.id }, include: { categories: true, sourceRecords: true } });
    expect(k2.website).toBeNull();
    expect(k2.languages).toEqual([]);
    expect(k2.categories.map((c) => c.categoryId)).toEqual([cat1.id]);
    expect(k2.sourceRecords).toHaveLength(0);
    expect(d2).toMatchObject({ status: "PUBLISHED", mergedIntoId: null });
    expect(d2.categories).toHaveLength(2);
    expect(d2.sourceRecords).toHaveLength(1);
    expect(await prisma.redirect.findUnique({ where: { fromPath: `/listing/${T}-drop` } })).toBeNull();
    expect(await prisma.duplicateCandidate.findFirst({ where: { aId: keep.id } })).toMatchObject({ status: "PENDING" });
  });
});
