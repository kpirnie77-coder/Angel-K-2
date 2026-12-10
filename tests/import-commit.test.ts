/** CSV import rules against a real Postgres. Uses clearly fake rows and cleans up. */
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { runCsvImport } from "@/lib/import/run";

const run = process.env.DATABASE_URL ? describe : describe.skip;
const T = `Vitest${Date.now()}`;
const header = "name,practice_areas,website,phone,city,is_legal,source_name,source_url,rating";

run("CSV import", () => {
  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { name: { startsWith: T } } });
    await prisma.$disconnect();
  });

  it("applies publish, hold and skip rules and never erases data on re-import", async () => {
    const csv = [
      header,
      `${T} Alpha Law,DUI,${T.toLowerCase()}.example,208-555-0190,Boise,,Test,https://example.test/1,4.8`,
      `${T} Bookkeeping,tax prep,,208-555-0191,Boise,false,Test,https://example.test/2,`,
      `${T} Nowhere Law,divorce,,208-555-0192,Atlantis,,Test,https://example.test/3,`,
      `${T} No Source,divorce,,208-555-0193,Boise,,,,`,
      `${T} Alpha Law,water rights,,208-555-0190,Boise,,Test,https://example.test/4,`,
    ].join("\n");
    const r = await runCsvImport(prisma, csv);
    expect(r).toMatchObject({ created: 3, updated: 1, skipped: 1 });

    const rows = await prisma.organization.findMany({ where: { name: { startsWith: T } }, include: { categories: { include: { category: true } }, sourceRecords: true } });
    const by = (n: string) => rows.find((o) => o.name === `${T} ${n}`)!;
    expect(by("Alpha Law").status).toBe("PUBLISHED");
    expect(by("Alpha Law").website).toBe(`https://${T.toLowerCase()}.example`); // not erased by the second row
    expect(by("Alpha Law").categories.map((c) => c.category.slug).sort()).toEqual(["dui-defense", "water-law"]);
    expect(by("Alpha Law").sourceRecords).toHaveLength(2);
    expect(by("Alpha Law").aggregatedRating).toBeNull(); // rating column ignored
    expect(by("Bookkeeping").status).toBe("UNPUBLISHED");
    expect(by("Nowhere Law").status).toBe("DRAFT");
  });
});
